"""End-to-end turn evaluation pipeline: parallel LLM I/O + ProcessPool deterministic M_det."""

import logging
from concurrent.futures import Future, ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from typing import Self

from worker.config import WorkerSettings
from worker.contracts import (
    CastReplyWireContract,
    SnipedHitContract,
    TurnRequestContract,
    TurnResponseContract,
)
from worker.llm.adapters import LLMClient, create_llm_client
from worker.llm.fanout import run_cast_fanout
from worker.llm.schema import sanitize_cast_line
from worker.scenarios import ScenarioLoader
from worker.scoring.deterministic import (
    TurnCpuEvaluation,
    compute_ai_integer_score,
    compute_turn_stamp,
    evaluate_turn_cpu_job,
)

logger = logging.getLogger("worker.pipeline")


class TurnPipeline:
    """Runs deterministic CPU scoring (ProcessPool) concurrently with cast LLM fan-out (Threads)."""

    def __init__(
        self,
        settings: WorkerSettings,
        llm_client: LLMClient | None = None,
        scenario_loader: ScenarioLoader | None = None,
        *,
        use_process_pool: bool = True,
        max_cpu_workers: int = 2,
    ) -> None:
        self._settings = settings
        self._llm = llm_client or create_llm_client(settings)
        self._scenarios = scenario_loader or ScenarioLoader()
        self._use_process_pool = use_process_pool
        self._max_cpu_workers = max_cpu_workers
        self._pool: ProcessPoolExecutor | None = (
            ProcessPoolExecutor(max_workers=max_cpu_workers) if use_process_pool else None
        )

    def _reset_pool(self) -> None:
        if self._pool is not None:
            self._pool.shutdown(wait=False, cancel_futures=True)
        self._pool = (
            ProcessPoolExecutor(max_workers=self._max_cpu_workers)
            if self._use_process_pool
            else None
        )

    def close(self) -> None:
        if self._pool is not None:
            self._pool.shutdown(wait=False, cancel_futures=True)
            self._pool = None
        if hasattr(self._llm, "close"):
            self._llm.close()  # type: ignore[misc]

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def process_turn(self, req: TurnRequestContract) -> TurnResponseContract:
        rules = self._scenarios.load_rules()
        prompts = self._scenarios.build_cast_prompts(req)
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
        if self._pool is not None:
            try:
                cpu_future = self._pool.submit(evaluate_turn_cpu_job, *cpu_args)
            except BrokenProcessPool:
                logger.warning("process pool broken on submit; recreating pool and running inline")
                self._reset_pool()
                cpu_future = None

        try:
            cast_replies = run_cast_fanout(
                self._llm,
                prompts,
                timeout_s=self._settings.llm_timeout_seconds,
            )
        except Exception:
            if cpu_future is not None:
                cpu_future.cancel()
            raise

        if cpu_future is not None:
            try:
                cpu_eval = cpu_future.result(timeout=5.0)
            except BrokenProcessPool:
                logger.warning("process pool broken on result; recreating pool and running inline")
                self._reset_pool()
                cpu_eval = evaluate_turn_cpu_job(*cpu_args)
        else:
            cpu_eval = evaluate_turn_cpu_job(*cpu_args)

        multiplier_map = {
            "voice": float(rules.scoring.inputMultipliers.voice),
            "text": float(rules.scoring.inputMultipliers.text),
            "choice": float(rules.scoring.inputMultipliers.choice),
        }
        input_multiplier = multiplier_map[req.inputMethod]

        ai_score = compute_ai_integer_score(
            det_score=cpu_eval.m_det_score,
            cast_scores=[r.score for r in cast_replies],
            input_multiplier=input_multiplier,
            injection_detected=cpu_eval.suspicious_injection,
        )
        stamp = compute_turn_stamp(
            ai_score=ai_score,
            banned_hit_count=len(cpu_eval.banned_hits),
            injection_detected=cpu_eval.suspicious_injection,
        )

        wire_replies = [
            CastReplyWireContract(
                castId=r.cast_id,
                line=sanitize_cast_line(r.line, max_chars=140),
                score=r.score,
                scoreDelta=r.score_delta,
                pose=r.pose,
                provider=r.provider[:64],
                fallback=r.fallback,
            )
            for r in cast_replies
        ]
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
            leadTtsAudioKey=None,
            detScore=cpu_eval.m_det_score,
            inputMultiplier=input_multiplier,
            aiScore=ai_score,
            stamp=stamp,
            injectionDetected=cpu_eval.suspicious_injection,
            matchedMustWords=list(cpu_eval.must_hits)[:6],
            hitBannedWords=list(cpu_eval.banned_hits)[:6],
            snipedHits=sniped_hits[:6],
        )
