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
    JsonValue,
    StrictBool,
    StrictFloat,
    StrictInt,
    StringConstraints,
    field_validator,
    model_validator,
)

from .llm.schema import CastPose, JudgeMarksContract, JudgeTasteContract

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
FlowStep = Literal["SABOTAGE", "CHALLENGE", "PREP", "TWIST"]
RoomMode = Literal["party", "solo", "online"]
RoomFormat = Literal["classic", "alibi-sync", "courtroom-duel"]
JudgeArchetype = Literal[
    "classic",
    "narcissist",
    "mishearer",
    "fortuneteller",
    "feuding",
    "impatient",
    "pet",
]
Locale = Literal["th", "en"]
PlayerRole = Literal["host", "defendant", "jury", "bot"]
TurnInputMethod = Literal["voice", "text", "choice"]
TurnStamp = Literal["saved", "cap", "chaos"]
StoryBlockKind = Literal["narrator", "scene", "interlude", "branch", "ending"]
SceneInputMode = Literal["simultaneous_clip", "live_turn", "ai_dialogue", "chain_turn"]
RemixPolicy = Literal["off", "template", "full"]

# \Z instead of $ so trailing newlines are strictly rejected (matches JS regex)
_ROOM_CODE_RE = re.compile(r"^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}\Z")
_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\Z")
_ASSET_ID_RE = re.compile(r"^[a-z]+(?:\.[a-z0-9-]+)+\Z")
_STORAGE_KEY_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9/_\-.]{0,255}\Z")
_YOUTUBE_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}\Z")
_LOCALE_CODE_RE = re.compile(r"^[a-z]{2,3}(?:-[A-Za-z]{2,4})?\Z")
_SOURCE_HASH_RE = re.compile(r"^[a-f0-9]{16,64}\Z")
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


def _validate_slug(value: str) -> str:
    if len(value) > 64 or not _SLUG_RE.match(value):
        raise ValueError("invalid slug")
    return value


PersonaText = Annotated[str, AfterValidator(_clean_single_line(1, 160))]
WordText = Annotated[str, AfterValidator(_clean_single_line(1, 40))]
JudgeRuleText = Annotated[str, AfterValidator(_clean_single_line(1, 120))]
CastLineText = Annotated[str, AfterValidator(_clean_single_line(1, 140))]
TranscriptText = Annotated[str, AfterValidator(_validate_transcript)]
SlugText = Annotated[str, AfterValidator(_validate_slug)]
ScenarioText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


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
    wantsStage: StrictBool = False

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


class ChallengeSelectionContract(_StrictContractModel):
    seat: StrictInt = Field(ge=1, le=16)
    challengeId: SlugText
    autoPicked: StrictBool


class RecordingSeatContract(_StrictContractModel):
    seat: StrictInt = Field(ge=1, le=16)
    levels: list[Annotated[StrictInt, Field(ge=0, le=100)]] = Field(
        default_factory=list, max_length=8
    )
    levelAt: StrictInt | None = Field(default=None, ge=0)
    status: Literal["recording", "uploaded", "typed", "failed"]

    @field_validator("levelAt", mode="before")
    @classmethod
    def reject_explicit_null_level_at(cls, value: object) -> object:
        if value is None:
            raise ValueError("levelAt must be omitted rather than null")
        return value


class RecordingWindowContract(_StrictContractModel):
    id: StrictInt = Field(ge=0)
    stage: Literal["capturing", "finalizing"]
    captureEndsAt: StrictInt = Field(ge=0)


class ChallengePromptContract(_StrictContractModel):
    id: SlugText
    category: Literal["self-sabotage", "voice", "odd-rule", "constraint"]
    title: ScenarioText
    rule: ScenarioText


class SabotageWordsContract(_StrictContractModel):
    must: list[WordText] = Field(min_length=1)
    banned: list[WordText] = Field(min_length=1)


class CastPersonaContract(_StrictContractModel):
    want: PersonaText
    secret: PersonaText
    softSpot: PersonaText
    bonds: dict[SlugText, PersonaText]


class TwistPromptContract(_StrictContractModel):
    id: SlugText
    text: CastLineText


