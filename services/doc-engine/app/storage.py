"""Blob access for the engine. Mirrors packages/storage (TypeScript): one container/folder per area."""

from pathlib import Path
from typing import Protocol

from app.errors import EngineError
from app.settings import Settings

AREAS = {"originals", "derived", "exports", "templates", "previews", "quarantine"}


def _check(area: str, key: str) -> None:
    parts = key.split("/")
    if area not in AREAS or not key or key.startswith("/") or any(p in ("", "..") for p in parts):
        raise EngineError("SCHEMA_INVALID", 422, "Invalid storage reference", f"{area}/{key}")


class BlobStore(Protocol):
    def read_bytes(self, area: str, key: str) -> bytes: ...
    def write_bytes(self, area: str, key: str, data: bytes, content_type: str) -> None: ...


class LocalStore:
    def __init__(self, root: str) -> None:
        self.root = Path(root)

    def read_bytes(self, area: str, key: str) -> bytes:
        _check(area, key)
        path = self.root / area / key
        if not path.is_file():
            raise EngineError("NOT_FOUND", 404, "Stored file not found", f"{area}/{key}")
        return path.read_bytes()

    def write_bytes(self, area: str, key: str, data: bytes, content_type: str) -> None:
        _check(area, key)
        path = self.root / area / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


class AzureStore:
    def __init__(self, connection_string: str, prefix: str) -> None:
        from azure.storage.blob import BlobServiceClient

        self.service = BlobServiceClient.from_connection_string(connection_string)
        self.prefix = prefix

    def read_bytes(self, area: str, key: str) -> bytes:
        from azure.core.exceptions import ResourceNotFoundError

        _check(area, key)
        try:
            blob = self.service.get_blob_client(f"{self.prefix}-{area}", key)
            return bytes(blob.download_blob().readall())
        except ResourceNotFoundError as exc:
            raise EngineError("NOT_FOUND", 404, "Stored file not found", f"{area}/{key}") from exc

    def write_bytes(self, area: str, key: str, data: bytes, content_type: str) -> None:
        from azure.storage.blob import ContentSettings

        _check(area, key)
        blob = self.service.get_blob_client(f"{self.prefix}-{area}", key)
        blob.upload_blob(data, overwrite=True, content_settings=ContentSettings(content_type=content_type))


def create_store(settings: Settings) -> BlobStore:
    if settings.storage_driver == "azure-blob":
        if not settings.azure_storage_connection_string:
            raise RuntimeError("DOC_ENGINE_AZURE_STORAGE_CONNECTION_STRING is required for azure-blob")
        return AzureStore(settings.azure_storage_connection_string, settings.azure_storage_container_prefix)
    return LocalStore(settings.storage_local_root)
