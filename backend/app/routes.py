# ruff: noqa: B008

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db_session
from .models import Participant
from .schemas import ActivityRequest, AttendanceRequest, LoginRequest, NicknameRequest
from .services import (
    DomainError,
    activity_history,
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
