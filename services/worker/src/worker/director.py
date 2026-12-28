"""Narrative Director: Beat pacing, Forward Hooks, Secret Unlock, Gossip Leak, Challenge Cues."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from worker.memory import AssembledCharacterContext

BeatName = Literal["open", "escalate", "peak", "verdict"]


@dataclass(frozen=True)
class SecretSpec:
    id: str
    meter_id: str
    threshold: int
    direction: Literal["higher_wins", "lower_wins"] = "higher_wins"
    reveal_cue: str = ""


@dataclass(frozen=True)
class ActiveChallengeSpec:
    title: str
    rule: str
    bonus_label: str = ""


@dataclass(frozen=True)
class DirectorDecision:
    beat: BeatName
    pacing_cue: str
    newly_unlocked_secrets: tuple[str, ...]
    confront_whisper: bool
    gossip_leak_active: bool


def resolve_beat(turn_index: int, total_beats: int) -> BeatName:
    """Map 1-based turn_index to structural story beat (1-Beat Party or 4-Beat Live/Story)."""
    if total_beats <= 1:
        return "verdict"
    clamped = max(1, turn_index)
    if clamped == 1:
        return "open"
    if clamped >= total_beats:
        return "verdict"
    if clamped == total_beats - 1:
        return "peak"
    return "escalate"


def evaluate_secret_unlocks(
    meters: dict[str, int],
    secrets: list[SecretSpec],
    already_unlocked: tuple[str, ...],
) -> tuple[SecretSpec, ...]:
    unlocked_set = set(already_unlocked)
    newly: list[SecretSpec] = []
    for sec in secrets:
        if sec.id in unlocked_set:
            continue
        val = meters.get(sec.meter_id)
        if val is None:
            continue
        if sec.direction == "higher_wins" and val >= sec.threshold:
            newly.append(sec)
        elif sec.direction == "lower_wins" and val <= sec.threshold:
            newly.append(sec)
    return tuple(newly)


def direct_next_turn(
    *,
    context: AssembledCharacterContext,
    turn_index: int,
    total_beats: int,
    secrets: list[SecretSpec] | None = None,
    active_challenge: ActiveChallengeSpec | None = None,
) -> DirectorDecision:
    """Compute a language-agnostic Director cue guiding pacing, hooks, leaks, and challenges."""
    beat = resolve_beat(turn_index, total_beats)
    newly_unlocked = evaluate_secret_unlocks(
        context.relational_meters,
        secrets or [],
        context.secrets_unlocked,
    )

    confront_whisper = bool(context.observable_cues)
    gossip_leak_active = bool(context.gossip_leak_lines)
    cue_parts: list[str] = []

    if beat == "open":
        cue_parts.append(
            "Open the scene vividly and end with a playful Forward Hook "
            "(a sharp question or dare) pulling the player to reply."
        )
    elif beat == "escalate":
        cue_parts.append(
            "Escalate tension by poking at an inconsistency or adding a playful twist, "
            "and end with a Forward Hook that keeps banter flowing."
        )
    elif beat == "peak":
        cue_parts.append(
            "Climax beat: raise the emotional stakes dramatically and press the player "
            "with a bold Forward Hook demanding their best comeback."
        )
    else:
        cue_parts.append(
            "Deliver a punchy, decisive closing reaction reflecting the current meters and banter."
        )

    if gossip_leak_active:
        cue_parts.append(
            "DRAMA DROP: Someone in the room just spilled gossip about the player's side chat — "
            "confront them playfully with this rumor without inventing unseen private DM quotes."
        )
    elif confront_whisper:
        cue_parts.append(
            "You visibly noticed the player sneaking private phone messages "
            "(you did NOT read the text — tease or question them with natural suspicion/jealousy)."
        )

    if active_challenge is not None:
        cue_parts.append(
            f"Active live challenge ({active_challenge.title}): {active_challenge.rule}. "
            "React eagerly if the player weaves it in."
        )

    for sec in newly_unlocked:
        if sec.reveal_cue:
            cue_parts.append(f"Secret unlocked ({sec.id}): weave in '{sec.reveal_cue}'.")

    return DirectorDecision(
        beat=beat,
        pacing_cue=" ".join(cue_parts),
        newly_unlocked_secrets=tuple(s.id for s in newly_unlocked),
        confront_whisper=confront_whisper,
        gossip_leak_active=gossip_leak_active,
    )
