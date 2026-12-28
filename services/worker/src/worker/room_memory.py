"""What the cast remembers of a room: earlier claims, so an old lie can come back."""

import secrets

import redis
from pydantic import BaseModel, ConfigDict, ValidationError

from worker.contracts import TurnRequestContract
from worker.scoring.deterministic import normalize_transcript

MEMORY_TTL_SECONDS = 3 * 60 * 60
MAX_CLAIMS_PER_ROOM = 24
OWN_CLAIMS_RECALLED = 2
OTHER_CLAIMS_RECALLED = 1
CLAIM_MAX_CHARS = 110


class Claim(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    playerId: str
    name: str
    said: str


def _memory_key(room_code: str) -> str:
    return f"ep:room:{room_code}:memory"


def recall_claims(claims: list[Claim], player_id: str) -> list[str]:
    own = [i for i, c in enumerate(claims) if c.playerId == player_id][-OWN_CLAIMS_RECALLED:]
    others = [i for i, c in enumerate(claims) if c.playerId != player_id][-OTHER_CLAIMS_RECALLED:]
    return [f"{claims[i].name}: {claims[i].said}" for i in sorted([*own, *others])]


class RoomMemory:
    def __init__(self, redis_client: redis.Redis) -> None:
        self._redis = redis_client

    def recall(self, req: TurnRequestContract) -> list[str]:
        try:
            raw = self._redis.lrange(_memory_key(req.roomCode), 0, -1)
            claims = [Claim.model_validate_json(item) for item in raw]  # type: ignore[union-attr]
        except ValidationError:
            return []
        return recall_claims(claims, req.playerId)

    def remember(self, req: TurnRequestContract, transcript: str) -> None:
        said = normalize_transcript(transcript, max_chars=CLAIM_MAX_CHARS)
        if not said:
            return
        key = _memory_key(req.roomCode)
        claim = Claim(playerId=req.playerId, name=req.displayName, said=said)
        jitter = MEMORY_TTL_SECONDS // 10
        self._redis.rpush(key, claim.model_dump_json())
        self._redis.ltrim(key, -MAX_CLAIMS_PER_ROOM, -1)
        self._redis.expire(key, MEMORY_TTL_SECONDS + secrets.randbelow(2 * jitter + 1) - jitter)
