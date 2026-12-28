from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.aura_services import manual_grant_aura
from app.models import AuraCatalog
from app.services import DomainError


@pytest.mark.parametrize("inserted, expected", [(uuid4(), "GRANTED"), (None, "ALREADY_OWNED")])
def test_manual_grant_is_idempotent_and_audited(monkeypatch, inserted, expected):
    session = MagicMock()
    aura = AuraCatalog(aura_id="guardian_wings", aura_type="wings", aura_color="default", name="Guardian", active=True, cosmetic_slot="WINGS")
    session.get.return_value = aura
    participant = SimpleNamespace(id=uuid4(), nik="TEST001", nickname="Runner")
    session.scalars.return_value.all.return_value = [participant]
    session.execute.return_value.scalar_one_or_none.return_value = inserted
    audit = MagicMock()
    monkeypatch.setattr("app.aura_services._audit", audit)
    result = manual_grant_aura(session, {}, aura.aura_id, "TEST001")
    assert result["status"] == expected
    assert result["participant"]["nik"] == "TEST001"
    assert audit.call_args.kwargs["participant_id"] == participant.id
    session.commit.assert_called_once()


@pytest.mark.parametrize("matches, code", [([], "PARTICIPANT_NOT_FOUND"), ([object(), object()], "PARTICIPANT_AMBIGUOUS")])
def test_manual_grant_rejects_missing_or_ambiguous_participant(matches, code):
    session = MagicMock()
    session.get.return_value = AuraCatalog(aura_id="guardian_wings", active=True)
    session.scalars.return_value.all.return_value = matches
    with pytest.raises(DomainError) as exc:
        manual_grant_aura(session, {}, "guardian_wings", "runner")
    assert exc.value.code == code
    session.execute.assert_not_called()
    session.commit.assert_not_called()
