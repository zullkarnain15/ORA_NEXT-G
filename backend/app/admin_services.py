from __future__ import annotations

import csv
import io
import zipfile
from datetime import timedelta
from uuid import uuid4
from xml.etree import ElementTree

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import Settings
from .models import (
    Activity,
    ActivityDuplicateRelation,
    ActivityGPSPoint,
    ActivityImportSubmission,
    ActivitySyncAttempt,
    AdminCredential,
    AdminPermission,
    AdminRole,
    AdminRolePermission,
    AdminSession,
    AttendanceRecord,
    AuditEvent,
    AuraOwnership,
    CharacterOwnership,
    CharacterSetting,
    Division,
    Guild,
    Participant,
    ParticipantCredential,
    ParticipantMembership,
    ParticipantSession,
    ParticipantTitleSetting,
    QuestClaim,
    RewardTransaction,
    SeasonParticipantStat,
    StravaAccountVerification,
    StravaAthlete,
    StravaAthleteMapping,
    StravaPendingActivity,
    StreakFact,
    TitleOwnership,
    WardrobeGM,
    XPBalance,
    XPLedger,
)
from .security import hash_pin, hash_session_token, new_session_token, verify_pin
from .services import DomainError, _active_level, normalize_nickname, stats_payload, utc_now

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "SUPER_ADMIN": {
        "dashboard.read",
        "participants.read",
        "participants.write",
        "mapping.read",
        "mapping.write",
        "strava.read",
        "strava.sync",
        "strava.retry",
        "strava.scheduler",
        "activities.read",
        "activities.write",
        "quests.write",
        "events.write",
        "admin.users.read",
        "admin.users.write",
        "levels.write",
        "config.write",
        "character.read",
        "character.write",
        "aura.read",
        "aura.write",
        "title.read",
        "title.write",
        "attendance.write",
        "attendance.read",
        "xp.adjust",
        "audit.read",
    },
    "ADMIN": {
        "dashboard.read",
        "participants.read",
        "participants.write",
        "mapping.read",
        "mapping.write",
        "strava.read",
        "strava.sync",
        "strava.retry",
        "activities.read",
        "activities.write",
        "quests.write",
        "events.write",
        "attendance.write",
        "attendance.read",
        "character.read",
        "character.write",
        "aura.read",
        "aura.write",
        "title.read",
        "title.write",
        "audit.read",
    },
    "VIEWER": {
        "dashboard.read",
        "participants.read",
        "mapping.read",
        "strava.read",
        "activities.read",
        "attendance.read",
        "character.read",
        "title.read",
        "aura.read",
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
    account.last_login_at = now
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
        "permissions": sorted(ROLE_PERMISSIONS.get(role.code, set())),
        "expires_in_seconds": settings.admin_session_ttl_seconds,
        "must_change_password": account.must_change_password,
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
    account = session.scalar(
        select(AdminCredential).where(AdminCredential.username == record.actor_key)
    )
    if not role or not role.active:
        raise DomainError("ADMIN_ROLE_INACTIVE", "Admin role is inactive.", 403)
    return {
        "session": record,
        "actor": record.actor_key,
        "role": role.code,
        "permissions": ROLE_PERMISSIONS.get(role.code, set()),
        "must_change_password": bool(account and account.must_change_password),
        "credential": account,
    }


def require_permission(session: Session, token: str | None, permission: str) -> dict:
    principal = current_admin(session, token)
    if principal["must_change_password"] and permission != "admin.password.change":
        raise DomainError(
            "ADMIN_PASSWORD_CHANGE_REQUIRED",
            "Change the temporary admin password before continuing.",
            403,
        )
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


def change_admin_password(
    session: Session, principal: dict, current_password: str, new_password: str
) -> None:
    account = principal.get("credential")
    if not account or not verify_pin(current_password, account.credential_hash):
        raise DomainError("INVALID_ADMIN_PASSWORD", "Current admin password is invalid.", 400)
    if len(new_password) < 8 or len(new_password) > 128:
        raise DomainError("INVALID_ADMIN_PASSWORD", "Password must contain 8 to 128 characters.")
    account.credential_hash = hash_pin(new_password)
    account.must_change_password = False
    _audit(session, principal, "admin.password.change", "admin", str(account.id), "SUCCESS")
    session.commit()


def list_admin_users(session: Session) -> list[dict]:
    rows = session.execute(
        select(AdminCredential, AdminRole)
        .join(AdminRole, AdminRole.id == AdminCredential.role_id)
        .order_by(AdminCredential.username)
    ).all()
    return [
        {
            "id": str(account.id),
            "username": account.username,
            "role": role.code,
            "active": account.active,
            "must_change_password": account.must_change_password,
            "last_login_at": account.last_login_at.isoformat() if account.last_login_at else None,
        }
        for account, role in rows
    ]


def create_admin_user(
    session: Session,
    principal: dict,
    username: str,
    password: str,
    role_code: str,
) -> dict:
    username = username.strip()
    role_code = role_code.strip().upper()
    if not username or len(username) > 120 or not password:
        raise DomainError("INVALID_ADMIN_USER", "Username and temporary password are required.")
    if len(password) < 8 or len(password) > 128:
        raise DomainError("INVALID_ADMIN_PASSWORD", "Password must contain 8 to 128 characters.")
    role = session.scalar(
        select(AdminRole).where(AdminRole.code == role_code, AdminRole.active.is_(True))
    )
    if not role:
        raise DomainError("INVALID_ADMIN_ROLE", "Unsupported or inactive admin role.")
    if session.scalar(
        select(AdminCredential).where(func.lower(AdminCredential.username) == username.lower())
    ):
        raise DomainError("ADMIN_USERNAME_EXISTS", "Admin username already exists.", 409)
    account = AdminCredential(
        username=username,
        credential_hash=hash_pin(password),
        role_id=role.id,
        active=True,
        must_change_password=True,
    )
    session.add(account)
    session.flush()
    _audit(
        session,
        principal,
        "admin.create",
        "admin",
        str(account.id),
        "SUCCESS",
        {"username": username, "role": role_code},
    )
    session.commit()
    return {"id": str(account.id), "username": username, "role": role_code, "active": True}


def update_admin_user(session: Session, principal: dict, account_id: str, payload: dict) -> dict:
    account = session.get(AdminCredential, account_id)
    if not account:
        raise DomainError("ADMIN_NOT_FOUND", "Admin user not found.", 404)
    role_code = str(payload.get("role", "")).strip().upper() if payload.get("role") else None
    role = (
        session.scalar(
            select(AdminRole).where(AdminRole.code == role_code, AdminRole.active.is_(True))
        )
        if role_code
        else session.get(AdminRole, account.role_id)
    )
    if not role:
        raise DomainError("INVALID_ADMIN_ROLE", "Unsupported or inactive admin role.")
    old_role = session.get(AdminRole, account.role_id)
    is_last_super = (
        old_role
        and old_role.code == "SUPER_ADMIN"
        and (not account.active or role.code != "SUPER_ADMIN")
    )
    if is_last_super:
        count = (
            session.scalar(
                select(func.count(AdminCredential.id))
                .join(AdminRole, AdminRole.id == AdminCredential.role_id)
                .where(AdminCredential.active.is_(True), AdminRole.code == "SUPER_ADMIN")
            )
            or 0
        )
        if count <= 1:
            raise DomainError(
                "LAST_SUPER_ADMIN",
                "The last active SUPER_ADMIN cannot be disabled or demoted.",
                409,
            )
    if role_code:
        account.role_id = role.id
    if "active" in payload:
        account.active = bool(payload["active"])
    if payload.get("password"):
        password = str(payload["password"])
        if len(password) < 8 or len(password) > 128:
            raise DomainError(
                "INVALID_ADMIN_PASSWORD", "Password must contain 8 to 128 characters."
            )
        account.credential_hash = hash_pin(password)
        account.must_change_password = True
    if not account.active or role_code:
        session.query(AdminSession).where(
            AdminSession.actor_key == account.username, AdminSession.revoked_at.is_(None)
        ).update({AdminSession.revoked_at: utc_now()}, synchronize_session=False)
    _audit(
        session,
        principal,
        "admin.update",
        "admin",
        str(account.id),
        "SUCCESS",
        {"username": account.username, "role": role.code, "active": account.active},
    )
    session.commit()
    return {
        "id": str(account.id),
        "username": account.username,
        "role": role.code,
        "active": account.active,
    }


def _masked_nik(nik: str) -> str:
    return f"{nik[:2]}{'*' * max(0, len(nik) - 4)}{nik[-2:]}" if len(nik) > 4 else "****"


def participant_summary(
    session: Session, participant: Participant, include_nik: bool = False
) -> dict:
    membership = session.scalar(
        select(ParticipantMembership).where(
            ParticipantMembership.participant_id == participant.id,
            ParticipantMembership.current.is_(True),
        )
    )
    guild = session.get(Guild, membership.guild_id) if membership else None
    division = session.get(Division, membership.division_id) if membership else None
    stats = stats_payload(session, participant)
    result = {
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
    if include_nik:
        result["nik"] = participant.nik
    return result


def admin_dashboard(session: Session, start_at=None, end_at=None) -> dict:
    active = (
        session.scalar(
            select(func.count(Participant.id)).where(func.lower(Participant.status) == "active")
        )
        or 0
    )
    activity_filters = [Activity.status == "accepted"]
    if start_at:
        activity_filters.append(Activity.started_at >= start_at)
    if end_at:
        activity_filters.append(Activity.started_at <= end_at)
    activities, distance = session.execute(
        select(func.count(Activity.id), func.coalesce(func.sum(Activity.distance_km), 0)).where(
            *activity_filters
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
    session: Session,
    query: str = "",
    status: str | None = None,
    limit: int = 50,
    include_nik: bool = False,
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
    return {
        "items": [participant_summary(session, item, include_nik) for item in rows],
        "count": len(rows),
    }


def create_participant(
    session: Session, principal: dict, nik: str, nickname: str, pin: str
) -> dict:
    normalized_nik = nik.strip()
    if not normalized_nik or session.scalar(
        select(Participant).where(Participant.nik == normalized_nik)
    ):
        raise DomainError("NIK_ALREADY_EXISTS", "NIK is missing or already exists.", 409)
    normalized_nickname = normalize_nickname(nickname, session)
    if session.scalar(
        select(Participant).where(func.lower(Participant.nickname) == normalized_nickname.lower())
    ):
        raise DomainError("NICKNAME_TAKEN", "Nickname already belongs to another participant.", 409)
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
    result = participant_summary(session, participant, principal["role"] != "VIEWER")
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
    result = []
    for row in session.scalars(select(Guild).order_by(Guild.sort_order, Guild.name)).all():
        member_ids = select(ParticipantMembership.participant_id).where(
            ParticipantMembership.guild_id == row.id, ParticipantMembership.current.is_(True)
        )
        member_count = session.scalar(select(func.count()).select_from(member_ids.subquery())) or 0
        membership_history_count = (
            session.scalar(
                select(func.count())
                .select_from(ParticipantMembership)
                .where(ParticipantMembership.guild_id == row.id)
            )
            or 0
        )
        total_xp = (
            session.scalar(
                select(func.coalesce(func.sum(XPBalance.total_xp), 0)).where(
                    XPBalance.participant_id.in_(member_ids)
                )
            )
            or 0
        )
        total_distance = (
            session.scalar(
                select(func.coalesce(func.sum(Activity.distance_km), 0)).where(
                    Activity.participant_id.in_(member_ids), Activity.status == "accepted"
                )
            )
            or 0
        )
        result.append(
            {
                "id": str(row.id),
                "name": row.name,
                "display_name": row.display_name,
                "description": row.description,
                "status": row.status,
                "sort_order": row.sort_order,
                "member_count": int(member_count),
                "membership_history_count": int(membership_history_count),
                "total_xp": int(total_xp),
                "total_distance_km": float(total_distance),
            }
        )
    return result


def update_guild(session: Session, principal: dict, guild_id: str, payload: dict) -> dict:
    guild = session.get(Guild, guild_id)
    if not guild:
        raise DomainError("GUILD_NOT_FOUND", "Guild not found.", 404)
    for field in ("name", "display_name", "description"):
        if field in payload and payload[field] is not None:
            value = str(payload[field]).strip()
            if field == "name" and not value:
                raise DomainError("INVALID_GUILD", "Guild name is required.")
            setattr(guild, field, value)
    if payload.get("sort_order") is not None:
        guild.sort_order = int(payload["sort_order"])
    if payload.get("status") is not None:
        status = str(payload["status"]).lower()
        if status not in {"active", "inactive"}:
            raise DomainError("INVALID_GUILD_STATUS", "Unsupported guild status.")
        guild.status = status
    _audit(session, principal, "guild.update", "guild", str(guild.id), "SUCCESS")
    session.commit()
    return next(item for item in list_guilds(session) if item["id"] == str(guild.id))


def resolve_participant(
    session: Session, participant_id: str | None = None, participant_nik: str | None = None
) -> Participant:
    nik = (participant_nik or "").strip()
    identifier = (participant_id or "").strip()
    participant = session.scalar(select(Participant).where(Participant.nik == nik)) if nik else None
    if not participant and identifier:
        participant = session.scalar(
            select(Participant).where(Participant.public_id == identifier)
        ) or session.get(Participant, identifier)
    if not participant:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)
    return participant


def adjust_xp(
    session: Session,
    principal: dict,
    participant_id: str | None,
    delta: int,
    reason: str,
    participant_nik: str | None = None,
) -> dict:
    participant = resolve_participant(session, participant_id, participant_nik)
    reason = reason.strip()
    if not reason or delta == 0:
        raise DomainError("INVALID_XP_ADJUSTMENT", "A non-zero XP change and reason are required.")
    balance = session.scalar(
        select(XPBalance).where(XPBalance.participant_id == participant.id).with_for_update()
    )
    if balance is None:
        balance = XPBalance(participant_id=participant.id, total_xp=0, current_level=1)
        session.add(balance)
        session.flush()
    resulting_xp = balance.total_xp + delta
    if resulting_xp < 0:
        raise DomainError("XP_BALANCE_NEGATIVE", "XP adjustment cannot make the balance negative.")
    return {
        "participant_id": str(participant.public_id),
        "previous_xp": balance.total_xp,
        "resulting_xp": resulting_xp,
        "resulting_level": _active_level(session, resulting_xp).level,
        "reason": reason,
    }


def commit_xp_adjustment(
    session: Session,
    principal: dict,
    participant_id: str | None,
    delta: int,
    reason: str,
    participant_nik: str | None = None,
    idempotency_key: str | None = None,
) -> dict:
    participant = resolve_participant(session, participant_id, participant_nik)
    business_key = (
        f"admin-xp-adjustment:{idempotency_key.strip()}"
        if idempotency_key and idempotency_key.strip()
        else f"admin-xp-adjustment:{uuid4()}"
    )
    balance = session.scalar(
        select(XPBalance).where(XPBalance.participant_id == participant.id).with_for_update()
    )
    existing = session.scalar(select(XPLedger).where(XPLedger.business_key == business_key))
    if existing:
        resulting_xp = balance.total_xp if balance else 0
        return {
            "status": "DUPLICATE",
            "participant_id": str(participant.public_id),
            "previous_xp": resulting_xp - existing.xp_delta,
            "resulting_xp": resulting_xp,
            "resulting_level": balance.current_level if balance else 1,
            "delta": existing.xp_delta,
            "reason": (existing.metadata_json or {}).get("reason", ""),
        }
    preview = adjust_xp(
        session, principal, str(participant.public_id), delta, reason, participant.nik
    )
    if balance is None:
        balance = session.scalar(
            select(XPBalance).where(XPBalance.participant_id == participant.id).with_for_update()
        )
    now = utc_now()
    session.add(
        XPLedger(
            participant_id=participant.id,
            entry_type="ADMIN_ADJUSTMENT",
            source_entity="admin",
            source_id=business_key,
            business_key=business_key,
            xp_delta=delta,
            rule_version="admin-approved-v1",
            occurred_at=now,
            created_by=principal["actor"],
            metadata_json={"reason": reason.strip()},
        )
    )
    from .season_services import add_season_xp

    add_season_xp(session, participant, delta, now)
    balance.total_xp = preview["resulting_xp"]
    balance.current_level = preview["resulting_level"]
    balance.recalculated_at = now
    _audit(
        session,
        principal,
        "xp.adjust",
        "participant",
        str(participant.public_id),
        "SUCCESS",
        {"delta": delta, "reason": reason.strip()},
    )
    session.commit()
    return preview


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
    include_nik = principal["role"] != "VIEWER"
    before = participant_summary(session, participant, include_nik)
    if "nickname" in payload and payload["nickname"] is not None:
        value = normalize_nickname(str(payload["nickname"]), session)
        existing = session.scalar(
            select(Participant).where(
                func.lower(Participant.nickname) == value.lower(),
                Participant.id != participant.id,
            )
        )
        if existing:
            raise DomainError(
                "NICKNAME_TAKEN", "Nickname already belongs to another participant.", 409
            )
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
        division = session.scalar(
            select(Division)
            .join(ParticipantMembership, ParticipantMembership.division_id == Division.id)
            .where(ParticipantMembership.guild_id == guild.id)
            .order_by(ParticipantMembership.valid_from.desc())
        )
        if not division:
            division = Division(
                code=f"GUILD-{guild.id.hex[:12].upper()}",
                name=guild.display_name or guild.name,
                active=True,
            )
            session.add(division)
            session.flush()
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
    elif payload.get("clear_guild"):
        membership = session.scalar(
            select(ParticipantMembership).where(
                ParticipantMembership.participant_id == participant.id,
                ParticipantMembership.current.is_(True),
            )
        )
        if membership:
            membership.current = False
            membership.valid_to = utc_now()
    session.flush()
    after = participant_summary(session, participant, include_nik)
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


def reset_participant_pin(
    session: Session, principal: dict, participant_id: str, new_pin: str
) -> dict:
    participant = session.scalar(
        select(Participant).where(Participant.public_id == participant_id)
    ) or session.get(Participant, participant_id)
    if not participant:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)
    normalized_pin = new_pin.strip()
    if not normalized_pin.isascii() or not normalized_pin.isdigit() or len(normalized_pin) != 4:
        raise DomainError("INVALID_PIN", "PIN must contain exactly 4 digits.")
    credential = session.scalar(
        select(ParticipantCredential).where(ParticipantCredential.participant_id == participant.id)
    )
    now = utc_now()
    if credential:
        credential.credential_hash = hash_pin(normalized_pin)
        credential.algorithm = "scrypt"
        credential.changed_at = now
    else:
        session.add(
            ParticipantCredential(
                participant_id=participant.id,
                credential_hash=hash_pin(normalized_pin),
                algorithm="scrypt",
                changed_at=now,
                created_at=now,
            )
        )
    revoked = (
        session.query(ParticipantSession)
        .filter(
            ParticipantSession.participant_id == participant.id,
            ParticipantSession.revoked_at.is_(None),
        )
        .update({ParticipantSession.revoked_at: now}, synchronize_session=False)
    )
    _audit(
        session,
        principal,
        "participant.pin.reset",
        "participant",
        str(participant.public_id),
        "SUCCESS",
        {"sessions_revoked": revoked},
        participant.id,
    )
    session.commit()
    return {
        "participant": participant_summary(session, participant, principal["role"] != "VIEWER"),
        "sessions_revoked": revoked,
    }


def archive_participant(session: Session, principal: dict, participant_id: str) -> dict:
    participant = session.scalar(
        select(Participant).where(Participant.public_id == participant_id)
    ) or session.get(Participant, participant_id)
    if not participant:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)
    participant.status = "inactive"
    now = utc_now()
    revoked = (
        session.query(ParticipantSession)
        .filter(
            ParticipantSession.participant_id == participant.id,
            ParticipantSession.revoked_at.is_(None),
        )
        .update({ParticipantSession.revoked_at: now}, synchronize_session=False)
    )
    _audit(
        session,
        principal,
        "participant.archive",
        "participant",
        str(participant.public_id),
        "SUCCESS",
        {"sessions_revoked": revoked},
        participant.id,
    )
    session.commit()
    return {"archived": True, "status": participant.status.upper(), "sessions_revoked": revoked}


def delete_participant_permanently(
    session: Session, principal: dict, participant_id: str
) -> dict:
    if principal["role"] != "SUPER_ADMIN":
        raise DomainError(
            "PARTICIPANT_DELETE_FORBIDDEN",
            "Permanent participant deletion requires SUPER_ADMIN.",
            403,
        )
    participant = session.scalar(
        select(Participant)
        .where(Participant.public_id == participant_id)
        .with_for_update()
    ) or session.get(Participant, participant_id)
    if not participant:
        raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)

    participant_id_value = participant.id
    activity_ids = list(
        session.scalars(
            select(Activity.id).where(Activity.participant_id == participant_id_value)
        ).all()
    )
    deleted_counts: dict[str, int] = {}

    def remove(model, condition) -> None:
        result = session.execute(delete(model).where(condition))
        deleted_counts[model.__tablename__] = int(result.rowcount or 0)

    if activity_ids:
        remove(
            ActivityGPSPoint,
            ActivityGPSPoint.activity_id.in_(activity_ids),
        )
        remove(
            ActivitySyncAttempt,
            ActivitySyncAttempt.activity_id.in_(activity_ids),
        )
        remove(
            ActivityDuplicateRelation,
            or_(
                ActivityDuplicateRelation.duplicate_activity_id.in_(activity_ids),
                ActivityDuplicateRelation.canonical_activity_id.in_(activity_ids),
            ),
        )
    remove(
        ActivityImportSubmission,
        or_(
            ActivityImportSubmission.participant_id == participant_id_value,
            ActivityImportSubmission.imported_activity_id.in_(activity_ids)
            if activity_ids
            else ActivityImportSubmission.id.is_(None),
        ),
    )
    if activity_ids:
        remove(Activity, Activity.id.in_(activity_ids))
    else:
        deleted_counts[Activity.__tablename__] = 0

    participant_models = (
        ParticipantCredential,
        WardrobeGM,
        ParticipantSession,
        ParticipantMembership,
        QuestClaim,
        SeasonParticipantStat,
        XPLedger,
        XPBalance,
        StreakFact,
        AttendanceRecord,
        RewardTransaction,
        StravaAthleteMapping,
        StravaAccountVerification,
        TitleOwnership,
        ParticipantTitleSetting,
        AuraOwnership,
        CharacterOwnership,
        CharacterSetting,
    )
    for model in participant_models:
        remove(model, model.participant_id == participant_id_value)

    audit_unlinked = session.execute(
        update(AuditEvent)
        .where(AuditEvent.participant_id == participant_id_value)
        .values(participant_id=None)
    )
    deleted_counts["audit_events_unlinked"] = int(audit_unlinked.rowcount or 0)
    nik_masked = _masked_nik(participant.nik)
    public_id = str(participant.public_id)
    _audit(
        session,
        principal,
        "participant.delete",
        "participant",
        public_id,
        "SUCCESS",
        {"nik_masked": nik_masked, "deleted_counts": deleted_counts},
        None,
    )
    session.delete(participant)
    deleted_counts[Participant.__tablename__] = 1
    session.commit()
    return {
        "deleted": True,
        "participant_id": public_id,
        "nik_masked": nik_masked,
        "deleted_counts": deleted_counts,
    }


