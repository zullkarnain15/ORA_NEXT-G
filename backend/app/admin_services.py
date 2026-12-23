from __future__ import annotations

import csv
import io
import zipfile
from datetime import timedelta
from xml.etree import ElementTree

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .config import Settings
from .models import (
    Activity,
    AdminCredential,
    AdminPermission,
    AdminRole,
    AdminRolePermission,
    AdminSession,
    AuditEvent,
    Division,
    Guild,
    Participant,
    ParticipantCredential,
    ParticipantMembership,
    ParticipantSession,
    StravaAthleteMapping,
)
from .security import hash_pin, hash_session_token, new_session_token, verify_pin
from .services import DomainError, stats_payload, utc_now

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "SUPER_ADMIN": {
        "dashboard.read",
        "participants.read",
        "participants.write",
        "mapping.read",
        "mapping.write",
        "activities.read",
        "quests.write",
        "events.write",
        "audit.read",
    },
    "ADMIN": {
        "dashboard.read",
        "participants.read",
        "participants.write",
        "mapping.read",
        "mapping.write",
        "activities.read",
        "quests.write",
        "events.write",
        "audit.read",
    },
    "VIEWER": {
        "dashboard.read",
        "participants.read",
        "mapping.read",
        "activities.read",
        "audit.read",
    },
}


def seed_admin_catalog(session: Session) -> None:
    for code, name in (("SUPER_ADMIN", "Super Admin"), ("ADMIN", "Admin"), ("VIEWER", "Viewer")):
        role = session.scalar(select(AdminRole).where(AdminRole.code == code))
        if not role:
            role = AdminRole(code=code, name=name, active=True)
            session.add(role)
            session.flush()
        for permission in ROLE_PERMISSIONS[code]:
            permission_row = session.scalar(
                select(AdminPermission).where(AdminPermission.code == permission)
            )
            if not permission_row:
                permission_row = AdminPermission(
                    code=permission, name=permission.replace(".", " ").title()
                )
                session.add(permission_row)
                session.flush()
            if not session.scalar(
                select(AdminRolePermission).where(
                    AdminRolePermission.role_id == role.id,
                    AdminRolePermission.permission_id == permission_row.id,
                )
            ):
                session.add(AdminRolePermission(role_id=role.id, permission_id=permission_row.id))


def admin_login(
    session: Session, username: str, password: str, settings: Settings
) -> tuple[dict, str]:
    account = session.scalar(
        select(AdminCredential).where(
            func.lower(AdminCredential.username) == username.strip().lower(),
            AdminCredential.active.is_(True),
        )
    )
    role = session.get(AdminRole, account.role_id) if account else None
    if (
        not account
        or not role
        or not role.active
        or not verify_pin(password, account.credential_hash)
    ):
        raise DomainError(
            "INVALID_ADMIN_CREDENTIALS", "Admin username or password is invalid.", 401
        )
    token = new_session_token()
    now = utc_now()
    session.add(
        AdminSession(
            role_id=role.id,
            actor_key=account.username,
            token_hash=hash_session_token(token),
            issued_at=now,
            expires_at=now + timedelta(seconds=settings.admin_session_ttl_seconds),
        )
    )
    session.commit()
    return {
        "actor": account.username,
        "role": role.code,
        "expires_in_seconds": settings.admin_session_ttl_seconds,
    }, token


def current_admin(session: Session, token: str | None) -> dict:
    if not token:
        raise DomainError("ADMIN_UNAUTHORIZED", "Admin session token wajib diisi.", 401)
    record = session.scalar(
        select(AdminSession).where(AdminSession.token_hash == hash_session_token(token))
    )
    if not record or record.revoked_at or record.expires_at <= utc_now():
        raise DomainError("ADMIN_SESSION_EXPIRED", "Admin session has expired.", 401)
    role = session.get(AdminRole, record.role_id)
    if not role or not role.active:
        raise DomainError("ADMIN_ROLE_INACTIVE", "Admin role is inactive.", 403)
    return {
        "session": record,
        "actor": record.actor_key,
        "role": role.code,
        "permissions": ROLE_PERMISSIONS.get(role.code, set()),
    }


def require_permission(session: Session, token: str | None, permission: str) -> dict:
    principal = current_admin(session, token)
    if permission not in principal["permissions"]:
        raise DomainError("ADMIN_FORBIDDEN", "Admin role does not have this permission.", 403)
    return principal


