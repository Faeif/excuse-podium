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


@dataclass(frozen=True)
class DeterministicScoreResult:
    normalized_transcript: str
    must_hits: tuple[str, ...]
    banned_hits: tuple[str, ...]
    suspicious_injection: bool
    m_det_score: float


@dataclass(frozen=True)
class TurnCpuEvaluation:
    normalized_transcript: str
    must_hits: tuple[str, ...]
    banned_hits: tuple[str, ...]
    sniped_hits: tuple[SnipedAttribution, ...]
    suspicious_injection: bool
    m_det_score: float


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
    base_score: float = 5.0,
    must_hit_points: float = 3.0,
    banned_hit_points: float = -3.0,
    injection_penalty: float = -3.0,
    apply_duration_band: bool = True,
) -> DeterministicScoreResult:
    """Pure deterministic M_det computation (ProcessPool-safe, zero LLM involvement).

    Spoken duration bands (when apply_duration_band=True):
      - invalid / NaN / < 2.0s / > 16.0s / empty transcript: -2.0 penalty
      - [2.0, 3.0): neutral (+0.0)
      - [3.0, 16.0]: +1.0 pacing bonus
    """
    normalized = normalize_transcript(raw_transcript, max_chars=800)
    lower = normalized.lower()

    must_hits = tuple(r.term for r in must_rules if _matches_rule(lower, r))
    banned_hits = tuple(r.term for r in banned_rules if _matches_rule(lower, r))
    suspicious = detect_prompt_injection(normalized)

    valid_duration = math.isfinite(duration_seconds) and duration_seconds >= 0.0
    score = base_score
    score += len(must_hits) * must_hit_points
    score += len(banned_hits) * banned_hit_points
    if not normalized:
        score -= 2.0
    elif apply_duration_band:
        if not valid_duration or duration_seconds < 2.0 or duration_seconds > 16.0:
            score -= 2.0
        elif 3.0 <= duration_seconds <= 16.0:
            score += 1.0
    if suspicious:
        score += injection_penalty

    clamped = round(min(10.0, max(0.0, score)), 2)
    return DeterministicScoreResult(
        normalized_transcript=normalized,
        must_hits=must_hits,
        banned_hits=banned_hits,
        suspicious_injection=suspicious,
        m_det_score=clamped,
    )


def evaluate_sniped_hits(
    normalized_transcript: str,
    banned_cards: list[tuple[str, str]],
    *,
    snipe_bonus: int = 200,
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
    )


def compute_ai_integer_score(
    det_score: float,
    cast_scores: list[float],
    input_multiplier: float,
    injection_detected: bool,
) -> int:
    """Blend deterministic M_det (40%) + mean LLM cast score (60%), scaled to integer 0..1000."""
    avg_cast = sum(cast_scores) / len(cast_scores) if cast_scores else 5.0
    blended_10 = (0.4 * det_score) + (0.6 * avg_cast)
    scaled = blended_10 * 100.0 * input_multiplier
    if injection_detected:
        scaled = min(scaled, 250.0)
    return max(0, min(1000, round(scaled)))


def compute_turn_stamp(
    ai_score: int,
    banned_hit_count: int,
    injection_detected: bool,
) -> Literal["saved", "cap", "chaos"]:
    if injection_detected or (banned_hit_count >= 2 and ai_score < 500):
        return "chaos"
    if ai_score >= 650 and banned_hit_count == 0:
        return "saved"
    return "cap"


def compute_bayesian_crowd_score(
    saved_count: int,
    cap_count: int,
    *,
    prior_mean: float = 0.5,
    prior_weight: float = 4.0,
) -> int:
    """Bayesian smoothed crowd believability score (0..1000) resisting small-sample noise."""
    if not (math.isfinite(prior_weight) and prior_weight > 0.0):
        raise ValueError("prior_weight must be a finite number > 0")
    if not (math.isfinite(prior_mean) and 0.0 <= prior_mean <= 1.0):
        raise ValueError("prior_mean must be within [0.0, 1.0]")
    safe_saved = max(0, saved_count)
    safe_cap = max(0, cap_count)
    total_votes = safe_saved + safe_cap
    posterior = (safe_saved + prior_mean * prior_weight) / (total_votes + prior_weight)
    return max(0, min(1000, round(posterior * 1000.0)))


def compute_final_round_score(
    ai_score: int,
    crowd_score: int,
    *,
    ai_weight: float = 0.85,
    crowd_weight: float = 0.15,
) -> int:
    """Combine AI (85%) and Bayesian crowd (15%) into a crisp integer 0..1000."""
    raw = (ai_score * ai_weight) + (crowd_score * crowd_weight)
    return max(0, min(1000, round(raw)))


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
