import io
import os
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from app.admin_services import seed_admin_catalog
from app.database import get_engine, session_factory
from app.fixtures import seed_synthetic_data
from app.main import app
from app.models import (
    Activity,
    ActivityDuplicateRelation,
    ActivityGPSPoint,
    ActivityImportSubmission,
    ActivitySyncAttempt,
    AdminCredential,
    AdminRole,
    AdminSession,
    AttendanceRewardRule,
    AuditEvent,
    Configuration,
    Division,
    Event,
    Guild,
    Participant,
    ParticipantCredential,
    ParticipantMembership,
    Quest,
    RewardTransaction,
    Season,
    SeasonParticipantStat,
    StravaAccountVerification,
    StravaAthleteMapping,
    StreakFact,
    WardrobeGM,
    XPBalance,
    XPLedger,
)
from app.season_services import season_leaderboard, transition_preview, transition_season
from app.security import hash_pin, hash_qr_token, hash_session_token
from app.services import (
    _grant_xp,
    _quest_progress,
    activity_xp,
    in_quest_period,
    period_key,
    submit_activity,
)
from fastapi.testclient import TestClient

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def engine():
    url = os.environ.get("ORA_TEST_DATABASE_URL") or os.environ.get("ORA_DATABASE_URL")
    if not url:
        pytest.fail("Set ORA_TEST_DATABASE_URL to a disposable PostgreSQL database.")
    value = get_engine(url, pool_size=2, max_overflow=1, pool_timeout=5, connect_timeout=5)
    with session_factory(value)() as session:
        seed_synthetic_data(session)
        session.commit()
    yield value
    value.dispose()
    get_engine.cache_clear()


@pytest.fixture
def client(engine):
    return TestClient(app)


def login(
    client: TestClient,
    nik: str = "SYNTHETIC-PARTICIPANT-001",
    pin: str = "1234",
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"nik": nik, "pin": pin},
    )
    assert response.status_code == 200, response.text


def test_login_profile_and_activity_are_real_and_idempotent(client, engine):
    login(client)
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["data"]["participant"]["division"] == "Synthetic Division Alpha"
    guild = client.get("/api/v1/guild")
    assert guild.status_code == 200
    assert guild.json()["data"]["guild_rankings"]
    assert "total_distance_km" in guild.json()["data"]["members"][0]
    global_board = client.get("/api/v1/leaderboard?scope=GLOBAL")
    assert global_board.status_code == 200
    assert "guild" in global_board.json()["data"]["entries"][0]

    suffix = uuid4().hex
    payload = {
        "activity_id": f"API-ACTIVITY-{suffix}",
        "idempotency_key": f"API-IDEM-{suffix}",
        "source_system": "manual",
        "started_at": "2026-12-23T06:00:00+00:00",
        "ended_at": "2026-12-23T06:30:00+00:00",
        "duration_seconds": 1800,
        "distance_km": 5,
    }
    manual_denied = client.post("/api/v1/activities", json=payload)
    assert manual_denied.status_code == 403
    with session_factory(engine)() as session:
        latest = (
            session.query(Configuration)
            .filter_by(config_key="LIVE_RUN_ENABLED")
            .order_by(Configuration.version.desc())
            .first()
        )
        session.add(
            Configuration(
                config_key="LIVE_RUN_ENABLED",
                config_value="true",
                data_type="boolean",
                description="Synthetic idempotency test override",
                version=(latest.version + 1 if latest else 1),
                active=True,
            )
        )
        session.commit()

    payload["source_system"] = "gps"
    first = client.post("/api/v1/activities", json=payload)
    second = client.post("/api/v1/activities", json=payload)
    assert first.status_code == 200
    assert first.json()["data"]["status"] == "SAVED"
    assert second.status_code == 200
    assert second.json()["data"]["status"] == "DUPLICATE"
    with session_factory(engine)() as session:
        assert (
            session.query(Activity).filter_by(idempotency_key=payload["idempotency_key"]).count()
            == 1
        )
        latest = (
            session.query(Configuration)
            .filter_by(config_key="LIVE_RUN_ENABLED")
            .order_by(Configuration.version.desc())
            .first()
        )
        session.add(
            Configuration(
                config_key="LIVE_RUN_ENABLED",
                config_value="false",
                data_type="boolean",
                description="Restore disabled Live Run source policy",
                version=(latest.version + 1 if latest else 1),
                active=True,
            )
        )
        session.commit()


def test_activity_before_cutoff_is_saved_as_history_only(client, engine):
    suffix = uuid4().hex
    cutoff_key = "gameplay.activity_cutoff_date"
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(
            nik="SYNTHETIC-PARTICIPANT-001"
        ).one()
        latest = (
            session.query(Configuration)
            .filter_by(config_key=cutoff_key)
            .order_by(Configuration.version.desc())
            .first()
        )
        config = Configuration(
            config_key=cutoff_key,
            config_value="2027-01-01",
            data_type="date",
            description="Synthetic activity eligibility test",
            version=(latest.version + 1 if latest else 1),
            active=True,
        )
        session.add(config)
        session.commit()
        try:
            result = submit_activity(
                session,
                participant,
                {
                    "activity_id": f"CUTOFF-HISTORY-{suffix}",
                    "idempotency_key": f"CUTOFF-HISTORY-IDEM-{suffix}",
                    "source_system": "strava_import",
                    "started_at": datetime(2026, 12, 31, 16, 59, tzinfo=UTC),
                    "ended_at": datetime(2026, 12, 31, 17, 29, tzinfo=UTC),
                    "duration_seconds": 1800,
                    "distance_km": 5,
                },
            )
            assert result["status"] == "SAVED"
            assert result["xp_awarded"] == 0
            assert result["history_only"] is True
            activity = session.query(Activity).filter_by(
                source_activity_id=f"CUTOFF-HISTORY-{suffix}"
            ).one()
            assert activity.gameplay_eligible is False
            assert not session.query(XPLedger).filter_by(source_id=str(activity.id)).all()
        finally:
            session.query(Activity).filter_by(
                source_activity_id=f"CUTOFF-HISTORY-{suffix}"
            ).delete(synchronize_session=False)
            session.delete(config)
            session.commit()


