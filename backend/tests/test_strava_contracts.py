import pytest
from app import routes
from app.activity_import_worker import ActivityImportQueueWorker


def test_activity_import_capability_reports_browser_control_configuration():
    class Request:
        state = type("State", (), {"request_id": "test"})()

    result = routes.activity_import_capability(Request(), object())

    assert result["data"]["enabled"] is False
    assert result["data"]["status"] == "DISABLED"
    assert result["data"]["reason_code"] == "STRAVA_SYNC_NOT_CONFIGURED"


def test_flat_strava_session_probe_is_wrapped_with_existing_account(monkeypatch):
    monkeypatch.setattr(
        routes,
        "request_configured_control",
        lambda *args, **kwargs: {"account": {"config_version": 4}},
    )

    result = routes._strava_account_envelope(
        {"state": "CONNECTED", "auth_state": "active"}
    )

    assert result == {
        "account": {"config_version": 4},
        "session": {"state": "CONNECTED", "auth_state": "active"},
    }


def test_existing_strava_account_envelope_is_not_replaced(monkeypatch):
    def fail_snapshot(*args, **kwargs):
        raise AssertionError("nested response must not trigger another account request")

    monkeypatch.setattr(routes, "request_configured_control", fail_snapshot)
    payload = {
        "account": {"config_version": 4},
        "session": {"state": "CONNECTED"},
    }

    assert routes._strava_account_envelope(payload) is payload


def test_flat_probe_uses_authoritative_persisted_session_snapshot(monkeypatch):
    monkeypatch.setattr(
        routes,
        "request_configured_control",
        lambda *args, **kwargs: {
            "account": {"bound_strava_athlete_id": "1310617363"},
            "session": {
                "state": "WAITING_FOR_CONFIRMATION",
                "auth_state": "active",
                "observed_athlete_id": "1310617363",
            },
        },
    )

    result = routes._strava_account_envelope(
        {"state": "active", "auth_state": "active"}
    )

    assert result["session"]["state"] == "WAITING_FOR_CONFIRMATION"
    assert result["session"]["observed_athlete_id"] == "1310617363"


def test_activity_import_submit_queues_only_valid_https_strava_links():
    url = "https://strava.app.link/example"

    assert routes._validate_activity_import_url(url) == url
    assert routes._activity_import_queue_key(url).startswith("LINK:")
    assert routes._activity_import_queue_key(url) == routes._activity_import_queue_key(url)


def test_activity_import_accepts_strava_share_text_and_normalizes_url():
    text = (
        "Check out my run on Strava: "
        "[https://strava.app.link/ybPJQAdW78b](https://strava.app.link/ybPJQAdW78b)"
    )

    assert routes._validate_activity_import_url(text) == (
        "https://strava.app.link/ybPJQAdW78b"
    )
    assert routes._validate_activity_import_url(
        "https://strava.app.link/ybPJQAdW78b."
    ) == "https://strava.app.link/ybPJQAdW78b"


def test_activity_import_submit_rejects_non_strava_urls():
    try:
        routes._validate_activity_import_url("https://example.com/activity/123")
    except routes.DomainError as error:
        assert error.code == "INVALID_STRAVA_ACTIVITY_URL"
    else:
        raise AssertionError("non-Strava URL must be rejected")


def test_activity_import_delivery_requires_timezone_aware_start_time():
    assert ActivityImportQueueWorker._parse_activity_start(
        {"start_date_utc": "2026-12-23T06:00:00Z"}
    ).tzinfo is not None
    assert ActivityImportQueueWorker._parse_activity_start(
        {"activity_date": "2026-12-23"}
    ).isoformat() == "2026-12-23T00:00:00+00:00"
    with pytest.raises(ValueError):
        ActivityImportQueueWorker._parse_activity_start({})
