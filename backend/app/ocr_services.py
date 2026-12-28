"""OCR submission validation, quota, and cross-source duplicate checks."""

# ruff: noqa: E501

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Activity, ActivityImportSubmission, Configuration, Participant
from .services import utc_now

JAKARTA = ZoneInfo("Asia/Jakarta")


def config_decimal(session: Session, key: str, default: Decimal) -> Decimal:
    row = session.scalar(
        select(Configuration)
        .where(Configuration.config_key == key, Configuration.active.is_(True))
        .order_by(Configuration.version.desc())
    )
    try:
        value = Decimal(row.config_value) if row else default
    except Exception:
        value = default
    return value if value >= 0 else default


def config_int(session: Session, key: str, default: int) -> int:
    return max(0, int(config_decimal(session, key, Decimal(default))))


def jakarta_day_bounds(value: datetime | None = None) -> tuple[datetime, datetime]:
    local = (value or utc_now()).astimezone(JAKARTA).date()
    start = datetime.combine(local, time.min, tzinfo=JAKARTA).astimezone(UTC)
    return start, start + timedelta(days=1)


def daily_quota_remaining(session: Session, participant: Participant) -> dict[str, int]:
    limit = config_int(session, "OCR_DAILY_SUBMISSION_LIMIT", 2)
    start, end = jakarta_day_bounds()
    used = (
        session.scalar(
            select(func.count(ActivityImportSubmission.id)).where(
                ActivityImportSubmission.participant_id == participant.id,
                ActivityImportSubmission.source_kind == "OCR_IMPORT",
                ActivityImportSubmission.confirmed_at.is_not(None),
                ActivityImportSubmission.confirmed_at >= start,
                ActivityImportSubmission.confirmed_at < end,
                ActivityImportSubmission.status != "FAILED",
            )
        )
        or 0
    )
    return {"limit": limit, "used": int(used), "remaining": max(0, limit - int(used))}


def _activity_started_at(extracted: dict) -> datetime:
    activity_date = date.fromisoformat(str(extracted["activity_date"]))
    raw_time = str(extracted.get("activity_start_time") or "00:00")
    parsed_time = datetime.strptime(raw_time, "%H:%M").time() if re_time(raw_time) else time.min
    return datetime.combine(activity_date, parsed_time, tzinfo=JAKARTA).astimezone(UTC)


def re_time(value: str) -> bool:
    return bool(__import__("re").fullmatch(r"(?:[01]?\d|2[0-3]):[0-5]\d", value))