def test_gameplay_cutoff_preview_and_recalculation_are_idempotent(client, engine):
    suffix = uuid4().hex
    cutoff_key = "gameplay.activity_cutoff_date"
    admin_username = f"cutoff-admin-{suffix}"
    activity_id = None
    activity_state = {}
    ledger_state = {}
    reward_state = {}
    balance_state = {}
    season_state = {}
    with session_factory(engine)() as session:
        activity_state = {
            row.id: bool(row.gameplay_eligible)
            for row in session.query(Activity).all()
        }
        ledger_state = {
            row.id: int(row.xp_delta)
            for row in session.query(XPLedger)
            .filter(XPLedger.source_entity == "activity")
            .all()
        }
        reward_state = {
            row.id: int(row.xp_delta)
            for row in session.query(RewardTransaction)
            .filter(
                (RewardTransaction.source_entity == "activity")
                | RewardTransaction.business_key.like("reward:activity:%")
            )
            .all()
        }
        balance_state = {
            row.participant_id: (row.total_xp, row.current_level, row.recalculated_at)
            for row in session.query(XPBalance).all()
        }
        season_state = {
            row.id: (
                row.season_xp,
                row.season_distance_km,
                row.season_activity_count,
                row.updated_at,
            )
            for row in session.query(SeasonParticipantStat).all()
        }
        seed_admin_catalog(session)
        participant = session.query(Participant).filter_by(
            nik="SYNTHETIC-PARTICIPANT-001"
        ).one()
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=admin_username,
                credential_hash=hash_pin("cutoff-admin-password"),
                role_id=role.id,
                active=True,
            )
        )
        latest = (
            session.query(Configuration)
            .filter_by(config_key=cutoff_key)
            .order_by(Configuration.version.desc())
            .first()
        )
        first_config = Configuration(
            config_key=cutoff_key,
            config_value="2027-01-01",
            data_type="date",
            description=f"Synthetic recalculation baseline {suffix}",
            version=(latest.version + 1 if latest else 1),
            active=True,
        )
        session.add(first_config)
        session.flush()
        activity = Activity(
            participant_id=participant.id,
            source_system="strava_import",
            source_activity_id=f"CUTOFF-RECALC-{suffix}",
            idempotency_key=f"CUTOFF-RECALC-IDEM-{suffix}",
            started_at=datetime(2026, 12, 31, 17, 0, tzinfo=UTC),
            ended_at=datetime(2026, 12, 31, 18, 0, tzinfo=UTC),
            duration_seconds=3600,
            distance_km=Decimal("5"),
            status="accepted",
            gameplay_eligible=False,
        )
        session.add(activity)
        session.flush()
        activity_id = activity.id
        xp = activity_xp(activity.distance_km, "COMPLETED")
        session.add(
            XPLedger(
                participant_id=participant.id,
                entry_type="activity",
                source_entity="activity",
                source_id=str(activity.id),
                business_key=f"activity:{activity.id}",
                xp_delta=0,
                rule_version="synthetic",
                occurred_at=activity.started_at,
                created_by="synthetic-test",
            )
        )
        session.add(
            RewardTransaction(
                participant_id=participant.id,
                business_key=f"reward:activity:{activity.id}",
                source_entity="activity",
                source_id=str(activity.id),
                reward_type="activity",
                xp_delta=0,
                occurred_at=activity.started_at,
                created_by="synthetic-test",
            )
        )
        balance = session.get(XPBalance, participant.id)
        baseline_total = int(balance.total_xp) if balance else 0
        if not balance:
            session.add(XPBalance(participant_id=participant.id, total_xp=0, current_level=1))
        session.commit()

        latest = (
            session.query(Configuration)
            .filter_by(config_key=cutoff_key)
            .order_by(Configuration.version.desc())
            .first()
        )
        session.add(
            Configuration(
                config_key=cutoff_key,
                config_value="2026-01-01",
                data_type="date",
                description=f"Synthetic recalculation target {suffix}",
                version=latest.version + 1,
                active=True,
            )
        )
        session.commit()

    try:
        admin = TestClient(app)
        logged_in = admin.post(
            "/api/v1/admin/auth/login",
            json={"username": admin_username, "password": "cutoff-admin-password"},
        )
        assert logged_in.status_code == 200, logged_in.text
        preview = admin.post(
            "/api/v1/admin/gameplay-settings/recalculation-preview",
            json={"cutoff_date": "2026-01-01"},
        )
        assert preview.status_code == 200, preview.text
        preview_data = preview.json()["data"]
        assert preview_data["status"] == "PREVIEW"
        assert preview_data["activities_affected"] >= 1
        assert preview_data["permanent_xp_delta"] > 0

        recalculated = admin.post(
            "/api/v1/admin/gameplay-settings/recalculate",
            json={
                "cutoff_date": "2026-01-01",
                "preview_fingerprint": preview_data["preview_fingerprint"],
            },
        )
        assert recalculated.status_code == 200, recalculated.text
        assert recalculated.json()["data"]["status"] == "COMPLETED"

        repeated = admin.post(
            "/api/v1/admin/gameplay-settings/recalculate",
            json={
                "cutoff_date": "2026-01-01",
                "preview_fingerprint": preview_data["preview_fingerprint"],
            },
        )
        assert repeated.status_code == 200, repeated.text
        assert repeated.json()["data"]["permanent_xp_delta"] == 0

        with session_factory(engine)() as session:
            activity = session.get(Activity, activity_id)
            assert activity is not None
            assert activity.gameplay_eligible is True
            assert (
                session.query(XPLedger).filter_by(source_id=str(activity_id)).one().xp_delta
                == xp
            )
            assert (
                session.query(RewardTransaction)
                .filter_by(source_id=str(activity_id))
                .one()
                .xp_delta
                == xp
            )
            balance = session.get(XPBalance, activity.participant_id)
            assert balance is not None
            assert balance.total_xp >= baseline_total + xp
    finally:
        with session_factory(engine)() as session:
            if activity_id:
                session.query(XPLedger).filter_by(source_id=str(activity_id)).delete(
                    synchronize_session=False
                )
                session.query(RewardTransaction).filter_by(source_id=str(activity_id)).delete(
                    synchronize_session=False
                )
                activity = session.get(Activity, activity_id)
                if activity:
                    session.delete(activity)
            session.query(Configuration).filter(
                Configuration.config_key == cutoff_key,
                Configuration.description.in_(
                    [
                        f"Synthetic recalculation baseline {suffix}",
                        f"Synthetic recalculation target {suffix}",
                    ]
                ),
            ).delete(synchronize_session=False)
            admin_session_ids = [
                row.id
                for row in session.query(AdminSession).filter_by(actor_key=admin_username).all()
            ]
            if admin_session_ids:
                session.query(AuditEvent).filter(
                    AuditEvent.admin_session_id.in_(admin_session_ids)
                ).delete(synchronize_session=False)
                session.query(AdminSession).filter(
                    AdminSession.id.in_(admin_session_ids)
                ).delete(synchronize_session=False)
            session.query(AdminCredential).filter_by(username=admin_username).delete(
                synchronize_session=False
            )
            for row in session.query(Activity).all():
                if row.id in activity_state:
                    row.gameplay_eligible = activity_state[row.id]
                else:
                    session.delete(row)
            for row in session.query(XPLedger).filter(
                XPLedger.source_entity == "activity"
            ).all():
                if row.id in ledger_state:
                    row.xp_delta = ledger_state[row.id]
                else:
                    session.delete(row)
            for row in session.query(RewardTransaction).filter(
                (RewardTransaction.source_entity == "activity")
                | RewardTransaction.business_key.like("reward:activity:%")
            ).all():
                if row.id in reward_state:
                    row.xp_delta = reward_state[row.id]
                else:
                    session.delete(row)
            for row in session.query(XPBalance).all():
                if row.participant_id in balance_state:
                    total_xp, current_level, recalculated_at = balance_state[row.participant_id]
                    row.total_xp = total_xp
                    row.current_level = current_level
                    row.recalculated_at = recalculated_at
                else:
                    session.delete(row)
            for row in session.query(SeasonParticipantStat).all():
                if row.id in season_state:
                    season_xp, distance_km, activity_count, updated_at = season_state[row.id]
                    row.season_xp = season_xp
                    row.season_distance_km = distance_km
                    row.season_activity_count = activity_count
                    row.updated_at = updated_at
                else:
                    session.delete(row)
            session.commit()


def test_quest_claim_and_attendance_cannot_pay_twice(client, engine):
    login(client)
    before_xp = client.get("/api/v1/auth/me").json()["data"]["stats"]["total_xp"]
    now = datetime.now(UTC)
    suffix = uuid4().hex
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik="SYNTHETIC-PARTICIPANT-001").one()
        quest = Quest(
            legacy_id=f"API-QUEST-{suffix}",
            name="API Synthetic Quest",
            quest_type="distance",
            target_value=Decimal("1.000"),
            unit="km",
            reward_xp=17,
            period_type="daily",
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=1),
            active=True,
        )
        activity = Activity(
            participant_id=participant.id,
            source_system="synthetic-test",
            source_activity_id=f"API-QUEST-ACT-{suffix}",
            idempotency_key=f"API-QUEST-IDEM-{suffix}",
            started_at=now - timedelta(minutes=30),
            ended_at=now - timedelta(minutes=1),
            duration_seconds=1800,
            distance_km=Decimal("2.000"),
            status="accepted",
        )
        session.add_all([quest, activity])
        session.flush()
        event = Event(
            legacy_event_id=f"API-EVENT-{suffix}",
            name="API Synthetic Attendance",
            starts_at=now - timedelta(minutes=5),
            ends_at=now + timedelta(minutes=55),
            qr_token_hash=hash_qr_token(f"API-QR-{suffix}"),
            status="ACTIVE",
            count_for_streak=True,
        )
        session.add(event)
        session.flush()
        session.add(
            AttendanceRewardRule(
                event_id=event.id,
                reward_type="BASE",
                milestone=1,
                xp_delta=11,
                status="active",
            )
        )
        session.commit()
        quest_id = str(quest.id)
        qr = f"API-QR-{suffix}"

    claims = [client.post(f"/api/v1/quests/{quest_id}/claim") for _ in range(2)]
    assert claims[0].json()["data"]["status"] == "CLAIMED"
    assert claims[1].json()["data"]["status"] == "ALREADY_CLAIMED"
    after_quest_xp = client.get("/api/v1/auth/me").json()["data"]["stats"]["total_xp"]
    assert after_quest_xp == before_xp + 17
    attendance = [
        client.post("/api/v1/attendance/check-in", json={"qr_token": qr}) for _ in range(2)
    ]
    assert attendance[0].json()["data"]["status"] == "SUCCESS"
    assert attendance[0].json()["data"]["base_xp"] == 11
    assert attendance[0].json()["data"]["xp_awarded"] == 11
    assert attendance[1].json()["data"]["status"] == "ALREADY_CHECKED_IN"


def test_quest_claim_recovers_existing_reward_without_double_xp(client, engine):
    login(client)
    now = datetime.now(UTC)
    suffix = uuid4().hex
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik="SYNTHETIC-PARTICIPANT-001").one()
        quest = Quest(
            legacy_id=f"API-QUEST-RECOVERY-{suffix}",
            name="API Synthetic Quest Recovery",
            quest_type="distance",
            target_value=Decimal("1.000"),
            unit="km",
            reward_xp=19,
            period_type="daily",
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=1),
            active=True,
        )
        activity = Activity(
            participant_id=participant.id,
            source_system="synthetic-test",
            source_activity_id=f"API-QUEST-RECOVERY-ACT-{suffix}",
            idempotency_key=f"API-QUEST-RECOVERY-IDEM-{suffix}",
            started_at=now - timedelta(minutes=30),
            ended_at=now - timedelta(minutes=1),
            duration_seconds=1800,
            distance_km=Decimal("2.000"),
            status="accepted",
        )
        session.add_all([quest, activity])
        session.flush()
        period = period_key(quest, now)
        session.add(
            RewardTransaction(
                participant_id=participant.id,
                business_key=f"reward:quest:{quest.id}:{period}",
                source_entity="quest",
                source_id=str(quest.id),
                reward_type="quest",
                xp_delta=19,
                occurred_at=now,
                created_by="synthetic-test",
            )
        )
        session.commit()
        quest_id = str(quest.id)

    claim = client.post(f"/api/v1/quests/{quest_id}/claim")
    assert claim.status_code == 200, claim.text
    assert claim.json()["data"]["status"] == "ALREADY_CLAIMED"
    assert claim.json()["data"]["xp_awarded"] == 0
    with session_factory(engine)() as session:
        assert (
            session.query(RewardTransaction)
            .filter(RewardTransaction.source_id == quest_id)
            .count()
            == 1
        )


