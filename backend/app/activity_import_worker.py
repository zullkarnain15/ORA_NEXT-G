"""Persistent, single-flight queue for browser-based Strava link imports."""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import and_, func, or_, select

from .config import Settings
from .database import configured_engine, session_factory
from .models import (
    Activity,
    ActivityImportSubmission,
    Participant,
    StravaAthlete,
    StravaAthleteMapping,
    StravaPendingActivity,
    utc_now,
)
from .ocr import OCRExtractionError, extract_activity, run_tesseract
from .ocr_services import validate_extracted
from .services import submit_activity
from .strava_control import StravaControlError, request_browser_control

logger = logging.getLogger("ora_next_g.activity_import")

# All API processes may start the queue worker.  A PostgreSQL advisory lock
# makes the single-flight guarantee process-wide, not just per Python process.
ACTIVITY_IMPORT_QUEUE_LOCK_KEY = 86120317


class ActivityExtractionError(Exception):
    """The browser responded, but the activity payload was not usable."""


class ActivityImportQueueWorker:
    """Process queued links sequentially without becoming the scrape scheduler."""

    def __init__(self, settings: Settings, poll_seconds: float = 5.0):
        self.settings = settings
        self.poll_seconds = poll_seconds
        self._stop = asyncio.Event()
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._stop = asyncio.Event()
            self._task = asyncio.create_task(self._run(), name="activity-import-queue")

    async def stop(self) -> None:
        self._stop.set()
        if self._task:
            await self._task
            self._task = None

    async def _run(self) -> None:
        while not self._stop.is_set():
            try:
                processed = await asyncio.to_thread(self._process_one)
            except Exception:
                logger.exception("activity_import_queue_iteration_failed")
                processed = False
            if processed:
                continue
            try:
                await asyncio.wait_for(self._stop.wait(), timeout=self.poll_seconds)
            except TimeoutError:
                pass

    def _process_one(self) -> bool:
        engine = configured_engine()
        if engine is None:
            return False
        # The advisory lock is only held while claiming an item. External
        # browser work must not occupy a PostgreSQL pool connection.
        connection = engine.connect()
        session = None
        lock_acquired = False
        source_kind = None
        use_stored_payload = False
        try:
            lock_acquired = bool(
                connection.scalar(
                    select(func.pg_try_advisory_lock(ACTIVITY_IMPORT_QUEUE_LOCK_KEY))
                )
            )
            if not lock_acquired:
                return False
            session = session_factory(connection)()
            row = session.scalar(
                select(ActivityImportSubmission)
                .where(
                    or_(
                        and_(
                            ActivityImportSubmission.source_kind != "OCR_IMPORT",
                            ActivityImportSubmission.status.in_(("QUEUED", "PENDING_REVIEW")),
                        ),
                        and_(
                            ActivityImportSubmission.source_kind != "OCR_IMPORT",
                            ActivityImportSubmission.status == "PROCESSING",
                            ActivityImportSubmission.updated_at
                            < utc_now()
                            - timedelta(seconds=self.settings.activity_processing_stale_seconds),
                        ),
                        and_(
                            ActivityImportSubmission.source_kind == "OCR_IMPORT",
                            or_(
                                ActivityImportSubmission.processing_status == "QUEUED",
                                and_(
                                    ActivityImportSubmission.processing_status == "PROCESSING",
                                    ActivityImportSubmission.updated_at
                                    < utc_now()
                                    - timedelta(seconds=self.settings.ocr_processing_stale_seconds),
                                ),
                            ),
                        ),
                    )
                )
                .order_by(ActivityImportSubmission.created_at.asc())
                .with_for_update(skip_locked=True)
            )
            if row is None:
                return False
            source_kind = row.source_kind
            if row.source_kind == "OCR_IMPORT":
                row.processing_status = "PROCESSING"
                row.status = "PROCESSING"
                row.failure_reason = None
                session.commit()
            else:
                use_stored_payload = row.status == "PENDING_REVIEW"
                row.status = "PROCESSING"
                row.failure_reason = None
                session.commit()
        finally:
            if session is not None:
                session.close()
            if lock_acquired:
                connection.scalar(
                    select(func.pg_advisory_unlock(ACTIVITY_IMPORT_QUEUE_LOCK_KEY))
                )
            connection.close()

        # Keep the claimed ORM row as a detached snapshot.  A fresh session is
        # created for the processing phase, but it must not load the row before
        # browser/OCR work starts.  Loading it first checks out a pool
        # connection and keeps that connection occupied for the whole external
        # operation.
        claimed_row = row
        processing_session = session_factory(engine)()
        try:
            if claimed_row is None:
                return False
            if source_kind == "OCR_IMPORT":
                self._process_ocr_one(processing_session, claimed_row)
            else:
                self._resolve_one(
                    processing_session,
                    claimed_row,
                    use_stored_payload=use_stored_payload,
                )
            return True
        finally:
            processing_session.close()

    def _process_ocr_one(self, session, row: ActivityImportSubmission) -> None:
        try:
            if not row.screenshot_path:
                raise OCRExtractionError("Screenshot file is no longer available.")
            text, raw_result = run_tesseract(
                Path(row.screenshot_path), self.settings.ocr_tesseract_command
            )
            parsed = extract_activity(text, raw_result)
            extracted = parsed["extracted"]
            validation_input = {**extracted, "submission_id": str(row.id)}
            participant = session.get(Participant, row.participant_id)
            if not participant:
                raise OCRExtractionError("The submitting participant no longer exists.")
            validation_status, reasons = validate_extracted(
                session,
                participant,
                validation_input,
                parsed["confidence"],
                row.screenshot_sha256,
            )
            current = session.get(ActivityImportSubmission, row.id)
            if current is None:
                raise OCRExtractionError("The queued submission no longer exists.")
            current.raw_ocr_text = text
            current.raw_ocr_result = raw_result
            current.extracted_data = extracted
            current.payload = {"source_kind": "OCR_IMPORT", **extracted}
            current.confidence = parsed["confidence"]
            current.validation_status = validation_status
            current.validation_reasons = reasons
            current.processing_status = "COMPLETED"
            current.approval_status = "PENDING"
            current.status = "DUPLICATE" if validation_status == "DUPLICATE" else "READY"
            if extracted.get("missing_required_fields"):
                current.processing_status = "FAILED"
                current.status = "FAILED"
                current.failure_reason = "Required fields not readable: " + ", ".join(
                    extracted["missing_required_fields"]
                )
            session.commit()
        except Exception as exc:
            session.rollback()
            current = session.get(ActivityImportSubmission, row.id)
            if current:
                current.processing_status = "FAILED"
                current.status = "FAILED"
                current.approval_status = "PENDING"
                current.failure_reason = str(exc)[:500]
                session.commit()
            if isinstance(exc, OCRExtractionError):
                logger.warning("ocr_import_failed submission=%s reason=%s", row.id, str(exc))
            else:
                logger.exception("ocr_import_processing_failed submission=%s", row.id)

    def _resolve_one(
        self, session, row: ActivityImportSubmission, *, use_stored_payload: bool = False
    ) -> None:
        try:
            if use_stored_payload and row.activity_id and row.athlete_id != "PENDING":
                current = session.get(ActivityImportSubmission, row.id)
                if current is None:
                    return
                row = current
                participant = session.get(Participant, row.participant_id)
                mapping = session.scalar(
                    select(StravaAthleteMapping).where(
                        StravaAthleteMapping.athlete_id == row.athlete_id,
                        StravaAthleteMapping.active.is_(True),
                    )
                )
                if not participant or not mapping or mapping.participant_id != row.participant_id:
                    row.status = "FAILED"
                    row.failure_reason = "Strava Athlete ID is not mapped to this participant."
                    session.commit()
                    return
                self._deliver_mapped_activity(
                    session,
                    row,
                    participant,
                    row.payload,
                )
                return

            raw = request_browser_control(
                self.settings,
                "POST",
                "/activity/import/preview",
                {"url": row.source_url},
                timeout_seconds=90,
            )
            activity_id = str(raw.get("activity_id") or "").strip()
            athlete_id = str(raw.get("athlete_id") or "").strip()
            if not activity_id or not athlete_id:
                raise ActivityExtractionError(
                    "Strava activity data is incomplete. Activity ID or Athlete ID was not found."
                )

            activity_payload = self._activity_payload(raw, row.source_url)
            current = session.get(ActivityImportSubmission, row.id)
            if current is None:
                return
            row = current

            participant = session.get(Participant, row.participant_id)
            mapping = session.scalar(
                select(StravaAthleteMapping).where(
                    StravaAthleteMapping.athlete_id == athlete_id,
                    StravaAthleteMapping.active.is_(True),
                )
            )
            if not participant or not mapping or mapping.participant_id != row.participant_id:
                self._record_athlete_and_pending_activity(
                    session,
                    activity_id,
                    athlete_id,
                    raw,
                    activity_payload,
                    create_pending=True,
                )
                row.activity_id = activity_id
                row.athlete_id = athlete_id
                row.payload = activity_payload
                row.payload["queue_key"] = row.payload.get("queue_key") or row.activity_id
                row.status = "FAILED"
                row.failure_reason = "Strava Athlete ID is not mapped to this participant."
                session.commit()
                return

            existing_activity = session.scalar(
                select(Activity).where(Activity.source_activity_id == activity_id)
            )
            if existing_activity:
                row.athlete_id = athlete_id
                row.payload = activity_payload
                row.imported_activity_id = existing_activity.id
                row.reviewed_by = "SYSTEM_QUEUE"
                row.reviewed_at = utc_now()
                row.failure_reason = None
                row.status = "ALREADY_SYNCED"
                session.commit()
                return

            existing_submission = session.scalar(
                select(ActivityImportSubmission).where(
                    ActivityImportSubmission.activity_id == activity_id,
                    ActivityImportSubmission.id != row.id,
                )
            )
            if existing_submission:
                row.athlete_id = athlete_id
                row.payload = activity_payload
                row.reviewed_by = "SYSTEM_QUEUE"
                row.reviewed_at = utc_now()
                row.failure_reason = None
                row.status = "ALREADY_SYNCED"
                row.imported_activity_id = existing_submission.imported_activity_id
                session.commit()
                return

            row.activity_id = activity_id
            row.athlete_id = athlete_id
            row.payload = activity_payload
            self._record_athlete_and_pending_activity(
                session,
                activity_id,
                athlete_id,
                raw,
                activity_payload,
                create_pending=False,
            )
            self._deliver_mapped_activity(session, row, participant, activity_payload)
        except Exception as exc:
            session.rollback()
            current = session.get(ActivityImportSubmission, row.id)
            if current:
                current.status = "FAILED"
            if isinstance(exc, StravaControlError):
                if exc.reason_code == "ACTIVITY_LINK_UNRESOLVED":
                    reason = (
                        "Strava share link could not be resolved. "
                        "Confirm the copied link still opens the activity in Strava and retry."
                    )
                elif exc.reason_code == "ACTIVITY_LINK_RESOLVER_UNAVAILABLE":
                    reason = "Strava share-link resolver is temporarily unavailable. Please retry later."
                else:
                    reason = (
                        "Strava session could not process this link. "
                        "Check the Strava session and retry later."
                    )
                logger.warning(
                    "activity_import_control_failed submission=%s reason=%s",
                    row.id,
                    exc.reason_code or str(exc),
                    extra={"request_id": "-"},
                )
            elif isinstance(exc, ActivityExtractionError):
                reason = str(exc)[:500]
                logger.warning(
                    "activity_import_extraction_failed submission=%s reason=%s",
                    row.id,
                    reason,
                    extra={"request_id": "-"},
                )
            elif isinstance(exc, (ValueError, TypeError, KeyError)):
                reason = (
                    "Strava activity data could not be extracted. "
                    "Please use a valid activity link."
                )
                logger.warning(
                    "activity_import_payload_failed submission=%s reason=%s",
                    row.id,
                    str(exc),
                    extra={"request_id": "-"},
                )
            else:
                reason = "Activity import worker failed. Please retry later."
                logger.exception(
                    "activity_import_processing_failed submission=%s",
                    row.id,
                    extra={"request_id": "-"},
                )
            if current:
                current.failure_reason = reason
                session.commit()

    @staticmethod
    def _parse_activity_start(payload: dict[str, Any]) -> datetime:
        value = payload.get("start_date_utc")
        if value:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                raise ValueError("activity timestamp must include timezone")
            return parsed
        activity_date = date.fromisoformat(str(payload.get("activity_date") or ""))
        return datetime.combine(activity_date, datetime.min.time(), tzinfo=UTC)

    @staticmethod
    def _deliver_mapped_activity(session, row, participant, payload: dict[str, Any]) -> None:
        if participant is None:
            row.status = "FAILED"
            row.failure_reason = "The submitting participant no longer exists."
            session.commit()
            return

        try:
            started_at = ActivityImportQueueWorker._parse_activity_start(payload)
        except ValueError:
            row.status = "FAILED"
            row.failure_reason = "Strava did not provide a usable activity date or timestamp."
            session.commit()
            return

        duration = int(payload.get("duration_seconds") or 0)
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
                "distance_km": payload.get("distance_km") or 0,
                "source_url": payload.get("source_url") or row.source_url,
            },
        )
        row.reviewed_by = "SYSTEM_QUEUE"
        row.reviewed_at = utc_now()
        row.imported_activity_id = result.get("activity_id")
        row.failure_reason = None
        if result.get("status") == "DUPLICATE":
            row.status = "ALREADY_SYNCED"
        elif result.get("status") == "SAVED":
            row.status = "DELIVERED"
        else:
            row.status = "FAILED"
            row.failure_reason = "Activity could not be delivered to ORA."

        pending = session.scalar(
            select(StravaPendingActivity).where(
                StravaPendingActivity.activity_id == row.activity_id
            )
        )
        if pending and row.status in {"DELIVERED", "ALREADY_SYNCED"}:
            pending.status = "SYNCED"
            pending.failure_reason = None
            pending.processed_at = utc_now()
        session.commit()

    @staticmethod
    def _record_athlete_and_pending_activity(
        session,
        activity_id: str,
        athlete_id: str,
        raw: dict[str, Any],
        payload: dict[str, Any],
        create_pending: bool,
    ) -> None:
        athlete = session.scalar(
            select(StravaAthlete).where(StravaAthlete.athlete_id == athlete_id)
        )
        if athlete is None:
            session.add(
                StravaAthlete(
                    athlete_id=athlete_id,
                    athlete_name=str(raw.get("athlete") or "").strip() or None,
                    discovered_activity_count=1,
                )
            )
        elif not athlete.athlete_name and raw.get("athlete"):
            athlete.athlete_name = str(raw["athlete"]).strip()

        if not create_pending:
            return
        pending = session.scalar(
            select(StravaPendingActivity).where(StravaPendingActivity.activity_id == activity_id)
        )
        if pending is None:
            session.add(
                StravaPendingActivity(
                    activity_id=activity_id,
                    athlete_id=athlete_id,
                    payload=payload,
                    status="PENDING_MAPPING",
                    failure_reason="Strava Athlete ID is not mapped to a participant.",
                )
            )
        elif pending.status != "SYNCED":
            pending.athlete_id = athlete_id
            pending.payload = payload
            pending.status = "PENDING_MAPPING"
            pending.failure_reason = "Strava Athlete ID is not mapped to a participant."

    @staticmethod
    def _activity_payload(raw: dict[str, Any], source_url: str) -> dict[str, Any]:
        return {
            "activity_id": str(raw.get("activity_id") or ""),
            "athlete_id": str(raw.get("athlete_id") or ""),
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
            "source_url": raw.get("activity_url") or raw.get("resolved_url") or source_url,
        }
