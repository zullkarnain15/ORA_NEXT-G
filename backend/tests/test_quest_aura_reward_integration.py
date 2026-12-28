"""Quest cosmetic reward regression tests; requires an isolated PostgreSQL schema."""

import os
from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, select, func
from sqlalchemy.orm import Session

from app.fixtures import seed_synthetic_data
from app.models import AuraOwnership, Participant, Quest, QuestClaim, RewardTransaction, XPBalance, XPLedger
from app.schemas import AdminQuestRequest, AdminQuestUpdateRequest
from app.services import DomainError, claim_quest, period_key, utc_now


@pytest.fixture
def db():
    url = os.environ.get("ORA_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Requires isolated PostgreSQL test database")
    engine = create_engine(url)
    with Session(engine, expire_on_commit=False) as session:
        seed_synthetic_data(session)
        session.commit()
        yield session
    engine.dispose()


def test_quest_aura_claim_is_atomic_and_idempotent(db, monkeypatch):
    participant = Participant(nik=f"QUEST-AURA-{uuid4().hex}", nickname="AQTEST", status="active")
    quest = Quest(name="Aura reward", quest_type="distance", target_value=Decimal("1"), unit="km", reward_xp=17, reward_aura_id="guardian_wings", period_type="daily", active=True, archived=False)
    db.add_all([participant, quest])
    db.commit()

    def progress(session, player, item):
        claim = session.scalar(select(QuestClaim).where(QuestClaim.participant_id == player.id, QuestClaim.quest_id == item.id))
        return {"claimed": claim is not None, "claim_id": str(claim.id) if claim else None, "completed": True, "claimable": claim is None}

    monkeypatch.setattr("app.services._quest_progress", progress)
    assert claim_quest(db, participant, str(quest.id))["status"] == "CLAIMED"
    assert claim_quest(db, participant, str(quest.id))["status"] == "ALREADY_CLAIMED"
    ownership = db.scalars(select(AuraOwnership).where(AuraOwnership.participant_id == participant.id, AuraOwnership.aura_id == "guardian_wings")).all()
    assert len(ownership) == 1
    assert ownership[0].source == "QUEST_REWARD"
    assert db.get(XPBalance, participant.id).total_xp == 17
    assert db.scalar(select(func.count(XPLedger.id)).where(XPLedger.participant_id == participant.id)) == 1


def test_quest_without_aura_preserves_xp_behavior(db, monkeypatch):
    participant = Participant(nik=f"QUEST-PLAIN-{uuid4().hex}", nickname="QPTEST", status="active")
    quest = Quest(name="Plain quest", quest_type="distance", target_value=Decimal("1"), unit="km", reward_xp=11, period_type="daily", active=True, archived=False)
    db.add_all([participant, quest])
    db.commit()
    monkeypatch.setattr("app.services._quest_progress", lambda *args: {"claimed": False, "completed": True, "claimable": True})
    assert claim_quest(db, participant, str(quest.id))["status"] == "CLAIMED"
    assert db.get(XPBalance, participant.id).total_xp == 11
    assert db.scalar(select(func.count(AuraOwnership.id)).where(AuraOwnership.participant_id == participant.id)) == 0


def test_existing_reward_recovers_aura_without_awarding_xp_twice(db, monkeypatch):
    participant = Participant(nik=f"QUEST-RECOVER-{uuid4().hex}", nickname="QRTEST", status="active")
    quest = Quest(name="Recover reward", quest_type="distance", target_value=Decimal("1"), unit="km", reward_xp=19, reward_aura_id="guardian_wings", period_type="daily", active=True, archived=False)
    db.add_all([participant, quest])
    db.flush()
    db.add(RewardTransaction(participant_id=participant.id, business_key=f"reward:quest:{participant.id}:{quest.id}:{period_key(quest)}", source_entity="quest", source_id=str(quest.id), reward_type="quest", xp_delta=19, occurred_at=utc_now(), created_by="synthetic-test"))
    db.commit()
    monkeypatch.setattr("app.services._quest_progress", lambda *args: {"claimed": False, "completed": True, "claimable": True})
    result = claim_quest(db, participant, str(quest.id))
    assert result["status"] == "ALREADY_CLAIMED"
    assert result["xp_awarded"] == 0
    assert db.scalar(select(func.count(AuraOwnership.id)).where(AuraOwnership.participant_id == participant.id, AuraOwnership.aura_id == "guardian_wings")) == 1
    assert db.scalar(select(func.count(XPLedger.id)).where(XPLedger.participant_id == participant.id)) == 0