def test_guild_distance_quest_aggregates_active_guild_members(client, engine):
    now = datetime.now(UTC)
    suffix = uuid4().hex
    participant_nik = f"SYNTHETIC-GUILD-{suffix}"
    with session_factory(engine)() as session:
        division = Division(code=f"SGD-{suffix[:8]}", name="Guild Test Division")
        guild = Guild(
            legacy_id=f"SYNTHETIC-GUILD-{suffix}",
            name=f"Guild Test {suffix[:8]}",
            display_name="Guild Test",
            status="active",
        )
        session.add_all([division, guild])
        session.flush()
        participant = Participant(nik=participant_nik, nickname="GUILDTEST", status="active")
        session.add(participant)
        session.flush()
        session.add(
            ParticipantCredential(
                participant_id=participant.id,
                credential_hash=hash_pin("1234"),
                algorithm="scrypt",
            )
        )
        session.add(
            ParticipantMembership(
                participant_id=participant.id,
                division_id=division.id,
                guild_id=guild.id,
                valid_from=now,
                current=True,
            )
        )
        quest = Quest(
            legacy_id=f"API-GUILD-QUEST-{suffix}",
            name="Synthetic Guild Distance Quest",
            quest_type="GUILD_DISTANCE",
            target_value=Decimal("3.000"),
            unit="km",
            reward_xp=20,
            period_type="daily",
            starts_at=now - timedelta(minutes=10),
            ends_at=now + timedelta(minutes=10),
            active=True,
        )
        activity = Activity(
            participant_id=participant.id,
            source_system="synthetic-test",
            source_activity_id=f"API-GUILD-ACT-{suffix}",
            idempotency_key=f"API-GUILD-IDEM-{suffix}",
            started_at=now - timedelta(minutes=5),
            ended_at=now - timedelta(minutes=2),
            duration_seconds=1200,
            distance_km=Decimal("3.000"),
            status="accepted",
        )
        session.add_all([quest, activity])
        session.commit()
        quest_id = str(quest.id)

    login(client, participant_nik)
    response = client.get("/api/v1/quests")
    assert response.status_code == 200, response.text
    result = next(item for item in response.json()["data"]["quests"] if item["id"] == quest_id)
    assert result["progress"] == 3.0
    assert result["completed"] is True
    assert result["claimable"] is False
    assert result["claim_blocked_reason"] == "GUILD_REWARD_NOT_READY"


def test_strava_ingestion_maps_activity_and_replays_idempotently(client, engine, monkeypatch):
    from app import routes

    monkeypatch.setattr(routes.settings, "strava_ingestion_enabled", True)
    monkeypatch.setattr(routes.settings, "strava_ingestion_token", "synthetic-strava-token")
    suffix = uuid4().hex
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik="SYNTHETIC-PARTICIPANT-001").one()
        mapping = (
            session.query(StravaAthleteMapping)
            .filter_by(participant_id=participant.id)
            .one_or_none()
        )
        if mapping:
            mapping.athlete_id = f"synthetic-athlete-{suffix}"
            mapping.mapped_by = "synthetic-test"
            mapping.active = True
        else:
            session.add(
                StravaAthleteMapping(
                    athlete_id=f"synthetic-athlete-{suffix}",
                    participant_id=participant.id,
                    mapped_by="synthetic-test",
                )
            )
        session.commit()

    payload = {
        "source_system": "ORA_StravaSync",
        "idempotency_key": f"strava-batch-{suffix}",
        "activities": [
            {
                "activity_id": f"strava-activity-{suffix}",
                "athlete_id": f"synthetic-athlete-{suffix}",
                "start_date_utc": "2026-12-23T06:00:00Z",
                "duration_seconds": 1800,
                "distance_km": 5.25,
            }
        ],
    }
    headers = {"Authorization": "Bearer synthetic-strava-token"}
    first = client.post("/api/v1/integrations/strava/activities", json=payload, headers=headers)
    second = client.post("/api/v1/integrations/strava/activities", json=payload, headers=headers)
    assert first.status_code == 200, first.text
    assert first.json()["data"]["statuses"][0]["status"] == "NEW"
    assert second.status_code == 200
    assert second.json()["data"] == first.json()["data"]
    with session_factory(engine)() as session:
        assert (
            session.query(Activity)
            .filter_by(source_system="strava_sync", source_activity_id=f"strava-activity-{suffix}")
            .count()
            == 1
        )


def test_strava_hotfix_preserves_legacy_and_marks_review_without_double_xp(
    client, engine, monkeypatch
):
    from app import routes

    monkeypatch.setattr(routes.settings, "strava_ingestion_enabled", True)
    monkeypatch.setattr(routes.settings, "strava_ingestion_token", "synthetic-strava-token")
    suffix = uuid4().hex
    athlete_id = f"hotfix-athlete-{suffix}"
    exact_activity_id = f"hotfix-exact-{suffix}"
    review_activity_id = f"hotfix-review-{suffix}"
    started_at = datetime(2026, 12, 23, 6, 0, tzinfo=UTC)

    with session_factory(engine)() as session:
        participant = Participant(
            nik=f"SYNTHETIC-HOTFIX-{suffix}", nickname="HOTFIX TEST", status="active"
        )
        session.add(participant)
        session.flush()
        session.add(
            StravaAthleteMapping(
                athlete_id=athlete_id,
                participant_id=participant.id,
                mapped_by="hotfix-test",
            )
        )
        session.add(
            Activity(
                participant_id=participant.id,
                source_system="gps",
                source_activity_id=f"legacy-{suffix}",
                idempotency_key=f"legacy-{suffix}",
                started_at=started_at,
                ended_at=started_at + timedelta(seconds=1800),
                duration_seconds=1800,
                distance_km=Decimal("5.000"),
                status="accepted",
            )
        )
        session.commit()

    headers = {"Authorization": "Bearer synthetic-strava-token"}
    exact = client.post(
        "/api/v1/integrations/strava/activities",
        json={
            "source_system": "ORA_StravaSync",
            "idempotency_key": f"hotfix-exact-batch-{suffix}",
            "activities": [
                {
                    "activity_id": exact_activity_id,
                    "athlete_id": athlete_id,
                    "start_date_utc": started_at.isoformat().replace("+00:00", "Z"),
                    "duration_seconds": 1800,
                    "distance_km": 5,
                }
            ],
        },
        headers=headers,
    )
    assert exact.status_code == 200, exact.text
    assert exact.json()["data"]["statuses"][0]["reason"] == "LEGACY_EXACT_MATCH"

    review = client.post(
        "/api/v1/integrations/strava/activities",
        json={
            "source_system": "ORA_StravaSync",
            "idempotency_key": f"hotfix-review-batch-{suffix}",
            "activities": [
                {
                    "activity_id": review_activity_id,
                    "athlete_id": athlete_id,
                    "start_date_utc": (started_at + timedelta(minutes=3)).isoformat().replace(
                        "+00:00", "Z"
                    ),
                    "duration_seconds": 1800,
                    "distance_km": 5.04,
                }
            ],
        },
        headers=headers,
    )
    assert review.status_code == 200, review.text
    review_status = review.json()["data"]["statuses"][0]
    assert review_status["status"] == "NEW"
    assert review_status["review_required"] is True

    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik=f"SYNTHETIC-HOTFIX-{suffix}").one()
        assert (
            session.query(Activity)
            .filter_by(source_system="strava_sync", source_activity_id=exact_activity_id)
            .count()
            == 0
        )
        assert (
            session.query(Activity)
            .filter_by(source_system="strava_sync", source_activity_id=review_activity_id)
            .count()
            == 1
        )
        assert (
            session.query(ActivityDuplicateRelation)
            .join(Activity, Activity.id == ActivityDuplicateRelation.duplicate_activity_id)
            .filter(
                Activity.source_activity_id == review_activity_id,
                ActivityDuplicateRelation.reason == "LEGACY_REVIEW_POSSIBLE_MATCH",
            )
            .count()
            == 1
        )
        xp_before = session.query(XPLedger).filter_by(participant_id=participant.id).count()

    replay = client.post(
        "/api/v1/integrations/strava/activities",
        json={
            "source_system": "ORA_StravaSync",
            "idempotency_key": f"hotfix-replay-batch-{suffix}",
            "activities": [
                {
                    "activity_id": review_activity_id,
                    "athlete_id": athlete_id,
                    "start_date_utc": (started_at + timedelta(minutes=3)).isoformat().replace(
                        "+00:00", "Z"
                    ),
                    "duration_seconds": 1800,
                    "distance_km": 5.04,
                }
            ],
        },
        headers=headers,
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["data"]["statuses"][0]["status"] == "DUPLICATE"
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik=f"SYNTHETIC-HOTFIX-{suffix}").one()
        assert (
            session.query(Activity)
            .filter_by(source_system="strava_sync", source_activity_id=review_activity_id)
            .count()
            == 1
        )
        assert session.query(XPLedger).filter_by(participant_id=participant.id).count() == xp_before


