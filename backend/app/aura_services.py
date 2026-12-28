"""Centralized Aura V1 catalog, ownership, unlock and admin services."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from sqlalchemy.dialects.postgresql import insert
from uuid import uuid4

from .admin_services import _audit
from .models import AuraCatalog, AuraOwnership, CharacterEvolution, CharacterEvolutionVersion, Participant
from .services import DomainError, utc_now

UNLOCK_CONDITIONS = ("MINIMUM_LEVEL",)
RENDER_LAYERS = ("behind-character", "above-character")
COSMETIC_SLOTS = ("PRIMARY_AURA", "SECONDARY_AURA", "HEAD_ACCESSORY", "WINGS")


def _number(value: Decimal | int | float | None, default: float = 0) -> float:
    return float(value) if value is not None else default


def aura_payload(
    row: AuraCatalog, *, unlocked: bool = False, equipped: bool = False
) -> dict[str, Any]:
    return {
        "id": row.aura_id,
        "aura_id": row.aura_id,
        "type": row.aura_type,
        "color": row.aura_color,
        "label": row.name,
        "name": row.name,
        "category": row.category,
        "rarity": row.rarity,
        "description": row.description,
        "active": row.active,
        "auto_equip_priority": row.auto_equip_priority,
        "unlock_condition": row.unlock_condition,
        "required_level": row.required_level,
        "animation_fps": row.animation_fps,
        "animation_loop": row.animation_loop,
        "display_scale": _number(row.display_scale, 1),
        "display_width": _number(row.display_width, _number(row.display_scale, 1)),
        "display_height": _number(row.display_height, _number(row.display_scale, 1)),
        "opacity": _number(row.opacity, 1),
        "offset_x": _number(row.offset_x),
        "offset_y": _number(row.offset_y),
        "render_layer": row.render_layer,
        "asset_ref": row.asset_ref,
        "slot": row.cosmetic_slot,
        "display_order": row.display_order,
        "unlocked": unlocked,
        "equipped": equipped,
        "locked_reason": None
        if unlocked and row.active
        else "Unavailable"
        if not row.active
        else (
            f"Unlocks at level {row.required_level}"
            if row.required_level is not None
            else "Unlock requirement not configured"
        ),
    }


def aura_selection_payload(row: AuraCatalog) -> dict[str, Any]:
    """The renderer-facing subset, including admin-controlled visual settings."""
    payload = aura_payload(row, unlocked=True)
    payload.pop("locked_reason", None)
    payload.pop("unlocked", None)
    payload.pop("equipped", None)
    return payload


def list_auras(
    session: Session,
    *,
    query: str = "",
    category: str = "ALL",
    rarity: str = "ALL",
    active: str = "ALL",
    slot: str = "ALL",
    limit: int = 50,
    offset: int = 0,
) -> dict[str, Any]:
    filters = []
    normalized_query = query.strip()
    if normalized_query:
        filters.append(
            or_(
                AuraCatalog.aura_id.ilike(f"%{normalized_query}%"),
                AuraCatalog.name.ilike(f"%{normalized_query}%"),
                AuraCatalog.description.ilike(f"%{normalized_query}%"),
            )
        )
    if category.upper() != "ALL":
        filters.append(AuraCatalog.category == category.upper())
    if rarity.upper() != "ALL":
        filters.append(AuraCatalog.rarity == rarity.upper())
    if active.upper() in {"ACTIVE", "INACTIVE"}:
        filters.append(AuraCatalog.active.is_(active.upper() == "ACTIVE"))
    if slot.upper() in COSMETIC_SLOTS:
        filters.append(AuraCatalog.cosmetic_slot == slot.upper())
    statement = (
        select(AuraCatalog)
        .where(*filters)
        .order_by(
            AuraCatalog.cosmetic_slot,
            AuraCatalog.display_order,
            AuraCatalog.category,
            AuraCatalog.auto_equip_priority,
            AuraCatalog.aura_id,
        )
    )
    total = session.scalar(select(func.count()).select_from(statement.subquery())) or 0
    rows = session.scalars(statement.offset(offset).limit(limit)).all()
    return {
        "items": [aura_payload(row) for row in rows],
        "total": int(total),
        "limit": limit,
        "offset": offset,
    }


def get_aura(session: Session, aura_id: str) -> AuraCatalog:
    row = session.get(AuraCatalog, aura_id.strip())
    if not row:
        raise DomainError("AURA_NOT_FOUND", "Aura was not found.", 404)
    return row


def grant_quest_aura(session: Session, participant: Participant, aura_id: str) -> None:
    """Grant within the caller's quest transaction, safely on repeated claims."""
    session.execute(
        insert(AuraOwnership).values(
            id=uuid4(), participant_id=participant.id, aura_id=aura_id,
            source="QUEST_REWARD", unlocked_at=utc_now(),
        ).on_conflict_do_nothing(constraint="uq_aura_ownership")
    )


