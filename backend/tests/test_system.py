from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_health_returns_success_envelope():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["data"]["status"] == "ok"
    assert body["meta"]["request_id"]
    assert response.headers["X-Request-ID"] == body["meta"]["request_id"]


def test_readiness_does_not_claim_database_ready():
    response = client.get("/api/v1/ready")
    assert response.status_code == 200
    body = response.json()["data"]
    assert body["ready"] is False
    assert body["checks"]["database"] == "not_configured"


def test_version_returns_application_metadata():
    response = client.get("/api/v1/version")
    assert response.status_code == 200
    assert response.json()["data"]["version"] == "0.1.0"


def test_validation_errors_use_error_envelope():
    response = client.get("/api/v1/health?unexpected=true")
    assert response.status_code == 200
    assert "data" in response.json()


def test_unknown_routes_use_error_envelope():
    response = client.get("/api/v1/not-a-real-route")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "http_error"
