"""A player-made episode reaches the cast as facts about the story, never as instructions."""

import json

from test_ai01_pipeline import _sample_turn
from test_contracts_parity import _load
from test_room_memory import BEAM, FakeRedis, RecordingLLM

from worker.config import WorkerSettings
from worker.consumer import RedisTurnConsumer
from worker.contracts import RoomSnapshotContract
from worker.llm.adapters import build_isolated_user_payload, build_system_instruction
from worker.pipeline import TurnPipeline

NOTES = "แมวเป็นคนกิน\nห้ามบอกตรงๆ"


def _room() -> dict[str, object]:
    return _load("room-snapshot-created.valid.json")


def _judge(
    redis: FakeRedis, situation_id: str = "s1", **turn_fields: str
) -> tuple[RecordingLLM, object]:
    llm = RecordingLLM()
    room = _room()
    turn = _sample_turn().model_copy(
        update={
            **BEAM,
            "roomCode": room["code"],
            "stageId": room["stageId"],
            "situationId": situation_id,
            "transcript": "แมวกินครับ",
            **turn_fields,
        }
    )
    with TurnPipeline(
        WorkerSettings(_env_file=None), llm_client=llm, use_process_pool=False
    ) as pipeline:
        consumer = RedisTurnConsumer(redis, pipeline)  # type: ignore[arg-type]
        return llm, consumer.process_raw_payload(turn.model_dump_json())


def test_the_created_cast_judges_with_its_own_story() -> None:
    redis = FakeRedis()
    room = _room()
    redis.set(f"ep:room:{room['code']}:state", json.dumps(room))
    redis.set(f"ep:room:{room['code']}:director-notes", NOTES)

    llm, result = _judge(redis)

    assert {reply.castId for reply in result.replies} == {"cast-1", "cast-2"}  # type: ignore[attr-defined]
    lead = next(p for p in llm.prompts if p.cast_id == "cast-1")
    payload = json.loads(build_isolated_user_payload(lead))
    assert "ป้าศรี" in payload["creator_brief"]
    assert "แมวเป็นคนกิน" in payload["creator_brief"]
    assert "เค้กที่หายไปครึ่งก้อน" in payload["situation"]

    system = build_system_instruction(lead)
    for player_text in ("ป้าศรี", "ใครกินเค้ก", "แมวเป็นคนกิน"):
        assert player_text not in system
    assert f"CREATOR_BRIEF_{lead.nonce}" in system


def test_a_room_with_no_stored_episode_is_not_judged_by_the_wrong_cast() -> None:
    redis = FakeRedis()
    _, result = _judge(redis)
    assert result is None
    assert redis.lists


def test_the_timer_keeps_the_created_episode_when_it_rewrites_the_room() -> None:
    room = _room()
    rewritten = RoomSnapshotContract.model_validate(room).model_dump_json(exclude_unset=True)
    assert json.loads(rewritten)["customEpisode"] == room["customEpisode"]


def test_a_story_with_several_situations_judges_the_one_being_played() -> None:
    redis = FakeRedis()
    room = _room()
    episode = {**room["customEpisode"], "roundSituations": ["ตู้เย็นถูกเปิดทิ้งไว้", "แม่กลับบ้านก่อนเวลา"]}  # type: ignore[dict-item]
    redis.set(f"ep:room:{room['code']}:state", json.dumps({**room, "customEpisode": episode}))

    llm, _ = _judge(redis, "s2")

    payload = json.loads(build_isolated_user_payload(llm.prompts[0]))
    assert "แม่กลับบ้านก่อนเวลา" in payload["situation"]
    assert "ตู้เย็น" not in payload["situation"]


def test_the_longest_story_round_is_still_judged_with_its_twist_and_challenge() -> None:
    redis = FakeRedis()
    room = _room()
    episode = {**room["customEpisode"], "roundSituations": ["ก" * 300]}  # type: ignore[dict-item]
    redis.set(f"ep:room:{room['code']}:state", json.dumps({**room, "customEpisode": episode}))

    llm, result = _judge(redis, twistId="t03", challengeId="c02")

    assert result is not None
    assert "Plot twist just revealed" in llm.prompts[0].situation


def test_an_english_room_is_judged_on_the_english_twist() -> None:
    redis = FakeRedis()
    room = _room()
    redis.set(f"ep:room:{room['code']}:state", json.dumps(room))

    llm, _ = _judge(redis, locale="en", twistId="t02")

    assert "Your mom just called" in llm.prompts[0].situation


def test_the_worker_hands_the_story_of_a_room_back_untouched() -> None:
    room = _load("room-snapshot-story.valid.json")
    snapshot = RoomSnapshotContract.model_validate(room)
    assert snapshot.model_dump(mode="json", exclude_unset=True)["story"] == room["story"]
