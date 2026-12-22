import os
import socket
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from decimal import Decimal
from threading import Barrier
from uuid import uuid4

import app.database as database_module
import pytest
from app.database import EXPECTED_MIGRATION_REVISION, get_engine, session_factory
from app.fixtures import seed_synthetic_data
from app.main import app
from app.models import (
    Activity,
    AttendanceRecord,
    Base,
    Event,
    Participant,
    Quest,
    QuestClaim,
    RewardTransaction,
    XPLedger,
)
from fastapi.testclient import TestClient
from sqlalchemy import inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def engine():
    url = os.environ.get("ORA_TEST_DATABASE_URL") or os.environ.get("ORA_DATABASE_URL")
    if not url:
        pytest.fail(
            "Set ORA_TEST_DATABASE_URL to a disposable PostgreSQL database for integration tests."
        )
    value = get_engine(url, pool_size=2, max_overflow=1, pool_timeout=5, connect_timeout=5)
    with value.connect() as connection:
        assert connection.execute(text("SELECT 1")).scalar_one() == 1
    yield value
    value.dispose()
    get_engine.cache_clear()


@pytest.fixture
def session(engine):
    with session_factory(engine)() as value:
        yield value
        value.rollback()


def make_participant(session: Session) -> Participant:
    participant = Participant(
        nik=f"SYNTHETIC-TEST-{uuid4()}",
        nickname="Synthetic Integration Runner",
        status="active",
    )
    session.add(participant)
    session.flush()
    return participant


def make_activity(participant: Participant, source_id: str, idempotency_key: str) -> Activity:
    started = datetime(2026, 2, 1, 7, 0, tzinfo=UTC)
    return Activity(
        participant_id=participant.id,
        source_system="synthetic-test",
        source_activity_id=source_id,
        idempotency_key=idempotency_key,
        started_at=started,
        ended_at=datetime(2026, 2, 1, 7, 30, tzinfo=UTC),
        duration_seconds=1800,
        distance_km=Decimal("5.000"),
        status="accepted",
    )


def test_database_connection_and_migration_revision(engine):
    with engine.connect() as connection:
        assert connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one() == (
            EXPECTED_MIGRATION_REVISION
        )
        tables = inspect(connection).get_table_names(schema="public")
    assert len(tables) == len(Base.metadata.tables) + 1


def test_primary_foreign_key_and_value_constraints(session):
    participant = make_participant(session)
    session.commit()
    suffix = uuid4().hex

    session.add(
        make_activity(
            participant,
            f"SYNTH-ACTIVITY-CONSTRAINT-{suffix}",
            f"SYNTH-IDEMPOTENCY-CONSTRAINT-{suffix}",
        )
    )
    session.commit()

    orphan = Activity(
        participant_id=uuid4(),
        source_system="synthetic-test",
        source_activity_id=f"SYNTH-ORPHAN-{suffix}",
        idempotency_key=f"SYNTH-IDEMPOTENCY-ORPHAN-{suffix}",
        started_at=datetime(2026, 2, 1, 7, 0, tzinfo=UTC),
        duration_seconds=1,
        distance_km=Decimal("1.000"),
        status="accepted",
    )
    session.add(orphan)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()

    invalid = make_activity(
        participant, f"SYNTH-NEGATIVE-{suffix}", f"SYNTH-IDEMPOTENCY-NEGATIVE-{suffix}"
    )
    invalid.distance_km = Decimal("-1.000")
    session.add(invalid)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_duplicate_activity_source_and_idempotency_are_rejected(session):
    participant = make_participant(session)
    suffix = uuid4().hex
    source_id = f"SYNTH-ACTIVITY-DUP-{suffix}"
    idempotency_key = f"SYNTH-IDEMPOTENCY-DUP-{suffix}"
    session.add(make_activity(participant, source_id, idempotency_key))
    session.commit()

    duplicate_source = make_activity(participant, source_id, f"{idempotency_key}-2")
    session.add(duplicate_source)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()

    duplicate_request = make_activity(participant, f"{source_id}-2", idempotency_key)
    session.add(duplicate_request)
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()