def register_strava_athlete(
    session: Session, principal: dict, athlete_id: str, athlete_name: str
) -> dict:
    normalized_id = athlete_id.strip()
    normalized_name = athlete_name.strip()
    if (
        not normalized_id
        or not normalized_id.isascii()
        or not normalized_id.isdigit()
        or len(normalized_id) > 32
    ):
        raise DomainError("INVALID_ATHLETE_ID", "Strava Athlete ID must be a valid numeric ID.")
    if not normalized_name or len(normalized_name) > 160:
        raise DomainError("INVALID_ATHLETE_NAME", "Athlete name is required.")
    if session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == normalized_id)):
        raise DomainError("ATHLETE_ALREADY_EXISTS", "Strava Athlete ID already exists.", 409)
    athlete = StravaAthlete(
        athlete_id=normalized_id,
        athlete_name=normalized_name,
        discovered_activity_count=0,
        last_seen_at=None,
    )
    session.add(athlete)
    session.flush()
    _audit(
        session,
        principal,
        "strava.athlete.register",
        "strava_athlete",
        normalized_id,
        "SUCCESS",
        {"source": "MANUAL_REGISTRATION", "athlete_name": normalized_name},
    )
    session.commit()
    return {
        "athlete_id": normalized_id,
        "athlete_name": normalized_name,
        "source": "MANUAL_REGISTRATION",
    }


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
                if cell.attrib.get("t") == "inlineStr":
                    raw = "".join(
                        text
                        for node in cell.iter(
                            "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t"
                        )
                        for text in node.itertext()
                    )
                else:
                    raw = value.text if value is not None else ""
                if cell.attrib.get("t") == "s" and raw.isdigit() and int(raw) < len(shared):
                    raw = shared[int(raw)]
                values.append(raw)
            rows.append(values)
        return rows


