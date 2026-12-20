"""Pydantic v2 mirror of @ep/contracts runtime schemas (camelCase wire format).

Contract parity with TypeScript Zod schemas is enforced in CI by parsing the exact same
golden fixtures in `packages/contracts/fixtures/*.json`.
"""

import re
import unicodedata
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictFloat,
    StrictInt,
    field_validator,
    model_validator,
)

from .llm.schema import CastPose

RoomPhase = Literal[
    "LOBBY",
    "EYECATCH",
    "SABOTAGE",
    "PREP",
    "TWIST",
    "CHALLENGE",
    "SHOWTIME",
    "RUNOFF",
    "RESULTS",
    "CLOSED",
]
RoomMode = Literal["party", "solo", "online"]
Locale = Literal["th", "en"]
PlayerRole = Literal["host", "defendant", "jury", "bot"]
EpisodeBlockKind = Literal["scene", "narrator", "interlude", "branch", "ending"]

# \Z instead of $ so trailing newlines are strictly rejected (matches JS regex)
_ROOM_CODE_RE = re.compile(r"^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}\Z")
_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\Z")
_ASSET_ID_RE = re.compile(r"^[a-z]+(?:\.[a-z0-9-]+)+\Z")
_STORAGE_KEY_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9/_\-.]{0,255}\Z")
_WHITESPACE_CTRL_RE = re.compile(r"[\r\n\t]+")
_MULTI_SPACE_RE = re.compile(r"\s+")
_DEDUP_SUFFIX_RE = re.compile(r" #[1-9]\d?\Z")
_ALLOWED_BASE_PUNCT = set(" ._-")
_INVISIBLE_FILLERS = {"\u034f", "\u115f", "\u1160", "\u3164", "\uffa0"} | {
    chr(cp) for cp in range(0xFE00, 0xFE10)
}

FiniteNumber = Annotated[StrictInt | StrictFloat, Field(allow_inf_nan=False)]


def _has_control_or_invisible(text: str) -> bool:
    return any(unicodedata.category(ch) in ("Cc", "Cf") for ch in text)


def _clean_single_line(min_len: int, max_len: int):
    def _validate(value: str) -> str:
        if _has_control_or_invisible(value):
            raise ValueError("must not contain control or invisible characters")
        trimmed = value.strip()
        if not (min_len <= len(trimmed) <= max_len):
            raise ValueError(f"length must be between {min_len} and {max_len} characters")
        return trimmed

    return _validate


def _validate_transcript(value: str) -> str:
    if _has_control_or_invisible(value):
        raise ValueError("transcript must not contain control or invisible characters")
    if len(value) > 600:
        raise ValueError("transcript exceeds 600 characters")
    return value


def _validate_storage_key(value: str | None) -> str | None:
    if value is None:
        return None
    if not _STORAGE_KEY_RE.match(value) or ".." in value:
        raise ValueError("invalid storage object key")
    return value


WordText = Annotated[str, AfterValidator(_clean_single_line(1, 40))]
CastLineText = Annotated[str, AfterValidator(_clean_single_line(1, 140))]
TranscriptText = Annotated[str, AfterValidator(_validate_transcript)]


def sanitize_display_name(raw: str) -> str:
    normalized = unicodedata.normalize("NFC", raw).replace("\u0e4d\u0e32", "\u0e33")
    normalized = _WHITESPACE_CTRL_RE.sub(" ", normalized)
    cleaned = "".join(
        ch
        for ch in normalized
        if unicodedata.category(ch) not in ("Cf", "Cc") and ch not in _INVISIBLE_FILLERS
    )
    return _MULTI_SPACE_RE.sub(" ", cleaned).strip()


def _validate_display_name(value: str) -> str:
    cleaned = sanitize_display_name(value)
    if not (2 <= len(cleaned) <= 16):
        raise ValueError("displayName must be 2-16 visible characters")
    base = _DEDUP_SUFFIX_RE.sub("", cleaned)
    if "#" in base:
        raise ValueError("displayName may only use '#' in trailing dedup suffix")
    min_base = 2 if base == cleaned else 1
    if len(base) < min_base:
        raise ValueError("displayName base is too short")
    if unicodedata.category(base[0]).startswith("M"):
        raise ValueError("displayName cannot start with a combining mark")
    has_alnum = False
    for ch in base:
        cat = unicodedata.category(ch)
        if cat.startswith(("L", "N")):
            has_alnum = True
        elif cat.startswith("M") or ch in _ALLOWED_BASE_PUNCT:
            continue
        else:
            raise ValueError(f"displayName contains disallowed character: {ch!r}")
    if not has_alnum:
        raise ValueError("displayName must contain at least one letter or digit")
    return cleaned


