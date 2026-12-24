from decimal import Decimal

import pytest
from app.security import hash_pin, verify_pin
from app.services import (
    RUN_FEATURE_DEFAULTS,
    DomainError,
    activity_xp,
    configuration_enabled,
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


@pytest.mark.parametrize("value", ["runner!", "TOO-LONG9", ""])
def test_nickname_validation_rejects_non_legacy_values(value):
    with pytest.raises(DomainError):
        normalize_nickname(value)


def test_nickname_validation_normalizes_legacy_value():
    assert normalize_nickname(" ab12 ") == "AB12"


@pytest.mark.parametrize("value", ["true", "1", "enabled", "yes"])
def test_run_feature_configuration_accepts_legacy_boolean_values(value):
    row = type("ConfigurationRow", (), {"config_value": value})()
    assert configuration_enabled(StubConfigurationSession(row), "RUN_FLAG") is True


def test_run_feature_flags_keep_compatibility_defaults_when_rows_are_missing():
    assert run_feature_flags(StubConfigurationSession()) == RUN_FEATURE_DEFAULTS
