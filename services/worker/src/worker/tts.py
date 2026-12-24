"""Soniox expressive TTS v2 (`tts-rt-v2`) client, VoiceProfile registry, and audio-tag handling."""

from __future__ import annotations

import logging
import re
import time
import unicodedata
import weakref
from dataclasses import dataclass
from typing import Literal, Protocol, Self

import httpx
from pydantic import SecretStr

from worker.config import WorkerSettings
from worker.spend import BeforeRequest, paid_client

logger = logging.getLogger("worker.tts")

SONIOX_TTS_MODEL = "tts-rt-v2"
SONIOX_TTS_URL = "https://tts-rt.soniox.com/tts"
TTS_MAX_CHARS = 115
# Audio arrives barely faster than it plays, so this has to fit a full-length line.
TTS_DEFAULT_TIMEOUT_S = 9.0
# The provider allows few lines at once; the verdict still has to fit its time on screen.
TTS_BUSY_WAIT_S = 3.0
TTS_BUSY_RETRY_S = 0.5
TTS_MAX_AUDIO_BYTES = 2 * 1024 * 1024
TTS_SPEED_MIN = 0.7
TTS_SPEED_MAX = 1.3

KNOWN_AUDIO_TAGS: frozenset[str] = frozenset(
    {
        "[laughs]",
        "[laughing]",
        "[chuckles]",
        "[giggles]",
        "[gasp]",
        "[sigh]",
        "[sighs]",
        "[sighing]",
        "[whispering]",
        "[softly]",
        "[excited]",
        "[happy]",
        "[sad]",
        "[angry]",
        "[surprised]",
        "[nervous]",
        "[fearful]",
        "[annoyed]",
        "[relieved]",
        "[disappointed]",
        "[curious]",
        "[delighted]",
        "[calm]",
        "[warm]",
        "[stern]",
        "[serious]",
        "[playful]",
        "[sarcastic]",
        "[flirty]",
        "[deadpan]",
        "[sincerely]",
        "[reassuringly]",
        "[dramatically]",
        "[mockingly]",
        "[sobs]",
        "[sniffles]",
        "[tired]",
    }
)

_BRACKET_TAG_RE = re.compile(r"\[[^\]]*\]")
_BARE_SOUND_TAG_RE = re.compile(r"^(laughs|chuckles|giggles|sighs|gasps?)\s+")
_UNCLOSED_BRACKET_RE = re.compile(r"\[[^\]]*$")
_BOLD_MD_RE = re.compile(r"\*\*([^*]{1,80})\*\*")
_EMOTE_ACTION_RE = re.compile(r"\*[^*]{1,40}\*")
_PAREN_ACTION_RE = re.compile(r"\([^()]{1,40}\)")
_URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
_XML_TAG_RE = re.compile(r"<[^>]{1,80}>")
_MARKDOWN_NOISE_RE = re.compile(r"[*_`~#|\\{}<>]+")
_EMOJI_RE = re.compile(
    "[\U0001f300-\U0001faff\U00002600-\U000027bf\U0000fe0f\U0000200d]+",
    flags=re.UNICODE,
)


@dataclass(frozen=True)
class VoiceProfile:
    cast_id: str
    voice_id: str
    style_hint: str
    cadence_sample: str
    dialect_hint: Literal["thai-central", "thai-south", "thai-isan", "thai-north", "anime", "free"]
    allowed_tags: tuple[str, ...]
    source: Literal["builtin", "cloned"] = "builtin"
    speed: float = 1.0
    silence_reduction: bool = True


def clamp_tts_speed(speed: float) -> float:
    return max(TTS_SPEED_MIN, min(TTS_SPEED_MAX, round(float(speed), 2)))


