from app.models import TitleCatalog
from app.title_services import _unlock_status, title_payload


def make_title(**overrides: object) -> TitleCatalog:
    values: dict[str, object] = {
        "title_id": "test-title",
        "name": "Test Title",
        "description": "A test title.",
        "family": "classic",
        "display_type": "TEXT",
        "rarity": "COMMON",
        "unlock_method": "LEVEL",
        "unlock_config": {"minimum_level": 10},
        "enabled": True,
        "sort_order": 1,
    }
    values.update(overrides)
    return TitleCatalog(**values)


def test_level_title_unlocks_at_required_level():
    title = make_title()

    assert _unlock_status(title, 9, False) == (False, "Unlocks at level 10.")
    assert _unlock_status(title, 10, False) == (True, None)
    assert _unlock_status(title, 1, True) == (True, None)


def test_quest_and_manual_titles_remain_locked_until_granted():
    quest_title = make_title(unlock_method="QUEST_REWARD", unlock_config={})
    manual_title = make_title(unlock_method="MANUAL_GRANT", unlock_config={})

    assert _unlock_status(quest_title, 99, False)[0] is False
    assert "quest reward" in (_unlock_status(quest_title, 99, False)[1] or "")
    assert _unlock_status(manual_title, 99, False) == (
        False,
        "This title must be granted by an admin.",
    )


def test_title_payload_normalizes_family_for_frontend_filters():
    payload = title_payload(make_title(), unlocked=True, equipped=False)

    assert payload["family"] == "CLASSIC"
    assert payload["unlocked"] is True
    assert payload["equipped"] is False
