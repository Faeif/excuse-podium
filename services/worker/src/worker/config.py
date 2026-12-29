from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[4] / ".env"


class WorkerSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_ROOT_ENV if _ROOT_ENV.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    llm_mode: Literal["mock", "gemini", "openrouter", "auto"] = "mock"
    voice_mode: Literal["mock", "soniox"] = "mock"

    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash-lite"

    openrouter_api_key: SecretStr | None = None
    openrouter_model: str = "google/gemini-3.1-flash-lite"
    openrouter_fallback_model: str = "anthropic/claude-haiku-5.5"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"

    soniox_api_key: SecretStr | None = None
    livekit_url: str | None = None
    livekit_api_key: SecretStr | None = None
    livekit_api_secret: SecretStr | None = None

    redis_url: SecretStr = SecretStr("redis://127.0.0.1:6379")
    gcs_audio_bucket: str | None = None
    worker_id: str | None = None
    worker_max_concurrency: int = Field(default=8, ge=1, le=32)
    worker_push_secret: SecretStr | None = None
    llm_timeout_seconds: float = Field(default=4.5, gt=0.1, le=30.0)
    llm_max_output_tokens: int = Field(default=180, ge=32, le=512)

    @staticmethod
    def _has_secret(value: SecretStr | None) -> bool:
        return value is not None and bool(value.get_secret_value().strip())

    @model_validator(mode="after")
    def validate_provider_keys(self) -> "WorkerSettings":
        has_gemini = self._has_secret(self.gemini_api_key)
        has_openrouter = self._has_secret(self.openrouter_api_key)
        if self.llm_mode == "gemini" and not has_gemini:
            raise ValueError("GEMINI_API_KEY is required when LLM_MODE=gemini")
        if self.llm_mode == "openrouter" and not has_openrouter:
            raise ValueError("OPENROUTER_API_KEY is required when LLM_MODE=openrouter")
        if self.llm_mode == "auto" and not (has_gemini or has_openrouter):
            raise ValueError(
                "At least one of GEMINI_API_KEY or OPENROUTER_API_KEY is required for LLM_MODE=auto"
            )
        if self.voice_mode == "soniox" and not self._has_secret(self.soniox_api_key):
            raise ValueError("SONIOX_API_KEY is required when VOICE_MODE=soniox")
        return self
