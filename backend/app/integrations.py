from __future__ import annotations

import hashlib
import json
import secrets
from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import Settings
from .models import (
    Activity,
    Participant,
    StravaAthlete,
    StravaAthleteMapping,
    StravaIngestionRequest,
    StravaPendingActivity,
)
from .services import DomainError, submit_activity, utc_now

SOURCE_SYSTEM = "ORA_StravaSync"
INTERNAL_SOURCE = "strava_sync"


def authenticate_ingestion(authorization: str, settings: Settings) -> None:
    expected = settings.strava_ingestion_token
    supplied = authorization[7:].strip() if authorization.lower().startswith("bearer ") else ""
    if not settings.strava_ingestion_enabled or not expected or not supplied:
        raise DomainError("INGESTION_DISABLED", "STRAVA_SYNC delivery is not enabled.", 503)
    if not secrets.compare_digest(supplied, expected):
        raise DomainError(
            "INGESTION_UNAUTHORIZED", "STRAVA_SYNC service authentication failed.", 401
        )


def _request_hash(payload: dict) -> str:
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode()
    ).hexdigest()


def _parse_activity(item: dict) -> dict:
    activity_id = str(item.get("activity_id", "")).strip()
    athlete_id = str(item.get("athlete_id", "")).strip()
    start_raw = str(item.get("start_date_utc", "")).strip()
    try:
        started_at = datetime.fromisoformat(start_raw.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("INVALID_START_DATE") from exc
    if started_at.tzinfo is None:
        raise ValueError("INVALID_START_DATE")
    duration = int(item.get("duration_seconds", 0))
    distance = Decimal(str(item.get("distance_km", 0)))
    if not activity_id or not athlete_id or duration <= 0 or distance <= 0:
        raise ValueError("INVALID_ACTIVITY_MEASURE")
    return {
        "activity_id": activity_id,
        "athlete_id": athlete_id,
        "started_at": started_at,
        "ended_at": started_at + timedelta(seconds=duration),
        "duration_seconds": duration,
        "distance_km": distance,
        "source_url": item.get("source_url"),
    }


def _upsert_strava_athlete(session: Session, athlete_id: str, athlete_name: str = "") -> StravaAthlete:
    athlete = session.scalar(select(StravaAthlete).where(StravaAthlete.athlete_id == athlete_id))
    if not athlete:
        try:
            with session.begin_nested():
                athlete = StravaAthlete(athlete_id=athlete_id)
                session.add(athlete)
                session.flush()
        except IntegrityError:
            athlete = session.scalar(
                select(StravaAthlete).where(StravaAthlete.athlete_id == athlete_id)
            )
            if not athlete:
                raise
    if athlete_name:
        athlete.athlete_name = athlete_name
    athlete.last_seen_at = utc_now()
    return athlete


def ingest_activities(session: Session, payload: dict, settings: Settings) -> dict:
    source = str(payload.get("source_system", "")).strip()
    key = str(payload.get("idempotency_key", "")).strip()
    activities = payload.get("activities")
    if source.lower() != SOURCE_SYSTEM.lower():
        raise DomainError("INVALID_SOURCE", "source_system must be ORA_StravaSync.")
    if (
        not key
        or not isinstance(activities, list)
        or len(activities) > settings.strava_ingestion_max_batch
    ):
        raise DomainError(
            "INVALID_INGESTION_REQUEST",
            "idempotency_key and a bounded activities array are required.",
        )
    request_hash = _request_hash(payload)
    existing = session.scalar(
        select(StravaIngestionRequest).where(StravaIngestionRequest.idempotency_key == key)
    )
    if existing:
        if existing.request_hash != request_hash:
            raise DomainError(
                "IDEMPOTENCY_CONFLICT",
                "The idempotency key was reused for a different payload.",
                409,
            )
        if existing.status == "completed":
            return existing.response_json
        raise DomainError(
            "INGESTION_IN_PROGRESS",
            "An identical Strava ingestion request is already being processed.",
            409,
        )
    else:
        candidate = StravaIngestionRequest(
            source_system=SOURCE_SYSTEM,
            idempotency_key=key,
            request_hash=request_hash,
            status="processing",
            response_json={},
        )
        try:
            with session.begin_nested():
                session.add(candidate)
                session.flush()
            existing = candidate
        except IntegrityError:
            replay = session.scalar(
                select(StravaIngestionRequest).where(
                    StravaIngestionRequest.idempotency_key == key
                )
            )
            if replay and replay.request_hash != request_hash:
                raise DomainError(
                    "IDEMPOTENCY_CONFLICT",
                    "The idempotency key was reused for a different payload.",
                    409,
                )
            if replay and replay.status == "completed":
                return replay.response_json
            raise DomainError(
                "INGESTION_IN_PROGRESS",
                "An identical Strava ingestion request is already being processed.",
                409,
            )

    for raw_athlete in payload.get("athletes", []) or []:
        athlete_id = str(raw_athlete.get("athlete_id", "")).strip()
        if not athlete_id:
            continue
        name = str(raw_athlete.get("athlete_name") or "").strip()
        _upsert_strava_athlete(session, athlete_id, name)
    # Materialize directory rows before resolving activity athletes.  This keeps
    # one durable row per athlete when a batch contains both metadata and activity
    # records for the same athlete, including on sessions with autoflush disabled.
    session.flush()

    statuses: list[dict] = []
    inserted = 0
    for raw in activities:
        if not isinstance(raw, dict):
            statuses.append(
                {"activityId": "", "status": "INVALID", "reason": "INVALID_ACTIVITY_OBJECT"}
            )
            continue
        activity_id = str(raw.get("activity_id", "")).strip()
        try:
            item = _parse_activity(raw)
        except (TypeError, ValueError, ArithmeticError) as exc:
            statuses.append({"activityId": activity_id, "status": "INVALID", "reason": str(exc)})
            continue
        athlete = _upsert_strava_athlete(session, item["athlete_id"], str(raw.get("athlete") or "").strip())
        mapping = session.scalar(
            select(StravaAthleteMapping).where(
                StravaAthleteMapping.athlete_id == item["athlete_id"],
                StravaAthleteMapping.active.is_(True),
            )
        )
        if not mapping:
            pending = session.scalar(
                select(StravaPendingActivity).where(
                    StravaPendingActivity.activity_id == item["activity_id"]
                )
            )
            if not pending:
                try:
                    with session.begin_nested():
                        pending = StravaPendingActivity(
                            activity_id=item["activity_id"],
                            athlete_id=item["athlete_id"],
                            payload=raw,
                        )
                        session.add(pending)
                        session.flush()
                    athlete.discovered_activity_count += 1
                except IntegrityError:
                    pending = session.scalar(
                        select(StravaPendingActivity).where(
                            StravaPendingActivity.activity_id == item["activity_id"]
                        )
                    )
                    if not pending:
                        raise
            pending.status = "PENDING_MAPPING"
            pending.failure_reason = "ATHLETE_UNMAPPED"
            statuses.append(
                {"activityId": activity_id, "status": "UNMAPPED", "reason": "ATHLETE_UNMAPPED"}
            )
            continue
        participant = session.get(Participant, mapping.participant_id)
        if not participant or participant.status.lower() != "active":
            statuses.append(
                {"activityId": activity_id, "status": "INVALID", "reason": "PARTICIPANT_INACTIVE"}
            )
            continue
        duplicate = session.scalar(
            select(Activity).where(
                Activity.source_system == INTERNAL_SOURCE,
                Activity.source_activity_id == activity_id,
            )
        )
        if duplicate:
            statuses.append(
                {
                    "activityId": activity_id,
                    "status": "DUPLICATE",
                    "reason": "SOURCE_ACTIVITY_EXISTS",
                }
            )
            continue
        try:
            with session.begin_nested():
                result = submit_activity(
                    session,
                    participant,
                    {
                        "activity_id": item["activity_id"],
                        "idempotency_key": f"strava:{item['activity_id']}",
                        "source_system": INTERNAL_SOURCE,
                        "athlete_id": item["athlete_id"],
                        "started_at": item["started_at"],
                        "ended_at": item["ended_at"],
                        "duration_seconds": item["duration_seconds"],
                        "distance_km": item["distance_km"],
                        "source_url": item["source_url"],
                    },
                )
        except DomainError as exc:
            statuses.append({"activityId": activity_id, "status": "INVALID", "reason": exc.code})
            continue
        except IntegrityError:
            duplicate = session.scalar(
                select(Activity).where(
                    Activity.source_system == INTERNAL_SOURCE,
                    Activity.source_activity_id == activity_id,
                )
            )
            if not duplicate:
                raise
            result = {"status": "DUPLICATE"}
        inserted += 1 if result["status"] == "SAVED" else 0
        pending = session.scalar(
            select(StravaPendingActivity).where(
                StravaPendingActivity.activity_id == item["activity_id"]
            )
        )
        if pending:
            pending.status = "SYNCED" if result["status"] == "SAVED" else "DUPLICATE"
            pending.failure_reason = None
            pending.processed_at = utc_now()
        if result["status"] == "SAVED":
            athlete.discovered_activity_count += 1
        statuses.append(
            {
                "activityId": activity_id,
                "status": "NEW" if result["status"] == "SAVED" else "DUPLICATE",
                "reason": "",
            }
        )

    summary: dict[str, int] = {}
    for item in statuses:
        summary[item["status"]] = summary.get(item["status"], 0) + 1
    response = {
        "received": len(activities),
        "inserted": inserted,
        "updated": 0,
        "statuses": statuses,
        "summary": summary,
    }
    existing.status = "completed"
    existing.response_json = response
    existing.completed_at = utc_now()
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        replay = session.scalar(
            select(StravaIngestionRequest).where(StravaIngestionRequest.idempotency_key == key)
        )
        if replay and replay.status == "completed":
            return replay.response_json
        raise
    return response


def reconcile_pending_activities(session: Session, athlete_id: str) -> dict[str, int]:
    mapping = session.scalar(
        select(StravaAthleteMapping).where(
            StravaAthleteMapping.athlete_id == athlete_id,
            StravaAthleteMapping.active.is_(True),
        )
    )
    if not mapping:
        return {"processed": 0, "failed": 0}
    participant = session.get(Participant, mapping.participant_id)
    if not participant or participant.status.lower() != "active":
        return {"processed": 0, "failed": 0}
    pending_rows = session.scalars(
        select(StravaPendingActivity).where(
            StravaPendingActivity.athlete_id == athlete_id,
            StravaPendingActivity.status == "PENDING_MAPPING",
        )
    ).all()
    processed = failed = 0
    for row in pending_rows:
        try:
            item = _parse_activity(row.payload)
            result = submit_activity(
                session,
                participant,
                {
                    "activity_id": item["activity_id"],
                    "athlete_id": athlete_id,
                    "idempotency_key": f"strava:{item['activity_id']}",
                    "source_system": INTERNAL_SOURCE,
                    "started_at": item["started_at"],
                    "ended_at": item["ended_at"],
                    "duration_seconds": item["duration_seconds"],
                    "distance_km": item["distance_km"],
                    "source_url": item["source_url"],
                },
            )
            row.status = "SYNCED" if result["status"] == "SAVED" else "DUPLICATE"
            row.failure_reason = None
            row.processed_at = utc_now()
            processed += 1
        except (DomainError, ValueError, TypeError, ArithmeticError) as exc:
            session.rollback()
            row = session.get(StravaPendingActivity, row.id)
            if row:
                row.status = "FAILED"
                row.failure_reason = str(exc)[:500]
                row.processed_at = utc_now()
                session.commit()
            failed += 1
    session.commit()
    return {"processed": processed, "failed": failed}