class DeckContentContract(_StrictContractModel):
    sabotage: SabotageWordsContract
    challenges: list[ChallengePromptContract] = Field(min_length=1)
    twists: list[TwistPromptContract] = Field(min_length=1)


class ScoreEntryContract(_StrictContractModel):
    playerId: str = Field(min_length=1, max_length=64)
    aiScore: StrictInt = Field(ge=0, le=1000)
    crowdScore: StrictInt = Field(ge=0, le=1000)
    totalScore: StrictInt = Field(ge=0, le=1000)
    runoffVotes: StrictInt | None = Field(default=None, ge=0)
    mysteryHidden: StrictBool
    titles: list[WordText] = Field(max_length=4)


class StoryCarryOverContract(_StrictContractModel):
    meters: dict[SlugText, FiniteNumber] = Field(max_length=8)
    items: list[WordText] = Field(max_length=2)
    memoryQuotes: list[CastLineText] = Field(max_length=3)
    secretsUnlocked: list[SlugText] = Field(max_length=8)


class EpisodeRunStateContract(_StrictContractModel):
    episodeId: SlugText
    currentBlockId: SlugText
    currentBlockKind: StoryBlockKind
    visitedBlockIds: list[SlugText] = Field(min_length=1, max_length=16)
    carryOver: StoryCarryOverContract
    unlockedEndingId: SlugText | None


class RulesSecondsContract(_StrictContractModel):
    eyecatch: StrictInt = Field(gt=0)
    sabotage: StrictInt = Field(gt=0)
    challengePick: StrictInt = Field(gt=0)
    prep: StrictInt = Field(gt=0)
    record: StrictInt = Field(gt=0)
    recordUpload: StrictInt | None = Field(default=None, gt=0)
    verdict: StrictInt | None = Field(default=None, gt=0)
    twist: StrictInt = Field(gt=0)
    reconnect: StrictInt = Field(gt=0)

    @field_validator("recordUpload", "verdict", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("optional seconds must be omitted rather than null")
        return value


class RulesPointsContract(_StrictContractModel):
    mustSay: StrictInt
    banned: StrictInt
    challenge: StrictInt
    snipeBonus: StrictInt
    predictCorrect: StrictInt
    juryTop: list[StrictInt] = Field(min_length=1)


class ReactionTimingContract(_StrictContractModel):
    batchMs: StrictInt = Field(gt=0)
    cooldownMs: StrictInt = Field(gt=0)


class RulesLimitsContract(_StrictContractModel):
    reaction: ReactionTimingContract | None = None
    sabotagePerJuror: StrictInt = Field(gt=0)
    sabotagePerDefendant: StrictInt = Field(gt=0)
    challengeChoices: StrictInt = Field(gt=0)
    heckleMaxChars: StrictInt = Field(gt=0)
    heckleCooldownSeconds: StrictInt = Field(gt=0)
    createCardMaxChars: StrictInt = Field(gt=0)
    twistsPerRound: StrictInt = Field(ge=0)


class RulesInputMultipliersContract(_StrictContractModel):
    voice: FiniteNumber = Field(gt=0.0, le=2.0)
    text: FiniteNumber = Field(gt=0.0, le=2.0)
    choice: FiniteNumber = Field(gt=0.0, le=2.0)


class JudgeStyleContract(_StrictContractModel):
    mood: Literal["kind", "normal", "harsh"]
    taste: JudgeTasteContract | None = None
    archetype: JudgeArchetype | None = None
    customRule: JudgeRuleText | None = None

    @field_validator("archetype", "customRule", mode="before")
    @classmethod
    def reject_explicit_null_judge_extras(cls, value: object) -> object:
        if value is None:
            raise ValueError("optional judge fields must be omitted rather than null")
        return value


class RulesScoringContract(_StrictContractModel):
    aiWeight: FiniteNumber = Field(ge=0.0, le=1.0)
    crowdWeight: FiniteNumber = Field(ge=0.0, le=1.0)
    crowdPriorVotes: FiniteNumber = Field(gt=0.0)
    runoffGap: FiniteNumber = Field(ge=0.0)
    inputMultipliers: RulesInputMultipliersContract
    judges: JudgeStyleContract | None = None

    @model_validator(mode="after")
    def weights_sum_to_one(self) -> "RulesScoringContract":
        if abs((self.aiWeight + self.crowdWeight) - 1.0) >= 1e-9:
            raise ValueError("aiWeight + crowdWeight must equal 1")
        return self


class GameRulesContract(_StrictContractModel):
    defendantsPerRound: StrictInt = Field(ge=1)
    flow: list[FlowStep] = Field(
        default_factory=lambda: ["SABOTAGE", "CHALLENGE", "PREP", "TWIST"], min_length=1
    )
    turnOrder: Literal["oneByOne", "together"] = "together"
    format: RoomFormat | None = None
    seconds: RulesSecondsContract
    points: RulesPointsContract
    limits: RulesLimitsContract
    scoring: RulesScoringContract

    @field_validator("format", mode="before")
    @classmethod
    def reject_explicit_null_format(cls, value: object) -> object:
        if value is None:
            raise ValueError("format must be omitted rather than null")
        return value

    @field_validator("flow")
    @classmethod
    def flow_steps_are_unique(cls, steps: list[FlowStep]) -> list[FlowStep]:
        if len(set(steps)) != len(steps):
            raise ValueError("flow repeats a step")
        return steps


class CreatedCastTextContract(_StrictContractModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    bio: Annotated[str, StringConstraints(strip_whitespace=True, min_length=4, max_length=160)]


class CreatedEpisodeTextContract(_StrictContractModel):
    locale: Locale
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]
    tagline: Annotated[str, StringConstraints(strip_whitespace=True, min_length=4, max_length=140)]
    situation: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=8, max_length=240)
    ]
    cast: dict[SlugText, CreatedCastTextContract]
    blockTitles: dict[SlugText, str]


