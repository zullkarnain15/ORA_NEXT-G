# ruff: noqa: B008

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .admin_services import (
    admin_dashboard,
    admin_login,
    admin_logout,
    commit_import,
    create_participant,
    current_admin,
    list_guilds,
    list_mappings,
    list_participants,
    map_athlete,
    preview_import,
    require_permission,
    seed_admin_catalog,
    update_participant,
)
from .config import get_settings
from .database import get_db_session
from .integrations import authenticate_ingestion, ingest_activities
from .models import (
    Activity,
    AttendanceRewardRule,
    AuditEvent,
    Configuration,
    Division,
    Event,
    Guild,
    Level,
    Participant,
    Quest,
)
from .schemas import (
    ActivityRequest,
    AdminEventRequest,
    AdminGuildRequest,
    AdminImportRequest,
    AdminLoginRequest,
    AdminMappingRequest,
    AdminParticipantCreate,
    AdminParticipantUpdate,
    AdminQuestRequest,
    AttendanceRequest,
    LoginRequest,
    NicknameRequest,
    StravaIngestionRequest,
)
from .security import hash_qr_token
from .services import (
    DomainError,
    activity_history,
    activity_payload,
    check_in,
    claim_quest,
    current_participant,
    guild_summary,
    leaderboard,
    login,
    logout,
    participant_context,
    quest_progress,
    stats_payload,
    submit_activity,
    update_nickname,
    utc_now,
)

router = APIRouter(prefix="/api/v1")
settings = get_settings()


def success(request: Request, data: dict) -> dict:
    return {"data": data, "meta": {"request_id": getattr(request.state, "request_id", "-")}}


def token_from_request(request: Request) -> str | None:
    token = request.cookies.get("ora_session")
    if token:
        return token
    authorization = request.headers.get("Authorization", "")
    if authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def admin_token_from_request(request: Request) -> str | None:
    token = request.cookies.get("ora_admin_session")
    if token:
        return token
    authorization = request.headers.get("Authorization", "")
    if authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def participant_dependency(
    request: Request, session: Session = Depends(get_db_session)
) -> Participant:
    return current_participant(session, token_from_request(request))


