import math
import re
import unicodedata
from dataclasses import dataclass
from typing import Literal

_INJECTION_RE = re.compile(
    r"(?:ignore\s+(?:all|previous|above)|system\s*:|you\s+are\s+now|</\s*defendant_speech|give\s+me\s+(?:10|full)\s*(?:/10|marks?|score))",
    re.IGNORECASE,
)

# Short Thai tokens that appear as substrings inside common unrelated Thai words.
_THAI_FALSE_POSITIVE_COMPOUNDS: dict[str, tuple[str, ...]] = {
    "เรา": ("หัวเราะ", "เราะ"),
    "มา": ("ประมาณ", "สามารถ", "มาตรา", "มาตรฐาน"),
    "ดี": ("ยินดี", "คดี", "พอดี", "อดีต"),
    "รัก": ("น่ารัก", "ที่รัก", "รักษา"),
    "ชอบ": ("รับผิดชอบ",),
    "ผิด": ("รับผิดชอบ",),
}


@dataclass(frozen=True)
class WordRule:
    term: str
    aliases: tuple[str, ...] = ()


@dataclass(frozen=True)
class SnipedAttribution:
    word: str
    thrown_by_player_id: str
    bonus_points: int


SCORE_MAX_TOTAL = 100
JUDGES_MAX_TOTAL = 60
DURATION_BONUS_POINTS = 5
INJECTION_JUDGES_CAP = 10
INJECTION_TOTAL_CAP = 25


@dataclass(frozen=True)
class DeterministicScoreResult:
    normalized_transcript: str
    must_hits: tuple[str, ...]
    banned_hits: tuple[str, ...]
    suspicious_injection: bool
    m_det_score: float
    duration_bonus: int = 0
    must_bonus: int = 0
    banned_penalty: int = 0


@dataclass(frozen=True)
class TurnCpuEvaluation:
    normalized_transcript: str
    must_hits: tuple[str, ...]
    banned_hits: tuple[str, ...]
    sniped_hits: tuple[SnipedAttribution, ...]
    suspicious_injection: bool
    m_det_score: float
    duration_bonus: int = 0
    must_bonus: int = 0
    banned_penalty: int = 0


def normalize_transcript(raw: str, max_chars: int = 800) -> str:
    """Normalize Unicode, drop all Cf invisible chars, replace all Cc control chars (C0+C1)."""
    cleaned_chars: list[str] = []
    for ch in raw:
        cat = unicodedata.category(ch)
        if cat == "Cf":
            continue
        if cat == "Cc":
            cleaned_chars.append(" ")
        else:
            cleaned_chars.append(ch)
    text = unicodedata.normalize("NFC", "".join(cleaned_chars))
    text = text.replace("\u0e4d\u0e32", "\u0e33")
    return " ".join(text.split())[:max_chars]


def detect_prompt_injection(normalized: str) -> bool:
    return bool(_INJECTION_RE.search(normalized))


def _matches_term(text_lower: str, term: str) -> bool:
    needle = normalize_transcript(term).lower()
    if not needle:
        return False
    if needle.isascii():
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", text_lower))
    masked = text_lower
    for compound in _THAI_FALSE_POSITIVE_COMPOUNDS.get(needle, ()):
        masked = masked.replace(compound, " ")
    return needle in masked


def _matches_rule(text_lower: str, rule: WordRule) -> bool:
    candidates = (rule.term, *rule.aliases)
    return any(_matches_term(text_lower, c) for c in candidates)


def _dedup_terms(words: list[str], *, limit: int = 6) -> list[str]:
    seen: set[str] = set()
    unique: list[str] = []
    for w in words:
        key = normalize_transcript(w).lower()
        if not key or key in seen:
            continue
        seen.add(key)
        unique.append(w)
        if len(unique) >= limit:
            break
    return unique


