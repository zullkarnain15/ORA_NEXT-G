"""Authoritative Title System V1 services."""

from __future__ import annotations

from uuid import uuid4

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .models import (
    Level,
    Participant,
    ParticipantTitleSetting,
    TitleCatalog,
    TitleOwnership,
    WardrobeGM,
    XPBalance,
)
from .services import DomainError

TITLE_FAMILIES = ("CLASSIC", "ROYAL", "ELEMENTAL")
TITLE_DISPLAY_TYPES = ("TEXT", "NAMEPLATE")
TITLE_RARITIES = ("COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC")
TITLE_UNLOCK_METHODS = ("LEVEL", "QUEST_REWARD", "MANUAL_GRANT")


def _level_for_participant(session: Session, participant: Participant) -> int:
    balance = session.get(XPBalance, participant.id)
    if not balance:
        return 1
    rows = session.scalars(
        select(Level).where(Level.active.is_(True)).order_by(Level.required_total_xp)
    ).all()
    current = rows[0].level if rows else 1
    for row in rows:
        if row.required_total_xp <= balance.total_xp:
            current = row.level
    return current


def _minimum_level(row: TitleCatalog) -> int | None:
    value = (row.unlock_config or {}).get("minimum_level")
    return int(value) if value is not None else None


def _unlock_status(row: TitleCatalog, level: int, owned: bool) -> tuple[bool, str | None]:
    if not row.enabled:
        return False, "Title is currently disabled."
    if owned:
        return True, None
    if row.unlock_method == "LEVEL":
        minimum = _minimum_level(row)
        if minimum is not None and level < minimum:
            return False, f"Unlocks at level {minimum}."
        return True, None
    if row.unlock_method == "QUEST_REWARD":
        return False, "Earn this title from a quest reward."
    return False, "This title must be granted by an admin."


def title_payload(
    row: TitleCatalog,
    *,
    unlocked: bool,
    equipped: bool,
    locked_reason: str | None = None,
    owner_count: int | None = None,
) -> dict:
    payload = {
        "id": row.title_id,
        "title_id": row.title_id,
        "name": row.name,
        "description": row.description,
        "family": row.family.upper(),
        "display_type": row.display_type,
        "rarity": row.rarity,
        "nameplate_asset_ref": row.nameplate_asset_ref,
        "nameplate_text_safe_area": row.nameplate_text_safe_area,
        "text_color": row.text_color,
        "text_gradient": row.text_gradient,
        "text_outline": row.text_outline,
        "glow_config": row.glow_config,
        "ornament": row.ornament,
        "unlock_method": row.unlock_method,
        "unlock_config": row.unlock_config,
        "required_level": _minimum_level(row),
        "enabled": row.enabled,
        "sort_order": row.sort_order,
        "unlocked": unlocked,
        "equipped": equipped,
        "locked_reason": locked_reason,
    }
    if owner_count is not None:
        payload["owner_count"] = owner_count
    return payload


def _active_title(session: Session, participant: Participant) -> TitleCatalog | None:
    setting = session.get(ParticipantTitleSetting, participant.id)
    if not setting or not setting.active_title_id:
        return None
    row = session.get(TitleCatalog, setting.active_title_id)
    if not row or not row.enabled:
        return None
    ownership = session.scalar(
        select(TitleOwnership).where(
            TitleOwnership.participant_id == participant.id,
            TitleOwnership.title_id == row.title_id,
        )
    )
    return row if ownership or session.get(WardrobeGM, participant.id) is not None else None


def sync_level_titles(session: Session, participant: Participant) -> int:
    level = _level_for_participant(session, participant)
    rows = session.scalars(
        select(TitleCatalog).where(
            TitleCatalog.enabled.is_(True), TitleCatalog.unlock_method == "LEVEL"
        )
    ).all()
    granted = 0
    for row in rows:
        minimum = _minimum_level(row)
        if minimum is None or level < minimum:
            continue
        existing = session.scalar(
            select(TitleOwnership).where(
                TitleOwnership.participant_id == participant.id,
                TitleOwnership.title_id == row.title_id,
            )
        )
        if existing:
            continue
        session.add(
            TitleOwnership(
                id=uuid4(),
                participant_id=participant.id,
                title_id=row.title_id,
                unlock_source="LEVEL",
            )
        )
        granted += 1
    if granted:
        session.flush()
    return granted