def test_strava_ingestion_concurrent_submission_keeps_one_activity(client, engine, monkeypatch):
    from app import routes

    monkeypatch.setattr(routes.settings, "strava_ingestion_enabled", True)
    monkeypatch.setattr(routes.settings, "strava_ingestion_token", "synthetic-strava-token")
    suffix = uuid4().hex
    athlete_id = f"concurrent-athlete-{suffix}"
    activity_id = f"concurrent-activity-{suffix}"
    with session_factory(engine)() as session:
        participant = Participant(
            nik=f"SYNTHETIC-CONCURRENT-{suffix}",
            nickname="CONCURRENT TEST",
            status="active",
        )
        session.add(participant)
        session.flush()
        session.add(
            StravaAthleteMapping(
                athlete_id=athlete_id,
                participant_id=participant.id,
                mapped_by="synthetic-concurrency-test",
            )
        )
        session.commit()

    payload = {
        "source_system": "ORA_StravaSync",
        "idempotency_key": f"concurrent-batch-{suffix}",
        "activities": [
            {
                "activity_id": activity_id,
                "athlete_id": athlete_id,
                "start_date_utc": "2026-12-23T06:00:00Z",
                "duration_seconds": 1800,
                "distance_km": 5.25,
            }
        ],
    }

    def submit_once():
        with TestClient(app) as isolated_client:
            return isolated_client.post(
                "/api/v1/integrations/strava/activities",
                json=payload,
                headers={"Authorization": "Bearer synthetic-strava-token"},
            )

    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(lambda _: submit_once(), range(2)))

    assert {response.status_code for response in responses} <= {200, 409}
    assert all(response.status_code != 500 for response in responses)
    with session_factory(engine)() as session:
        assert (
            session.query(Activity)
            .filter_by(source_system="strava_sync", source_activity_id=activity_id)
            .count()
            == 1
        )


def test_strava_directory_pending_mapping_reconciles_by_nik(client, engine, monkeypatch):
    from app import routes

    monkeypatch.setattr(routes.settings, "strava_ingestion_enabled", True)
    monkeypatch.setattr(routes.settings, "strava_ingestion_token", "synthetic-strava-token")
    suffix = uuid4().hex
    athlete_id = f"directory-athlete-{suffix}"
    participant_nik = f"SYNTHETIC-STRAVA-DIRECTORY-{suffix}"
    remap_participant_nik = f"SYNTHETIC-STRAVA-REMAP-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(Participant(nik=participant_nik, nickname="STRAVA DIRECTORY", status="active"))
        session.add(
            Participant(nik=remap_participant_nik, nickname="STRAVA REMAP", status="active")
        )
        session.add(
            AdminCredential(
                username=f"directory-owner-{suffix}",
                credential_hash=hash_pin("directory-owner-password"),
                role_id=role.id,
                active=True,
            )
        )
        session.commit()

    payload = {
        "source_system": "ORA_StravaSync",
        "idempotency_key": f"directory-batch-{suffix}",
        "athletes": [{"athlete_id": athlete_id, "athlete_name": "Synthetic Athlete"}],
        "activities": [
            {
                "activity_id": f"directory-activity-{suffix}",
                "athlete_id": athlete_id,
                "start_date_utc": "2026-12-23T06:00:00Z",
                "duration_seconds": 1800,
                "distance_km": 5,
            }
        ],
    }
    ingest = client.post(
        "/api/v1/integrations/strava/activities",
        json=payload,
        headers={"Authorization": "Bearer synthetic-strava-token"},
    )
    assert ingest.status_code == 200
    assert ingest.json()["data"]["statuses"][0]["status"] == "UNMAPPED"

    owner = TestClient(app)
    logged_in = owner.post(
        "/api/v1/admin/auth/login",
        json={
            "username": f"directory-owner-{suffix}",
            "password": "directory-owner-password",
        },
    )
    assert logged_in.status_code == 200
    directory = owner.get("/api/v1/admin/strava/athletes")
    assert directory.status_code == 200
    row = next(
        item for item in directory.json()["data"]["items"] if item["athlete_id"] == athlete_id
    )
    assert row["mapped"] is False
    mapped = owner.post(
        "/api/v1/admin/strava/mappings",
        json={
            "athlete_id": athlete_id,
            "participant_nik": participant_nik,
            "idempotency_key": f"directory-map-{suffix}",
            "confirmed": True,
        },
    )
    assert mapped.status_code == 200, mapped.text
    assert mapped.json()["data"]["status"] == "MAPPED"
    assert mapped.json()["data"]["processed"] == 1
    refreshed_directory = owner.get("/api/v1/admin/strava/athletes")
    assert refreshed_directory.status_code == 200
    refreshed_row = next(
        item
        for item in refreshed_directory.json()["data"]["items"]
        if item["athlete_id"] == athlete_id
    )
    assert refreshed_row["mapped"] is True
    assert refreshed_row["participant"]["nik"] == participant_nik
    replayed = owner.post(
        "/api/v1/admin/strava/mappings",
        json={
            "athlete_id": athlete_id,
            "participant_nik": participant_nik,
            "idempotency_key": f"directory-map-replay-{suffix}",
            "confirmed": True,
        },
    )
    assert replayed.status_code == 200, replayed.text
    assert replayed.json()["data"]["status"] == "ALREADY_MAPPED"
    conflict = owner.post(
        "/api/v1/admin/strava/mappings",
        json={
            "athlete_id": athlete_id,
            "participant_nik": remap_participant_nik,
            "idempotency_key": f"directory-map-conflict-{suffix}",
            "confirmed": True,
        },
    )
    assert conflict.status_code == 409, conflict.text
    assert conflict.json()["error"]["code"] == "MAPPING_ATHLETE_CONFLICT"
    history = owner.get("/api/v1/admin/strava/activity-history")
    assert history.status_code == 200
    synced = next(
        item
        for item in history.json()["data"]["items"]
        if item["activity_id"] == f"directory-activity-{suffix}"
    )
    assert synced["status"] == "SYNCED"
    with session_factory(engine)() as session:
        original_participant = session.query(Participant).filter_by(nik=participant_nik).one()
        remap_participant = session.query(Participant).filter_by(nik=remap_participant_nik).one()
        assert (
            session.query(Activity)
            .filter_by(source_activity_id=f"directory-activity-{suffix}")
            .count()
            == 1
        )
        mapping = (
            session.query(StravaAthleteMapping).filter_by(athlete_id=athlete_id).one()
        )
        mapping_id = str(mapping.id)
        assert mapping.participant_id == original_participant.id

    remapped = owner.patch(
        f"/api/v1/admin/strava/mappings/{mapping_id}",
        json={"participant_id": str(remap_participant.public_id)},
    )
    assert remapped.status_code == 200, remapped.text
    assert remapped.json()["data"]["status"] == "UPDATED"
    with session_factory(engine)() as session:
        mapping = session.query(StravaAthleteMapping).filter_by(athlete_id=athlete_id).one()
        activity = (
            session.query(Activity)
            .filter_by(source_activity_id=f"directory-activity-{suffix}")
            .one()
        )
        assert mapping.participant_id == remap_participant.id
        assert activity.participant_id == original_participant.id
        assert (
            session.query(Activity)
            .filter_by(source_activity_id=f"directory-activity-{suffix}")
            .count()
            == 1
        )

    unmapped = owner.delete(f"/api/v1/admin/strava/mappings/{mapping_id}")
    assert unmapped.status_code == 200, unmapped.text
    assert unmapped.json()["data"] == {"id": mapping_id, "active": False}
    with session_factory(engine)() as session:
        mapping = session.query(StravaAthleteMapping).filter_by(athlete_id=athlete_id).one()
        assert mapping.active is False
        assert (
            session.query(Activity)
            .filter_by(source_activity_id=f"directory-activity-{suffix}")
            .count()
            == 1
        )


def test_admin_roles_enforce_write_permissions(client, engine):
    suffix = uuid4().hex
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        admin_role = session.query(AdminRole).filter_by(code="ADMIN").one()
        viewer_role = session.query(AdminRole).filter_by(code="VIEWER").one()
        session.add_all(
            [
                AdminCredential(
                    username=f"admin-{suffix}",
                    credential_hash=hash_pin("admin-password"),
                    role_id=admin_role.id,
                    active=True,
                ),
                AdminCredential(
                    username=f"viewer-{suffix}",
                    credential_hash=hash_pin("viewer-password"),
                    role_id=viewer_role.id,
                    active=True,
                ),
            ]
        )
        participant = session.query(Participant).filter_by(nik="SYNTHETIC-PARTICIPANT-001").one()
        participant_id = str(participant.public_id)
        session.commit()

    admin = TestClient(app)
    logged_in = admin.post(
        "/api/v1/admin/auth/login",
        json={"username": f"admin-{suffix}", "password": "admin-password"},
    )
    assert logged_in.status_code == 200, logged_in.text
    assert admin.get("/api/v1/admin/dashboard").status_code == 200

    viewer = TestClient(app)
    viewer_login = viewer.post(
        "/api/v1/admin/auth/login",
        json={"username": f"viewer-{suffix}", "password": "viewer-password"},
    )
    assert viewer_login.status_code == 200, viewer_login.text
    denied = viewer.patch(
        f"/api/v1/admin/participants/{participant_id}",
        json={"status": "inactive"},
    )
    assert denied.status_code == 403
    mapping_denied = viewer.post(
        "/api/v1/admin/strava/mappings",
        json={
            "athlete_id": f"unauthorized-athlete-{suffix}",
            "participant_nik": "SYNTHETIC-PARTICIPANT-001",
            "idempotency_key": f"unauthorized-mapping-{suffix}",
            "confirmed": True,
        },
    )
    assert mapping_denied.status_code == 403
    athlete_denied = viewer.post(
        "/api/v1/admin/strava/athletes",
        json={"athlete_id": "987654321", "athlete_name": "Unauthorized"},
    )
    assert athlete_denied.status_code == 403
    pin_denied = viewer.post(
        f"/api/v1/admin/participants/{participant_id}/pin",
        json={"new_pin": "5678"},
    )
    assert pin_denied.status_code == 403
    archive_denied = viewer.delete(f"/api/v1/admin/participants/{participant_id}")
    assert archive_denied.status_code == 403
    permanent_delete_denied = viewer.delete(
        f"/api/v1/admin/participants/{participant_id}/permanent"
    )
    assert permanent_delete_denied.status_code == 403
    retry_denied = viewer.post(f"/api/v1/admin/activity-imports/{uuid4()}/retry")
    assert retry_denied.status_code == 403

    participant_client = TestClient(app)
    participant_login = participant_client.post(
        "/api/v1/auth/login",
        json={"nik": "SYNTHETIC-PARTICIPANT-001", "pin": "1234"},
    )
    assert participant_login.status_code == 200, participant_login.text
    deactivated = admin.patch(
        f"/api/v1/admin/participants/{participant_id}",
        json={"status": "inactive"},
    )
    assert deactivated.status_code == 200, deactivated.text
    assert participant_client.get("/api/v1/auth/me").status_code in {401, 403}
    reactivated = admin.patch(
        f"/api/v1/admin/participants/{participant_id}",
        json={"status": "active"},
    )
    assert reactivated.status_code == 200, reactivated.text
    assert (
        participant_client.post(
            "/api/v1/auth/login",
            json={"nik": "SYNTHETIC-PARTICIPANT-001", "pin": "1234"},
        ).status_code
        == 200
    )