class CreatedCastMemberContract(_StrictContractModel):
    id: SlugText
    role: Literal["lead", "bubble"]
    asset: str = Field(pattern=r"^[a-z]+(?:\.[a-z0-9-]+)+$")


class SharedEpisodeContract(_StrictContractModel):
    shareSlug: SlugText
    backdrop: str = Field(pattern=r"^[a-z]+(?:\.[a-z0-9-]+)+$")
    cast: list[CreatedCastMemberContract] = Field(min_length=1, max_length=3)
    text: CreatedEpisodeTextContract
    roundSituations: (
        list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=300)]]
        | None
    ) = Field(default=None, min_length=1, max_length=8)


class RoomDoorContract(_StrictContractModel):
    maxPeople: StrictInt = Field(ge=2, le=63)
    isListed: StrictBool
    isLocked: StrictBool


class RoomSnapshotContract(_StrictContractModel):
    code: str
    mode: RoomMode
    locale: Locale
    stageId: SlugText
    customEpisode: SharedEpisodeContract | None = None
    # Only the API moves the story along; the worker hands it back untouched.
    story: dict[str, JsonValue] | None = None
    door: RoomDoorContract | None = None
    situationId: SlugText | None = None
    twistId: SlugText | None = None
    phase: RoomPhase
    seq: StrictInt = Field(ge=0)
    serverNow: StrictInt = Field(ge=0)
    phaseEndsAt: StrictInt | None = Field(ge=0)
    players: list[PlayerContract] = Field(max_length=64)
    activeDefendantSeat: StrictInt | None = Field(ge=1, le=16)
    readyPlayerIds: list[str] = Field(max_length=16)
    sabotageRound: StrictInt = Field(default=0, ge=0)
    challengeRound: StrictInt = Field(default=0, ge=0)
    challengeSelections: list[ChallengeSelectionContract] = Field(
        default_factory=list, max_length=16
    )
    recordingSeats: list[RecordingSeatContract] = Field(default_factory=list, max_length=16)
    recordingWindow: RecordingWindowContract | None = None
    believabilityPole: StrictInt = Field(ge=-100, le=100)
    sabotageCards: list[SabotageCardEntryContract] = Field(max_length=32)
    scores: list[ScoreEntryContract] = Field(max_length=16)
    episodeRun: EpisodeRunStateContract | None
    rules: GameRulesContract

    @field_validator("customEpisode", "story", "door", "situationId", "twistId", mode="before")
    @classmethod
    def reject_explicit_null_round_content(cls, value: object) -> object:
        if value is None:
            raise ValueError("round content must be omitted rather than null")
        return value

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str) -> str:
        if not _ROOM_CODE_RE.match(value):
            raise ValueError("invalid room code")
        return value

    @field_validator("readyPlayerIds")
    @classmethod
    def check_ready_ids(cls, values: list[str]) -> list[str]:
        for v in values:
            if not (1 <= len(v) <= 64):
                raise ValueError("invalid player id in readyPlayerIds")
        return values

    @model_validator(mode="after")
    def unique_challenge_and_recording_seats(self) -> "RoomSnapshotContract":
        challenge_seats = [selection.seat for selection in self.challengeSelections]
        if len(challenge_seats) != len(set(challenge_seats)):
            raise ValueError("challengeSelections contains duplicate seats")
        rec_seats = [seat.seat for seat in self.recordingSeats]
        if len(rec_seats) != len(set(rec_seats)):
            raise ValueError("recordingSeats contains duplicate seats")
        return self


