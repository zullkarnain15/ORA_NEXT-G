from datetime import UTC, datetime
import json
from types import SimpleNamespace
from urllib.error import HTTPError

import pytest
from app import routes
from app.activity_import_worker import ActivityImportQueueWorker
from app.config import Settings
from app.strava_control import (
    StravaControlError,
    _session_is_ready,
    request_browser_control,
    request_control,
    resolve_strava_share_link,
)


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


def test_activity_import_accepts_100_submissions_without_extracting_in_request(monkeypatch):
    participant = SimpleNamespace(id="participant-1")
    submitted = []

    class Request:
        state = SimpleNamespace(request_id="test")

    class Session:
        def scalar(self, _query):
            return None

        def add(self, row):
            submitted.append(row)

        def commit(self):
            return None

        def rollback(self):
            raise AssertionError("synthetic queue inserts must not roll back")

    monkeypatch.setattr(routes, "require_run_feature", lambda *_args: None)
    monkeypatch.setattr(
        routes,
        "_active_strava_mapping",
        lambda _session, _participant: SimpleNamespace(athlete_id="athlete-1"),
    )
    monkeypatch.setattr(
        routes,
        "_activity_import_extraction",
        lambda _url: (_ for _ in ()).throw(AssertionError("submit must not extract")),
    )

    for index in range(100):
        result = routes.activity_import_submit(
            Request(),
            routes.ActivityImportLinkRequest(
                url=f"https://strava.com/activities/{index + 1}"
            ),
            participant,
            Session(),
        )
        assert result["data"]["status"] == "QUEUED"

    assert len(submitted) == 100


def test_activity_import_delivery_requires_timezone_aware_start_time():
    assert ActivityImportQueueWorker._parse_activity_start(
        {"start_date_utc": "2026-12-23T06:00:00Z"}
    ).tzinfo is not None
    assert ActivityImportQueueWorker._parse_activity_start(
        {"activity_date": "2026-12-23"}
    ).isoformat() == "2026-12-23T00:00:00+00:00"
    with pytest.raises(ValueError):
        ActivityImportQueueWorker._parse_activity_start({})


def test_control_error_keeps_safe_reason_code_for_recovery(monkeypatch):
    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return b'{"ok":false,"error":{"code":"VPS_BROWSER_SESSION"}}'

    monkeypatch.setattr("app.strava_control.urlopen", lambda *args, **kwargs: Response())

    with pytest.raises(StravaControlError) as error:
        request_control(
            Settings(
                ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
                ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
            ),
            "POST",
            "/activity/import/preview",
            {"url": "https://www.strava.com/activities/123"},
        )

    assert error.value.reason_code == "VPS_BROWSER_SESSION"


def test_control_422_preserves_link_resolution_error(monkeypatch):
    class Response:
        code = 422

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return b'{"detail":{"ok":false,"error":"The browser did not resolve the link to a Strava activity."}}'

        def close(self):
            return None

    def raise_http_error(*_args, **_kwargs):
        raise HTTPError(
            "http://strava-sync/activity/import/preview", 422, "unprocessable", {}, Response()
        )

    monkeypatch.setattr("app.strava_control.urlopen", raise_http_error)

    with pytest.raises(StravaControlError) as error:
        request_control(
            Settings(
                ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
                ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
            ),
            "POST",
            "/activity/import/preview",
            {"url": "https://www.strava.com/activities/123"},
        )

    assert error.value.reason_code == "ACTIVITY_LINK_UNRESOLVED"
    assert "did not resolve" in str(error.value)


def test_strava_share_link_resolves_through_branch_api(monkeypatch):
    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return b'{"data":{"$canonical_url":"https://www.strava.com/activities/123456789"}}'

    monkeypatch.setattr("app.strava_control.urlopen", lambda *_args, **_kwargs: Response())

    resolved = resolve_strava_share_link(
        Settings(ORA_STRAVA_BRANCH_KEY="branch-key"),
        "https://strava.app.link/example",
    )

    assert resolved == "https://www.strava.com/activities/123456789"


def test_preview_control_sends_resolved_web_url_to_strava_sync(monkeypatch):
    captured = {}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return b'{"ok":true,"data":{"activity_id":"123456789"}}'

    def fake_resolve(_settings, value):
        captured["input"] = value
        return "https://www.strava.com/activities/123456789"

    def fake_urlopen(request, **_kwargs):
        captured["body"] = json.loads(request.data.decode("utf-8"))
        return Response()

    monkeypatch.setattr("app.strava_control.resolve_strava_share_link", fake_resolve)
    monkeypatch.setattr("app.strava_control.urlopen", fake_urlopen)

    result = request_control(
        Settings(
            ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
            ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
        ),
        "POST",
        "/activity/import/preview",
        {"url": "https://strava.app.link/example"},
    )

    assert result["activity_id"] == "123456789"
    assert captured["input"] == "https://strava.app.link/example"
    assert captured["body"]["url"] == "https://www.strava.com/activities/123456789"


