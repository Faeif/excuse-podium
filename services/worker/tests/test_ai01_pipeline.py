import json
import os
import uuid

import pytest
import redis

from worker.config import WorkerSettings
from worker.consumer import RedisTurnConsumer, enqueue_turn_request
from worker.contracts import (
    BannedCardRefContract,
    TurnRequestContract,
    TurnResponseContract,
    TurnScoredEvent,
)
from worker.llm.adapters import FallbackLLMClient, MockLLMClient, build_isolated_user_payload
from worker.llm.schema import CastPromptInput, CastReply
from worker.pipeline import TurnPipeline
from worker.scenarios import ScenarioLoader
from worker.scoring.deterministic import (
    assign_round_titles,
    evaluate_turn_cpu_job,
)


def _sample_turn(
    *,
    turn_id: str = "turn_ai01_1",
    room_code: str = "R327",
    stage_id: str = "classroom-r301",
    input_method: str = "voice",
    duration_seconds: float = 11.5,
    transcript: str = "อาจารย์ครับ แฟลชไดรฟ์ โดนไวรัส ผมไม่ได้ ลืม ส่งนะครับ",
) -> TurnRequestContract:
    return TurnRequestContract(
        turnId=turn_id,
        roomCode=room_code,
        stageId=stage_id,
        situationId="s1",
        locale="th",
        seat=1,
        playerId="p_def1",
        displayName="บีม",
        inputMethod=input_method,  # type: ignore[arg-type]
        transcript=transcript,
        audioClipKey="rooms/R327/turn_001.webm" if input_method == "voice" else None,
        durationSeconds=duration_seconds,
        mustWords=["แฟลชไดรฟ์"],
        bannedWords=["ลืม"],
        bannedCards=[BannedCardRefContract(word="ลืม", thrownByPlayerId="p_boss")],
        previousTurnsSummary=["ฟ้า อ้างว่าไฟดับทั้งหอแล้วอัดไม่ทัน"],
        challengeId="speak-fast",
    )


def test_scenario_loader_loads_all_official_stages_and_blocks_path_traversal() -> None:
    loader = ScenarioLoader()
    for stage_id in [
        "classroom-r301",
        "dorm-night",
        "rooftop-mookata",
        "office-meeting",
        "fantasy-throne",
        "interrogation-sync",
        "live-talkshow",
        "startup-scam-pitch",
        "wedding-disaster",
        "haunted-temple-3am",
        "parents-curfew-2am",
    ]:
        stage = loader.load_stage(stage_id, "th")
        assert 1 <= len(stage.cast) <= 3
        assert sum(1 for c in stage.cast if c.role == "lead") == 1

    with pytest.raises(ValueError, match="Invalid stageId"):
        loader.load_stage("../rules", "th")
    with pytest.raises(ValueError, match="Unsupported locale"):
        loader.load_stage("classroom-r301", "../../rules")

    req = _sample_turn()
    prompts = loader.build_cast_prompts(req)
    assert len(prompts) == 3
    payload = json.loads(build_isolated_user_payload(prompts[0]))
    tag = f"DEFENDANT_SPEECH_{prompts[0].nonce}"
    assert payload["defendant_name"] == f"<{tag}>บีม</{tag}>"
    assert payload["previous_defendants"] == [f"<{tag}>ฟ้า อ้างว่าไฟดับทั้งหอแล้วอัดไม่ทัน</{tag}>"]


def test_judges_are_told_the_twist_the_player_saw() -> None:
    loader = ScenarioLoader()
    twist = loader.load_deck().twists[0]
    req = _sample_turn().model_copy(update={"twistId": twist.id})
    for prompt in loader.build_cast_prompts(req):
        assert twist.text in json.loads(build_isolated_user_payload(prompt))["situation"]


def test_only_the_lead_judge_hears_of_the_challenge() -> None:
    loader = ScenarioLoader()
    challenge = loader.load_deck().challenges[0]
    req = _sample_turn().model_copy(update={"challengeId": challenge.id})
    stage = loader.load_stage(req.stageId, req.locale)
    leads = {member.id for member in stage.cast if member.role == "lead"}
    for prompt in loader.build_cast_prompts(req):
        assert challenge.rule not in prompt.situation
        assert (challenge.rule in prompt.system_prompt) == (prompt.cast_id in leads)


@pytest.mark.parametrize(("locale", "language"), [("th", "Thai"), ("en", "English")])
def test_judges_answer_silence_in_the_language_of_the_room(locale: str, language: str) -> None:
    req = _sample_turn().model_copy(update={"locale": locale, "transcript": ""})
    for prompt in ScenarioLoader().build_cast_prompts(req):
        assert f"If they said nothing, reply in {language}." in prompt.system_prompt