def manual_grant_aura(session: Session, principal: dict, aura_id: str, participant_query: str) -> dict:
    aura = get_aura(session, aura_id)
    if not aura.active:
        raise DomainError("AURA_INACTIVE", "This cosmetic is inactive.", 409)
    query = participant_query.strip()
    if not query:
        raise DomainError("PARTICIPANT_REQUIRED", "Enter a participant NIK or nickname.", 422)
    participants = session.scalars(
        select(Participant).where(
            Participant.status == "active",
            or_(Participant.nik == query, func.lower(Participant.nickname) == query.lower()),
        ).limit(2)
    ).all()
    if not participants:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant NIK or nickname was not found.", 404)
    if len(participants) > 1:
        raise DomainError("PARTICIPANT_AMBIGUOUS", "Multiple participants match; use NIK.", 409)
    participant = participants[0]
    inserted = session.execute(
        insert(AuraOwnership).values(
            id=uuid4(), participant_id=participant.id, aura_id=aura.aura_id,
            source="MANUAL_GRANT", unlocked_at=utc_now(),
        ).on_conflict_do_nothing(constraint="uq_aura_ownership").returning(AuraOwnership.id)
    ).scalar_one_or_none()
    status = "GRANTED" if inserted else "ALREADY_OWNED"
    _audit(session, principal, "aura.grant", "aura", aura.aura_id, status, participant_id=participant.id)
    session.commit()
    return {"status": status, "aura": aura_payload(aura, unlocked=True),
            "participant": {"nik": participant.nik, "nickname": participant.nickname}}


def _defaults_for(row: AuraCatalog) -> dict[str, Any]:
    if row.cosmetic_slot == "WINGS":
        return {
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": Decimal("1.00"),
            "display_width": Decimal("1.00"),
            "display_height": Decimal("1.00"),
            "opacity": Decimal("1.000"),
            "offset_x": Decimal("0.00"),
            "offset_y": Decimal("0.00"),
            "render_layer": "behind-character",
        }
    if row.cosmetic_slot == "HEAD_ACCESSORY":
        is_crown = row.aura_type == "crown"
        return {
            "animation_fps": 12,
            "animation_loop": True,
            "display_scale": Decimal("0.42" if is_crown else "0.45"),
            "opacity": Decimal("1.000"),
            "offset_x": Decimal("0.00"),
            "offset_y": Decimal("-66.00" if is_crown else "-80.00"),
            "render_layer": "above-character",
        }
    if row.aura_type == "storm":
        return {
            "animation_fps": 10,
            "animation_loop": True,
            "display_scale": Decimal("1.10"),
            "display_width": Decimal("1.10"),
            "display_height": Decimal("1.18"),
            "opacity": Decimal("0.500"),
            "offset_x": Decimal("0.00"),
            "offset_y": Decimal("0.00"),
            "render_layer": "behind-character",
        }
    return {
        "animation_fps": 12,
        "animation_loop": True,
        "display_scale": Decimal("1.00"),
        "display_width": Decimal("1.00"),
        "display_height": Decimal("1.00"),
        "opacity": Decimal("1.000"),
        "offset_x": Decimal("0.00"),
        "offset_y": Decimal("0.00"),
        "render_layer": "above-character"
        if row.aura_type in {"orbit", "sparkle"}
        else "behind-character",
    }


