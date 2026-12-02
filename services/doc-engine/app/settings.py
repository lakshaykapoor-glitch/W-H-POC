from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration from environment variables (never hard-coded)."""

    model_config = SettingsConfigDict(env_prefix="DOC_ENGINE_", env_file=".env", extra="ignore")

    # Shared secret the worker sends in `X-Service-Token`. The engine is internal-only;
    # managed-identity tokens replace this in cloud environments (ARCHITECTURE §18.3).
    service_token: str = Field(min_length=16)
    log_level: str = "info"

    # Storage: the engine reads originals and writes derived data itself (ARCHITECTURE §9).
    storage_driver: Literal["local", "azure-blob"] = "local"
    storage_local_root: str = "/tmp/wh-storage"  # noqa: S108 - development driver only
    azure_storage_connection_string: str | None = None
    azure_storage_container_prefix: str = "wh"

    # Extraction guards (EXCEL_ANALYSIS §9.4, ARCHITECTURE §20.1)
    max_file_bytes: int = 25 * 1024 * 1024
    max_uncompressed_bytes: int = 256 * 1024 * 1024
    max_compression_ratio: int = 200
    max_cells: int = 500_000


def load_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # values come from the environment
