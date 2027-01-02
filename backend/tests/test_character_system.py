from types import SimpleNamespace

import pytest
from app.aura_services import COSMETIC_SLOTS, aura_payload
from app.character_services import (
    AURA_COLORS,
    AURA_TYPES,
    _admin_character_rows,
    _aura_label,
    _auto_aura,
    _auto_character,
    _evolution_is_eligible,
    _evolution_is_unlocked,
    _local_uat_unlocks_all_auras,
    _require_admin_character_payload,
    _resolve_character_asset,
    _unlocked_aura_ids,
    select_character_for_level,
    validate_evolution_rows,
)
from app.config import get_settings
from app.models import AuraCatalog
from app.services import DomainError


def base_rows():
    return [
        {
            "id": "novice-adventurer",
            "name": "Novice",
            "min_level": 1,
            "max_level": 9,
            "sprite_asset": "characters/v1/novice-adventurer.png",
            "sort_order": 0,
        },
        {
            "id": "adventure-runner",
            "name": "Runner",
            "min_level": 10,
            "max_level": 24,
            "sprite_asset": "characters/v1/adventure-runner.png",
            "sort_order": 1,
        },
        {
            "id": "crimson-guardian",
            "name": "Guardian",
            "min_level": 25,
            "max_level": 49,
            "sprite_asset": "characters/v1/crimson-guardian.png",
            "sort_order": 2,
        },
        {
            "id": "orathian-champion",
            "name": "Champion",
            "min_level": 50,
            "max_level": None,
            "sprite_asset": "characters/v1/orathian-champion.png",
            "sort_order": 3,
        },
    ]


def test_cosmetic_equipment_uses_four_authoritative_slots():
    assert COSMETIC_SLOTS == (
        "PRIMARY_AURA",
        "SECONDARY_AURA",
        "HEAD_ACCESSORY",
        "WINGS",
    )


def test_evolution_boundaries_are_inclusive_and_unlimited_last():
    rows = validate_evolution_rows(base_rows())
    assert [row["max_level"] for row in rows] == [9, 24, 49, None]
    assert select_character_for_level(rows, 1)["id"] == "novice-adventurer"
    assert select_character_for_level(rows, 9)["id"] == "novice-adventurer"
    assert select_character_for_level(rows, 10)["id"] == "adventure-runner"
    assert select_character_for_level(rows, 24)["id"] == "adventure-runner"
    assert select_character_for_level(rows, 25)["id"] == "crimson-guardian"
    assert select_character_for_level(rows, 49)["id"] == "crimson-guardian"
    assert select_character_for_level(rows, 50)["id"] == "orathian-champion"
    assert select_character_for_level(rows, 500)["id"] == "orathian-champion"


def test_lower_evolution_stays_unlocked_after_auto_range_is_passed():
    row = SimpleNamespace(enabled=True, min_level=1, max_level=9)

    assert not _evolution_is_eligible(row, 10)
    assert _evolution_is_unlocked(row, 10)


def test_admin_character_rows_ignore_stale_extra_draft_rows():
    rows = [
        SimpleNamespace(stable_id="character-5", min_level=1, sort_order=4),
        SimpleNamespace(stable_id="orathian-champion", min_level=50, sort_order=3),
        SimpleNamespace(stable_id="novice-adventurer", min_level=1, sort_order=0),
    ]

    assert [row.stable_id for row in _admin_character_rows(rows)] == [
        "novice-adventurer",
        "orathian-champion",
    ]


def test_admin_character_payload_requires_the_four_approved_characters():
    with pytest.raises(DomainError, match="all four approved characters"):
        _require_admin_character_payload(base_rows()[:3])

    with pytest.raises(DomainError, match="only the four approved characters"):
        _require_admin_character_payload(
            [*base_rows(), {**base_rows()[0], "id": "character-5"}]
        )


@pytest.mark.parametrize(
    "change",
    [
        {"min_level": 1},
        {"min_level": 0},
    ],
)
def test_invalid_minimum_levels_are_rejected(change):
    rows = base_rows()
    rows[1] = {**rows[1], **change}
    with pytest.raises(DomainError):
        validate_evolution_rows(rows)


def test_explicit_maximum_is_derived_from_next_minimum():
    rows = base_rows()
    rows[0]["max_level"] = 999
    normalized = validate_evolution_rows(rows)
    assert normalized[0]["max_level"] == 9


def test_level_one_evolution_must_remain_active():
    rows = base_rows()
    rows[0]["enabled"] = False
    with pytest.raises(DomainError, match="level 1"):
        validate_evolution_rows(rows)


