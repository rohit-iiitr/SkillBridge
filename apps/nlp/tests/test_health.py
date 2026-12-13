from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["service"] == "nlp"


def test_internal_route_rejects_missing_token() -> None:
    response = client.get("/internal/ping")
    assert response.status_code == 401


def test_internal_route_accepts_valid_token() -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(nlp_service_token="test-token")
    try:
        response = client.get("/internal/ping", headers={"X-Service-Token": "test-token"})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 200
