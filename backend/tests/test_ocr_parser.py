from datetime import date
from types import SimpleNamespace

from app import ocr
from app.ocr import extract_activity
from app.ocr_services import player_submission_status


def test_extracts_map_and_non_map_strava_activity_text_without_coordinates():
    text = """
    11:06 5G 53
    Run
    Zulkarnain Shiddiq
    November 12, 2026 at 6:19 PM · Gelora, Special Capital Region of Jakarta
    Evening Run
    You reached a 3 week streak!
    Distance 4.06 km
    Avg Pace 7:23 /km
    Moving Time 29:59
    Elevation Gain 3 m
    Garmin Forerunner 265
    """
    result = extract_activity(text, {"overall": 0.94}, today=date(2026, 12, 24))
    extracted = result["extracted"]
    assert extracted["athlete_name"] == "Zulkarnain Shiddiq"
    assert extracted["activity_type"] == "Running"
    assert extracted["activity_title"] == "Evening Run"
    assert extracted["activity_date"] == "2026-11-12"
    assert extracted["activity_start_time"] == "18:19"
    assert extracted["distance_km"] == 4.06
    assert extracted["duration_seconds"] == 29 * 60 + 59
    assert extracted["average_pace_seconds_per_km"] == 7 * 60 + 23
    assert extracted["missing_required_fields"] == []


def test_relative_dates_are_supported_without_guessing_required_metrics():
    result = extract_activity(
        "Running Distance 4.06 km Moving Time 29:59 Today",
        {"overall": 0.9},
        today=date(2026, 12, 24),
    )
    assert result["extracted"]["activity_date"] == "2026-12-24"
    assert result["extracted"]["missing_required_fields"] == []


def test_duplicate_is_visible_as_duplicate_to_player():
    class Row:
        source_kind = "OCR_IMPORT"
        processing_status = "COMPLETED"
        status = "DUPLICATE"
        approval_status = "PENDING"

    assert player_submission_status(Row()) == "DUPLICATE"


def test_pending_review_is_visible_as_submitted_to_player():
    class Row:
        source_kind = "OCR_IMPORT"
        processing_status = "COMPLETED"
        status = "PENDING_REVIEW"

    assert player_submission_status(Row()) == "SUBMITTED"


def test_run_tesseract_accepts_image_bytes_without_a_path(monkeypatch):
    captured = {}

    def fake_run(command, **kwargs):
        captured["command"] = command
        captured.update(kwargs)
        return SimpleNamespace(stdout=b"text\tconf\nRun\t95\n")

    monkeypatch.setattr(ocr.subprocess, "run", fake_run)

    text, confidence = ocr.run_tesseract(b"image-bytes", "tesseract")

    assert text == "Run"
    assert confidence["overall"] == 0.95
    assert captured["command"][1:3] == ["stdin", "stdout"]
    assert captured["input"] == b"image-bytes"