def test_run_feature_flags_enforce_participant_access_and_admin_rbac(client, engine):
    suffix = uuid4().hex
    owner_username = f"run-owner-{suffix}"
    viewer_username = f"run-viewer-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        owner_role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        viewer_role = session.query(AdminRole).filter_by(code="VIEWER").one()
        session.add_all(
            [
                AdminCredential(
                    username=owner_username,
                    credential_hash=hash_pin("run-owner-password"),
                    role_id=owner_role.id,
                    active=True,
                ),
                AdminCredential(
                    username=viewer_username,
                    credential_hash=hash_pin("run-viewer-password"),
                    role_id=viewer_role.id,
                    active=True,
                ),
            ]
        )
        session.commit()

    login(client)
    assert client.get("/api/v1/run/features").json()["data"]["verified"] is True
    assert client.get("/api/v1/run/activity-history").status_code == 200

    owner = TestClient(app)
    assert owner.post(
        "/api/v1/admin/auth/login",
        json={"username": owner_username, "password": "run-owner-password"},
    ).status_code == 200
    viewer = TestClient(app)
    assert viewer.post(
        "/api/v1/admin/auth/login",
        json={"username": viewer_username, "password": "run-viewer-password"},
    ).status_code == 200
    denied = viewer.post(
        "/api/v1/admin/configuration",
        json={"key": "LIVE_RUN_ENABLED", "value": "false", "data_type": "boolean"},
    )
    assert denied.status_code == 403

    def set_feature(key: str, value: bool):
        response = owner.post(
            "/api/v1/admin/configuration",
            json={
                "key": key,
                "value": str(value).lower(),
                "data_type": "boolean",
                "description": "Synthetic Run feature test",
            },
        )
        assert response.status_code == 200, response.text

    try:
        set_feature("ACTIVITY_HISTORY_ENABLED", False)
        assert client.get("/api/v1/run/activity-history").status_code == 403

        set_feature("ATTENDANCE_ENABLED", False)
        assert (
            client.post("/api/v1/attendance/check-in", json={"qr_token": "synthetic"}).status_code
            == 403
        )

        set_feature("LIVE_RUN_ENABLED", False)
        activity = client.post(
            "/api/v1/activities",
            json={
                "activity_id": f"RUN-FLAG-ACTIVITY-{suffix}",
                "idempotency_key": f"RUN-FLAG-IDEMPOTENCY-{suffix}",
                "source_system": "gps",
                "started_at": "2026-12-24T06:00:00+00:00",
                "ended_at": "2026-12-24T06:30:00+00:00",
                "duration_seconds": 1800,
                "distance_km": 5,
            },
        )
        assert activity.status_code == 403

        set_feature("ACTIVITY_IMPORT_ENABLED", False)
        import_request = client.post(
            "/api/v1/activity-import/submit",
            json={"url": "https://strava.com/activities/synthetic"},
        )
        assert import_request.status_code == 403
        assert client.get("/api/v1/activity-import/history").status_code == 403
        assert client.get("/api/v1/run/features").json()["data"]["features"] == {
            "LIVE_RUN_ENABLED": False,
            "ACTIVITY_IMPORT_ENABLED": False,
            "ATTENDANCE_ENABLED": False,
            "ACTIVITY_HISTORY_ENABLED": False,
            "OCR_SUBMISSION_ENABLED": False,
        }
    finally:
        for key in (
            "LIVE_RUN_ENABLED",
            "ACTIVITY_IMPORT_ENABLED",
            "ATTENDANCE_ENABLED",
            "ACTIVITY_HISTORY_ENABLED",
        ):
            set_feature(key, True)

    audit = owner.get("/api/v1/admin/audit")
    assert audit.status_code == 200
    assert any(item["action"] == "configuration.upsert" for item in audit.json()["data"]["items"])


def test_admin_owner_uat_management_endpoints(client, engine):
    suffix = uuid4().hex
    username = f"owner-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=username,
                credential_hash=hash_pin("temporary-owner-password"),
                role_id=role.id,
                active=True,
            )
        )
        participant = session.query(Participant).filter_by(nik="SYNTHETIC-PARTICIPANT-001").one()
        participant_internal_id = participant.id
        session.commit()
        participant_id = str(participant.public_id)

    owner = TestClient(app)
    logged_in = owner.post(
        "/api/v1/admin/auth/login",
        json={"username": username, "password": "temporary-owner-password"},
    )
    assert logged_in.status_code == 200, logged_in.text
    assert logged_in.json()["data"]["must_change_password"] is False

    participants = owner.get("/api/v1/admin/participants")
    assert participants.status_code == 200
    assert participants.json()["data"]["items"][0]["nik"]

    template = owner.get("/api/v1/admin/participants/import/template")
    assert template.status_code == 200
    with zipfile.ZipFile(io.BytesIO(template.content)) as archive:
        assert "xl/worksheets/sheet1.xml" in archive.namelist()
        assert "Examples" not in archive.read("xl/worksheets/sheet1.xml").decode()

    guilds = owner.get("/api/v1/admin/guilds")
    assert guilds.status_code == 200
    assert "member_count" in guilds.json()["data"]["items"][0]

    disposable_guild = owner.post(
        "/api/v1/admin/guilds",
        json={"name": f"Disposable Guild {suffix}"},
    )
    assert disposable_guild.status_code == 200, disposable_guild.text
    disposable_guild_id = disposable_guild.json()["data"]["id"]
    deleted_disposable = owner.delete(f"/api/v1/admin/guilds/{disposable_guild_id}")
    assert deleted_disposable.status_code == 200, deleted_disposable.text
    assert deleted_disposable.json()["data"]["deleted"] is True

    history_guild = owner.post(
        "/api/v1/admin/guilds",
        json={"name": f"Historical Guild {suffix}"},
    )
    assert history_guild.status_code == 200, history_guild.text
    history_guild_id = history_guild.json()["data"]["id"]
    with session_factory(engine)() as session:
        historical_guild = session.get(Guild, history_guild_id)
        division = session.query(Division).filter_by(code="SYNTH-DIV-A").one()
        session.add(
            ParticipantMembership(
                participant_id=participant_internal_id,
                division_id=division.id,
                guild_id=historical_guild.id,
                valid_from=datetime(2026, 12, 23, 3, 0, tzinfo=UTC),
                valid_to=datetime(2026, 12, 24, 3, 0, tzinfo=UTC),
                current=False,
            )
        )
        session.commit()

    guilds_after_history = owner.get("/api/v1/admin/guilds")
    assert guilds_after_history.status_code == 200
    historical_summary = next(
        item
        for item in guilds_after_history.json()["data"]["items"]
        if item["id"] == history_guild_id
    )
    assert historical_summary["member_count"] == 0
    assert historical_summary["membership_history_count"] == 1

    blocked_delete = owner.delete(f"/api/v1/admin/guilds/{history_guild_id}")
    assert blocked_delete.status_code == 409
    assert blocked_delete.json()["error"]["code"] == "GUILD_HAS_HISTORY"
    assert "1 participant membership history" in blocked_delete.json()["error"]["message"]

    event = owner.post(
        "/api/v1/admin/events",
        json={
            "name": f"Synthetic QR {suffix}",
            "starts_at": "2026-12-24T07:00:00+07:00",
            "ends_at": "2026-12-24T08:00:00+07:00",
            "count_for_streak": True,
        },
    )
    assert event.status_code == 200, event.text
    assert event.json()["data"]["qr_image"].startswith("data:image/svg+xml;base64,")

    preview = owner.post(
        "/api/v1/admin/xp-adjustments/preview",
        json={"participant_id": participant_id, "delta": 5, "reason": "Synthetic UAT"},
    )
    assert preview.status_code == 200, preview.text
    assert preview.json()["data"]["resulting_xp"] >= preview.json()["data"]["previous_xp"]

    admin_activity = owner.post(
        "/api/v1/admin/activities",
        json={
            "participant_id": participant_id,
            "activity_id": f"ADMIN-ACTIVITY-{suffix}",
            "idempotency_key": f"ADMIN-IDEM-{suffix}",
            "started_at": "2026-12-24T07:00:00+07:00",
            "ended_at": "2026-12-24T07:30:00+07:00",
            "duration_seconds": 1800,
            "distance_km": 5,
        },
    )
    assert admin_activity.status_code == 200, admin_activity.text
    assert admin_activity.json()["data"]["status"] == "SAVED"

    division = owner.post(
        "/api/v1/admin/divisions",
        json={"code": f"UAT-{suffix[:8]}", "name": "Synthetic Division"},
    )
    assert division.status_code == 200, division.text
    assert owner.get("/api/v1/admin/divisions").status_code == 200

    quest = owner.post(
        "/api/v1/admin/quests",
        json={
            "name": f"Synthetic Quest {suffix}",
            "quest_type": "DISTANCE",
            "target_value": 1,
            "unit": "km",
            "reward_xp": 10,
            "period_type": "daily",
            "starts_at": "2026-12-24T00:00:00+07:00",
            "ends_at": "2026-12-31T23:59:59+07:00",
        },
    )
    assert quest.status_code == 200, quest.text
    quest_id = quest.json()["data"]["id"]
    updated_quest = owner.patch(f"/api/v1/admin/quests/{quest_id}", json={"active": False})
    assert updated_quest.status_code == 200, updated_quest.text
    duplicate = owner.post(f"/api/v1/admin/quests/{quest_id}/duplicate")
    assert duplicate.status_code == 200, duplicate.text

    attendance = owner.get("/api/v1/admin/attendance")
    assert attendance.status_code == 200, attendance.text


