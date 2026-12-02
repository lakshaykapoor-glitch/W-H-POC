"""FastAPI entry point.

The engine is stateless: no database access, no internet egress, storage access only
(ARCHITECTURE AD-10). Endpoints by milestone:
  M1  POST /v1/excel/extract
  M3  POST /v1/templates/profile, POST /v1/text/fit
  M6  POST /v1/pptx/render, /v1/pptx/render-slide, /v1/pptx/verify
"""

import hmac

from fastapi import APIRouter, Depends, FastAPI, Header
from fastapi.exceptions import RequestValidationError

from app import __version__
from app.api import excel
from app.errors import EngineError, engine_error_handler, validation_error_handler
from app.settings import Settings, load_settings
from app.storage import create_store

settings: Settings = load_settings()

app = FastAPI(
    title="Sales Insight Studio document engine",
    version=__version__,
    docs_url=None,  # internal service: no public docs UI
    redoc_url=None,
)
app.state.settings = settings
app.state.store = create_store(settings)
app.add_exception_handler(EngineError, engine_error_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)


def require_service_token(x_service_token: str | None = Header(default=None)) -> None:
    """Constant-time comparison of the shared service token."""
    if x_service_token is None or not hmac.compare_digest(x_service_token, settings.service_token):
        raise EngineError("UNAUTHENTICATED", 401, "Service token missing or invalid")


@app.get("/health")
def health() -> dict[str, str]:
    """Liveness probe (no token required)."""
    return {"status": "ok", "version": __version__}


v1 = APIRouter(prefix="/v1", dependencies=[Depends(require_service_token)])


@v1.get("/info")
def info() -> dict[str, object]:
    """Authenticated smoke-test endpoint; lists implemented capabilities."""
    return {"version": __version__, "capabilities": ["excel.extract"]}


v1.include_router(excel.router)
app.include_router(v1)