def test_auto_character_never_skips_to_a_future_level():
    rows = [
        SimpleNamespace(
            stable_id="novice", enabled=True, min_level=1, max_level=9, sort_order=0
        ),
        SimpleNamespace(
            stable_id="runner", enabled=True, min_level=10, max_level=None, sort_order=1
        ),
    ]
    assert _auto_character(rows, 9).stable_id == "novice"
    assert _auto_character(rows, 10).stable_id == "runner"


def test_inactive_character_asset_is_rejected_before_apply():
    class InactiveAssetSession:
        def get(self, _model, _asset_id):
            return SimpleNamespace(kind="sprite", active=False)

    with pytest.raises(DomainError, match="active character asset"):
        _resolve_character_asset(InactiveAssetSession(), {"asset_id": "retired"})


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


def test_global_aura_payload_preserves_visual_settings_and_lock_reason():
    aura = AuraCatalog(
        aura_id="shield-blue",
        aura_type="shield",
        aura_color="blue",
        name="Tidal Aegis",
        category="CIRCLE_SHIELD",
        rarity="STANDARD",
        active=True,
        auto_equip_priority=1,
        unlock_condition="MINIMUM_LEVEL",
        required_level=10,
        animation_fps=18,
        animation_loop=True,
        display_scale=1.15,
        opacity=0.8,
        offset_x=-1,
        offset_y=2,
        render_layer="behind-character",
    )
    locked = aura_payload(aura, unlocked=False)
    assert locked["locked_reason"] == "Unlocks at level 10"
    assert locked["animation_fps"] == 18
    assert locked["display_scale"] == 1.15


def test_storm_aura_payload_exposes_independent_v4_dimensions():
    aura = AuraCatalog(
        aura_id="storm-verdant-tempest",
        aura_type="storm",
        aura_color="green",
        name="Emerald Tempest",
        category="STORM_AURA",
        rarity="MYTHIC",
        active=True,
        auto_equip_priority=0,
        unlock_condition="MINIMUM_LEVEL",
        animation_fps=10,
        animation_loop=True,
        display_scale=1.1,
        display_width=1.1,
        display_height=1.18,
        opacity=0.5,
        offset_x=0,
        offset_y=0,
        render_layer="behind-character",
    )
    payload = aura_payload(aura, unlocked=True, equipped=True)
    assert payload["display_width"] == 1.1
    assert payload["display_height"] == 1.18
    assert payload["opacity"] == 0.5


def test_wings_payload_preserves_independent_dimensions_and_slot():
    wings = AuraCatalog(
        aura_id="guardian_wings",
        aura_type="wings",
        aura_color="default",
        name="Guardian Wings",
        category="WINGS",
        rarity="RARE",
        active=True,
        auto_equip_priority=0,
        unlock_condition="MINIMUM_LEVEL",
        required_level=1,
        animation_fps=10,
        animation_loop=True,
        display_scale=1,
        display_width=1.1,
        display_height=0.95,
        opacity=0.9,
        offset_x=2,
        offset_y=-3,
        render_layer="behind-character",
        cosmetic_slot="WINGS",
    )
    payload = aura_payload(wings, unlocked=True, equipped=True)
    assert payload["type"] == "wings"
    assert payload["color"] == "default"
    assert payload["slot"] == "WINGS"
    assert payload["display_width"] == 1.1
    assert payload["display_height"] == 0.95


def test_auto_aura_uses_priority_and_is_deterministic():
    low = AuraCatalog(
        aura_id="power-green",
        aura_type="power",
        aura_color="green",
        name="Green Power",
        category="ELEMENTAL",
        rarity="STANDARD",
        active=True,
        auto_equip_priority=10,
        unlock_condition="MINIMUM_LEVEL",
        animation_fps=12,
        animation_loop=True,
        display_scale=1,
        opacity=1,
        offset_x=0,
        offset_y=0,
        render_layer="behind-character",
    )
    high = AuraCatalog(
        aura_id="flame-red",
        aura_type="flame",
        aura_color="red",
        name="Red Flame",
        category="ELEMENTAL",
        rarity="STANDARD",
        active=True,
        auto_equip_priority=25,
        unlock_condition="MINIMUM_LEVEL",
        animation_fps=12,
        animation_loop=True,
        display_scale=1,
        opacity=1,
        offset_x=0,
        offset_y=0,
        render_layer="behind-character",
    )
    assert _auto_aura([low, high], {low.aura_id, high.aura_id}, low.aura_id) is high
