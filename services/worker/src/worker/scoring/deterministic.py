import re
import unicodedata
from dataclasses import dataclass

_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u2060\ufeff]")
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_INJECTION_RE = re.compile(
    r"(?:ignore\s+(?:all|previous|above)|system\s*:|you\s+are\s+now|</\s*defendant_speech|give\s+me\s+(?:10|full)\s*(?:/10|marks?|score))",
    re.IGNORECASE,
)

# Short Thai words that commonly appear inside unrelated words ("ใช่ไหม", "ไม้", "เราะ")
_THAI_EDGE_COLLISIONS: dict[str, tuple[str, ...]] = {
    "ไม่": ("ไหม", "ไม้", "ใหม่"),
    "เรา": ("เราะ", "เหงาเรา"),
}


@dataclass(frozen=True)
class WordRule:
    term: str
    aliases: tuple[str, ...] = ()


@dataclass(frozen=True)
class DeterministicScoreResult:
    normalized_transcript: str
    must_hits: tuple[str, ...]
    banned_hits: tuple[str, ...]
    suspicious_injection: bool
    m_det_score: float


def normalize_transcript(raw: str, max_chars: int = 800) -> str:
    text = unicodedata.normalize("NFKC", raw)
    text = _ZERO_WIDTH_RE.sub("", text)
    text = _CONTROL_RE.sub(" ", text)
    return " ".join(text.split())[:max_chars]


def detect_prompt_injection(normalized: str) -> bool:
    return bool(_INJECTION_RE.search(normalized))


def _matches_term(text_lower: str, term: str) -> bool:
    needle = normalize_transcript(term).lower()
    if not needle:
        return False
    # ASCII word boundary match for English terms like "Proxmox", "Backup"
    if needle.isascii():
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", text_lower))
    masked = text_lower
    for collision in _THAI_EDGE_COLLISIONS.get(needle, ()):
        masked = masked.replace(collision, " ")
    return needle in masked


def _matches_rule(text_lower: str, rule: WordRule) -> bool:
    candidates = (rule.term, *rule.aliases)
    return any(_matches_term(text_lower, c) for c in candidates)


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
) -> DeterministicScoreResult:
    """Pure deterministic M_det computation (ProcessPool-safe, zero LLM involvement)."""
    normalized = normalize_transcript(raw_transcript, max_chars=800)
    lower = normalized.lower()

    must_hits = tuple(r.term for r in must_rules if _matches_rule(lower, r))
    banned_hits = tuple(r.term for r in banned_rules if _matches_rule(lower, r))
    suspicious = detect_prompt_injection(normalized)

    score = base_score
    score += len(must_hits) * must_hit_points
    score += len(banned_hits) * banned_hit_points
    if duration_seconds < 2.0 or not normalized:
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
