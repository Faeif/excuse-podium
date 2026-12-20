import math
import re
import unicodedata
from dataclasses import dataclass

_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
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
class DeterministicScoreResult:
    normalized_transcript: str
    must_hits: tuple[str, ...]
    banned_hits: tuple[str, ...]
    suspicious_injection: bool
    m_det_score: float


def normalize_transcript(raw: str, max_chars: int = 800) -> str:
    """Normalize Unicode, strip ALL format/invisible (Cf) & control chars, preserve Thai SARA AM."""
    # Strip Unicode Cf (zero-width, soft hyphen U+00AD, bidi overrides) before normalization
    stripped = "".join(ch for ch in raw if unicodedata.category(ch) != "Cf")
    text = unicodedata.normalize("NFC", stripped)
    # Unify decomposed Thai SARA AM (nikhahit + sara aa) and tone-mark ordering
    text = text.replace("\u0e4d\u0e32", "\u0e33")
    text = _CONTROL_RE.sub(" ", text)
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
    """Pure deterministic M_det computation (ProcessPool-safe, zero LLM involvement).

    Duration bands:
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
    if not normalized or not valid_duration or duration_seconds < 2.0 or duration_seconds > 16.0:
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
