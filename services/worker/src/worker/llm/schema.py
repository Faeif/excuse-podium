import json
import re
import secrets
import unicodedata
from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    field_validator,
    model_validator,
)

CastPose = Literal["neutral", "roast-laugh", "shocked-rage", "facepalm-done"]

JUDGE_TASTES = ("believable", "funny", "creative", "inCharacter")
# Four short numbers and their names, on top of the usual answer.
MARKS_EXTRA_TOKENS = 60

_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
# "ฮ่าๆๆๆๆๆๆ" can fill a whole line; three of anything is enough.
_LONG_REPEAT_RE = re.compile(r"([^\d\s])\1{3,}")
_NONCE_RE = re.compile(r"^[a-zA-Z0-9]{12,64}$")


def sanitize_cast_line(raw: str, fallback: str = "ขอเวลาคิดแป๊บนะ!", max_chars: int = 140) -> str:
    """Strip invisible Cf chars and flatten Cc control chars so LLM lines never fail wire schema."""
    cleaned_chars = [
        " " if unicodedata.category(ch) == "Cc" else ch
        for ch in raw
        if unicodedata.category(ch) != "Cf"
    ]
    text = _LONG_REPEAT_RE.sub(r"\1\1\1", unicodedata.normalize("NFC", "".join(cleaned_chars)))
    normalized = " ".join(text.split())[:max_chars]
    if normalized:
        return normalized
    return " ".join(fallback.split())[:max_chars] or "..."


class JudgeTasteContract(BaseModel):
    """How much each quality counts. Only the proportions matter."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    believable: StrictInt = Field(ge=0, le=100)
    funny: StrictInt = Field(ge=0, le=100)
    creative: StrictInt = Field(ge=0, le=100)
    inCharacter: StrictInt = Field(ge=0, le=100)

    @model_validator(mode="after")
    def looks_at_something(self) -> "JudgeTasteContract":
        if not any((self.believable, self.funny, self.creative, self.inCharacter)):
            raise ValueError("the judges must look at something")
        return self


class JudgeMarksContract(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    believable: float = Field(ge=0.0, le=10.0, allow_inf_nan=False)
    funny: float = Field(ge=0.0, le=10.0, allow_inf_nan=False)
    creative: float = Field(ge=0.0, le=10.0, allow_inf_nan=False)
    inCharacter: float = Field(ge=0.0, le=10.0, allow_inf_nan=False)


class RawCastReply(BaseModel):
    model_config = ConfigDict(extra="forbid")

    line: str = Field(min_length=1, max_length=300)
    score: float = Field(allow_inf_nan=False)
    score_delta: StrictInt
    pose: CastPose = "neutral"
    challenge_done: StrictBool | None = None

    @field_validator("line")
    @classmethod
    def reject_blank_line(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("line must contain non-whitespace characters")
        return stripped


class CastReply(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cast_id: str
    line: str = Field(min_length=1, max_length=140)
    score: float = Field(ge=0.0, le=10.0, allow_inf_nan=False)
    score_delta: StrictInt = Field(ge=-30, le=30)
    pose: CastPose = "neutral"
    challenge_done: StrictBool | None = None
    provider: str
    fallback: bool = False
    marks: JudgeMarksContract | None = None


# Notes 1000 + three cast lines + title and tagline + JSON escaping
CREATOR_BRIEF_MAX_CHARS = 4000
# A story round (300) plus its plot twist and challenge.
SITUATION_MAX_CHARS = 1000


class CastPromptInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cast_id: str = Field(min_length=1, max_length=64)
    cast_name: str = Field(min_length=1, max_length=64)
    system_prompt: str = Field(min_length=1, max_length=4000)
    situation: str = Field(min_length=1, max_length=SITUATION_MAX_CHARS)
    creator_brief: str = Field(default="", max_length=CREATOR_BRIEF_MAX_CHARS)
    custom_judge_rule: str = Field(default="", max_length=120)
    transcript: str = Field(max_length=2000)
    display_name: str = Field(default="", max_length=32)
    previous_turns_summary: tuple[str, ...] = Field(default=(), max_length=3)
    nonce: str = Field(default_factory=lambda: secrets.token_hex(16))
    taste: JudgeTasteContract | None = None
    fallback_line: str = "ขอเวลาทีมงานประมวลผลคำแก้ตัวนี้สักครู่นะ!"

    @field_validator("nonce")
    @classmethod
    def validate_nonce(cls, value: str) -> str:
        if not _NONCE_RE.match(value):
            raise ValueError("nonce must be 12-64 alphanumeric characters")
        return value


def strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    return _FENCE_RE.sub("", cleaned).strip()


def clamp_cast_reply(
    cast_id: str,
    raw: RawCastReply,
    provider: str,
    *,
    fallback_line: str = "ขอเวลาคิดแป๊บนะ!",
) -> CastReply:
    clamped_score = round(min(10.0, max(0.0, raw.score)), 2)
    clamped_delta = max(-30, min(30, raw.score_delta))
    trimmed_line = sanitize_cast_line(raw.line, fallback=fallback_line, max_chars=140)
    return CastReply(
        cast_id=cast_id,
        line=trimmed_line,
        score=clamped_score,
        score_delta=clamped_delta,
        pose=raw.pose,
        challenge_done=raw.challenge_done,
        provider=provider[:64],
        fallback=False,
    )


def parse_raw_cast_reply(raw_text: str) -> RawCastReply:
    cleaned = strip_json_fences(raw_text)
    return RawCastReply.model_validate_json(cleaned)


def _clamped_marks(raw: object) -> JudgeMarksContract:
    if not isinstance(raw, dict) or set(raw) != set(JUDGE_TASTES):
        raise ValueError("marks must cover every quality once")
    return JudgeMarksContract.model_validate(
        {
            name: min(10.0, max(0.0, mark)) if isinstance(mark, int | float) else mark
            for name, mark in raw.items()
        }
    )


def weigh_marks(marks: JudgeMarksContract, taste: JudgeTasteContract) -> float:
    """The room's own proportions turn the four marks into one score; the AI never sees them."""
    weights = [getattr(taste, name) for name in JUDGE_TASTES]
    total = sum(w * getattr(marks, n) for w, n in zip(weights, JUDGE_TASTES, strict=True))
    return total / sum(weights)