def test_duplicate_quest_claim_attendance_xp_and_reward_are_rejected(session):
    participant = make_participant(session)
    suffix = uuid4().hex
    quest = Quest(
        name="Synthetic Test Quest",
        quest_type="distance",
        target_value=Decimal("1.000"),
        unit="km",
        reward_xp=10,
        period_type="daily",
        active=True,
    )
    event = Event(
        name="Synthetic Test Event",
        starts_at=datetime(2026, 2, 1, 7, 0, tzinfo=UTC),
        ends_at=datetime(2026, 2, 1, 9, 0, tzinfo=UTC),
        status="scheduled",
    )
    session.add_all([quest, event])
    session.flush()

    claim = QuestClaim(
        participant_id=participant.id,
        quest_id=quest.id,
        period_key="2026-02-01",
        reward_xp=10,
        status="claimed",
    )
    attendance = AttendanceRecord(
        event_id=event.id, participant_id=participant.id, validation_status="valid"
    )
    ledger = XPLedger(
        participant_id=participant.id,
        entry_type="activity",
        source_entity="synthetic-test",
        source_id=f"SYNTH-XP-SOURCE-{suffix}",
        business_key=f"SYNTH-XP-BUSINESS-KEY-{suffix}",
        xp_delta=10,
        rule_version="test-1",
        occurred_at=datetime(2026, 2, 1, 9, 0, tzinfo=UTC),
        created_by="synthetic-test",
    )
    reward = RewardTransaction(
        participant_id=participant.id,
        business_key=f"SYNTH-REWARD-BUSINESS-KEY-{suffix}",
        source_entity="synthetic-test",
        source_id="SYNTH-REWARD-SOURCE",
        reward_type="activity",
        xp_delta=10,
        occurred_at=datetime(2026, 2, 1, 9, 0, tzinfo=UTC),
        created_by="synthetic-test",
    )
    session.add_all([claim, attendance, ledger, reward])
    session.commit()

    duplicates = (
        QuestClaim(
            participant_id=participant.id,
            quest_id=quest.id,
            period_key="2026-02-01",
            reward_xp=10,
            status="claimed",
        ),
        AttendanceRecord(
            event_id=event.id, participant_id=participant.id, validation_status="valid"
        ),
        XPLedger(
            participant_id=participant.id,
            entry_type="activity",
            source_entity="synthetic-test",
            source_id=f"SYNTH-XP-SOURCE-2-{suffix}",
            business_key=f"SYNTH-XP-BUSINESS-KEY-{suffix}",
            xp_delta=10,
            rule_version="test-1",
            occurred_at=datetime(2026, 2, 1, 9, 0, tzinfo=UTC),
            created_by="synthetic-test",
        ),
        RewardTransaction(
            participant_id=participant.id,
            business_key=f"SYNTH-REWARD-BUSINESS-KEY-{suffix}",
            source_entity="synthetic-test",
            source_id="SYNTH-REWARD-SOURCE-2",
            reward_type="activity",
            xp_delta=10,
            occurred_at=datetime(2026, 2, 1, 9, 0, tzinfo=UTC),
            created_by="synthetic-test",
        ),
    )
    for duplicate in duplicates:
        session.add(duplicate)
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()


def test_transaction_rollback_and_fixture_repeatability(session):
    participant = Participant(
        nik="SYNTHETIC-ROLLBACK", nickname="Rollback Candidate", status="active"
    )
    session.add(participant)
    session.rollback()
    assert (
        session.scalar(select(Participant).where(Participant.nik == "SYNTHETIC-ROLLBACK")) is None
    )

    first = seed_synthetic_data(session)
    session.commit()
    second = seed_synthetic_data(session)
    session.commit()
    assert first == second
    assert (
        session.scalar(select(Participant).where(Participant.nik == "SYNTHETIC-PARTICIPANT-001"))
        is not None
    )