def grant_title(
    session: Session,
    participant: Participant,
    title_id: str,
    *,
    source: str,
    reward_reference: str | None = None,
) -> dict:
    row = session.get(TitleCatalog, title_id)
    if not row:
        raise DomainError("TITLE_NOT_FOUND", "Title not found.", 404)
    existing = session.scalar(
        select(TitleOwnership).where(
            TitleOwnership.participant_id == participant.id,
            TitleOwnership.title_id == row.title_id,
        )
    )
    if existing:
        return {
            "status": "ALREADY_OWNED",
            "title": title_payload(row, unlocked=True, equipped=False),
        }
    session.add(
        TitleOwnership(
            id=uuid4(),
            participant_id=participant.id,
            title_id=row.title_id,
            unlock_source=source.upper(),
            reward_reference=reward_reference,
        )
    )
    session.flush()
    return {"status": "GRANTED", "title": title_payload(row, unlocked=True, equipped=False)}


def title_state(session: Session, participant: Participant) -> dict:
    sync_level_titles(session, participant)
    level = _level_for_participant(session, participant)
    owned_ids = set(
        session.scalars(
            select(TitleOwnership.title_id).where(TitleOwnership.participant_id == participant.id)
        ).all()
    )
    active = _active_title(session, participant)
    wardrobe_gm = session.get(WardrobeGM, participant.id) is not None
    rows = session.scalars(
        select(TitleCatalog).order_by(TitleCatalog.sort_order, TitleCatalog.name)
    ).all()
    catalog = []
    for row in rows:
        owned = row.title_id in owned_ids or wardrobe_gm
        unlocked, reason = _unlock_status(row, level, owned)
        catalog.append(
            title_payload(
                row,
                unlocked=unlocked,
                equipped=active is not None and active.title_id == row.title_id,
                locked_reason=reason,
            )
        )
    return {
        "active_title": (
            title_payload(active, unlocked=True, equipped=True) if active else None
        ),
        "catalog": catalog,
        "owned_count": sum(1 for row in rows if row.enabled) if wardrobe_gm else len(owned_ids),
        "level": level,
    }


def equip_title(session: Session, participant: Participant, title_id: str | None) -> dict:
    sync_level_titles(session, participant)
    if title_id:
        row = session.get(TitleCatalog, title_id)
        if not row or not row.enabled:
            raise DomainError("TITLE_NOT_AVAILABLE", "Title is not available.", 404)
        owned = session.scalar(
            select(TitleOwnership).where(
                TitleOwnership.participant_id == participant.id,
                TitleOwnership.title_id == title_id,
            )
        )
        if not owned and session.get(WardrobeGM, participant.id) is None:
            raise DomainError("TITLE_LOCKED", "Unlock or earn this title before equipping it.", 403)
    setting = session.get(ParticipantTitleSetting, participant.id)
    if not setting:
        setting = ParticipantTitleSetting(participant_id=participant.id)
        session.add(setting)
    setting.active_title_id = title_id
    session.commit()
    return title_state(session, participant)


def list_admin_titles(
    session: Session,
    *,
    query: str = "",
    family: str = "ALL",
    display_type: str = "ALL",
    active: str = "ALL",
) -> dict:
    filters = []
    if query.strip():
        text = f"%{query.strip()}%"
        filters.append(or_(TitleCatalog.title_id.ilike(text), TitleCatalog.name.ilike(text)))
    if family.upper() != "ALL":
        filters.append(func.upper(TitleCatalog.family) == family.upper())
    if display_type.upper() != "ALL":
        filters.append(TitleCatalog.display_type == display_type.upper())
    if active.upper() in {"ACTIVE", "INACTIVE"}:
        filters.append(TitleCatalog.enabled.is_(active.upper() == "ACTIVE"))
    rows = session.scalars(
        select(TitleCatalog).where(*filters).order_by(TitleCatalog.sort_order, TitleCatalog.name)
    ).all()
    items = []
    for row in rows:
        owners = session.scalar(
            select(func.count(TitleOwnership.id)).where(TitleOwnership.title_id == row.title_id)
        ) or 0
        items.append(title_payload(row, unlocked=False, equipped=False, owner_count=int(owners)))
    return {"items": items, "total": len(items)}