class _StrictContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PlayerContract(_StrictContractModel):
    id: str = Field(min_length=1, max_length=64)
    seat: StrictInt = Field(ge=0, le=64)
    role: PlayerRole
    displayName: str
    connected: StrictBool
    avatarId: str | None = None

    @field_validator("displayName")
    @classmethod
    def check_display_name(cls, value: str) -> str:
        return _validate_display_name(value)

    @field_validator("avatarId", mode="before")
    @classmethod
    def reject_explicit_null_avatar_id(cls, value: object) -> object:
        # Match TS AssetId.optional(): omit when absent, reject explicit JSON null
        if value is None:
            raise ValueError("avatarId must be omitted rather than null")
        return value

    @field_validator("avatarId")
    @classmethod
    def check_avatar_id(cls, value: str | None) -> str | None:
        if value is not None and not _ASSET_ID_RE.match(value):
            raise ValueError("invalid avatarId")
        return value


class SabotageCardEntryContract(_StrictContractModel):
    id: str = Field(min_length=1, max_length=64)
    kind: Literal["must", "banned"]
    word: WordText
    targetSeat: StrictInt = Field(ge=1, le=16)
    thrownByPlayerId: str = Field(min_length=1, max_length=64)


class ScoreEntryContract(_StrictContractModel):
    playerId: str = Field(min_length=1, max_length=64)
    aiScore: FiniteNumber = Field(ge=0.0, le=100.0)
    crowdScore: FiniteNumber = Field(ge=0.0, le=100.0)
    totalScore: FiniteNumber = Field(ge=0.0, le=100.0)


class RulesSecondsContract(_StrictContractModel):
    eyecatch: StrictInt = Field(gt=0)
    sabotage: StrictInt = Field(gt=0)
    challengePick: StrictInt = Field(gt=0)
    prep: StrictInt = Field(gt=0)
    record: StrictInt = Field(gt=0)
    twist: StrictInt = Field(gt=0)
    reconnect: StrictInt = Field(gt=0)


class RulesPointsContract(_StrictContractModel):
    mustSay: StrictInt
    banned: StrictInt
    challenge: StrictInt
    predictCorrect: StrictInt
    juryTop: list[StrictInt] = Field(min_length=1)


class RulesLimitsContract(_StrictContractModel):
    sabotagePerJuror: StrictInt = Field(gt=0)
    sabotagePerDefendant: StrictInt = Field(gt=0)
    challengeChoices: StrictInt = Field(gt=0)
    heckleMaxChars: StrictInt = Field(gt=0)
    heckleCooldownSeconds: StrictInt = Field(gt=0)
    createCardMaxChars: StrictInt = Field(gt=0)
    twistsPerRound: StrictInt = Field(ge=0)


class RulesScoringContract(_StrictContractModel):
    aiWeight: FiniteNumber = Field(ge=0.0, le=1.0)
    crowdWeight: FiniteNumber = Field(ge=0.0, le=1.0)
    runoffGap: FiniteNumber = Field(ge=0.0)

    @model_validator(mode="after")
    def weights_sum_to_one(self) -> "RulesScoringContract":
        if abs((self.aiWeight + self.crowdWeight) - 1.0) >= 1e-9:
            raise ValueError("aiWeight + crowdWeight must equal 1")
        return self


class GameRulesContract(_StrictContractModel):
    defendantsPerRound: StrictInt = Field(ge=1)
    seconds: RulesSecondsContract
    points: RulesPointsContract
    limits: RulesLimitsContract
    scoring: RulesScoringContract


class EpisodeRunRefContract(_StrictContractModel):
    episodeId: str
    blockIndex: StrictInt = Field(ge=0)
    blockKind: EpisodeBlockKind

    @field_validator("episodeId")
    @classmethod
    def check_episode_id(cls, value: str) -> str:
        if not _SLUG_RE.match(value):
            raise ValueError("invalid episodeId")
        return value


