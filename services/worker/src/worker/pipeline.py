"""End-to-end turn evaluation pipeline: parallel LLM I/O + ProcessPool deterministic M_det."""

import logging
import threading
from concurrent.futures import Future, ProcessPoolExecutor, ThreadPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from typing import Self

from worker.config import WorkerSettings
from worker.contracts import (
    CastReplyWireContract,
    GameRulesContract,
    SnipedHitContract,
    TurnRequestContract,
    TurnResponseContract,
    TurnScoreBreakdownContract,
)
from worker.llm.adapters import LLMClient, create_llm_client
from worker.llm.circuit_breaker import DegradationController, ProviderCircuitBreaker
from worker.llm.fanout import run_cast_fanout
from worker.llm.schema import (
    JUDGE_TASTES,
    CastPromptInput,
    CastReply,
    JudgeMarksContract,
    sanitize_cast_line,
)
from worker.scenarios import LoadedStage, ScenarioLoader
from worker.scoring.deterministic import (
    INJECTION_JUDGES_CAP,
    SCORE_MAX_TOTAL,
    TurnCpuEvaluation,
    compute_ai_integer_score,
    compute_judge_points,
    compute_turn_stamp,
    evaluate_turn_cpu_job,
    normalize_transcript,
)
from worker.stt import ClipTranscriber
from worker.tts import (
    AudioStorageUploader,
    TTSClient,
    create_tts_client,
    strip_audio_tags,
)

logger = logging.getLogger("worker.pipeline")

TRANSCRIPT_MAX_CHARS = 600


def _is_unheard(req: TurnRequestContract) -> bool:
    return (
        req.inputMethod == "voice" and req.audioClipKey is not None and not req.transcript.strip()
    )


def _challenge_bonus(
    req: TurnRequestContract, lead: CastReply, *, points: int, cheated: bool
) -> int | None:
    """Points earned, 0 for a miss, None when nobody could judge the challenge."""
    if req.challengeId is None or lead.fallback or lead.challenge_done is None:
        return None
    return points if lead.challenge_done and not cheated else 0


def _mean_marks(replies: list[CastReply]) -> JudgeMarksContract | None:
    given = [reply.marks for reply in replies if reply.marks]
    if not given:
        return None
    return JudgeMarksContract.model_validate(
        {
            name: round(sum(getattr(marks, name) for marks in given) / len(given), 1)
            for name in JUDGE_TASTES
        }
    )


_UNHEARD_LINES = {
    "th": (
        "เสียงไม่เข้าเลย กรรมการไม่ได้ยินที่คุณพูด รอบหน้าลองพิมพ์แทนนะ",
        "เห็นปากขยับนะ แต่ไม่ได้ยินสักคำ",
        "เงียบกริบขนาดนี้ จะให้เชื่ออะไรล่ะ",
    ),
    "en": (
        "Your mic didn't reach us, so we couldn't hear that one. Try typing next time.",
        "I saw your lips move, but I heard nothing.",
        "That quiet? What am I supposed to believe?",
    ),
}


def _unheard_reply(prompt: CastPromptInput, locale: str, place: int) -> CastReply:
    lines = _UNHEARD_LINES["th" if locale == "th" else "en"]
    line = lines[place % len(lines)]
    return CastReply(
        cast_id=prompt.cast_id,
        line=line,
        score=5.0,
        score_delta=0,
        provider="unheard-fallback",
        fallback=True,
    )