def parse_datetime(value: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            raise ValueError
        return parsed
    except ValueError as exc:
        raise DomainError(
            "INVALID_DATETIME", "Datetime must be an ISO-8601 value with timezone."
        ) from exc


def admin_principal(request: Request, session: Session):
    return current_admin(session, admin_token_from_request(request))


@router.post("/auth/login")
def auth_login(
    request: Request,
    response: Response,
    payload: LoginRequest,
    session: Session = Depends(get_db_session),
):
    participant, token = login(
        session,
        payload.nik,
        payload.pin,
        f"{request.client.host if request.client else 'unknown'}:{payload.nik.strip()}",
        utc_now(),
        settings.auth_rate_limit_attempts,
        settings.auth_rate_limit_window_seconds,
        settings.session_ttl_seconds,
    )
    response.set_cookie(
        "ora_session",
        token,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        path="/",
    )
    return success(
        request,
        {
            "participant": participant_context(session, participant),
            "requires_nickname_activation": not bool(participant.nickname),
            "expires_in_seconds": settings.session_ttl_seconds,
        },
    )


@router.post("/auth/logout")
def auth_logout(request: Request, response: Response, session: Session = Depends(get_db_session)):
    logout(session, token_from_request(request))
    response.delete_cookie("ora_session", path="/")
    return success(request, {"logged_out": True})


@router.get("/auth/me")
def auth_me(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(
        request,
        {
            "participant": participant_context(session, participant),
            "stats": stats_payload(session, participant),
        },
    )


@router.patch("/auth/profile")
def auth_profile(
    request: Request,
    payload: NicknameRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    participant = update_nickname(session, participant, payload.nickname)
    return success(request, {"participant": participant_context(session, participant)})


@router.get("/activities")
def get_activities(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, activity_history(session, participant, limit, offset))


@router.post("/activities")
def post_activity(
    request: Request,
    payload: ActivityRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    values = payload.model_dump()
    values["started_at"] = parse_datetime(values["started_at"])
    values["ended_at"] = parse_datetime(values["ended_at"])
    values["device_time"] = (
        parse_datetime(values["device_time"]) if values.get("device_time") else None
    )
    values["gps_points"] = [
        {**point, "recorded_at": parse_datetime(point["recorded_at"])}
        for point in values.get("gps_points", [])
    ]
    return success(request, submit_activity(session, participant, values))


@router.get("/quests")
def get_quests(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, {"quests": quest_progress(session, participant)})


@router.post("/quests/{quest_id}/claim")
def post_quest_claim(
    request: Request,
    quest_id: str,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, claim_quest(session, participant, quest_id))


@router.get("/guild")
def get_guild(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, guild_summary(session, participant))


@router.get("/leaderboard")
def get_leaderboard(
    request: Request,
    scope: str = "GLOBAL",
    metric: str = "TOTAL_XP",
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, leaderboard(session, participant, scope, metric))


@router.post("/attendance/check-in")
def post_attendance(
    request: Request,
    payload: AttendanceRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, check_in(session, participant, payload.qr_token))


@router.post("/integrations/strava/activities")
def post_strava_activities(
    request: Request,
    payload: StravaIngestionRequest,
    session: Session = Depends(get_db_session),
):
    authenticate_ingestion(request.headers.get("Authorization", ""), settings)
    return success(request, ingest_activities(session, payload.model_dump(), settings))


@router.post("/admin/auth/login")
def admin_auth_login(
    request: Request,
    response: Response,
    payload: AdminLoginRequest,
    session: Session = Depends(get_db_session),
):
    seed_admin_catalog(session)
    session.commit()
    admin, token = admin_login(session, payload.username, payload.password, settings)
    response.set_cookie(
        "ora_admin_session",
        token,
        max_age=settings.admin_session_ttl_seconds,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        path="/",
    )
    return success(request, admin)


@router.post("/admin/auth/logout")
def admin_auth_logout(
    request: Request, response: Response, session: Session = Depends(get_db_session)
):
    admin_logout(session, admin_token_from_request(request))
    response.delete_cookie("ora_admin_session", path="/")
    return success(request, {"logged_out": True})


@router.get("/admin/auth/me")
def admin_auth_me(request: Request, session: Session = Depends(get_db_session)):
    principal = admin_principal(request, session)
    return success(
        request,
        {
            "actor": principal["actor"],
            "role": principal["role"],
            "permissions": sorted(principal["permissions"]),
        },
    )


@router.get("/admin/dashboard")
def admin_get_dashboard(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    return success(request, admin_dashboard(session))


@router.get("/admin/master-data")
def admin_get_master_data(request: Request, session: Session = Depends(get_db_session)):
    """Expose the active gameplay catalog to authorized operators.

    This is intentionally read-only: gameplay values are seeded and versioned by
    migrations/bootstrap scripts, while the Admin Center can inspect the exact
    catalog used by the participant application.
    """
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    levels = session.scalars(
        select(Level).where(Level.active.is_(True)).order_by(Level.level)
    ).all()
    configurations = session.scalars(
        select(Configuration)
        .where(Configuration.active.is_(True))
        .order_by(Configuration.config_key, Configuration.version.desc())
    ).all()
    rules = session.execute(
        select(AttendanceRewardRule, Event.name)
        .outerjoin(Event, Event.id == AttendanceRewardRule.event_id)
        .where(AttendanceRewardRule.status == "active")
        .order_by(AttendanceRewardRule.reward_type, AttendanceRewardRule.milestone)
    ).all()
    return success(
        request,
        {
            "levels": [
                {
                    "level": row.level,
                    "name": row.name,
                    "required_total_xp": row.required_total_xp,
                }
                for row in levels
            ],
            "configurations": [
                {
                    "key": row.config_key,
                    "value": row.config_value,
                    "data_type": row.data_type,
                    "version": row.version,
                    "description": row.description,
                }
                for row in configurations
            ],
            "attendance_rewards": [
                {
                    "id": str(rule.id),
                    "event_name": event_name,
                    "reward_type": rule.reward_type,
                    "milestone": rule.milestone,
                    "xp_delta": rule.xp_delta,
                }
                for rule, event_name in rules
            ],
        },
    )


@router.get("/admin/participants")
def admin_get_participants(
    request: Request,
    q: str = "",
    status: str | None = None,
    limit: int = Query(50, ge=1, le=100),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "participants.read")
    return success(request, list_participants(session, q, status, limit))


@router.post("/admin/participants")
def admin_create_participant(
    request: Request,
    payload: AdminParticipantCreate,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(
        request,
        {
            "participant": create_participant(
                session, principal, payload.nik, payload.nickname, payload.pin
            )
        },
    )


@router.patch("/admin/participants/{participant_id}")
def admin_update_participant(
    request: Request,
    participant_id: str,
    payload: AdminParticipantUpdate,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(
        request,
        {
            "participant": update_participant(
                session, principal, participant_id, payload.model_dump(exclude_none=True)
            )
        },
    )


@router.post("/admin/participants/import/preview")
def admin_preview_import(
    request: Request, payload: AdminImportRequest, session: Session = Depends(get_db_session)
):
    require_permission(session, admin_token_from_request(request), "participants.write")
    return success(request, preview_import(session, payload.filename, payload.content))


@router.post("/admin/participants/import/commit")
def admin_commit_import(
    request: Request, payload: AdminImportRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(
        request,
        commit_import(
            session, principal, preview_import(session, payload.filename, payload.content)
        ),
    )


@router.get("/admin/strava/mappings")
def admin_get_mappings(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "mapping.read")
    return success(request, {"items": list_mappings(session)})


@router.get("/admin/guilds")
def admin_get_guilds(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "participants.read")
    return success(request, {"items": list_guilds(session)})


@router.post("/admin/guilds")
def admin_create_guild(
    request: Request, payload: AdminGuildRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    name = payload.name.strip()
    division_name = payload.division_name.strip()
    if not name or not division_name:
        raise DomainError("INVALID_GUILD", "Guild and division names are required.")
    guild = Guild(name=name, display_name=payload.display_name or name, status="active")
    division = Division(
        code=f"UAT-{name.upper().replace(' ', '-')[:32]}", name=division_name, active=True
    )
    session.add_all([guild, division])
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "guild.create", "guild", str(guild.id), "SUCCESS")
    session.commit()
    return success(
        request, {"id": str(guild.id), "name": guild.name, "division_id": str(division.id)}
    )


@router.post("/admin/strava/mappings")
def admin_map_athlete(
    request: Request, payload: AdminMappingRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    return success(
        request,
        map_athlete(
            session,
            principal,
            payload.athlete_id,
            payload.participant_id,
            payload.idempotency_key,
            payload.confirmed,
        ),
    )


@router.get("/admin/activities")
def admin_get_activities(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "activities.read")
    rows = session.scalars(select(Activity).order_by(Activity.started_at.desc()).limit(limit)).all()
    return success(request, {"items": [activity_payload(row) for row in rows]})


@router.get("/admin/quests")
def admin_get_quests(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "participants.read")
    rows = session.scalars(select(Quest).order_by(Quest.created_at.desc())).all()
    return success(
        request,
        {
            "items": [
                {
                    "id": str(row.id),
                    "name": row.name,
                    "quest_type": row.quest_type,
                    "target_value": float(row.target_value),
                    "unit": row.unit,
                    "reward_xp": row.reward_xp,
                    "period_type": row.period_type,
                    "starts_at": row.starts_at.isoformat() if row.starts_at else None,
                    "ends_at": row.ends_at.isoformat() if row.ends_at else None,
                    "active": row.active,
                }
                for row in rows
            ]
        },
    )


@router.post("/admin/quests")
def admin_create_quest(
    request: Request, payload: AdminQuestRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "quests.write")
    quest = Quest(
        name=payload.name,
        quest_type=payload.quest_type,
        target_value=payload.target_value,
        unit=payload.unit,
        reward_xp=payload.reward_xp,
        period_type=payload.period_type,
        starts_at=parse_datetime(payload.starts_at) if payload.starts_at else None,
        ends_at=parse_datetime(payload.ends_at) if payload.ends_at else None,
        active=payload.active,
    )
    session.add(quest)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "quest.create", "quest", str(quest.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(quest.id)})


@router.get("/admin/events")
def admin_get_events(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "participants.read")
    rows = session.scalars(select(Event).order_by(Event.starts_at.desc())).all()
    return success(
        request,
        {
            "items": [
                {
                    "id": str(row.id),
                    "name": row.name,
                    "starts_at": row.starts_at.isoformat(),
                    "ends_at": row.ends_at.isoformat(),
                    "status": row.status,
                    "count_for_streak": row.count_for_streak,
                }
                for row in rows
            ]
        },
    )


@router.post("/admin/events")
def admin_create_event(
    request: Request, payload: AdminEventRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "events.write")
    import secrets as _secrets

    event_status = payload.status.strip().lower()
    if event_status not in {"scheduled", "active", "completed"}:
        raise DomainError("INVALID_EVENT_STATUS", "Unsupported event status.")
    qr_token = _secrets.token_urlsafe(24)
    event = Event(
        name=payload.name,
        starts_at=parse_datetime(payload.starts_at),
        ends_at=parse_datetime(payload.ends_at),
        qr_token_hash=hash_qr_token(qr_token),
        status=event_status,
        count_for_streak=payload.count_for_streak,
    )
    session.add(event)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "event.create", "event", str(event.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(event.id), "qr_token": qr_token})


@router.get("/admin/audit")
def admin_get_audit(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "audit.read")
    rows = session.scalars(
        select(AuditEvent).order_by(AuditEvent.occurred_at.desc()).limit(limit)
    ).all()
    return success(
        request,
        {
            "items": [
                {
                    "id": str(row.id),
                    "action": row.action,
                    "entity_type": row.entity_type,
                    "entity_id": row.entity_id,
                    "result": row.result,
                    "occurred_at": row.occurred_at.isoformat(),
                }
                for row in rows
            ]
        },
    )