# Verified against live `GET https://api.soniox.com/v1/tts-models` (`tts-rt-v2` 200-voice catalog).
# Language-agnostic English acting directions ensure official characters mirror ANY player language
# cleanly, while UGC/remixed characters override this completely via `custom_spec`.
DEFAULT_VOICE_PROFILES: dict[str, VoiceProfile] = {
    "ajarn-pae": VoiceProfile(
        cast_id="ajarn-pae",
        voice_id="Daniel",
        style_hint=(
            "Strict, eagle-eyed professor who pokes holes in excuses yet cracks "
            "a dry chuckle when a lie gets absurd"
        ),
        cadence_sample=(
            "Wait a second... blaming the power outage again when the logs are right on screen?"
        ),
        dialect_hint="free",
        allowed_tags=("[sighs]", "[chuckles]", "[stern]", "[sarcastic]", "[surprised]"),
        speed=0.96,
    ),
    "captain-joke": VoiceProfile(
        cast_id="captain-joke",
        voice_id="Rohan",
        style_hint=(
            "Over-the-top shonen anime hype-man who yells dramatic punchlines and laughs loudly"
        ),
        cadence_sample=(
            "Whoa! Legendary improvisation right there! That was a forbidden ultimate move!"
        ),
        dialect_hint="anime",
        allowed_tags=("[laughs]", "[playful]", "[excited]", "[dramatically]", "[gasp]"),
        speed=1.12,
    ),
    "gossip-queen": VoiceProfile(
        cast_id="gossip-queen",
        voice_id="Reyna",
        style_hint=(
            "Fierce, theatrical gossip diva with dramatic gasps, sharp teasing, "
            "and soap-opera energy"
        ),
        cadence_sample=(
            "Oh honey, please! Even a prime-time soap opera would blush at an excuse that messy!"
        ),
        dialect_hint="free",
        allowed_tags=("[gasp]", "[mockingly]", "[whispering]", "[dramatically]", "[surprised]"),
        speed=1.1,
    ),
    "ton": VoiceProfile(
        cast_id="ton",
        voice_id="Bryce",
        style_hint=(
            "Hot-headed dorm roommate whose stuff went missing; talks fast and fires follow-ups"
        ),
        cadence_sample=(
            "Hey, stop dodging! Did my headphones just sprout legs and walk into your room?!"
        ),
        dialect_hint="free",
        allowed_tags=("[angry]", "[annoyed]", "[sighs]", "[gasp]", "[chuckles]"),
        speed=1.08,
    ),
    "jay": VoiceProfile(
        cast_id="jay",
        voice_id="Gilang",
        style_hint=(
            "Observant armchair-detective roommate who spots contradictions with a playful smirk"
        ),
        cadence_sample=(
            "Funny thing... your light was still on at 2 AM, so that alibi looks shaky."
        ),
        dialect_hint="free",
        allowed_tags=("[chuckles]", "[sarcastic]", "[whispering]", "[curious]"),
        speed=1.02,
    ),
    "somjeed": VoiceProfile(
        cast_id="somjeed",
        voice_id="Rina",
        style_hint=(
            "Cheeky, smug talking cat perched on the fridge who exposes human lies deadpan"
        ),
        cadence_sample=(
            "Meow~ Humans are terrible liars. I was napping on the fridge and saw everything."
        ),
        dialect_hint="anime",
        allowed_tags=("[giggles]", "[deadpan]", "[whispering]", "[mockingly]", "[sighs]"),
        speed=1.12,
    ),
    "mind": VoiceProfile(
        cast_id="mind",
        voice_id="Aoi",
        style_hint=(
            "Playful romcom crush who tries to act cool while teasing and catching jealous hints"
        ),
        cadence_sample=(
            "Oh, you remembered my order? Wait... who were you just texting under the table?"
        ),
        dialect_hint="free",
        allowed_tags=("[giggles]", "[flirty]", "[playful]", "[whispering]", "[surprised]"),
        speed=1.02,
    ),
    "guy": VoiceProfile(
        cast_id="guy",
        voice_id="Hyunwoo",
        style_hint="Smooth, confident romcom rival with velvet charm and razor-sharp polite digs",
        cadence_sample="Relax, I can hold the drink if you are running out of excuses already.",
        dialect_hint="free",
        allowed_tags=("[chuckles]", "[flirty]", "[sarcastic]", "[whispering]"),
        speed=0.98,
    ),
    "palm": VoiceProfile(
        cast_id="palm",
        voice_id="Nina",
        style_hint=(
            "Mischievous best friend filming everything on their phone with lively regional banter"
        ),
        cadence_sample="No way! Caught in 4K already, friend—you look super suspicious right now!",
        dialect_hint="thai-isan",
        allowed_tags=("[laughing]", "[playful]", "[excited]", "[whispering]"),
        speed=1.1,
    ),
    "hr-head": VoiceProfile(
        cast_id="hr-head",
        voice_id="Margo",
        style_hint="Icy-polite HR director whose calm single questions make the whole room sweat",
        cadence_sample="Noted... adding that straight to your quarterly KPI review. Anything else?",
        dialect_hint="free",
        allowed_tags=("[deadpan]", "[sarcastic]", "[sighs]", "[calm]"),
        speed=0.94,
    ),
    "senior-hype": VoiceProfile(
        cast_id="senior-hype",
        voice_id="Owen",
        style_hint="Playful office senior who hypes bold teammates and cracks jokes in stand-ups",
        cadence_sample="Bold move! Pitching that straight to the boss takes guts—respect!",
        dialect_hint="free",
        allowed_tags=("[laughs]", "[playful]", "[chuckles]", "[excited]"),
        speed=1.04,
    ),
    "vip-client": VoiceProfile(
        cast_id="vip-client",
        voice_id="Victoria",
        style_hint="Demanding, composed VIP client who secretly softens for genuinely funny wit",
        cadence_sample=(
            "I did not wire this budget for bedtime stories... though that pitch was creative."
        ),
        dialect_hint="free",
        allowed_tags=("[stern]", "[sighs]", "[surprised]", "[chuckles]"),
        speed=0.94,
    ),
    "king": VoiceProfile(
        cast_id="king",
        voice_id="Arthur",
        style_hint="Booming, theatrical fantasy king who treats every petty excuse like treason",
        cadence_sample=(
            "Insolence! You claim a dragon ate the sacred blade before my royal throne?!"
        ),
        dialect_hint="anime",
        allowed_tags=("[dramatically]", "[laughs]", "[angry]", "[gasp]"),
        speed=0.9,
    ),
    "mage": VoiceProfile(
        cast_id="mage",
        voice_id="Freya",
        style_hint="Sharp-tongued party archmage delivering logical takedowns with biting sarcasm",
        cadence_sample="The mana in this room is cleaner than that alibi. Cast a better lie.",
        dialect_hint="anime",
        allowed_tags=("[sarcastic]", "[sighs]", "[chuckles]", "[gasp]"),
        speed=1.0,
    ),
    "pawn-uncle": VoiceProfile(
        cast_id="pawn-uncle",
        voice_id="Russell",
        style_hint="Street-smart pawnshop uncle with brisk haggling rhythm and warm southern humor",
        cadence_sample="Whoa there! What tall tale are you bringing today? Talk straight!",
        dialect_hint="thai-south",
        allowed_tags=("[laughs]", "[warm]", "[chuckles]", "[gasp]"),
        speed=1.04,
    ),
}

