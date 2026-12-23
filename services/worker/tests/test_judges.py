"""The room says what its judges reward; our own code does the weighing."""

import json

import pytest
from test_ai01_pipeline import _sample_turn
from test_llm_and_scoring import make_prompt

from worker.config import WorkerSettings
from worker.contracts import GameRulesContract, TurnResponseContract
from worker.llm.adapters import MockLLMClient
from worker.llm.schema import (
    CastPromptInput,
    CastReply,
    JudgeTasteContract,
    cast_reply_json_schema,
    read_cast_reply,
)
from worker.pipeline import TurnPipeline
from worker.scenarios import ScenarioLoader

MARKS = {"believable": 2, "funny": 10, "creative": 6, "inCharacter": 4}
FUNNY_ONLY = {"believable": 0, "funny": 100, "creative": 0, "inCharacter": 0}
SOLID_ONLY = {"believable": 100, "funny": 0, "creative": 0, "inCharacter": 0}


def _answer(**changes: object) -> str:
    return json.dumps(
        {"line": "ฮาแต่ไม่เชื่อ", "marks": MARKS, "score_delta": 5, "pose": "neutral", **changes}
    )


class MarkingLLM(MockLLMClient):
    def generate_cast_reply(self, prompt: CastPromptInput) -> CastReply:
        self.seen = prompt
        if prompt.taste is None:
            return super().generate_cast_reply(prompt)
        return read_cast_reply(prompt, _answer(), "test")


def _play(judges: dict[str, object] | None) -> tuple[TurnResponseContract, CastPromptInput]:
    rules = json.loads(ScenarioLoader().load_rules().model_dump_json(exclude_none=True))
    if judges:
        rules["scoring"]["judges"] = judges
    llm = MarkingLLM()
    with TurnPipeline(
        WorkerSettings(_env_file=None), llm_client=llm, use_process_pool=False
    ) as pipeline:
        result = pipeline.process_turn(
            _sample_turn(), rules=GameRulesContract.model_validate(rules)
        )
    return result, llm.seen


def test_the_same_excuse_wins_or_loses_by_what_the_room_rewards() -> None:
    funny, _ = _play({"mood": "normal", "taste": FUNNY_ONLY})
    solid, _ = _play({"mood": "normal", "taste": SOLID_ONLY})
    assert [reply.score for reply in funny.replies] == [10.0] * len(funny.replies)
    assert [reply.score for reply in solid.replies] == [2.0] * len(solid.replies)
    assert funny.aiScore > solid.aiScore
    assert funny.marks is not None
    assert funny.marks.model_dump() == MARKS


def test_a_room_that_did_not_choose_is_judged_as_before() -> None:
    result, prompt = _play(None)
    assert result.marks is None
    assert prompt.taste is None
    assert "schema: score (0-10), score_delta (-30..30), pose." in prompt.system_prompt
    assert "score" in cast_reply_json_schema()["required"]


def test_mood_changes_what_the_judges_are_told() -> None:
    said = {mood: _play({"mood": mood})[1].system_prompt for mood in ("kind", "normal", "harsh")}
    assert len(set(said.values())) == 3


def test_marks_out_of_range_are_pulled_back_and_missing_ones_refused() -> None:
    prompt = make_prompt().model_copy(
        update={"taste": JudgeTasteContract.model_validate(FUNNY_ONLY)}
    )
    wild = read_cast_reply(prompt, _answer(marks={**MARKS, "funny": 99}), "test")
    assert wild.score == 10.0
    for bad in (None, {"funny": 9}, {**MARKS, "secret": 10}, {**MARKS, "funny": "ten"}):
        with pytest.raises(ValueError):
            read_cast_reply(prompt, _answer(marks=bad), "test")
