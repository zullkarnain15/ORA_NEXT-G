from app import routes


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
