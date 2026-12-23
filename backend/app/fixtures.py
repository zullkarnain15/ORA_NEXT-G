from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID, uuid5

from sqlalchemy.orm import Session

from .models import (
    Activity,
    ActivityDuplicateRelation,
    ActivityGPSPoint,
    ActivityImportBatch,
    ActivitySyncAttempt,
    AttendanceRecord,
    AttendanceRewardRule,
    Division,
    Event,
    Guild,
    Level,
    Participant,
    ParticipantCredential,
    ParticipantMembership,
    Quest,
    QuestClaim,
    RewardTransaction,
    XPBalance,
    XPLedger,
)
from .security import hash_pin

SYNTHETIC_NAMESPACE = UUID("5f1e9cc7-4cfb-45e3-bb4b-4df99a32f9a0")
SYNTHETIC_TIMESTAMP = datetime(2026, 1, 1, 7, 0, tzinfo=UTC)


def synthetic_id(name: str) -> UUID:
    return uuid5(SYNTHETIC_NAMESPACE, name)


def _ensure(session: Session, model: type, identifier: UUID | int, **values):
    instance = session.get(model, identifier)
    if instance is None:
        instance = model(**values)
        session.add(instance)
    else:
        for key, value in values.items():
            if key not in {"id", "level", "participant_id"}:
                setattr(instance, key, value)
    return instance