def test_admin_nik_activity_and_xp_adjustment_are_idempotent(client, engine):
    suffix = uuid4().hex
    nik = f"SYNTHETIC-ADMIN-{suffix}"
    username = f"admin-nik-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=username,
                credential_hash=hash_pin("synthetic-admin-password"),
                role_id=role.id,
                active=True,
            )
        )
        session.add(Participant(nik=nik, nickname="NIK LOOKUP RUNNER", status="active"))
        session.commit()

    owner = TestClient(app)
    logged_in = owner.post(
        "/api/v1/admin/auth/login",
        json={"username": username, "password": "synthetic-admin-password"},
    )
    assert logged_in.status_code == 200, logged_in.text

    activity_payload = {
        "participant_nik": nik,
        "activity_date": "2026-12-24",
        "duration_minutes": 30,
        "distance_km": 5,
        "idempotency_key": f"admin-activity-{suffix}",
    }
    first_activity = owner.post("/api/v1/admin/activities", json=activity_payload)
    replayed_activity = owner.post("/api/v1/admin/activities", json=activity_payload)
    assert first_activity.status_code == 200, first_activity.text
    assert first_activity.json()["data"]["status"] == "SAVED"
    assert replayed_activity.status_code == 200, replayed_activity.text
    assert replayed_activity.json()["data"]["status"] == "DUPLICATE"

    activity_rows = owner.get(f"/api/v1/admin/activities?q={nik}")
    assert activity_rows.status_code == 200, activity_rows.text
    row = activity_rows.json()["data"]["items"][0]
    assert row["nik"] == nik
    assert row["duration_minutes"] == 30
    assert row["avg_pace_seconds_per_km"] == 360
    assert row["source_label"] == "ADMIN_MANUAL"

    preview = owner.post(
        "/api/v1/admin/xp-adjustments/preview",
        json={
            "participant_nik": nik,
            "direction": "ADD",
            "amount": 7,
            "reason": "Synthetic NIK lookup adjustment",
        },
    )
    assert preview.status_code == 200, preview.text
    preview_data = preview.json()["data"]
    assert preview_data["resulting_xp"] == preview_data["previous_xp"] + 7
    adjustment_payload = {
        "participant_nik": nik,
        "direction": "ADD",
        "amount": 7,
        "reason": "Synthetic NIK lookup adjustment",
        "idempotency_key": f"admin-xp-{suffix}",
    }
    committed = owner.post("/api/v1/admin/xp-adjustments", json=adjustment_payload)
    replayed = owner.post("/api/v1/admin/xp-adjustments", json=adjustment_payload)
    assert committed.status_code == 200, committed.text
    assert committed.json()["data"]["resulting_xp"] == preview_data["resulting_xp"]
    assert replayed.status_code == 200, replayed.text
    assert replayed.json()["data"]["status"] == "DUPLICATE"
    assert replayed.json()["data"]["resulting_xp"] == preview_data["resulting_xp"]


def test_admin_manual_athlete_registration_sync_update_and_mapping(client, engine, monkeypatch):
    from app import routes

    suffix = uuid4().hex
    athlete_id = str(uuid4().int)[:12]
    username = f"athlete-owner-{suffix}"
    participant_nik = f"SYNTHETIC-ATHLETE-MANUAL-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=username,
                credential_hash=hash_pin("athlete-owner-password"),
                role_id=role.id,
                active=True,
            )
        )
        session.add(Participant(nik=participant_nik, nickname="MANUAL ATHLETE", status="active"))
        session.commit()

    owner = TestClient(app)
    assert (
        owner.post(
            "/api/v1/admin/auth/login",
            json={"username": username, "password": "athlete-owner-password"},
        ).status_code
        == 200
    )
    created = owner.post(
        "/api/v1/admin/strava/athletes",
        json={"athlete_id": athlete_id, "athlete_name": "Manual Athlete"},
    )
    assert created.status_code == 200, created.text
    assert created.json()["data"]["source"] == "MANUAL_REGISTRATION"
    duplicate = owner.post(
        "/api/v1/admin/strava/athletes",
        json={"athlete_id": athlete_id, "athlete_name": "Duplicate Athlete"},
    )
    assert duplicate.status_code == 409

    directory = owner.get(f"/api/v1/admin/strava/athletes?q={athlete_id}")
    assert directory.status_code == 200
    assert directory.json()["data"]["items"][0]["source"] == "MANUAL_REGISTRATION"
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik=participant_nik).one()
        participant_id = str(participant.public_id)
    mapped = owner.post(
        "/api/v1/admin/strava/mappings",
        json={
            "athlete_id": athlete_id,
            "participant_id": participant_id,
            "idempotency_key": f"manual-athlete-map-{suffix}",
            "confirmed": True,
        },
    )
    assert mapped.status_code == 200, mapped.text
    assert mapped.json()["data"]["status"] == "MAPPED"

    monkeypatch.setattr(routes.settings, "strava_ingestion_enabled", True)
    monkeypatch.setattr(routes.settings, "strava_ingestion_token", "synthetic-strava-token")
    synced = client.post(
        "/api/v1/integrations/strava/activities",
        json={
            "source_system": "ORA_StravaSync",
            "idempotency_key": f"manual-athlete-sync-{suffix}",
            "athletes": [{"athlete_id": athlete_id, "athlete_name": "Synced Athlete"}],
            "activities": [],
        },
        headers={"Authorization": "Bearer synthetic-strava-token"},
    )
    assert synced.status_code == 200, synced.text
    updated = owner.get(f"/api/v1/admin/strava/athletes?q={athlete_id}")
    row = updated.json()["data"]["items"][0]
    assert row["athlete_name"] == "Synced Athlete"
    assert row["source"] == "STRAVA_SYNC"
    assert row["mapped"] is True


