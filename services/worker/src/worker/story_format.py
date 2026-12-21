"""Dual-tone story template & TTS dialogue extractor parity with TypeScript API."""

from __future__ import annotations

import re

_PLAYER_PLACEHOLDER_RE = re.compile(r"\{\{\s*(?:player|user)\s*\}\}", re.IGNORECASE)
_QUOTED_SPEECH_RE = re.compile(r'[“"]([^“”"]{1,260})[”"]')
_ASTERISK_ACTION_RE = re.compile(r"\*[^*]{1,120}\*")


def render_player_template(template: str, player_name: str | None = None) -> str:
    """Safely substitute `{{player}}` / `{{user}}` placeholders with player display name."""
    clean = "".join(ch for ch in (player_name or "") if ch.isprintable()).strip()[:32]
    replacement = clean or "Player"
    return _PLAYER_PLACEHOLDER_RE.sub(replacement, template)


def extract_spoken_dialogue_only(raw: str) -> str:
    """Extract only spoken dialogue from dual-tone (*action* "speech") text for TTS."""
    quoted = [m.group(1).strip() for m in _QUOTED_SPEECH_RE.finditer(raw) if m.group(1).strip()]
    if quoted:
        return " ".join(quoted)
    stripped = _ASTERISK_ACTION_RE.sub(" ", raw)
    return " ".join(stripped.split()).strip()
