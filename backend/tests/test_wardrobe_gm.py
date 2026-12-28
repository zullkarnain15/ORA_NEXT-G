from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.models import ParticipantTitleSetting, TitleCatalog, WardrobeGM
from app.services import DomainError
from app.title_services import _active_title, equip_title


def test_gm_can_equip_manual_title_without_granting_ownership(monkeypatch):
    participant = SimpleNamespace(id=uuid4())
    session = MagicMock()
    title = TitleCatalog(title_id="manual", enabled=True)
    session.get.side_effect = lambda model, key: title if model is TitleCatalog else (WardrobeGM(participant_id=participant.id) if model is WardrobeGM else None)
    session.scalar.return_value = None
    monkeypatch.setattr("app.title_services.sync_level_titles", lambda *args: 0)
    monkeypatch.setattr("app.title_services.title_state", lambda *args: {"ok": True})
    assert equip_title(session, participant, "manual") == {"ok": True}
    assert isinstance(session.add.call_args.args[0], ParticipantTitleSetting)


def test_regular_participant_cannot_equip_unowned_manual_title(monkeypatch):
    participant = SimpleNamespace(id=uuid4())
    session = MagicMock()
    session.get.side_effect = lambda model, key: TitleCatalog(title_id="manual", enabled=True) if model is TitleCatalog else None
    session.scalar.return_value = None
    monkeypatch.setattr("app.title_services.sync_level_titles", lambda *args: 0)
    with pytest.raises(DomainError) as error:
        equip_title(session, participant, "manual")
    assert error.value.code == "TITLE_LOCKED"
    session.commit.assert_not_called()


def test_gm_active_title_remains_visible_without_ownership():
    participant = SimpleNamespace(id=uuid4())
    session = MagicMock()
    title = TitleCatalog(title_id="manual", enabled=True)
    setting = ParticipantTitleSetting(participant_id=participant.id, active_title_id="manual")
    session.get.side_effect = lambda model, key: {ParticipantTitleSetting: setting, TitleCatalog: title, WardrobeGM: WardrobeGM(participant_id=participant.id)}.get(model)
    session.scalar.return_value = None
    assert _active_title(session, participant) is title