def test_admin_participant_actions_preserve_identity_and_revoke_sessions(client, engine):
    suffix = uuid4().hex
    nik = f"SYNTHETIC-PARTICIPANT-ACTIONS-{suffix}"
    username = f"participant-owner-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=username,
                credential_hash=hash_pin("participant-owner-password"),
                role_id=role.id,
                active=True,
            )
        )
        participant = Participant(nik=nik, nickname="ACTION RUNNER", status="active")
        session.add(participant)
        session.flush()
        session.add(
            ParticipantCredential(
                participant_id=participant.id,
                credential_hash=hash_pin("1234"),
                algorithm="scrypt",
            )
        )
        participant_id = str(participant.public_id)
        session.commit()

    owner = TestClient(app)
    assert (
        owner.post(
            "/api/v1/admin/auth/login",
            json={"username": username, "password": "participant-owner-password"},
        ).status_code
        == 200
    )
    guilds = owner.get("/api/v1/admin/guilds").json()["data"]["items"]
    guild_id = next(item["id"] for item in guilds if item["status"] == "active")
    edited_nickname = f"EDITRUN{suffix[:8]}"
    edited = owner.patch(
        f"/api/v1/admin/participants/{participant_id}",
        json={"nickname": edited_nickname, "guild_id": guild_id},
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["data"]["participant"]["guild_id"] == guild_id
    cleared = owner.patch(
        f"/api/v1/admin/participants/{participant_id}",
        json={"clear_guild": True},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["data"]["participant"]["guild_id"] is None

    participant_client = TestClient(app)
    assert (
        participant_client.post(
            "/api/v1/auth/login", json={"nik": nik, "pin": "1234"}
        ).status_code
        == 200
    )
    reset = owner.post(
        f"/api/v1/admin/participants/{participant_id}/pin",
        json={"new_pin": "5678"},
    )
    assert reset.status_code == 200, reset.text
    assert reset.json()["data"]["sessions_revoked"] >= 1
    assert participant_client.get("/api/v1/auth/me").status_code in {401, 403}
    assert (
        participant_client.post(
            "/api/v1/auth/login", json={"nik": nik, "pin": "5678"}
        ).status_code
        == 200
    )

    deactivated = owner.patch(
        f"/api/v1/admin/participants/{participant_id}",
        json={"status": "inactive"},
    )
    assert deactivated.status_code == 200
    assert participant_client.get("/api/v1/auth/me").status_code in {401, 403}
    assert (
        participant_client.post(
            "/api/v1/auth/login", json={"nik": nik, "pin": "5678"}
        ).status_code
        == 403
    )
    archived = owner.delete(f"/api/v1/admin/participants/{participant_id}")
    assert archived.status_code == 200, archived.text
    with session_factory(engine)() as session:
        participant = session.query(Participant).filter_by(nik=nik).one()
        assert participant.status == "inactive"


def test_super_admin_can_permanently_delete_participant_and_owned_data(client, engine):
    suffix = uuid4().hex
    username = f"delete-owner-{suffix}"
    nik = f"DELETE-{suffix[:12]}"
    nickname = f"D{suffix[:7]}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=username,
                credential_hash=hash_pin("delete-owner-password"),
                role_id=role.id,
                active=True,
            )
        )
        participant = Participant(nik=nik, nickname=nickname, status="active")
        session.add(participant)
        session.flush()
        started_at = datetime(2026, 12, 24, 6, 0, tzinfo=UTC)
        activity = Activity(
            participant_id=participant.id,
            source_system="strava_import",
            source_activity_id=f"activity-{suffix}",
            idempotency_key=f"idempotency-{suffix}",
            started_at=started_at,
            ended_at=started_at + timedelta(minutes=20),
            duration_seconds=1200,
            distance_km=Decimal("4.06"),
        )
        duplicate = Activity(
            participant_id=participant.id,
            source_system="manual",
            source_activity_id=f"duplicate-{suffix}",
            idempotency_key=f"duplicate-idempotency-{suffix}",
            started_at=started_at,
            ended_at=started_at + timedelta(minutes=10),
            duration_seconds=600,
            distance_km=Decimal("2.00"),
        )
        session.add_all([activity, duplicate])
        session.flush()
        session.add_all(
            [
                ParticipantCredential(
                    participant_id=participant.id,
                    credential_hash=hash_pin("participant-password"),
                    algorithm="scrypt",
                    changed_at=started_at,
                    created_at=started_at,
                ),
                WardrobeGM(participant_id=participant.id),
                ActivityGPSPoint(
                    activity_id=activity.id,
                    sequence=1,
                    latitude=Decimal("-6.2"),
                    longitude=Decimal("106.8"),
                    recorded_at=started_at,
                ),
                ActivitySyncAttempt(
                    activity_id=activity.id,
                    idempotency_key=f"sync-{suffix}",
                    status="failed",
                    attempt_count=1,
                ),
                ActivityDuplicateRelation(
                    duplicate_activity_id=duplicate.id,
                    canonical_activity_id=activity.id,
                    reason="test duplicate",
                ),
                ActivityImportSubmission(
                    participant_id=participant.id,
                    activity_id=f"submission-{suffix}",
                    athlete_id=f"athlete-{suffix}",
                    source_url=f"https://www.strava.com/activities/{suffix}",
                    payload={"test": True},
                    status="QUEUED",
                    imported_activity_id=activity.id,
                ),
                XPBalance(participant_id=participant.id, total_xp=100, current_level=2),
                XPLedger(
                    participant_id=participant.id,
                    entry_type="ACTIVITY",
                    source_entity="activity",
                    source_id=str(activity.id),
                    business_key=f"xp-{suffix}",
                    xp_delta=100,
                    rule_version="test",
                    occurred_at=started_at,
                    created_by="test",
                ),
                StreakFact(
                    participant_id=participant.id,
                    streak_type="RUN",
                    date_key=started_at.date(),
                    count=1,
                    source_entity="activity",
                    source_id=str(activity.id),
                ),
                RewardTransaction(
                    participant_id=participant.id,
                    business_key=f"reward-{suffix}",
                    source_entity="activity",
                    source_id=str(activity.id),
                    reward_type="XP",
                    xp_delta=100,
                    occurred_at=started_at,
                    created_by="test",
                ),
                StravaAthleteMapping(
                    athlete_id=f"athlete-{suffix}",
                    participant_id=participant.id,
                    active=True,
                    mapped_by=username,
                ),
                StravaAccountVerification(
                    participant_id=participant.id,
                    athlete_id=f"athlete-{suffix}",
                    status="PENDING",
                ),
            ]
        )
        session.commit()

    owner = TestClient(app)
    login_response = owner.post(
        "/api/v1/admin/auth/login",
        json={"username": username, "password": "delete-owner-password"},
    )
    assert login_response.status_code == 200, login_response.text
    deleted = owner.delete(f"/api/v1/admin/participants/{participant.public_id}/permanent")
    assert deleted.status_code == 200, deleted.text
    payload = deleted.json()["data"]
    assert payload["deleted"] is True
    assert payload["deleted_counts"]["activities"] == 2
    assert payload["deleted_counts"]["activity_import_submissions"] == 1
    assert payload["deleted_counts"]["xp_ledger"] == 1

    with session_factory(engine)() as session:
        assert session.query(Participant).filter_by(nik=nik).count() == 0
        assert (
            session.query(Activity)
            .filter_by(source_activity_id=f"activity-{suffix}")
            .count()
            == 0
        )
        assert session.query(XPBalance).filter_by(participant_id=participant.id).count() == 0
        assert (
            session.query(StravaAthleteMapping)
            .filter_by(athlete_id=f"athlete-{suffix}")
            .count()
            == 0
        )


def test_admin_activity_sources_and_import_retry_use_existing_tables(client, engine):
    suffix = uuid4().hex
    username = f"activity-owner-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        participant = session.query(Participant).filter_by(nik="SYNTHETIC-PARTICIPANT-001").one()
        session.add(
            AdminCredential(
                username=username,
                credential_hash=hash_pin("activity-owner-password"),
                role_id=role.id,
                active=True,
            )
        )
        started_at = datetime(2026, 12, 24, 6, 0, tzinfo=UTC)
        for source in ("manual", "gps", "strava_sync", "strava_import"):
            session.add(
                Activity(
                    participant_id=participant.id,
                    source_system=source,
                    source_activity_id=f"source-{source}-{suffix}",
                    idempotency_key=f"source-idem-{source}-{suffix}",
                    started_at=started_at,
                    ended_at=started_at + timedelta(minutes=10),
                    duration_seconds=600,
                    distance_km=Decimal("1.000"),
                    status="accepted",
                )
            )
        submission = ActivityImportSubmission(
            participant_id=participant.id,
            activity_id=f"retry-activity-{suffix}",
            athlete_id=f"retry-athlete-{suffix}",
            source_url="https://www.strava.com/activities/123456789",
            payload={"activity_id": f"retry-activity-{suffix}"},
            status="FAILED",
            failure_reason="Synthetic retry test",
        )
        session.add(submission)
        session.flush()
        submission_id = str(submission.id)
        session.commit()

    owner = TestClient(app)
    assert (
        owner.post(
            "/api/v1/admin/auth/login",
            json={"username": username, "password": "activity-owner-password"},
        ).status_code
        == 200
    )
    for source, expected in (
        ("STRAVA_SYNC", {"STRAVA SYNC"}),
        ("STRAVA_LINK_IMPORT", {"STRAVA LINK IMPORT"}),
        ("LIVE_RUN", {"LIVE RUN"}),
        ("MANUAL_LEGACY", {"ADMIN_MANUAL", "LEGACY"}),
    ):
        response = owner.get("/api/v1/admin/activities", params={"source": source})
        assert response.status_code == 200, response.text
        assert response.json()["data"]["items"]
        assert all(item["source_label"] in expected for item in response.json()["data"]["items"])
    retried = owner.post(f"/api/v1/admin/activity-imports/{submission_id}/retry")
    assert retried.status_code == 200, retried.text
    assert retried.json()["data"]["status"] == "QUEUED"


