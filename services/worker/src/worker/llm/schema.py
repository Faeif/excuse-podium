import re
import secrets
import unicodedata
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, field_validator

CastPose = Literal["neutral", "roast-laugh", "shocked-rage", "facepalm-done"]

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
    transcript: str = Field(max_length=2000)
    display_name: str = Field(default="", max_length=32)
    previous_turns_summary: tuple[str, ...] = Field(default=(), max_length=3)
    nonce: str = Field(default_factory=lambda: secrets.token_hex(16))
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


def cast_reply_json_schema() -> dict[str, object]:
    return {
        "type": "object",
        "properties": {
            "line": {"type": "string"},
            "score": {"type": "number"},
            "score_delta": {"type": "integer"},
            "pose": {
                "type": "string",
                "enum": ["neutral", "roast-laugh", "shocked-rage", "facepalm-done"],
            },
            "challenge_done": {"type": "boolean"},
        },
        "required": ["line", "score", "score_delta", "pose", "challenge_done"],
        "additionalProperties": False,
    }
