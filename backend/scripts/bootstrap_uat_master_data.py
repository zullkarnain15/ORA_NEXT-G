"""Seed the minimum synthetic master catalog required by owner UAT.

The legacy audit did not verify production master numeric values, so every
value here is explicitly UAT-only and must not be treated as production
gameplay configuration. Existing rows are preserved; only stable UAT rows are
created or refreshed. The caller owns the transaction.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import UUID, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import configured_engine, session_factory
from app.models import (
    AttendanceRewardRule,
    Configuration,
    Division,
    Event,
    Guild,
    Level,
    Quest,
)
from app.security import hash_qr_token


UAT_NAMESPACE = UUID("b5f509c0-6bb8-4d66-9db3-9a5e8a3cc9a1")
UAT_QR_TOKEN = "ORA-UAT-ATTENDANCE-QR-001"


def uat_id(name: str) -> UUID:
    return uuid5(UAT_NAMESPACE, name)


def seed_uat_master_data(session: Session) -> dict[str, int]:
    """Create the complete UAT catalog without changing unrelated rows."""

    added = {
        "levels": 0,
        "quests": 0,
        "divisions": 0,
        "guilds": 0,
        "configurations": 0,
        "events": 0,
        "attendance_rules": 0,
    }

    # These are UAT-only progression fixtures because verified legacy level
    # thresholds are unavailable in the deployed development database.
    if not session.scalar(select(Level.level).where(Level.active.is_(True)).limit(1)):
        for level, name, required_total_xp in (
            (1, "UAT Novice", 0),
            (2, "UAT Scout", 100),
            (3, "UAT Runner", 250),
        ):
            if session.get(Level, level) is None:
                session.add(
                    Level(
                        level=level,
                        name=name,
                        required_total_xp=required_total_xp,
                        active=True,
                    )
                )
                added["levels"] += 1

    division_id = uat_id("division-001")
    division = session.scalar(select(Division).where(Division.code == "UAT-DIV-001"))
    if division is None:
        division = Division(
            id=division_id,
            code="UAT-DIV-001",
            name="UAT Division",
            active=True,
        )
        session.add(division)
        added["divisions"] += 1

    guild_id = uat_id("guild-001")
    guild = session.scalar(select(Guild).where(Guild.legacy_id == "UAT-GUILD-001"))
    if guild is None:
        guild = Guild(
            id=guild_id,
            legacy_id="UAT-GUILD-001",
            name="UAT Guild",
            display_name="UAT Guild",
            status="active",
            sort_order=0,
        )
        session.add(guild)
        added["guilds"] += 1

    # Values are operational UAT fixtures; they document the currently
    # verified development defaults without changing runtime constants.
    configurations = (
        ("app.environment", "uat", "string", "Synthetic owner UAT only."),
        ("app.timezone", "Asia/Jakarta", "string", "Synthetic owner UAT only."),
        ("gameplay.xp_per_km", "10", "decimal", "Matches the verified development default."),
        (
            "gameplay.min_distance_km",
            "1.0",
            "decimal",
            "Matches the verified development validation threshold.",
        ),
        ("attendance.base_xp", "25", "integer", "Synthetic owner UAT only."),
    )
    for key, value, data_type, description in configurations:
        exists = session.scalar(
            select(Configuration).where(
                Configuration.config_key == key,
                Configuration.version == 1,
            )
        )
        if exists is None:
            session.add(
                Configuration(
                    id=uat_id(f"config:{key}:v1"),
                    config_key=key,
                    config_value=value,
                    data_type=data_type,
                    description=description,
                    version=1,
                    active=True,
                )
            )
            added["configurations"] += 1

    quest = session.scalar(
        select(Quest).where(Quest.legacy_id == "UAT-QUEST-DISTANCE-001")
    )
    if quest is None:
        session.add(
            Quest(
                id=uat_id("quest-distance-001"),
                legacy_id="UAT-QUEST-DISTANCE-001",
                name="UAT Distance Quest",
                quest_type="distance",
                target_value=Decimal("1.000"),
                unit="km",
                reward_xp=10,
                period_type="daily",
                active=True,
                version=1,
            )
        )
        added["quests"] += 1

    now = datetime.now(UTC)
    event = session.scalar(
        select(Event).where(Event.legacy_event_id == "UAT-EVENT-001")
    )
    if event is None:
        event = Event(
            id=uat_id("event-001"),
            legacy_event_id="UAT-EVENT-001",
            name="UAT Attendance Event",
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=1),
            qr_token_hash=hash_qr_token(UAT_QR_TOKEN),
            status="active",
            count_for_streak=True,
        )
        session.add(event)
        added["events"] += 1
    else:
        # Keep the stable UAT event usable for a retry without touching other
        # events or attendance history.
        event.starts_at = now - timedelta(hours=1)
        event.ends_at = now + timedelta(hours=1)
        event.qr_token_hash = hash_qr_token(UAT_QR_TOKEN)
        event.status = "active"
        event.count_for_streak = True

    session.flush()
    active_global_rules = session.scalars(
        select(AttendanceRewardRule).where(
            AttendanceRewardRule.event_id.is_(None),
            AttendanceRewardRule.status == "active",
        )
    ).all()
    if not any(
        rule.reward_type.upper() == "BASE" and rule.milestone == 1
        for rule in active_global_rules
    ):
        session.add(
            AttendanceRewardRule(
                id=uat_id("attendance-rule-base-001"),
                event_id=None,
                reward_type="BASE",
                milestone=1,
                xp_delta=25,
                status="active",
            )
        )
        added["attendance_rules"] += 1
    if not any(
        rule.reward_type.upper() == "STREAK" and rule.milestone == 3
        for rule in active_global_rules
    ):
        session.add(
            AttendanceRewardRule(
                id=uat_id("attendance-rule-streak-003"),
                event_id=None,
                reward_type="STREAK",
                milestone=3,
                xp_delta=10,
                status="active",
            )
        )
        added["attendance_rules"] += 1

    return added


def main() -> None:
    engine = configured_engine()
    if engine is None:
        raise SystemExit("ORA_DATABASE_URL must be set before UAT master initialization.")
    with session_factory(engine)() as session:
        with session.begin():
            result = seed_uat_master_data(session)
    print("UAT master data initialized:", result)


if __name__ == "__main__":
    main()
