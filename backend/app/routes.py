# ruff: noqa: B008, E501

from __future__ import annotations

import re
from base64 import b64encode
from datetime import datetime, timedelta
from decimal import Decimal
from hashlib import sha256
from urllib.parse import urlparse
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .activity_eligibility import (
    preview_activity_recalculation,
    recalculate_activity_gameplay,
)
from .admin_services import (
    _audit,
    adjust_xp,
    admin_dashboard,
    admin_login,
    admin_logout,
    archive_participant,
    change_admin_password,
    commit_import,
    commit_xp_adjustment,
    create_admin_user,
    create_participant,
    current_admin,
    delete_participant_permanently,
    list_admin_users,
    list_guilds,
    list_mappings,
    list_participants,
    list_strava_activity_history,
    list_strava_athletes,
    map_athlete,
    participant_summary,
    participant_template_xlsx,
    preview_import,
    register_strava_athlete,
    require_permission,
    reset_participant_pin,
    resolve_participant,
    seed_admin_catalog,
    update_admin_user,
    update_guild,
    update_participant,
)
from .aura_services import list_auras, manual_grant_aura, preview_aura, update_aura
from .character_services import (
    admin_character_config,
    apply_character_draft,
    character_audit,
    character_state,
    equip_character,
    preview_character_draft,
    save_character_draft,
)
from .config import get_settings
from .database import get_db_session
from .integrations import authenticate_ingestion, ingest_activities
from .models import (
    Activity,
    ActivityImportSubmission,
    AttendanceRecord,
    AttendanceRewardRule,
    AuditEvent,
    Configuration,
    Division,
    Event,
    Guild,
    Level,
    Participant,
    ParticipantMembership,
    Quest,
    RewardTransaction,
    StravaAccountVerification,
    StravaAthlete,
    StravaAthleteMapping,
    XPLedger,
)
from .ocr import OCRExtractionError, extract_activity, run_tesseract, validate_upload
from .ocr_services import (
    _activity_started_at,
    daily_quota_remaining,
    player_submission_status,
    validate_extracted,
)
from .schemas import (
    ActivityImportBulkRequest,
    ActivityImportLinkRequest,
    ActivityImportRejectRequest,
    ActivityRequest,
    AdminActivityCreateRequest,
    AdminActivityUpdateRequest,
    AdminAttendanceRewardRequest,
    AdminAuraUpdateRequest,
    AdminCharacterApplyRequest,
    AdminCharacterDraftRequest,
    AdminConfigurationRequest,
    AdminDivisionRequest,
    AdminDivisionUpdateRequest,
    AdminEventRequest,
    AdminEventUpdateRequest,
    AdminGameplayRecalculationPreviewRequest,
    AdminGameplayRecalculationRequest,
    AdminGameplaySettingsRequest,
    AdminGameplayXpPreviewRequest,
    AdminGuildRequest,
    AdminGuildUpdateRequest,
    AdminImportRequest,
    AdminLevelRequest,
    AdminLoginRequest,
    AdminMappingRequest,
    AdminMappingUpdateRequest,
    AdminParticipantCreate,
    AdminParticipantPinReset,
    AdminParticipantUpdate,
    AdminPasswordChangeRequest,
    AdminQuestRequest,
    AdminQuestUpdateRequest,
    AdminSeasonRequest,
    AdminSeasonTransitionRequest,
    AdminStravaAccountRequest,
    AdminStravaAthleteCreate,
    AdminStravaSchedulerRequest,
    AdminStravaSyncRequest,
    AdminTitleGrantRequest,
    AdminTitleRequest,
    AdminTitleUpdateRequest,
    AdminUserCreateRequest,
    AdminUserUpdateRequest,
    AdminXpAdjustmentRequest,
    AttendanceRequest,
    CharacterEquipmentRequest,
    LoginRequest,
    NicknameRequest,
    OCRApprovalRequest,
    OCRCorrectionRequest,
    StravaIngestionRequest,
    StravaVerificationDecisionRequest,
    StravaVerificationRejectRequest,
    TitleEquipmentRequest,
)
from .season_services import (
    activate_season,
    create_season,
    season_detail,
    season_leaderboard,
    season_management_payload,
    transition_preview,
    transition_season,
    update_season,
)
from .security import hash_qr_token
from .services import (
    DEFAULT_XP_PER_KM,
    RUN_FEATURE_DEFAULTS,
    DomainError,
    _config_decimal,
    activity_history,
    activity_payload,
    activity_xp,
    check_in,
    claim_quest,
    configuration_enabled,
    current_participant,
    gameplay_settings_payload,
    guild_summary,
    leaderboard,
    login,
    logout,
    nickname_rules,
    participant_context,
    quest_progress,
    require_run_feature,
    run_feature_flags,
    stats_payload,
    submit_activity,
    update_nickname,
    utc_now,
)
from .strava_control import (
    StravaControlError,
    request_browser_control,
    request_configured_control,
    request_control,
)
from .title_services import (
    create_title,
    equip_title,
    list_admin_titles,
    list_title_owners,
    manual_grant_title,
    title_state,
    update_title,
)

router = APIRouter(prefix="/api/v1")
settings = get_settings()


def success(request: Request, data: dict) -> dict:
    return {"data": data, "meta": {"request_id": getattr(request.state, "request_id", "-")}}


def _strava_account_envelope(result: dict) -> dict:
    """Normalize flat session probes to the account/session contract used by ORA."""
    if isinstance(result.get("account"), dict) and isinstance(result.get("session"), dict):
        return result
    snapshot = request_configured_control(settings, "GET", "/account", timeout_seconds=10)
    return {
        "account": snapshot.get("account", {}),
        "session": snapshot.get("session") or result,
    }


def _xp_adjustment_values(payload: AdminXpAdjustmentRequest) -> tuple[str | None, str | None, int]:
    participant_id = (payload.participant_id or "").strip() or None
    participant_nik = (payload.participant_nik or "").strip() or None
    if not participant_id and not participant_nik:
        raise DomainError("PARTICIPANT_REQUIRED", "Participant NIK is required.")
    if payload.amount is not None:
        if payload.amount <= 0:
            raise DomainError("INVALID_XP_ADJUSTMENT", "Adjustment amount must be positive.")
        direction = (payload.direction or "").strip().upper()
        if direction not in {"ADD", "DEDUCT"}:
            raise DomainError("INVALID_XP_ADJUSTMENT", "Choose Add XP or Deduct XP.")
        signed_amount = payload.amount if direction == "ADD" else -payload.amount
        return participant_id, participant_nik, signed_amount
    if payload.delta is None or payload.delta == 0:
        raise DomainError("INVALID_XP_ADJUSTMENT", "A non-zero XP change is required.")
    return participant_id, participant_nik, payload.delta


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


