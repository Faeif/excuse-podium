"""4-Tier Bounded Memory & Context Assembler (L1 Working -> L4 Lorebook)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from worker.scoring.deterministic import _matches_term, normalize_transcript

ChannelScope = Literal["main_stage", "private_whisper", "in_game_phone_dm"]

L1_MAX_WORKING_TURNS = 8
L1_MAX_PRIVATE_TURNS_PER_TARGET = 4
L2_MAX_MEMORY_QUOTES = 3
L2_MAX_ITEMS = 2
L3_MAX_OBSERVABLE_EVENTS = 4
L4_MAX_LORE_HITS = 3
MAX_CONTEXT_TERMS = 40


@dataclass(frozen=True)
class WorkingTurn:
    speaker_id: str
    speaker_name: str
    text: str
    channel: ChannelScope = "main_stage"
    witnessed_by: tuple[str, ...] = ()
    seq: int = 0


@dataclass(frozen=True)
class ObservableSignal:
    audience_character_id: str
    signal_text: str
    suspicion_delta: int = 0
    jealousy_delta: int = 0
    gossip_leak_line: str | None = None
    consumed: bool = False


@dataclass(frozen=True)
class LorebookEntry:
    id: str
    keywords: tuple[str, ...]
    fact: str


@dataclass(frozen=True)
class ScopedFact:
    text: str
    witnessed_by: tuple[str, ...] | None = None


@dataclass(frozen=True)
class EpisodicLedger:
    memory_quotes: tuple[ScopedFact, ...] = ()
    items: tuple[ScopedFact, ...] = ()
    secrets_unlocked: tuple[ScopedFact, ...] = ()

    def with_quote(
        self,
        quote: str,
        *,
        witnessed_by: tuple[str, ...] | None = None,
    ) -> EpisodicLedger:
        clean = normalize_transcript(quote, max_chars=140).strip()
        if not clean:
            return self
        entry = ScopedFact(text=clean, witnessed_by=witnessed_by)
        same_scope = [q for q in self.memory_quotes if q.witnessed_by == witnessed_by]
        other_scope = [q for q in self.memory_quotes if q.witnessed_by != witnessed_by]
        bounded_same = (*same_scope, entry)[-L2_MAX_MEMORY_QUOTES:]
        return EpisodicLedger(
            memory_quotes=(*other_scope, *bounded_same),
            items=self.items,
            secrets_unlocked=self.secrets_unlocked,
        )

    def with_item(
        self,
        item: str,
        *,
        witnessed_by: tuple[str, ...] | None = None,
    ) -> EpisodicLedger:
        clean = normalize_transcript(item, max_chars=40).strip()
        if not clean:
            return self
        if any(i.text == clean and i.witnessed_by == witnessed_by for i in self.items):
            return self
        entry = ScopedFact(text=clean, witnessed_by=witnessed_by)
        same_scope = [i for i in self.items if i.witnessed_by == witnessed_by]
        other_scope = [i for i in self.items if i.witnessed_by != witnessed_by]
        bounded_same = (*same_scope, entry)[-L2_MAX_ITEMS:]
        return EpisodicLedger(
            memory_quotes=self.memory_quotes,
            items=(*other_scope, *bounded_same),
            secrets_unlocked=self.secrets_unlocked,
        )

    def with_secret(
        self,
        secret_id: str,
        *,
        witnessed_by: tuple[str, ...] | None = None,
    ) -> EpisodicLedger:
        clean = normalize_transcript(secret_id, max_chars=64).strip()
        if not clean or any(s.text == clean for s in self.secrets_unlocked):
            return self
        return EpisodicLedger(
            memory_quotes=self.memory_quotes,
            items=self.items,
            secrets_unlocked=(*self.secrets_unlocked, ScopedFact(clean, witnessed_by)),
        )


def _is_visible_to(witnessed_by: tuple[str, ...] | None, viewer_character_id: str) -> bool:
    return witnessed_by is None or viewer_character_id in witnessed_by


@dataclass
class SceneMemoryState:
    """Bounded 4-tier scene memory with channel separation (DMs NEVER evict main-stage turns)."""

    main_stage_turns: list[WorkingTurn] = field(default_factory=list)
    private_turns_by_target: dict[str, list[WorkingTurn]] = field(default_factory=dict)
    episodic: EpisodicLedger = field(default_factory=EpisodicLedger)
    relational_meters: dict[str, int] = field(default_factory=dict)
    meters_by_character: dict[str, dict[str, int]] = field(default_factory=dict)
    observable_signals: list[ObservableSignal] = field(default_factory=list)
    lorebook: list[LorebookEntry] = field(default_factory=list)
    _seq: int = 0

    @property
    def working_turns(self) -> list[WorkingTurn]:
        combined = [*self.main_stage_turns]
        for bucket in self.private_turns_by_target.values():
            combined.extend(bucket)
        combined.sort(key=lambda t: t.seq)
        return combined

    def append_turn(self, turn: WorkingTurn) -> None:
        self._seq += 1
        sanitized = WorkingTurn(
            speaker_id=turn.speaker_id,
            speaker_name=normalize_transcript(turn.speaker_name, max_chars=32).strip(),
            text=normalize_transcript(turn.text, max_chars=240).strip(),
            channel=turn.channel,
            witnessed_by=turn.witnessed_by,
            seq=self._seq,
        )
        if sanitized.channel == "main_stage":
            self.main_stage_turns.append(sanitized)
            if len(self.main_stage_turns) > L1_MAX_WORKING_TURNS:
                self.main_stage_turns = self.main_stage_turns[-L1_MAX_WORKING_TURNS:]
            return

        key = ",".join(sorted(sanitized.witnessed_by)) or sanitized.speaker_id
        bucket = self.private_turns_by_target.setdefault(key, [])
        bucket.append(sanitized)
        if len(bucket) > L1_MAX_PRIVATE_TURNS_PER_TARGET:
            self.private_turns_by_target[key] = bucket[-L1_MAX_PRIVATE_TURNS_PER_TARGET:]

    def record_observable_signal(self, signal: ObservableSignal) -> None:
        self.observable_signals.append(signal)
        if len(self.observable_signals) > L3_MAX_OBSERVABLE_EVENTS:
            self.observable_signals = self.observable_signals[-L3_MAX_OBSERVABLE_EVENTS:]

        char_meters = self.meters_by_character.setdefault(signal.audience_character_id, {})
        if signal.suspicion_delta:
            char_meters["suspicion"] = max(
                0, min(100, char_meters.get("suspicion", 0) + signal.suspicion_delta)
            )
        if signal.jealousy_delta:
            char_meters["jealousy"] = max(
                0, min(100, char_meters.get("jealousy", 0) + signal.jealousy_delta)
            )

    def acknowledge_observable_signals(self, viewer_character_id: str) -> None:
        """Mark pending observable cues as confronted so the actor does not nag endlessly."""
        self.observable_signals = [
            ObservableSignal(
                audience_character_id=s.audience_character_id,
                signal_text=s.signal_text,
                suspicion_delta=s.suspicion_delta,
                jealousy_delta=s.jealousy_delta,
                gossip_leak_line=s.gossip_leak_line,
                consumed=True if s.audience_character_id == viewer_character_id else s.consumed,
            )
            for s in self.observable_signals
        ]

    def mark_secrets_unlocked(
        self,
        secret_ids: tuple[str, ...],
        *,
        witnessed_by: tuple[str, ...] | None = None,
    ) -> None:
        for sid in secret_ids:
            self.episodic = self.episodic.with_secret(sid, witnessed_by=witnessed_by)


def filter_visible_turns(
    turns: list[WorkingTurn],
    viewer_character_id: str,
) -> list[WorkingTurn]:
    """Enforce Information Asymmetry: actors NEVER see private whispers they did not witness."""
    visible: list[WorkingTurn] = []
    for t in turns:
        if t.channel == "main_stage":
            visible.append(t)
        elif viewer_character_id in t.witnessed_by or t.speaker_id == viewer_character_id:
            visible.append(t)
    visible.sort(key=lambda t: t.seq)
    return visible[-L1_MAX_WORKING_TURNS:]


def trigger_lorebook_entries(
    lorebook: list[LorebookEntry],
    recent_text: str,
) -> list[str]:
    lowered = normalize_transcript(recent_text, max_chars=1200).lower()
    hits: list[str] = []
    for entry in lorebook:
        if any(_matches_term(lowered, kw) for kw in entry.keywords if kw.strip()):
            hits.append(entry.fact)
            if len(hits) >= L4_MAX_LORE_HITS:
                break
    return hits


def extract_soniox_context_terms(
    memory: SceneMemoryState | None,
    extra_terms: list[str] | None = None,
) -> list[str]:
    """Normalize, deduplicate, and bound context terms for Soniox stt-rt-v6."""
    raw_terms: list[str] = [*(extra_terms or [])]
    if memory is not None:
        raw_terms.extend(i.text for i in memory.episodic.items if i.witnessed_by is None)
        for entry in memory.lorebook:
            raw_terms.extend(entry.keywords)
    seen: set[str] = set()
    out: list[str] = []
    for term in raw_terms:
        clean = normalize_transcript(term, max_chars=40).strip()
        key = clean.lower()
        if not clean or key in seen:
            continue
        seen.add(key)
        out.append(clean)
        if len(out) >= MAX_CONTEXT_TERMS:
            break
    return out


@dataclass(frozen=True)
class AssembledCharacterContext:
    viewer_character_id: str
    visible_dialogue: tuple[str, ...]
    episodic_quotes: tuple[str, ...]
    items: tuple[str, ...]
    secrets_unlocked: tuple[str, ...]
    relational_meters: dict[str, int]
    observable_cues: tuple[str, ...]
    gossip_leak_lines: tuple[str, ...]
    lore_facts: tuple[str, ...]


def assemble_character_context(
    memory: SceneMemoryState,
    viewer_character_id: str,
    current_player_text: str,
    *,
    current_channel: ChannelScope = "main_stage",
    current_witnessed_by: tuple[str, ...] = (),
) -> AssembledCharacterContext:
    """Assemble strictly bounded, visibility-filtered context for a single AI actor."""
    visible_turns = filter_visible_turns(memory.working_turns, viewer_character_id)
    visible_lines = tuple(f"{t.speaker_name}: {t.text}" for t in visible_turns)

    pending_cues: list[str] = []
    gossip_leaks: list[str] = []
    for sig in memory.observable_signals:
        if sig.audience_character_id == viewer_character_id and not sig.consumed:
            pending_cues.append(sig.signal_text)
            if sig.gossip_leak_line:
                gossip_leaks.append(sig.gossip_leak_line)

    # Guard against lorebook leak: only include current_player_text if viewer can witness it
    can_see_current = current_channel == "main_stage" or viewer_character_id in current_witnessed_by
    # Put newest text first so truncation at 1200 chars never drops recent dialogue
    search_segments: list[str] = []
    if can_see_current and current_player_text.strip():
        search_segments.append(current_player_text)
    search_segments.extend(reversed(visible_lines))
    lore_hits = trigger_lorebook_entries(memory.lorebook, " ".join(search_segments))

    visible_quotes = tuple(
        q.text
        for q in memory.episodic.memory_quotes
        if _is_visible_to(q.witnessed_by, viewer_character_id)
    )[-L2_MAX_MEMORY_QUOTES:]
    visible_items = tuple(
        i.text for i in memory.episodic.items if _is_visible_to(i.witnessed_by, viewer_character_id)
    )[-L2_MAX_ITEMS:]
    visible_secrets = tuple(
        s.text
        for s in memory.episodic.secrets_unlocked
        if _is_visible_to(s.witnessed_by, viewer_character_id)
    )

    merged_meters = {
        **memory.relational_meters,
        **memory.meters_by_character.get(viewer_character_id, {}),
    }

    return AssembledCharacterContext(
        viewer_character_id=viewer_character_id,
        visible_dialogue=visible_lines,
        episodic_quotes=visible_quotes,
        items=visible_items,
        secrets_unlocked=visible_secrets,
        relational_meters=merged_meters,
        observable_cues=tuple(pending_cues[-L3_MAX_OBSERVABLE_EVENTS:]),
        gossip_leak_lines=tuple(gossip_leaks[-L3_MAX_OBSERVABLE_EVENTS:]),
        lore_facts=tuple(lore_hits),
    )