def test_preview_control_keeps_browser_fallback_during_branch_outage(monkeypatch):
    captured = {}

    class Response:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return b'{"ok":true,"data":{"activity_id":"123456789"}}'

    def unavailable(_settings, _value):
        raise StravaControlError(
            "resolver unavailable", reason_code="ACTIVITY_LINK_RESOLVER_UNAVAILABLE"
        )

    def fake_urlopen(request, **_kwargs):
        captured["body"] = json.loads(request.data.decode("utf-8"))
        return Response()

    monkeypatch.setattr("app.strava_control.resolve_strava_share_link", unavailable)
    monkeypatch.setattr("app.strava_control.urlopen", fake_urlopen)

    result = request_control(
        Settings(
            ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
            ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
        ),
        "POST",
        "/activity/import/preview",
        {"url": "https://strava.app.link/example"},
    )

    assert result["activity_id"] == "123456789"
    assert captured["body"]["url"] == "https://strava.app.link/example"


def test_session_probe_does_not_treat_expired_auth_as_connected():
    assert not _session_is_ready({"state": "CONNECTED", "auth_state": "expired"})


def test_browser_control_checks_actual_session_and_recovers_before_operation(monkeypatch):
    calls = []

    def fake_control(settings, method, path, payload=None, *, timeout_seconds=5):
        calls.append((method, path, timeout_seconds))
        if path == "/account":
            return {"account": {"auto_recovery_enabled": True}, "session": {"state": "CONNECTED"}}
        if path == "/account/session/check":
            if calls.count(("POST", "/account/session/check", 90)) == 1:
                return {"session": {"state": "EXPIRED"}}
            return {"session": {"state": "CONNECTED"}}
        if path == "/account/session/reconnect":
            return {"session": {"state": "RECOVERING"}}
        return {"activity_id": "activity-1", "athlete_id": "athlete-1"}

    monkeypatch.setattr("app.strava_control.request_configured_control", fake_control)

    result = request_browser_control(
        Settings(
            ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
            ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
        ),
        "POST",
        "/activity/import/preview",
        {"url": "https://strava.app.link/example"},
        timeout_seconds=90,
    )

    assert result["activity_id"] == "activity-1"
    assert calls == [
        ("GET", "/account", 10),
        ("POST", "/account/session/check", 90),
        ("POST", "/account/session/reconnect", 90),
        ("POST", "/account/session/check", 90),
        ("POST", "/activity/import/preview", 90),
    ]


def test_worker_marks_same_strava_activity_as_already_synced_before_delivery(monkeypatch):
    participant = SimpleNamespace(id="participant-1")
    mapping = SimpleNamespace(participant_id=participant.id)
    existing = SimpleNamespace(
        imported_activity_id="activity-row-1",
        status="DELIVERED",
    )
    row = SimpleNamespace(
        id="submission-2",
        participant_id=participant.id,
        source_url="https://strava.app.link/example",
        activity_id="LINK:placeholder",
        athlete_id="PENDING",
        payload={"source_url": "https://strava.app.link/example"},
        status="PROCESSING",
        failure_reason=None,
        imported_activity_id=None,
        reviewed_by=None,
        reviewed_at=None,
    )

    class Session:
        def __init__(self):
            self.calls = 0
            self.commits = 0

        def scalar(self, _query):
            self.calls += 1
            return {1: mapping, 2: None, 3: existing}.get(self.calls)

        def get(self, model, _identifier):
            if getattr(model, "__name__", "") == "ActivityImportSubmission":
                return row
            return participant

        def commit(self):
            self.commits += 1

        def rollback(self):
            raise AssertionError("duplicate handling must not rollback")

    monkeypatch.setattr(
        "app.activity_import_worker.request_browser_control",
        lambda *args, **kwargs: {
            "activity_id": "19431301404",
            "athlete_id": "141522935",
            "distance": 5,
            "duration": 1800,
            "start_date_utc": "2026-12-25T06:00:00Z",
        },
    )

    session = Session()
    ActivityImportQueueWorker(Settings())._resolve_one(session, row)

    assert row.status == "ALREADY_SYNCED"
    assert row.activity_id == "LINK:placeholder"
    assert row.payload["activity_id"] == "19431301404"
    assert row.imported_activity_id == "activity-row-1"
    assert row.failure_reason is None
    assert session.commits == 1


def test_participant_submission_payload_hides_internal_failure_details():
    participant = SimpleNamespace(
        public_id="participant-public",
        nik="SYNTHETIC-001",
        nickname="PIXEL RUNNER",
    )
    row = SimpleNamespace(
        id="submission-1",
        participant_id="participant-1",
        activity_id="LINK:placeholder",
        athlete_id="athlete-1",
        source_url="https://strava.app.link/example",
        status="FAILED",
        rejection_reason=None,
        failure_reason="VPS_BROWSER_SESSION / Chromium CDP failed",
        reviewed_by=None,
        reviewed_at=None,
        created_at=datetime.now(UTC),
        payload={
            "activity_id": "19431301404",
            "athlete_id": "141522935",
            "activity_title": "Morning Run",
            "source_url": "https://strava.app.link/example",
        },
    )

    class Session:
        def get(self, _model, _identifier):
            return participant

        def scalar(self, _query):
            return None

    public = routes._activity_import_submission_payload(Session(), row, participant_view=True)
    admin = routes._activity_import_submission_payload(Session(), row)

    assert public["user_message"] == "Unable to import activity. Please try again later."
    assert "failure_reason" not in public
    assert "VPS_BROWSER_SESSION" not in str(public)
    assert admin["failure_reason"] == row.failure_reason
