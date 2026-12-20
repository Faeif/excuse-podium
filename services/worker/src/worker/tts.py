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

logger = logging.getLogger("worker.tts")

SONIOX_TTS_MODEL = "tts-rt-v2"
SONIOX_TTS_URL = "https://tts-rt.soniox.com/tts"
TTS_MAX_CHARS = 115
TTS_DEFAULT_TIMEOUT_S = 4.0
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
_UNCLOSED_BRACKET_RE = re.compile(r"\[[^\]]*$")
_EMOTE_ACTION_RE = re.compile(r"\*[^*]{1,40}\*")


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


# Verified against live `GET https://api.soniox.com/v1/tts-models` (`tts-rt-v2` 200-voice catalog)
DEFAULT_VOICE_PROFILES: dict[str, VoiceProfile] = {
    "ajarn-pae": VoiceProfile(
        cast_id="ajarn-pae",
        voice_id="Daniel",
        style_hint="อาจารย์สุดเนี้ยบ จับผิดคม แต่หลุดขำแห้งเวลาข้ออ้างมั่วเกินเบอร์",
        cadence_sample="เดี๋ยวนะครับ... อ้างไฟดับอีกรอบแล้วนะ แต่ log มันฟ้องคาจอเลย!",
        dialect_hint="thai-central",
        allowed_tags=("[sighs]", "[chuckles]", "[stern]", "[sarcastic]", "[surprised]"),
        speed=0.96,
    ),
    "captain-joke": VoiceProfile(
        cast_id="captain-joke",
        voice_id="Rohan",
        style_hint="พากย์เวอร์สไตล์พระเอกอนิเมะโชเน็น ชงมุกแรง ฮาดัง ตบมุกไม่พัก",
        cadence_sample="โอ้โหหห! สกิลแถระดับตำนานมาแล้วเว้ยเพื่อน! นี่มันไม้ตายลับชัดๆ!",
        dialect_hint="anime",
        allowed_tags=("[laughs]", "[playful]", "[excited]", "[dramatically]", "[gasp]"),
        speed=1.12,
    ),
    "gossip-queen": VoiceProfile(
        cast_id="gossip-queen",
        voice_id="Reyna",
        style_hint="จริตตัวแม่จัดจ้าน แซวแรง ตกใจโอเวอร์ ขยายข่าวเก่งเหมือนเม้าท์หลังไมค์",
        cadence_sample="ว้ายยย คุณขาาา! แถแบบนี้ละครหลังข่าวยังอายเลยนะแม่!",
        dialect_hint="thai-central",
        allowed_tags=("[gasp]", "[mockingly]", "[whispering]", "[dramatically]", "[surprised]"),
        speed=1.1,
    ),
    "ton": VoiceProfile(
        cast_id="ton",
        voice_id="Bryce",
        style_hint="เพื่อนร่วมหอที่ของหายแล้วขึ้นง่าย พูดเร็ว ถามจี้หาความจริง",
        cadence_sample="เฮ้ยๆ อย่าเพิ่งเบี่ยงประเด็น! แล้วของฉันมันเดินไปห้องแกเองเหรอ?!",
        dialect_hint="thai-central",
        allowed_tags=("[angry]", "[annoyed]", "[sighs]", "[gasp]", "[chuckles]"),
        speed=1.08,
    ),
    "jay": VoiceProfile(
        cast_id="jay",
        voice_id="Gilang",
        style_hint="รูมเมทสายสืบ ช่างสังเกต ชอบจับผิดพิรุธแบบกวนๆ",
        cadence_sample="แปลกนะ... เมื่อคืนตอนตีสองยังเห็นเปิดไฟอยู่เลย ไม่เนียนอะเพื่อน",
        dialect_hint="thai-central",
        allowed_tags=("[chuckles]", "[sarcastic]", "[whispering]", "[curious]"),
        speed=1.02,
    ),
    "somjeed": VoiceProfile(
        cast_id="somjeed",
        voice_id="Rina",
        style_hint="แมวพูดได้เสียงเล็กแสบๆ หยิ่งแต่รู้ทุกความลับในหอ ชอบแฉหน้าตาย",
        cadence_sample="เมี้ยว~ มนุษย์นี่โกหกไม่เก่งเลยนะ ฉันนอนดูอยู่บนตู้เย็นเห็นหมด!",
        dialect_hint="anime",
        allowed_tags=("[giggles]", "[deadpan]", "[whispering]", "[mockingly]", "[sighs]"),
        speed=1.12,
    ),
    "mind": VoiceProfile(
        cast_id="mind",
        voice_id="Aoi",
        style_hint="เขินแต่เก๊กฟอร์มเก่ง แซวหยอกล้อเก่ง และแอบจับผิด/หึงแบบเนียนๆ",
        cadence_sample="อ้าว... จำได้ด้วยเหรอว่าไม่ชอบหวาน แต่เมื่อกี้แอบคุยกับใครอยู่อะ?",
        dialect_hint="thai-central",
        allowed_tags=("[giggles]", "[flirty]", "[playful]", "[whispering]", "[surprised]"),
        speed=1.02,
    ),
    "guy": VoiceProfile(
        cast_id="guy",
        voice_id="Hyunwoo",
        style_hint="คู่แข่งสายหล่อ น้ำเสียงนุ่มมั่นใจ แหย่คู่แข่งนิ่มๆ แต่เจ็บจี๊ด",
        cadence_sample="ใจเย็นๆ นะน้อง เดี๋ยวพี่ช่วยถือแก้วให้ก็ได้ ถ้าแถต่อไม่ไหวอะ",
        dialect_hint="thai-central",
        allowed_tags=("[chuckles]", "[flirty]", "[sarcastic]", "[whispering]"),
        speed=0.98,
    ),
    "palm": VoiceProfile(
        cast_id="palm",
        voice_id="Aiman",
        style_hint="เพื่อนซี้สายแอบถ่าย ชงมุกเก่ง แทรกคำอีสานม่วนๆ เวลาแซว",
        cadence_sample="ป๊าดโธ่! เอาอีหลีบ่นี่เพื่อน ทรงนี้มีพิรุธคักๆ ถ่ายคลิปไว้แล้วเด้อ!",
        dialect_hint="thai-isan",
        allowed_tags=("[laughing]", "[playful]", "[excited]", "[whispering]"),
        speed=1.1,
    ),
    "hr-head": VoiceProfile(
        cast_id="hr-head",
        voice_id="Margo",
        style_hint="หัวหน้าฝ่าย HR สุภาพเยือกเย็น ยิ้มเชือด ถามคำเดียวเหงื่อตกทั้งห้อง",
        cadence_sample="เข้าใจค่ะ... งั้นขออนุญาตจดเข้าบันทึก KPI รอบนี้นะคะ มีอะไรเสริมไหม?",
        dialect_hint="thai-central",
        allowed_tags=("[deadpan]", "[sarcastic]", "[sighs]", "[calm]"),
        speed=0.94,
    ),
    "senior-hype": VoiceProfile(
        cast_id="senior-hype",
        voice_id="Owen",
        style_hint="รุ่นพี่ออฟฟิศตัวชง ขี้เล่น ชอบแซวเพื่อนร่วมทีมตอนพรีเซนต์",
        cadence_sample="เอาเรื่องว่ะน้อง! กล้าพูดต่อหน้าบอสขนาดนี้ พี่ขอยกนิ้วให้เลย!",
        dialect_hint="thai-central",
        allowed_tags=("[laughs]", "[playful]", "[chuckles]", "[excited]"),
        speed=1.04,
    ),
    "vip-client": VoiceProfile(
        cast_id="vip-client",
        voice_id="Dominic",
        style_hint="ลูกค้า VIP จริงจัง คาดหวังสูง แต่ใจอ่อนถ้ามุกฮาจริง",
        cadence_sample="ผมจ่ายงบมาไม่ใช่เพื่อฟังนิทานนะ... แต่ข้ออ้างนี้มันก็ creative ดี",
        dialect_hint="thai-central",
        allowed_tags=("[stern]", "[sighs]", "[surprised]", "[chuckles]"),
        speed=0.94,
    ),
    "king": VoiceProfile(
        cast_id="king",
        voice_id="Arthur",
        style_hint="พระราชาเครายาว เสียงทุ้มใหญ่สไตล์อนิเมะแฟนตาซี โอเวอร์แอคติ้งทุกประโยค",
        cadence_sample="บังอาจนัก! กล้าอ้างมังกรกินดาบศักดิ์สิทธิ์ต่อหน้าราชบัลลังก์ข้าเรอะ?!",
        dialect_hint="anime",
        allowed_tags=("[dramatically]", "[laughs]", "[angry]", "[gasp]"),
        speed=0.9,
    ),
    "mage": VoiceProfile(
        cast_id="mage",
        voice_id="Freya",
        style_hint="นักเวทย์ร่วมตี้ พูดจามีหลักการแต่ชอบเหน็บแรงๆ",
        cadence_sample="มานาในห้องนี้ยังสะอาดกว่าข้ออ้างของเจ้าเลยนะ ลองร่ายเหตุผลใหม่สิ",
        dialect_hint="anime",
        allowed_tags=("[sarcastic]", "[sighs]", "[chuckles]", "[gasp]"),
        speed=1.0,
    ),
    "pawn-uncle": VoiceProfile(
        cast_id="pawn-uncle",
        voice_id="Russell",
        style_hint="ลุงร้านจำนำสายใต้ จังหวะฉะฉานต่อรองเก่ง สอดแทรกสำนวนใต้ให้มีสีสัน",
        cadence_sample="อ้าวเห้อ! มาพันพรืออีกหล่ะไอ้บ่าว แหลงให้ชัดๆ ตะ ลุงฟังไม่ทัน!",
        dialect_hint="thai-south",
        allowed_tags=("[laughs]", "[warm]", "[chuckles]", "[gasp]"),
        speed=1.04,
    ),
}