FALLBACK_VOICE_PROFILE = VoiceProfile(
    cast_id="default",
    voice_id="Daniel",
    style_hint="Playful improvisational actor who mirrors the player's language and comedic energy",
    cadence_sample="Be honest now—did you really expect anyone to buy that excuse?!",
    dialect_hint="free",
    allowed_tags=("[chuckles]", "[gasp]", "[sighs]", "[laughs]"),
)


def _normalize_clean_text(raw: str) -> str:
    """Strip emojis, URLs, markdown, XML/code noise, and *action*/(action) stage directions."""
    chars = [
        " " if unicodedata.category(ch) == "Cc" else ch
        for ch in raw
        if unicodedata.category(ch) != "Cf"
    ]
    text = unicodedata.normalize("NFC", "".join(chars)).replace("\u0e4d\u0e32", "\u0e33")
    text = _BARE_SOUND_TAG_RE.sub(r"[\1] ", text)
    text = _URL_RE.sub(" ", text)
    text = _XML_TAG_RE.sub(" ", text)
    text = _BOLD_MD_RE.sub(r"\1", text)
    text = _EMOTE_ACTION_RE.sub(" ", text)
    text = _PAREN_ACTION_RE.sub(" ", text)
    text = _EMOJI_RE.sub(" ", text)
    text = _MARKDOWN_NOISE_RE.sub(" ", text)
    return " ".join(text.split())


def get_voice_profile(
    cast_id: str,
    voice_override_id: str | None = None,
    custom_spec: VoiceProfile | None = None,
) -> VoiceProfile:
    """Resolve a character's voice profile.

    Priority:
    1. Data-driven `custom_spec` from a User-Created or AI-Generated EpisodeSpec (UGC-first!).
    2. Built-in official preset in `DEFAULT_VOICE_PROFILES`.
    3. Language-agnostic `FALLBACK_VOICE_PROFILE`.
    Any explicit `voice_override_id` (e.g., cloned Soniox voice) overrides `voice_id`.
    """
    base = custom_spec or DEFAULT_VOICE_PROFILES.get(cast_id, FALLBACK_VOICE_PROFILE)
    if voice_override_id and voice_override_id.strip():
        return VoiceProfile(
            cast_id=base.cast_id,
            voice_id=voice_override_id.strip(),
            style_hint=base.style_hint,
            cadence_sample=base.cadence_sample,
            dialect_hint=base.dialect_hint,
            allowed_tags=base.allowed_tags,
            source="cloned",
            speed=clamp_tts_speed(base.speed),
            silence_reduction=base.silence_reduction,
        )
    return base


