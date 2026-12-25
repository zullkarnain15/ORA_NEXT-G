import asyncio

from app.config import Settings
from app.strava_recovery_monitor import StravaRecoveryMonitor


def test_monitor_delegates_one_reconnect_per_expiration_window(monkeypatch):
    calls = []

    def fake_control(settings, method, path, payload=None, *, timeout_seconds=5):
        calls.append((method, path, timeout_seconds))
        if path == "/account":
            return {
                "account": {"auto_recovery_enabled": True},
                "session": {"state": "CONNECTED"},
            }
        if path == "/account/session/check" and calls.count(
            ("POST", "/account/session/check", 90)
        ) == 1:
            return {"session": {"state": "EXPIRED"}}
        return {"session": {"state": "CONNECTED"}}

    monkeypatch.setattr("app.strava_control.request_configured_control", fake_control)
    monitor = StravaRecoveryMonitor(
        Settings(
            ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
            ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
            strava_auto_recovery_monitor_interval_seconds=60,
        )
    )

    asyncio.run(monitor.poll_once())
    asyncio.run(monitor.poll_once())

    assert calls == [
        ("GET", "/account", 10),
        ("POST", "/account/session/check", 90),
        ("POST", "/account/session/reconnect", 90),
        ("POST", "/account/session/check", 90),
        ("GET", "/account", 10),
        ("POST", "/account/session/check", 90),
    ]


def test_monitor_does_not_reconnect_when_auto_relogin_is_off(monkeypatch):
    calls = []

    def fake_control(settings, method, path, payload=None, *, timeout_seconds=5):
        calls.append(path)
        return {
            "account": {"auto_recovery_enabled": False},
            "session": {"state": "EXPIRED"},
        }

    monkeypatch.setattr("app.strava_control.request_configured_control", fake_control)
    monitor = StravaRecoveryMonitor(
        Settings(
            ORA_STRAVA_SYNC_CONTROL_URL="http://strava-sync",
            ORA_STRAVA_SYNC_CONTROL_TOKEN="test-token",
        )
    )

    asyncio.run(monitor.poll_once())

    assert calls == ["/account", "/account/session/check"]