class RoomSnapshotContract(_StrictContractModel):
    code: str
    mode: RoomMode
    locale: Locale
    stageId: str
    phase: RoomPhase
    seq: StrictInt = Field(ge=0)
    serverNow: StrictInt = Field(ge=0)
    phaseEndsAt: StrictInt | None = Field(ge=0)
    players: list[PlayerContract] = Field(max_length=64)
    activeDefendantSeat: StrictInt | None = Field(ge=1, le=16)
    sabotageCards: list[SabotageCardEntryContract] = Field(max_length=32)
    scores: list[ScoreEntryContract] = Field(max_length=16)
    rules: GameRulesContract
    readyPlayerIds: list[str] | None = Field(default=None, max_length=16)
    episodeRun: EpisodeRunRefContract | None = None

    @field_validator("readyPlayerIds", mode="before")
    @classmethod
    def reject_explicit_null_ready_player_ids(cls, value: object) -> object:
        if value is None:
            raise ValueError("readyPlayerIds must be omitted rather than null")
        return value

    @field_validator("readyPlayerIds")
    @classmethod
    def check_ready_player_ids(cls, value: list[str] | None) -> list[str] | None:
        if value is not None:
            for pid in value:
                if not isinstance(pid, str) or not (1 <= len(pid) <= 64):
                    raise ValueError("invalid readyPlayerId")
        return value

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str) -> str:
        if not _ROOM_CODE_RE.match(value):
            raise ValueError("invalid room code")
        return value

    @field_validator("stageId")
    @classmethod
    def check_stage_id(cls, value: str) -> str:
        if not _SLUG_RE.match(value):
            raise ValueError("invalid stageId")
        return value


class TurnRequestContract(_StrictContractModel):
    turnId: str = Field(min_length=1, max_length=64)
    roomCode: str
    stageId: str
    situationId: str
    locale: Locale
    seat: StrictInt = Field(ge=1, le=16)
    playerId: str = Field(min_length=1, max_length=64)
    displayName: str
    transcript: TranscriptText
    audioClipKey: str | None
    durationSeconds: FiniteNumber = Field(ge=0.0, le=60.0)
    mustWords: list[WordText] = Field(max_length=6)
    bannedWords: list[WordText] = Field(max_length=6)
    challengeId: str | None

    @field_validator("roomCode")
    @classmethod
    def check_room_code(cls, value: str) -> str:
        if not _ROOM_CODE_RE.match(value):
            raise ValueError("invalid roomCode")
        return value

    @field_validator("stageId", "situationId")
    @classmethod
    def check_slugs(cls, value: str) -> str:
        if not _SLUG_RE.match(value):
            raise ValueError("invalid slug")
        return value

    @field_validator("audioClipKey")
    @classmethod
    def check_audio_clip_key(cls, value: str | None) -> str | None:
        return _validate_storage_key(value)

    @field_validator("challengeId")
    @classmethod
    def check_challenge_id(cls, value: str | None) -> str | None:
        if value is not None and not _SLUG_RE.match(value):
            raise ValueError("invalid challengeId")
        return value

    @field_validator("displayName")
    @classmethod
    def check_display_name(cls, value: str) -> str:
        return _validate_display_name(value)


class CastReplyWireContract(_StrictContractModel):
    castId: str
    line: CastLineText
    score: FiniteNumber = Field(ge=0.0, le=10.0)
    scoreDelta: StrictInt = Field(ge=-30, le=30)
    pose: CastPose
    provider: str = Field(min_length=1, max_length=64)
    fallback: StrictBool

    @field_validator("castId")
    @classmethod
    def check_cast_id(cls, value: str) -> str:
        if not _SLUG_RE.match(value):
            raise ValueError("invalid castId")
        return value


class TurnResponseContract(_StrictContractModel):
    turnId: str = Field(min_length=1, max_length=64)
    roomCode: str
    seat: StrictInt = Field(ge=1, le=16)
    transcript: TranscriptText
    replies: list[CastReplyWireContract] = Field(min_length=3, max_length=3)
    leadTtsAudioKey: str | None
    detScore: FiniteNumber = Field(ge=-50.0, le=50.0)
    aiScore: FiniteNumber = Field(ge=0.0, le=100.0)
    injectionDetected: StrictBool
    matchedMustWords: list[WordText] = Field(max_length=6)
    hitBannedWords: list[WordText] = Field(max_length=6)

    @field_validator("roomCode")
    @classmethod
    def check_room_code(cls, value: str) -> str:
        if not _ROOM_CODE_RE.match(value):
            raise ValueError("invalid roomCode")
        return value

    @field_validator("leadTtsAudioKey")
    @classmethod
    def check_tts_key(cls, value: str | None) -> str | None:
        return _validate_storage_key(value)


