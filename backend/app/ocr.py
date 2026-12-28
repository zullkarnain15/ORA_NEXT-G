"""Local OCR and generic screenshot extraction for activity imports."""

# ruff: noqa: E501

from __future__ import annotations

import csv
import re
import subprocess
from datetime import date, datetime, timedelta
from io import StringIO
from pathlib import Path
from typing import Any

SUPPORTED_MEDIA_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MONTHS = {
    name.lower(): index
    for index, name in enumerate(
        (
            "January",
            "February",
            "March",
            "April",
            "May",
            "June",
            "July",
            "August",
            "September",
            "October",
            "November",
            "December",
        ),
        1,
    )
}


class OCRExtractionError(ValueError):
    pass


def _u32(value: bytes) -> int:
    return int.from_bytes(value, "big")


def image_info(content: bytes, media_type: str | None) -> tuple[str, int, int]:
    """Validate actual image signatures and return canonical media type and dimensions."""
    if content.startswith(b"\x89PNG\r\n\x1a\n") and len(content) >= 24:
        return "image/png", _u32(content[16:20]), _u32(content[20:24])
    if content.startswith(b"\xff\xd8\xff"):
        index = 2
        while index + 9 < len(content):
            if content[index] != 0xFF:
                index += 1
                continue
            marker = content[index + 1]
            index += 2
            if marker in {0xD8, 0xD9}:
                continue
            if index + 2 > len(content):
                break
            size = int.from_bytes(content[index : index + 2], "big")
            if marker in set(range(0xC0, 0xC4)) | set(range(0xC5, 0xC8)) | set(
                range(0xC9, 0xCC)
            ) | set(range(0xCD, 0xD0)):
                if index + 7 >= len(content):
                    break
                return (
                    "image/jpeg",
                    int.from_bytes(content[index + 5 : index + 7], "big"),
                    int.from_bytes(content[index + 3 : index + 5], "big"),
                )
            index += max(size, 2)
    if content.startswith(b"RIFF") and content[8:12] == b"WEBP":
        if content[12:16] == b"VP8X" and len(content) >= 30:
            width = 1 + int.from_bytes(content[24:27], "little")
            height = 1 + int.from_bytes(content[27:30], "little")
            return "image/webp", width, height
        return "image/webp", 0, 0
    raise OCRExtractionError("Unsupported or invalid image content. Use JPG, PNG, or WebP.")


def validate_upload(
    content: bytes, media_type: str | None, max_bytes: int, max_width: int, max_height: int
) -> tuple[str, int, int]:
    if len(content) > max_bytes:
        raise OCRExtractionError(
            f"Screenshot is too large. Maximum is {max_bytes // (1024 * 1024)} MB."
        )
    detected, width, height = image_info(content, media_type)
    if width and (width > max_width or height > max_height):
        raise OCRExtractionError(
            f"Screenshot resolution is too large. Maximum is {max_width}x{max_height}."
        )
    return detected, width, height


def _parse_tsv(tsv: str) -> tuple[str, dict[str, float]]:
    words: list[str] = []
    confidences: list[float] = []
    rows: list[dict[str, Any]] = []
    for row in csv.DictReader(StringIO(tsv), delimiter="\t"):
        text = (row.get("text") or "").strip()
        if not text:
            continue
        words.append(text)
        try:
            confidence = float(row.get("conf") or -1)
        except ValueError:
            confidence = -1
        if confidence >= 0:
            confidences.append(confidence)
        rows.append(
            {"text": text, "confidence": confidence, "left": row.get("left"), "top": row.get("top")}
        )
    average = sum(confidences) / len(confidences) if confidences else 0.0
    return " ".join(words), {"overall": round(average / 100, 4), "words": rows}