def read_cast_reply(prompt: CastPromptInput, raw_text: str, provider: str) -> CastReply:
    if prompt.taste is None:
        raw, marks = parse_raw_cast_reply(raw_text), None
    else:
        data = json.loads(strip_json_fences(raw_text))
        if not isinstance(data, dict):
            raise ValueError("cast reply must be a JSON object")
        marks = _clamped_marks(data.pop("marks", None))
        raw = RawCastReply.model_validate({**data, "score": weigh_marks(marks, prompt.taste)})
    reply = clamp_cast_reply(prompt.cast_id, raw, provider, fallback_line=prompt.fallback_line)
    return reply.model_copy(update={"marks": marks})


def cast_reply_json_schema(*, by_taste: bool = False) -> dict[str, object]:
    schema = _overall_reply_schema()
    if not by_taste:
        return schema
    marks = {
        "type": "object",
        "properties": {name: {"type": "number"} for name in JUDGE_TASTES},
        "required": list(JUDGE_TASTES),
        "additionalProperties": False,
    }
    properties = {k: v for k, v in schema["properties"].items() if k != "score"}
    return {
        **schema,
        "properties": {**properties, "marks": marks},
        "required": [*(name for name in schema["required"] if name != "score"), "marks"],
    }


def _overall_reply_schema() -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {
            # First, so it is answered from the speech and not from the line written after it.
            "challenge_done": {"type": "boolean"},
            "line": {"type": "string"},
            "score": {"type": "number"},
            "score_delta": {"type": "integer"},
            "pose": {
                "type": "string",
                "enum": ["neutral", "roast-laugh", "shocked-rage", "facepalm-done"],
            },
        },
        "required": ["challenge_done", "line", "score", "score_delta", "pose"],
        "additionalProperties": False,
    }