def test_quest_progress_uses_started_at_for_boundaries_days_streak_and_sources(engine):
    jakarta = ZoneInfo("Asia/Jakarta")
    suffix = uuid4().hex
    period_start = datetime(2026, 12, 10, 0, 0, tzinfo=jakarta)
    period_end = datetime(2026, 12, 10, 23, 59, 59, tzinfo=jakarta)

    with session_factory(engine)() as session:
        def participant(label: str) -> Participant:
            value = Participant(
                nik=f"QUEST-DATE-{suffix}-{label}",
                nickname="DATE TEST",
                status="active",
            )
            session.add(value)
            session.flush()
            return value

        def quest(label: str, quest_type: str, starts_at: datetime, ends_at: datetime) -> Quest:
            value = Quest(
                legacy_id=f"QUEST-DATE-{suffix}-{label}",
                name=label,
                quest_type=quest_type,
                target_value=Decimal("1.000"),
                unit="day" if quest_type in {"RUN_DAYS", "STREAK"} else "km",
                reward_xp=0,
                period_type="daily",
                starts_at=starts_at,
                ends_at=ends_at,
                active=True,
                archived=False,
            )
            session.add(value)
            session.flush()
            return value

        def activity(
            owner: Participant,
            label: str,
            source: str,
            started_at: datetime,
            ended_at: datetime,
            distance_km: str = "1.000",
        ) -> None:
            session.add(
                Activity(
                    participant_id=owner.id,
                    source_system=source,
                    source_activity_id=f"QUEST-DATE-ACT-{suffix}-{label}",
                    idempotency_key=f"QUEST-DATE-IDEM-{suffix}-{label}",
                    started_at=started_at,
                    ended_at=ended_at,
                    duration_seconds=1800,
                    distance_km=Decimal(distance_km),
                    status="accepted",
                )
            )

        boundary_owner = participant("BOUNDARIES")
        boundary_quest = quest("BOUNDARIES", "DISTANCE", period_start, period_end)
        activity(
            boundary_owner,
            "before",
            "gps",
            datetime(2026, 12, 9, 23, 30, tzinfo=jakarta),
            datetime(2026, 12, 10, 0, 30, tzinfo=jakarta),
            "4.000",
        )
        activity(
            boundary_owner,
            "inside",
            "gps",
            datetime(2026, 12, 10, 12, 0, tzinfo=jakarta),
            datetime(2026, 12, 10, 12, 30, tzinfo=jakarta),
        )
        activity(
            boundary_owner,
            "crossing",
            "gps",
            datetime(2026, 12, 10, 23, 30, tzinfo=jakarta),
            datetime(2026, 12, 11, 0, 30, tzinfo=jakarta),
            "2.000",
        )
        activity(
            boundary_owner,
            "after",
            "gps",
            datetime(2026, 12, 11, 0, 10, tzinfo=jakarta),
            datetime(2026, 12, 11, 0, 40, tzinfo=jakarta),
            "8.000",
        )

        days_owner = participant("DAYS")
        days_quest = quest(
            "DAYS", "RUN_DAYS", period_start, datetime(2026, 12, 12, 23, 59, 59, tzinfo=jakarta)
        )
        activity(
            days_owner,
            "days-a",
            "strava_sync",
            datetime(2026, 12, 10, 0, 30, tzinfo=jakarta),
            datetime(2026, 12, 10, 0, 45, tzinfo=jakarta),
        )
        activity(
            days_owner,
            "days-b",
            "strava_sync",
            datetime(2026, 12, 10, 23, 30, tzinfo=jakarta),
            datetime(2026, 12, 12, 0, 30, tzinfo=jakarta),
        )

        streak_owner = participant("STREAK")
        streak_quest = quest(
            "STREAK", "STREAK", period_start, datetime(2026, 12, 13, 23, 59, 59, tzinfo=jakarta)
        )
        activity(
            streak_owner,
            "streak-a",
            "strava_import",
            datetime(2026, 12, 10, 0, 30, tzinfo=jakarta),
            datetime(2026, 12, 10, 0, 45, tzinfo=jakarta),
        )
        activity(
            streak_owner,
            "streak-b",
            "strava_import",
            datetime(2026, 12, 11, 23, 30, tzinfo=jakarta),
            datetime(2026, 12, 13, 0, 30, tzinfo=jakarta),
        )

        source_owner = participant("SOURCES")
        source_quest = quest("SOURCES", "DISTANCE", period_start, period_end)
        for source in ("gps", "strava_sync", "strava_import"):
            activity(
                source_owner,
                f"source-{source}",
                source,
                datetime(2026, 12, 10, 23, 30, tzinfo=jakarta),
                datetime(2026, 12, 11, 0, 30, tzinfo=jakarta),
            )

        session.flush()

        assert _quest_progress(session, boundary_owner, boundary_quest)["progress"] == 3.0
        assert _quest_progress(session, days_owner, days_quest)["progress"] == 1.0
        assert _quest_progress(session, streak_owner, streak_quest)["progress"] == 2.0
        assert _quest_progress(session, source_owner, source_quest)["progress"] == 3.0
        assert in_quest_period(datetime(2026, 12, 9, 17, 0, tzinfo=UTC), boundary_quest)
        assert in_quest_period(datetime(2026, 12, 10, 16, 59, 59, tzinfo=UTC), boundary_quest)
        assert not in_quest_period(datetime(2026, 12, 9, 16, 59, 59, tzinfo=UTC), boundary_quest)
        assert not in_quest_period(datetime(2026, 12, 10, 17, 0, tzinfo=UTC), boundary_quest)


def test_season_attribution_is_duplicate_safe_and_transition_preserves_lifetime(engine):
    suffix = uuid4().hex
    today = datetime.now(UTC).date()
    next_season_start = today + timedelta(days=1)
    next_season_end = next_season_start + timedelta(days=30)
    participant = None
    admin_session = None
    cutoff_config = None
    season_ids = []
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        participant = Participant(
            nik=f"SEASON-TEST-{suffix}", nickname="SEASON TEST", status="active"
        )
        session.add(participant)
        session.flush()
        admin_session = AdminSession(
            role_id=role.id,
            actor_key=f"season-test-{suffix}",
            token_hash=hash_session_token(f"season-test-token-{suffix}"),
            issued_at=datetime.now(UTC),
            expires_at=datetime.now(UTC) + timedelta(hours=1),
        )
        session.add(admin_session)
        session.flush()
        season = Season(
            season_number=900000 + int(suffix[:6], 16) % 100000,
            name="Season Attribution Test",
            start_date=datetime(2026, 12, 1).date(),
            end_date=today,
            status="ACTIVE",
            created_by="season-test",
        )
        session.add(season)
        session.commit()
        season_ids.append(season.id)
        latest_cutoff = (
            session.query(Configuration)
            .filter_by(config_key="gameplay.activity_cutoff_date")
            .order_by(Configuration.version.desc())
            .first()
        )
        cutoff_config = Configuration(
            config_key="gameplay.activity_cutoff_date",
            config_value="2026-01-01",
            data_type="date",
            description=f"Season attribution cutoff {suffix}",
            version=(latest_cutoff.version + 1 if latest_cutoff else 1),
            active=True,
        )
        session.add(cutoff_config)
        session.commit()

        try:
            _grant_xp(
                session,
                participant,
                25,
                "test",
                f"reward-{suffix}",
                f"season-reward-{suffix}",
                "TEST_REWARD",
                datetime(2026, 12, 23, 7, 0, tzinfo=UTC),
            )
            session.commit()

            payload = {
                "activity_id": f"season-activity-{suffix}",
                "idempotency_key": f"season-idempotency-{suffix}",
                "source_system": "manual",
                "started_at": datetime(2026, 12, 23, 8, 0, tzinfo=UTC),
                "ended_at": datetime(2026, 12, 23, 8, 30, tzinfo=UTC),
                "duration_seconds": 1800,
                "distance_km": 5,
            }
            first = submit_activity(session, participant, payload)
            duplicate = submit_activity(session, participant, payload)
            stat = session.query(SeasonParticipantStat).filter_by(
                season_id=season.id, participant_id=participant.id
            ).one()
            lifetime = session.query(XPBalance).filter_by(participant_id=participant.id).one()

            assert first["status"] == "SAVED"
            assert duplicate["status"] == "DUPLICATE"
            assert stat.season_activity_count == 1
            assert float(stat.season_distance_km) == 5.0
            assert stat.season_xp >= 25
            assert lifetime.total_xp >= stat.season_xp
            seasonal_distance_board = season_leaderboard(
                session, participant, "GLOBAL", "TOTAL_DISTANCE"
            )
            assert seasonal_distance_board["entries"][0]["total_distance_km"] == 5.0

            principal = {"actor": admin_session.actor_key, "session": admin_session}
            preview = transition_preview(
                session,
                str(season.id),
                "Season 2",
                next_season_start,
                next_season_end,
            )
            assert preview["lifetime_preserved"] is True
            transitioned = transition_season(
                session,
                principal,
                str(season.id),
                "Season 2",
                next_season_start,
                next_season_end,
                "RESET SEASON",
            )
            season_ids.append(session.query(Season).filter_by(name="Season 2").one().id)
            assert transitioned["archived"]["status"] == "ARCHIVED"
            assert transitioned["archived"]["total_xp"] == stat.season_xp
            assert lifetime.total_xp >= stat.season_xp
        finally:
            session.query(RewardTransaction).filter_by(participant_id=participant.id).delete(
                synchronize_session=False
            )
            session.query(XPLedger).filter_by(participant_id=participant.id).delete(
                synchronize_session=False
            )
            session.query(XPBalance).filter_by(participant_id=participant.id).delete(
                synchronize_session=False
            )
            session.query(SeasonParticipantStat).filter(
                SeasonParticipantStat.participant_id == participant.id
            ).delete(synchronize_session=False)
            session.query(Activity).filter_by(participant_id=participant.id).delete(
                synchronize_session=False
            )
            session.query(StreakFact).filter_by(participant_id=participant.id).delete(
                synchronize_session=False
            )
            if admin_session:
                session.query(AuditEvent).filter_by(admin_session_id=admin_session.id).delete(
                    synchronize_session=False
                )
                session.query(AdminSession).filter_by(id=admin_session.id).delete(
                    synchronize_session=False
                )
            if season_ids:
                session.query(Season).filter(Season.id.in_(season_ids)).delete(
                    synchronize_session=False
                )
            if cutoff_config:
                session.delete(cutoff_config)
            session.query(Participant).filter_by(id=participant.id).delete(
                synchronize_session=False
            )
            session.commit()