def participant_template_xlsx() -> bytes:
    """Build the small import workbook without adding an Excel dependency."""
    sheets = {
        "Participants": [
            ["nik", "nickname", "pin", "status", "guild_id"],
            ["", "", "", "active", ""],
        ],
        "Examples": [
            ["nik", "nickname", "pin", "status", "guild_id"],
            ["SYNTHETIC-001", "RUNNER1", "1234", "active", ""],
            ["SYNTHETIC-002", "RUNNER2", "5678", "inactive", ""],
        ],
        "Instructions": [
            ["Field", "Instructions"],
            ["nik", "Required; keep as text, including leading zeros."],
            ["nickname", "Required; 1-8 letters or numbers."],
            ["pin", "Required for new participants; 4-128 characters."],
            ["status", "Optional: active, inactive, or suspended."],
            ["guild_id", "Optional; use the Guild ID from Guild Management."],
        ],
    }

    def cell_ref(row: int, column: int) -> str:
        return f"{chr(64 + column)}{row}"

    def sheet_xml(rows: list[list[str]]) -> str:
        cells = []
        for row_number, row in enumerate(rows, 1):
            values = []
            for column_number, value in enumerate(row, 1):
                escaped = (
                    str(value)
                    .replace("&", "&amp;")
                    .replace("<", "&lt;")
                    .replace(">", "&gt;")
                    .replace('"', "&quot;")
                )
                values.append(
                    f'<c r="{cell_ref(row_number, column_number)}" t="inlineStr" s="1">'
                    f"<is><t>{escaped}</t></is></c>"
                )
            cells.append(f'<row r="{row_number}">{"".join(values)}</row>')
        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f"<sheetData>{''.join(cells)}</sheetData></worksheet>"
        )

    workbook = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        "<sheets>"
        + "".join(
            f'<sheet name="{name}" sheetId="{index}" r:id="rId{index}"/>'
            for index, name in enumerate(sheets, 1)
        )
        + "</sheets></workbook>"
    )
    workbook_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + "".join(
            f'<Relationship Id="rId{index}" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
            f'Target="worksheets/sheet{index}.xml"/>'
            for index in range(1, len(sheets) + 1)
        )
        + '<Relationship Id="rId4" '
        + 'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
        + 'Target="styles.xml"/>'
        + "</Relationships>"
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" '
        'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/styles.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + "".join(
            f'<Override PartName="/xl/worksheets/sheet{index}.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            for index in range(1, len(sheets) + 1)
        )
        + "</Types>"
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="xl/workbook.xml"/>'
        "</Relationships>"
    )
    styles = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<numFmts count="1"><numFmt numFmtId="49" formatCode="@"/></numFmts>'
        '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
        '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>'
        '<borders count="1"><border/></borders>'
        '<cellXfs count="2"><xf/><xf numFmtId="49"/></cellXfs></styleSheet>'
    )
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", content_types)
        archive.writestr("_rels/.rels", root_rels)
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", workbook_rels)
        archive.writestr("xl/styles.xml", styles)
        for index, rows in enumerate(sheets.values(), 1):
            archive.writestr(f"xl/worksheets/sheet{index}.xml", sheet_xml(rows))
    return output.getvalue()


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
    seen_nicknames: set[str] = set()
    valid: list[dict] = []
    errors: list[dict] = []
    for index, row in enumerate(rows, start=2):
        nik = row.get("nik", "")
        nickname = " ".join(row.get("nickname", "").strip().split()).upper()
        reasons: list[str] = []
        if (
            not nik
            or nik in seen
            or session.scalar(select(Participant).where(Participant.nik == nik))
        ):
            reasons.append("NIK_MISSING_OR_DUPLICATE")
        try:
            nickname = normalize_nickname(row.get("nickname", ""), session)
        except DomainError:
            reasons.append("NICKNAME_INVALID")
        else:
            nickname_key = nickname.casefold()
            if nickname_key in seen_nicknames or session.scalar(
                select(Participant).where(func.lower(Participant.nickname) == nickname_key)
            ):
                reasons.append("NICKNAME_MISSING_OR_DUPLICATE")
            seen_nicknames.add(nickname_key)
        pin = row.get("pin", "")
        if len(pin) < 4 or len(pin) > 128:
            reasons.append("PIN_MISSING_OR_INVALID")
        seen.add(nik)
        normalized = {
            "nik": nik,
            "nickname": nickname,
            "pin": pin,
            "status": row.get("status", "active").lower(),
            "guild_id": row.get("guild_id", ""),
        }
        if normalized["guild_id"] and not session.get(Guild, normalized["guild_id"]):
            reasons.append("GUILD_NOT_FOUND")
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
        session.add(
            ParticipantCredential(
                participant_id=participant.id,
                credential_hash=hash_pin(row["pin"]),
                algorithm="scrypt",
                changed_at=utc_now(),
                created_at=utc_now(),
            )
        )
        if row.get("guild_id"):
            guild = session.get(Guild, row["guild_id"])
            if guild:
                division = session.scalar(
                    select(Division)
                    .join(ParticipantMembership, ParticipantMembership.division_id == Division.id)
                    .where(ParticipantMembership.guild_id == guild.id)
                    .order_by(ParticipantMembership.valid_from.desc())
                )
                if not division:
                    division = Division(
                        code=f"GUILD-{guild.id.hex[:12].upper()}",
                        name=guild.display_name or guild.name,
                        active=True,
                    )
                    session.add(division)
                    session.flush()
                session.add(
                    ParticipantMembership(
                        participant_id=participant.id,
                        division_id=division.id,
                        guild_id=guild.id,
                        valid_from=utc_now(),
                        current=True,
                    )
                )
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