def admin_logout(session: Session, token: str | None) -> None:
    if token:
        record = session.scalar(
            select(AdminSession).where(AdminSession.token_hash == hash_session_token(token))
        )
        if record and not record.revoked_at:
            record.revoked_at = utc_now()
            session.commit()


def _masked_nik(nik: str) -> str:
    return f"{nik[:2]}{'*' * max(0, len(nik) - 4)}{nik[-2:]}" if len(nik) > 4 else "****"


def participant_summary(session: Session, participant: Participant) -> dict:
    membership = session.scalar(
        select(ParticipantMembership).where(
            ParticipantMembership.participant_id == participant.id,
            ParticipantMembership.current.is_(True),
        )
    )
    guild = session.get(Guild, membership.guild_id) if membership else None
    division = session.get(Division, membership.division_id) if membership else None
    stats = stats_payload(session, participant)
    return {
        "participant_id": str(participant.public_id),
        "id": str(participant.id),
        "nik_masked": _masked_nik(participant.nik),
        "nickname": participant.nickname,
        "status": participant.status.upper(),
        "guild": guild.display_name or guild.name if guild else None,
        "guild_id": str(guild.id) if guild else None,
        "division": division.name if division else None,
        "current_level": stats["current_level"],
        "total_xp": stats["total_xp"],
        "total_distance_km": stats["total_distance_km"],
        "total_activities": stats["total_activities"],
    }


def admin_dashboard(session: Session) -> dict:
    active = (
        session.scalar(
            select(func.count(Participant.id)).where(func.lower(Participant.status) == "active")
        )
        or 0
    )
    activities, distance = session.execute(
        select(func.count(Activity.id), func.coalesce(func.sum(Activity.distance_km), 0)).where(
            Activity.status == "accepted"
        )
    ).one()
    guilds = (
        session.scalar(select(func.count(Guild.id)).where(func.lower(Guild.status) == "active"))
        or 0
    )
    return {
        "active_participants": int(active),
        "total_activities": int(activities or 0),
        "total_distance_km": float(distance or 0),
        "guild_count": int(guilds),
        "generated_at": utc_now().isoformat(),
    }


def list_participants(
    session: Session, query: str = "", status: str | None = None, limit: int = 50
) -> dict:
    statement = (
        select(Participant)
        .order_by(Participant.nickname, Participant.nik)
        .limit(min(max(limit, 1), 100))
    )
    if query.strip():
        pattern = f"%{query.strip()}%"
        statement = statement.where(
            or_(Participant.nik.ilike(pattern), Participant.nickname.ilike(pattern))
        )
    if status:
        statement = statement.where(func.lower(Participant.status) == status.lower())
    rows = session.scalars(statement).all()
    return {"items": [participant_summary(session, item) for item in rows], "count": len(rows)}


def create_participant(
    session: Session, principal: dict, nik: str, nickname: str, pin: str
) -> dict:
    normalized_nik = nik.strip()
    normalized_nickname = nickname.strip().upper()
    if not normalized_nik or session.scalar(
        select(Participant).where(Participant.nik == normalized_nik)
    ):
        raise DomainError("NIK_ALREADY_EXISTS", "NIK is missing or already exists.", 409)
    if not normalized_nickname or len(normalized_nickname) > 8 or not normalized_nickname.isalnum():
        raise DomainError("INVALID_NICKNAME", "Nickname must be 1-8 letters or numbers.")
    if len(pin) < 4 or len(pin) > 128:
        raise DomainError("INVALID_PIN", "PIN must contain 4 to 128 characters.")
    participant = Participant(nik=normalized_nik, nickname=normalized_nickname, status="active")
    session.add(participant)
    session.flush()
    now = utc_now()
    session.add(
        ParticipantCredential(
            participant_id=participant.id,
            credential_hash=hash_pin(pin),
            algorithm="scrypt",
            changed_at=now,
            created_at=now,
        )
    )
    result = participant_summary(session, participant)
    _audit(
        session,
        principal,
        "participant.create",
        "participant",
        str(participant.public_id),
        "SUCCESS",
        {"nik_masked": _masked_nik(normalized_nik)},
        participant.id,
    )
    session.commit()
    return result