def _validate_title_values(values: dict, *, partial: bool = False) -> dict:
    result = dict(values)
    if not partial or "name" in result:
        result["name"] = str(result.get("name", "")).strip()
        if not result["name"]:
            raise DomainError("INVALID_TITLE", "Title name is required.")
    for field, allowed in (
        ("family", TITLE_FAMILIES),
        ("display_type", TITLE_DISPLAY_TYPES),
        ("rarity", TITLE_RARITIES),
        ("unlock_method", TITLE_UNLOCK_METHODS),
    ):
        if field in result and str(result[field]).upper() not in allowed:
            raise DomainError("INVALID_TITLE", f"Unsupported {field}.")
        if field in result:
            result[field] = str(result[field]).upper()
    if result.get("display_type") == "NAMEPLATE" and not result.get("nameplate_asset_ref"):
        raise DomainError("INVALID_TITLE", "NAMEPLATE titles require a nameplate asset.")
    return result


def create_title(session: Session, actor: dict, values: dict) -> dict:
    values = _validate_title_values(values)
    title_id = str(values.pop("title_id", "")).strip()
    if not title_id:
        raise DomainError("INVALID_TITLE", "Title ID is required.")
    if session.get(TitleCatalog, title_id):
        raise DomainError("TITLE_EXISTS", "Title ID already exists.", 409)
    row = TitleCatalog(title_id=title_id, **values)
    session.add(row)
    session.flush()
    from .admin_services import _audit

    _audit(session, actor, "title.create", "title", title_id, "SUCCESS")
    session.commit()
    return title_payload(row, unlocked=False, equipped=False, owner_count=0)


def update_title(session: Session, actor: dict, title_id: str, values: dict) -> dict:
    row = session.get(TitleCatalog, title_id)
    if not row:
        raise DomainError("TITLE_NOT_FOUND", "Title not found.", 404)
    values = _validate_title_values(values, partial=True)
    values.pop("title_id", None)
    for key, value in values.items():
        setattr(row, key, value)
    from .admin_services import _audit

    _audit(session, actor, "title.update", "title", title_id, "SUCCESS")
    session.commit()
    owners = (
        session.scalar(
            select(func.count(TitleOwnership.id)).where(TitleOwnership.title_id == title_id)
        )
        or 0
    )
    return title_payload(row, unlocked=False, equipped=False, owner_count=int(owners))


def list_title_owners(session: Session, title_id: str, query: str = "") -> list[dict]:
    filters = [TitleOwnership.title_id == title_id]
    if query.strip():
        text = f"%{query.strip()}%"
        filters.append(or_(Participant.nik.ilike(text), Participant.nickname.ilike(text)))
    rows = session.execute(
        select(TitleOwnership, Participant)
        .join(Participant, Participant.id == TitleOwnership.participant_id)
        .where(*filters)
        .order_by(Participant.nickname, Participant.nik)
        .limit(100)
    ).all()
    return [
        {
            "participant_id": str(participant.id),
            "nik": participant.nik,
            "nickname": participant.nickname,
            "unlocked_at": ownership.unlocked_at.isoformat(),
            "unlock_source": ownership.unlock_source,
            "reward_reference": ownership.reward_reference,
        }
        for ownership, participant in rows
    ]


def manual_grant_title(
    session: Session, actor: dict, title_id: str, participant_query: str
) -> dict:
    query = participant_query.strip()
    participant = session.scalar(
        select(Participant).where(
            Participant.status == "active",
            or_(Participant.nik == query, func.lower(Participant.nickname) == query.lower()),
        )
    )
    if not participant:
        raise DomainError(
            "PARTICIPANT_NOT_FOUND", "Participant NIK or nickname was not found.", 404
        )
    result = grant_title(session, participant, title_id, source="MANUAL_GRANT")
    from .admin_services import _audit

    _audit(session, actor, "title.grant", "title", title_id, result["status"])
    session.commit()
    result["participant"] = {
        "id": str(participant.id),
        "nik": participant.nik,
        "nickname": participant.nickname,
    }
    return result