def list_mappings(session: Session, include_nik: bool = False) -> list[dict]:
    rows = session.scalars(
        select(StravaAthleteMapping).order_by(StravaAthleteMapping.athlete_id)
    ).all()
    return [
        {
            "id": str(row.id),
            "athlete_id": row.athlete_id,
            "participant": participant_summary(
                session, session.get(Participant, row.participant_id), include_nik
            ),
            "active": row.active,
            "mapped_by": row.mapped_by,
        }
        for row in rows
    ]


def list_strava_athletes(
    session: Session,
    query: str = "",
    status: str = "ALL",
    guild: str = "",
    limit: int = 50,
    offset: int = 0,
) -> dict:
    mappings = {
        row.athlete_id: row
        for row in session.scalars(
            select(StravaAthleteMapping).where(StravaAthleteMapping.active.is_(True))
        ).all()
    }
    rows = session.scalars(select(StravaAthlete).order_by(StravaAthlete.athlete_id)).all()
    pending_counts = dict(
        session.execute(
            select(StravaPendingActivity.athlete_id, func.count(StravaPendingActivity.id))
            .where(StravaPendingActivity.status == "PENDING_MAPPING")
            .group_by(StravaPendingActivity.athlete_id)
        ).all()
    )
    synced_counts = dict(
        session.execute(
            select(Activity.source_athlete_id, func.count(Activity.id))
            .where(Activity.source_system.in_(("strava_sync", "strava_import")))
            .group_by(Activity.source_athlete_id)
        ).all()
    )
    needle = query.strip().lower()
    normalized_status = status.strip().upper()
    normalized_guild = guild.strip()
    items = []
    for row in rows:
        mapping = mappings.get(row.athlete_id)
        participant = session.get(Participant, mapping.participant_id) if mapping else None
        summary = participant_summary(session, participant, True) if participant else None
        searchable = " ".join(
            [
                row.athlete_id,
                row.athlete_name or "",
                summary.get("nik", "") if summary else "",
                summary.get("nickname", "") if summary else "",
            ]
        ).lower()
        mapped = bool(mapping and participant)
        if needle and needle not in searchable:
            continue
        if normalized_status == "MAPPED" and not mapped:
            continue
        if normalized_status == "UNMAPPED" and mapped:
            continue
        if normalized_guild and (not summary or summary.get("guild_id") != normalized_guild):
            continue
        items.append(
            {
                "athlete_id": row.athlete_id,
                "athlete_name": row.athlete_name,
                "source": (
                    "MANUAL_REGISTRATION"
                    if row.last_seen_at is None and row.discovered_activity_count == 0
                    else "STRAVA_SYNC"
                ),
                "participant": summary,
                "discovered_activity_count": row.discovered_activity_count,
                "pending_activity_count": pending_counts.get(row.athlete_id, 0),
                "synced_activity_count": synced_counts.get(row.athlete_id, 0),
                "last_seen_at": row.last_seen_at.isoformat() if row.last_seen_at else None,
                "mapping_id": str(mapping.id) if mapping else None,
                "mapped": mapped,
            }
        )
    return {
        "items": items[offset : offset + min(max(limit, 1), 100)],
        "total": len(items),
        "mapped_count": sum(1 for item in items if item["mapped"]),
        "unmapped_count": sum(1 for item in items if not item["mapped"]),
    }