class _BaseSseEvent(_StrictContractModel):
    roomCode: str
    seq: StrictInt = Field(ge=0)
    serverNow: StrictInt = Field(ge=0)

    @field_validator("roomCode")
    @classmethod
    def check_room_code(cls, value: str) -> str:
        if not _ROOM_CODE_RE.match(value):
            raise ValueError("invalid roomCode")
        return value


class RoomSnapshotEvent(_BaseSseEvent):
    type: Literal["room.snapshot"]
    snapshot: RoomSnapshotContract


class PhaseChangedEvent(_BaseSseEvent):
    type: Literal["phase.changed"]
    phase: RoomPhase
    phaseEndsAt: StrictInt | None = Field(ge=0)
    activeDefendantSeat: StrictInt | None = Field(ge=1, le=16)
    readyPlayerIds: list[str] | None = Field(default=None, max_length=16)

    @field_validator("readyPlayerIds", mode="before")
    @classmethod
    def reject_explicit_null_ready_player_ids(cls, value: object) -> object:
        if value is None:
            raise ValueError("readyPlayerIds must be omitted rather than null")
        return value

    @field_validator("readyPlayerIds")
    @classmethod
    def check_ready_player_ids(cls, value: list[str] | None) -> list[str] | None:
        if value is not None:
            for pid in value:
                if not isinstance(pid, str) or not (1 <= len(pid) <= 64):
                    raise ValueError("invalid readyPlayerId")
        return value


class PlayerJoinedEvent(_BaseSseEvent):
    type: Literal["player.joined"]
    player: PlayerContract


class PlayerLeftEvent(_BaseSseEvent):
    type: Literal["player.left"]
    playerId: str = Field(min_length=1, max_length=64)
    reason: Literal["disconnect", "kicked", "left"]


class CardThrownEvent(_BaseSseEvent):
    type: Literal["card.thrown"]
    card: SabotageCardEntryContract
    reassigned: StrictBool


class ChallengePickedEvent(_BaseSseEvent):
    type: Literal["challenge.picked"]
    seat: StrictInt = Field(ge=1, le=16)
    challengeId: str
    autoPicked: StrictBool

    @field_validator("challengeId")
    @classmethod
    def check_challenge_id(cls, value: str) -> str:
        if not _SLUG_RE.match(value):
            raise ValueError("invalid challengeId")
        return value


class TurnScoredEvent(_BaseSseEvent):
    type: Literal["turn.scored"]
    result: TurnResponseContract


class VoteUpdatedEvent(_BaseSseEvent):
    type: Literal["vote.updated"]
    seat: StrictInt = Field(ge=1, le=16)
    capCount: StrictInt = Field(ge=0)
    savedCount: StrictInt = Field(ge=0)


class ReactionBurstEvent(_BaseSseEvent):
    type: Literal["reaction.burst"]
    stickerId: str
    count: StrictInt = Field(ge=1, le=50)
    believabilityPole: StrictInt | None = Field(default=None, ge=-100, le=100)

    @field_validator("believabilityPole", mode="before")
    @classmethod
    def reject_explicit_null_pole(cls, value: object) -> object:
        if value is None:
            raise ValueError("believabilityPole must be omitted rather than null")
        return value

    @field_validator("stickerId")
    @classmethod
    def check_sticker_id(cls, value: str) -> str:
        if not _ASSET_ID_RE.match(value):
            raise ValueError("invalid stickerId")
        return value


class RoomClosedEvent(_BaseSseEvent):
    type: Literal["room.closed"]
    reason: Literal["host_closed", "idle_timeout", "finished"]


SSEEventContract = Annotated[
    RoomSnapshotEvent
    | PhaseChangedEvent
    | PlayerJoinedEvent
    | PlayerLeftEvent
    | CardThrownEvent
    | ChallengePickedEvent
    | TurnScoredEvent
    | VoteUpdatedEvent
    | ReactionBurstEvent
    | RoomClosedEvent,
    Field(discriminator="type"),
]
