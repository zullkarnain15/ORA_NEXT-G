"""Character evolution, ownership and wardrobe domain services.

The active master is data-driven. These helpers intentionally do not change XP,
level, quest or reward calculations; they only resolve cosmetic state from the
participant's existing level and persistent wardrobe settings.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .models import (
    AuraCatalog,
    AuraOwnership,
    CharacterAsset,
    CharacterAuditHistory,
    CharacterEvolution,
    CharacterEvolutionVersion,
    CharacterOwnership,
    CharacterSetting,
    Participant,
    WardrobeGM,
    XPBalance,
)
from .services import DomainError, level_payload, utc_now

AURA_TYPES = ("flame", "power", "shield", "orbit", "sparkle")
AURA_COLORS = ("blue", "green", "red", "gold")
DEFAULT_AURAS = {
    "novice-adventurer": (("sparkle", "blue"), None),
    "adventure-runner": (("power", "green"), None),
    "crimson-guardian": (("flame", "red"), None),
    "orathian-champion": (("flame", "gold"), ("sparkle", "gold")),
}
# Character Evolution V1 is intentionally limited to the four approved ORA
# characters. Extra draft rows can remain in old disposable databases, but
# they must not participate in the admin editor or range validation.
ADMIN_CHARACTER_IDS = (
    "novice-adventurer",
    "adventure-runner",
    "crimson-guardian",
    "orathian-champion",
)
_ADMIN_CHARACTER_ID_SET = frozenset(ADMIN_CHARACTER_IDS)
LEGACY_AURAS = {
    "red-foot-aura": ("flame", "red"),
    "gold-body-aura": ("flame", "gold"),
    "star-glow": ("sparkle", "gold"),
}
CIRCLE_SHIELD_NAMES = {
    "blue": "Tidal Aegis",
    "green": "Verdant Aegis",
    "red": "Inferno Aegis",
    "gold": "Divine Aegis",
}


def _aura_selection(aura_type: Any, aura_color: Any) -> dict[str, str] | None:
    normalized_type = str(aura_type or "").strip().lower()
    normalized_color = str(aura_color or "").strip().lower()
    if normalized_type not in AURA_TYPES or normalized_color not in AURA_COLORS:
        return None
    return {"type": normalized_type, "color": normalized_color}


def _aura_id(selection: dict[str, str] | None) -> str | None:
    if not selection:
        return None
    return f"{selection['type']}-{selection['color']}"


def _selection_id(selection: dict[str, Any] | None) -> str | None:
    if not selection:
        return None
    return str(selection.get("aura_id") or _aura_id(selection))


def _row_default_auras(
    row: CharacterEvolution,
) -> tuple[dict[str, str] | None, dict[str, str] | None]:
    primary = _aura_selection(row.default_aura_type, row.default_aura_color)
    secondary = _aura_selection(row.secondary_aura_type, row.secondary_aura_color)
    if primary:
        return primary, secondary
    legacy = [
        LEGACY_AURAS[item.strip()]
        for item in (row.visual_effect or "").split(",")
        if item.strip() in LEGACY_AURAS
    ]
    if legacy:
        primary = {"type": legacy[0][0], "color": legacy[0][1]}
        if secondary is None and len(legacy) > 1:
            secondary = {"type": legacy[1][0], "color": legacy[1][1]}
        return primary, secondary
    fallback = DEFAULT_AURAS.get(row.stable_id, (None, None))
    return (
        {"type": fallback[0][0], "color": fallback[0][1]} if fallback[0] else None,
        {"type": fallback[1][0], "color": fallback[1][1]} if fallback[1] else None,
    )


def _aura_label(aura_type: str, aura_color: str) -> str:
    if aura_type == "shield":
        return CIRCLE_SHIELD_NAMES[aura_color]
    return f"{aura_color.title()} {aura_type.title()}"


def _aura_catalog(
    catalog_rows: list[AuraCatalog],
    owned_aura_ids: set[str],
    equipped: dict[str, str] | None,
) -> list[dict[str, Any]]:
    from .aura_services import aura_payload

    equipped_id = _selection_id(equipped)
    return [
        aura_payload(
            row,
            unlocked=row.active and row.aura_id in owned_aura_ids,
            equipped=row.aura_id == equipped_id,
        )
        for row in catalog_rows
    ]


def _unlocked_aura_ids(
    rows: list[CharacterEvolution], owned_rows: set[str], *, unlock_all: bool = False
) -> set[str]:
    if unlock_all:
        return {
            f"{aura_type}-{aura_color}" for aura_type in AURA_TYPES for aura_color in AURA_COLORS
        }
    unlocked_ids: set[str] = set()
    for row in rows:
        if row.stable_id not in owned_rows:
            continue
        primary, secondary = _row_default_auras(row)
        for selection in (primary, secondary):
            aura_id = _aura_id(selection)
            if aura_id:
                unlocked_ids.add(aura_id)
    return unlocked_ids


def _local_uat_unlocks_all_auras(participant: Participant) -> bool:
    settings = get_settings()
    return bool(
        settings.is_development
        and settings.local_uat_nik
        and participant.nik == settings.local_uat_nik
    )


def _sync_aura_ownership(
    session: Session, participant: Participant, level: int, *, unlock_all: bool
) -> tuple[list[AuraCatalog], set[str], bool]:
    catalog_rows = list(
        session.scalars(
            select(AuraCatalog).order_by(
                AuraCatalog.cosmetic_slot,
                AuraCatalog.display_order,
                AuraCatalog.category,
                AuraCatalog.aura_id,
            )
        ).all()
    )
    owned_ids = set(
        session.scalars(
            select(AuraOwnership.aura_id).where(AuraOwnership.participant_id == participant.id)
        ).all()
    )
    changed = False
    for row in catalog_rows:
        eligible = row.active and (
            unlock_all
            or (
                row.unlock_condition == "MINIMUM_LEVEL"
                and row.required_level is not None
                and row.required_level <= level
            )
        )
        if eligible and row.aura_id not in owned_ids:
            session.add(
                AuraOwnership(
                    participant_id=participant.id,
                    aura_id=row.aura_id,
                    source="LOCAL_UAT" if unlock_all else "LEVEL",
                )
            )
            owned_ids.add(row.aura_id)
            changed = True
    return catalog_rows, owned_ids, changed


def _catalog_selection(row: AuraCatalog | None) -> dict[str, Any] | None:
    if row is None:
        return None
    from .aura_services import aura_selection_payload

    return aura_selection_payload(row)


def _auto_aura(
    catalog_rows: list[AuraCatalog],
    owned_ids: set[str],
    default_id: str | None,
) -> AuraCatalog | None:
    eligible = [row for row in catalog_rows if row.active and row.aura_id in owned_ids]
    if not eligible:
        return None
    return max(
        eligible,
        key=lambda row: (
            row.auto_equip_priority,
            1 if row.aura_id == default_id else 0,
            row.aura_id,
        ),
    )


def _version_rows(
    session: Session, status: str
) -> tuple[CharacterEvolutionVersion | None, list[CharacterEvolution]]:
    version = session.scalar(
        select(CharacterEvolutionVersion)
        .where(CharacterEvolutionVersion.status == status)
        .order_by(CharacterEvolutionVersion.version.desc())
    )
    if not version:
        return None, []
    rows = list(
        session.scalars(
            select(CharacterEvolution)
            .where(CharacterEvolution.version_id == version.id)
            .order_by(
                CharacterEvolution.min_level,
                CharacterEvolution.sort_order,
                CharacterEvolution.stable_id,
            )
        ).all()
    )
    return version, rows


def _active_character_assets(session: Session) -> list[CharacterAsset]:
    return list(
        session.scalars(
            select(CharacterAsset)
            .where(CharacterAsset.kind == "sprite", CharacterAsset.active.is_(True))
            .order_by(CharacterAsset.asset_id)
        ).all()
    )


def _resolve_character_asset(session: Session, row: dict[str, Any]) -> CharacterAsset:
    asset_id = str(row.get("asset_id") or "").strip()
    asset = session.get(CharacterAsset, asset_id) if asset_id else None
    if asset is None:
        source_path = str(row.get("sprite_asset") or "").strip()
        asset = session.scalar(
            select(CharacterAsset).where(
                CharacterAsset.source_path == source_path,
                CharacterAsset.kind == "sprite",
                CharacterAsset.active.is_(True),
            )
        )
    if asset is None or asset.kind != "sprite" or not asset.active:
        raise DomainError(
            "CHARACTER_ASSET_INVALID",
            "Select an active character asset before applying the evolution.",
            400,
        )
    return asset


def _admin_character_rows(rows: Iterable[CharacterEvolution]) -> list[CharacterEvolution]:
    return sorted(
        (row for row in rows if row.stable_id in _ADMIN_CHARACTER_ID_SET),
        key=lambda row: (row.min_level, row.sort_order),
    )


def _require_admin_character_payload(rows: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    payload_rows = [dict(row) for row in rows]
    ids = {str(row.get("id", "")).strip() for row in payload_rows}
    unknown = ids - _ADMIN_CHARACTER_ID_SET
    if unknown:
        raise DomainError(
            "CHARACTER_CONFIG_UNSUPPORTED",
            "Character Evolution V1 supports only the four approved characters.",
            400,
        )
    if ids != _ADMIN_CHARACTER_ID_SET:
        raise DomainError(
            "CHARACTER_CONFIG_INCOMPLETE",
            "Character Evolution V1 requires all four approved characters.",
            400,
        )
    return payload_rows


def _normalize_evolution_rows(
    session: Session, rows: Iterable[dict[str, Any]]
) -> list[dict[str, Any]]:
    resolved_rows = []
    for row in rows:
        normalized_row = dict(row)
        normalized_row["sprite_asset"] = _resolve_character_asset(
            session, normalized_row
        ).source_path
        resolved_rows.append(normalized_row)
    return validate_evolution_rows(resolved_rows)


def _active_rows(session: Session) -> tuple[CharacterEvolutionVersion, list[CharacterEvolution]]:
    version, rows = _version_rows(session, "ACTIVE")
    if version is None or not rows:
        raise DomainError("CHARACTER_CONFIG_EMPTY", "Character evolution is not configured.", 500)
    return version, rows


def evolution_row_payload(row: CharacterEvolution) -> dict[str, Any]:
    default_aura, secondary_aura = _row_default_auras(row)
    return {
        "id": row.stable_id,
        "name": row.name,
        "min_level": row.min_level,
        "max_level": row.max_level,
        "theme_color": row.theme_color,
        "visual_effect": row.visual_effect,
        "default_aura_type": default_aura["type"] if default_aura else None,
        "default_aura_color": default_aura["color"] if default_aura else None,
        "secondary_aura_type": secondary_aura["type"] if secondary_aura else None,
        "secondary_aura_color": secondary_aura["color"] if secondary_aura else None,
        "sprite_asset": row.sprite_asset,
        "enabled": row.enabled,
        "sort_order": row.sort_order,
    }


def select_character_for_level(
    rows: Iterable[dict[str, Any] | CharacterEvolution], level: int
) -> dict[str, Any] | CharacterEvolution | None:
    matches = [
        row
        for row in rows
        if int(row["min_level"] if isinstance(row, dict) else row.min_level) <= level
        and (
            (row["max_level"] if isinstance(row, dict) else row.max_level) is None
            or int(row["max_level"] if isinstance(row, dict) else row.max_level) >= level
        )
    ]
    return max(
        matches,
        key=lambda row: int(row["min_level"] if isinstance(row, dict) else row.min_level),
        default=None,
    )


def validate_evolution_rows(rows: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    normalized = [dict(row) for row in rows]
    if not normalized:
        raise DomainError(
            "CHARACTER_CONFIG_INVALID", "At least one character evolution is required.", 400
        )
    if len({str(row.get("id", "")).strip() for row in normalized}) != len(normalized):
        raise DomainError(
            "CHARACTER_CONFIG_INVALID", "Character IDs must be unique and non-empty.", 400
        )
    if any(
        not str(row.get("id", "")).strip() or not str(row.get("name", "")).strip()
        for row in normalized
    ):
        raise DomainError("CHARACTER_CONFIG_INVALID", "Every character needs an ID and name.", 400)
    if any(not str(row.get("sprite_asset", "")).strip() for row in normalized):
        raise DomainError("CHARACTER_CONFIG_INVALID", "Every character needs an active asset.", 400)
    for row in normalized:
        for prefix in ("default_aura", "secondary_aura"):
            aura_type = row.get(f"{prefix}_type")
            aura_color = row.get(f"{prefix}_color")
            if (aura_type is None) != (aura_color is None):
                raise DomainError(
                    "CHARACTER_CONFIG_INVALID",
                    f"{prefix.replace('_', ' ').title()} type and color must be paired.",
                    400,
                )
            if aura_type is not None and (
                str(aura_type).strip().lower() not in AURA_TYPES
                or str(aura_color).strip().lower() not in AURA_COLORS
            ):
                raise DomainError("CHARACTER_CONFIG_INVALID", "Aura type or color is invalid.", 400)
    normalized.sort(key=lambda row: (int(row["min_level"]), int(row.get("sort_order", 0))))
    if int(normalized[0]["min_level"]) != 1:
        raise DomainError(
            "CHARACTER_CONFIG_INVALID", "Evolution ranges must start at level 1.", 400
        )
    if not bool(normalized[0].get("enabled", True)):
        raise DomainError(
            "CHARACTER_CONFIG_INVALID",
            "The level 1 evolution must remain active for a safe fallback.",
            400,
        )
    minimum_levels = [int(row["min_level"]) for row in normalized]
    if len(set(minimum_levels)) != len(minimum_levels):
        raise DomainError(
            "CHARACTER_CONFIG_INVALID",
            "Each evolution must have a unique minimum level.",
            400,
        )
    for index, row in enumerate(normalized):
        minimum = int(row["min_level"])
        if minimum < 1:
            raise DomainError("CHARACTER_CONFIG_INVALID", "Evolution ranges are invalid.", 400)
        if index < len(normalized) - 1:
            next_minimum = int(normalized[index + 1]["min_level"])
            row["max_level"] = next_minimum - 1
        else:
            row["max_level"] = None
    return normalized


def _evolution_is_eligible(row: CharacterEvolution, level: int) -> bool:
    return bool(
        row.enabled
        and row.min_level <= level
        and (row.max_level is None or row.max_level >= level)
    )


def _evolution_is_unlocked(row: CharacterEvolution, level: int) -> bool:
    """Return whether a character has been reached and stays in the collection.

    ``max_level`` selects the current AUTO evolution; it must not revoke a
    character that was unlocked at a lower level.
    """

    return bool(row.enabled and row.min_level <= level)


def _participant_level(session: Session, participant: Participant) -> int:
    balance = session.get(XPBalance, participant.id)
    return int(level_payload(session, int(balance.total_xp) if balance else 0)["current_level"])


def _auto_character(rows: list[CharacterEvolution], level: int) -> CharacterEvolution:
    eligible = [
        row
        for row in rows
        if _evolution_is_eligible(row, level)
    ]
    if not eligible:
        eligible = [row for row in rows if row.enabled and row.min_level <= level]
    if not eligible:
        eligible = [row for row in rows if row.enabled]
    if not eligible:
        raise DomainError("CHARACTER_CONFIG_EMPTY", "No enabled character is available.", 500)
    return max(eligible, key=lambda row: (row.min_level, row.sort_order))


def character_state(
    session: Session, participant: Participant, *, persist: bool = False
) -> dict[str, Any]:
    version, rows = _active_rows(session)
    level = _participant_level(session, participant)
    local_uat_unlock_all = _local_uat_unlocks_all_auras(participant)
    wardrobe_gm = session.get(WardrobeGM, participant.id) is not None
    owned_rows = set(
        session.scalars(
            select(CharacterOwnership.character_id).where(
                CharacterOwnership.participant_id == participant.id
            )
        ).all()
    )
    catalog_rows, owned_aura_ids, aura_changed = _sync_aura_ownership(
        session, participant, level, unlock_all=local_uat_unlock_all
    )
    primary_catalog_rows = [row for row in catalog_rows if row.cosmetic_slot == "PRIMARY_AURA"]
    secondary_catalog_rows = [
        row for row in catalog_rows if row.cosmetic_slot == "SECONDARY_AURA"
    ]
    head_accessory_rows = [
        row for row in catalog_rows if row.cosmetic_slot == "HEAD_ACCESSORY"
    ]
    wings_rows = [row for row in catalog_rows if row.cosmetic_slot == "WINGS"]
    if wardrobe_gm:
        owned_rows.update(row.stable_id for row in rows if row.enabled)
        owned_aura_ids.update(row.aura_id for row in catalog_rows if row.active)
    storm_aura_rows = [row for row in primary_catalog_rows if row.aura_type == "storm"]
    changed = aura_changed
    for row in rows:
        if _evolution_is_unlocked(row, level) and row.stable_id not in owned_rows:
            session.add(
                CharacterOwnership(participant_id=participant.id, character_id=row.stable_id)
            )
            owned_rows.add(row.stable_id)
            changed = True
    setting = session.get(CharacterSetting, participant.id)
    if setting is None:
        setting = CharacterSetting(participant_id=participant.id, mode="AUTO")
        session.add(setting)
        changed = True
    if changed:
        session.flush()
        if persist:
            session.commit()
    auto = _auto_character(rows, level)
    equipped = auto
    if setting.mode == "CUSTOM" and setting.equipped_character_id:
        custom = next(
            (
                row
                for row in rows
                if row.stable_id == setting.equipped_character_id
                and (wardrobe_gm or _evolution_is_unlocked(row, level))
                and row.stable_id in owned_rows
            ),
            None,
        )
        if custom:
            equipped = custom
    default_aura, default_secondary_aura = _row_default_auras(equipped)
    default_aura_id = _aura_id(default_aura)
    default_secondary_id = _aura_id(default_secondary_aura)
    catalog_by_id = {row.aura_id: row for row in catalog_rows}
    primary_catalog_by_id = {row.aura_id: row for row in primary_catalog_rows}
    secondary_catalog_by_id = {row.aura_id: row for row in secondary_catalog_rows}
    wings_catalog_by_id = {row.aura_id: row for row in wings_rows}
    if default_secondary_id is None and default_aura_id in secondary_catalog_by_id:
        default_secondary_id = default_aura_id
    auto_aura_row = _auto_aura(primary_catalog_rows, owned_aura_ids, default_aura_id)
    aura_fallback = False
    equipped_aura = _catalog_selection(auto_aura_row) or (
        _catalog_selection(catalog_by_id.get(default_aura_id))
        if default_aura_id in owned_aura_ids
        and catalog_by_id.get(default_aura_id, None) is not None
        and catalog_by_id[default_aura_id].active
        and catalog_by_id[default_aura_id].cosmetic_slot == "PRIMARY_AURA"
        else None
    )
    equipped_secondary_aura = _catalog_selection(
        secondary_catalog_by_id.get(default_secondary_id)
        if default_secondary_id in owned_aura_ids
        and secondary_catalog_by_id.get(default_secondary_id, None) is not None
        and secondary_catalog_by_id[default_secondary_id].active
        else None
    )
    if setting.mode == "CUSTOM" and (setting.aura_customized or setting.storm_aura_customized):
        selected_body_id = _aura_id(
            _aura_selection(setting.equipped_aura_type, setting.equipped_aura_color)
        )
        selected_storm_id = setting.equipped_storm_aura_id
        selected_aura_row = next(
            (
                primary_catalog_by_id.get(candidate_id)
                for candidate_id in (selected_body_id, selected_storm_id)
                if candidate_id
                and primary_catalog_by_id.get(candidate_id) is not None
                and primary_catalog_by_id[candidate_id].active
                and candidate_id in owned_aura_ids
            ),
            None,
        )
        selected_secondary_id = _aura_id(
            _aura_selection(
                setting.equipped_secondary_aura_type, setting.equipped_secondary_aura_color
            )
        )
        if selected_secondary_id is None and selected_body_id:
            legacy_secondary = catalog_by_id.get(selected_body_id)
            if legacy_secondary and legacy_secondary.cosmetic_slot == "SECONDARY_AURA":
                selected_secondary_id = selected_body_id
        selected_secondary_row = (
            secondary_catalog_by_id.get(selected_secondary_id) if selected_secondary_id else None
        )
        if selected_body_id is None and selected_storm_id is None:
            equipped_aura = None
        elif (
            selected_aura_row is None
        ):
            aura_fallback = True
        else:
            equipped_aura = _catalog_selection(selected_aura_row)
        if selected_secondary_id is None:
            equipped_secondary_aura = None
        elif (
            selected_secondary_row is None
            or not selected_secondary_row.active
            or selected_secondary_id not in owned_aura_ids
        ):
            aura_fallback = True
        else:
            equipped_secondary_aura = _catalog_selection(selected_secondary_row)
    equipped_head_effect = None
    head_effect_fallback = False
    if setting.mode == "CUSTOM" and setting.head_effect_customized:
        selected_head_effect = (
            catalog_by_id.get(setting.equipped_head_effect_id)
            if setting.equipped_head_effect_id
            else None
        )
        if setting.equipped_head_effect_id is None:
            equipped_head_effect = None
        elif (
            selected_head_effect is None
            or not selected_head_effect.active
            or selected_head_effect.cosmetic_slot != "HEAD_ACCESSORY"
            or selected_head_effect.aura_id not in owned_aura_ids
        ):
            head_effect_fallback = True
        else:
            equipped_head_effect = _catalog_selection(selected_head_effect)
    equipped_wings = None
    wings_fallback = False
    if setting.mode == "CUSTOM" and setting.wings_customized:
        selected_wings = (
            wings_catalog_by_id.get(setting.equipped_wings_id)
            if setting.equipped_wings_id
            else None
        )
        if setting.equipped_wings_id is None:
            equipped_wings = None
        elif (
            selected_wings is None
            or not selected_wings.active
            or selected_wings.cosmetic_slot != "WINGS"
            or selected_wings.aura_id not in owned_aura_ids
        ):
            wings_fallback = True
        else:
            equipped_wings = _catalog_selection(selected_wings)
    equipped_storm_aura = (
        equipped_aura if equipped_aura and equipped_aura["type"] == "storm" else None
    )
    storm_aura_fallback = aura_fallback and bool(setting.equipped_storm_aura_id)
    collection = []
    for row in rows:
        row_default_aura, row_secondary_aura = _row_default_auras(row)
        eligible = _evolution_is_eligible(row, level)
        unlocked = bool(
            row.stable_id in owned_rows
            and (wardrobe_gm or _evolution_is_unlocked(row, level))
        )
        if not row.enabled:
            locked_reason = "Unavailable"
        elif row.min_level > level and not wardrobe_gm:
            locked_reason = f"Unlocks at level {row.min_level}"
        else:
            locked_reason = None if unlocked else "Not unlocked"
        collection.append(
            {
                **evolution_row_payload(row),
                "default_aura": row_default_aura,
                "secondary_aura": row_secondary_aura,
                "unlocked": unlocked,
                "eligible": eligible,
                "equipped": row.stable_id == equipped.stable_id,
                "locked_reason": locked_reason,
            }
        )
    unlocked_count = sum(1 for item in collection if item["unlocked"])
    return {
        "version": version.version,
        "level": level,
        "mode": setting.mode,
        "current": {
            **evolution_row_payload(equipped),
            "aura": equipped_aura,
            "primary_aura": equipped_aura,
            "secondary_aura": equipped_secondary_aura,
            "head_effect": equipped_head_effect,
            "head_accessory": equipped_head_effect,
            "wings": equipped_wings,
            "storm_aura": equipped_storm_aura,
            "aura_fallback": aura_fallback,
            "head_effect_fallback": head_effect_fallback,
            "wings_fallback": wings_fallback,
            "storm_aura_fallback": storm_aura_fallback,
            "fallback": equipped.stable_id
            != (setting.equipped_character_id if setting.mode == "CUSTOM" else auto.stable_id),
        },
        "collection": collection,
        "unlocked_count": unlocked_count,
        "equipped_aura": equipped_aura,
        "primary_aura": equipped_aura,
        "secondary_aura": equipped_secondary_aura,
        "equipped_head_effect": equipped_head_effect,
        "head_accessory": equipped_head_effect,
        "wings": equipped_wings,
        "equipped_wings": equipped_wings,
        "equipped_storm_aura": equipped_storm_aura,
        "aura_unlocked_count": sum(
            1
            for row in primary_catalog_rows
            if row.active and row.aura_id in owned_aura_ids
        ),
        "secondary_aura_unlocked_count": sum(
            1
            for row in secondary_catalog_rows
            if row.active and row.aura_id in owned_aura_ids
        ),
        "head_effect_unlocked_count": sum(
            1 for row in head_accessory_rows if row.active and row.aura_id in owned_aura_ids
        ),
        "wings_unlocked_count": sum(
            1 for row in wings_rows if row.active and row.aura_id in owned_aura_ids
        ),
        "storm_aura_unlocked_count": sum(
            1 for row in storm_aura_rows if row.active and row.aura_id in owned_aura_ids
        ),
        "primary_aura_catalog": _aura_catalog(
            primary_catalog_rows, owned_aura_ids, equipped_aura
        ),
        "secondary_aura_catalog": _aura_catalog(
            secondary_catalog_rows, owned_aura_ids, equipped_secondary_aura
        ),
        "head_accessory_catalog": _aura_catalog(
            head_accessory_rows, owned_aura_ids, equipped_head_effect
        ),
        "aura_catalog": _aura_catalog(primary_catalog_rows, owned_aura_ids, equipped_aura),
        "head_effect_catalog": _aura_catalog(
            head_accessory_rows, owned_aura_ids, equipped_head_effect
        ),
        "wings_catalog": _aura_catalog(wings_rows, owned_aura_ids, equipped_wings),
        "storm_aura_catalog": _aura_catalog(
            storm_aura_rows, owned_aura_ids, equipped_storm_aura
        ),
    }


def equip_character(
    session: Session,
    participant: Participant,
    mode: str,
    character_id: str | None,
    aura: dict[str, Any] | None = None,
    secondary_aura: dict[str, Any] | None = None,
    head_effect_id: str | None = None,
    storm_aura_id: str | None = None,
    aura_requested: bool = False,
    secondary_aura_requested: bool = False,
    head_effect_requested: bool = False,
    storm_aura_requested: bool = False,
    primary_aura_id: str | None = None,
    secondary_aura_id: str | None = None,
    head_accessory_id: str | None = None,
    wings_id: str | None = None,
    primary_aura_requested: bool = False,
    head_accessory_requested: bool = False,
    wings_requested: bool = False,
) -> dict[str, Any]:
    normalized_mode = mode.strip().upper()
    if normalized_mode not in {"AUTO", "CUSTOM"}:
        raise DomainError("CHARACTER_MODE_INVALID", "Character mode must be AUTO or CUSTOM.", 400)
    state = character_state(session, participant)
    setting = session.get(CharacterSetting, participant.id)
    if setting is None:
        setting = CharacterSetting(participant_id=participant.id)
        session.add(setting)
    setting.mode = normalized_mode
    if normalized_mode == "AUTO":
        setting.equipped_character_id = None
        setting.aura_customized = False
        setting.equipped_aura_type = None
        setting.equipped_aura_color = None
        setting.equipped_secondary_aura_type = None
        setting.equipped_secondary_aura_color = None
        setting.head_effect_customized = False
        setting.equipped_head_effect_id = None
        setting.storm_aura_customized = False
        setting.equipped_storm_aura_id = None
        setting.wings_customized = False
        setting.equipped_wings_id = None
    else:
        selected = next((row for row in state["collection"] if row["id"] == character_id), None)
        if not selected or not selected["unlocked"] or not selected["enabled"]:
            raise DomainError(
                "CHARACTER_LOCKED", "This character is not unlocked or available.", 409
            )
        setting.equipped_character_id = str(character_id)
        def selected_row(aura_id: str | None, slot: str, *, label: str) -> AuraCatalog | None:
            if not aura_id:
                return None
            row = session.get(AuraCatalog, aura_id)
            if row is None:
                raise DomainError(f"{label}_NOT_FOUND", "This cosmetic was not found.", 404)
            catalog = state.get(
                {
                    "PRIMARY_AURA": "primary_aura_catalog",
                    "SECONDARY_AURA": "secondary_aura_catalog",
                    "HEAD_ACCESSORY": "head_accessory_catalog",
                    "WINGS": "wings_catalog",
                }[slot],
                [],
            )
            if (
                row.cosmetic_slot != slot
                or not row.active
                or not any(item["id"] == row.aura_id and item["unlocked"] for item in catalog)
            ):
                raise DomainError(
                    f"{label}_LOCKED", "This cosmetic is not unlocked or available.", 409
                )
            return row

        def store_primary(row: AuraCatalog | None) -> None:
            setting.aura_customized = True
            if row is None:
                setting.equipped_aura_type = None
                setting.equipped_aura_color = None
                setting.storm_aura_customized = False
                setting.equipped_storm_aura_id = None
            elif row.aura_type == "storm":
                setting.equipped_aura_type = None
                setting.equipped_aura_color = None
                setting.storm_aura_customized = True
                setting.equipped_storm_aura_id = row.aura_id
            else:
                setting.equipped_aura_type = row.aura_type
                setting.equipped_aura_color = row.aura_color
                setting.storm_aura_customized = False
                setting.equipped_storm_aura_id = None

        if primary_aura_requested or aura_requested:
            legacy_primary_id = None
            if aura is not None:
                selected_aura = _aura_selection(aura.get("type"), aura.get("color"))
                if selected_aura is None:
                    raise DomainError("AURA_INVALID", "Aura type or color is invalid.", 400)
                legacy_primary_id = _aura_id(selected_aura)
            store_primary(
                selected_row(
                    primary_aura_id or legacy_primary_id,
                    "PRIMARY_AURA",
                    label="PRIMARY_AURA",
                )
            )
        if secondary_aura_requested:
            legacy_secondary_id = None
            if secondary_aura is not None:
                selected_secondary = _aura_selection(
                    secondary_aura.get("type"), secondary_aura.get("color")
                )
                if selected_secondary is None:
                    raise DomainError(
                        "AURA_INVALID", "Secondary aura type or color is invalid.", 400
                    )
                legacy_secondary_id = _aura_id(selected_secondary)
            selected_secondary_row = selected_row(
                secondary_aura_id or legacy_secondary_id,
                "SECONDARY_AURA",
                label="SECONDARY_AURA",
            )
            setting.aura_customized = True
            setting.equipped_secondary_aura_type = (
                selected_secondary_row.aura_type if selected_secondary_row else None
            )
            setting.equipped_secondary_aura_color = (
                selected_secondary_row.aura_color if selected_secondary_row else None
            )
        if head_accessory_requested or head_effect_requested:
            selected_head_effect = selected_row(
                head_accessory_id or head_effect_id,
                "HEAD_ACCESSORY",
                label="HEAD_ACCESSORY",
            )
            setting.head_effect_customized = True
            setting.equipped_head_effect_id = (
                selected_head_effect.aura_id if selected_head_effect else None
            )
        if wings_requested:
            selected_wings = selected_row(wings_id, "WINGS", label="WINGS")
            setting.wings_customized = True
            setting.equipped_wings_id = selected_wings.aura_id if selected_wings else None
        if storm_aura_requested and not primary_aura_requested and not aura_requested:
            store_primary(
                selected_row(storm_aura_id, "PRIMARY_AURA", label="PRIMARY_AURA")
            )
    session.commit()
    return character_state(session, participant)


def admin_character_config(session: Session) -> dict[str, Any]:
    active_version, active_rows = _version_rows(session, "ACTIVE")
    draft_version, draft_rows = _version_rows(session, "DRAFT")
    assets = _active_character_assets(session)
    assets_by_path = {asset.source_path: asset for asset in assets}

    def admin_payload(row: CharacterEvolution) -> dict[str, Any]:
        payload = evolution_row_payload(row)
        asset = assets_by_path.get(row.sprite_asset)
        payload["asset_id"] = asset.asset_id if asset else None
        return payload

    return {
        "active_version": active_version.version if active_version else None,
        "active": [admin_payload(row) for row in _admin_character_rows(active_rows)],
        "draft_version": draft_version.version if draft_version else None,
        "draft": [admin_payload(row) for row in _admin_character_rows(draft_rows)],
        "assets": [
            {"id": asset.asset_id, "label": asset.asset_id.replace("-", " ").title()}
            for asset in assets
        ],
    }


def _draft(
    session: Session, actor: str
) -> tuple[CharacterEvolutionVersion, list[CharacterEvolution]]:
    version, rows = _version_rows(session, "DRAFT")
    if version:
        return version, rows
    active, active_rows = _active_rows(session)
    version = CharacterEvolutionVersion(
        version=active.version + 1, status="DRAFT", created_by=actor
    )
    session.add(version)
    session.flush()
    for row in active_rows:
        session.add(
            CharacterEvolution(
                version_id=version.id,
                stable_id=row.stable_id,
                name=row.name,
                min_level=row.min_level,
                max_level=row.max_level,
                theme_color=row.theme_color,
                visual_effect=row.visual_effect,
                default_aura_type=row.default_aura_type,
                default_aura_color=row.default_aura_color,
                secondary_aura_type=row.secondary_aura_type,
                secondary_aura_color=row.secondary_aura_color,
                sprite_asset=row.sprite_asset,
                enabled=row.enabled,
                sort_order=row.sort_order,
            )
        )
    session.flush()
    return version, list(
        session.scalars(
            select(CharacterEvolution).where(CharacterEvolution.version_id == version.id)
        ).all()
    )


def save_character_draft(
    session: Session, actor: str, rows: list[dict[str, Any]]
) -> dict[str, Any]:
    rows = _require_admin_character_payload(rows)
    version, current = _draft(session, actor)
    normalized_rows = _normalize_evolution_rows(session, rows)
    current_by_id = {row.stable_id: row for row in current}
    for row in current:
        if row.stable_id not in _ADMIN_CHARACTER_ID_SET:
            session.delete(row)
    by_id = {
        stable_id: row
        for stable_id, row in current_by_id.items()
        if stable_id in _ADMIN_CHARACTER_ID_SET
    }
    for row in normalized_rows:
        stable_id = str(row["id"]).strip()
        existing = by_id.get(stable_id)
        values = {
            "name": str(row["name"]).strip(),
            "min_level": int(row["min_level"]),
            "max_level": row.get("max_level"),
            "theme_color": str(row["theme_color"]).strip(),
            "visual_effect": row.get("visual_effect") or None,
            "default_aura_type": row.get("default_aura_type") or None,
            "default_aura_color": row.get("default_aura_color") or None,
            "secondary_aura_type": row.get("secondary_aura_type") or None,
            "secondary_aura_color": row.get("secondary_aura_color") or None,
            "sprite_asset": str(row["sprite_asset"]).strip(),
            "enabled": bool(row.get("enabled", True)),
            "sort_order": int(row.get("sort_order", 0)),
        }
        if existing:
            for key, value in values.items():
                setattr(existing, key, value)
        else:
            session.add(CharacterEvolution(version_id=version.id, stable_id=stable_id, **values))
    session.add(
        CharacterAuditHistory(
            actor=actor,
            action="character.evolution.draft.save",
            config_version=version.version,
            detail={"character_count": len(normalized_rows)},
        )
    )
    session.commit()
    return admin_character_config(session)


def preview_character_draft(session: Session) -> dict[str, Any]:
    version, all_rows = _version_rows(session, "DRAFT")
    if not version:
        raise DomainError("CHARACTER_DRAFT_MISSING", "Save a draft before previewing it.", 404)
    rows = _admin_character_rows(all_rows)
    validation_error = None
    normalized_rows: list[dict[str, Any]] = []
    try:
        normalized_rows = _normalize_evolution_rows(
            session, [evolution_row_payload(row) for row in rows]
        )
    except DomainError as exc:
        validation_error = exc.message
    return {
        "version": version.version,
        "valid": validation_error is None,
        "error": validation_error,
        "characters": normalized_rows or [evolution_row_payload(row) for row in rows],
    }


def apply_character_draft(session: Session, actor: str, confirmed: bool) -> dict[str, Any]:
    if not confirmed:
        raise DomainError(
            "CHARACTER_APPLY_CONFIRMATION_REQUIRED",
            "Confirm the evolution before applying it.",
            400,
        )
    version, all_rows = _version_rows(session, "DRAFT")
    if not version:
        raise DomainError("CHARACTER_DRAFT_MISSING", "Save a draft before applying it.", 404)
    rows = _admin_character_rows(all_rows)
    for row in all_rows:
        if row.stable_id not in _ADMIN_CHARACTER_ID_SET:
            session.delete(row)
    normalized_rows = _normalize_evolution_rows(
        session, [evolution_row_payload(row) for row in rows]
    )
    normalized_by_id = {str(row["id"]): row for row in normalized_rows}
    for row in rows:
        row.max_level = normalized_by_id[row.stable_id]["max_level"]
    for active in session.scalars(
        select(CharacterEvolutionVersion).where(CharacterEvolutionVersion.status == "ACTIVE")
    ).all():
        active.status = "ARCHIVED"
    version.status = "ACTIVE"
    version.applied_by = actor
    version.applied_at = utc_now()
    participants = session.scalars(select(Participant).where(Participant.status == "active")).all()
    affected = 0
    for participant in participants:
        character_state(session, participant)
        affected += 1
    session.add(
        CharacterAuditHistory(
            actor=actor,
            action="character.evolution.apply",
            config_version=version.version,
            detail={"affected_participants": affected},
        )
    )
    session.commit()
    return {"version": version.version, "affected_participants": affected, "status": "APPLIED"}


def character_audit(session: Session) -> list[dict[str, Any]]:
    rows = session.scalars(
        select(CharacterAuditHistory).order_by(CharacterAuditHistory.created_at.desc()).limit(100)
    ).all()
    return [
        {
            "id": str(row.id),
            "actor": row.actor,
            "action": row.action,
            "config_version": row.config_version,
            "detail": row.detail,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]
