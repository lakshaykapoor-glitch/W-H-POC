import os

# Used only when no token is configured (e.g. on a developer machine). Inside the container
# the configured DOC_ENGINE_SERVICE_TOKEN is used, so tests read the token from settings.
os.environ.setdefault("DOC_ENGINE_SERVICE_TOKEN", "test-service-token-123456")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app, settings  # noqa: E402

client = TestClient(app)


def test_health_is_public() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_v1_requires_service_token() -> None:
    response = client.get("/v1/info")
    assert response.status_code == 401
    assert response.headers["content-type"].startswith("application/problem+json")
    assert response.json()["code"] == "UNAUTHENTICATED"


def test_v1_rejects_wrong_token() -> None:
    response = client.get("/v1/info", headers={"x-service-token": "wrong-token-0000000000"})
    assert response.status_code == 401


def test_v1_accepts_valid_token() -> None:
    response = client.get("/v1/info", headers={"x-service-token": settings.service_token})
    assert response.status_code == 200
