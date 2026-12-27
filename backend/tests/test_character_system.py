from types import SimpleNamespace

import pytest

from app.character_services import (
    AURA_COLORS,
    AURA_TYPES,
    _aura_label,
    _local_uat_unlocks_all_auras,
    _unlocked_aura_ids,
    select_character_for_level,
    validate_evolution_rows,
)
from app.config import get_settings
from app.services import DomainError


def base_rows():
    return [
        {"id": "novice-adventurer", "name": "Novice", "min_level": 1, "max_level": 9, "sort_order": 0},
        {"id": "adventure-runner", "name": "Runner", "min_level": 10, "max_level": 24, "sort_order": 1},
        {"id": "crimson-guardian", "name": "Guardian", "min_level": 25, "max_level": 49, "sort_order": 2},
        {"id": "orathian-champion", "name": "Champion", "min_level": 50, "max_level": None, "sort_order": 3},
    ]


def test_evolution_boundaries_are_inclusive_and_unlimited_last():
    rows = validate_evolution_rows(base_rows())
    assert select_character_for_level(rows, 1)["id"] == "novice-adventurer"
    assert select_character_for_level(rows, 9)["id"] == "novice-adventurer"
    assert select_character_for_level(rows, 10)["id"] == "adventure-runner"
    assert select_character_for_level(rows, 24)["id"] == "adventure-runner"
    assert select_character_for_level(rows, 25)["id"] == "crimson-guardian"
    assert select_character_for_level(rows, 49)["id"] == "crimson-guardian"
    assert select_character_for_level(rows, 50)["id"] == "orathian-champion"
    assert select_character_for_level(rows, 500)["id"] == "orathian-champion"


@pytest.mark.parametrize(
    "change",
    [
        {"min_level": 2},
        {"max_level": 10},
        {"min_level": 11},
    ],
)
def test_invalid_ranges_are_rejected(change):
    rows = base_rows()
    rows[1] = {**rows[1], **change}
    with pytest.raises(DomainError):
        validate_evolution_rows(rows)


def test_duplicate_ids_are_rejected_without_touching_data():
    rows = base_rows()
    rows[1]["id"] = rows[0]["id"]
    with pytest.raises(DomainError, match="unique"):
        validate_evolution_rows(rows)


def test_invalid_aura_configuration_is_rejected():
    rows = base_rows()
    rows[0] = {**rows[0], "default_aura_type": "laser", "default_aura_color": "blue"}
    with pytest.raises(DomainError, match="Aura"):
        validate_evolution_rows(rows)


def test_aura_configuration_requires_a_paired_type_and_color():
    rows = base_rows()
    rows[0] = {**rows[0], "default_aura_type": "sparkle"}
    with pytest.raises(DomainError, match="type and color"):
        validate_evolution_rows(rows)


def test_circle_shield_labels_use_elemental_names():
    assert _aura_label("shield", "blue") == "Tidal Aegis"
    assert _aura_label("shield", "gold") == "Divine Aegis"


def test_local_uat_can_unlock_all_auras_only_in_development(monkeypatch):
    monkeypatch.setenv("ORA_ENV", "development")
    monkeypatch.setenv("ORA_LOCAL_UAT_NIK", "ORA-AURA-UAT-20261227")
    get_settings.cache_clear()
    try:
        uat = SimpleNamespace(nik="ORA-AURA-UAT-20261227")
        other = SimpleNamespace(nik="OTHER-PARTICIPANT")
        assert _local_uat_unlocks_all_auras(uat)
        assert not _local_uat_unlocks_all_auras(other)
        assert len(_unlocked_aura_ids([], set(), unlock_all=True)) == len(
            AURA_TYPES
        ) * len(AURA_COLORS)

        monkeypatch.setenv("ORA_ENV", "production")
        get_settings.cache_clear()
        assert not _local_uat_unlocks_all_auras(uat)
    finally:
        get_settings.cache_clear()
