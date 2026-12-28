"""Turns a player-made episode stored with its room into a stage the cast can play."""

import json

import redis

from worker.contracts import SharedEpisodeContract
from worker.scenarios import CastMemberSpec, LoadedStage


def _text(raw: object) -> str:
    return raw.decode("utf-8") if isinstance(raw, bytes) else str(raw or "")


def _brief(episode: SharedEpisodeContract, cast_id: str, notes: str) -> str:
    member = episode.text.cast[cast_id]
    others = [f"{c.name}: {c.bio}" for key, c in episode.text.cast.items() if key != cast_id]
    return json.dumps(
        {
            "you_are": f"{member.name}: {member.bio}",
            "castmates": others,
            "episode": f"{episode.text.title}: {episode.text.tagline}",
            "secret_notes": notes,
        },
        ensure_ascii=False,
    )


def load_created_stage(redis_client: redis.Redis, room_code: str) -> LoadedStage | None:
    """None when the room plays an official stage."""
    state = _text(redis_client.get(f"ep:room:{room_code}:state"))
    raw = json.loads(state).get("customEpisode") if state else None
    if raw is None:
        return None
    episode = SharedEpisodeContract.model_validate(raw)
    notes = _text(redis_client.get(f"ep:room:{room_code}:director-notes"))
    return LoadedStage(
        id=episode.shareSlug,
        title=episode.text.title,
        tagline=episode.text.tagline,
        cast=tuple(
            CastMemberSpec(
                id=member.id,
                role=member.role,
                name=episode.text.cast[member.id].name,
                criterion="believability",
                creator_brief=_brief(episode, member.id, notes),
            )
            for member in episode.cast
        ),
        situations={
            f"s{number}": text
            for number, text in enumerate(
                episode.roundSituations or [episode.text.situation], start=1
            )
        },
    )