def strip_audio_tags(text: str) -> str:
    """Remove bracketed Soniox audio tags, nested/unclosed brackets, and *action* emotes."""
    cleaned = _normalize_clean_text(text)
    prev = None
    while prev != cleaned:
        prev = cleaned
        cleaned = _BRACKET_TAG_RE.sub(" ", cleaned)
    cleaned = _UNCLOSED_BRACKET_RE.sub(" ", cleaned)
    cleaned = cleaned.replace("[", " ").replace("]", " ")
    return " ".join(cleaned.split())


def sanitize_expressive_text(
    text: str,
    allowed_tags: tuple[str, ...] | None = None,
    *,
    max_tags: int = 2,
    max_chars: int = TTS_MAX_CHARS,
) -> str:
    """Keep up to `max_tags` whitelisted Soniox v2 audio tags without ever truncating mid-tag."""
    permitted = frozenset(allowed_tags) if allowed_tags is not None else KNOWN_AUDIO_TAGS
    normalized = _normalize_clean_text(text)
    normalized = _UNCLOSED_BRACKET_RE.sub(" ", normalized)
    kept_tags = 0

    def _replace(match: re.Match[str]) -> str:
        nonlocal kept_tags
        token = match.group(0).strip().lower()
        if token in permitted and kept_tags < max_tags:
            kept_tags += 1
            return f" {token} "
        return " "

    cleaned = _BRACKET_TAG_RE.sub(_replace, normalized)
    cleaned = " ".join(cleaned.split())
    if len(cleaned) <= max_chars:
        return cleaned

    # Truncate safely without splitting an open [tag]
    cut = cleaned[:max_chars]
    last_open = cut.rfind("[")
    last_close = cut.rfind("]")
    if last_open > last_close:
        cut = cut[:last_open]
    return cut.strip()


@dataclass(frozen=True)
class TTSResult:
    audio_bytes: bytes | None
    content_type: str
    audio_key: str | None
    spoken_text: str
    voice_id: str
    provider: str
    fallback: bool


class AudioStorageUploader(Protocol):
    def upload(self, object_key: str, data: bytes, content_type: str) -> bool: ...


class TTSClient(Protocol):
    def synthesize(
        self,
        *,
        text: str,
        cast_id: str,
        object_key: str,
        language: str | None = None,
        voice_override_id: str | None = None,
        custom_spec: VoiceProfile | None = None,
    ) -> TTSResult: ...

    def close(self) -> None: ...


class MockTTSClient:
    """Zero-cost deterministic TTS adapter for CI, dev, and 200-VU load tests."""

    def synthesize(
        self,
        *,
        text: str,
        cast_id: str,
        object_key: str,
        language: str | None = None,
        voice_override_id: str | None = None,
        custom_spec: VoiceProfile | None = None,
    ) -> TTSResult:
        profile = get_voice_profile(
            cast_id, voice_override_id=voice_override_id, custom_spec=custom_spec
        )
        spoken = sanitize_expressive_text(text, profile.allowed_tags)
        if not strip_audio_tags(spoken):
            return TTSResult(
                audio_bytes=None,
                content_type="audio/mpeg",
                audio_key=None,
                spoken_text="",
                voice_id=profile.voice_id,
                provider="tts-empty-fallback",
                fallback=True,
            )
        return TTSResult(
            audio_bytes=b"MOCK_TTS_AUDIO",
            content_type="audio/mpeg",
            audio_key=object_key,
            spoken_text=spoken,
            voice_id=profile.voice_id,
            provider="mock-tts",
            fallback=False,
        )

    def close(self) -> None:
        return None


def _is_busy(err: Exception) -> bool:
    return isinstance(err, httpx.HTTPStatusError) and err.response.status_code == 429