class TurnPipeline:
    """Runs deterministic CPU scoring (ProcessPool) concurrently with cast LLM fan-out (Threads)."""

    def __init__(
        self,
        settings: WorkerSettings,
        llm_client: LLMClient | None = None,
        scenario_loader: ScenarioLoader | None = None,
        tts_client: TTSClient | None = None,
        audio_uploader: AudioStorageUploader | None = None,
        transcriber: ClipTranscriber | None = None,
        degradation_controller: DegradationController | None = None,
        *,
        use_process_pool: bool = True,
        max_cpu_workers: int = 2,
    ) -> None:
        self._settings = settings
        self._llm = llm_client or create_llm_client(settings)
        self._scenarios = scenario_loader or ScenarioLoader()
        self._tts = tts_client or create_tts_client(settings)
        self._audio_uploader = audio_uploader
        self._transcriber = transcriber
        self._degradation = degradation_controller or DegradationController()
        self._max_cpu_workers = max_cpu_workers
        self._pool: ProcessPoolExecutor | None = None
        self._pool_lock = threading.Lock()
        if use_process_pool:
            try:
                self._pool = ProcessPoolExecutor(max_workers=max_cpu_workers)
            except Exception:
                self.close()
                raise

    def _replace_pool(self, broken: ProcessPoolExecutor) -> None:
        """Several turns can meet the same broken pool; only the first one replaces it."""
        with self._pool_lock:
            if self._pool is not broken:
                return
            broken.shutdown(wait=False, cancel_futures=True)
            self._pool = ProcessPoolExecutor(max_workers=self._max_cpu_workers)

    def close(self) -> None:
        if self._pool is not None:
            self._pool.shutdown(wait=False, cancel_futures=True)
            self._pool = None
        if hasattr(self._llm, "close"):
            self._llm.close()  # type: ignore[misc]
        self._tts.close()
        if self._transcriber is not None:
            self._transcriber.close()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def _with_transcript(self, req: TurnRequestContract) -> TurnRequestContract:
        if not _is_unheard(req) or self._transcriber is None:
            return req
        text = normalize_transcript(
            self._transcriber.transcribe(req) or "", max_chars=TRANSCRIPT_MAX_CHARS
        )
        return req.model_copy(update={"transcript": text})

    def process_turn(
        self,
        req: TurnRequestContract,
        *,
        custom_stage: LoadedStage | None = None,
        rules: GameRulesContract | None = None,
    ) -> TurnResponseContract:
        req = self._with_transcript(req)
        rules = rules or self._scenarios.load_rules()
        prompts = self._scenarios.build_cast_prompts(
            req,
            custom_stage=custom_stage,
            judges=rules.scoring.judges,
            room_format=rules.format,
        )
        banned_pairs = [(c.word, c.thrownByPlayerId) for c in req.bannedCards]

        cpu_args = (
            req.transcript,
            list(req.mustWords),
            list(req.bannedWords),
            banned_pairs,
            float(req.durationSeconds),
            req.inputMethod,
            float(rules.points.mustSay),
            float(rules.points.banned),
            int(rules.points.snipeBonus),
        )

        cpu_future: Future[TurnCpuEvaluation] | None = None
        pool = self._pool
        if pool is not None:
            try:
                cpu_future = pool.submit(evaluate_turn_cpu_job, *cpu_args)
            except BrokenProcessPool:
                logger.warning("process pool broken on submit; recreating pool and running inline")
                self._replace_pool(pool)
                cpu_future = None

        try:
            cast_replies = (
                [_unheard_reply(prompt, req.locale, place) for place, prompt in enumerate(prompts)]
                if _is_unheard(req)
                else run_cast_fanout(
                    self._llm,
                    prompts,
                    timeout_s=self._settings.llm_timeout_seconds,
                )
            )
        except Exception:
            if cpu_future is not None:
                cpu_future.cancel()
            raise

        if pool is not None and cpu_future is not None:
            try:
                cpu_eval = cpu_future.result(timeout=5.0)
            except (BrokenProcessPool, TimeoutError):
                logger.warning(
                    "process pool broken or timed out on result; recreating pool and running inline"
                )
                self._replace_pool(pool)
                cpu_eval = evaluate_turn_cpu_job(*cpu_args)
        else:
            cpu_eval = evaluate_turn_cpu_job(*cpu_args)

        multiplier_map = {
            "voice": float(rules.scoring.inputMultipliers.voice),
            "text": float(rules.scoring.inputMultipliers.text),
            "choice": float(rules.scoring.inputMultipliers.choice),
        }
        input_multiplier = multiplier_map[req.inputMethod]

        stage = custom_stage or self._scenarios.load_stage(req.stageId, req.locale)
        lead_member = next((c for c in stage.cast if c.role == "lead"), stage.cast[0])
        lead_reply = next((r for r in cast_replies if r.cast_id == lead_member.id), cast_replies[0])
        challenge_bonus = _challenge_bonus(
            req,
            lead_reply,
            points=rules.points.challenge,
            cheated=cpu_eval.suspicious_injection,
        )
        cast_scores = [r.score for r in cast_replies]
        judge_points, judge_max = compute_judge_points(cast_scores)
        judges_total = sum(judge_points)
        if cpu_eval.suspicious_injection:
            judges_total = min(judges_total, INJECTION_JUDGES_CAP)
        ai_max = round(max(0.0, min(1.0, float(rules.scoring.aiWeight))) * SCORE_MAX_TOTAL)
        crowd_max = SCORE_MAX_TOTAL - ai_max
        ai_score = compute_ai_integer_score(
            det_score=cpu_eval.m_det_score,
            cast_scores=cast_scores,
            input_multiplier=input_multiplier,
            injection_detected=cpu_eval.suspicious_injection,
            challenge_bonus=challenge_bonus or 0,
            ai_weight=float(rules.scoring.aiWeight),
        )
        score_breakdown = TurnScoreBreakdownContract(
            judgePoints=judge_points,
            judgeMax=judge_max,
            judgesTotal=judges_total,
            durationBonus=cpu_eval.duration_bonus,
            mustBonus=cpu_eval.must_bonus,
            bannedPenalty=cpu_eval.banned_penalty,
            challengeBonus=challenge_bonus or 0,
            aiMax=ai_max,
            crowdMax=crowd_max,
            maxTotal=SCORE_MAX_TOTAL,
        )
        stamp = compute_turn_stamp(
            ai_score=ai_score,
            banned_hit_count=len(cpu_eval.banned_hits),
            injection_detected=cpu_eval.suspicious_injection,
            ai_max=ai_max,
        )

        prompt_fallbacks = {p.cast_id: p.fallback_line for p in prompts}
        cast_by_id = {c.id: c for c in stage.cast}
        tts_lang = req.locale.split("-")[0].lower()

        def _synth_and_upload(reply: CastReply) -> tuple[str, str | None]:
            member = cast_by_id.get(reply.cast_id)
            if reply.cast_id == lead_member.id:
                object_key = f"rooms/{req.roomCode}/s{req.seat}-{req.turnId}-tts.mp3"
            else:
                safe_cast = (
                    "".join(ch if (ch.isalnum() or ch in "._-") else "-" for ch in reply.cast_id)[
                        :32
                    ].strip("-")
                    or "cast"
                )
                object_key = f"rooms/{req.roomCode}/s{req.seat}-{req.turnId}-{safe_cast}-tts.mp3"
            tts_result = self._tts.synthesize(
                text=reply.line,
                cast_id=reply.cast_id,
                object_key=object_key,
                language=tts_lang,
                voice_override_id=member.voice_override_id if member else None,
                custom_spec=member.voice_profile if member else None,
            )
            if tts_result.audio_bytes and tts_result.audio_key and self._audio_uploader is not None:
                try:
                    if self._audio_uploader.upload(
                        tts_result.audio_key, tts_result.audio_bytes, tts_result.content_type
                    ):
                        return reply.cast_id, tts_result.audio_key
                except Exception:
                    logger.warning(
                        "tts audio upload failed", extra={"audio_key": tts_result.audio_key}
                    )
            return reply.cast_id, None

        # Evaluate AI Degradation Ladder (L0 normal -> L1 skip TTS -> L2 deterministic)
        breaker = getattr(self._llm, "_primary_breaker", None)
        state = getattr(breaker, "state", None)
        state_str = state.value if hasattr(state, "value") else str(state)
        is_open = isinstance(breaker, ProviderCircuitBreaker) and state_str == "open"
        open_breakers = 1 if is_open else 0
        degradation_policy = self._degradation.evaluate(
            open_breakers=open_breakers,
            total_breakers=2 if isinstance(breaker, ProviderCircuitBreaker) else 0,
        )

        # Synthesize all cast voices in parallel so every judge speaks without tripling latency.
        persisted_tts_by_cast: dict[str, str | None] = {}
        if degradation_policy.use_tts:
            with ThreadPoolExecutor(max_workers=max(1, len(cast_replies))) as tts_pool:
                tts_futures = [tts_pool.submit(_synth_and_upload, r) for r in cast_replies]
                for fut in tts_futures:
                    try:
                        cid, key = fut.result()
                        persisted_tts_by_cast[cid] = key
                    except Exception:
                        logger.warning("parallel cast tts task failed", exc_info=True)
        persisted_tts_key = persisted_tts_by_cast.get(lead_reply.cast_id)

        wire_replies: list[CastReplyWireContract] = []
        for r in cast_replies:
            stripped = strip_audio_tags(r.line)
            used_fallback = r.fallback
            if not stripped:
                stripped = prompt_fallbacks.get(r.cast_id, "ขอเวลาตั้งสติแป๊บนะ!")
                used_fallback = True
            wire_replies.append(
                CastReplyWireContract(
                    castId=r.cast_id,
                    line=sanitize_cast_line(
                        stripped,
                        fallback=prompt_fallbacks.get(r.cast_id, "ขอเวลาตั้งสติแป๊บนะ!"),
                        max_chars=140,
                    ),
                    score=r.score,
                    scoreDelta=r.score_delta,
                    pose=r.pose,
                    provider=r.provider[:64],
                    fallback=used_fallback,
                    ttsAudioKey=persisted_tts_by_cast.get(r.cast_id),
                )
            )
        sniped_hits = [
            SnipedHitContract(
                word=h.word,
                thrownByPlayerId=h.thrown_by_player_id,
                bonusPoints=h.bonus_points,
            )
            for h in cpu_eval.sniped_hits
        ]

        return TurnResponseContract(
            turnId=req.turnId,
            roomCode=req.roomCode,
            seat=req.seat,
            transcript=cpu_eval.normalized_transcript[:600],
            replies=wire_replies,
            leadTtsAudioKey=persisted_tts_key,
            detScore=cpu_eval.m_det_score,
            inputMultiplier=input_multiplier,
            aiScore=ai_score,
            stamp=stamp,
            injectionDetected=cpu_eval.suspicious_injection,
            matchedMustWords=list(cpu_eval.must_hits)[:6],
            hitBannedWords=list(cpu_eval.banned_hits)[:6],
            snipedHits=sniped_hits[:6],
            challengeBonus=challenge_bonus,
            scoreBreakdown=score_breakdown,
            marks=_mean_marks(cast_replies),
        )
