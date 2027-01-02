from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    PrimaryKeyConstraint,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class Participant(TimestampMixin, Base):
    __tablename__ = "participants"
    __table_args__ = (UniqueConstraint("nik", name="uq_participants_nik"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    public_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), unique=True, default=uuid4, nullable=False
    )
    nik: Mapped[str] = mapped_column(String(64), nullable=False)
    nickname: Mapped[str | None] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)


class ParticipantCredential(Base):
    __tablename__ = "participant_credentials"
    __table_args__ = (
        UniqueConstraint("participant_id", name="uq_participant_credentials_participant"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    credential_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    algorithm: Mapped[str] = mapped_column(String(48), nullable=False)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class WardrobeGM(Base):
    __tablename__ = "wardrobe_gms"

    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class ParticipantSession(Base):
    __tablename__ = "participant_sessions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("participants.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    token_hash: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Division(TimestampMixin, Base):
    __tablename__ = "divisions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Guild(TimestampMixin, Base):
    __tablename__ = "guilds"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    legacy_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(120))
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class ParticipantMembership(Base):
    __tablename__ = "participant_memberships"
    __table_args__ = (
        UniqueConstraint("participant_id", "guild_id", "valid_from", name="uq_membership_period"),
        Index("ix_memberships_participant_current", "participant_id", "current"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    division_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("divisions.id", ondelete="RESTRICT"), nullable=False
    )
    guild_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("guilds.id", ondelete="RESTRICT"), nullable=False
    )
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    valid_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    current: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Configuration(Base):
    __tablename__ = "configurations"
    __table_args__ = (
        UniqueConstraint("config_key", "version", name="uq_configuration_key_version"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    config_key: Mapped[str] = mapped_column(String(120), nullable=False)
    config_value: Mapped[str] = mapped_column(Text, nullable=False)
    data_type: Mapped[str] = mapped_column(String(24), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Season(TimestampMixin, Base):
    __tablename__ = "seasons"
    __table_args__ = (
        UniqueConstraint("season_number", name="uq_seasons_number"),
        CheckConstraint("end_date >= start_date", name="ck_seasons_date_order"),
        Index("ix_seasons_status_period", "status", "start_date", "end_date"),
        Index(
            "uq_seasons_active",
            "status",
            unique=True,
            postgresql_where=text("status = 'ACTIVE'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    season_number: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="DRAFT", nullable=False)
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    archived_by: Mapped[str | None] = mapped_column(String(120))
    total_participants: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_distance_km: Mapped[Decimal] = mapped_column(
        Numeric(14, 3), default=Decimal("0"), nullable=False
    )
    total_xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    individual_ranking: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON)
    guild_ranking: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON)


class SeasonParticipantStat(Base):
    __tablename__ = "season_participant_stats"
    __table_args__ = (
        UniqueConstraint(
            "season_id", "participant_id", name="uq_season_participant_stats_identity"
        ),
        Index("ix_season_participant_stats_season_xp", "season_id", "season_xp"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    season_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("seasons.id", ondelete="RESTRICT"), nullable=False
    )
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    season_xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    season_distance_km: Mapped[Decimal] = mapped_column(
        Numeric(14, 3), default=Decimal("0"), nullable=False
    )
    season_activity_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class Level(Base):
    __tablename__ = "levels"
    __table_args__ = (
        CheckConstraint("required_total_xp >= 0", name="ck_levels_xp_non_negative"),
        UniqueConstraint("required_total_xp", name="uq_levels_required_xp"),
    )

    level: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    required_total_xp: Mapped[int] = mapped_column(Integer, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Quest(TimestampMixin, Base):
    __tablename__ = "quests"
    __table_args__ = (
        CheckConstraint("target_value >= 0", name="ck_quests_target_non_negative"),
        CheckConstraint("reward_xp >= 0", name="ck_quests_reward_non_negative"),
        CheckConstraint(
            "ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at", name="ck_quests_period"
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    legacy_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    quest_type: Mapped[str] = mapped_column(String(48), nullable=False)
    target_value: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    reward_xp: Mapped[int] = mapped_column(Integer, nullable=False)
    reward_title_id: Mapped[str | None] = mapped_column(
        String(120), ForeignKey("title_catalog.title_id", ondelete="RESTRICT")
    )
    reward_aura_id: Mapped[str | None] = mapped_column(
        String(120), ForeignKey("aura_catalog.aura_id", ondelete="RESTRICT")
    )
    period_type: Mapped[str] = mapped_column(String(24), nullable=False)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)


class QuestClaim(Base):
    __tablename__ = "quest_claims"
    __table_args__ = (
        UniqueConstraint("participant_id", "quest_id", "period_key", name="uq_quest_claim_period"),
        CheckConstraint("reward_xp >= 0", name="ck_quest_claim_reward_non_negative"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    quest_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("quests.id", ondelete="RESTRICT"), nullable=False
    )
    period_key: Mapped[str] = mapped_column(String(48), nullable=False)
    reward_xp: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="claimed", nullable=False)
    claimed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class ActivityImportBatch(Base):
    __tablename__ = "activity_import_batches"
    __table_args__ = (
        UniqueConstraint("source_system", "payload_hash", name="uq_import_source_payload"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    source_system: Mapped[str] = mapped_column(String(48), nullable=False)
    payload_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(24), default="received", nullable=False)


class ActivityImportSubmission(TimestampMixin, Base):
    __tablename__ = "activity_import_submissions"
    __table_args__ = (
        UniqueConstraint("activity_id", name="uq_activity_import_submission_activity"),
        Index(
            "ix_activity_import_submission_participant_created",
            "participant_id",
            "created_at",
        ),
        Index(
            "ix_activity_import_submission_participant_url",
            "participant_id",
            "source_url",
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    activity_id: Mapped[str] = mapped_column(String(160), nullable=False)
    athlete_id: Mapped[str] = mapped_column(String(80), nullable=False)
    source_url: Mapped[str] = mapped_column(String(500), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="PENDING_REVIEW", nullable=False)
    rejection_reason: Mapped[str | None] = mapped_column(String(500))
    failure_reason: Mapped[str | None] = mapped_column(String(500))
    reviewed_by: Mapped[str | None] = mapped_column(String(120))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    imported_activity_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("activities.id", ondelete="RESTRICT")
    )
    source_kind: Mapped[str] = mapped_column(String(24), default="STRAVA_LINK", nullable=False)
    screenshot_path: Mapped[str | None] = mapped_column(String(500))
    screenshot_sha256: Mapped[str | None] = mapped_column(String(64))
    screenshot_media_type: Mapped[str | None] = mapped_column(String(80))
    screenshot_size_bytes: Mapped[int | None] = mapped_column(Integer)
    processing_status: Mapped[str | None] = mapped_column(String(24))
    validation_status: Mapped[str | None] = mapped_column(String(24))
    approval_status: Mapped[str | None] = mapped_column(String(24))
    raw_ocr_text: Mapped[str | None] = mapped_column(Text)
    raw_ocr_result: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    extracted_data: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    confidence: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    validation_reasons: Mapped[list[str] | None] = mapped_column(JSON)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    approval_reason: Mapped[str | None] = mapped_column(String(500))
    bulk_operation_id: Mapped[str | None] = mapped_column(String(80))


class Activity(Base):
    __tablename__ = "activities"
    __table_args__ = (
        UniqueConstraint("source_system", "source_activity_id", name="uq_activity_source_identity"),
        UniqueConstraint("idempotency_key", name="uq_activity_idempotency_key"),
        CheckConstraint("duration_seconds >= 0", name="ck_activities_duration_non_negative"),
        CheckConstraint("distance_km >= 0", name="ck_activities_distance_non_negative"),
        CheckConstraint(
            "ended_at IS NULL OR ended_at >= started_at", name="ck_activities_time_order"
        ),
        Index("ix_activities_participant_started", "participant_id", "started_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    import_batch_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("activity_import_batches.id", ondelete="RESTRICT")
    )
    source_system: Mapped[str] = mapped_column(String(48), nullable=False)
    source_activity_id: Mapped[str | None] = mapped_column(String(160))
    source_athlete_id: Mapped[str | None] = mapped_column(String(80))
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    distance_km: Mapped[Decimal] = mapped_column(Numeric(12, 3), nullable=False)
    avg_pace_seconds_per_km: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    status: Mapped[str] = mapped_column(String(24), default="accepted", nullable=False)
    gameplay_eligible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    device_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    source_url: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class ActivityGPSPoint(Base):
    __tablename__ = "activity_gps_points"
    __table_args__ = (
        UniqueConstraint("activity_id", "sequence", name="uq_gps_activity_sequence"),
        CheckConstraint("latitude >= -90 AND latitude <= 90", name="ck_gps_latitude"),
        CheckConstraint("longitude >= -180 AND longitude <= 180", name="ck_gps_longitude"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    activity_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("activities.id", ondelete="RESTRICT"), nullable=False
    )
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class ActivitySyncAttempt(Base):
    __tablename__ = "activity_sync_attempts"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    activity_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("activities.id", ondelete="RESTRICT"), nullable=False
    )
    idempotency_key: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    attempt_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    next_retry_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    response_code: Mapped[int | None] = mapped_column(Integer)
    last_error: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class ActivityDuplicateRelation(Base):
    __tablename__ = "activity_duplicate_relations"
    __table_args__ = (
        UniqueConstraint(
            "duplicate_activity_id", "canonical_activity_id", name="uq_activity_duplicate_pair"
        ),
        CheckConstraint(
            "duplicate_activity_id <> canonical_activity_id", name="ck_activity_not_self_duplicate"
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    duplicate_activity_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("activities.id", ondelete="RESTRICT"), nullable=False
    )
    canonical_activity_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("activities.id", ondelete="RESTRICT"), nullable=False
    )
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    detected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    reconciled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class XPLedger(Base):
    __tablename__ = "xp_ledger"
    __table_args__ = (UniqueConstraint("business_key", name="uq_xp_ledger_business_key"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    entry_type: Mapped[str] = mapped_column(String(32), nullable=False)
    source_entity: Mapped[str] = mapped_column(String(64), nullable=False)
    source_id: Mapped[str] = mapped_column(String(160), nullable=False)
    business_key: Mapped[str] = mapped_column(String(200), nullable=False)
    xp_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    rule_version: Mapped[str] = mapped_column(String(48), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    metadata_json: Mapped[dict[str, Any] | None] = mapped_column("metadata", JSON)


class XPBalance(Base):
    __tablename__ = "xp_balances"
    __table_args__ = (CheckConstraint("total_xp >= 0", name="ck_xp_balance_non_negative"),)

    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), primary_key=True
    )
    total_xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_level: Mapped[int | None] = mapped_column(Integer)
    recalculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class StreakFact(Base):
    __tablename__ = "streak_facts"
    __table_args__ = (
        UniqueConstraint("participant_id", "streak_type", "date_key", name="uq_streak_fact_day"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    streak_type: Mapped[str] = mapped_column(String(32), nullable=False)
    date_key: Mapped[date] = mapped_column(Date, nullable=False)
    count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    source_entity: Mapped[str] = mapped_column(String(64), nullable=False)
    source_id: Mapped[str] = mapped_column(String(160), nullable=False)


class Event(TimestampMixin, Base):
    __tablename__ = "events"
    __table_args__ = (CheckConstraint("ends_at >= starts_at", name="ck_events_time_order"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    legacy_event_id: Mapped[str | None] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    qr_token_hash: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(24), default="scheduled", nullable=False)
    count_for_streak: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("event_id", "participant_id", name="uq_attendance_event_participant"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    event_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("events.id", ondelete="RESTRICT"), nullable=False
    )
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    checked_in_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    validation_status: Mapped[str] = mapped_column(String(24), default="valid", nullable=False)


class AttendanceRewardRule(Base):
    __tablename__ = "attendance_reward_rules"
    __table_args__ = (
        UniqueConstraint("event_id", "reward_type", "milestone", name="uq_attendance_reward_rule"),
        CheckConstraint("milestone >= 0", name="ck_attendance_milestone_non_negative"),
        CheckConstraint("xp_delta >= 0", name="ck_attendance_reward_non_negative"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    event_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("events.id", ondelete="RESTRICT")
    )
    reward_type: Mapped[str] = mapped_column(String(48), nullable=False)
    milestone: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    xp_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)


class RewardTransaction(Base):
    __tablename__ = "reward_transactions"
    __table_args__ = (UniqueConstraint("business_key", name="uq_reward_transaction_business_key"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    business_key: Mapped[str] = mapped_column(String(200), nullable=False)
    source_entity: Mapped[str] = mapped_column(String(64), nullable=False)
    source_id: Mapped[str] = mapped_column(String(160), nullable=False)
    reward_type: Mapped[str] = mapped_column(String(48), nullable=False)
    xp_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    created_by: Mapped[str] = mapped_column(String(120), nullable=False)
    metadata_json: Mapped[dict[str, Any] | None] = mapped_column("metadata", JSON)


class AdminRole(Base):
    __tablename__ = "admin_roles"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class AdminPermission(Base):
    __tablename__ = "admin_permissions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)


class AdminRolePermission(Base):
    __tablename__ = "admin_role_permissions"
    __table_args__ = (
        PrimaryKeyConstraint("role_id", "permission_id", name="pk_admin_role_permissions"),
    )

    role_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("admin_roles.id", ondelete="RESTRICT"), nullable=False
    )
    permission_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("admin_permissions.id", ondelete="RESTRICT"),
        nullable=False,
    )


class AdminSession(Base):
    __tablename__ = "admin_sessions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    role_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("admin_roles.id", ondelete="RESTRICT"), nullable=False
    )
    actor_key: Mapped[str] = mapped_column(String(120), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AdminCredential(TimestampMixin, Base):
    __tablename__ = "admin_credentials"
    __table_args__ = (UniqueConstraint("username", name="uq_admin_credentials_username"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    username: Mapped[str] = mapped_column(String(120), nullable=False)
    credential_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("admin_roles.id", ondelete="RESTRICT"), nullable=False
    )
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StravaAthleteMapping(TimestampMixin, Base):
    __tablename__ = "strava_athlete_mappings"
    __table_args__ = (
        Index(
            "uq_strava_mapping_athlete_active",
            "athlete_id",
            unique=True,
            postgresql_where=text("active IS TRUE"),
        ),
        Index(
            "uq_strava_mapping_participant_active",
            "participant_id",
            unique=True,
            postgresql_where=text("active IS TRUE"),
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    athlete_id: Mapped[str] = mapped_column(String(80), nullable=False)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    mapped_by: Mapped[str] = mapped_column(String(120), nullable=False)


class StravaAccountVerification(TimestampMixin, Base):
    __tablename__ = "strava_account_verifications"
    __table_args__ = (
        Index("ix_strava_verification_participant_status", "participant_id", "status"),
        Index("ix_strava_verification_athlete_status", "athlete_id", "status"),
        Index(
            "uq_strava_verification_pending_participant",
            "participant_id",
            unique=True,
            postgresql_where=text("status = 'PENDING'"),
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    athlete_id: Mapped[str] = mapped_column(String(80), nullable=False)
    athlete_name: Mapped[str | None] = mapped_column(String(160))
    activity_id: Mapped[str | None] = mapped_column(String(160))
    source_url: Mapped[str | None] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(24), default="PENDING", nullable=False)
    rejection_reason: Mapped[str | None] = mapped_column(String(500))
    reviewed_by: Mapped[str | None] = mapped_column(String(120))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSON)


class StravaAthlete(TimestampMixin, Base):
    __tablename__ = "strava_athletes"
    __table_args__ = (UniqueConstraint("athlete_id", name="uq_strava_athlete_directory_id"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    athlete_id: Mapped[str] = mapped_column(String(80), nullable=False)
    athlete_name: Mapped[str | None] = mapped_column(String(160))
    discovered_activity_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StravaPendingActivity(TimestampMixin, Base):
    __tablename__ = "strava_pending_activities"
    __table_args__ = (UniqueConstraint("activity_id", name="uq_strava_pending_activity_id"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    activity_id: Mapped[str] = mapped_column(String(160), nullable=False)
    athlete_id: Mapped[str] = mapped_column(String(80), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="PENDING_MAPPING", nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(String(500))
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StravaIngestionRequest(Base):
    __tablename__ = "strava_ingestion_requests"
    __table_args__ = (UniqueConstraint("idempotency_key", name="uq_strava_ingestion_idempotency"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    source_system: Mapped[str] = mapped_column(String(48), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(200), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    response_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    admin_session_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("admin_sessions.id", ondelete="RESTRICT")
    )
    participant_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT")
    )
    actor_type: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(160))
    result: Mapped[str] = mapped_column(String(24), nullable=False)
    metadata_json: Mapped[dict[str, Any] | None] = mapped_column("metadata", JSON)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class IntegrationJob(Base):
    __tablename__ = "integration_jobs"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    source_system: Mapped[str] = mapped_column(String(48), nullable=False)
    job_type: Mapped[str] = mapped_column(String(64), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_error: Mapped[str | None] = mapped_column(String(500))
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class MigrationBatch(Base):
    __tablename__ = "migration_batches"
    __table_args__ = (UniqueConstraint("batch_key", name="uq_migration_batch_key"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    source_system: Mapped[str] = mapped_column(String(48), nullable=False)
    source_version: Mapped[str | None] = mapped_column(String(120))
    batch_key: Mapped[str] = mapped_column(String(200), nullable=False)
    export_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    schema_fingerprint: Mapped[str | None] = mapped_column(String(128))
    checksum: Mapped[str | None] = mapped_column(String(128))
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class MigrationException(Base):
    __tablename__ = "migration_exceptions"
    __table_args__ = (
        UniqueConstraint(
            "batch_id", "source_entity", "source_key", name="uq_migration_exception_source"
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    batch_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("migration_batches.id", ondelete="RESTRICT"),
        nullable=False,
    )
    source_entity: Mapped[str] = mapped_column(String(80), nullable=False)
    source_key: Mapped[str] = mapped_column(String(200), nullable=False)
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    details: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class ReconciliationResult(Base):
    __tablename__ = "reconciliation_results"
    __table_args__ = (
        UniqueConstraint("batch_id", "entity_type", "metric_name", name="uq_reconciliation_metric"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    batch_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("migration_batches.id", ondelete="RESTRICT"),
        nullable=False,
    )
    entity_type: Mapped[str] = mapped_column(String(80), nullable=False)
    metric_name: Mapped[str] = mapped_column(String(120), nullable=False)
    expected_value: Mapped[Decimal | None] = mapped_column(Numeric(20, 3))
    actual_value: Mapped[Decimal | None] = mapped_column(Numeric(20, 3))
    difference_value: Mapped[Decimal | None] = mapped_column(Numeric(20, 3))
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class CharacterEvolutionVersion(TimestampMixin, Base):
    """Versioned character evolution master configuration."""

    __tablename__ = "character_evolution_versions"
    __table_args__ = (UniqueConstraint("version", name="uq_character_evolution_version"),)

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="DRAFT", nullable=False)
    created_by: Mapped[str | None] = mapped_column(String(120))
    applied_by: Mapped[str | None] = mapped_column(String(120))
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CharacterEvolution(Base):
    __tablename__ = "character_evolutions"
    __table_args__ = (
        UniqueConstraint("version_id", "stable_id", name="uq_character_evolution_version_id"),
        CheckConstraint("min_level >= 1", name="ck_character_evolution_min_level"),
        CheckConstraint(
            "max_level IS NULL OR max_level >= min_level",
            name="ck_character_evolution_level_range",
        ),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    version_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("character_evolution_versions.id", ondelete="CASCADE"),
        nullable=False,
    )
    stable_id: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    min_level: Mapped[int] = mapped_column(Integer, nullable=False)
    max_level: Mapped[int | None] = mapped_column(Integer)
    theme_color: Mapped[str] = mapped_column(String(32), nullable=False)
    visual_effect: Mapped[str | None] = mapped_column(String(160))
    default_aura_type: Mapped[str | None] = mapped_column(String(24))
    default_aura_color: Mapped[str | None] = mapped_column(String(24))
    secondary_aura_type: Mapped[str | None] = mapped_column(String(24))
    secondary_aura_color: Mapped[str | None] = mapped_column(String(24))
    sprite_asset: Mapped[str] = mapped_column(String(240), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class CharacterAsset(Base):
    __tablename__ = "character_assets"

    asset_id: Mapped[str] = mapped_column(String(120), primary_key=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    source_path: Mapped[str] = mapped_column(String(240), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    width: Mapped[int] = mapped_column(Integer, nullable=False)
    height: Mapped[int] = mapped_column(Integer, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class AuraCatalog(Base):
    """Central catalog for every participant-facing aura cosmetic."""

    __tablename__ = "aura_catalog"

    aura_id: Mapped[str] = mapped_column(String(120), primary_key=True)
    aura_type: Mapped[str] = mapped_column(String(24), nullable=False)
    aura_color: Mapped[str] = mapped_column(String(24), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(48), nullable=False)
    rarity: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    auto_equip_priority: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unlock_condition: Mapped[str] = mapped_column(
        String(32), default="MINIMUM_LEVEL", nullable=False
    )
    required_level: Mapped[int | None] = mapped_column(Integer)
    animation_fps: Mapped[int] = mapped_column(Integer, default=12, nullable=False)
    animation_loop: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    display_scale: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("1.00"), nullable=False
    )
    display_width: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("1.00"), nullable=False
    )
    display_height: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("1.00"), nullable=False
    )
    opacity: Mapped[Decimal] = mapped_column(
        Numeric(4, 3), default=Decimal("1.000"), nullable=False
    )
    offset_x: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), default=Decimal("0.00"), nullable=False
    )
    offset_y: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), default=Decimal("0.00"), nullable=False
    )
    render_layer: Mapped[str] = mapped_column(
        String(32), default="behind-character", nullable=False
    )
    asset_ref: Mapped[str | None] = mapped_column(String(240))
    cosmetic_slot: Mapped[str] = mapped_column(String(32), default="PRIMARY_AURA", nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class TitleCatalog(TimestampMixin, Base):
    """Central catalog for static TEXT and NAMEPLATE participant titles."""

    __tablename__ = "title_catalog"

    title_id: Mapped[str] = mapped_column(String(120), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    family: Mapped[str] = mapped_column(String(32), nullable=False)
    display_type: Mapped[str] = mapped_column(String(24), nullable=False)
    rarity: Mapped[str] = mapped_column(String(32), nullable=False)
    nameplate_asset_ref: Mapped[str | None] = mapped_column(String(240))
    nameplate_text_safe_area: Mapped[dict[str, int] | None] = mapped_column(JSON)
    text_color: Mapped[str | None] = mapped_column(String(32))
    text_gradient: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    text_outline: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    glow_config: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    ornament: Mapped[str | None] = mapped_column(String(120))
    unlock_method: Mapped[str] = mapped_column(String(32), default="LEVEL", nullable=False)
    unlock_config: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class TitleOwnership(Base):
    __tablename__ = "title_ownerships"
    __table_args__ = (
        UniqueConstraint("participant_id", "title_id", name="uq_title_ownership"),
        Index("ix_title_ownership_participant", "participant_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    title_id: Mapped[str] = mapped_column(
        String(120), ForeignKey("title_catalog.title_id", ondelete="RESTRICT"), nullable=False
    )
    unlocked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    unlock_source: Mapped[str] = mapped_column(String(32), default="LEVEL", nullable=False)
    reward_reference: Mapped[str | None] = mapped_column(String(200))


class ParticipantTitleSetting(Base):
    __tablename__ = "participant_title_settings"

    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), primary_key=True
    )
    active_title_id: Mapped[str | None] = mapped_column(
        String(120), ForeignKey("title_catalog.title_id", ondelete="RESTRICT")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class AuraOwnership(Base):
    __tablename__ = "aura_ownerships"
    __table_args__ = (
        UniqueConstraint("participant_id", "aura_id", name="uq_aura_ownership"),
        Index("ix_aura_ownership_participant", "participant_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    aura_id: Mapped[str] = mapped_column(
        String(120), ForeignKey("aura_catalog.aura_id", ondelete="RESTRICT"), nullable=False
    )
    unlocked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    source: Mapped[str] = mapped_column(String(32), default="LEVEL", nullable=False)


class CharacterOwnership(Base):
    __tablename__ = "character_ownerships"
    __table_args__ = (
        UniqueConstraint("participant_id", "character_id", name="uq_character_ownership"),
        Index("ix_character_ownership_participant", "participant_id"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), nullable=False
    )
    character_id: Mapped[str] = mapped_column(String(80), nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class CharacterSetting(Base):
    __tablename__ = "character_settings"

    participant_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True), ForeignKey("participants.id", ondelete="RESTRICT"), primary_key=True
    )
    mode: Mapped[str] = mapped_column(String(16), default="AUTO", nullable=False)
    equipped_character_id: Mapped[str | None] = mapped_column(String(80))
    aura_customized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    equipped_aura_type: Mapped[str | None] = mapped_column(String(24))
    equipped_aura_color: Mapped[str | None] = mapped_column(String(24))
    equipped_secondary_aura_type: Mapped[str | None] = mapped_column(String(24))
    equipped_secondary_aura_color: Mapped[str | None] = mapped_column(String(24))
    head_effect_customized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    equipped_head_effect_id: Mapped[str | None] = mapped_column(String(120))
    storm_aura_customized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    equipped_storm_aura_id: Mapped[str | None] = mapped_column(String(120))
    wings_customized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    equipped_wings_id: Mapped[str | None] = mapped_column(String(120))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class CharacterAuditHistory(Base):
    __tablename__ = "character_audit_history"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid4)
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    config_version: Mapped[int | None] = mapped_column(Integer)
    detail: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