class SonioxTTSClient:
    """Real Soniox `tts-rt-v2` expressive TTS client with total deadline & size guards."""

    def __init__(
        self,
        api_key: str,
        *,
        endpoint_url: str = SONIOX_TTS_URL,
        timeout_s: float = TTS_DEFAULT_TIMEOUT_S,
        http_client: httpx.Client | None = None,
        before_request: BeforeRequest | None = None,
    ) -> None:
        cleaned_key = api_key.strip()
        if not cleaned_key:
            raise ValueError("Soniox TTS api_key must be non-empty")
        self._api_key = SecretStr(cleaned_key)
        self._endpoint_url = endpoint_url
        self._timeout_s = timeout_s
        self._owns_client = http_client is None
        self._client = http_client or paid_client(timeout_s, before_request)
        self._finalizer = weakref.finalize(self, self._client.close) if self._owns_client else None

    def close(self) -> None:
        if self._finalizer is not None:
            self._finalizer()
            self._finalizer = None

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def _speak(self, payload: dict[str, object]) -> tuple[bytes, str]:
        deadline = time.monotonic() + self._timeout_s
        with self._client.stream(
            "POST",
            self._endpoint_url,
            headers={
                "Authorization": f"Bearer {self._api_key.get_secret_value()}",
                "Content-Type": "application/json",
            },
            json=payload,
        ) as res:
            res.raise_for_status()
            content_type = res.headers.get("content-type", "")
            if not content_type.lower().startswith("audio/"):
                raise ValueError(f"Unexpected Soniox TTS content-type: {content_type!r}")
            chunks: list[bytes] = []
            total = 0
            for chunk in res.iter_bytes():
                if time.monotonic() > deadline:
                    raise httpx.ReadTimeout("Soniox TTS total deadline exceeded")
                total += len(chunk)
                if total > TTS_MAX_AUDIO_BYTES:
                    raise ValueError("Soniox TTS audio exceeded max size cap")
                chunks.append(chunk)
        if not total:
            raise ValueError("Soniox TTS returned empty audio body")
        return b"".join(chunks), content_type

    def _speak_when_free(self, payload: dict[str, object]) -> tuple[bytes, str]:
        give_up_at = time.monotonic() + TTS_BUSY_WAIT_S
        while True:
            try:
                return self._speak(payload)
            except httpx.HTTPStatusError as err:
                if not _is_busy(err) or time.monotonic() >= give_up_at:
                    raise
            time.sleep(TTS_BUSY_RETRY_S)

    def synthesize(
        self,
        *,
        text: str,
        cast_id: str,
        object_key: str,
        language: str | None = None,
        voice_override_id: str | None = None,
        custom_spec: VoiceProfile | None = None,
    ) -> TTSResult:
        profile = get_voice_profile(
            cast_id, voice_override_id=voice_override_id, custom_spec=custom_spec
        )
        spoken = sanitize_expressive_text(text, profile.allowed_tags)
        if not strip_audio_tags(spoken):
            return TTSResult(
                audio_bytes=None,
                content_type="audio/mpeg",
                audio_key=None,
                spoken_text="",
                voice_id=profile.voice_id,
                provider="tts-empty-fallback",
                fallback=True,
            )

        payload: dict[str, object] = {
            "model": SONIOX_TTS_MODEL,
            "voice": profile.voice_id,
            "audio_format": "mp3",
            "text": spoken,
            "speed": clamp_tts_speed(profile.speed),
            "silence_reduction": profile.silence_reduction,
        }
        if language:
            payload["language"] = language

        try:
            audio_bytes, content_type = self._speak_when_free(payload)
            return TTSResult(
                audio_bytes=audio_bytes,
                content_type=content_type,
                audio_key=object_key,
                spoken_text=spoken,
                voice_id=profile.voice_id,
                provider=f"soniox:{SONIOX_TTS_MODEL}",
                fallback=False,
            )
        except httpx.TimeoutException:
            logger.warning("soniox tts timed out", extra={"cast_id": cast_id})
            return TTSResult(
                audio_bytes=None,
                content_type="audio/mpeg",
                audio_key=None,
                spoken_text=spoken,
                voice_id=profile.voice_id,
                provider="tts-timeout-fallback",
                fallback=True,
            )
        except Exception as err:
            busy = _is_busy(err)
            logger.warning(
                "soniox tts failed; falling back to subtitle-only",
                extra={"cast_id": cast_id, "error_type": type(err).__name__, "busy": busy},
            )
            return TTSResult(
                audio_bytes=None,
                content_type="audio/mpeg",
                audio_key=None,
                spoken_text=spoken,
                voice_id=profile.voice_id,
                provider="tts-busy-fallback" if busy else "tts-error-fallback",
                fallback=True,
            )


def create_tts_client(
    settings: WorkerSettings, before_request: BeforeRequest | None = None
) -> TTSClient:
    if settings.voice_mode == "mock" or not settings.soniox_api_key:
        return MockTTSClient()
    key = settings.soniox_api_key.get_secret_value().strip()
    if not key:
        return MockTTSClient()
    return SonioxTTSClient(
        api_key=key, timeout_s=TTS_DEFAULT_TIMEOUT_S, before_request=before_request
    )