def list_strava_activity_history(
    session: Session,
    query: str = "",
    status: str = "ALL",
    guild: str = "",
    from_date: str = "",
    to_date: str = "",
    limit: int = 50,
    offset: int = 0,
) -> dict:
    rows = session.scalars(
        select(Activity)
        .where(Activity.source_system.in_(("strava_sync", "strava_import")))
        .order_by(Activity.started_at.desc())
    ).all()
    items = []
    for row in rows:
        participant = session.get(Participant, row.participant_id)
        item = {
            "id": str(row.id),
            "athlete_id": row.source_athlete_id,
            "activity_id": row.source_activity_id,
            "athlete_name": None,
            "participant_nik": participant.nik if participant else None,
            "participant_nickname": participant.nickname if participant else None,
            "guild": None,
            "started_at": row.started_at.isoformat(),
            "distance_km": float(row.distance_km),
            "duration_seconds": row.duration_seconds,
            "status": "SYNCED" if row.status == "accepted" else row.status.upper(),
            "gameplay_eligible": bool(row.gameplay_eligible),
            "history_only": not row.gameplay_eligible,
            "processed_at": row.updated_at.isoformat() if row.updated_at else None,
            "failure_reason": None,
        }
        if participant:
            membership = session.scalar(
                select(ParticipantMembership).where(
                    ParticipantMembership.participant_id == participant.id,
                    ParticipantMembership.current.is_(True),
                )
            )
            guild_row = session.get(Guild, membership.guild_id) if membership else None
            item["guild"] = guild_row.display_name or guild_row.name if guild_row else None
        athlete = session.scalar(
            select(StravaAthlete).where(StravaAthlete.athlete_id == row.source_athlete_id)
        )
        item["athlete_name"] = athlete.athlete_name if athlete else None
        items.append(item)
    pending = session.scalars(
        select(StravaPendingActivity)
        .where(StravaPendingActivity.status.in_(["PENDING_MAPPING", "FAILED", "DUPLICATE"]))
        .order_by(StravaPendingActivity.created_at.desc())
    ).all()
    for row in pending:
        raw = row.payload
        athlete = session.scalar(
            select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id)
        )
        raw_name = (raw.get("athlete_name") or raw.get("athlete")) if isinstance(raw, dict) else None
        athlete_name = athlete.athlete_name if athlete and athlete.athlete_name else (
            raw_name.strip() if isinstance(raw_name, str) and raw_name.strip() else None
        )
        mapping = session.scalar(
            select(StravaAthleteMapping).where(
                StravaAthleteMapping.athlete_id == row.athlete_id,
                StravaAthleteMapping.active.is_(True),
            )
        )
        participant = session.get(Participant, mapping.participant_id) if mapping else None
        summary = participant_summary(session, participant, True) if participant else None
        items.append(
            {
                "id": str(row.id),
                "athlete_id": row.athlete_id,
                "activity_id": row.activity_id,
                "athlete_name": athlete_name,
                "participant_nik": summary.get("nik") if summary else None,
                "participant_nickname": summary.get("nickname") if summary else None,
                "guild": summary.get("guild") if summary else None,
                "started_at": raw.get("start_date_utc") if isinstance(raw, dict) else None,
                "distance_km": raw.get("distance_km") if isinstance(raw, dict) else None,
                "duration_seconds": raw.get("duration_seconds") if isinstance(raw, dict) else None,
                "status": row.status,
                "processed_at": row.processed_at.isoformat() if row.processed_at else None,
                "failure_reason": row.failure_reason,
            }
        )
    needle = query.strip().lower()
    normalized_status = status.strip().upper()
    normalized_guild = guild.strip().lower()
    filtered = [
        item
        for item in items
        if (not needle or needle in " ".join(str(value or "") for value in item.values()).lower())
        and (not normalized_guild or normalized_guild == str(item.get("guild") or "").lower())
        and (not from_date or str(item.get("started_at") or "")[:10] >= from_date)
        and (not to_date or str(item.get("started_at") or "")[:10] <= to_date)
        and (normalized_status == "ALL" or item["status"] == normalized_status)
    ]
    filtered.sort(
        key=lambda item: item.get("started_at") or "",
        reverse=True,
    )
    return {"items": filtered[offset : offset + min(max(limit, 1), 100)], "total": len(filtered)}


