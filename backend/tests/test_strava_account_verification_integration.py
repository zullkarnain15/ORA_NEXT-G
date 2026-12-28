import os
from uuid import uuid4

import pytest
from app import routes
from app.admin_services import seed_admin_catalog
from app.database import get_engine, session_factory
from app.fixtures import seed_synthetic_data
from app.main import app
from app.models import (
    Activity,
    ActivityImportSubmission,
    AdminCredential,
    AdminRole,
    Configuration,
    Participant,
    ParticipantCredential,
    StravaAccountVerification,
    StravaAthleteMapping,
)
from app.security import hash_pin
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


def test_strava_verification_is_pending_before_import_and_admin_approval_is_binding_safe(
    client, engine, monkeypatch
):
    suffix = uuid4().hex
    participant_nik = f"VERIFY-{suffix}"
    athlete_id = f"athlete-{suffix}"
    activity_id = f"activity-{suffix}"
    source_url = f"https://strava.app.link/{suffix}"
    admin_username = f"verification-admin-{suffix}"
    with session_factory(engine)() as session:
        seed_admin_catalog(session)
        session.add(
            Participant(
                nik=participant_nik,
                nickname=f"RUN{suffix[:5].upper()}",
                status="active",
            )
        )
        session.flush()
        participant = session.query(Participant).filter_by(nik=participant_nik).one()
        session.add(
            ParticipantCredential(
                participant_id=participant.id,
                credential_hash=hash_pin("1234"),
                algorithm="scrypt",
            )
        )
        role = session.query(AdminRole).filter_by(code="SUPER_ADMIN").one()
        session.add(
            AdminCredential(
                username=admin_username,
                credential_hash=hash_pin("verification-admin-password"),
                role_id=role.id,
                active=True,
            )
        )
        latest_live_run = (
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
                description="Strava verification test source policy",
                version=(latest_live_run.version + 1 if latest_live_run else 1),
                active=True,
            )
        )
        session.commit()

    monkeypatch.setattr(
        routes,
        "request_configured_control",
        lambda *args, **kwargs: {
            "activity_id": activity_id,
            "athlete_id": athlete_id,
            "athlete": "Synthetic Strava Runner",
            "activity_title": "Verification Run",
            "start_date_utc": "2026-12-28T06:00:00Z",
            "activity_date": "2026-12-28",
            "distance": 5,
            "duration": 1800,
            "activity_url": source_url,
        },
    )

    participant_client = TestClient(app)
    logged_in = participant_client.post(
        "/api/v1/auth/login", json={"nik": participant_nik, "pin": "1234"}
    )
    assert logged_in.status_code == 200, logged_in.text
    assert participant_client.get("/api/v1/run/features").json()["data"]["features"]["LIVE_RUN_ENABLED"] is False
    assert participant_client.get("/api/v1/strava/account/verification").json()["data"]["status"] == "NOT_CONNECTED"

    submitted = participant_client.post(
        "/api/v1/strava/account/verification", json={"url": source_url}
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["data"]["status"] == "PENDING"

    import_before_verification = participant_client.post(
        "/api/v1/activity-import/submit", json={"url": source_url}
    )
    assert import_before_verification.status_code == 403
    assert import_before_verification.json()["error"]["code"] == "STRAVA_ACCOUNT_NOT_VERIFIED"

    with session_factory(engine)() as session:
        assert session.query(StravaAccountVerification).filter_by(participant_id=participant.id).count() == 1
        assert session.query(ActivityImportSubmission).filter_by(participant_id=participant.id).count() == 0
        assert session.query(Activity).filter_by(participant_id=participant.id).count() == 0

    duplicate = participant_client.post(
        "/api/v1/strava/account/verification", json={"url": source_url}
    )
    assert duplicate.status_code == 200
    assert duplicate.json()["data"]["status"] == "PENDING"

    admin = TestClient(app)
    admin_login = admin.post(
        "/api/v1/admin/auth/login",
        json={"username": admin_username, "password": "verification-admin-password"},
    )
    assert admin_login.status_code == 200, admin_login.text
    pending = admin.get("/api/v1/admin/strava/verifications?status=PENDING")
    assert pending.status_code == 200
    item = next(row for row in pending.json()["data"]["items"] if row["participant_nik"] == participant_nik)

    verified = admin.post(f"/api/v1/admin/strava/verifications/{item['id']}/verify")
    assert verified.status_code == 200, verified.text
    assert verified.json()["data"]["status"] == "VERIFIED"

    with session_factory(engine)() as session:
        assert session.query(Activity).filter_by(participant_id=participant.id).count() == 0
        mapping = session.query(StravaAthleteMapping).filter_by(participant_id=participant.id, active=True).one()
        assert mapping.athlete_id == athlete_id

    import_after_verification = participant_client.post(
        "/api/v1/activity-import/submit", json={"url": source_url}
    )
    assert import_after_verification.status_code == 200, import_after_verification.text
    assert import_after_verification.json()["data"]["status"] in {"QUEUED", "PROCESSING", "FAILED", "DELIVERED"}

    unbound = admin.post(f"/api/v1/admin/strava/verifications/{item['id']}/unbind")
    assert unbound.status_code == 200, unbound.text
    assert unbound.json()["data"]["status"] == "REVOKED"
    with session_factory(engine)() as session:
        assert (
            session.query(StravaAthleteMapping)
            .filter_by(participant_id=participant.id, athlete_id=athlete_id, active=True)
            .count()
            == 0
        )
    assert participant_client.get("/api/v1/strava/account/verification").json()["data"]["status"] == "NOT_CONNECTED"