FALLBACK_VOICE_PROFILE = VoiceProfile(
    cast_id="default",
    voice_id="Daniel",
    style_hint="คุยสนุก เป็นธรรมชาติ หยอกล้อตามสถานการณ์",
    cadence_sample="เอาดีๆ นะ ข้ออ้างนี้มันฟังขึ้นจริงเหรอ?!",
    dialect_hint="free",
    allowed_tags=("[chuckles]", "[gasp]", "[sighs]", "[laughs]"),
)


def _normalize_clean_text(raw: str) -> str:
    chars = [
        " " if unicodedata.category(ch) == "Cc" else ch
        for ch in raw
        if unicodedata.category(ch) != "Cf"
    ]
    text = unicodedata.normalize("NFC", "".join(chars)).replace("\u0e4d\u0e32", "\u0e33")
    text = _EMOTE_ACTION_RE.sub(" ", text)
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


class SonioxTTSClient:
    """Real Soniox `tts-rt-v2` expressive TTS client with total deadline & size guards."""

    def __init__(
        self,
        api_key: str,
        *,
        endpoint_url: str = SONIOX_TTS_URL,
        timeout_s: float = TTS_DEFAULT_TIMEOUT_S,
        http_client: httpx.Client | None = None,
    ) -> None:
        cleaned_key = api_key.strip()
        if not cleaned_key:
            raise ValueError("Soniox TTS api_key must be non-empty")
        self._api_key = SecretStr(cleaned_key)
        self._endpoint_url = endpoint_url
        self._timeout_s = timeout_s
        self._owns_client = http_client is None
        self._client = http_client or httpx.Client(timeout=timeout_s)
        self._finalizer = weakref.finalize(self, self._client.close) if self._owns_client else None

    def close(self) -> None:
        if self._finalizer is not None:
            self._finalizer()
            self._finalizer = None

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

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

        deadline = time.monotonic() + self._timeout_s
        try:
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
                audio_bytes = b"".join(chunks)
            if not audio_bytes:
                raise ValueError("Soniox TTS returned empty audio body")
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
            logger.warning(
                "soniox tts failed; falling back to subtitle-only",
                extra={"cast_id": cast_id, "error_type": type(err).__name__},
            )
            return TTSResult(
                audio_bytes=None,
                content_type="audio/mpeg",
                audio_key=None,
                spoken_text=spoken,
                voice_id=profile.voice_id,
                provider="tts-error-fallback",
                fallback=True,
            )


def create_tts_client(settings: WorkerSettings) -> TTSClient:
    if settings.voice_mode == "mock" or not settings.soniox_api_key:
        return MockTTSClient()
    key = settings.soniox_api_key.get_secret_value().strip()
    if not key:
        return MockTTSClient()
    return SonioxTTSClient(api_key=key, timeout_s=TTS_DEFAULT_TIMEOUT_S)