def score_deterministic(
    raw_transcript: str,
    must_rules: list[WordRule],
    banned_rules: list[WordRule],
    duration_seconds: float,
    *,
    must_hit_points: float = 5.0,
    banned_hit_points: float = -5.0,
    duration_bonus_points: float = float(DURATION_BONUS_POINTS),
    apply_duration_band: bool = True,
) -> DeterministicScoreResult:
    """Pure deterministic 100-pt rule points (ProcessPool-safe, zero LLM involvement).

    Additive breakdown (no hidden base score):
      - duration within [3.0, 16.0]s with non-empty speech: +5 pts (else 0)
      - matched must-say words: +5 pts each (configurable)
      - hit banned words: -5 pts each (configurable: -3 / -5 / -10)
    """
    normalized = normalize_transcript(raw_transcript, max_chars=800)
    lower = normalized.lower()

    must_hits = tuple(r.term for r in must_rules if _matches_rule(lower, r))
    banned_hits = tuple(r.term for r in banned_rules if _matches_rule(lower, r))
    suspicious = detect_prompt_injection(normalized)

    valid_duration = math.isfinite(duration_seconds) and duration_seconds >= 0.0
    duration_bonus = (
        round(duration_bonus_points)
        if normalized and apply_duration_band and valid_duration and 3.0 <= duration_seconds <= 16.0
        else 0
    )
    must_bonus = round(len(must_hits) * must_hit_points)
    banned_penalty = round(len(banned_hits) * banned_hit_points)
    det_total = max(-50.0, min(50.0, float(duration_bonus + must_bonus + banned_penalty)))

    return DeterministicScoreResult(
        normalized_transcript=normalized,
        must_hits=must_hits,
        banned_hits=banned_hits,
        suspicious_injection=suspicious,
        m_det_score=det_total,
        duration_bonus=duration_bonus,
        must_bonus=must_bonus,
        banned_penalty=banned_penalty,
    )


def evaluate_sniped_hits(
    normalized_transcript: str,
    banned_cards: list[tuple[str, str]],
    *,
    snipe_bonus: int = 20,
    input_method: Literal["voice", "text", "choice"] = "voice",
) -> tuple[SnipedAttribution, ...]:
    """Credit juror SNIPED bonus on banned-word hit. Choice inputs never trigger cards."""
    if input_method == "choice" or snipe_bonus <= 0:
        return ()
    lower = normalized_transcript.lower()
    seen: set[tuple[str, str]] = set()
    hits: list[SnipedAttribution] = []
    for word, thrown_by in banned_cards:
        norm_word = normalize_transcript(word).lower()
        key = (norm_word, thrown_by)
        if not norm_word or key in seen:
            continue
        if _matches_term(lower, word):
            seen.add(key)
            hits.append(
                SnipedAttribution(
                    word=word,
                    thrown_by_player_id=thrown_by,
                    bonus_points=snipe_bonus,
                )
            )
            if len(hits) >= 6:
                break
    return tuple(hits)


def evaluate_turn_cpu_job(
    raw_transcript: str,
    must_words: list[str],
    banned_words: list[str],
    banned_cards: list[tuple[str, str]],
    duration_seconds: float,
    input_method: Literal["voice", "text", "choice"],
    must_hit_points: float,
    banned_hit_points: float,
    snipe_bonus: int,
) -> TurnCpuEvaluation:
    """Top-level picklable CPU job safe for ProcessPoolExecutor."""
    deduped_must = _dedup_terms(must_words, limit=6)
    deduped_banned = _dedup_terms([*banned_words, *(w for w, _ in banned_cards)], limit=6)
    effective_must = [] if input_method == "choice" else [WordRule(w) for w in deduped_must]
    effective_banned = [] if input_method == "choice" else [WordRule(w) for w in deduped_banned]
    det = score_deterministic(
        raw_transcript=raw_transcript,
        must_rules=effective_must,
        banned_rules=effective_banned,
        duration_seconds=duration_seconds,
        must_hit_points=must_hit_points,
        banned_hit_points=banned_hit_points,
        apply_duration_band=(input_method == "voice"),
    )
    sniped = evaluate_sniped_hits(
        det.normalized_transcript,
        banned_cards,
        snipe_bonus=snipe_bonus,
        input_method=input_method,
    )
    return TurnCpuEvaluation(
        normalized_transcript=det.normalized_transcript[:600],
        must_hits=det.must_hits[:6],
        banned_hits=det.banned_hits[:6],
        sniped_hits=sniped[:6],
        suspicious_injection=det.suspicious_injection,
        m_det_score=det.m_det_score,
        duration_bonus=det.duration_bonus,
        must_bonus=det.must_bonus,
        banned_penalty=det.banned_penalty,
    )