def run_tesseract(source: Path | bytes, command: str = "tesseract") -> tuple[str, dict[str, Any]]:
    input_data = source if isinstance(source, bytes) else None
    source_arg = "stdin" if input_data is not None else str(source)
    try:
        result = subprocess.run(
            [command, source_arg, "stdout", "--oem", "3", "--psm", "11", "tsv"],
            check=True,
            capture_output=True,
            input=input_data,
            timeout=45,
        )
    except FileNotFoundError as exc:
        raise OCRExtractionError(
            "Local OCR engine is not installed. Install Tesseract or configure ORA_OCR_TESSERACT_COMMAND."
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise OCRExtractionError("OCR processing timed out. Try a smaller screenshot.") from exc
    except subprocess.CalledProcessError as exc:
        raise OCRExtractionError("Local OCR engine could not read this screenshot.") from exc
    output = result.stdout.decode("utf-8", errors="replace")
    return _parse_tsv(output)


def _number(value: str) -> float:
    return float(value.replace(",", "."))


def _find_value(text: str, label: str, pattern: str) -> str | None:
    match = re.search(rf"{label}[^\n]{{0,80}}?({pattern})", text, re.IGNORECASE)
    return match.group(1) if match else None


def _parse_duration(text: str) -> int | None:
    value = _find_value(
        text, r"(?:moving\s+time|duration|elapsed\s+time)", r"\d{1,2}:\d{2}(?::\d{2})?"
    )
    if value:
        parts = [int(part) for part in value.split(":")]
        return parts[-1] + parts[-2] * 60 + (parts[-3] * 3600 if len(parts) == 3 else 0)
    value = _find_value(
        text,
        r"(?:moving\s+time|duration|elapsed\s+time)",
        r"\d+\s*h(?:ours?)?\s*\d+\s*m(?:in(?:ute)?s?)?",
    )
    if value:
        hours, minutes = re.findall(r"\d+", value)[:2]
        return int(hours) * 3600 + int(minutes) * 60
    return None


def _parse_date(text: str, now: date | None = None) -> date | None:
    today = now or date.today()
    if re.search(r"\btoday\b", text, re.IGNORECASE):
        return today
    if re.search(r"\byesterday\b", text, re.IGNORECASE):
        return today - timedelta(days=1)
    patterns = (
        r"(\d{1,2})\s+([A-Za-z]+)\s*,?\s*(\d{4})",
        r"([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})",
        r"(\d{4})[-/]([01]?\d)[-/]([0-3]?\d)",
        r"([0-3]?\d)[/-]([01]?\d)[/-](\d{4})",
    )
    for pattern in patterns:
        match = re.search(pattern, text)
        if not match:
            continue
        values = match.groups()
        try:
            if values[0].isalpha():
                month = MONTHS.get(values[0].lower())
                if not month:
                    continue
                return date(int(values[2]), month, int(values[1]))
            if values[1].isalpha():
                month = MONTHS.get(values[1].lower())
                if not month:
                    continue
                return date(int(values[2]), month, int(values[0]))
            if len(values[0]) == 4:
                return date(int(values[0]), int(values[1]), int(values[2]))
            return date(int(values[2]), int(values[1]), int(values[0]))
        except ValueError:
            continue
    return None


def extract_activity(
    text: str, confidence: dict[str, Any] | None = None, *, today: date | None = None
) -> dict[str, Any]:
    normalized = re.sub(r"\s+", " ", text).strip()
    distance = _find_value(text, r"distance", r"\d+(?:[.,]\d+)?\s*(?:km|mi)")
    duration = _parse_duration(text)
    pace = _find_value(
        text, r"(?:average\s+pace|avg\.?\s*pace|pace)", r"\d{1,2}:\d{2}\s*/?\s*(?:km|mi)?"
    )
    activity_date = _parse_date(text, today)
    date_marker = re.search(
        r"(?:November|December|January|February|March|April|May|June|July|August|September|October|Today|Yesterday)",
        text,
        re.IGNORECASE,
    )
    time_text = text[date_marker.end() :] if date_marker else text
    time_match = re.search(
        r"\b(\d{1,2}:\d{2})\s*(AM|PM|WIB)?\b", time_text, re.IGNORECASE
    )
    name_match = None
    if date_marker:
        for candidate in reversed(text[: date_marker.start()].splitlines()[-4:]):
            candidate = candidate.strip()
            if re.fullmatch(
                r"[A-Z][A-Za-z]+(?:[ \t]+[A-Z][A-Za-z]+){1,4}", candidate
            ):
                name_match = re.match(r"(.*)", candidate)
                break
        if name_match is None:
            prefix_tokens = re.findall(r"[A-Za-z]+", text[: date_marker.start()][-80:])
            for length in (2, 3, 4):
                candidate = prefix_tokens[-length:]
                if len(candidate) == length and all(
                    len(word) > 1 and word[0].isupper() and word[1:].islower()
                    for word in candidate
                ):
                    name_match = re.match(r"(.*)", " ".join(candidate))
                    break
    title_matches = re.findall(r"\b([A-Z][A-Za-z]+\s+Run)\b", text)
    title_match = re.match(r"(.*)", title_matches[-1]) if title_matches else None
    extracted: dict[str, Any] = {
        "activity_type": "Running"
        if re.search(r"\b(?:run|running)\b", text, re.IGNORECASE)
        else None,
        "activity_date": activity_date.isoformat() if activity_date else None,
        "activity_start_time": (
            datetime.strptime(
                f"{time_match.group(1)} {time_match.group(2)}", "%I:%M %p"
            ).strftime("%H:%M")
            if time_match and time_match.group(2) and time_match.group(2).upper() in {"AM", "PM"}
            else time_match.group(1) if time_match else None
        ),
        "athlete_name": name_match.group(1).strip() if name_match else None,
        "activity_title": title_match.group(1).strip() if title_match else None,
        "distance_km": None,
        "duration_seconds": duration,
        "average_pace_seconds_per_km": None,
        "source_platform": "Strava" if re.search(r"\bstrava\b", text, re.IGNORECASE) else None,
    }
    if distance:
        number, unit = re.match(r"([\d.,]+)\s*(km|mi)", distance, re.IGNORECASE).groups()
        extracted["distance_km"] = round(
            _number(number) * (1.609344 if unit.lower() == "mi" else 1), 3
        )
    if pace:
        minutes, seconds = [int(value) for value in re.findall(r"\d+", pace)[:2]]
        extracted["average_pace_seconds_per_km"] = minutes * 60 + seconds
    if (
        extracted["average_pace_seconds_per_km"] is None
        and extracted["duration_seconds"]
        and extracted["distance_km"]
    ):
        extracted["average_pace_seconds_per_km"] = round(
            extracted["duration_seconds"] / extracted["distance_km"], 2
        )
    required = ("activity_type", "activity_date", "distance_km", "duration_seconds")
    missing = [field for field in required if extracted.get(field) in (None, "")]
    overall = float((confidence or {}).get("overall", 0))
    extracted["missing_required_fields"] = missing
    extracted["confidence_threshold_met"] = overall >= 0.72
    return {
        "normalized_text": normalized,
        "extracted": extracted,
        "confidence": confidence or {"overall": 0},
    }