def update_aura(
    session: Session, principal: dict, aura_id: str, payload: dict[str, Any]
) -> dict[str, Any]:
    row = get_aura(session, aura_id)
    unlock_condition = str(payload.get("unlock_condition", row.unlock_condition)).strip().upper()
    if unlock_condition not in UNLOCK_CONDITIONS:
        raise DomainError(
            "AURA_UNLOCK_CONDITION_UNSUPPORTED", "Only MINIMUM_LEVEL is available in Aura V1.", 422
        )
    required_level = payload.get("required_level", row.required_level)
    if required_level is not None and int(required_level) < 1:
        raise DomainError("AURA_REQUIRED_LEVEL_INVALID", "Required level must be at least 1.", 422)
    render_layer = str(payload.get("render_layer", row.render_layer)).strip().lower()
    if render_layer not in RENDER_LAYERS:
        raise DomainError("AURA_RENDER_LAYER_INVALID", "Render layer is invalid.", 422)
    cosmetic_slot = str(payload.get("slot", row.cosmetic_slot)).strip().upper()
    if cosmetic_slot not in COSMETIC_SLOTS:
        raise DomainError("AURA_SLOT_INVALID", "Cosmetic slot is invalid.", 422)
    if cosmetic_slot == "WINGS":
        render_layer = "behind-character"
    fps = int(payload.get("animation_fps", row.animation_fps))
    scale = float(payload.get("display_scale", row.display_scale))
    width = float(payload.get("display_width", row.display_width))
    height = float(payload.get("display_height", row.display_height))
    opacity = float(payload.get("opacity", row.opacity))
    if not 1 <= fps <= 60:
        raise DomainError("AURA_FPS_INVALID", "Animation FPS must be between 1 and 60.", 422)
    if row.aura_type == "storm":
        if not 1.0 <= width <= 1.2:
            raise DomainError(
                "STORM_AURA_WIDTH_INVALID",
                "Storm Aura width must be between 1.00 and 1.20.",
                422,
            )
        if not 1.0 <= height <= 1.4:
            raise DomainError(
                "STORM_AURA_HEIGHT_INVALID",
                "Storm Aura height must be between 1.00 and 1.40.",
                422,
            )
    if row.cosmetic_slot == "WINGS":
        if not 0.25 <= width <= 3:
            raise DomainError("WINGS_WIDTH_INVALID", "Wings width must be between 0.25 and 3.", 422)
        if not 0.25 <= height <= 3:
            raise DomainError("WINGS_HEIGHT_INVALID", "Wings height must be between 0.25 and 3.", 422)
    elif row.aura_type != "storm" and not 0.25 <= scale <= 3:
        raise DomainError("AURA_SCALE_INVALID", "Display scale must be between 0.25 and 3.", 422)
    if not 0 <= opacity <= 1:
        raise DomainError("AURA_OPACITY_INVALID", "Opacity must be between 0 and 1.", 422)
    name = str(payload.get("name", row.name)).strip()
    category = str(payload.get("category", row.category)).strip().upper()
    rarity = str(payload.get("rarity", row.rarity)).strip().upper()
    if not name or not category or not rarity:
        raise DomainError("AURA_METADATA_INVALID", "Name, category and rarity are required.", 422)
    row.name = name
    row.description = payload.get("description", row.description)
    row.category = category
    row.rarity = rarity
    row.active = bool(payload.get("active", row.active))
    row.auto_equip_priority = int(payload.get("auto_equip_priority", row.auto_equip_priority))
    row.cosmetic_slot = cosmetic_slot
    row.display_order = int(payload.get("display_order", row.display_order))
    row.unlock_condition = unlock_condition
    row.required_level = int(required_level) if required_level is not None else None
    if payload.get("reset_visual_settings"):
        visual = _defaults_for(row)
    else:
        visual = {
            "animation_fps": fps,
            "animation_loop": bool(payload.get("animation_loop", row.animation_loop)),
            "display_scale": Decimal(str(scale)),
            "display_width": Decimal(str(width)),
            "display_height": Decimal(str(height)),
            "opacity": Decimal(str(opacity)),
            "offset_x": Decimal(str(payload.get("offset_x", row.offset_x))),
            "offset_y": Decimal(str(payload.get("offset_y", row.offset_y))),
            "render_layer": render_layer,
        }
    for key, value in visual.items():
        setattr(row, key, value)
    row.updated_at = utc_now()
    _audit(
        session,
        principal,
        "aura.update",
        "aura",
        row.aura_id,
        "SUCCESS",
        {
            "active": row.active,
            "required_level": row.required_level,
            "reset_visual_settings": bool(payload.get("reset_visual_settings")),
        },
    )
    session.commit()
    return aura_payload(row)


def preview_aura(session: Session, aura_id: str, character_id: str | None = None) -> dict[str, Any]:
    aura = get_aura(session, aura_id)
    rows = session.scalars(
        select(CharacterEvolution)
        .join(
            CharacterEvolutionVersion,
            CharacterEvolutionVersion.id == CharacterEvolution.version_id,
        )
        .where(
            CharacterEvolution.enabled.is_(True),
            CharacterEvolutionVersion.status == "ACTIVE",
        )
        .order_by(CharacterEvolution.min_level, CharacterEvolution.sort_order)
    ).all()
    if character_id:
        selected = next((row for row in rows if row.stable_id == character_id), None)
    else:
        selected = None
    selected = selected or (rows[0] if rows else None)
    characters = [
        {
            "id": row.stable_id,
            "name": row.name,
            "min_level": row.min_level,
            "max_level": row.max_level,
            "theme_color": row.theme_color,
            "visual_effect": row.visual_effect,
            "sprite_asset": row.sprite_asset,
            "enabled": row.enabled,
            "sort_order": row.sort_order,
        }
        for row in rows
    ]
    return {
        "aura": aura_selection_payload(aura),
        "characters": characters,
        "selected_character": next(
            (item for item in characters if item["id"] == selected.stable_id), None
        )
        if selected
        else None,
    }
