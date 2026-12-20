"""LiveKit Cloud outbound Agent entrypoint (ADR-003: LiveKit Agents + Soniox stt-rt-v6)."""

from __future__ import annotations

import logging
from dataclasses import dataclass

from worker.config import WorkerSettings

SONIOX_RT_MODEL = "stt-rt-v6"

logger = logging.getLogger("worker.livekit")


@dataclass(frozen=True)
class LiveKitRuntimeConfig:
    url: str
    api_key: str
    api_secret: str
    soniox_api_key: str
    soniox_stt_model: str = SONIOX_RT_MODEL
    language_hints: tuple[str, ...] = ("th", "en")


def build_livekit_config(settings: WorkerSettings) -> LiveKitRuntimeConfig:
    """Validate LiveKit Cloud + Soniox credentials before launching outbound Agent worker."""
    missing = []
    if not settings.livekit_url:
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

    assert settings.livekit_url is not None
    assert settings.livekit_api_key is not None
    assert settings.livekit_api_secret is not None
    assert settings.soniox_api_key is not None

    return LiveKitRuntimeConfig(
        url=settings.livekit_url,
        api_key=settings.livekit_api_key.get_secret_value().strip(),
        api_secret=settings.livekit_api_secret.get_secret_value().strip(),
        soniox_api_key=settings.soniox_api_key.get_secret_value().strip(),
        soniox_stt_model=SONIOX_RT_MODEL,
    )


def run_agent() -> None:  # pragma: no cover - requires live LiveKit Cloud session
    """Start outbound LiveKit Agent worker (`uv sync --extra livekit` required)."""
    settings = WorkerSettings()
    cfg = build_livekit_config(settings)

    from livekit.agents import Agent, AgentSession, JobContext, WorkerOptions, cli
    from livekit.plugins import soniox

    async def entrypoint(ctx: JobContext) -> None:
        await ctx.connect()
        session = AgentSession(
            stt=soniox.STT(
                api_key=cfg.soniox_api_key,
                params=soniox.STTOptions(
                    model=cfg.soniox_stt_model,
                    language_hints=list(cfg.language_hints),
                ),
            ),
        )
        await session.start(
            room=ctx.room,
            agent=Agent(instructions="Excuse Podium live roleplay host."),
        )

    logger.info("starting livekit agent", extra={"url": cfg.url, "stt_model": cfg.soniox_stt_model})
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            ws_url=cfg.url,
            api_key=cfg.api_key,
            api_secret=cfg.api_secret,
        )
    )