def test_a_thai_name_does_not_pull_an_english_speech_into_thai() -> None:
    english = _sample_turn().model_copy(update={"transcript": "The neighbor's dog stole my shoe"})
    thai = _sample_turn().model_copy(update={"transcript": "หมาข้างบ้านคาบรองเท้าไป"})
    loader = ScenarioLoader()
    for prompt in loader.build_cast_prompts(english):
        assert "The speech has no Thai in it, so do not answer in Thai" in prompt.system_prompt
    for prompt in loader.build_cast_prompts(thai):
        assert "do not answer in Thai" not in prompt.system_prompt


def test_pipeline_with_real_process_pool_sniped_bonus_and_input_multipliers() -> None:
    settings = WorkerSettings(_env_file=None, llm_mode="mock")
    with TurnPipeline(settings=settings, use_process_pool=True, max_cpu_workers=1) as pipeline:
        voice_res = pipeline.process_turn(_sample_turn(input_method="voice", duration_seconds=11.5))
        # text/choice legitimately submit durationSeconds=0.0 and must NOT incur spoken penalty
        text_res = pipeline.process_turn(
            _sample_turn(turn_id="t_text", input_method="text", duration_seconds=0.0)
        )
        choice_res = pipeline.process_turn(
            _sample_turn(turn_id="t_choice", input_method="choice", duration_seconds=0.0)
        )

    assert isinstance(voice_res, TurnResponseContract)
    assert voice_res.matchedMustWords == ["แฟลชไดรฟ์"]
    assert voice_res.hitBannedWords == ["ลืม"]
    assert len(voice_res.snipedHits) == 1
    assert voice_res.snipedHits[0].thrownByPlayerId == "p_boss"
    assert voice_res.snipedHits[0].bonusPoints == 20
    assert voice_res.stamp == "cap"
    assert 0 <= voice_res.aiScore <= 100
    assert voice_res.scoreBreakdown is not None
    assert voice_res.scoreBreakdown.maxTotal == 100
    assert voice_res.scoreBreakdown.judgeMax == 20

    assert text_res.inputMultiplier == pytest.approx(0.9)
    assert text_res.detScore == pytest.approx(0.0)
    assert text_res.aiScore < voice_res.aiScore

    # Choice inputs never trigger card words or sniped hits and use 0.6x multiplier
    assert choice_res.inputMultiplier == pytest.approx(0.6)
    assert choice_res.detScore == pytest.approx(0.0)
    assert choice_res.matchedMustWords == []
    assert choice_res.hitBannedWords == []
    assert choice_res.snipedHits == []


def test_pipeline_sanitizes_llm_control_chars_and_deduplicates_normalized_cards() -> None:
    class DirtyLLMClient:
        closed = False

        def close(self) -> None:
            self.closed = True

        def generate_cast_reply(self, prompt: CastPromptInput) -> CastReply:
            return CastReply(
                cast_id=prompt.cast_id,
                line="ข้ออ้าง\nนี้\u200bฟังไม่ขึ้น\tเลย!",
                score=6.0,
                score_delta=-5,
                pose="roast-laugh",
                provider="openrouter:" + ("x" * 90),
                fallback=False,
            )

    dirty = DirtyLLMClient()
    wrapped = FallbackLLMClient(primary=dirty)
    settings = WorkerSettings(_env_file=None, llm_mode="mock")
    with TurnPipeline(settings=settings, llm_client=wrapped, use_process_pool=False) as pipeline:
        res = pipeline.process_turn(_sample_turn())
    assert dirty.closed is True
    assert all("\n" not in r.line and "\u200b" not in r.line for r in res.replies)
    assert all(len(r.provider) <= 64 for r in res.replies)

    cpu = evaluate_turn_cpu_job(
        raw_transcript="Wi-Fi ล่มเพราะ Proxmox",
        must_words=["Proxmox", "proxmox"],
        banned_words=["Wi-Fi"],
        banned_cards=[("wi-fi", "p_1"), ("WI-FI", "p_1")],
        duration_seconds=8.0,
        input_method="voice",
        must_hit_points=3.0,
        banned_hit_points=-3.0,
        snipe_bonus=200,
    )
    assert len(cpu.must_hits) == 1
    assert len(cpu.banned_hits) == 1
    assert len(cpu.sniped_hits) == 1