@pytest.mark.parametrize("kind", ["activity", "quest", "attendance", "reward", "xp"])
def test_concurrent_duplicate_business_keys_commit_exactly_once(engine, kind):
    suffix = uuid4().hex
    with session_factory(engine)() as setup:
        participant = make_participant(setup)
        quest = Quest(
            name=f"Synthetic concurrent quest {suffix}",
            quest_type="distance",
            target_value=Decimal("1.000"),
            unit="km",
            reward_xp=10,
            period_type="daily",
            active=True,
        )
        event = Event(
            name=f"Synthetic concurrent event {suffix}",
            starts_at=datetime(2026, 3, 1, 7, tzinfo=UTC),
            ends_at=datetime(2026, 3, 1, 9, tzinfo=UTC),
        )
        setup.add_all([quest, event])
        setup.commit()
        participant_id, quest_id, event_id = participant.id, quest.id, event.id

    barrier = Barrier(2, timeout=5)

    def insert_one() -> bool:
        with session_factory(engine)() as contender:
            try:
                if kind == "activity":
                    contender.add(
                        make_activity(
                            contender.get(Participant, participant_id),
                            f"RACE-{suffix}",
                            f"RACE-IDEM-{suffix}-{uuid4().hex}",
                        )
                    )
                elif kind == "quest":
                    contender.add(
                        QuestClaim(
                            participant_id=participant_id,
                            quest_id=quest_id,
                            period_key=f"RACE-{suffix}",
                            reward_xp=10,
                        )
                    )
                elif kind == "attendance":
                    contender.add(
                        AttendanceRecord(event_id=event_id, participant_id=participant_id)
                    )
                elif kind == "reward":
                    contender.add(
                        RewardTransaction(
                            participant_id=participant_id,
                            business_key=f"RACE-REWARD-{suffix}",
                            source_entity="synthetic-test",
                            source_id=suffix,
                            reward_type="test",
                            xp_delta=10,
                            occurred_at=datetime.now(UTC),
                            created_by="test",
                        )
                    )
                else:
                    contender.add(
                        XPLedger(
                            participant_id=participant_id,
                            entry_type="test",
                            source_entity="synthetic-test",
                            source_id=suffix,
                            business_key=f"RACE-XP-{suffix}",
                            xp_delta=10,
                            rule_version="test-1",
                            occurred_at=datetime.now(UTC),
                            created_by="test",
                        )
                    )
                barrier.wait()
                contender.commit()
                return True
            except IntegrityError:
                contender.rollback()
                return False

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(lambda _: insert_one(), range(2), timeout=15))
    assert sum(outcomes) == 1

    with engine.connect() as connection:
        table, predicate, values = {
            "activity": ("activities", "source_activity_id = :key", {"key": f"RACE-{suffix}"}),
            "quest": ("quest_claims", "period_key = :key", {"key": f"RACE-{suffix}"}),
            "attendance": ("attendance_records", "event_id = :key", {"key": event_id}),
            "reward": (
                "reward_transactions",
                "business_key = :key",
                {"key": f"RACE-REWARD-{suffix}"},
            ),
            "xp": ("xp_ledger", "business_key = :key", {"key": f"RACE-XP-{suffix}"}),
        }[kind]
        count = connection.execute(
            text(f"SELECT count(*) FROM {table} WHERE {predicate}"), values
        ).scalar_one()
        assert count == 1
        assert (
            connection.execute(
                text("SELECT count(*) FROM participants WHERE id = :id"), {"id": participant_id}
            ).scalar_one()
            == 1
        )
        assert connection.execute(text("SELECT 1")).scalar_one() == 1


@pytest.mark.parametrize("schema_state", ["missing", "outdated"])
def test_http_readiness_reports_missing_and_outdated_schema(engine, monkeypatch, schema_state):
    schema_name = f"ready_{schema_state}_{uuid4().hex[:12]}"
    with engine.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema_name}"'))
        if schema_state == "outdated":
            connection.execute(
                text(
                    f'CREATE TABLE "{schema_name}".alembic_version '
                    "(version_num VARCHAR(32) NOT NULL)"
                )
            )
            connection.execute(
                text(f"INSERT INTO \"{schema_name}\".alembic_version VALUES ('older_revision')")
            )
    target_url = engine.url.update_query_dict({"options": f"-csearch_path={schema_name}"})
    target = get_engine(str(target_url))

    monkeypatch.setattr(database_module, "configured_engine", lambda: target)
    try:
        response = TestClient(app).get("/api/v1/ready")
        assert response.status_code == 200
        assert response.json()["data"]["checks"]["database"] == "schema_not_ready"
        assert response.json()["data"]["ready"] is False
    finally:
        target.dispose()
        with engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema_name}" CASCADE'))
        get_engine.cache_clear()


def test_http_readiness_recovers_after_database_unavailability(engine, monkeypatch):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        unavailable_port = probe.getsockname()[1]
    unavailable_engine = get_engine(
        str(engine.url.set(port=unavailable_port)),
        pool_size=1,
        max_overflow=0,
        connect_timeout=1,
    )
    current_engine = {"value": unavailable_engine}
    monkeypatch.setattr(
        database_module,
        "configured_engine",
        lambda: current_engine["value"],
    )
    client = TestClient(app)
    try:
        down = client.get("/api/v1/ready")
        assert down.status_code == 200
        assert down.json()["data"]["checks"]["database"] == "unavailable"
        current_engine["value"] = engine
        recovered = client.get("/api/v1/ready")
        assert recovered.status_code == 200
        assert recovered.json()["data"]["ready"] is True
    finally:
        unavailable_engine.dispose()
        get_engine.cache_clear()