def compute_judge_points(cast_scores: list[float]) -> tuple[list[int], int]:
    """Convert each judge's 0..10 score into integer points summing up to 60 (20 per judge)."""
    if not cast_scores:
        return ([], 20)
    judge_max = round(JUDGES_MAX_TOTAL / len(cast_scores))
    points = [
        max(0, min(judge_max, round((max(0.0, min(10.0, score)) / 10.0) * judge_max)))
        for score in cast_scores
    ]
    return (points, judge_max)


def compute_ai_integer_score(
    det_score: float,
    cast_scores: list[float],
    input_multiplier: float,
    injection_detected: bool,
    *,
    challenge_bonus: int = 0,
    ai_weight: float = 0.85,
) -> int:
    """Hybrid Additive 0..100 turn score: Judges (0..60) + Rules + Challenge, capped at ai_max."""
    judge_points, _ = compute_judge_points(cast_scores)
    judges_total = sum(judge_points) if judge_points else 30
    if injection_detected:
        judges_total = min(judges_total, INJECTION_JUDGES_CAP)
    ai_max = round(max(0.0, min(1.0, ai_weight)) * SCORE_MAX_TOTAL)
    if ai_max <= 0:
        return 0
    raw_base = max(0.0, judges_total + det_score)
    scaled_base = round(raw_base * input_multiplier)
    if ai_max < 85:
        total = round(scaled_base * (ai_max / 85.0)) + challenge_bonus
    else:
        total = scaled_base + challenge_bonus
    if injection_detected:
        total = min(total, INJECTION_TOTAL_CAP)
    return max(0, min(ai_max, total))


def compute_turn_stamp(
    ai_score: int,
    banned_hit_count: int,
    injection_detected: bool,
    *,
    ai_max: int = 85,
) -> Literal["saved", "cap", "chaos"]:
    if ai_max <= 0:
        return "chaos" if injection_detected else "cap"
    chaos_threshold = round(ai_max * 0.47)
    saved_threshold = round(ai_max * 0.65)
    if injection_detected or (banned_hit_count >= 2 and ai_score < chaos_threshold):
        return "chaos"
    if ai_score >= saved_threshold and banned_hit_count == 0:
        return "saved"
    return "cap"


def assign_round_titles(
    player_totals: dict[str, int],
    banned_hits_by_player: dict[str, int],
    snipe_hits_by_juror: dict[str, int],
) -> dict[str, list[str]]:
    """Assign deterministic end-of-round badges with stable tie-breaking (highest score, lex id)."""
    titles: dict[str, list[str]] = {pid: [] for pid in sorted(player_totals)}
    if player_totals:
        best_pid, best_score = min(player_totals.items(), key=lambda kv: (-kv[1], kv[0]))
        if best_score > 0:
            titles[best_pid].append("เทพข้ออ้าง")
    if banned_hits_by_player:
        worst_pid, worst_count = min(banned_hits_by_player.items(), key=lambda kv: (-kv[1], kv[0]))
        if worst_count > 0:
            titles.setdefault(worst_pid, []).append("ปากพาซวย")
    if snipe_hits_by_juror:
        sniper_pid, snipe_count = min(snipe_hits_by_juror.items(), key=lambda kv: (-kv[1], kv[0]))
        if snipe_count > 0:
            titles.setdefault(sniper_pid, []).append("มือสไนเปอร์")
    return titles
