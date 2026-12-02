"""RFC 9457 problem responses, same shape as the API (API_DOCUMENTATION §3.1, §7)."""

import uuid

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

PROBLEM_CONTENT_TYPE = "application/problem+json"


class EngineError(Exception):
    """Expected failure with a stable code, e.g. FILE_ENCRYPTED, LIMIT_EXCEEDED."""

    def __init__(self, code: str, status: int, title: str, detail: str | None = None) -> None:
        super().__init__(detail or title)
        self.code = code
        self.status = status
        self.title = title
        self.detail = detail


def _problem(
    status: int,
    code: str,
    title: str,
    detail: str | None,
    errors: list[dict[str, str]] | None = None,
) -> JSONResponse:
    body: dict[str, object] = {
        "type": f"urn:wh:problem:{code.lower().replace('_', '-')}",
        "title": title,
        "status": status,
        "code": code,
        "errorId": f"err_{uuid.uuid4().hex}",
    }
    if detail:
        body["detail"] = detail
    if errors:
        body["errors"] = errors
    return JSONResponse(body, status_code=status, media_type=PROBLEM_CONTENT_TYPE)


async def engine_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, EngineError)
    return _problem(exc.status, exc.code, exc.title, exc.detail)


async def validation_error_handler(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    errors = [
        {"path": ".".join(str(p) for p in err["loc"]), "code": str(err["type"]), "message": str(err["msg"])}
        for err in exc.errors()
    ]
    return _problem(422, "SCHEMA_INVALID", "Request does not match the schema", None, errors)