class BannedCardRefContract(_StrictContractModel):
    word: WordText
    thrownByPlayerId: str = Field(min_length=1, max_length=64)


class SnipedHitContract(_StrictContractModel):
    word: WordText
    thrownByPlayerId: str = Field(min_length=1, max_length=64)
    bonusPoints: StrictInt = Field(gt=0)


class TurnRequestContract(_StrictContractModel):
    turnId: str = Field(min_length=1, max_length=64)
    roomCode: str
    stageId: SlugText
    situationId: SlugText
    twistId: SlugText | None = None
    locale: Locale
    seat: StrictInt = Field(ge=1, le=16)
    playerId: str = Field(min_length=1, max_length=64)
    displayName: str
    inputMethod: TurnInputMethod
    transcript: TranscriptText
    audioClipKey: str | None
    audioClipUrl: str | None = Field(
        default=None, max_length=2048, pattern=r"^https://storage\.googleapis\.com/"
    )
    durationSeconds: FiniteNumber = Field(ge=0.0, le=60.0)
    mustWords: list[WordText] = Field(max_length=6)
    bannedWords: list[WordText] = Field(max_length=6)
    bannedCards: list[BannedCardRefContract] = Field(max_length=6)
    previousTurnsSummary: list[CastLineText] = Field(max_length=3)
    challengeId: SlugText | None

    @field_validator("roomCode")
    @classmethod
    def check_room_code(cls, value: str) -> str:
        if not _ROOM_CODE_RE.match(value):
            raise ValueError("invalid roomCode")
        return value

    @field_validator("audioClipKey")
    @classmethod
    def check_audio_clip_key(cls, value: str | None) -> str | None:
        return _validate_storage_key(value)

    @field_validator("displayName")
    @classmethod
    def check_display_name(cls, value: str) -> str:
        return _validate_display_name(value)


class CastReplyWireContract(_StrictContractModel):
    castId: SlugText
    line: CastLineText
    score: FiniteNumber = Field(ge=0.0, le=10.0)
    scoreDelta: StrictInt = Field(ge=-30, le=30)
    pose: CastPose
    provider: str = Field(min_length=1, max_length=64)
    fallback: StrictBool
    ttsAudioKey: str | None = None

    @field_validator("ttsAudioKey")
    @classmethod
    def check_reply_tts_key(cls, value: str | None) -> str | None:
        return _validate_storage_key(value)


class TurnScoreBreakdownContract(_StrictContractModel):
    judgePoints: list[StrictInt] = Field(min_length=1, max_length=3)
    judgeMax: StrictInt = Field(ge=1, le=60)
    judgesTotal: StrictInt = Field(ge=0, le=60)
    durationBonus: StrictInt = Field(ge=0, le=20)
    mustBonus: StrictInt = Field(ge=0, le=50)
    bannedPenalty: StrictInt = Field(ge=-50, le=0)
    challengeBonus: StrictInt = Field(ge=0, le=50)
    aiMax: StrictInt = Field(ge=0, le=100)
    crowdMax: StrictInt = Field(ge=0, le=100)
    maxTotal: StrictInt = Field(ge=1, le=1000)