def list_guilds(session: Session) -> list[dict]:
    return [
        {
            "id": str(row.id),
            "name": row.name,
            "display_name": row.display_name,
            "status": row.status,
        }
        for row in session.scalars(select(Guild).order_by(Guild.sort_order, Guild.name)).all()
    ]


def _audit(
    session: Session,
    principal: dict,
    action: str,
    entity_type: str,
    entity_id: str | None,
    result: str,
    metadata: dict | None = None,
    participant_id=None,
) -> None:
    session.add(
        AuditEvent(
            admin_session_id=principal["session"].id,
            participant_id=participant_id,
            actor_type="admin",
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            result=result,
            metadata_json=metadata,
            occurred_at=utc_now(),
        )
    )


def update_participant(
    session: Session, principal: dict, participant_id: str, payload: dict
) -> dict:
    participant = session.scalar(
        select(Participant).where(Participant.public_id == participant_id)
    ) or session.get(Participant, participant_id)
    if not participant:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)
    before = participant_summary(session, participant)
    if "nickname" in payload and payload["nickname"] is not None:
        value = str(payload["nickname"]).strip().upper()
        if not value or len(value) > 8 or not value.isalnum():
            raise DomainError("INVALID_NICKNAME", "Nickname must be 1–8 letters or numbers.")
        participant.nickname = value
    if "status" in payload:
        status = str(payload["status"]).lower()
        if status not in {"active", "inactive", "suspended"}:
            raise DomainError("INVALID_PARTICIPANT_STATUS", "Unsupported participant status.")
        was_active = participant.status.lower() == "active"
        participant.status = status
        if was_active and status != "active":
            session.query(ParticipantSession).filter(
                ParticipantSession.participant_id == participant.id,
                ParticipantSession.revoked_at.is_(None),
            ).update({ParticipantSession.revoked_at: utc_now()}, synchronize_session=False)
    if payload.get("guild_id"):
        guild = session.get(Guild, payload["guild_id"])
        if not guild:
            raise DomainError("GUILD_NOT_FOUND", "Guild not found.", 404)
        membership = session.scalar(
            select(ParticipantMembership).where(
                ParticipantMembership.participant_id == participant.id,
                ParticipantMembership.current.is_(True),
            )
        )
        division = (
            session.get(Division, membership.division_id)
            if membership
            else session.scalar(
                select(Division).where(Division.active.is_(True)).order_by(Division.code)
            )
        )
        if not division:
            raise DomainError(
                "DIVISION_REQUIRED", "A division is required for guild assignment.", 409
            )
        if membership:
            membership.current = False
            membership.valid_to = utc_now()
        session.add(
            ParticipantMembership(
                participant_id=participant.id,
                division_id=division.id,
                guild_id=guild.id,
                valid_from=utc_now(),
                current=True,
            )
        )
    after = participant_summary(session, participant)
    _audit(
        session,
        principal,
        "participant.update",
        "participant",
        str(participant.public_id),
        "SUCCESS",
        {"before": before, "after": after},
        participant.id,
    )
    session.commit()
    return after


def _xlsx_rows(content: bytes) -> list[list[str]]:
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in archive.namelist():
            root = ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))
            shared = ["".join(node.itertext()) for node in root]
        sheet_name = "xl/worksheets/sheet1.xml"
        root = ElementTree.fromstring(archive.read(sheet_name))
        rows: list[list[str]] = []
        for row in root.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}row"):
            values: list[str] = []
            for cell in row.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}c"):
                value = next(
                    iter(cell.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}v")),
                    None,
                )
                raw = value.text if value is not None else ""
                if cell.attrib.get("t") == "s" and raw.isdigit() and int(raw) < len(shared):
                    raw = shared[int(raw)]
                values.append(raw)
            rows.append(values)
        return rows


def import_rows(filename: str, content: str) -> list[dict[str, str]]:
    if filename.lower().endswith(".xlsx"):
        import base64

        rows = _xlsx_rows(base64.b64decode(content))
    else:
        rows = list(csv.reader(io.StringIO(content)))
    if not rows:
        raise DomainError("IMPORT_EMPTY", "Import file has no rows.")
    headers = [str(value).strip().lower() for value in rows[0]]
    required = {"nik", "nickname"}
    if not required.issubset(headers):
        raise DomainError("IMPORT_HEADERS_INVALID", "Import requires nik and nickname columns.")
    return [
        dict(zip(headers, [str(value).strip() for value in row], strict=False))
        for row in rows[1:]
        if any(str(value).strip() for value in row)
    ]


