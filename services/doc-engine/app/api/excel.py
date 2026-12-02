"""POST /v1/excel/extract (API_DOCUMENTATION §7)."""

from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from app.excel.extract import extract

router = APIRouter(prefix="/excel", tags=["excel"])

KEY_PATTERN = r"^[A-Za-z0-9_][A-Za-z0-9_.-]*(/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$"


class BlobRef(BaseModel):
    model_config = ConfigDict(extra="forbid")
    area: Literal["originals", "derived"]
    key: str = Field(pattern=KEY_PATTERN, max_length=512)


class ExtractRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)
    file_version_id: str = Field(alias="fileVersionId", pattern=r"^fv_[0-9A-HJKMNP-TV-Z]{26}$")
    source: BlobRef
    output_key_prefix: str = Field(alias="outputKeyPrefix", pattern=KEY_PATTERN, max_length=400)


@router.post("/extract")
def extract_workbook(body: ExtractRequest, request: Request) -> dict[str, object]:
    """Reads the original from storage, writes the raw cell layer to `derived`, returns the structure."""
    settings = request.app.state.settings
    store = request.app.state.store
    data = store.read_bytes(body.source.area, body.source.key)
    result, raw_layer = extract(data, settings, body.file_version_id)
    raw_key = f"{body.output_key_prefix}/raw-{result['engineVersion'].split('@')[1]}.json.gz"  # type: ignore[union-attr]
    store.write_bytes("derived", raw_key, raw_layer, "application/gzip")
    result["rawLayerKey"] = raw_key
    return result
