from datetime import UTC, datetime
from decimal import Decimal

import pytest
from app.security import hash_pin, verify_pin
from app.services import (
    RUN_FEATURE_DEFAULTS,
    DomainError,
    activity_cutoff_date,
    activity_is_gameplay_eligible,
    activity_xp,
    configuration_enabled,
    gameplay_settings_payload,
    normalize_nickname,
    run_feature_flags,
)


class StubConfigurationSession:
    def __init__(self, row=None):
        self.row = row

    def scalar(self, _query):
        return self.row


@pytest.mark.parametrize(
    ("distance", "status", "expected"),
    [
        (Decimal("5.000"), "COMPLETED", 50),
        (Decimal("1.005"), "COMPLETED", 10),
        (Decimal("5.000"), "PENDING", 0),
        (Decimal("0.000"), "COMPLETED", 0),
    ],
)
def test_activity_xp_matches_legacy_rounding(distance, status, expected):
    assert activity_xp(distance, status) == expected


def test_pin_hash_is_salted_and_verifies_without_exposing_pin():
    first = hash_pin("1234")
    second = hash_pin("1234")
    assert first != second
    assert verify_pin("1234", first)
    assert not verify_pin("9999", first)
    assert "1234" not in first


@pytest.mark.parametrize("value", ["runner!", "TOO-LONG-NICKNAME-123", "ab", ""])
def test_nickname_validation_rejects_invalid_values(value):
    with pytest.raises(DomainError):
        normalize_nickname(value)


def test_nickname_validation_normalizes_legacy_value():
    assert normalize_nickname(" ab12 ") == "AB12"


def test_nickname_validation_allows_normalized_multi_word_names_and_numbers():
    assert normalize_nickname("  Dark   Knight ") == "DARK KNIGHT"
    assert normalize_nickname("Runner 007") == "RUNNER 007"


def test_gameplay_settings_audit_marks_only_consumed_rules_as_active():
    payload = gameplay_settings_payload(StubConfigurationSession())
    assert payload["experience_rules"]["xp_per_km"]["active"] is True
    assert payload["experience_rules"]["daily_base_xp_cap"]["active"] is False
    assert payload["activity_requirements"]["minimum_distance_to_earn_xp"]["active"] is False
    assert payload["adventurer_settings"]["max_length"] == 16
    statuses = {item["key"]: item["status"] for item in payload["configuration_audit"]}
    assert statuses["gameplay.xp_per_km"] == "OFFICIAL_ACTIVE"
    assert statuses["DAILY_BASE_XP_CAP"] == "UNCONSUMED"


def test_gameplay_cutoff_defaults_to_jakarta_new_year_boundary():
    session = StubConfigurationSession()
    assert activity_cutoff_date(session).isoformat() == "2027-01-01"
    assert (
        activity_is_gameplay_eligible(session, datetime(2026, 12, 31, 16, 59, tzinfo=UTC))
        is False
    )
    assert (
        activity_is_gameplay_eligible(session, datetime(2026, 12, 31, 17, 0, tzinfo=UTC))
        is True
    )


def test_gameplay_cutoff_uses_persisted_date():
    row = type("ConfigurationRow", (), {"config_value": "2027-02-01"})()
    session = StubConfigurationSession(row)
    assert activity_cutoff_date(session).isoformat() == "2027-02-01"
    assert activity_is_gameplay_eligible(
        session, datetime(2027, 1, 31, 16, 59, tzinfo=UTC)
    ) is False
    assert activity_is_gameplay_eligible(
        session, datetime(2027, 2, 1, 17, 0, tzinfo=UTC)
    ) is True


@pytest.mark.parametrize("value", ["true", "1", "enabled", "yes"])
def test_run_feature_configuration_accepts_legacy_boolean_values(value):
    row = type("ConfigurationRow", (), {"config_value": value})()
    assert configuration_enabled(StubConfigurationSession(row), "RUN_FLAG") is True


def test_run_feature_flags_keep_compatibility_defaults_when_rows_are_missing():
    assert run_feature_flags(StubConfigurationSession()) == RUN_FEATURE_DEFAULTS
