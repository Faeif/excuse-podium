"""LiveKit Cloud outbound Agent entrypoint (ADR-003: LiveKit Agents + Soniox stt-rt-v6)."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Literal

from pydantic import SecretStr

from worker.config import WorkerSettings

SONIOX_RT_MODEL: Literal["stt-rt-v6"] = "stt-rt-v6"

logger = logging.getLogger("worker.livekit")


@dataclass(frozen=True)
class LiveKitRuntimeConfig:
    url: str
    api_key: SecretStr = field(repr=False)
    api_secret: SecretStr = field(repr=False)
    soniox_api_key: SecretStr = field(repr=False)
    soniox_stt_model: Literal["stt-rt-v6"] = SONIOX_RT_MODEL
    language_hints: tuple[str, ...] = ("th", "en")

    def __post_init__(self) -> None:
        if not self.url.startswith(("ws://", "wss://")):
            raise ValueError("LIVEKIT_URL must start with ws:// or wss://")
        if self.soniox_stt_model != SONIOX_RT_MODEL:
            raise ValueError(f"soniox_stt_model must be pinned to {SONIOX_RT_MODEL}")


def build_livekit_config(settings: WorkerSettings) -> LiveKitRuntimeConfig:
    """Validate LiveKit Cloud + Soniox credentials without unwrapping secrets into plain strings."""
    url = (settings.livekit_url or "").strip()
    missing = []
    if not url:
        missing.append("LIVEKIT_URL")
    if not settings.livekit_api_key or not settings.livekit_api_key.get_secret_value().strip():
        missing.append("LIVEKIT_API_KEY")
    if (
        not settings.livekit_api_secret
        or not settings.livekit_api_secret.get_secret_value().strip()
    ):
        missing.append("LIVEKIT_API_SECRET")
    if not settings.soniox_api_key or not settings.soniox_api_key.get_secret_value().strip():
        missing.append("SONIOX_API_KEY")
    if missing:
        raise ValueError(f"Missing LiveKit/Soniox env vars: {', '.join(missing)}")

    if (
        settings.livekit_api_key is None
        or settings.livekit_api_secret is None
        or settings.soniox_api_key is None
    ):
        raise ValueError("Missing LiveKit/Soniox secrets")

    return LiveKitRuntimeConfig(
        url=url,
        api_key=SecretStr(settings.livekit_api_key.get_secret_value().strip()),
        api_secret=SecretStr(settings.livekit_api_secret.get_secret_value().strip()),
        soniox_api_key=SecretStr(settings.soniox_api_key.get_secret_value().strip()),
        soniox_stt_model=SONIOX_RT_MODEL,
    )


def run_agent() -> None:  # pragma: no cover - requires live LiveKit Cloud session
    """Start outbound LiveKit Agent worker (`uv sync --extra livekit` required)."""
    settings = WorkerSettings()
    cfg = build_livekit_config(settings)

    from livekit.agents import (
        Agent,
        AgentSession,
        AutoSubscribe,
        JobContext,
        WorkerOptions,
        cli,
    )
    from livekit.plugins import soniox

    async def entrypoint(ctx: JobContext) -> None:
        await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)
        session = AgentSession(
            stt=soniox.STT(
                api_key=cfg.soniox_api_key.get_secret_value(),
                params=soniox.STTOptions(
                    model=cfg.soniox_stt_model,
                    language_hints=list(cfg.language_hints),
                ),
            ),
        )
        ctx.add_shutdown_callback(session.aclose)
        await session.start(
            room=ctx.room,
            agent=Agent(instructions="Excuse Podium live roleplay host."),
        )

    logger.info("starting livekit agent", extra={"url": cfg.url, "stt_model": cfg.soniox_stt_model})
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            ws_url=cfg.url,
            api_key=cfg.api_key.get_secret_value(),
            api_secret=cfg.api_secret.get_secret_value(),
        )
    )