def map_athlete(
    session: Session,
    principal: dict,
    athlete_id: str,
    participant_public_id: str | None,
    participant_nik: str | None,
    idempotency_key: str,
    confirmed: bool,
) -> dict:
    if not confirmed or not idempotency_key.strip() or not athlete_id.strip():
        raise DomainError(
            "MAPPING_CONFIRMATION_REQUIRED",
            "Athlete ID, confirmation, and idempotency key are required.",
        )
    athlete_id = athlete_id.strip()
    participant = None
    if participant_public_id:
        participant = session.scalar(
            select(Participant).where(Participant.public_id == participant_public_id)
        )
    if not participant and participant_nik:
        participant = session.scalar(
            select(Participant).where(Participant.nik == participant_nik.strip())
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
        raise DomainError(
            "MAPPING_ATHLETE_CONFLICT",
            "Strava Athlete ID is already mapped to another participant.",
            409,
        )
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
    inactive_mapping = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.athlete_id == athlete_id,
            StravaAthleteMapping.active.is_(False),
        )
    )
    if inactive_mapping:
        inactive_mapping.participant_id = participant.id
        inactive_mapping.active = True
        inactive_mapping.mapped_by = principal["actor"]
        _audit(
            session,
            principal,
            "mapping.remap",
            "strava_athlete",
            athlete_id,
            "SUCCESS",
            {"participant_id": str(participant.public_id)},
        )
        session.commit()
        from .integrations import reconcile_pending_activities

        reconciliation = reconcile_pending_activities(session, athlete_id)
        return {"status": "REMAPPED", "mapping_id": str(inactive_mapping.id), **reconciliation}
    mapping = StravaAthleteMapping(
        athlete_id=athlete_id,
        participant_id=participant.id,
        active=True,
        mapped_by=principal["actor"],
    )
    session.add(mapping)
    try:
        session.flush()
    except IntegrityError:
        session.rollback()
        existing = session.scalar(
            select(StravaAthleteMapping).where(
                StravaAthleteMapping.athlete_id == athlete_id,
                StravaAthleteMapping.active.is_(True),
            )
        )
        if existing and existing.participant_id != participant.id:
            raise DomainError(
                "MAPPING_ATHLETE_CONFLICT",
                "Strava Athlete ID is already mapped to another participant.",
                409,
            ) from None
        participant_mapping = session.scalar(
            select(StravaAthleteMapping).where(
                StravaAthleteMapping.participant_id == participant.id,
                StravaAthleteMapping.active.is_(True),
            )
        )
        if participant_mapping:
            raise DomainError(
                "MAPPING_PARTICIPANT_CONFLICT",
                "Participant is already mapped to another athlete.",
                409,
            ) from None
        raise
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
    from .integrations import reconcile_pending_activities

    reconciliation = reconcile_pending_activities(session, athlete_id)
    return {"status": "MAPPED", "mapping_id": str(mapping.id), **reconciliation}