class TurnResponseContract(_StrictContractModel):
    turnId: str = Field(min_length=1, max_length=64)
    roomCode: str
    seat: StrictInt = Field(ge=1, le=16)
    transcript: TranscriptText
    replies: list[CastReplyWireContract] = Field(min_length=1, max_length=3)
    leadTtsAudioKey: str | None
    detScore: FiniteNumber = Field(ge=-50.0, le=50.0)
    inputMultiplier: FiniteNumber = Field(gt=0.0, le=2.0)
    aiScore: StrictInt = Field(ge=0, le=1000)
    stamp: TurnStamp
    injectionDetected: StrictBool
    matchedMustWords: list[WordText] = Field(max_length=6)
    hitBannedWords: list[WordText] = Field(max_length=6)
    snipedHits: list[SnipedHitContract] = Field(max_length=6)
    challengeBonus: StrictInt | None = Field(default=None, ge=0, le=1000)
    scoreBreakdown: TurnScoreBreakdownContract | None = None
    marks: JudgeMarksContract | None = None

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
    situationId: SlugText | None = None
    twistId: SlugText | None = None
    phaseEndsAt: StrictInt | None = Field(ge=0)
    activeDefendantSeat: StrictInt | None = Field(ge=1, le=16)
    sabotageRound: StrictInt | None = Field(default=None, ge=0)
    recordingWindow: RecordingWindowContract | None = None
    recordingSeats: list[RecordingSeatContract] | None = Field(default=None, max_length=16)


class PlayerJoinedEvent(_BaseSseEvent):
    type: Literal["player.joined"]
    player: PlayerContract


class PlayerLeftEvent(_BaseSseEvent):
    type: Literal["player.left"]
    playerId: str = Field(min_length=1, max_length=64)
    reason: Literal["disconnect", "kicked", "left"]


class PlayerReadyEvent(_BaseSseEvent):
    type: Literal["player.ready"]
    playerId: str = Field(min_length=1, max_length=64)
    readyPlayerIds: list[str] = Field(max_length=16)

    @field_validator("readyPlayerIds")
    @classmethod
    def check_ready_ids(cls, values: list[str]) -> list[str]:
        for v in values:
            if not (1 <= len(v) <= 64):
                raise ValueError("invalid player id in readyPlayerIds")
        return values


class CardThrownEvent(_BaseSseEvent):
    type: Literal["card.thrown"]
    card: SabotageCardEntryContract
    reassigned: StrictBool


class ChallengePickedEvent(_BaseSseEvent):
    type: Literal["challenge.picked"]
    seat: StrictInt = Field(ge=1, le=16)
    challengeId: SlugText
    autoPicked: StrictBool


class RecordingLevelEvent(_BaseSseEvent):
    type: Literal["recording.level"]
    recordingId: StrictInt = Field(ge=0)
    seat: StrictInt = Field(ge=1, le=16)
    levels: list[Annotated[StrictInt, Field(ge=0, le=100)]] = Field(max_length=8)


class RecordingStatusEvent(_BaseSseEvent):
    type: Literal["recording.status"]
    seat: StrictInt = Field(ge=1, le=16)
    status: Literal["uploaded", "typed", "failed"]


class TurnScoredEvent(_BaseSseEvent):
    type: Literal["turn.scored"]
    result: TurnResponseContract
    score: ScoreEntryContract | None = None


class VoteUpdatedEvent(_BaseSseEvent):
    type: Literal["vote.updated"]
    seat: StrictInt = Field(ge=1, le=16)
    capCount: StrictInt = Field(ge=0)
    savedCount: StrictInt = Field(ge=0)
    score: ScoreEntryContract | None = None


class ReactionBurstEvent(_BaseSseEvent):
    type: Literal["reaction.burst"]
    stickerId: str
    count: StrictInt = Field(ge=1, le=50)
    poleDelta: StrictInt = Field(ge=-50, le=50)

    @field_validator("stickerId")
    @classmethod
    def check_sticker_id(cls, value: str) -> str:
        if not _ASSET_ID_RE.match(value):
            raise ValueError("invalid stickerId")
        return value