def duplicate_check(
    session: Session, participant: Participant, extracted: dict, screenshot_sha256: str | None
) -> tuple[str | None, list[str]]:
    if screenshot_sha256:
        same_image = session.scalar(
            select(ActivityImportSubmission).where(
                ActivityImportSubmission.source_kind == "OCR_IMPORT",
                ActivityImportSubmission.participant_id == participant.id,
                ActivityImportSubmission.screenshot_sha256 == screenshot_sha256,
                ActivityImportSubmission.status != "FAILED",
            )
        )
        if same_image:
            return "CONFIRMED_DUPLICATE", ["CONFIRMED_DUPLICATE"]
    if (
        not extracted.get("activity_date")
        or not extracted.get("distance_km")
        or not extracted.get("duration_seconds")
    ):
        return None, []
    start_date = date.fromisoformat(str(extracted["activity_date"]))
    distance_tolerance = config_decimal(
        session, "OCR_DUPLICATE_DISTANCE_TOLERANCE_KM", Decimal("0.05")
    )
    duration_tolerance = config_int(session, "OCR_DUPLICATE_DURATION_TOLERANCE_SECONDS", 30)
    start, end = jakarta_day_bounds(datetime.combine(start_date, time.min, tzinfo=JAKARTA))
    activities = session.scalars(
        select(Activity).where(
            Activity.participant_id == participant.id,
            Activity.started_at >= start,
            Activity.started_at < end,
            Activity.status == "accepted",
        )
    ).all()
    for activity in activities:
        distance_close = (
            abs(Decimal(str(activity.distance_km)) - Decimal(str(extracted["distance_km"])))
            <= distance_tolerance
        )
        duration_close = (
            abs(activity.duration_seconds - int(extracted["duration_seconds"]))
            <= duration_tolerance
        )
        if not (distance_close and duration_close):
            continue
        if extracted.get("activity_start_time"):
            candidate = _activity_started_at(extracted)
            if abs((activity.started_at - candidate).total_seconds()) <= 120:
                return "CONFIRMED_DUPLICATE", ["CONFIRMED_DUPLICATE"]
        else:
            return "POTENTIAL_DUPLICATE", ["POTENTIAL_DUPLICATE"]
    previous = session.scalars(
        select(ActivityImportSubmission).where(
            ActivityImportSubmission.source_kind == "OCR_IMPORT",
            ActivityImportSubmission.participant_id == participant.id,
            ActivityImportSubmission.id != extracted.get("submission_id"),
            ActivityImportSubmission.extracted_data.is_not(None),
            ActivityImportSubmission.status.in_(("READY", "PENDING_REVIEW", "APPROVED")),
        )
    ).all()
    for row in previous:
        data = row.extracted_data or {}
        if data.get("activity_date") != extracted.get("activity_date"):
            continue
        if (
            abs(float(data.get("distance_km", 0)) - float(extracted.get("distance_km", 0)))
            <= float(distance_tolerance)
            and abs(
                int(data.get("duration_seconds", 0)) - int(extracted.get("duration_seconds", 0))
            )
            <= duration_tolerance
        ):
            if (
                data.get("activity_start_time")
                and extracted.get("activity_start_time")
                and data["activity_start_time"] == extracted["activity_start_time"]
            ):
                return "CONFIRMED_DUPLICATE", ["CONFIRMED_DUPLICATE"]
            return "POTENTIAL_DUPLICATE", ["POTENTIAL_DUPLICATE"]
    return None, []


def validate_extracted(
    session: Session,
    participant: Participant,
    extracted: dict,
    confidence: dict,
    screenshot_sha256: str | None,
) -> tuple[str, list[str]]:
    reasons: list[str] = []
    for field in extracted.get("missing_required_fields", []):
        reasons.append(f"REQUIRED_FIELD_MISSING:{field}")
    threshold = float(config_decimal(session, "OCR_CONFIDENCE_THRESHOLD", Decimal("0.72")))
    if float(confidence.get("overall", 0)) < threshold:
        reasons.append("LOW_OCR_CONFIDENCE")
    distance = extracted.get("distance_km")
    duration = extracted.get("duration_seconds")
    pace = extracted.get("average_pace_seconds_per_km")
    if (
        distance
        and duration
        and pace
        and abs((duration / distance) - pace)
        > config_int(session, "OCR_PACE_TOLERANCE_SECONDS", 15)
    ):
        reasons.append("INCONSISTENT_ACTIVITY_METRICS")
    if extracted.get("activity_date"):
        activity_date = date.fromisoformat(extracted["activity_date"])
        max_age = config_int(session, "OCR_MAX_ACTIVITY_AGE_DAYS", 90)
        if activity_date > utc_now().astimezone(
            JAKARTA
        ).date() or activity_date < utc_now().astimezone(JAKARTA).date() - timedelta(days=max_age):
            reasons.append("SUSPICIOUS_ACTIVITY_DATE")
    duplicate_status, duplicate_reasons = duplicate_check(
        session, participant, extracted, screenshot_sha256
    )
    reasons.extend(duplicate_reasons)
    if duplicate_status == "CONFIRMED_DUPLICATE":
        return "DUPLICATE", sorted(set(reasons))
    return ("GOOD" if not reasons else "REVIEW"), sorted(set(reasons))


def player_submission_status(row: ActivityImportSubmission) -> str:
    if row.source_kind != "OCR_IMPORT":
        return row.status
    if row.processing_status in {"QUEUED", "PROCESSING"}:
        return "PROCESSING"
    if row.processing_status == "FAILED":
        return "FAILED"
    if row.status == "APPROVED":
        return "APPROVED"
    if row.status == "REJECTED":
        return "REJECTED"
    if row.status == "DUPLICATE":
        return "DUPLICATE"
    if row.status == "PENDING_REVIEW":
        return "SUBMITTED"
    return "PENDING_REVIEW"
