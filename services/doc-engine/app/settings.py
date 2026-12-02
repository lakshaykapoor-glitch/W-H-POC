from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration from environment variables (never hard-coded)."""

    model_config = SettingsConfigDict(env_prefix="DOC_ENGINE_", env_file=".env", extra="ignore")

    # Shared secret the worker sends in `X-Service-Token`. The engine is internal-only;
    # managed-identity tokens replace this in cloud environments (ARCHITECTURE §18.3).
    service_token: str = Field(min_length=16)
    log_level: str = "info"


def load_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # values come from the environment