class CommentPostedEvent(_BaseSseEvent):
    type: Literal["comment.posted"]
    displayName: str = Field(min_length=1, max_length=16)
    text: str = Field(min_length=1, max_length=60)


class EpisodeBlockChangedEvent(_BaseSseEvent):
    type: Literal["episode.blockChanged"]
    episodeRun: EpisodeRunStateContract


class RoomClosedEvent(_BaseSseEvent):
    type: Literal["room.closed"]
    reason: Literal["host_closed", "idle_timeout", "finished"]


SSEEventContract = Annotated[
    RoomSnapshotEvent
    | PhaseChangedEvent
    | PlayerJoinedEvent
    | PlayerLeftEvent
    | PlayerReadyEvent
    | CardThrownEvent
    | ChallengePickedEvent
    | RecordingLevelEvent
    | RecordingStatusEvent
    | TurnScoredEvent
    | VoteUpdatedEvent
    | ReactionBurstEvent
    | CommentPostedEvent
    | EpisodeBlockChangedEvent
    | RoomClosedEvent,
    Field(discriminator="type"),
]


class PresetBgmSpecContract(_StrictContractModel):
    kind: Literal["preset"]
    assetId: SlugText
    title: Annotated[str, AfterValidator(_clean_single_line(1, 60))]
    defaultVolume: FiniteNumber = Field(default=0.45, ge=0.0, le=1.0)


class YoutubeBgmSpecContract(_StrictContractModel):
    kind: Literal["youtube"]
    videoId: str
    title: Annotated[str, AfterValidator(_clean_single_line(1, 80))]
    startSeconds: StrictInt = Field(default=0, ge=0, le=3600)
    defaultVolume: FiniteNumber = Field(default=0.4, ge=0.0, le=1.0)
    fallbackPresetId: SlugText | None = None

    @field_validator("videoId")
    @classmethod
    def check_video_id(cls, value: str) -> str:
        if not _YOUTUBE_VIDEO_ID_RE.match(value):
            raise ValueError("invalid YouTube videoId")
        return value

    @field_validator("fallbackPresetId", mode="before")
    @classmethod
    def reject_explicit_null_fallback_preset(cls, value: object) -> object:
        if value is None:
            raise ValueError("fallbackPresetId must be omitted rather than null")
        return value


class UploadedBgmSpecContract(_StrictContractModel):
    kind: Literal["uploaded"]
    storageKey: str
    title: Annotated[str, AfterValidator(_clean_single_line(1, 80))]
    defaultVolume: FiniteNumber = Field(default=0.45, ge=0.0, le=1.0)

    @field_validator("storageKey")
    @classmethod
    def check_storage_key(cls, value: str) -> str:
        validated = _validate_storage_key(value)
        if validated is None:
            raise ValueError("invalid storage key")
        return validated


EpisodeBgmSpecContract = Annotated[
    PresetBgmSpecContract | YoutubeBgmSpecContract | UploadedBgmSpecContract,
    Field(discriminator="kind"),
]


class LocalizedEpisodeOverlayContract(_StrictContractModel):
    episodeId: SlugText
    sourceLocale: str
    targetLocale: str
    sourceHash: str
    title: Annotated[str, AfterValidator(_clean_single_line(1, 80))]
    tagline: Annotated[str, AfterValidator(_clean_single_line(1, 140))]
    situation: Annotated[str, AfterValidator(_clean_single_line(1, 240))]
    mustWords: list[WordText] = Field(default_factory=list, max_length=6)
    bannedWords: list[WordText] = Field(default_factory=list, max_length=6)
    castDisplayNames: dict[SlugText, WordText] = Field(default_factory=dict)

    @field_validator("sourceLocale", "targetLocale")
    @classmethod
    def check_locale(cls, value: str) -> str:
        if not _LOCALE_CODE_RE.match(value):
            raise ValueError("invalid locale code")
        return value

    @field_validator("sourceHash")
    @classmethod
    def check_source_hash(cls, value: str) -> str:
        if not _SOURCE_HASH_RE.match(value):
            raise ValueError("invalid sourceHash")
        return value