def test_deterministic_titles() -> None:
    # Deterministic tie-break regardless of dict insertion order; zero score gets no champion badge
    titles_a = assign_round_titles(
        player_totals={"p_b": 700, "p_a": 700},
        banned_hits_by_player={"p_b": 1, "p_a": 1},
        snipe_hits_by_juror={"p_z": 2, "p_c": 2},
    )
    titles_b = assign_round_titles(
        player_totals={"p_a": 700, "p_b": 700},
        banned_hits_by_player={"p_a": 1, "p_b": 1},
        snipe_hits_by_juror={"p_c": 2, "p_z": 2},
    )
    assert titles_a == titles_b
    assert "เทพข้ออ้าง" in titles_a["p_a"]
    assert "มือสไนเปอร์" in titles_a["p_c"]

    zero_titles = assign_round_titles({"p_a": 0}, {}, {})
    assert zero_titles["p_a"] == []


def test_redis_consumer_end_to_end_room_isolation_idempotency_and_dlq() -> None:
    client = redis.Redis.from_url(
        os.getenv("REDIS_URL", "redis://127.0.0.1:6379"),
        decode_responses=True,
        socket_connect_timeout=1,
        socket_timeout=2,
    )
    try:
        client.ping()
    except redis.RedisError:
        if os.getenv("REQUIRE_REDIS") == "1":
            raise
        pytest.skip("Local Redis unavailable")

    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    run_id = uuid.uuid4().hex[:8]
    seed_int = int(run_id, 16)
    room_a = "".join(alphabet[(seed_int >> (i * 5)) & 31] for i in range(4))
    room_b = "".join(alphabet[((seed_int + 1) >> (i * 5)) & 31] for i in range(4))
    if room_b == room_a:
        room_b = "Z987"
    queue_key = f"ep:test:{run_id}:queue"
    dlq_key = f"ep:test:{run_id}:dlq"
    turn_id = f"turn_{run_id}"

    class CountingMockLLM(MockLLMClient):
        calls = 0

        def generate_cast_reply(self, prompt):
            self.calls += 1
            return super().generate_cast_reply(prompt)

    llm = CountingMockLLM()
    settings = WorkerSettings(_env_file=None, llm_mode="mock")
    pubsub = client.pubsub()
    pubsub.subscribe(f"ep:room:{room_a}:events")
    pubsub.get_message(timeout=1.0)

    try:
        with TurnPipeline(settings=settings, llm_client=llm, use_process_pool=False) as pipeline:
            consumer = RedisTurnConsumer(
                redis_client=client,
                pipeline=pipeline,
                queue_key=queue_key,
                dlq_key=dlq_key,
            )

            # 1. Enqueue valid turn for room A and consume
            req_a = _sample_turn(turn_id=turn_id, room_code=room_a)
            enqueue_turn_request(client, req_a, queue_key=queue_key)
            first = consumer.process_next_once(block_timeout_s=1)
            assert first is not None
            assert first.turnId == turn_id
            assert llm.calls == 3
            # Lock must be released after completion
            assert client.get(f"ep:turn:lock:{room_a}:{turn_id}") is None

            msg = pubsub.get_message(timeout=1.0)
            assert msg is not None and msg["type"] == "message"
            event = TurnScoredEvent.model_validate_json(msg["data"])
            assert event.result.turnId == turn_id

            # 2. Duplicate delivery in room A reuses cache without re-calling LLM
            enqueue_turn_request(client, req_a, queue_key=queue_key)
            second = consumer.process_next_once(block_timeout_s=1)
            assert second is not None
            assert second.aiScore == first.aiScore
            assert client.llen(f"ep:room:{room_a}:snipes:p_boss") == 1
            assert llm.calls == 3

            # 3. Same turnId in room B MUST NOT collide with room A cache
            req_b = _sample_turn(turn_id=turn_id, room_code=room_b)
            enqueue_turn_request(client, req_b, queue_key=queue_key)
            res_b = consumer.process_next_once(block_timeout_s=1)
            assert res_b is not None
            assert res_b.roomCode == room_b
            assert llm.calls == 6

            # 4. Invalid payload routes cleanly to DLQ
            client.rpush(queue_key, '{"broken": true}')
            bad = consumer.process_next_once(block_timeout_s=1)
            assert bad is None
            assert client.llen(dlq_key) == 1
    finally:
        pubsub.close()
        client.delete(
            queue_key,
            dlq_key,
            f"ep:turn:result:{room_a}:{turn_id}",
            f"ep:turn:lock:{room_a}:{turn_id}",
            f"ep:turn:result:{room_b}:{turn_id}",
            f"ep:turn:lock:{room_b}:{turn_id}",
            f"ep:room:{room_a}:credited:{turn_id}",
            f"ep:room:{room_b}:credited:{turn_id}",
            f"ep:room:{room_a}:snipes:p_boss",
            f"ep:room:{room_b}:snipes:p_boss",
            f"ep:room:{room_a}:seq",
            f"ep:room:{room_b}:seq",
        )
        client.close()
