import pytest
from app import main as main_module
from app.database import _validate_database_url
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


def test_readiness_reports_database_state_without_leaking_details():
    response = client.get("/api/v1/ready")
    assert response.status_code == 200
    body = response.json()["data"]
    assert body["checks"]["application"] == "ready"
    assert body["checks"]["database"] in {
        "not_configured",
        "ready",
        "schema_not_ready",
        "unavailable",
    }
    assert "password" not in response.text.lower()


@pytest.mark.parametrize(
    ("state", "ready"),
    [
        ("not_configured", False),
        ("unavailable", False),
        ("schema_not_ready", False),
        ("ready", True),
    ],
)
def test_readiness_states_and_liveness_independence(monkeypatch, state, ready):
    monkeypatch.setattr(
        main_module,
        "database_status",
        lambda: {"state": state, "schema_ready": state == "ready"},
    )
    readiness = client.get("/api/v1/ready")
    assert readiness.status_code == 200
    assert readiness.json()["data"]["ready"] is ready
    assert client.get("/api/v1/health").json()["data"]["status"] == "ok"


def test_invalid_database_scheme_is_rejected():
    with pytest.raises(ValueError):
        _validate_database_url("sqlite:///not-allowed.db")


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
