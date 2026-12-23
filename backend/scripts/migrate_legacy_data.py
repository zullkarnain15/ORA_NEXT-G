"""Validate, preview, and controlled-apply an approved ORA legacy export.

This utility never discovers credentials or reads environment files.  The source
must be an owner-provided .xlsx workbook or a private directory of CSV tabs.
Reports contain counts and error codes only; keep the source, quarantine, and
approval files outside Git.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import sys
import zipfile
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from xml.etree import ElementTree
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.database import get_engine, session_factory  # noqa: E402
from app.models import (  # noqa: E402
    Activity,
    AttendanceRecord,
    AttendanceRewardRule,
    Configuration,
    Division,
    Event,
    Guild,
    Level,
    MigrationBatch,
    MigrationException,
    Participant,
    ParticipantCredential,
    ParticipantMembership,
    Quest,
    QuestClaim,
    ReconciliationResult,
    RewardTransaction,
    StravaAthlete,
    StravaAthleteMapping,
    StravaPendingActivity,
    XPBalance,
    XPLedger,
)
from app.security import hash_pin, hash_qr_token  # noqa: E402

JAKARTA = ZoneInfo("Asia/Jakarta")
MIGRATION_NAMESPACE = "sprint-11-legacy"
APPROVAL_MARKER = "APPROVED_SPRINT_11_MIGRATION"

SHEETS: dict[str, tuple[str, ...]] = {
    "Guild_Master": ("GuildId", "GuildName", "DisplayName", "Status", "SortOrder"),
    "Config": ("Config_Key", "Config_Value", "Data_Type", "Active"),
    "Level_Master": ("Level", "Level_Name", "Required_Total_XP", "Active"),
    "Quest_Master": (
        "Quest_ID",
        "Quest_Name",
        "Quest_Type",
        "Target_Value",
        "Unit",
        "Reward_XP",
        "Period_Type",
        "Active",
    ),
    "Participants": ("NIK", "Nickname", "Division_Guild", "Status"),
    "Activities": (
        "ActivityId",
        "NIK",
        "StartTime",
        "EndTime",
        "DurationSec",
        "DistanceKm",
        "Status",
        "Source",
    ),
    "User_Stats": (
        "NIK",
        "TotalActivities",
        "TotalDistanceKm",
        "TotalDurationSec",
        "TotalXP",
        "CurrentLevel",
    ),
    "Quest_Claims": ("ClaimId", "NIK", "QuestId", "RewardXP", "Status", "ClaimedAt"),
    "Attendance_Event_Master": ("EventId", "EventName", "EventDate", "StartTime", "EndTime"),
    "Attendance_Reward_Master": ("RewardType", "Milestone", "XP", "Status"),
    "Attendance_Records": ("AttendanceId", "EventId", "NIK", "CheckInAt", "Status"),
    "Strava_Athlete_Map": ("AthleteId", "NIK"),
}
OPTIONAL_SHEETS = {"Shortcut_Icloud"}


def key(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.strip().lower())


def text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def bool_value(value: Any, default: bool = True) -> bool:
    value = text(value).lower()
    if not value:
        return default
    return value in {"1", "true", "yes", "y", "active", "valid", "claimed", "scheduled"}


def decimal_value(value: Any) -> float | None:
    value = text(value).replace(",", ".")
    return float(value) if value else None


def int_value(value: Any) -> int | None:
    value = text(value)
    return int(float(value)) if value else None


def parse_time(value: str) -> datetime | None:
    value = text(value)
    if not value:
        return None
    try:
        serial = float(value)
        if 0 <= serial < 100000:
            return (datetime(1899, 12, 30, tzinfo=JAKARTA) + timedelta(days=serial)).astimezone(UTC)
    except ValueError:
        pass
    candidates = (value, value.replace("Z", "+00:00"))
    for candidate in candidates:
        try:
            parsed = datetime.fromisoformat(candidate)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=JAKARTA)
            return parsed.astimezone(UTC)
        except ValueError:
            pass
    for fmt in (
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%Y %H:%M",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d",
        "%H:%M:%S",
        "%H:%M",
    ):
        try:
            return datetime.strptime(value, fmt).replace(tzinfo=JAKARTA).astimezone(UTC)
        except ValueError:
            pass
    return None


def event_time(row: dict[str, str], field: str) -> datetime | None:
    parsed = parse_time(row.get(field, ""))
    if parsed and text(row.get("EventDate")) not in {"", text(row.get(field))}:
        event_date = parse_time(row.get("EventDate", ""))
        if event_date and parsed.year in {1899, 1900}:
            local_date = event_date.astimezone(JAKARTA).date()
            local_time = parsed.astimezone(JAKARTA).time()
            return datetime.combine(local_date, local_time, tzinfo=JAKARTA).astimezone(UTC)
    if parsed and ("T" in text(row.get(field)) or "+" in text(row.get(field))):
        return parsed
    event_date = text(row.get("EventDate"))
    raw_time = text(row.get(field))
    return parse_time(f"{event_date}T{raw_time}") if event_date and raw_time else None


def synthetic_nik(value: str) -> bool:
    return bool(re.match(r"^(synthetic|uat|test)[-_]", value.strip(), re.IGNORECASE))


def deterministic_uuid(entity: str, source_key: str):
    from uuid import NAMESPACE_URL, uuid5

    return uuid5(NAMESPACE_URL, f"ora-next-g:{MIGRATION_NAMESPACE}:{entity}:{source_key}")


def fingerprint(source: Path) -> str:
    digest = hashlib.sha256()
    paths = [source] if source.is_file() else sorted(source.glob("*.csv"))
    for path in paths:
        digest.update(path.name.encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()


def col_number(reference: str) -> int:
    value = re.sub(r"[^A-Z]", "", reference.upper())
    result = 0
    for char in value:
        result = result * 26 + ord(char) - 64
    return result - 1


def read_xlsx(source: Path) -> dict[str, list[dict[str, str]]]:
    namespace = {
        "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
        "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    }
    rel_namespace = {"r": "http://schemas.openxmlformats.org/package/2006/relationships"}
    with zipfile.ZipFile(source) as archive:
        shared = []
        if "xl/sharedStrings.xml" in archive.namelist():
            root = ElementTree.fromstring(archive.read("xl/sharedStrings.xml"))
            shared = ["".join(node.itertext()) for node in root.findall("m:si", namespace)]
        workbook = ElementTree.fromstring(archive.read("xl/workbook.xml"))
        relationships = ElementTree.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        targets = {
            relation.attrib["Id"]: relation.attrib["Target"]
            for relation in relationships.findall("r:Relationship", rel_namespace)
        }
        result: dict[str, list[dict[str, str]]] = {}
        for sheet in workbook.findall("m:sheets/m:sheet", namespace):
            name = sheet.attrib["name"]
            target = targets[
                sheet.attrib[
                    "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
                ]
            ]
            path = target if target.startswith("xl/") else f"xl/{target}"
            root = ElementTree.fromstring(archive.read(path))
            rows: list[dict[str, str]] = []
            for row in root.findall(".//m:sheetData/m:row", namespace):
                values: dict[int, str] = {}
                for cell in row.findall("m:c", namespace):
                    value = cell.find("m:v", namespace)
                    raw = "" if value is None else value.text or ""
                    if cell.attrib.get("t") == "s" and raw:
                        raw = shared[int(raw)]
                    inline = cell.find("m:is", namespace)
                    if inline is not None:
                        raw = "".join(inline.itertext())
                    values[col_number(cell.attrib.get("r", "A1"))] = raw
                if values:
                    rows.append({str(index): value for index, value in values.items()})
            if not rows:
                result[name] = []
                continue
            headers = rows[0]
            converted = [
                {
                    headers.get(str(index), ""): value
                    for index, value in row.items()
                    if headers.get(str(index))
                }
                for row in rows[1:]
            ]
            result[name] = [row for row in converted if any(text(value) for value in row.values())]
    return result


def read_csv_directory(source: Path) -> dict[str, list[dict[str, str]]]:
    result = {}
    for path in source.glob("*.csv"):
        with path.open(newline="", encoding="utf-8-sig") as handle:
            result[path.stem] = list(csv.DictReader(handle))
    return result


def read_source(source: Path) -> dict[str, list[dict[str, str]]]:
    if source.is_file() and source.suffix.lower() == ".xlsx":
        return read_xlsx(source)
    if source.is_dir():
        return read_csv_directory(source)
    raise ValueError("Source must be an .xlsx workbook or a directory of CSV tabs.")


@dataclass
class Validation:
    source_fingerprint: str
    source: dict[str, list[dict[str, str]]]
    source_snapshot_date: str = "NOT PROVIDED"
    export_cutoff: str = "NOT PROVIDED"
    counts: dict[str, int] = field(default_factory=dict)
    quarantine: Counter[str] = field(default_factory=Counter)
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    apply_result: dict[str, Any] | None = None

    def reject(self, code: str, fatal: bool = False) -> None:
        self.quarantine[code] += 1
        if fatal:
            self.errors.append(code)


def canonical_rows(
    source: dict[str, list[dict[str, str]]], report: Validation
) -> dict[str, list[dict[str, str]]]:
    available = {key(name): name for name in source}
    canonical: dict[str, list[dict[str, str]]] = {}
    for sheet, required in SHEETS.items():
        actual = available.get(key(sheet))
        if not actual:
            report.errors.append(f"MISSING_SHEET:{sheet}")
            continue
        rows = source[actual]
        headers = {key(header): header for header in (rows[0].keys() if rows else [])}
        missing = [column for column in required if key(column) not in headers]
        if missing:
            report.errors.append(f"MISSING_COLUMNS:{sheet}:{len(missing)}")
            continue
        canonical[sheet] = [
            {
                column: row.get(headers[key(column)], "")
                for column in set(required) | set(row.keys())
            }
            for row in rows
        ]
        report.counts[sheet] = len(rows)
    return canonical


def duplicate_check(
    rows: list[dict[str, str]], field_name: str, report: Validation, code: str
) -> None:
    seen: set[str] = set()
    for row in rows:
        value = text(row.get(field_name))
        if value and value in seen:
            report.reject(code)
        seen.add(value)


def validate_source(source: Path) -> Validation:
    raw = read_source(source)
    report = Validation(fingerprint(source), raw)
    rows = canonical_rows(raw, report)
    report.source = rows
    participants = rows.get("Participants", [])
    participant_niks = {text(row.get("NIK")) for row in participants if text(row.get("NIK"))}
    duplicate_check(participants, "NIK", report, "DUPLICATE_NIK")
    duplicate_check(rows.get("Guild_Master", []), "GuildId", report, "DUPLICATE_GUILD_ID")
    duplicate_check(rows.get("Config", []), "Config_Key", report, "DUPLICATE_CONFIG_KEY")
    for row in participants:
        if not text(row.get("NIK")):
            report.reject("MISSING_NIK")
        if not text(row.get("Division_Guild")):
            report.reject("MISSING_GUILD_ASSIGNMENT")

    levels = rows.get("Level_Master", [])
    thresholds: set[int] = set()
    for row in levels:
        level = int_value(row.get("Level"))
        threshold = int_value(row.get("Required_Total_XP"))
        if level is None or threshold is None or level < 1 or threshold < 0:
            report.reject("INVALID_LEVEL")
        elif threshold in thresholds:
            report.reject("DUPLICATE_LEVEL_THRESHOLD")
        thresholds.add(threshold)
    activities = rows.get("Activities", [])
    duplicate_check(activities, "ActivityId", report, "DUPLICATE_ACTIVITY_ID")
    for row in activities:
        if not text(row.get("NIK")) or text(row.get("NIK")) not in participant_niks:
            report.reject("ORPHAN_ACTIVITY_PARTICIPANT")
        if not text(row.get("ActivityId")):
            report.reject("MISSING_ACTIVITY_ID")
        if parse_time(row.get("StartTime", "")) is None:
            report.reject("INVALID_ACTIVITY_DATE")
        duration = int_value(row.get("DurationSec"))
        distance = decimal_value(row.get("DistanceKm"))
        if duration is None or duration <= 0:
            report.reject("INVALID_ACTIVITY_DURATION")
        if distance is None or distance <= 0:
            report.reject("INVALID_ACTIVITY_DISTANCE")
        if key(row.get("Source", "")) not in {"strava", "android", "gps", "offline", "manual"}:
            report.reject("UNKNOWN_ACTIVITY_SOURCE")

    quests = rows.get("Quest_Master", [])
    quest_ids = {text(row.get("Quest_ID")) for row in quests if text(row.get("Quest_ID"))}
    duplicate_check(quests, "Quest_ID", report, "DUPLICATE_QUEST_ID")
    claims = rows.get("Quest_Claims", [])
    duplicate_check(claims, "ClaimId", report, "DUPLICATE_CLAIM_ID")
    for row in claims:
        if text(row.get("NIK")) not in participant_niks:
            report.reject("ORPHAN_QUEST_CLAIM_PARTICIPANT")
        if text(row.get("QuestId")) not in quest_ids:
            report.reject("ORPHAN_QUEST_CLAIM_QUEST")
        if parse_time(row.get("ClaimedAt", "")) is None:
            report.reject("INVALID_QUEST_CLAIM_DATE")
        if (int_value(row.get("RewardXP")) or 0) < 0:
            report.reject("INVALID_QUEST_CLAIM_XP")
    events = rows.get("Attendance_Event_Master", [])
    event_ids = {text(row.get("EventId")) for row in events if text(row.get("EventId"))}
    duplicate_check(events, "EventId", report, "DUPLICATE_EVENT_ID")
    for row in events:
        if (
            not text(row.get("EventId"))
            or not event_time(row, "StartTime")
            or not event_time(row, "EndTime")
        ):
            report.reject("INVALID_EVENT_DATE")
    attendance_keys: set[tuple[str, str]] = set()
    for row in rows.get("Attendance_Records", []):
        pair = (text(row.get("EventId")), text(row.get("NIK")))
        if pair in attendance_keys:
            report.reject("DUPLICATE_ATTENDANCE")
        attendance_keys.add(pair)
        if pair[0] not in event_ids:
            report.reject("ORPHAN_ATTENDANCE_EVENT")
        if pair[1] not in participant_niks:
            report.reject("ORPHAN_ATTENDANCE_PARTICIPANT")
        if parse_time(row.get("CheckInAt", "")) is None:
            report.reject("INVALID_ATTENDANCE_DATE")
    duplicate_check(
        rows.get("Strava_Athlete_Map", []), "AthleteId", report, "DUPLICATE_STRAVA_ATHLETE_ID"
    )
    for row in rows.get("Strava_Athlete_Map", []):
        if text(row.get("NIK")) not in participant_niks:
            report.reject("ORPHAN_STRAVA_MAPPING_PARTICIPANT")
    for row in rows.get("Attendance_Reward_Master", []):
        if (int_value(row.get("Milestone")) or -1) < 0 or (int_value(row.get("XP")) or -1) < 0:
            report.reject("INVALID_ATTENDANCE_REWARD")
    for row in rows.get("User_Stats", []):
        if any(
            (decimal_value(row.get(field)) or -1) < 0
            for field in ("TotalActivities", "TotalDistanceKm", "TotalDurationSec", "TotalXP")
        ):
            report.reject("INVALID_USER_STATS_VALUE")
    return report


def sanitized_report(report: Validation) -> dict[str, Any]:
    return {
        "source_fingerprint": report.source_fingerprint,
        "source_snapshot_date": report.source_snapshot_date,
        "export_cutoff": report.export_cutoff,
        "record_counts": report.counts,
        "quarantine_counts": dict(sorted(report.quarantine.items())),
        "unresolved_discrepancy_count": sum(report.quarantine.values()),
        "fatal_errors": sorted(set(report.errors)),
        "warnings": sorted(set(report.warnings)),
        "migration_result": report.apply_result,
        "credential_compatibility": (
            "scrypt hashes created from owner-authorized PIN cells; plaintext is not persisted"
            if report.apply_result
            else "NOT VERIFIED; legacy PIN representation requires owner-approved export review"
        ),
        "migration_status": report.apply_result.get("status", "APPLIED")
        if report.apply_result
        else ("BLOCKED" if report.errors or report.quarantine else "VALIDATED_DRY_RUN"),
    }


def write_report(path: Path, report: Validation) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(sanitized_report(report), indent=2) + "\n", encoding="utf-8")


def approved(approval_file: Path) -> bool:
    return APPROVAL_MARKER in approval_file.read_text(encoding="utf-8")


def quarantine_approved(approval_file: Path) -> bool:
    return "APPROVED_SPRINT_11_QUARANTINE" in approval_file.read_text(encoding="utf-8")


def record_migration_exception(
    session: Any,
    batch_id: Any,
    source_entity: str,
    source_key: str,
    reason: str,
    status: str,
    details: dict[str, Any],
) -> None:
    migration_exception = session.scalar(
        __import__("sqlalchemy")
        .select(MigrationException)
        .where(
            MigrationException.batch_id == batch_id,
            MigrationException.source_entity == source_entity,
            MigrationException.source_key == source_key,
        )
    )
    if migration_exception is None:
        session.add(
            MigrationException(
                id=deterministic_uuid(
                    "migration-exception", f"{batch_id}:{source_entity}:{source_key}"
                ),
                batch_id=batch_id,
                source_entity=source_entity,
                source_key=source_key,
                reason=reason,
                status=status,
                details=details,
            )
        )
    else:
        migration_exception.reason = reason
        migration_exception.status = status
        migration_exception.details = details


def record_reconciliation(
    session: Any,
    batch_id: Any,
    entity_type: str,
    metric_name: str,
    expected: float | int,
    actual: float | int,
    status_override: str | None = None,
) -> str:
    difference = float(actual) - float(expected)
    status = status_override or ("MATCH" if abs(difference) < 0.0005 else "MISMATCH")
    reconciliation = session.scalar(
        __import__("sqlalchemy")
        .select(ReconciliationResult)
        .where(
            ReconciliationResult.batch_id == batch_id,
            ReconciliationResult.entity_type == entity_type,
            ReconciliationResult.metric_name == metric_name,
        )
    )
    values = {
        "expected_value": expected,
        "actual_value": actual,
        "difference_value": difference,
        "status": status,
    }
    if reconciliation is None:
        session.add(
            ReconciliationResult(
                id=deterministic_uuid("reconciliation", f"{batch_id}:{entity_type}:{metric_name}"),
                batch_id=batch_id,
                entity_type=entity_type,
                metric_name=metric_name,
                **values,
            )
        )
    else:
        for field_name, value in values.items():
            setattr(reconciliation, field_name, value)
    return status


def controlled_apply(
    report: Validation, target_url: str, approval_file: Path, allow_plaintext_pin: bool
) -> dict[str, Any]:
    """Apply only a fully validated, explicitly approved snapshot transactionally.

    Historical activities and claims are inserted without invoking gameplay
    reward services. User_Stats becomes a traceable opening XP balance so a
    replay cannot award historical XP twice.
    """
    if not approved(approval_file):
        raise RuntimeError("Apply refused: approval marker is missing.")
    if report.errors:
        raise RuntimeError("Apply refused: source has fatal validation errors.")
    if report.quarantine and not quarantine_approved(approval_file):
        raise RuntimeError("Apply refused: explicit quarantine approval marker is missing.")
    participants = report.source.get("Participants", [])
    if any(text(row.get("PIN")) for row in participants) and not allow_plaintext_pin:
        raise RuntimeError(
            "Apply refused: use --allow-plaintext-pin only after credential approval."
        )
    engine = get_engine(target_url, pool_size=2, max_overflow=1, pool_timeout=5, connect_timeout=5)
    rows = report.source
    inserted = Counter()
    pending_mapping = Counter()
    quarantined = Counter()
    batch = report.source_fingerprint[:24]
    with session_factory(engine)() as session, session.begin():
        batch_key = f"{MIGRATION_NAMESPACE}:{report.source_fingerprint}"
        migration_batch = session.scalar(
            __import__("sqlalchemy")
            .select(MigrationBatch)
            .where(MigrationBatch.batch_key == batch_key)
        )
        if migration_batch is None:
            migration_batch = MigrationBatch(
                id=deterministic_uuid("migration-batch", batch_key),
                source_system="legacy_google_sheet",
                source_version="SPRINT_11",
                batch_key=batch_key,
                schema_fingerprint=report.source_fingerprint,
                checksum=report.source_fingerprint,
                status="APPLYING",
            )
            session.add(migration_batch)
        else:
            migration_batch.status = "APPLYING"
        session.flush()
        batch_id = migration_batch.id
        before_balances = session.scalars(__import__("sqlalchemy").select(XPBalance)).all()
        before_activities = session.scalars(__import__("sqlalchemy").select(Activity)).all()
        before_totals = {
            "xp": sum(float(row.total_xp) for row in before_balances),
            "activities": len(before_activities),
            "distance_km": sum(float(row.distance_km) for row in before_activities),
        }
        guild_by_name: dict[str, Guild] = {}
        for row in rows.get("Guild_Master", []):
            legacy_id = text(row.get("GuildId"))
            guild = session.scalar(
                __import__("sqlalchemy").select(Guild).where(Guild.legacy_id == legacy_id)
            )
            if guild is None:
                guild = Guild(
                    id=deterministic_uuid("guild", legacy_id),
                    legacy_id=legacy_id,
                    name=text(row.get("GuildName")),
                    display_name=text(row.get("DisplayName")) or text(row.get("GuildName")),
                    status=text(row.get("Status")) or "active",
                    sort_order=int_value(row.get("SortOrder")) or 0,
                )
                session.add(guild)
                inserted["guilds"] += 1
            guild_by_name[key(guild.name)] = guild
            guild_by_name[key(guild.display_name or guild.name)] = guild
        session.flush()
        for row in rows.get("Level_Master", []):
            level_number = int_value(row.get("Level"))
            level = session.get(Level, level_number)
            if level is None:
                level = Level(
                    level=level_number,
                    name=text(row.get("Level_Name")),
                    required_total_xp=int_value(row.get("Required_Total_XP")) or 0,
                    active=bool_value(row.get("Active")),
                )
                session.add(level)
                inserted["levels"] += 1
            else:
                level.name = text(row.get("Level_Name"))
                level.required_total_xp = int_value(row.get("Required_Total_XP")) or 0
                level.active = bool_value(row.get("Active"))
        for row in rows.get("Config", []):
            config_key = text(row.get("Config_Key"))
            config = session.scalar(
                __import__("sqlalchemy")
                .select(Configuration)
                .where(Configuration.config_key == config_key, Configuration.version == 1)
            )
            if config is None:
                config = Configuration(
                    id=deterministic_uuid("config", config_key),
                    config_key=config_key,
                    config_value=text(row.get("Config_Value")),
                    data_type=text(row.get("Data_Type")) or "string",
                    active=bool_value(row.get("Active")),
                    version=1,
                )
                session.add(config)
                inserted["configurations"] += 1
            else:
                config.config_value = text(row.get("Config_Value"))
                config.data_type = text(row.get("Data_Type")) or config.data_type
                config.active = bool_value(row.get("Active"))
        quests_by_id: dict[str, Quest] = {}
        for row in rows.get("Quest_Master", []):
            legacy_id = text(row.get("Quest_ID"))
            quest = session.scalar(
                __import__("sqlalchemy").select(Quest).where(Quest.legacy_id == legacy_id)
            )
            starts_at = parse_time(row.get("Start_Date", ""))
            ends_at = parse_time(row.get("End_Date", ""))
            if quest is None:
                quest = Quest(
                    id=deterministic_uuid("quest", legacy_id),
                    legacy_id=legacy_id,
                    name=text(row.get("Quest_Name")),
                    quest_type=text(row.get("Quest_Type")),
                    target_value=decimal_value(row.get("Target_Value")) or 0,
                    unit=text(row.get("Unit")) or "km",
                    reward_xp=int_value(row.get("Reward_XP")) or 0,
                    period_type=text(row.get("Period_Type")) or "daily",
                    starts_at=starts_at,
                    ends_at=ends_at,
                    active=bool_value(row.get("Active")),
                )
                session.add(quest)
                inserted["quests"] += 1
            else:
                quest.name = text(row.get("Quest_Name"))
                quest.quest_type = text(row.get("Quest_Type"))
                quest.target_value = decimal_value(row.get("Target_Value")) or 0
                quest.unit = text(row.get("Unit")) or quest.unit
                quest.reward_xp = int_value(row.get("Reward_XP")) or 0
                quest.period_type = text(row.get("Period_Type")) or quest.period_type
                quest.starts_at, quest.ends_at, quest.active = (
                    starts_at,
                    ends_at,
                    bool_value(row.get("Active")),
                )
            quests_by_id[legacy_id] = quest
        events_by_id: dict[str, Event] = {}
        for row in rows.get("Attendance_Event_Master", []):
            legacy_id = text(row.get("EventId"))
            event = session.scalar(
                __import__("sqlalchemy").select(Event).where(Event.legacy_event_id == legacy_id)
            )
            starts_at = event_time(row, "StartTime")
            ends_at = event_time(row, "EndTime")
            if event is None:
                event = Event(
                    id=deterministic_uuid("event", legacy_id),
                    legacy_event_id=legacy_id,
                    name=text(row.get("EventName")),
                    starts_at=starts_at,
                    ends_at=ends_at,
                    qr_token_hash=hash_qr_token(text(row.get("QRToken")))
                    if text(row.get("QRToken"))
                    else None,
                    status=text(row.get("Status")) or "scheduled",
                    count_for_streak=bool_value(row.get("CountForStreak")),
                )
                session.add(event)
                inserted["events"] += 1
            else:
                event.name = text(row.get("EventName")) or event.name
                event.starts_at, event.ends_at = starts_at, ends_at
                event.status = text(row.get("Status")) or event.status
                event.count_for_streak = bool_value(row.get("CountForStreak"))
            events_by_id[legacy_id] = event
        for row in rows.get("Attendance_Reward_Master", []):
            reward_type = text(row.get("RewardType")).upper()
            milestone = int_value(row.get("Milestone")) or 0
            rule = session.scalar(
                __import__("sqlalchemy")
                .select(AttendanceRewardRule)
                .where(
                    AttendanceRewardRule.event_id.is_(None),
                    AttendanceRewardRule.reward_type == reward_type,
                    AttendanceRewardRule.milestone == milestone,
                )
            )
            if rule is None:
                session.add(
                    AttendanceRewardRule(
                        id=deterministic_uuid("attendance-rule", f"{reward_type}:{milestone}"),
                        reward_type=reward_type,
                        milestone=milestone,
                        xp_delta=int_value(row.get("XP")) or 0,
                        status=text(row.get("Status")) or "active",
                    )
                )
                inserted["attendance_rules"] += 1
        participants_by_nik: dict[str, Participant] = {}
        for row in participants:
            nik = text(row.get("NIK"))
            participant = session.scalar(
                __import__("sqlalchemy").select(Participant).where(Participant.nik == nik)
            )
            if (
                participant is not None
                and synthetic_nik(participant.nik)
                and not synthetic_nik(nik)
            ):
                raise RuntimeError(
                    "SYNTHETIC_PARTICIPANT_CONFLICT: source identity was not merged."
                )
            if participant is None:
                participant = Participant(
                    id=deterministic_uuid("participant", nik),
                    public_id=deterministic_uuid("public", nik),
                    nik=nik,
                    nickname=text(row.get("Nickname")) or None,
                    status=text(row.get("Status")) or "active",
                )
                session.add(participant)
                inserted["participants"] += 1
            else:
                participant.nickname = text(row.get("Nickname")) or participant.nickname
                participant.status = text(row.get("Status")) or participant.status
            participants_by_nik[nik] = participant
            pin = text(row.get("PIN"))
            if pin and allow_plaintext_pin:
                credential = session.scalar(
                    __import__("sqlalchemy")
                    .select(ParticipantCredential)
                    .where(ParticipantCredential.participant_id == participant.id)
                )
                if credential is None:
                    session.add(
                        ParticipantCredential(
                            participant_id=participant.id,
                            credential_hash=hash_pin(pin),
                            algorithm="scrypt",
                        )
                    )
        session.flush()
        for row in participants:
            participant = participants_by_nik[text(row.get("NIK"))]
            guild = guild_by_name.get(key(row.get("Division_Guild", "")))
            if guild is None:
                continue
            division_code = f"LEGACY-{guild.legacy_id or guild.id}"
            division = session.scalar(
                __import__("sqlalchemy").select(Division).where(Division.code == division_code)
            )
            if division is None:
                division = Division(
                    id=deterministic_uuid("division", division_code),
                    code=division_code[:48],
                    name=guild.display_name or guild.name,
                    active=True,
                )
                session.add(division)
                session.flush()
            existing = session.scalar(
                __import__("sqlalchemy")
                .select(ParticipantMembership)
                .where(
                    ParticipantMembership.participant_id == participant.id,
                    ParticipantMembership.guild_id == guild.id,
                    ParticipantMembership.current.is_(True),
                )
            )
            if existing is None:
                session.add(
                    ParticipantMembership(
                        id=deterministic_uuid("membership", text(row.get("NIK"))),
                        participant_id=participant.id,
                        division_id=division.id,
                        guild_id=guild.id,
                        valid_from=parse_time(row.get("Created_At", "")) or datetime.now(UTC),
                        current=True,
                    )
                )
                inserted["memberships"] += 1
        for row in rows.get("Activities", []):
            source_id = text(row.get("ActivityId"))
            participant = participants_by_nik.get(text(row.get("NIK")))
            source_system = {
                "strava": "strava_sync",
                "android": "gps",
            }.get(key(row.get("Source", "legacy")), key(row.get("Source", "legacy")) or "legacy")
            if participant is None or source_system not in {"strava_sync", "gps"}:
                source_reference = text(row.get("SourceRef"))
                if source_system == "strava_sync" and source_reference and source_id:
                    pending_identity = f"legacy-ref:{source_reference}"
                    payload = {
                        field_name: text(value) for field_name, value in row.items() if text(value)
                    }
                    payload.update(
                        {
                            "migration_batch": batch,
                            "athlete_identity_type": "legacy_source_reference",
                            "athlete_identity": source_reference,
                        }
                    )
                    pending = session.scalar(
                        __import__("sqlalchemy")
                        .select(StravaPendingActivity)
                        .where(StravaPendingActivity.activity_id == source_id)
                    )
                    if pending is None:
                        session.add(
                            StravaPendingActivity(
                                id=deterministic_uuid("pending-activity", source_id),
                                activity_id=source_id,
                                athlete_id=pending_identity,
                                payload=payload,
                                status="PENDING_MAPPING",
                            )
                        )
                        pending_mapping["activities"] += 1
                    elif pending.status == "PENDING_MAPPING":
                        pending.athlete_id = pending_identity
                        pending.payload = payload
                    continue
                reason = (
                    "UNKNOWN_ACTIVITY_SOURCE"
                    if source_system not in {"strava_sync", "gps"}
                    else "ACTIVITY_SOURCE_REFERENCE_UNRESOLVED"
                )
                record_migration_exception(
                    session,
                    batch_id,
                    "Activities",
                    source_id or f"row-{len(quarantined) + 1}",
                    reason,
                    "QUARANTINED",
                    {"source": text(row.get("Source")), "source_reference": source_reference},
                )
                quarantined["activities"] += 1
                continue
            activity = session.scalar(
                __import__("sqlalchemy")
                .select(Activity)
                .where(
                    Activity.source_system == source_system,
                    Activity.source_activity_id == source_id,
                )
            )
            if activity is None:
                started = parse_time(row.get("StartTime", ""))
                ended = parse_time(row.get("EndTime", "")) or started
                duration = int_value(row.get("DurationSec")) or 0
                distance = decimal_value(row.get("DistanceKm")) or 0
                activity_status = {
                    "completed": "accepted",
                    "valid": "accepted",
                }.get(
                    key(row.get("Status", "accepted")),
                    key(row.get("Status", "accepted")) or "accepted",
                )
                activity = Activity(
                    id=deterministic_uuid("activity", f"{source_system}:{source_id}"),
                    participant_id=participant.id,
                    source_system=source_system,
                    source_activity_id=source_id,
                    idempotency_key=f"legacy:{batch}:{source_id}",
                    started_at=started,
                    ended_at=ended,
                    duration_seconds=duration,
                    distance_km=distance,
                    avg_pace_seconds_per_km=duration / distance if distance else None,
                    status=activity_status,
                    source_athlete_id=text(row.get("stravaAthleteId")) or None,
                    device_time=parse_time(row.get("DeviceTime", "")),
                    source_url=text(row.get("SourceUrl")) or None,
                )
                session.add(activity)
                inserted["activities"] += 1
        for row in rows.get("Strava_Athlete_Map", []):
            athlete_id = text(row.get("AthleteId"))
            participant = participants_by_nik.get(text(row.get("NIK")))
            directory = session.scalar(
                __import__("sqlalchemy")
                .select(StravaAthlete)
                .where(StravaAthlete.athlete_id == athlete_id)
            )
            if directory is None:
                session.add(
                    StravaAthlete(
                        id=deterministic_uuid("athlete", athlete_id),
                        athlete_id=athlete_id,
                        athlete_name=text(row.get("AthleteName")) or None,
                    )
                )
                inserted["athlete_directory"] += 1
            elif text(row.get("AthleteName")):
                directory.athlete_name = text(row.get("AthleteName"))
            if participant is None:
                pending_mapping["strava_unmapped"] += 1
                continue
            mapping = session.scalar(
                __import__("sqlalchemy")
                .select(StravaAthleteMapping)
                .where(StravaAthleteMapping.athlete_id == athlete_id)
            )
            if mapping is None:
                session.add(
                    StravaAthleteMapping(
                        id=deterministic_uuid("mapping", athlete_id),
                        athlete_id=athlete_id,
                        participant_id=participant.id,
                        mapped_by="sprint-11-migration",
                    )
                )
                inserted["strava_mappings"] += 1
        session.flush()
        for row in rows.get("Quest_Claims", []):
            claim_id = text(row.get("ClaimId"))
            participant = participants_by_nik[text(row.get("NIK"))]
            quest = quests_by_id[text(row.get("QuestId"))]
            claim_uuid = deterministic_uuid("quest-claim", claim_id)
            claim = session.get(QuestClaim, claim_uuid)
            claimed_at = parse_time(row.get("ClaimedAt", ""))
            if claim is None:
                session.add(
                    QuestClaim(
                        id=claim_uuid,
                        participant_id=participant.id,
                        quest_id=quest.id,
                        period_key=f"legacy:{claim_id}",
                        reward_xp=int_value(row.get("RewardXP")) or 0,
                        status=text(row.get("Status")) or "claimed",
                        claimed_at=claimed_at,
                    )
                )
                inserted["quest_claims"] += 1
                reward_key = f"legacy-quest-reward:{batch}:{claim_id}"
                if (
                    session.scalar(
                        __import__("sqlalchemy")
                        .select(RewardTransaction)
                        .where(RewardTransaction.business_key == reward_key)
                    )
                    is None
                ):
                    session.add(
                        RewardTransaction(
                            id=deterministic_uuid("quest-reward", claim_id),
                            participant_id=participant.id,
                            business_key=reward_key,
                            source_entity="quest_claim",
                            source_id=claim_id,
                            reward_type="QUEST",
                            xp_delta=int_value(row.get("RewardXP")) or 0,
                            occurred_at=claimed_at,
                            created_by="sprint-11-migration",
                            metadata_json={"source_batch": batch},
                        )
                    )
        for row in rows.get("Attendance_Records", []):
            attendance_id = text(row.get("AttendanceId"))
            participant = participants_by_nik[text(row.get("NIK"))]
            event = events_by_id[text(row.get("EventId"))]
            record_uuid = deterministic_uuid("attendance", attendance_id)
            if session.get(AttendanceRecord, record_uuid) is None:
                checked_in = parse_time(row.get("CheckInAt", ""))
                session.add(
                    AttendanceRecord(
                        id=record_uuid,
                        event_id=event.id,
                        participant_id=participant.id,
                        checked_in_at=checked_in,
                        validation_status=text(row.get("Status")) or "valid",
                    )
                )
                inserted["attendance_records"] += 1
                reward_key = f"legacy-attendance-reward:{batch}:{attendance_id}"
                if (
                    session.scalar(
                        __import__("sqlalchemy")
                        .select(RewardTransaction)
                        .where(RewardTransaction.business_key == reward_key)
                    )
                    is None
                ):
                    total_xp = int_value(row.get("TotalXP")) or (
                        int_value(row.get("BaseXP")) or 0
                    ) + (int_value(row.get("StreakBonusXP")) or 0)
                    session.add(
                        RewardTransaction(
                            id=deterministic_uuid("attendance-reward", attendance_id),
                            participant_id=participant.id,
                            business_key=reward_key,
                            source_entity="attendance",
                            source_id=attendance_id,
                            reward_type="ATTENDANCE",
                            xp_delta=total_xp,
                            occurred_at=checked_in,
                            created_by="sprint-11-migration",
                            metadata_json={"source_batch": batch},
                        )
                    )
        session.flush()
        for row in rows.get("User_Stats", []):
            participant = participants_by_nik.get(text(row.get("NIK")))
            total_xp = int_value(row.get("TotalXP"))
            if participant is None or total_xp is None:
                continue
            business_key = f"legacy-opening:{batch}:{participant.nik}"
            ledger = session.scalar(
                __import__("sqlalchemy")
                .select(XPLedger)
                .where(
                    XPLedger.business_key == business_key,
                )
            )
            if ledger is None:
                ledger = session.scalar(
                    __import__("sqlalchemy")
                    .select(XPLedger)
                    .where(
                        XPLedger.source_entity == "legacy_user_stats",
                        XPLedger.source_id == participant.nik,
                        XPLedger.created_by == "sprint-11-migration",
                    )
                )
            if ledger is None:
                balance = session.get(XPBalance, participant.id)
                current = balance.total_xp if balance else 0
                delta = total_xp - current
                session.add(
                    XPLedger(
                        participant_id=participant.id,
                        entry_type="MIGRATION_OPENING_BALANCE",
                        source_entity="legacy_user_stats",
                        source_id=participant.nik,
                        business_key=business_key,
                        xp_delta=delta,
                        rule_version="sprint-11-opening-v1",
                        occurred_at=datetime.now(UTC),
                        created_by="sprint-11-migration",
                        metadata_json={"source_batch": batch},
                    )
                )
                if balance is None:
                    session.add(
                        XPBalance(
                            participant_id=participant.id,
                            total_xp=total_xp,
                            current_level=int_value(row.get("CurrentLevel")) or 1,
                        )
                    )
                else:
                    balance.total_xp = total_xp
                    balance.current_level = (
                        int_value(row.get("CurrentLevel")) or balance.current_level
                    )
                inserted["xp_opening_balances"] += 1
        session.flush()
        quarantine_by_nik: dict[str, dict[str, float]] = {}
        source_activity_by_nik: dict[str, dict[str, float]] = {}
        for activity_row in rows.get("Activities", []):
            source_nik = text(activity_row.get("NIK"))
            if source_nik:
                source_entry = source_activity_by_nik.setdefault(
                    source_nik, {"activities": 0, "distance_km": 0}
                )
                source_entry["activities"] += 1
                source_entry["distance_km"] += decimal_value(activity_row.get("DistanceKm")) or 0
            source_value = key(activity_row.get("Source", ""))
            if source_value in {"strava", "android", "gps", "offline", "manual"}:
                continue
            nik = text(activity_row.get("NIK"))
            if not nik:
                continue
            entry = quarantine_by_nik.setdefault(nik, {"activities": 0, "distance_km": 0})
            entry["activities"] += 1
            entry["distance_km"] += decimal_value(activity_row.get("DistanceKm")) or 0
        reconciliation = Counter()
        for row in rows.get("User_Stats", []):
            participant = participants_by_nik.get(text(row.get("NIK")))
            if participant is None:
                continue
            activities = session.scalars(
                __import__("sqlalchemy")
                .select(Activity)
                .where(Activity.participant_id == participant.id, Activity.status == "accepted")
            ).all()
            balance = session.get(XPBalance, participant.id)
            expected_values = {
                "activities": int_value(row.get("TotalActivities")) or 0,
                "distance_km": decimal_value(row.get("TotalDistanceKm")) or 0,
                "xp": int_value(row.get("TotalXP")) or 0,
                "level": int_value(row.get("CurrentLevel")) or 1,
            }
            actual_values = {
                "activities": len(activities),
                "distance_km": sum(float(item.distance_km) for item in activities),
                "xp": float(balance.total_xp) if balance else 0,
                "level": float(balance.current_level) if balance else 1,
            }
            entity_type = f"participant:{participant.nik}"
            for metric_name, expected in expected_values.items():
                quarantine = quarantine_by_nik.get(participant.nik, {})
                source_totals = source_activity_by_nik.get(participant.nik, {})
                status_override = None
                if metric_name in {"activities", "distance_km"} and quarantine:
                    expected_gap = float(expected) - float(actual_values[metric_name])
                    quarantine_gap = quarantine.get(metric_name, 0)
                    if abs(expected_gap - quarantine_gap) < 0.0005:
                        status_override = "EXPLAINED_QUARANTINE"
                if metric_name in {"activities", "distance_km"} and source_totals:
                    source_gap = float(expected) - source_totals.get(metric_name, 0)
                    if abs(source_gap) >= 0.0005:
                        status_override = "SOURCE_DISCREPANCY"
                status = record_reconciliation(
                    session,
                    batch_id,
                    entity_type,
                    metric_name,
                    expected,
                    actual_values[metric_name],
                    status_override,
                )
                reconciliation[status.lower()] += 1
        session.flush()
        after_balances = session.scalars(__import__("sqlalchemy").select(XPBalance)).all()
        after_activities = session.scalars(__import__("sqlalchemy").select(Activity)).all()
        after_totals = {
            "xp": sum(float(row.total_xp) for row in after_balances),
            "activities": len(after_activities),
            "distance_km": sum(float(row.distance_km) for row in after_activities),
        }
        migration_batch.status = "APPLIED"
        participant_niks = {
            text(row.get("NIK")) for row in rows.get("Participants", []) if text(row.get("NIK"))
        }
        source_activity_counts = Counter()
        for activity_row in rows.get("Activities", []):
            source_value = key(activity_row.get("Source", ""))
            has_participant = text(activity_row.get("NIK")) in participant_niks
            if has_participant and source_value in {
                "strava",
                "android",
                "gps",
                "offline",
                "manual",
            }:
                source_activity_counts["imported"] += 1
            elif source_value == "strava" and text(activity_row.get("SourceRef")):
                source_activity_counts["pending"] += 1
            else:
                source_activity_counts["quarantined"] += 1
        strava_unmapped_count = sum(
            not text(row.get("NIK")) for row in rows.get("Strava_Athlete_Map", [])
        )
        result = {
            "status": "APPLIED",
            "source_counts": report.counts,
            "imported": {
                "guilds": len(rows.get("Guild_Master", [])),
                "levels": len(rows.get("Level_Master", [])),
                "configurations": len(rows.get("Config", [])),
                "quests": len(rows.get("Quest_Master", [])),
                "participants": len(rows.get("Participants", [])),
                "activities": source_activity_counts["imported"],
                "quest_claims": len(rows.get("Quest_Claims", [])),
                "events": len(rows.get("Attendance_Event_Master", [])),
                "attendance_rules": len(rows.get("Attendance_Reward_Master", [])),
                "attendance_records": len(rows.get("Attendance_Records", [])),
                "athlete_directory": len(rows.get("Strava_Athlete_Map", [])),
                "strava_mappings": sum(
                    bool(text(row.get("NIK"))) for row in rows.get("Strava_Athlete_Map", [])
                ),
                "xp_opening_balances": len(rows.get("User_Stats", [])),
            },
            "pending_mapping": {
                "activities": source_activity_counts["pending"],
                "strava_athletes": strava_unmapped_count,
            },
            "quarantined": {
                "activities": source_activity_counts["quarantined"],
                "by_reason": {"UNKNOWN_ACTIVITY_SOURCE": source_activity_counts["quarantined"]},
            },
            "created_or_updated": dict(inserted),
            "reconciliation": {
                "participant_metrics": dict(reconciliation),
                "totals_before": before_totals,
                "totals_after": after_totals,
                "total_differences": {
                    metric: after_totals[metric] - before_totals[metric] for metric in before_totals
                },
            },
        }
    return result


def main() -> int:
    parser = argparse.ArgumentParser(
        description="ORA legacy migration validator and controlled importer"
    )
    parser.add_argument(
        "--source", type=Path, required=True, help="Private .xlsx export or directory of CSV tabs"
    )
    parser.add_argument(
        "--report", type=Path, default=Path(".run/migration/sprint-11-preview.json")
    )
    parser.add_argument("--snapshot-date", default="NOT PROVIDED")
    parser.add_argument("--export-cutoff", default="NOT PROVIDED")
    parser.add_argument(
        "--apply", action="store_true", help="Apply only with explicit approval and target URL"
    )
    parser.add_argument(
        "--target-url",
        default=None,
        help="Disposable/approved target PostgreSQL URL; never commit it",
    )
    parser.add_argument("--approval-file", type=Path, default=None)
    parser.add_argument("--allow-plaintext-pin", action="store_true")
    args = parser.parse_args()
    if not args.source.exists():
        raise SystemExit(
            "SOURCE_NOT_FOUND: request the owner-approved workbook/export before migration."
        )
    report = validate_source(args.source)
    report.source_snapshot_date = args.snapshot_date
    report.export_cutoff = args.export_cutoff
    write_report(args.report, report)
    print(json.dumps(sanitized_report(report), sort_keys=True))
    if not args.apply:
        return 0 if not report.errors else 2
    target_url = args.target_url or os.environ.get("ORA_DATABASE_URL")
    if not target_url or not args.approval_file:
        raise SystemExit("APPLY_REQUIRES_TARGET_AND_APPROVAL: no database was changed.")
    if not args.approval_file.exists():
        raise SystemExit("APPROVAL_FILE_NOT_FOUND: no database was changed.")
    result = controlled_apply(report, target_url, args.approval_file, args.allow_plaintext_pin)
    report.apply_result = result
    write_report(args.report, report)
    print(json.dumps({"migration": "APPLIED", "inserted": result}, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