def test_claim_preserves_existing_cosmetic_ownership_and_awards_xp(db, monkeypatch):
    participant = Participant(nik=f"QUEST-OWNED-{uuid4().hex}", nickname="QOTEST", status="active")
    quest = Quest(name="Already owned", quest_type="distance", target_value=Decimal("1"), unit="km", reward_xp=13, reward_aura_id="guardian_wings", period_type="daily", active=True, archived=False)
    db.add_all([participant, quest])
    db.flush()
    db.add(AuraOwnership(participant_id=participant.id, aura_id="guardian_wings", source="MANUAL_GRANT"))
    db.commit()
    monkeypatch.setattr("app.services._quest_progress", lambda *args: {"claimed": False, "completed": True, "claimable": True})
    assert claim_quest(db, participant, str(quest.id))["status"] == "CLAIMED"
    ownership = db.scalars(select(AuraOwnership).where(AuraOwnership.participant_id == participant.id, AuraOwnership.aura_id == "guardian_wings")).all()
    assert len(ownership) == 1 and ownership[0].source == "MANUAL_GRANT"
    assert db.get(XPBalance, participant.id).total_xp == 13


def test_failed_cosmetic_grant_rolls_back_claim_and_xp(db, monkeypatch):
    participant = Participant(nik=f"QUEST-ROLLBACK-{uuid4().hex}", nickname="QFTEST", status="active")
    quest = Quest(name="Fail reward", quest_type="distance", target_value=Decimal("1"), unit="km", reward_xp=23, reward_aura_id="guardian_wings", period_type="daily", active=True, archived=False)
    db.add_all([participant, quest])
    db.commit()
    participant_id, quest_id = participant.id, quest.id
    monkeypatch.setattr("app.services._quest_progress", lambda *args: {"claimed": False, "completed": True, "claimable": True})
    def fail_grant(*args):
        raise RuntimeError("synthetic grant failure")
    monkeypatch.setattr("app.aura_services.grant_quest_aura", fail_grant)
    with pytest.raises(RuntimeError, match="synthetic grant failure"):
        claim_quest(db, participant, str(quest_id))
    db.rollback()
    assert db.scalar(select(func.count(QuestClaim.id)).where(QuestClaim.participant_id == participant_id, QuestClaim.quest_id == quest_id)) == 0
    assert db.scalar(select(func.count(XPLedger.id)).where(XPLedger.participant_id == participant_id)) == 0
    assert db.get(XPBalance, participant_id) is None


def test_admin_can_assign_remove_and_validate_quest_aura(db, monkeypatch):
    from app.routes import admin_create_quest, admin_update_quest

    monkeypatch.setattr("app.routes.require_permission", lambda *args: {})
    monkeypatch.setattr("app.routes.admin_token_from_request", lambda *args: "test")
    monkeypatch.setattr("app.admin_services._audit", lambda *args, **kwargs: None)
    request = SimpleNamespace(state=SimpleNamespace(request_id="synthetic"))
    payload = AdminQuestRequest(name="Admin aura quest", quest_type="DISTANCE", target_value=1, unit="km", reward_xp=10, reward_aura_id="guardian_wings")
    response = admin_create_quest(request, payload, db)
    from uuid import UUID

    quest_id = UUID(response["data"]["id"])
    assert db.get(Quest, quest_id).reward_aura_id == "guardian_wings"
    admin_update_quest(request, quest_id, AdminQuestUpdateRequest(reward_aura_id=None), db)
    assert db.get(Quest, quest_id).reward_aura_id is None
    with pytest.raises(DomainError) as error:
        admin_update_quest(request, quest_id, AdminQuestUpdateRequest(reward_aura_id="missing"), db)
    assert error.value.code == "AURA_NOT_AVAILABLE"