def seed_synthetic_data(session: Session) -> dict[str, int]:
    """Load deterministic, artificial records only; safe to run repeatedly."""
    division = _ensure(
        session,
        Division,
        synthetic_id("division-alpha"),
        id=synthetic_id("division-alpha"),
        code="SYNTH-DIV-A",
        name="Synthetic Division Alpha",
        active=True,
    )
    guild = _ensure(
        session,
        Guild,
        synthetic_id("guild-sunrise"),
        id=synthetic_id("guild-sunrise"),
        legacy_id="SYNTH-GUILD-001",
        name="Synthetic Sunrise Guild",
        display_name="Synthetic Sunrise",
        status="active",
        sort_order=1,
    )
    participant = _ensure(
        session,
        Participant,
        synthetic_id("participant-001"),
        id=synthetic_id("participant-001"),
        public_id=synthetic_id("public-participant-001"),
        nik="SYNTHETIC-PARTICIPANT-001",
        nickname="Artificial Runner One",
        status="active",
    )
    session.flush()

    _ensure(
        session,
        ParticipantCredential,
        synthetic_id("credential-001"),
        id=synthetic_id("credential-001"),
        participant_id=participant.id,
        credential_hash=hash_pin("1234"),
        algorithm="scrypt",
        changed_at=SYNTHETIC_TIMESTAMP,
        created_at=SYNTHETIC_TIMESTAMP,
    )

    membership = _ensure(
        session,
        ParticipantMembership,
        synthetic_id("membership-001"),
        id=synthetic_id("membership-001"),
        participant_id=participant.id,
        division_id=division.id,
        guild_id=guild.id,
        valid_from=SYNTHETIC_TIMESTAMP,
        current=True,
    )
    _ = membership
    for level_number, name, xp in ((1, "Synthetic Novice", 0), (2, "Synthetic Scout", 100)):
        _ensure(
            session,
            Level,
            level_number,
            level=level_number,
            name=name,
            required_total_xp=xp,
            active=True,
        )
    quest = _ensure(
        session,
        Quest,
        synthetic_id("quest-distance-001"),
        id=synthetic_id("quest-distance-001"),
        legacy_id="SYNTH-QUEST-001",
        name="Synthetic Distance Quest",
        quest_type="distance",
        target_value=Decimal("5.000"),
        unit="km",
        reward_xp=50,
        period_type="daily",
        starts_at=SYNTHETIC_TIMESTAMP,
        ends_at=datetime(2026, 1, 2, 7, 0, tzinfo=UTC),
        active=True,
        version=1,
    )
    import_batch = _ensure(
        session,
        ActivityImportBatch,
        synthetic_id("import-batch-001"),
        id=synthetic_id("import-batch-001"),
        source_system="synthetic-fixture",
        payload_hash="synthetic-payload-sha256-001",
        received_at=SYNTHETIC_TIMESTAMP,
        status="consumed",
    )
    session.flush()
    canonical = _ensure(
        session,
        Activity,
        synthetic_id("activity-canonical-001"),
        id=synthetic_id("activity-canonical-001"),
        participant_id=participant.id,
        import_batch_id=import_batch.id,
        source_system="synthetic-fixture",
        source_activity_id="SYNTH-ACTIVITY-001",
        idempotency_key="synthetic-idempotency-001",
        started_at=SYNTHETIC_TIMESTAMP,
        ended_at=datetime(2026, 1, 1, 7, 30, tzinfo=UTC),
        duration_seconds=1800,
        distance_km=Decimal("5.000"),
        avg_pace_seconds_per_km=Decimal("360.00"),
        status="accepted",
    )
    duplicate = _ensure(
        session,
        Activity,
        synthetic_id("activity-duplicate-001"),
        id=synthetic_id("activity-duplicate-001"),
        participant_id=participant.id,
        import_batch_id=import_batch.id,
        source_system="synthetic-fixture",
        source_activity_id="SYNTH-ACTIVITY-001-RETRY",
        idempotency_key="synthetic-idempotency-001-retry",
        started_at=SYNTHETIC_TIMESTAMP,
        ended_at=datetime(2026, 1, 1, 7, 30, tzinfo=UTC),
        duration_seconds=1800,
        distance_km=Decimal("5.000"),
        avg_pace_seconds_per_km=Decimal("360.00"),
        status="duplicate",
    )
    session.flush()
    _ensure(
        session,
        ActivityGPSPoint,
        synthetic_id("gps-point-001"),
        id=synthetic_id("gps-point-001"),
        activity_id=canonical.id,
        sequence=1,
        latitude=Decimal("-6.200000"),
        longitude=Decimal("106.816666"),
        recorded_at=SYNTHETIC_TIMESTAMP,
    )
    _ensure(
        session,
        ActivitySyncAttempt,
        synthetic_id("sync-attempt-001"),
        id=synthetic_id("sync-attempt-001"),
        activity_id=canonical.id,
        idempotency_key="synthetic-sync-001",
        status="saved",
        attempt_count=1,
    )
    _ensure(
        session,
        ActivityDuplicateRelation,
        synthetic_id("duplicate-relation-001"),
        id=synthetic_id("duplicate-relation-001"),
        duplicate_activity_id=duplicate.id,
        canonical_activity_id=canonical.id,
        reason="Synthetic records intentionally share the same source activity semantics.",
        detected_at=SYNTHETIC_TIMESTAMP,
    )
    _ensure(
        session,
        QuestClaim,
        synthetic_id("quest-claim-001"),
        id=synthetic_id("quest-claim-001"),
        participant_id=participant.id,
        quest_id=quest.id,
        period_key="2026-01-01",
        reward_xp=50,
        status="claimed",
        claimed_at=SYNTHETIC_TIMESTAMP,
        created_at=SYNTHETIC_TIMESTAMP,
    )
    event = _ensure(
        session,
        Event,
        synthetic_id("event-001"),
        id=synthetic_id("event-001"),
        legacy_event_id="SYNTH-EVENT-001",
        name="Synthetic Community Run",
        starts_at=SYNTHETIC_TIMESTAMP,
        ends_at=datetime(2026, 1, 1, 9, 0, tzinfo=UTC),
        qr_token_hash="synthetic-qr-hash-001",
        status="completed",
        count_for_streak=True,
    )
    session.flush()
    _ensure(
        session,
        AttendanceRecord,
        synthetic_id("attendance-001"),
        id=synthetic_id("attendance-001"),
        event_id=event.id,
        participant_id=participant.id,
        checked_in_at=SYNTHETIC_TIMESTAMP,
        validation_status="valid",
    )
    _ensure(
        session,
        AttendanceRewardRule,
        synthetic_id("attendance-rule-001"),
        id=synthetic_id("attendance-rule-001"),
        event_id=event.id,
        reward_type="BASE",
        milestone=1,
        xp_delta=25,
        status="active",
    )
    _ensure(
        session,
        XPLedger,
        synthetic_id("xp-ledger-001"),
        id=synthetic_id("xp-ledger-001"),
        participant_id=participant.id,
        entry_type="historical_opening_balance",
        source_entity="synthetic_fixture",
        source_id="SYNTHETIC-SNAPSHOT-001",
        business_key="synthetic-opening-balance-001",
        xp_delta=75,
        rule_version="fixture-1",
        occurred_at=SYNTHETIC_TIMESTAMP,
        created_by="synthetic-fixture",
        metadata_json={"artificial": True},
    )
    _ensure(
        session,
        XPBalance,
        participant.id,
        participant_id=participant.id,
        total_xp=75,
        current_level=1,
        recalculated_at=SYNTHETIC_TIMESTAMP,
    )
    _ensure(
        session,
        RewardTransaction,
        synthetic_id("reward-transaction-001"),
        id=synthetic_id("reward-transaction-001"),
        participant_id=participant.id,
        business_key="synthetic-reward-001",
        source_entity="synthetic_fixture",
        source_id="SYNTHETIC-SNAPSHOT-001",
        reward_type="opening_balance",
        xp_delta=75,
        occurred_at=SYNTHETIC_TIMESTAMP,
        created_by="synthetic-fixture",
        metadata_json={"artificial": True},
    )
    session.flush()
    return {
        "participants": 1,
        "activities": 2,
        "quest_claims": 1,
        "attendance_records": 1,
        "xp_ledger": 1,
        "reward_transactions": 1,
    }