def preview_import(session: Session, filename: str, content: str) -> dict:
    rows = import_rows(filename, content)
    seen: set[str] = set()
    valid: list[dict] = []
    errors: list[dict] = []
    for index, row in enumerate(rows, start=2):
        nik = row.get("nik", "")
        nickname = row.get("nickname", "").upper()
        reasons: list[str] = []
        if (
            not nik
            or nik in seen
            or session.scalar(select(Participant).where(Participant.nik == nik))
        ):
            reasons.append("NIK_MISSING_OR_DUPLICATE")
        if not nickname or len(nickname) > 8 or not nickname.isalnum():
            reasons.append("NICKNAME_INVALID")
        seen.add(nik)
        normalized = {
            "nik": nik,
            "nickname": nickname,
            "status": row.get("status", "active").lower(),
        }
        if reasons:
            errors.append({"row": index, "reasons": reasons, "values": normalized})
        else:
            valid.append(normalized)
    return {
        "valid_rows": valid,
        "valid_count": len(valid),
        "errors": errors,
        "error_count": len(errors),
    }


def commit_import(session: Session, principal: dict, preview: dict) -> dict:
    created = []
    for row in preview["valid_rows"]:
        participant = Participant(
            nik=row["nik"],
            nickname=row["nickname"],
            status=row["status"]
            if row["status"] in {"active", "inactive", "suspended"}
            else "active",
        )
        session.add(participant)
        session.flush()
        created.append(participant.public_id)
        _audit(
            session,
            principal,
            "participant.import",
            "participant",
            str(participant.public_id),
            "SUCCESS",
            {"nik_masked": _masked_nik(participant.nik)},
            participant.id,
        )
    session.commit()
    return {
        "created_count": len(created),
        "participant_ids": [str(value) for value in created],
        "errors": preview["errors"],
    }


def list_mappings(session: Session) -> list[dict]:
    rows = session.scalars(
        select(StravaAthleteMapping).order_by(StravaAthleteMapping.athlete_id)
    ).all()
    return [
        {
            "id": str(row.id),
            "athlete_id": row.athlete_id,
            "participant": participant_summary(
                session, session.get(Participant, row.participant_id)
            ),
            "active": row.active,
            "mapped_by": row.mapped_by,
        }
        for row in rows
    ]


def map_athlete(
    session: Session,
    principal: dict,
    athlete_id: str,
    participant_public_id: str,
    idempotency_key: str,
    confirmed: bool,
) -> dict:
    if not confirmed or not idempotency_key.strip() or not athlete_id.isdigit():
        raise DomainError(
            "MAPPING_CONFIRMATION_REQUIRED",
            "Numeric athlete ID, confirmation, and idempotency key are required.",
        )
    participant = session.scalar(
        select(Participant).where(Participant.public_id == participant_public_id)
    )
    if not participant:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)
    existing = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.athlete_id == athlete_id, StravaAthleteMapping.active.is_(True)
        )
    )
    if existing and existing.participant_id != participant.id:
        _audit(session, principal, "mapping.create", "strava_athlete", athlete_id, "CONFLICT")
        session.commit()
        return {"status": "CONFLICT"}
    if existing:
        return {"status": "ALREADY_MAPPED", "mapping_id": str(existing.id)}
    participant_mapping = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.participant_id == participant.id,
            StravaAthleteMapping.active.is_(True),
        )
    )
    if participant_mapping:
        raise DomainError(
            "MAPPING_PARTICIPANT_CONFLICT", "Participant is already mapped to another athlete.", 409
        )
    mapping = StravaAthleteMapping(
        athlete_id=athlete_id,
        participant_id=participant.id,
        active=True,
        mapped_by=principal["actor"],
    )
    session.add(mapping)
    session.flush()
    _audit(
        session,
        principal,
        "mapping.create",
        "strava_athlete",
        athlete_id,
        "SUCCESS",
        {"participant_id": str(participant.public_id)},
    )
    session.commit()
    return {"status": "MAPPED", "mapping_id": str(mapping.id)}
