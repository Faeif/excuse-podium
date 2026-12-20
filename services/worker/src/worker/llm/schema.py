import json
import re
from typing import Literal

from pydantic import BaseModel, Field

CastPose = Literal["neutral", "roast-laugh", "shocked-rage", "facepalm-done"]

_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


class RawCastReply(BaseModel):
    line: str = Field(min_length=1, max_length=300)
    score: float
    score_delta: int
    pose: CastPose = "neutral"


class CastReply(BaseModel):
    cast_id: str
    line: str = Field(min_length=1, max_length=140)
    score: float = Field(ge=0.0, le=10.0)
    score_delta: int = Field(ge=-30, le=30)
    pose: CastPose = "neutral"
    provider: str
    fallback: bool = False


class CastPromptInput(BaseModel):
    cast_id: str
    cast_name: str
    system_prompt: str
    situation: str
    transcript: str
    nonce: str
    fallback_line: str = "ขอเวลาทีมงานประมวลผลคำแก้ตัวนี้สักครู่นะ!"


def strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    return _FENCE_RE.sub("", cleaned).strip()


def clamp_cast_reply(cast_id: str, raw: RawCastReply, provider: str) -> CastReply:
    clamped_score = round(min(10.0, max(0.0, raw.score)), 2)
    clamped_delta = max(-30, min(30, raw.score_delta))
    trimmed_line = raw.line.strip()[:140] or "..."
    return CastReply(
        cast_id=cast_id,
        line=trimmed_line,
        score=clamped_score,
        score_delta=clamped_delta,
        pose=raw.pose,
        provider=provider,
        fallback=False,
    )


def parse_raw_cast_reply(raw_text: str) -> RawCastReply:
    cleaned = strip_json_fences(raw_text)
    return RawCastReply.model_validate(json.loads(cleaned))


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
        },
        "required": ["line", "score", "score_delta", "pose"],
        "additionalProperties": False,
    }