def qr_svg_data_uri(value: str) -> str:
    import qrcode
    from qrcode.image.svg import SvgPathImage

    code = qrcode.QRCode(box_size=8, border=4)
    code.add_data(value)
    code.make(fit=True)
    svg = code.make_image(image_factory=SvgPathImage).to_string()
    return f"data:image/svg+xml;base64,{b64encode(svg).decode('ascii')}"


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
    titles = title_state(session, participant)
    session.commit()
    return success(
        request,
        {
            "participant": participant_context(session, participant),
            "nickname_rules": nickname_rules(session),
            "requires_nickname_activation": not bool(participant.nickname),
            "expires_in_seconds": settings.session_ttl_seconds,
            "character": character_state(session, participant, persist=True),
            "title": titles,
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
    titles = title_state(session, participant)
    session.commit()
    return success(
        request,
        {
            "participant": participant_context(session, participant),
            "nickname_rules": nickname_rules(session),
            "stats": stats_payload(session, participant, include_season=True),
            "character": character_state(session, participant, persist=True),
            "title": titles,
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


@router.get("/character/current")
def character_current(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, character_state(session, participant, persist=True))


@router.get("/character/wardrobe")
def character_wardrobe(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, character_state(session, participant, persist=True))


@router.get("/titles")
def get_titles(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    state = title_state(session, participant)
    session.commit()
    return success(request, state)


@router.put("/titles/equip")
def put_title_equipment(
    request: Request,
    payload: TitleEquipmentRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, equip_title(session, participant, payload.title_id))


@router.put("/character/equipment")
def character_equipment(
    request: Request,
    payload: CharacterEquipmentRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    fields = payload.model_fields_set
    return success(
        request,
        equip_character(
            session,
            participant,
            payload.mode,
            payload.character_id,
            primary_aura_id=payload.primary_aura_id,
            secondary_aura_id=payload.secondary_aura_id,
            head_accessory_id=payload.head_accessory_id,
            wings_id=payload.wings_id,
            aura=payload.aura.model_dump() if payload.aura else None,
            secondary_aura=payload.secondary_aura.model_dump() if payload.secondary_aura else None,
            head_effect_id=payload.head_effect_id,
            storm_aura_id=payload.storm_aura_id,
            primary_aura_requested="primary_aura_id" in fields or "aura" in fields,
            secondary_aura_requested="secondary_aura_id" in fields or "secondary_aura" in fields,
            head_accessory_requested="head_accessory_id" in fields or "head_effect_id" in fields,
            wings_requested="wings_id" in fields,
            storm_aura_requested="storm_aura_id" in fields,
        ),
    )


@router.get("/activities")
def get_activities(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, activity_history(session, participant, limit, offset))


@router.get("/run/features")
def get_run_features(
    request: Request,
    _: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, {"features": run_feature_flags(session), "verified": True})


@router.get("/run/activity-history")
def get_run_activity_history(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "ACTIVITY_HISTORY_ENABLED")
    return success(request, activity_history(session, participant, limit, offset))


@router.get("/activity-import/capability")
def activity_import_capability(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    """Expose the browser-based capability without exposing control credentials."""
    feature_enabled = (
        configuration_enabled(
            session, "ACTIVITY_IMPORT_ENABLED", RUN_FEATURE_DEFAULTS["ACTIVITY_IMPORT_ENABLED"]
        )
        if hasattr(session, "scalar")
        else RUN_FEATURE_DEFAULTS["ACTIVITY_IMPORT_ENABLED"]
    )
    enabled = feature_enabled and bool(
        settings.strava_sync_control_url and settings.strava_sync_control_token
    )
    verification_status = "NOT_CONNECTED"
    if hasattr(session, "scalar") and hasattr(participant, "id"):
        verification_status = _strava_verification_status_payload(session, participant)["status"]
    return success(
        request,
        {
            "enabled": enabled,
            "status": "AVAILABLE" if enabled else "DISABLED",
            "reason_code": (
                None
                if enabled
                else "FEATURE_DISABLED"
                if not feature_enabled
                else "STRAVA_SYNC_NOT_CONFIGURED"
            ),
            "message": (
                "Activity Import is disabled by an administrator."
                if not feature_enabled
                else "Activity links are opened through the authenticated VPS browser profile."
                if enabled
                else "STRAVA_SYNC browser control is not configured on the ORA server."
            ),
            "method": "VPS_BROWSER_SESSION",
            "requires_verified_account": True,
            "verification_status": verification_status,
        },
    )


def _activity_import_extraction(url: str) -> dict:
    url = _validate_activity_import_url(url)
    try:
        raw = request_configured_control(
            settings,
            "POST",
            "/activity/import/preview",
            {"url": url},
            timeout_seconds=90,
        )
    except StravaControlError as exc:
        raise DomainError("STRAVA_IMPORT_UNAVAILABLE", str(exc), 503) from exc
    activity_id = str(raw.get("activity_id") or "").strip()
    athlete_id = str(raw.get("athlete_id") or "").strip()
    if not activity_id or not athlete_id:
        raise DomainError(
            "STRAVA_IMPORT_INCOMPLETE", "Strava did not expose Activity ID and Athlete ID."
        )
    return {
        "activity_id": activity_id,
        "athlete_id": athlete_id,
        "athlete_name": raw.get("athlete_name") or raw.get("athlete"),
        "activity_title": raw.get("activity_title"),
        "activity_type": raw.get("activity_type"),
        "start_date_utc": raw.get("start_date_utc"),
        "activity_date": raw.get("activity_date"),
        "distance_km": raw.get("distance"),
        "duration_seconds": raw.get("duration"),
        "elapsed_time_seconds": raw.get("elapsed_time"),
        "pace_seconds_per_km": raw.get("pace"),
        "elevation_gain_meters": raw.get("elevation_gain"),
        "source_url": raw.get("activity_url") or raw.get("resolved_url") or url,
    }


def _active_strava_mapping(session: Session, participant: Participant):
    return session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.participant_id == participant.id,
            StravaAthleteMapping.active.is_(True),
        )
    )


def _strava_verification_status_payload(session: Session, participant: Participant) -> dict:
    mapping = _active_strava_mapping(session, participant)
    if mapping:
        verified = session.scalar(
            select(StravaAccountVerification)
            .where(
                StravaAccountVerification.participant_id == participant.id,
                StravaAccountVerification.athlete_id == mapping.athlete_id,
                StravaAccountVerification.status == "VERIFIED",
            )
            .order_by(StravaAccountVerification.reviewed_at.desc().nullslast())
        )
        athlete = session.scalar(
            select(StravaAthlete).where(StravaAthlete.athlete_id == mapping.athlete_id)
        )
        return {
            "status": "VERIFIED",
            "athlete_id": mapping.athlete_id,
            "athlete_name": (
                (verified.athlete_name if verified else None)
                or (athlete.athlete_name if athlete else None)
            ),
            "activity_id": verified.activity_id if verified else None,
            "source_url": verified.source_url if verified else None,
            "submitted_at": verified.created_at.isoformat() if verified else None,
            "reviewed_at": verified.reviewed_at.isoformat() if verified and verified.reviewed_at else None,
            "rejection_reason": None,
        }
    row = session.scalar(
        select(StravaAccountVerification)
        .where(StravaAccountVerification.participant_id == participant.id)
        .order_by(StravaAccountVerification.created_at.desc())
    )
    if not row or row.status == "REVOKED":
        return {
            "status": "NOT_CONNECTED",
            "athlete_id": None,
            "athlete_name": None,
            "activity_id": None,
            "source_url": None,
            "submitted_at": None,
            "reviewed_at": None,
            "rejection_reason": None,
        }
    return {
        "status": row.status,
        "athlete_id": row.athlete_id,
        "athlete_name": row.athlete_name,
        "activity_id": row.activity_id,
        "source_url": row.source_url,
        "submitted_at": row.created_at.isoformat(),
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
        "rejection_reason": row.rejection_reason,
    }


def _activity_import_preview(session: Session, participant: Participant, url: str) -> dict:
    preview = _activity_import_extraction(url)
    athlete_id = preview["athlete_id"]
    mapping = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.athlete_id == athlete_id,
            StravaAthleteMapping.active.is_(True),
        )
    )
    if not mapping:
        raise DomainError("STRAVA_ATHLETE_UNMAPPED", "Strava Athlete ID is not mapped in ORA.", 409)
    if mapping.participant_id != participant.id:
        raise DomainError(
            "STRAVA_OWNERSHIP_MISMATCH",
            "The Strava Athlete ID is mapped to another participant.",
            403,
        )
    existing = session.scalar(
        select(Activity).where(Activity.source_activity_id == preview["activity_id"])
    )
    return {
        "status": "ALREADY_SYNCED" if existing else "READY",
        "activity": preview,
        "existing_activity_id": str(existing.id) if existing else None,
    }


def _validate_activity_import_url(value: str) -> str:
    candidates = re.findall(
        r"https://(?:www\.)?strava\.com[^\s<>\[\]()\"']*|https://strava\.app\.link[^\s<>\[\]()\"']*",
        value or "",
        flags=re.IGNORECASE,
    )
    for candidate in candidates:
        url = candidate.rstrip(".,;:!?)]}")
        parsed = urlparse(url)
        if (
            parsed.scheme.lower() == "https"
            and parsed.hostname
            and parsed.hostname.lower() in {"strava.com", "www.strava.com", "strava.app.link"}
            and parsed.path
            and not parsed.username
            and not parsed.password
        ):
            return url
    raise DomainError(
        "INVALID_STRAVA_ACTIVITY_URL",
        "Use a valid HTTPS Strava activity link.",
        422,
    )


def _activity_import_queue_key(url: str) -> str:
    return f"LINK:{sha256(url.encode('utf-8')).hexdigest()}"


@router.get("/strava/account/verification")
def strava_account_verification_status(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, _strava_verification_status_payload(session, participant))


@router.post("/strava/account/verification")
def submit_strava_account_verification(
    request: Request,
    payload: ActivityImportLinkRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "ACTIVITY_IMPORT_ENABLED")
    mapping = _active_strava_mapping(session, participant)
    if mapping:
        return success(request, _strava_verification_status_payload(session, participant))
    pending = session.scalar(
        select(StravaAccountVerification)
        .where(
            StravaAccountVerification.participant_id == participant.id,
            StravaAccountVerification.status == "PENDING",
        )
        .order_by(StravaAccountVerification.created_at.desc())
    )
    if pending:
        return success(request, _strava_verification_status_payload(session, participant))

    source_url = _validate_activity_import_url(payload.url)
    extracted = _activity_import_extraction(source_url)
    existing_athlete_mapping = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.athlete_id == extracted["athlete_id"],
            StravaAthleteMapping.active.is_(True),
        )
    )
    athlete = session.scalar(
        select(StravaAthlete).where(StravaAthlete.athlete_id == extracted["athlete_id"])
    )
    if athlete:
        if extracted.get("athlete_name"):
            athlete.athlete_name = str(extracted["athlete_name"])[:160]
    else:
        athlete = StravaAthlete(
            athlete_id=extracted["athlete_id"],
            athlete_name=(str(extracted["athlete_name"])[:160] if extracted.get("athlete_name") else None),
        )
        session.add(athlete)

    if existing_athlete_mapping and existing_athlete_mapping.participant_id != participant.id:
        conflict = StravaAccountVerification(
            participant_id=participant.id,
            athlete_id=extracted["athlete_id"],
            athlete_name=extracted.get("athlete_name"),
            activity_id=extracted["activity_id"],
            source_url=source_url,
            status="REJECTED",
            rejection_reason="Strava Athlete ID is already verified to another participant.",
            reviewed_by="SYSTEM_CONFLICT",
            reviewed_at=utc_now(),
            payload=extracted,
        )
        session.add(conflict)
        session.commit()
        raise DomainError(
            "STRAVA_ATHLETE_CONFLICT",
            "This Strava account is already verified to another participant.",
            409,
        )

    row = StravaAccountVerification(
        participant_id=participant.id,
        athlete_id=extracted["athlete_id"],
        athlete_name=extracted.get("athlete_name"),
        activity_id=extracted["activity_id"],
        source_url=source_url,
        status="PENDING",
        payload=extracted,
    )
    session.add(row)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        pending = session.scalar(
            select(StravaAccountVerification)
            .where(
                StravaAccountVerification.participant_id == participant.id,
                StravaAccountVerification.status == "PENDING",
            )
            .order_by(StravaAccountVerification.created_at.desc())
        )
        if not pending:
            raise
        row = pending
    return success(request, _strava_verification_status_payload(session, participant))


@router.post("/activity-import/preview")
def activity_import_preview(
    request: Request,
    payload: ActivityImportLinkRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "ACTIVITY_IMPORT_ENABLED")
    return success(request, _activity_import_preview(session, participant, payload.url))


@router.post("/activity-import/submit")
def activity_import_submit(
    request: Request,
    payload: ActivityImportLinkRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "ACTIVITY_IMPORT_ENABLED")
    if not _active_strava_mapping(session, participant):
        raise DomainError(
            "STRAVA_ACCOUNT_NOT_VERIFIED",
            "Verify your Strava account before importing an activity link.",
            403,
        )
    source_url = _validate_activity_import_url(payload.url)
    queue_key = _activity_import_queue_key(source_url)
    existing_submission = session.scalar(
        select(ActivityImportSubmission)
        .where(
            ActivityImportSubmission.participant_id == participant.id,
            ActivityImportSubmission.source_url == source_url,
        )
        .order_by(ActivityImportSubmission.created_at.desc())
    )
    if existing_submission:
        if existing_submission.status == "FAILED":
            existing_submission.status = "QUEUED"
            existing_submission.failure_reason = None
            session.commit()
        return success(
            request,
            {
                "status": existing_submission.status,
                "submission_id": str(existing_submission.id),
                "activity": existing_submission.payload,
            },
        )
    row = ActivityImportSubmission(
        participant_id=participant.id,
        activity_id=queue_key,
        athlete_id="PENDING",
        source_url=source_url,
        payload={"source_url": source_url, "queue_key": queue_key},
        status="QUEUED",
    )
    session.add(row)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        row = session.scalar(
            select(ActivityImportSubmission).where(
                ActivityImportSubmission.activity_id == queue_key
            )
        )
        if not row:
            raise
    return success(
        request,
        {
            "status": row.status,
            "submission_id": str(row.id),
            "activity": row.payload,
        },
    )


@router.get("/activity-import/history")
def activity_import_history(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "ACTIVITY_IMPORT_ENABLED")
    rows = session.scalars(
        select(ActivityImportSubmission)
        .where(ActivityImportSubmission.participant_id == participant.id)
        .order_by(ActivityImportSubmission.created_at.desc())
        .limit(50)
    ).all()
    return success(
        request,
        {
            "items": [
                _activity_import_submission_payload(session, row, participant_view=True)
                for row in rows
            ]
        },
    )


def _ocr_payload(
    session: Session, row: ActivityImportSubmission, *, participant_view: bool = False
) -> dict:
    data = row.extracted_data or row.payload or {}
    imported_activity = (
        session.get(Activity, row.imported_activity_id) if row.imported_activity_id else None
    )
    payload = {
        "id": str(row.id),
        "source_kind": row.source_kind,
        "status": player_submission_status(row) if participant_view else row.status,
        "processing_status": row.processing_status,
        "validation_status": row.validation_status,
        "approval_status": row.approval_status,
        "created_at": row.created_at.isoformat(),
        "confirmed_at": row.confirmed_at.isoformat() if row.confirmed_at else None,
        "activity": data,
        "validation_reasons": row.validation_reasons or [],
        "confidence": row.confidence or {},
        "failure_reason": row.failure_reason,
        "rejection_reason": row.rejection_reason,
        "approval_reason": row.approval_reason,
        "gameplay_eligible": (
            bool(imported_activity.gameplay_eligible) if imported_activity else None
        ),
        "history_only": (
            not imported_activity.gameplay_eligible if imported_activity else None
        ),
    }
    if participant_view:
        payload["quota"] = daily_quota_remaining(
            session, session.get(Participant, row.participant_id)
        )
        return payload
    participant = session.get(Participant, row.participant_id)
    membership = session.scalar(
        select(ParticipantMembership)
        .where(
            ParticipantMembership.participant_id == row.participant_id,
            ParticipantMembership.current.is_(True),
        )
        .order_by(ParticipantMembership.valid_from.desc())
    )
    guild = session.get(Guild, membership.guild_id) if membership else None
    payload.update(
        {
            "participant_id": str(participant.public_id) if participant else None,
            "nickname": participant.nickname if participant else None,
            "nik": participant.nik if participant else None,
            "guild": (guild.display_name or guild.name) if guild else None,
            "raw_ocr_text": row.raw_ocr_text,
        }
    )
    return payload


@router.get("/ocr-import/capability")
def ocr_import_capability(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    enabled = configuration_enabled(session, "OCR_SUBMISSION_ENABLED", False)
    return success(
        request,
        {
            "enabled": enabled,
            "method": "LOCAL_TESSERACT",
            "message": "Screenshot Import is available."
            if enabled
            else "Screenshot Import is disabled by an administrator.",
            "quota": daily_quota_remaining(session, participant),
        },
    )


def _process_ocr_submission_content(
    session: Session,
    row: ActivityImportSubmission,
    participant: Participant,
    content: bytes,
    screenshot_sha256: str,
) -> None:
    text, raw_result = run_tesseract(content, settings.ocr_tesseract_command)
    parsed = extract_activity(text, raw_result)
    extracted = parsed["extracted"]
    validation_input = {**extracted, "submission_id": str(row.id)}
    validation_status, reasons = validate_extracted(
        session,
        participant,
        validation_input,
        parsed["confidence"],
        screenshot_sha256,
    )
    row.raw_ocr_text = text
    row.raw_ocr_result = raw_result
    row.extracted_data = extracted
    row.screenshot_sha256 = screenshot_sha256
    row.payload = {"source_kind": "OCR_IMPORT", **extracted}
    row.confidence = parsed["confidence"]
    row.validation_status = validation_status
    row.validation_reasons = reasons
    row.processing_status = "COMPLETED"
    row.approval_status = "PENDING"
    row.status = "DUPLICATE" if validation_status == "DUPLICATE" else "READY"
    if extracted.get("missing_required_fields"):
        row.processing_status = "FAILED"
        row.status = "FAILED"
        row.failure_reason = "Required fields not readable: " + ", ".join(
            extracted["missing_required_fields"]
        )


@router.post("/ocr-import/upload")
def ocr_import_upload(
    request: Request,
    file: UploadFile = File(...),
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "OCR_SUBMISSION_ENABLED")
    content = file.file.read(settings.ocr_max_bytes + 1)
    try:
        validate_upload(
            content,
            file.content_type,
            settings.ocr_max_bytes,
            settings.ocr_max_width,
            settings.ocr_max_height,
        )
    except OCRExtractionError as exc:
        raise DomainError("OCR_UPLOAD_INVALID", str(exc), 422) from exc
    row_id = uuid4()
    row = ActivityImportSubmission(
        id=row_id,
        participant_id=participant.id,
        activity_id=f"ocr:{row_id}",
        athlete_id="AUTHENTICATED",
        source_url=f"ocr://{row_id}",
        payload={"source_kind": "OCR_IMPORT"},
        status="PROCESSING",
        source_kind="OCR_IMPORT",
        processing_status="PROCESSING",
        approval_status="PENDING",
    )
    session.add(row)
    session.commit()
    try:
        _process_ocr_submission_content(
            session, row, participant, content, sha256(content).hexdigest()
        )
    except OCRExtractionError as exc:
        row.processing_status = "FAILED"
        row.status = "FAILED"
        row.approval_status = "PENDING"
        row.failure_reason = str(exc)[:500]
    session.commit()
    return success(request, {"submission": _ocr_payload(session, row, participant_view=True)})


@router.get("/ocr-import/history")
def ocr_import_history(
    request: Request,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "OCR_SUBMISSION_ENABLED")
    rows = session.scalars(
        select(ActivityImportSubmission)
        .where(
            ActivityImportSubmission.participant_id == participant.id,
            ActivityImportSubmission.source_kind == "OCR_IMPORT",
        )
        .order_by(ActivityImportSubmission.created_at.desc())
        .limit(50)
    ).all()
    return success(
        request,
        {
            "items": [_ocr_payload(session, row, participant_view=True) for row in rows],
            "quota": daily_quota_remaining(session, participant),
        },
    )


@router.post("/ocr-import/{submission_id}/confirm")
def ocr_import_confirm(
    request: Request,
    submission_id: str,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "OCR_SUBMISSION_ENABLED")
    session.execute(
        select(Participant).where(Participant.id == participant.id).with_for_update()
    ).scalar_one()
    row = session.scalar(
        select(ActivityImportSubmission)
        .where(
            ActivityImportSubmission.id == submission_id,
            ActivityImportSubmission.participant_id == participant.id,
            ActivityImportSubmission.source_kind == "OCR_IMPORT",
        )
        .with_for_update()
    )
    if not row:
        raise DomainError("OCR_SUBMISSION_NOT_FOUND", "OCR submission not found.", 404)
    if row.processing_status != "COMPLETED" or row.status != "READY":
        raise DomainError("OCR_SUBMISSION_NOT_READY", "Wait for OCR processing to finish.", 409)
    extracted = dict(row.extracted_data or {})
    extracted["submission_id"] = str(row.id)
    validation_status, reasons = validate_extracted(
        session, participant, extracted, row.confidence or {}, row.screenshot_sha256
    )
    row.validation_status = validation_status
    row.validation_reasons = reasons
    if validation_status == "DUPLICATE":
        row.status = "DUPLICATE"
        row.approval_status = "PENDING"
        session.commit()
        return success(request, {"submission": _ocr_payload(session, row, participant_view=True)})
    quota = daily_quota_remaining(session, participant)
    if quota["remaining"] <= 0:
        raise DomainError(
            "OCR_DAILY_LIMIT_REACHED", "Daily screenshot submission limit reached.", 429
        )
    row.confirmed_at = utc_now()
    row.status = "PENDING_REVIEW"
    row.approval_status = "PENDING"
    session.commit()
    return success(request, {"submission": _ocr_payload(session, row, participant_view=True)})


@router.get("/admin/ocr-submissions")
def admin_get_ocr_submissions(
    request: Request,
    q: str = "",
    validation_status: str = "",
    approval_status: str = "",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "activities.read")
    filters = [ActivityImportSubmission.source_kind == "OCR_IMPORT"]
    if validation_status.strip():
        filters.append(
            ActivityImportSubmission.validation_status == validation_status.strip().upper()
        )
    if approval_status.strip():
        filters.append(ActivityImportSubmission.approval_status == approval_status.strip().upper())
    if q.strip():
        participants = select(Participant.id).where(
            or_(
                Participant.nik.ilike(f"%{q.strip()}%"),
                Participant.nickname.ilike(f"%{q.strip()}%"),
            )
        )
        filters.append(ActivityImportSubmission.participant_id.in_(participants))
    rows = session.scalars(
        select(ActivityImportSubmission)
        .where(*filters)
        .order_by(ActivityImportSubmission.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    counts = {
        key: int(
            session.scalar(
                select(func.count(ActivityImportSubmission.id)).where(
                    *filters, ActivityImportSubmission.validation_status == value
                )
            )
            or 0
        )
        for key, value in (("good", "GOOD"), ("review", "REVIEW"), ("duplicate", "DUPLICATE"))
    }
    counts["total"] = int(
        session.scalar(select(func.count(ActivityImportSubmission.id)).where(*filters)) or 0
    )
    return success(
        request,
        {
            "items": [_ocr_payload(session, row) for row in rows],
            "total": counts["total"],
            "summary": counts,
            "limit": limit,
            "offset": offset,
        },
    )


def _approve_ocr_submission(
    session: Session, principal: dict, row: ActivityImportSubmission, reason: str | None = None
) -> dict:
    if row.source_kind != "OCR_IMPORT":
        raise DomainError("OCR_SUBMISSION_INVALID", "Submission is not an OCR import.", 409)
    row = session.scalar(
        select(ActivityImportSubmission)
        .where(ActivityImportSubmission.id == row.id)
        .with_for_update()
    )
    if row.status == "APPROVED":
        return _ocr_payload(session, row)
    if row.validation_status == "DUPLICATE" or row.status == "DUPLICATE":
        row.status = "DUPLICATE"
        session.commit()
        return _ocr_payload(session, row)
    if row.validation_status == "REVIEW" and not (reason or "").strip():
        raise DomainError(
            "OCR_APPROVAL_REASON_REQUIRED",
            "An approval reason is required for REVIEW submissions.",
            422,
        )
    participant = session.get(Participant, row.participant_id)
    extracted = dict(row.extracted_data or {})
    validation_status, reasons = validate_extracted(
        session, participant, extracted, row.confidence or {}, row.screenshot_sha256
    )
    row.validation_status = validation_status
    row.validation_reasons = reasons
    if validation_status == "DUPLICATE" or extracted.get("missing_required_fields"):
        row.status = "DUPLICATE" if validation_status == "DUPLICATE" else "REJECTED"
        row.failure_reason = (
            "Required fields must be corrected before approval."
            if extracted.get("missing_required_fields")
            else None
        )
        session.commit()
        return _ocr_payload(session, row)
    started_at = _activity_started_at(extracted)
    result = submit_activity(
        session,
        participant,
        {
            "activity_id": row.activity_id,
            "idempotency_key": f"ocr:{row.id}",
            "source_system": "ocr_import",
            "started_at": started_at,
            "ended_at": started_at + timedelta(seconds=int(extracted["duration_seconds"])),
            "duration_seconds": int(extracted["duration_seconds"]),
            "distance_km": extracted["distance_km"],
            "source_url": None,
        },
    )
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    row.approval_reason = reason
    row.approval_status = "APPROVED"
    row.status = "APPROVED" if result.get("status") == "SAVED" else "DUPLICATE"
    row.imported_activity_id = result.get("activity_id")
    from .admin_services import _audit

    _audit(
        session,
        principal,
        "ocr_submission.approve",
        "ocr_submission",
        str(row.id),
        "SUCCESS",
        {"reason": reason},
    )
    session.commit()
    return _ocr_payload(session, row)


@router.post("/admin/ocr-submissions/{submission_id}/approve")
def admin_approve_ocr_submission(
    request: Request,
    submission_id: str,
    payload: OCRApprovalRequest = OCRApprovalRequest(),
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    row = session.get(ActivityImportSubmission, submission_id)
    if not row:
        raise DomainError("OCR_SUBMISSION_NOT_FOUND", "OCR submission not found.", 404)
    return success(request, _approve_ocr_submission(session, principal, row, payload.reason))


@router.post("/admin/ocr-submissions/bulk-approve")
def admin_bulk_approve_ocr_submissions(
    request: Request, payload: ActivityImportBulkRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    operation = uuid4().hex
    items = []
    for submission_id in payload.submission_ids:
        row = session.get(ActivityImportSubmission, submission_id)
        if not row:
            items.append({"id": submission_id, "status": "FAILED", "reason": "NOT_FOUND"})
            continue
        row.bulk_operation_id = operation
        try:
            items.append(_approve_ocr_submission(session, principal, row, payload.reason))
        except Exception as exc:
            session.rollback()
            items.append({"id": submission_id, "status": "FAILED", "reason": str(exc)[:200]})
    return success(
        request,
        {
            "operation_id": operation,
            "items": items,
            "selected": len(payload.submission_ids),
            "approved": sum(item.get("status") == "APPROVED" for item in items),
            "failed": sum(item.get("status") == "FAILED" for item in items),
        },
    )


@router.post("/admin/ocr-submissions/{submission_id}/reject")
def admin_reject_ocr_submission(
    request: Request,
    submission_id: str,
    payload: ActivityImportRejectRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    row = session.get(ActivityImportSubmission, submission_id)
    if not row or row.source_kind != "OCR_IMPORT":
        raise DomainError("OCR_SUBMISSION_NOT_FOUND", "OCR submission not found.", 404)
    row.status = "REJECTED"
    row.approval_status = "REJECTED"
    row.rejection_reason = payload.reason.strip()
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    from .admin_services import _audit

    _audit(
        session,
        principal,
        "ocr_submission.reject",
        "ocr_submission",
        str(row.id),
        "SUCCESS",
        {"reason": row.rejection_reason},
    )
    session.commit()
    return success(request, _ocr_payload(session, row))


@router.patch("/admin/ocr-submissions/{submission_id}")
def admin_correct_ocr_submission(
    request: Request,
    submission_id: str,
    payload: OCRCorrectionRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    row = session.get(ActivityImportSubmission, submission_id)
    if not row or row.source_kind != "OCR_IMPORT":
        raise DomainError("OCR_SUBMISSION_NOT_FOUND", "OCR submission not found.", 404)
    before = dict(row.extracted_data or {})
    after = {
        key: value
        for key, value in {**before, **payload.model_dump(exclude_none=True)}.items()
        if value is not None
    }
    if "distance_km" in after:
        after["distance_km"] = float(after["distance_km"])
    row.extracted_data = after
    row.payload = {"source_kind": "OCR_IMPORT", **after}
    row.status = "READY"
    row.processing_status = "COMPLETED"
    row.validation_status, row.validation_reasons = validate_extracted(
        session,
        session.get(Participant, row.participant_id),
        after,
        row.confidence or {"overall": 1},
        row.screenshot_sha256,
    )
    from .admin_services import _audit

    _audit(
        session,
        principal,
        "ocr_submission.correct",
        "ocr_submission",
        str(row.id),
        "SUCCESS",
        {"before": before, "after": after},
    )
    session.commit()
    return success(request, _ocr_payload(session, row))


@router.post("/activities")
def post_activity(
    request: Request,
    payload: ActivityRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    values = payload.model_dump()
    if values.get("source_system", "manual").strip().lower() == "manual":
        raise DomainError(
            "MANUAL_ACTIVITY_ADMIN_ONLY",
            "Manual activity creation is restricted to Admin Center.",
            403,
        )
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
    ranking: str = "SEASON",
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    return success(request, guild_summary(session, participant, ranking))


@router.get("/leaderboard")
def get_leaderboard(
    request: Request,
    scope: str = "GLOBAL",
    metric: str = "TOTAL_XP",
    ranking: str = "SEASON",
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    if ranking.upper() == "SEASON":
        seasonal = season_leaderboard(session, participant, scope, metric)
        if seasonal is not None:
            return success(request, seasonal)
    result = leaderboard(session, participant, scope, metric)
    result["ranking"] = "LIFETIME"
    result["season"] = None
    return success(request, result)


@router.post("/attendance/check-in")
def post_attendance(
    request: Request,
    payload: AttendanceRequest,
    participant: Participant = Depends(participant_dependency),
    session: Session = Depends(get_db_session),
):
    require_run_feature(session, "ATTENDANCE_ENABLED")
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
            "must_change_password": principal["must_change_password"],
        },
    )


@router.post("/admin/auth/password")
def admin_change_password(
    request: Request,
    payload: AdminPasswordChangeRequest,
    session: Session = Depends(get_db_session),
):
    principal = current_admin(session, admin_token_from_request(request))
    change_admin_password(session, principal, payload.current_password, payload.new_password)
    return success(request, {"changed": True})


@router.get("/admin/users")
def admin_get_users(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "admin.users.read")
    return success(request, {"items": list_admin_users(session)})


@router.post("/admin/users")
def admin_create_user(
    request: Request,
    payload: AdminUserCreateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "admin.users.write")
    return success(
        request,
        create_admin_user(
            session, principal, payload.username, payload.temporary_password, payload.role
        ),
    )


@router.patch("/admin/users/{user_id}")
def admin_update_user(
    request: Request,
    user_id: str,
    payload: AdminUserUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "admin.users.write")
    return success(
        request,
        update_admin_user(session, principal, user_id, payload.model_dump(exclude_none=True)),
    )


@router.get("/admin/dashboard")
def admin_get_dashboard(
    request: Request,
    from_date: str | None = None,
    to_date: str | None = None,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    start_at = parse_datetime(f"{from_date}T00:00:00+07:00") if from_date else None
    end_at = parse_datetime(f"{to_date}T23:59:59+07:00") if to_date else None
    if start_at and end_at and end_at < start_at:
        raise DomainError("INVALID_DATE_RANGE", "End date must be on or after start date.")
    return success(request, admin_dashboard(session, start_at, end_at))


@router.get("/admin/reports")
def admin_get_reports(
    request: Request,
    from_date: str | None = None,
    to_date: str | None = None,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    start_at = parse_datetime(f"{from_date}T00:00:00+07:00") if from_date else None
    end_at = parse_datetime(f"{to_date}T23:59:59+07:00") if to_date else None
    if start_at and end_at and end_at < start_at:
        raise DomainError("INVALID_DATE_RANGE", "End date must be on or after start date.")
    return success(request, admin_dashboard(session, start_at, end_at))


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
            "gameplay_settings": gameplay_settings_payload(session),
        },
    )


@router.get("/admin/seasons")
def admin_get_seasons(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    return success(request, season_management_payload(session))


@router.post("/admin/seasons")
def admin_create_season(
    request: Request,
    payload: AdminSeasonRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    return success(
        request,
        create_season(session, principal, payload.name, payload.start_date, payload.end_date),
    )


@router.patch("/admin/seasons/{season_id}")
def admin_update_season(
    request: Request,
    season_id: str,
    payload: AdminSeasonRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    return success(
        request,
        update_season(
            session,
            principal,
            season_id,
            payload.name,
            payload.start_date,
            payload.end_date,
        ),
    )


@router.get("/admin/seasons/{season_id}")
def admin_get_season_detail(
    request: Request, season_id: str, session: Session = Depends(get_db_session)
):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    return success(request, season_detail(session, season_id))


@router.post("/admin/seasons/{season_id}/activate")
def admin_activate_season(
    request: Request, season_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    if principal["role"] != "SUPER_ADMIN":
        raise DomainError("SUPER_ADMIN_REQUIRED", "Only SUPER_ADMIN can activate a season.", 403)
    return success(request, activate_season(session, principal, season_id))


@router.post("/admin/seasons/transition-preview")
def admin_season_transition_preview(
    request: Request,
    payload: AdminSeasonTransitionRequest,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    return success(
        request,
        transition_preview(
            session,
            payload.current_season_id,
            payload.name,
            payload.start_date,
            payload.end_date,
        ),
    )


@router.post("/admin/seasons/transition")
def admin_season_transition(
    request: Request,
    payload: AdminSeasonTransitionRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    if principal["role"] != "SUPER_ADMIN":
        raise DomainError("SUPER_ADMIN_REQUIRED", "Only SUPER_ADMIN can reset a season.", 403)
    return success(
        request,
        transition_season(
            session,
            principal,
            payload.current_season_id,
            payload.name,
            payload.start_date,
            payload.end_date,
            payload.confirmation,
        ),
    )


@router.get("/admin/characters")
def admin_get_characters(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "character.read")
    return success(request, admin_character_config(session))


@router.post("/admin/characters/draft")
def admin_save_character_draft(
    request: Request,
    payload: AdminCharacterDraftRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "character.write")
    rows = [row.model_dump() for row in payload.characters]
    return success(request, save_character_draft(session, principal["actor"], rows))


@router.post("/admin/characters/preview")
def admin_preview_characters(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "character.read")
    return success(request, preview_character_draft(session))


@router.post("/admin/characters/apply")
def admin_apply_characters(
    request: Request,
    payload: AdminCharacterApplyRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "character.write")
    return success(request, apply_character_draft(session, principal["actor"], payload.confirmed))


@router.get("/admin/characters/audit")
def admin_character_audit(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "character.read")
    return success(request, {"items": character_audit(session)})


@router.get("/admin/auras")
def admin_get_auras(
    request: Request,
    q: str = "",
    category: str = "ALL",
    rarity: str = "ALL",
    active: str = "ALL",
    slot: str = "ALL",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "aura.read")
    return success(
        request,
        list_auras(
            session,
            query=q,
            category=category,
            rarity=rarity,
            active=active,
            slot=slot,
            limit=limit,
            offset=offset,
        ),
    )


@router.patch("/admin/auras/{aura_id}")
def admin_update_aura(
    request: Request,
    aura_id: str,
    payload: AdminAuraUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "aura.write")
    return success(
        request,
        {"aura": update_aura(session, principal, aura_id, payload.model_dump(exclude_unset=True))},
    )


@router.get("/admin/auras/{aura_id}/preview")
def admin_preview_aura(
    request: Request,
    aura_id: str,
    character_id: str | None = None,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "aura.read")
    return success(request, preview_aura(session, aura_id, character_id))


@router.post("/admin/auras/{aura_id}/grant")
def admin_grant_aura(
    request: Request,
    aura_id: str,
    payload: AdminTitleGrantRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "aura.write")
    return success(request, manual_grant_aura(session, principal, aura_id, payload.participant_query))


@router.get("/admin/titles")
def admin_get_titles(
    request: Request,
    q: str = "",
    family: str = "ALL",
    display_type: str = "ALL",
    active: str = "ALL",
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "title.read")
    return success(
        request,
        list_admin_titles(
            session, query=q, family=family, display_type=display_type, active=active
        ),
    )


@router.post("/admin/titles")
def admin_create_title(
    request: Request,
    payload: AdminTitleRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "title.write")
    return success(request, {"title": create_title(session, principal, payload.model_dump())})


@router.patch("/admin/titles/{title_id}")
def admin_update_title(
    request: Request,
    title_id: str,
    payload: AdminTitleUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "title.write")
    return success(
        request,
        {
            "title": update_title(
                session, principal, title_id, payload.model_dump(exclude_unset=True)
            )
        },
    )


@router.get("/admin/titles/{title_id}/owners")
def admin_title_owners(
    request: Request,
    title_id: str,
    q: str = "",
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "title.read")
    return success(request, {"items": list_title_owners(session, title_id, q)})


@router.post("/admin/titles/{title_id}/grant")
def admin_grant_title(
    request: Request,
    title_id: str,
    payload: AdminTitleGrantRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "title.write")
    return success(
        request,
        manual_grant_title(session, principal, title_id, payload.participant_query),
    )


@router.post("/admin/levels")
def admin_create_level(
    request: Request, payload: AdminLevelRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "levels.write")
    if payload.level < 1 or payload.required_total_xp < 0:
        raise DomainError("INVALID_LEVEL", "Level and XP threshold must be positive.")
    existing = session.get(Level, payload.level)
    if existing:
        existing.name = payload.name.strip()
        existing.required_total_xp = payload.required_total_xp
        existing.active = payload.active
        level = existing
    else:
        level = Level(
            level=payload.level,
            name=payload.name.strip(),
            required_total_xp=payload.required_total_xp,
            active=payload.active,
        )
        session.add(level)
    conflict = session.scalar(
        select(Level).where(
            Level.required_total_xp == payload.required_total_xp,
            Level.level != payload.level,
        )
    )
    if conflict:
        raise DomainError(
            "LEVEL_THRESHOLD_DUPLICATE", "XP threshold is already used by another level.", 409
        )
    from .admin_services import _audit

    _audit(session, principal, "level.upsert", "level", str(payload.level), "SUCCESS")
    session.commit()
    return success(request, {"level": payload.level})


def _upsert_configuration(
    session: Session,
    principal: dict,
    key: str,
    value: str,
    data_type: str = "string",
    description: str | None = None,
    active: bool = True,
) -> Configuration:
    latest = session.scalar(
        select(Configuration)
        .where(Configuration.config_key == key)
        .order_by(Configuration.version.desc())
    )
    if latest:
        latest.active = False
        version = latest.version + 1
    else:
        version = 1
    row = Configuration(
        config_key=key,
        config_value=value.strip(),
        data_type=data_type.strip().lower(),
        description=description,
        version=version,
        active=active,
    )
    session.add(row)
    session.flush()
    _audit(
        session,
        principal,
        "configuration.upsert",
        "configuration",
        str(row.id),
        "SUCCESS",
        {"key": key, "version": version},
    )
    return row


@router.post("/admin/configuration")
def admin_create_configuration(
    request: Request,
    payload: AdminConfigurationRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    key = payload.key.strip()
    if not key or not payload.value.strip():
        raise DomainError("INVALID_CONFIGURATION", "Configuration key and value are required.")
    if key == "OCR_DAILY_SUBMISSION_LIMIT":
        try:
            ocr_limit = int(payload.value.strip())
        except ValueError as exc:
            raise DomainError(
                "INVALID_CONFIGURATION",
                "OCR daily submission limit must be a whole number from 1 to 100.",
            ) from exc
        if not 1 <= ocr_limit <= 100:
            raise DomainError(
                "INVALID_CONFIGURATION",
                "OCR daily submission limit must be a whole number from 1 to 100.",
            )
    row = _upsert_configuration(
        session,
        principal,
        key,
        payload.value,
        payload.data_type,
        payload.description,
        payload.active,
    )
    session.commit()
    return success(request, {"key": key, "version": row.version})


@router.post("/admin/gameplay-settings/preview")
def admin_preview_gameplay_xp(
    request: Request,
    payload: AdminGameplayXpPreviewRequest,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "dashboard.read")
    rate = payload.xp_per_km
    if rate is None:
        rate = _config_decimal(session, "gameplay.xp_per_km", DEFAULT_XP_PER_KM)
    distance = payload.distance_km
    return success(
        request,
        {
            "distance_km": str(distance),
            "xp_per_km": str(rate),
            "raw_xp": str(distance * rate),
            "xp_awarded": activity_xp(distance, "COMPLETED", rate),
            "rounding": "ROUND_HALF_UP",
            "formula": "distance_km × xp_per_km, rounded HALF_UP",
            "minimum_valid_run_distance_km": str(
                _config_decimal(session, "gameplay.min_distance_km", Decimal("1.0"))
            ),
            "daily_base_xp_cap_active": False,
            "minimum_distance_to_earn_xp_active": False,
        },
    )


@router.post("/admin/gameplay-settings")
def admin_save_gameplay_settings(
    request: Request,
    payload: AdminGameplaySettingsRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    if payload.nickname_max_length < payload.nickname_min_length:
        raise DomainError(
            "INVALID_NICKNAME_CONFIGURATION",
            "Maximum nickname length must be greater than or equal to the minimum.",
        )
    values = [
        (
            "gameplay.xp_per_km",
            str(payload.xp_per_km),
            "decimal",
            "XP awarded per accepted activity kilometer.",
        ),
        (
            "gameplay.min_distance_km",
            str(payload.minimum_valid_run_distance_km),
            "decimal",
            "Minimum distance counted by TOTAL_RUNS quest progress.",
        ),
        (
            "gameplay.activity_cutoff_date",
            payload.gameplay_cutoff_date.isoformat(),
            "date",
            "Activities before this Asia/Jakarta date remain history-only.",
        ),
        (
            "OCR_DAILY_SUBMISSION_LIMIT",
            str(payload.ocr_daily_submission_limit),
            "integer",
            "Maximum confirmed OCR submissions per participant per Jakarta day.",
        ),
        (
            "gameplay.nickname_min_length",
            str(payload.nickname_min_length),
            "integer",
            "Minimum nickname length for new or updated nicknames.",
        ),
        (
            "gameplay.nickname_max_length",
            str(payload.nickname_max_length),
            "integer",
            "Maximum nickname length for new or updated nicknames.",
        ),
        (
            "gameplay.nickname_allow_spaces",
            str(payload.nickname_allow_spaces).lower(),
            "boolean",
            "Allow spaces after nickname whitespace normalization.",
        ),
        (
            "gameplay.nickname_allow_numbers",
            str(payload.nickname_allow_numbers).lower(),
            "boolean",
            "Allow numeric characters in nicknames.",
        ),
    ]
    for key, value, data_type, description in values:
        _upsert_configuration(session, principal, key, value, data_type, description)
    session.commit()
    return success(request, gameplay_settings_payload(session))


@router.post("/admin/gameplay-settings/recalculation-preview")
def admin_preview_gameplay_recalculation(
    request: Request,
    payload: AdminGameplayRecalculationPreviewRequest,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "config.write")
    return success(request, preview_activity_recalculation(session, payload.cutoff_date))


@router.post("/admin/gameplay-settings/recalculate")
def admin_recalculate_gameplay(
    request: Request,
    payload: AdminGameplayRecalculationRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "config.write")
    result = recalculate_activity_gameplay(
        session, payload.cutoff_date, payload.preview_fingerprint
    )
    _audit(
        session,
        principal,
        "gameplay.recalculate",
        "activity_gameplay",
        payload.cutoff_date.isoformat(),
        "SUCCESS",
        result,
    )
    session.commit()
    return success(request, result)


@router.post("/admin/attendance-rewards")
def admin_create_attendance_reward(
    request: Request,
    payload: AdminAttendanceRewardRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "attendance.write")
    if payload.milestone < 0 or payload.xp_delta < 0:
        raise DomainError("INVALID_ATTENDANCE_REWARD", "Milestone and XP must be non-negative.")
    row = AttendanceRewardRule(
        event_id=payload.event_id,
        reward_type=payload.reward_type.strip(),
        milestone=payload.milestone,
        xp_delta=payload.xp_delta,
        status=payload.status.strip().lower(),
    )
    session.add(row)
    session.flush()
    from .admin_services import _audit

    _audit(
        session, principal, "attendance_reward.create", "attendance_reward", str(row.id), "SUCCESS"
    )
    session.commit()
    return success(request, {"id": str(row.id)})


@router.post("/admin/xp-adjustments/preview")
def admin_preview_xp_adjustment(
    request: Request,
    payload: AdminXpAdjustmentRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "xp.adjust")
    participant_id, participant_nik, delta = _xp_adjustment_values(payload)
    return success(
        request,
        adjust_xp(session, principal, participant_id, delta, payload.reason, participant_nik),
    )


@router.post("/admin/xp-adjustments")
def admin_commit_xp_adjustment(
    request: Request,
    payload: AdminXpAdjustmentRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "xp.adjust")
    participant_id, participant_nik, delta = _xp_adjustment_values(payload)
    return success(
        request,
        commit_xp_adjustment(
            session,
            principal,
            participant_id,
            delta,
            payload.reason,
            participant_nik,
            payload.idempotency_key,
        ),
    )


@router.get("/admin/participants")
def admin_get_participants(
    request: Request,
    q: str = "",
    status: str | None = None,
    limit: int = Query(50, ge=1, le=100),
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "participants.read")
    return success(
        request,
        list_participants(session, q, status, limit, principal["role"] != "VIEWER"),
    )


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


@router.post("/admin/participants/{participant_id}/pin")
def admin_reset_participant_pin(
    request: Request,
    participant_id: str,
    payload: AdminParticipantPinReset,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(
        request,
        reset_participant_pin(session, principal, participant_id, payload.new_pin),
    )


@router.delete("/admin/participants/{participant_id}")
def admin_archive_participant(
    request: Request, participant_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(request, archive_participant(session, principal, participant_id))


@router.delete("/admin/participants/{participant_id}/permanent")
def admin_delete_participant_permanently(
    request: Request, participant_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(
        request,
        delete_participant_permanently(session, principal, participant_id),
    )


@router.post("/admin/participants/import/preview")
def admin_preview_import(
    request: Request, payload: AdminImportRequest, session: Session = Depends(get_db_session)
):
    require_permission(session, admin_token_from_request(request), "participants.write")
    return success(request, preview_import(session, payload.filename, payload.content))


@router.get("/admin/participants/import/template")
def admin_import_template(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "participants.read")
    return Response(
        content=participant_template_xlsx(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="ora-participants-template.xlsx"'},
    )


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
    principal = require_permission(session, admin_token_from_request(request), "mapping.read")
    return success(request, {"items": list_mappings(session, principal["role"] != "VIEWER")})


@router.get("/admin/strava/athletes")
def admin_get_strava_athletes(
    request: Request,
    q: str = "",
    status: str = "ALL",
    guild: str = "",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "mapping.read")
    return success(request, list_strava_athletes(session, q, status, guild, limit, offset))


@router.post("/admin/strava/athletes")
def admin_register_strava_athlete(
    request: Request,
    payload: AdminStravaAthleteCreate,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    return success(
        request,
        register_strava_athlete(session, principal, payload.athlete_id, payload.athlete_name),
    )


@router.get("/admin/strava/activity-history")
def admin_get_strava_activity_history(
    request: Request,
    q: str = "",
    status: str = "ALL",
    guild: str = "",
    from_date: str = "",
    to_date: str = "",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "mapping.read")
    return success(
        request,
        list_strava_activity_history(session, q, status, guild, from_date, to_date, limit, offset),
    )


def _strava_verification_admin_payload(
    row: StravaAccountVerification,
    participant: Participant | None,
    athlete: StravaAthlete | None,
    include_nik: bool,
) -> dict:
    return {
        "id": str(row.id),
        "participant_id": str(participant.public_id) if participant else None,
        "participant_nik": participant.nik if participant and include_nik else None,
        "participant_nickname": participant.nickname if participant else None,
        "athlete_id": row.athlete_id,
        "athlete_name": row.athlete_name or (athlete.athlete_name if athlete else None),
        "activity_id": row.activity_id,
        "source_url": row.source_url,
        "status": row.status,
        "rejection_reason": row.rejection_reason,
        "submitted_at": row.created_at.isoformat(),
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
        "reviewed_by": row.reviewed_by,
    }


def _get_strava_verification_for_update(session: Session, verification_id: str):
    row = session.scalar(
        select(StravaAccountVerification)
        .where(StravaAccountVerification.id == verification_id)
        .with_for_update()
    )
    if not row:
        raise DomainError("STRAVA_VERIFICATION_NOT_FOUND", "Strava verification request not found.", 404)
    return row


def _admin_verify_strava_account(
    session: Session,
    principal: dict,
    verification_id: str,
    confirm_change: bool,
) -> dict:
    row = _get_strava_verification_for_update(session, verification_id)
    if row.status == "VERIFIED":
        participant = session.get(Participant, row.participant_id)
        athlete = session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id))
        return _strava_verification_admin_payload(row, participant, athlete, principal["role"] != "VIEWER")
    if row.status != "PENDING":
        raise DomainError("STRAVA_VERIFICATION_NOT_PENDING", "Only pending requests can be verified.", 409)

    athlete_mapping = session.scalar(
        select(StravaAthleteMapping)
        .where(
            StravaAthleteMapping.athlete_id == row.athlete_id,
            StravaAthleteMapping.active.is_(True),
        )
        .with_for_update()
    )
    if athlete_mapping and athlete_mapping.participant_id != row.participant_id:
        raise DomainError(
            "STRAVA_ATHLETE_CONFLICT",
            "Strava Athlete ID is already verified to another participant.",
            409,
        )

    participant_mapping = session.scalar(
        select(StravaAthleteMapping)
        .where(
            StravaAthleteMapping.participant_id == row.participant_id,
            StravaAthleteMapping.active.is_(True),
        )
        .with_for_update()
    )
    if participant_mapping and participant_mapping.athlete_id != row.athlete_id:
        if not confirm_change:
            raise DomainError(
                "STRAVA_BINDING_CHANGE_CONFIRMATION_REQUIRED",
                "Participant already has another verified Strava account. Confirm the binding change.",
                409,
            )
        participant_mapping.active = False
        previous = session.scalar(
            select(StravaAccountVerification)
            .where(
                StravaAccountVerification.participant_id == row.participant_id,
                StravaAccountVerification.athlete_id == participant_mapping.athlete_id,
                StravaAccountVerification.status == "VERIFIED",
            )
            .order_by(StravaAccountVerification.reviewed_at.desc().nullslast())
            .with_for_update()
        )
        if previous:
            previous.status = "REVOKED"
            previous.reviewed_by = principal["actor"]
            previous.reviewed_at = utc_now()

    if not athlete_mapping:
        athlete_mapping = session.scalar(
            select(StravaAthleteMapping)
            .where(
                StravaAthleteMapping.athlete_id == row.athlete_id,
                StravaAthleteMapping.active.is_(False),
            )
            .order_by(StravaAthleteMapping.updated_at.desc())
            .with_for_update()
        )
        if athlete_mapping:
            athlete_mapping.participant_id = row.participant_id
            athlete_mapping.active = True
            athlete_mapping.mapped_by = principal["actor"]
        else:
            athlete_mapping = StravaAthleteMapping(
                athlete_id=row.athlete_id,
                participant_id=row.participant_id,
                active=True,
                mapped_by=principal["actor"],
            )
            session.add(athlete_mapping)

    row.status = "VERIFIED"
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    _audit(
        session,
        principal,
        "strava_verification.verify",
        "strava_account_verification",
        str(row.id),
        "SUCCESS",
        {"athlete_id": row.athlete_id, "participant_id": str(row.participant_id)},
        row.participant_id,
    )
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise DomainError(
            "STRAVA_BINDING_CONFLICT",
            "The Strava binding changed concurrently. Refresh and review the request again.",
            409,
        ) from exc
    participant = session.get(Participant, row.participant_id)
    athlete = session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id))
    return _strava_verification_admin_payload(row, participant, athlete, principal["role"] != "VIEWER")


@router.get("/admin/strava/verifications")
def admin_get_strava_verifications(
    request: Request,
    status: str = "ALL",
    q: str = "",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.read")
    filters = []
    normalized_status = status.strip().upper()
    if normalized_status and normalized_status != "ALL":
        filters.append(StravaAccountVerification.status == normalized_status)
    needle = q.strip()
    statement = (
        select(StravaAccountVerification, Participant, StravaAthlete)
        .join(Participant, Participant.id == StravaAccountVerification.participant_id)
        .outerjoin(StravaAthlete, StravaAthlete.athlete_id == StravaAccountVerification.athlete_id)
    )
    if needle:
        pattern = f"%{needle}%"
        filters.append(
            or_(
                Participant.nik.ilike(pattern),
                Participant.nickname.ilike(pattern),
                StravaAccountVerification.athlete_id.ilike(pattern),
                StravaAccountVerification.athlete_name.ilike(pattern),
                StravaAthlete.athlete_name.ilike(pattern),
            )
        )
    total = session.scalar(
        select(func.count(StravaAccountVerification.id))
        .select_from(StravaAccountVerification)
        .join(Participant, Participant.id == StravaAccountVerification.participant_id)
        .outerjoin(StravaAthlete, StravaAthlete.athlete_id == StravaAccountVerification.athlete_id)
        .where(*filters)
    ) or 0
    rows = session.execute(
        statement.where(*filters)
        .order_by(StravaAccountVerification.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return success(
        request,
        {
            "items": [
                _strava_verification_admin_payload(row, participant, athlete, principal["role"] != "VIEWER")
                for row, participant, athlete in rows
            ],
            "total": total,
            "limit": limit,
            "offset": offset,
        },
    )


@router.post("/admin/strava/verifications/{verification_id}/verify")
def admin_verify_strava_verification(
    request: Request,
    verification_id: str,
    payload: StravaVerificationDecisionRequest = StravaVerificationDecisionRequest(),
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    return success(
        request,
        _admin_verify_strava_account(session, principal, verification_id, payload.confirm_change),
    )


@router.post("/admin/strava/verifications/{verification_id}/reject")
def admin_reject_strava_verification(
    request: Request,
    verification_id: str,
    payload: StravaVerificationRejectRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    row = _get_strava_verification_for_update(session, verification_id)
    if row.status == "VERIFIED":
        raise DomainError("STRAVA_VERIFICATION_ALREADY_VERIFIED", "Revoke the binding before rejecting it.", 409)
    row.status = "REJECTED"
    row.rejection_reason = payload.reason.strip()
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    _audit(session, principal, "strava_verification.reject", "strava_account_verification", str(row.id), "SUCCESS")
    session.commit()
    participant = session.get(Participant, row.participant_id)
    athlete = session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id))
    return success(request, _strava_verification_admin_payload(row, participant, athlete, principal["role"] != "VIEWER"))


@router.post("/admin/strava/verifications/{verification_id}/revoke")
def admin_revoke_strava_verification(
    request: Request,
    verification_id: str,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    row = _get_strava_verification_for_update(session, verification_id)
    if row.status != "VERIFIED":
        raise DomainError("STRAVA_VERIFICATION_NOT_VERIFIED", "Only a verified binding can be revoked.", 409)
    mapping = session.scalar(
        select(StravaAthleteMapping)
        .where(
            StravaAthleteMapping.participant_id == row.participant_id,
            StravaAthleteMapping.athlete_id == row.athlete_id,
            StravaAthleteMapping.active.is_(True),
        )
        .with_for_update()
    )
    if mapping:
        mapping.active = False
    row.status = "REVOKED"
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    _audit(session, principal, "strava_verification.revoke", "strava_account_verification", str(row.id), "SUCCESS")
    session.commit()
    participant = session.get(Participant, row.participant_id)
    athlete = session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id))
    return success(request, _strava_verification_admin_payload(row, participant, athlete, principal["role"] != "VIEWER"))


@router.post("/admin/strava/verifications/{verification_id}/unbind")
def admin_unbind_strava_verification(
    request: Request,
    verification_id: str,
    session: Session = Depends(get_db_session),
):
    """Remove a Strava binding; this destructive mapping action is SUPER_ADMIN-only."""
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    if principal["role"] != "SUPER_ADMIN":
        raise DomainError(
            "SUPER_ADMIN_REQUIRED",
            "Only SUPER_ADMIN can unbind a Strava account.",
            403,
        )
    row = _get_strava_verification_for_update(session, verification_id)
    mapping = session.scalar(
        select(StravaAthleteMapping)
        .where(
            StravaAthleteMapping.participant_id == row.participant_id,
            StravaAthleteMapping.athlete_id == row.athlete_id,
            StravaAthleteMapping.active.is_(True),
        )
        .with_for_update()
    )
    if not mapping and row.status not in {"VERIFIED", "REVOKED"}:
        raise DomainError(
            "STRAVA_BINDING_NOT_ACTIVE",
            "This request has no active Strava binding.",
            409,
        )
    changed = bool(mapping) or row.status != "REVOKED"
    if mapping:
        mapping.active = False
    row.status = "REVOKED"
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    if changed:
        _audit(
            session,
            principal,
            "strava_verification.unbind",
            "strava_account_verification",
            str(row.id),
            "SUCCESS",
        )
    session.commit()
    participant = session.get(Participant, row.participant_id)
    athlete = session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id))
    return success(request, _strava_verification_admin_payload(row, participant, athlete, True))


@router.get("/admin/strava/control/status")
def admin_strava_control_status(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        return success(request, request_control(settings, "GET", "/status"))
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc


@router.get("/admin/strava/control/account")
def admin_strava_control_account(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        result = request_configured_control(
            settings, "POST", "/account/session/check", timeout_seconds=90
        )
        result = _strava_account_envelope(result)
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    return success(request, result)


@router.put("/admin/strava/control/account")
def admin_strava_control_account_update(
    request: Request,
    payload: AdminStravaAccountRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "strava.sync")
    values = payload.model_dump(exclude_none=True)
    if not values:
        raise DomainError(
            "INVALID_STRAVA_ACCOUNT_SETTINGS",
            "At least one account setting is required.",
        )
    try:
        result = request_configured_control(settings, "PUT", "/account", values, timeout_seconds=10)
        result = _strava_account_envelope(result)
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    from .admin_services import _audit

    _audit(session, principal, "strava.account.update", "strava_sync", None, "SUCCESS")
    session.commit()
    return success(request, result)


@router.post("/admin/strava/control/session/check")
def admin_strava_control_session_check(
    request: Request, session: Session = Depends(get_db_session)
):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        result = request_configured_control(
            settings, "POST", "/account/session/check", timeout_seconds=90
        )
        result = _strava_account_envelope(result)
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    return success(request, result)


@router.post("/admin/strava/control/session/reconnect")
def admin_strava_control_session_reconnect(
    request: Request, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "strava.sync")
    try:
        result = request_configured_control(
            settings, "POST", "/account/session/reconnect", timeout_seconds=90
        )
        result = _strava_account_envelope(result)
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    from .admin_services import _audit

    _audit(session, principal, "strava.session.reconnect", "strava_sync", None, "SUCCESS")
    session.commit()
    return success(request, result)


@router.post("/admin/strava/control/account/confirm")
def admin_strava_control_account_confirm(
    request: Request, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "strava.sync")
    try:
        result = request_configured_control(
            settings, "POST", "/account/confirm", timeout_seconds=30
        )
        result = _strava_account_envelope(result)
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    from .admin_services import _audit

    _audit(session, principal, "strava.account.confirm", "strava_sync", None, "SUCCESS")
    session.commit()
    return success(request, result)


@router.get("/admin/strava/control/recovery-history")
def admin_strava_control_recovery_history(
    request: Request,
    limit: int = Query(10, ge=1, le=50),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        result = request_configured_control(
            settings,
            "GET",
            f"/account/recovery-history?limit={limit}&offset={offset}",
            timeout_seconds=10,
        )
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    return success(request, result)


@router.post("/admin/strava/control/sync", status_code=202)
def admin_strava_control_sync(
    request: Request,
    payload: AdminStravaSyncRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "strava.sync")
    try:
        result = request_browser_control(
            settings,
            "POST",
            "/scrape/start",
            {"lookback_days": payload.lookback_days, "max_scrolls": None},
        )
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    from .admin_services import _audit

    _audit(session, principal, "strava.sync.start", "strava_sync", None, "SUCCESS")
    session.commit()
    return success(request, result)


def _validated_strava_job_id(job_id: str) -> str:
    if len(job_id) != 32 or any(
        character not in "0123456789abcdef" for character in job_id.lower()
    ):
        raise DomainError("INVALID_STRAVA_JOB_ID", "Invalid STRAVA_SYNC job identifier.")
    return job_id


@router.get("/admin/strava/control/jobs/{job_id}")
def admin_strava_control_job_status(
    request: Request,
    job_id: str,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        result = request_configured_control(
            settings,
            "GET",
            f"/scrape/status/{_validated_strava_job_id(job_id)}",
        )
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    return success(request, result)


@router.get("/admin/strava/control/jobs/{job_id}/result")
def admin_strava_control_job_result(
    request: Request,
    job_id: str,
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        result = request_configured_control(
            settings,
            "GET",
            f"/scrape/result/{_validated_strava_job_id(job_id)}",
        )
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    return success(request, result)


@router.get("/admin/strava/control/scheduler")
def admin_strava_control_scheduler(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "strava.read")
    try:
        return success(request, request_control(settings, "GET", "/scheduler/settings"))
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc


@router.put("/admin/strava/control/scheduler")
def admin_strava_control_scheduler_update(
    request: Request,
    payload: AdminStravaSchedulerRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "strava.scheduler")
    if payload.timezone != "Asia/Jakarta" or payload.date_scope != "TODAY_ONLY":
        raise DomainError("INVALID_SCHEDULER_SETTINGS", "Asia/Jakarta and TODAY_ONLY are required.")
    try:
        result = request_configured_control(
            settings, "PUT", "/scheduler/settings", payload.model_dump()
        )
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    from .admin_services import _audit

    _audit(session, principal, "strava.scheduler.update", "strava_sync", None, "SUCCESS")
    session.commit()
    return success(request, result)


@router.post("/admin/strava/control/retry")
def admin_strava_control_retry(
    request: Request,
    mode: str = Query("pending", pattern="^(pending|unmapped)$"),
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "strava.retry")
    endpoint = "/ora/retry-unmapped" if mode == "unmapped" else "/ora/retry-pending"
    try:
        result = request_configured_control(settings, "POST", endpoint)
    except StravaControlError as exc:
        raise DomainError("STRAVA_SYNC_UNAVAILABLE", str(exc), 503) from exc
    from .admin_services import _audit

    _audit(session, principal, "strava.retry", "strava_sync", mode, "SUCCESS")
    session.commit()
    return success(request, result)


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
    if not name:
        raise DomainError("INVALID_GUILD", "Guild name is required.")
    existing = session.scalar(select(Guild).where(func.lower(Guild.name) == name.lower()))
    if existing:
        return success(request, {"id": str(existing.id), "name": existing.name})
    guild = Guild(
        name=name,
        display_name=payload.display_name or name,
        description=payload.description,
        sort_order=payload.sort_order,
        status="active",
    )
    session.add(guild)
    session.flush()
    division = Division(
        code=f"GUILD-{guild.id.hex[:12].upper()}",
        name=payload.display_name or name,
        active=True,
    )
    session.add(division)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "guild.create", "guild", str(guild.id), "SUCCESS")
    session.commit()
    return success(
        request, {"id": str(guild.id), "name": guild.name, "division_id": str(division.id)}
    )


@router.patch("/admin/guilds/{guild_id}")
def admin_update_guild(
    request: Request,
    guild_id: str,
    payload: AdminGuildUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    return success(
        request, update_guild(session, principal, guild_id, payload.model_dump(exclude_none=True))
    )


@router.delete("/admin/guilds/{guild_id}")
def admin_delete_guild(request: Request, guild_id: str, session: Session = Depends(get_db_session)):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    guild = session.get(Guild, guild_id)
    if not guild:
        raise DomainError("GUILD_NOT_FOUND", "Guild not found.", 404)
    membership_history_count = (
        session.scalar(
            select(func.count())
            .select_from(ParticipantMembership)
            .where(ParticipantMembership.guild_id == guild.id)
        )
        or 0
    )
    if membership_history_count:
        row_label = "row" if membership_history_count == 1 else "rows"
        raise DomainError(
            "GUILD_HAS_HISTORY",
            f"Guild has {membership_history_count} participant membership history {row_label}; "
            "deactivate it instead of deleting.",
            409,
            fields=[
                {
                    "field": "participant_memberships",
                    "message": (
                        f"{membership_history_count} historical membership {row_label} retained."
                    ),
                },
                {
                    "field": "recommended_action",
                    "message": "Deactivate the guild instead of deleting it.",
                },
            ],
        )
    session.delete(guild)
    from .admin_services import _audit

    _audit(session, principal, "guild.delete", "guild", guild_id, "SUCCESS")
    session.commit()
    return success(request, {"deleted": True})


@router.get("/admin/guilds/{guild_id}/members")
def admin_get_guild_members(
    request: Request, guild_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "participants.read")
    guild = session.get(Guild, guild_id)
    if not guild:
        raise DomainError("GUILD_NOT_FOUND", "Guild not found.", 404)
    members = session.scalars(
        select(Participant)
        .join(ParticipantMembership, ParticipantMembership.participant_id == Participant.id)
        .where(
            ParticipantMembership.guild_id == guild.id,
            ParticipantMembership.current.is_(True),
        )
        .order_by(Participant.nickname)
    ).all()
    return success(
        request,
        {
            "items": [
                participant_summary(session, item, principal["role"] != "VIEWER")
                for item in members
            ]
        },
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
            payload.participant_nik,
            payload.idempotency_key,
            payload.confirmed,
        ),
    )


@router.patch("/admin/strava/mappings/{mapping_id}")
def admin_update_mapping(
    request: Request,
    mapping_id: str,
    payload: AdminMappingUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    from .models import StravaAthleteMapping

    mapping = session.get(StravaAthleteMapping, mapping_id)
    if not mapping:
        raise DomainError("MAPPING_NOT_FOUND", "Mapping not found.", 404)
    was_active = mapping.active
    participant_changed = False
    if payload.active is not None:
        mapping.active = payload.active
    if payload.participant_id:
        participant = session.scalar(
            select(Participant).where(Participant.public_id == payload.participant_id)
        )
        if not participant:
            raise DomainError("PARTICIPANT_NOT_FOUND", "Participant not found.", 404)
        conflict = session.scalar(
            select(StravaAthleteMapping).where(
                StravaAthleteMapping.participant_id == participant.id,
                StravaAthleteMapping.id != mapping.id,
                StravaAthleteMapping.active.is_(True),
            )
        )
        if conflict:
            raise DomainError("MAPPING_PARTICIPANT_CONFLICT", "Participant is already mapped.", 409)
        participant_changed = participant.id != mapping.participant_id
        mapping.participant_id = participant.id
    from .admin_services import _audit

    _audit(session, principal, "mapping.update", "strava_athlete", mapping.athlete_id, "SUCCESS")
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        conflict = session.scalar(
            select(StravaAthleteMapping).where(
                StravaAthleteMapping.participant_id == mapping.participant_id,
                StravaAthleteMapping.id != mapping.id,
                StravaAthleteMapping.active.is_(True),
            )
        )
        if conflict:
            raise DomainError(
                "MAPPING_PARTICIPANT_CONFLICT", "Participant is already mapped.", 409
            ) from None
        raise
    reconciliation = {"processed": 0, "failed": 0}
    if mapping.active and (participant_changed or (payload.active is True and not was_active)):
        from .integrations import reconcile_pending_activities

        reconciliation = reconcile_pending_activities(session, mapping.athlete_id)
    return success(
        request,
        {"id": str(mapping.id), "active": mapping.active, "status": "UPDATED", **reconciliation},
    )


@router.delete("/admin/strava/mappings/{mapping_id}")
def admin_delete_mapping(
    request: Request, mapping_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "mapping.write")
    from .models import StravaAthleteMapping

    mapping = session.get(StravaAthleteMapping, mapping_id)
    if not mapping:
        raise DomainError("MAPPING_NOT_FOUND", "Mapping not found.", 404)
    mapping.active = False
    from .admin_services import _audit

    _audit(
        session, principal, "mapping.deactivate", "strava_athlete", mapping.athlete_id, "SUCCESS"
    )
    session.commit()
    return success(request, {"id": mapping_id, "active": False})


@router.get("/admin/activities")
def admin_get_activities(
    request: Request,
    from_date: str | None = None,
    to_date: str | None = None,
    q: str = "",
    status: str = "",
    source: str = "",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.read")
    filters = []
    if from_date:
        filters.append(Activity.started_at >= parse_datetime(f"{from_date}T00:00:00+07:00"))
    if to_date:
        filters.append(Activity.started_at <= parse_datetime(f"{to_date}T23:59:59+07:00"))
    if status.strip():
        filters.append(Activity.status == status.strip().lower())
    source_filter = source.strip().upper()
    source_groups = {
        "STRAVA_SYNC": {"strava_sync"},
        "STRAVA_LINK_IMPORT": {"strava_import"},
        "LIVE_RUN": {"gps", "offline"},
        "MANUAL_LEGACY": {"manual", "legacy"},
    }
    if source_filter:
        if source_filter not in source_groups:
            raise DomainError(
                "INVALID_ACTIVITY_SOURCE_FILTER", "Unsupported activity source filter."
            )
        filters.append(Activity.source_system.in_(source_groups[source_filter]))
    needle = q.strip()
    if needle:
        participant_ids = select(Participant.id).where(
            or_(Participant.nik.ilike(f"%{needle}%"), Participant.nickname.ilike(f"%{needle}%"))
        )
        filters.append(Activity.participant_id.in_(participant_ids))
    total = session.scalar(select(func.count(Activity.id)).where(*filters)) or 0
    rows = session.scalars(
        select(Activity)
        .where(*filters)
        .order_by(Activity.started_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    items = []
    for row in rows:
        item = activity_payload(row)
        participant = session.get(Participant, row.participant_id)
        item["participant_id"] = str(participant.public_id) if participant else None
        item["nickname"] = participant.nickname if participant else None
        item["duration_minutes"] = round(row.duration_seconds / 60, 2)
        item["source_label"] = (
            "STRAVA SYNC"
            if row.source_system == "strava_sync"
            else "STRAVA LINK IMPORT"
            if row.source_system == "strava_import"
            else "LIVE RUN"
            if row.source_system in {"gps", "offline"}
            else "ADMIN_MANUAL"
            if row.source_system == "manual"
            else row.source_system.upper()
        )
        item["xp_awarded"] = (
            session.scalar(
                select(func.coalesce(func.sum(XPLedger.xp_delta), 0)).where(
                    XPLedger.source_entity == "activity",
                    XPLedger.source_id == str(row.id),
                )
            )
            or 0
        )
        membership = session.scalar(
            select(ParticipantMembership)
            .where(
                ParticipantMembership.participant_id == row.participant_id,
                ParticipantMembership.current.is_(True),
            )
            .order_by(ParticipantMembership.valid_from.desc())
        )
        guild = session.get(Guild, membership.guild_id) if membership else None
        item["guild"] = (guild.display_name or guild.name) if guild else None
        if participant and principal["role"] != "VIEWER":
            item["nik"] = participant.nik
        items.append(item)
    return success(request, {"items": items, "total": total, "limit": limit, "offset": offset})


def _activity_import_user_message(row: ActivityImportSubmission) -> str:
    status = row.status.strip().upper()
    if status in {"QUEUED", "PENDING_REVIEW", "PROCESSING"}:
        return "Your activity is being processed."
    if status in {"DELIVERED", "APPROVED"}:
        return "Activity successfully imported."
    if status == "ALREADY_SYNCED":
        return "This activity is already recorded."
    reason = f"{row.failure_reason or ''} {row.rejection_reason or ''}".lower()
    if "mapp" in reason or "athlete id" in reason:
        return "Please contact your administrator."
    return "Unable to import activity. Please try again later."


def _activity_import_extraction_report(row: ActivityImportSubmission) -> dict:
    """Return a stable, human-readable extraction report for Admin Center."""
    payload = row.payload if isinstance(row.payload, dict) else {}

    def value(key: str, fallback=None):
        current = payload.get(key)
        return fallback if current is None or current == "" else current

    activity_id = value("activity_id", row.activity_id if row.activity_id != "PENDING" else None)
    athlete_id = value("athlete_id", row.athlete_id if row.athlete_id != "PENDING" else None)
    start_date = value("start_date_utc")
    activity_date = value("activity_date")
    required_missing = [
        field
        for field, present in (
            ("activity_id", bool(activity_id)),
            ("athlete_id", bool(athlete_id)),
            ("activity_date", bool(start_date or activity_date)),
            ("distance_km", value("distance_km") is not None),
            ("duration_seconds", value("duration_seconds") is not None),
        )
        if not present
    ]
    optional_missing = [
        field
        for field in (
            "athlete_name",
            "activity_title",
            "activity_type",
            "elapsed_time_seconds",
            "pace_seconds_per_km",
            "elevation_gain_meters",
        )
        if value(field) is None
    ]
    return {
        "status": "READY" if not required_missing else "INCOMPLETE",
        "extracted": not required_missing,
        "missing_required_fields": required_missing,
        "missing_optional_fields": optional_missing,
        "activity_id": activity_id,
        "athlete_id": athlete_id,
        "athlete_name": value("athlete_name"),
        "activity_title": value("activity_title"),
        "activity_type": value("activity_type"),
        "start_date_utc": start_date,
        "activity_date": activity_date,
        "distance_km": value("distance_km"),
        "duration_seconds": value("duration_seconds"),
        "elapsed_time_seconds": value("elapsed_time_seconds"),
        "pace_seconds_per_km": value("pace_seconds_per_km"),
        "elevation_gain_meters": value("elevation_gain_meters"),
        "source_url": value("source_url", row.source_url),
        "submitted_url": row.source_url,
    }


def _activity_import_submission_payload(
    session: Session,
    row: ActivityImportSubmission,
    *,
    participant_view: bool = False,
    participant: Participant | None = None,
    athlete: StravaAthlete | None = None,
) -> dict:
    participant = participant or session.get(Participant, row.participant_id)
    imported_activity = (
        session.get(Activity, row.imported_activity_id) if row.imported_activity_id else None
    )
    if participant_view:
        activity = {
            key: row.payload.get(key)
            for key in (
                "activity_title",
                "activity_type",
                "start_date_utc",
                "activity_date",
                "distance_km",
                "duration_seconds",
                "source_url",
            )
            if key in row.payload
        }
        return {
            "id": str(row.id),
            "source_url": row.source_url,
            "status": row.status,
            "user_message": _activity_import_user_message(row),
            "created_at": row.created_at.isoformat(),
            "activity": activity,
            "gameplay_eligible": (
                bool(imported_activity.gameplay_eligible) if imported_activity else None
            ),
            "history_only": (
                not imported_activity.gameplay_eligible if imported_activity else None
            ),
        }
    athlete = athlete or session.scalar(
        select(StravaAthlete).where(StravaAthlete.athlete_id == row.athlete_id)
    )
    return {
        "id": str(row.id),
        "activity_id": row.activity_id,
        "athlete_id": row.athlete_id,
        "source_url": row.source_url,
        "status": row.status,
        "rejection_reason": row.rejection_reason,
        "failure_reason": row.failure_reason,
        "reviewed_by": row.reviewed_by,
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
        "created_at": row.created_at.isoformat(),
        "participant_id": str(participant.public_id) if participant else None,
        "nik": participant.nik if participant else None,
        "nickname": participant.nickname if participant else None,
        "athlete_name": athlete.athlete_name if athlete else None,
        "activity": row.payload,
        "extraction_report": _activity_import_extraction_report(row),
        "gameplay_eligible": (
            bool(imported_activity.gameplay_eligible) if imported_activity else None
        ),
        "history_only": not imported_activity.gameplay_eligible if imported_activity else None,
    }


@router.get("/admin/activity-imports")
def admin_get_activity_imports(
    request: Request,
    q: str = "",
    status: str = "",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "activities.read")
    base_filters = []
    if status.strip():
        status_filter = ActivityImportSubmission.status == status.strip().upper()
    else:
        status_filter = None
    needle = q.strip()
    if needle:
        participant_ids = select(Participant.id).where(
            or_(Participant.nik.ilike(f"%{needle}%"), Participant.nickname.ilike(f"%{needle}%"))
        )
        base_filters.append(
            or_(
                ActivityImportSubmission.activity_id.ilike(f"%{needle}%"),
                ActivityImportSubmission.athlete_id.ilike(f"%{needle}%"),
                ActivityImportSubmission.participant_id.in_(participant_ids),
            )
        )
    filters = [*base_filters, *([status_filter] if status_filter is not None else [])]
    total = session.scalar(select(func.count(ActivityImportSubmission.id)).where(*filters)) or 0
    status_counts = {
        status_name: count
        for status_name, count in session.execute(
            select(ActivityImportSubmission.status, func.count(ActivityImportSubmission.id))
            .where(*base_filters)
            .group_by(ActivityImportSubmission.status)
        ).all()
    }
    rows = session.execute(
        select(ActivityImportSubmission, Participant, StravaAthlete)
        .join(Participant, Participant.id == ActivityImportSubmission.participant_id)
        .outerjoin(StravaAthlete, StravaAthlete.athlete_id == ActivityImportSubmission.athlete_id)
        .where(*filters)
        .order_by(ActivityImportSubmission.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    return success(
        request,
        {
            "items": [
                _activity_import_submission_payload(
                    session,
                    row,
                    participant=participant,
                    athlete=athlete,
                )
                for row, participant, athlete in rows
            ],
            "total": total,
            "limit": limit,
            "offset": offset,
            "status_counts": status_counts,
        },
    )


def _approve_activity_import(
    session: Session, principal: dict, row: ActivityImportSubmission
) -> dict:
    if row.status != "PENDING_REVIEW":
        return _activity_import_submission_payload(session, row)
    participant = session.get(Participant, row.participant_id)
    mapping = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.athlete_id == row.athlete_id,
            StravaAthleteMapping.active.is_(True),
        )
    )
    if not participant or not mapping or mapping.participant_id != row.participant_id:
        row.status = "FAILED"
        row.failure_reason = "The Athlete ID mapping changed before approval."
        session.commit()
        return _activity_import_submission_payload(session, row)
    existing = session.scalar(
        select(Activity).where(Activity.source_activity_id == row.activity_id)
    )
    if existing:
        row.status = "ALREADY_SYNCED"
        row.imported_activity_id = existing.id
        row.reviewed_by = principal["actor"]
        row.reviewed_at = utc_now()
        session.commit()
        return _activity_import_submission_payload(session, row)
    data = row.payload
    started_at = parse_datetime(str(data.get("start_date_utc") or ""))
    duration = int(data.get("duration_seconds") or 0)
    result = submit_activity(
        session,
        participant,
        {
            "activity_id": row.activity_id,
            "idempotency_key": f"strava:{row.activity_id}",
            "source_system": "strava_import",
            "athlete_id": row.athlete_id,
            "started_at": started_at,
            "ended_at": started_at + timedelta(seconds=duration),
            "duration_seconds": duration,
            "distance_km": data.get("distance_km"),
            "source_url": row.source_url,
        },
    )
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    if result.get("status") == "DUPLICATE":
        row.status = "ALREADY_SYNCED"
        row.imported_activity_id = result.get("activity_id")
    elif result.get("status") == "SAVED":
        row.status = "APPROVED"
        row.imported_activity_id = result.get("activity_id")
    else:
        row.status = "FAILED"
        row.failure_reason = "Activity could not be delivered to ORA."
    from .admin_services import _audit

    _audit(session, principal, "activity_import.approve", "activity_import", str(row.id), "SUCCESS")
    session.commit()
    return _activity_import_submission_payload(session, row)


@router.post("/admin/activity-imports/{submission_id}/approve")
def admin_approve_activity_import(
    request: Request,
    submission_id: str,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    row = session.get(ActivityImportSubmission, submission_id)
    if not row:
        raise DomainError("ACTIVITY_IMPORT_NOT_FOUND", "Activity import submission not found.", 404)
    return success(request, _approve_activity_import(session, principal, row))


@router.post("/admin/activity-imports/bulk-approve")
def admin_bulk_approve_activity_import(
    request: Request,
    payload: ActivityImportBulkRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    items = []
    for submission_id in payload.submission_ids:
        row = session.get(ActivityImportSubmission, submission_id)
        if row:
            items.append(_approve_activity_import(session, principal, row))
    return success(request, {"items": items, "count": len(items)})


@router.post("/admin/activity-imports/{submission_id}/reject")
def admin_reject_activity_import(
    request: Request,
    submission_id: str,
    payload: ActivityImportRejectRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    row = session.get(ActivityImportSubmission, submission_id)
    if not row:
        raise DomainError("ACTIVITY_IMPORT_NOT_FOUND", "Activity import submission not found.", 404)
    row.status = "REJECTED"
    row.rejection_reason = payload.reason.strip()
    row.reviewed_by = principal["actor"]
    row.reviewed_at = utc_now()
    from .admin_services import _audit

    _audit(session, principal, "activity_import.reject", "activity_import", str(row.id), "SUCCESS")
    session.commit()
    return success(request, _activity_import_submission_payload(session, row))


@router.post("/admin/activity-imports/{submission_id}/retry")
def admin_retry_activity_import(
    request: Request, submission_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    row = session.get(ActivityImportSubmission, submission_id)
    if not row:
        raise DomainError("ACTIVITY_IMPORT_NOT_FOUND", "Activity import submission not found.", 404)
    if row.status != "FAILED":
        raise DomainError(
            "ACTIVITY_IMPORT_NOT_RETRYABLE", "Only failed submissions can be retried.", 409
        )
    row.status = "QUEUED"
    row.failure_reason = None
    row.rejection_reason = None
    row.reviewed_by = None
    row.reviewed_at = None
    from .admin_services import _audit

    _audit(session, principal, "activity_import.retry", "activity_import", str(row.id), "SUCCESS")
    session.commit()
    return success(request, _activity_import_submission_payload(session, row))


@router.post("/admin/activity-imports/bulk-reject")
def admin_bulk_reject_activity_import(
    request: Request,
    payload: ActivityImportBulkRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    reason = (payload.reason or "Rejected by administrator.").strip()
    items = []
    for submission_id in payload.submission_ids:
        row = session.get(ActivityImportSubmission, submission_id)
        if not row:
            continue
        row.status = "REJECTED"
        row.rejection_reason = reason
        row.reviewed_by = principal["actor"]
        row.reviewed_at = utc_now()
        items.append(_activity_import_submission_payload(session, row))
    session.commit()
    return success(request, {"items": items, "count": len(items)})


@router.post("/admin/activities")
def admin_create_activity(
    request: Request,
    payload: AdminActivityCreateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    participant = resolve_participant(session, payload.participant_id, payload.participant_nik)
    values = payload.model_dump()
    values["source_system"] = "manual"
    values["activity_id"] = values.get("activity_id") or f"admin-{uuid4().hex}"
    values["idempotency_key"] = values.get("idempotency_key") or f"admin-{uuid4().hex}"
    duration_minutes = values.get("duration_minutes")
    if duration_minutes is not None:
        if duration_minutes <= 0:
            raise DomainError("INVALID_ACTIVITY_MEASURE", "Duration must be greater than zero.")
        activity_date = values.get("activity_date")
        local_now = utc_now().astimezone(ZoneInfo("Asia/Jakarta"))
        if activity_date:
            try:
                selected_date = datetime.fromisoformat(activity_date).date()
            except ValueError as exc:
                raise DomainError("INVALID_ACTIVITY_DATE", "Activity date is invalid.") from exc
            start = datetime.combine(selected_date, local_now.timetz().replace(tzinfo=None))
            start = start.replace(tzinfo=ZoneInfo("Asia/Jakarta"))
        else:
            start = local_now
        values["started_at"] = start
        values["ended_at"] = start + timedelta(seconds=round(duration_minutes * 60))
        values["duration_seconds"] = round(duration_minutes * 60)
    else:
        if (
            not values.get("started_at")
            or not values.get("ended_at")
            or not values.get("duration_seconds")
        ):
            raise DomainError(
                "ACTIVITY_FIELDS_REQUIRED",
                "Activity date, duration minutes, and distance are required.",
            )
        values["started_at"] = parse_datetime(values["started_at"])
        values["ended_at"] = parse_datetime(values["ended_at"])
    values["device_time"] = None
    values["gps_points"] = []
    result = submit_activity(session, participant, values)
    if result.get("status") == "SAVED" and result.get("activity_id"):
        from .admin_services import _audit

        _audit(
            session,
            principal,
            "activity.create",
            "activity",
            result["activity_id"],
            "SUCCESS",
            {"source_system": "manual", "reason": "Admin Center manual entry"},
            participant.id,
        )
        session.commit()
    return success(request, result)


@router.patch("/admin/activities/{activity_id}")
def admin_update_activity(
    request: Request,
    activity_id: str,
    payload: AdminActivityUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "activities.write")
    activity = session.get(Activity, activity_id)
    if not activity:
        raise DomainError("ACTIVITY_NOT_FOUND", "Activity not found.", 404)
    status = payload.status.strip().lower()
    if status not in {"accepted", "invalid", "duplicate", "reconciled"}:
        raise DomainError("INVALID_ACTIVITY_STATUS", "Unsupported activity status.")
    activity.status = status
    from .admin_services import _audit

    _audit(
        session,
        principal,
        "activity.update",
        "activity",
        str(activity.id),
        "SUCCESS",
        {"status": status, "reason": payload.reason.strip()},
        activity.participant_id,
    )
    session.commit()
    return success(request, activity_payload(activity))


@router.get("/admin/attendance")
def admin_get_attendance(
    request: Request,
    event_id: str | None = None,
    participant_id: str | None = None,
    limit: int = Query(100, ge=1, le=500),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "attendance.read")
    filters = []
    if event_id:
        filters.append(AttendanceRecord.event_id == event_id)
    if participant_id:
        participant = session.scalar(
            select(Participant).where(Participant.public_id == participant_id)
        )
        if participant:
            filters.append(AttendanceRecord.participant_id == participant.id)
    rows = session.execute(
        select(AttendanceRecord, Event, Participant)
        .join(Event, Event.id == AttendanceRecord.event_id)
        .join(Participant, Participant.id == AttendanceRecord.participant_id)
        .where(*filters)
        .order_by(AttendanceRecord.checked_in_at.desc())
        .limit(limit)
    ).all()
    return success(
        request,
        {
            "items": [
                {
                    "id": str(record.id),
                    "event_id": str(event.id),
                    "event_name": event.name,
                    "participant_id": str(participant.public_id),
                    "nik_masked": participant.nik[:2]
                    + "*" * max(0, len(participant.nik) - 4)
                    + participant.nik[-2:],
                    "nickname": participant.nickname,
                    "checked_in_at": record.checked_in_at.isoformat(),
                    "validation_status": record.validation_status,
                    "base_xp": (reward.metadata_json or {}).get("base_xp", 0)
                    if (
                        reward := session.scalar(
                            select(RewardTransaction).where(
                                RewardTransaction.business_key == f"reward:attendance:{event.id}"
                            )
                        )
                    )
                    else 0,
                    "streak_count": (reward.metadata_json or {}).get("streak_count", 0)
                    if reward
                    else 0,
                    "streak_bonus_xp": (reward.metadata_json or {}).get("streak_bonus_xp", 0)
                    if reward
                    else 0,
                    "total_awarded_xp": reward.xp_delta if reward else 0,
                }
                for record, event, participant in rows
            ]
        },
    )


@router.get("/admin/divisions")
def admin_get_divisions(request: Request, session: Session = Depends(get_db_session)):
    require_permission(session, admin_token_from_request(request), "participants.read")
    rows = session.scalars(select(Division).order_by(Division.code)).all()
    return success(
        request,
        {
            "items": [
                {"id": str(row.id), "code": row.code, "name": row.name, "active": row.active}
                for row in rows
            ]
        },
    )


@router.post("/admin/divisions")
def admin_create_division(
    request: Request, payload: AdminDivisionRequest, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    code = payload.code.strip().upper()
    name = payload.name.strip()
    if not code or not name:
        raise DomainError("INVALID_DIVISION", "Division code and name are required.")
    if session.scalar(select(Division).where(Division.code == code)):
        raise DomainError("DIVISION_EXISTS", "Division code already exists.", 409)
    row = Division(code=code, name=name, active=payload.active)
    session.add(row)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "division.create", "division", str(row.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(row.id)})


@router.patch("/admin/divisions/{division_id}")
def admin_update_division(
    request: Request,
    division_id: str,
    payload: AdminDivisionUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "participants.write")
    row = session.get(Division, division_id)
    if not row:
        raise DomainError("DIVISION_NOT_FOUND", "Division not found.", 404)
    if payload.code is not None:
        row.code = payload.code.strip().upper()
    if payload.name is not None:
        row.name = payload.name.strip()
    if payload.active is not None:
        row.active = payload.active
    from .admin_services import _audit

    _audit(session, principal, "division.update", "division", str(row.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(row.id), "active": row.active})


@router.get("/admin/quests")
def admin_get_quests(
    request: Request,
    q: str = "",
    period: str = "ALL",
    active: str = "ALL",
    archived: str = "ALL",
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "participants.read")
    filters = []
    if q.strip():
        filters.append(Quest.name.ilike(f"%{q.strip()}%"))
    if period.upper() != "ALL":
        filters.append(Quest.period_type == period.lower())
    if active.upper() in {"ACTIVE", "INACTIVE"}:
        filters.append(Quest.active.is_(active.upper() == "ACTIVE"))
    if archived.upper() in {"ARCHIVED", "UNARCHIVED"}:
        filters.append(Quest.archived.is_(archived.upper() == "ARCHIVED"))
    rows = session.scalars(
        select(Quest).where(*filters).order_by(Quest.created_at.desc()).offset(offset).limit(limit)
    ).all()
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
                    "reward_title_id": row.reward_title_id,
                    "reward_aura_id": row.reward_aura_id,
                    "period_type": row.period_type,
                    "starts_at": row.starts_at.isoformat() if row.starts_at else None,
                    "ends_at": row.ends_at.isoformat() if row.ends_at else None,
                    "active": row.active,
                    "archived": row.archived,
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
    if payload.reward_title_id:
        from .models import TitleCatalog

        if not session.get(TitleCatalog, payload.reward_title_id):
            raise DomainError("TITLE_NOT_FOUND", "Quest reward title not found.", 404)
    if payload.reward_aura_id:
        from .models import AuraCatalog

        aura = session.get(AuraCatalog, payload.reward_aura_id)
        if not aura or not aura.active:
            raise DomainError("AURA_NOT_AVAILABLE", "Quest reward cosmetic is not active or not found.", 404)
    quest = Quest(
        name=payload.name,
        quest_type=payload.quest_type,
        target_value=payload.target_value,
        unit=payload.unit,
        reward_xp=payload.reward_xp,
        reward_title_id=payload.reward_title_id,
        reward_aura_id=payload.reward_aura_id,
        period_type=payload.period_type,
        starts_at=parse_datetime(payload.starts_at) if payload.starts_at else None,
        ends_at=parse_datetime(payload.ends_at) if payload.ends_at else None,
        active=payload.active,
        archived=False,
    )
    session.add(quest)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "quest.create", "quest", str(quest.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(quest.id)})


@router.patch("/admin/quests/{quest_id}")
def admin_update_quest(
    request: Request,
    quest_id: str,
    payload: AdminQuestUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "quests.write")
    quest = session.get(Quest, quest_id)
    if not quest:
        raise DomainError("QUEST_NOT_FOUND", "Quest not found.", 404)
    values = payload.model_dump(exclude_none=True)
    if "reward_aura_id" in payload.model_fields_set:
        values["reward_aura_id"] = payload.reward_aura_id
    for field in ("name", "quest_type", "unit", "period_type"):
        if field in values:
            value = str(values[field]).strip()
            if not value:
                raise DomainError("INVALID_QUEST", f"{field} is required.")
            setattr(quest, field, value)
    for field in ("target_value", "reward_xp"):
        if field in values:
            if values[field] < 0:
                raise DomainError("INVALID_QUEST", "Quest target and reward must be non-negative.")
            setattr(quest, field, values[field])
    if "reward_title_id" in values:
        if values["reward_title_id"]:
            from .models import TitleCatalog

            if not session.get(TitleCatalog, values["reward_title_id"]):
                raise DomainError("TITLE_NOT_FOUND", "Quest reward title not found.", 404)
        quest.reward_title_id = values["reward_title_id"]
    if "reward_aura_id" in values:
        if values["reward_aura_id"]:
            from .models import AuraCatalog

            aura = session.get(AuraCatalog, values["reward_aura_id"])
            if not aura or not aura.active:
                raise DomainError("AURA_NOT_AVAILABLE", "Quest reward cosmetic is not active or not found.", 404)
        quest.reward_aura_id = values["reward_aura_id"] or None
    for field in ("starts_at", "ends_at"):
        if field in values:
            setattr(quest, field, parse_datetime(values[field]) if values[field] else None)
    if quest.starts_at and quest.ends_at and quest.ends_at < quest.starts_at:
        raise DomainError("INVALID_QUEST_RANGE", "Quest end must be on or after its start.")
    if "active" in values:
        quest.active = bool(values["active"])
    if "archived" in values:
        quest.archived = bool(values["archived"])
        if quest.archived:
            quest.active = False
    from .admin_services import _audit

    _audit(session, principal, "quest.update", "quest", str(quest.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(quest.id), "active": quest.active})


@router.delete("/admin/quests/{quest_id}")
def admin_delete_quest(request: Request, quest_id: str, session: Session = Depends(get_db_session)):
    principal = require_permission(session, admin_token_from_request(request), "quests.write")
    quest = session.get(Quest, quest_id)
    if not quest:
        raise DomainError("QUEST_NOT_FOUND", "Quest not found.", 404)
    from .models import QuestClaim

    has_history = session.scalar(
        select(QuestClaim.id).where(QuestClaim.quest_id == quest.id).limit(1)
    )
    if has_history:
        quest.archived = True
        quest.active = False
        result = {"deleted": False, "archived": True}
    else:
        session.delete(quest)
        result = {"deleted": True, "archived": False}
    from .admin_services import _audit

    _audit(session, principal, "quest.delete", "quest", quest_id, "SUCCESS")
    session.commit()
    return success(request, result)


@router.post("/admin/quests/{quest_id}/duplicate")
def admin_duplicate_quest(
    request: Request, quest_id: str, session: Session = Depends(get_db_session)
):
    principal = require_permission(session, admin_token_from_request(request), "quests.write")
    source = session.get(Quest, quest_id)
    if not source:
        raise DomainError("QUEST_NOT_FOUND", "Quest not found.", 404)
    duplicate = Quest(
        name=f"{source.name} (copy)",
        quest_type=source.quest_type,
        target_value=source.target_value,
        unit=source.unit,
        reward_xp=source.reward_xp,
        reward_aura_id=source.reward_aura_id,
        period_type=source.period_type,
        starts_at=source.starts_at,
        ends_at=source.ends_at,
        active=False,
        version=source.version + 1,
    )
    session.add(duplicate)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "quest.duplicate", "quest", str(duplicate.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(duplicate.id)})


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
                    "base_reward_xp": session.scalar(
                        select(AttendanceRewardRule.xp_delta).where(
                            AttendanceRewardRule.event_id == row.id,
                            AttendanceRewardRule.reward_type == "BASE",
                            AttendanceRewardRule.milestone == 1,
                            AttendanceRewardRule.status == "active",
                        )
                    )
                    or 0,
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
    if payload.base_reward_xp < 0:
        raise DomainError("INVALID_EVENT_REWARD", "Base reward XP must be non-negative.")
    session.add(
        AttendanceRewardRule(
            event_id=event.id,
            reward_type="BASE",
            milestone=1,
            xp_delta=payload.base_reward_xp,
            status="active",
        )
    )
    from .admin_services import _audit

    _audit(session, principal, "event.create", "event", str(event.id), "SUCCESS")
    session.commit()
    return success(
        request,
        {"id": str(event.id), "qr_token": qr_token, "qr_image": qr_svg_data_uri(qr_token)},
    )


@router.patch("/admin/events/{event_id}")
def admin_update_event(
    request: Request,
    event_id: str,
    payload: AdminEventUpdateRequest,
    session: Session = Depends(get_db_session),
):
    principal = require_permission(session, admin_token_from_request(request), "events.write")
    event = session.get(Event, event_id)
    if not event:
        raise DomainError("EVENT_NOT_FOUND", "Event not found.", 404)
    if payload.name is not None:
        event.name = payload.name.strip()
    if payload.starts_at is not None:
        event.starts_at = parse_datetime(payload.starts_at)
    if payload.ends_at is not None:
        event.ends_at = parse_datetime(payload.ends_at)
    if event.ends_at < event.starts_at:
        raise DomainError("INVALID_EVENT_RANGE", "Event end must be on or after its start.")
    if payload.count_for_streak is not None:
        event.count_for_streak = payload.count_for_streak
    if payload.base_reward_xp is not None:
        if payload.base_reward_xp < 0:
            raise DomainError("INVALID_EVENT_REWARD", "Base reward XP must be non-negative.")
        reward = session.scalar(
            select(AttendanceRewardRule).where(
                AttendanceRewardRule.event_id == event.id,
                AttendanceRewardRule.reward_type == "BASE",
                AttendanceRewardRule.milestone == 1,
                AttendanceRewardRule.status == "active",
            )
        )
        if reward:
            reward.xp_delta = payload.base_reward_xp
        else:
            session.add(
                AttendanceRewardRule(
                    event_id=event.id,
                    reward_type="BASE",
                    milestone=1,
                    xp_delta=payload.base_reward_xp,
                    status="active",
                )
            )
    if payload.status is not None:
        if payload.status.lower() not in {"scheduled", "active", "completed"}:
            raise DomainError("INVALID_EVENT_STATUS", "Unsupported event status.")
        event.status = payload.status.lower()
    qr_image = None
    if payload.regenerate_qr:
        import secrets as _secrets

        qr_token = _secrets.token_urlsafe(24)
        event.qr_token_hash = hash_qr_token(qr_token)
        qr_image = qr_svg_data_uri(qr_token)
    from .admin_services import _audit

    _audit(session, principal, "event.update", "event", str(event.id), "SUCCESS")
    session.commit()
    return success(request, {"id": str(event.id), "qr_image": qr_image})


@router.get("/admin/audit")
def admin_get_audit(
    request: Request,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    q: str = "",
    session: Session = Depends(get_db_session),
):
    require_permission(session, admin_token_from_request(request), "audit.read")
    filters = []
    if q.strip():
        term = f"%{q.strip()}%"
        filters.append(
            or_(
                AuditEvent.action.ilike(term),
                AuditEvent.entity_type.ilike(term),
                AuditEvent.entity_id.ilike(term),
                AuditEvent.result.ilike(term),
            )
        )
    rows = session.scalars(
        select(AuditEvent)
        .where(*filters)
        .order_by(AuditEvent.occurred_at.desc())
        .offset(offset)
        .limit(limit)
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
                    "metadata": row.metadata_json,
                }
                for row in rows
            ]
        },
    )
