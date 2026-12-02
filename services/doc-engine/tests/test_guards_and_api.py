import gzip
import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.errors import EngineError
from app.excel.guards import CFB_SIGNATURE, inspect_package
from app.main import app, settings
from app.storage import LocalStore


def test_rejects_non_excel_bytes() -> None:
    with pytest.raises(EngineError) as exc:
        inspect_package(b"not a workbook", settings)
    assert exc.value.code == "FILE_CORRUPT"


def test_rejects_password_protected_workbooks() -> None:
    fake = CFB_SIGNATURE + b"\x00" * 64 + "EncryptedPackage".encode("utf-16-le")
    with pytest.raises(EngineError) as exc:
        inspect_package(fake, settings)
    assert exc.value.code == "FILE_ENCRYPTED"


def test_rejects_zip_bombs() -> None:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("xl/workbook.xml", "<workbook/>")
        archive.writestr("xl/padding.xml", b"\0" * 20_000_000)  # compresses ~1000:1
    with pytest.raises(EngineError) as exc:
        inspect_package(buffer.getvalue(), settings)
    assert exc.value.code == "LIMIT_EXCEEDED"


def test_extract_endpoint_reads_storage_and_writes_raw_layer(tmp_path: Path, synthetic_bytes: bytes) -> None:
    store = LocalStore(str(tmp_path))
    store.write_bytes("originals", "prj_x/fv_x/original.xlsx", synthetic_bytes, "application/octet-stream")
    app.state.store = store
    client = TestClient(app)
    response = client.post(
        "/v1/excel/extract",
        headers={"x-service-token": settings.service_token},
        json={
            "fileVersionId": "fv_01JDX3Z9Y8X7W6V5T4S3R2Q1P0",
            "source": {"area": "originals", "key": "prj_x/fv_x/original.xlsx"},
            "outputKeyPrefix": "prj_x/fv_x",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["rawLayerKey"] == "prj_x/fv_x/raw-0.1.0.json.gz"
    raw = gzip.decompress(store.read_bytes("derived", body["rawLayerKey"]))
    assert b'"Machine Comparison"' in raw


def test_extract_endpoint_rejects_path_traversal() -> None:
    client = TestClient(app)
    response = client.post(
        "/v1/excel/extract",
        headers={"x-service-token": settings.service_token},
        json={"fileVersionId": "fv_01JDX3Z9Y8X7W6V5T4S3R2Q1P0",
              "source": {"area": "originals", "key": "../etc/passwd"}, "outputKeyPrefix": "x"},
    )
    assert response.status_code == 422
