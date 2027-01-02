"""Gameplay eligibility preview and recalculation for accepted activities."""

from __future__ import annotations

import json
from datetime import date
from decimal import Decimal
from hashlib import sha256
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from .models import (
    Activity,
    ParticipantMembership,
    RewardTransaction,
    Season,
    SeasonParticipantStat,
    XPBalance,
    XPLedger,
)
from .services import (
    DEFAULT_XP_PER_KM,
    DomainError,
    _active_level,
    _config_decimal,
    acquire_activity_gameplay_lock,
    activity_xp,
    local_date,
    utc_now,
)


def _accepted_activities(session: Session) -> list[Activity]:
    return session.scalars(
        select(Activity)
        .where(Activity.status == "accepted")
        .order_by(Activity.started_at, Activity.id)
    ).all()


def _activity_ledger_rows(session: Session) -> dict[str, list[XPLedger]]:
    rows = session.scalars(
        select(XPLedger).where(XPLedger.source_entity == "activity")
    ).all()
    result: dict[str, list[XPLedger]] = {}
    for row in rows:
        result.setdefault(str(row.source_id), []).append(row)
    return result


def _activity_reward_rows(session: Session, activity_id: str) -> list[RewardTransaction]:
    return session.scalars(
        select(RewardTransaction).where(
            or_(
                and_(
                    RewardTransaction.source_entity == "activity",
                    RewardTransaction.source_id == activity_id,
                ),
                RewardTransaction.business_key == f"reward:activity:{activity_id}",
            )
        )
    ).all()


def _activity_ledger_total(rows: list[XPLedger]) -> int:
    return sum(int(row.xp_delta) for row in rows)


def _target_xp(activity: Activity, current_xp: int, target_eligible: bool, rate: Decimal) -> int:
    if not target_eligible:
        return 0
    return current_xp or activity_xp(activity.distance_km, "COMPLETED", rate)


def _snapshot_fingerprint(
    activities: list[Activity], cutoff_date: date, rate: Decimal, configured_cutoff: date
) -> str:
    snapshot = {
        "cutoff_date": cutoff_date.isoformat(),
        "configured_cutoff": configured_cutoff.isoformat(),
        "xp_per_km": str(rate),
        "activities": [
            {
                "id": str(activity.id),
                "participant_id": str(activity.participant_id),
                "started_at": activity.started_at.isoformat(),
                "duration_seconds": activity.duration_seconds,
                "distance_km": str(activity.distance_km),
                "status": activity.status,
            }
            for activity in activities
        ],
    }
    encoded = json.dumps(snapshot, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return sha256(encoded).hexdigest()


def _plan(
    session: Session, cutoff_date: date
) -> tuple[list[dict[str, Any]], str, Decimal]:
    activities = _accepted_activities(session)
    rate = _config_decimal(session, "gameplay.xp_per_km", DEFAULT_XP_PER_KM)
    from .services import activity_cutoff_date

    configured_cutoff = activity_cutoff_date(session)
    ledgers = _activity_ledger_rows(session)
    plan = []
    for activity in activities:
        current_rows = ledgers.get(str(activity.id), [])
        current_xp = _activity_ledger_total(current_rows)
        target_eligible = local_date(activity.started_at) >= cutoff_date
        target_xp = _target_xp(activity, current_xp, target_eligible, rate)
        plan.append(
            {
                "activity": activity,
                "current_eligible": bool(activity.gameplay_eligible),
                "target_eligible": target_eligible,
                "current_xp": current_xp,
                "target_xp": target_xp,
                "current_rows": current_rows,
            }
        )
    return plan, _snapshot_fingerprint(activities, cutoff_date, rate, configured_cutoff), rate


def _season_for_activity(activity: Activity, seasons: list[Season]) -> Season | None:
    activity_date = local_date(activity.started_at)
    matches = [
        season
        for season in seasons
        if season.start_date <= activity_date <= season.end_date
    ]
    return max(matches, key=lambda season: season.season_number, default=None)


def _impact(session: Session, plan: list[dict[str, Any]]) -> dict[str, Any]:
    participant_ids = {
        item["activity"].participant_id
        for item in plan
        if item["current_eligible"] != item["target_eligible"]
        or item["current_xp"] != item["target_xp"]
    }
    seasons = session.scalars(select(Season).order_by(Season.season_number)).all()
    season_delta = Decimal("0")
    guild_ids = {
        row.participant_id
        for row in session.scalars(
            select(ParticipantMembership).where(
                ParticipantMembership.participant_id.in_(participant_ids),
                ParticipantMembership.current.is_(True),
            )
        ).all()
    }
    guild_distance_delta = Decimal("0")
    total_distance_delta = Decimal("0")
    permanent_xp_delta = 0
    for item in plan:
        activity = item["activity"]
        distance_delta = (
            activity.distance_km if item["target_eligible"] else Decimal("0")
        ) - (activity.distance_km if item["current_eligible"] else Decimal("0"))
        total_distance_delta += distance_delta
        if activity.participant_id in guild_ids:
            guild_distance_delta += distance_delta
        permanent_xp_delta += item["target_xp"] - item["current_xp"]
        if _season_for_activity(activity, seasons):
            season_delta += item["target_xp"] - item["current_xp"]

    level_changes = 0
    level_up = 0
    level_down = 0
    participant_activity_totals: dict[Any, list[int]] = {}
    for item in plan:
        participant_activity_totals.setdefault(item["activity"].participant_id, [0, 0])
        participant_activity_totals[item["activity"].participant_id][0] += item["current_xp"]
        participant_activity_totals[item["activity"].participant_id][1] += item["target_xp"]
    for participant_id, (
        current_activity_xp,
        target_activity_xp,
    ) in participant_activity_totals.items():
        balance = session.get(XPBalance, participant_id)
        current_total = int(balance.total_xp) if balance else 0
        current_level = int(balance.current_level) if balance and balance.current_level else 1
        target_total = max(0, current_total - current_activity_xp + target_activity_xp)
        target_level = _active_level(session, target_total).level
        if target_level != current_level:
            level_changes += 1
            if target_level > current_level:
                level_up += 1
            else:
                level_down += 1

    current_eligible = sum(item["current_eligible"] for item in plan)
    target_eligible = sum(item["target_eligible"] for item in plan)
    affected_activities = sum(
        item["current_eligible"] != item["target_eligible"]
        or item["current_xp"] != item["target_xp"]
        for item in plan
    )
    return {
        "activities_scanned": len(plan),
        "activities_affected": affected_activities,
        "participants_affected": len(participant_ids),
        "gameplay_eligible_activities": {
            "current": current_eligible,
            "after": target_eligible,
        },
        "history_only_activities": {
            "current": len(plan) - current_eligible,
            "after": len(plan) - target_eligible,
        },
        "permanent_xp_delta": permanent_xp_delta,
        "gameplay_distance_delta_km": float(total_distance_delta),
        "season_xp_delta": int(season_delta),
        "guild_contribution_delta_km": float(guild_distance_delta),
        "level_changes": level_changes,
        "level_up": level_up,
        "level_down": level_down,
    }


def preview_activity_recalculation(session: Session, cutoff_date: date) -> dict[str, Any]:
    plan, fingerprint, _ = _plan(session, cutoff_date)
    return {
        "status": "PREVIEW",
        "cutoff_date": cutoff_date.isoformat(),
        "preview_fingerprint": fingerprint,
        **_impact(session, plan),
    }


def _sync_activity_rewards(
    session: Session, activity: Activity, desired_xp: int, current_rows: list[XPLedger]
) -> None:
    if current_rows:
        current_rows[0].xp_delta = desired_xp
        for row in current_rows[1:]:
            row.xp_delta = 0
    elif desired_xp:
        session.add(
            XPLedger(
                participant_id=activity.participant_id,
                entry_type="activity",
                source_entity="activity",
                source_id=str(activity.id),
                business_key=f"activity:{activity.id}",
                xp_delta=desired_xp,
                rule_version="gameplay-cutoff-v1",
                occurred_at=activity.ended_at or activity.started_at,
                created_by="activity-eligibility-recalculation",
                metadata_json={"gameplay_eligible": True},
            )
        )

    rewards = _activity_reward_rows(session, str(activity.id))
    if rewards:
        rewards[0].xp_delta = desired_xp
        for row in rewards[1:]:
            row.xp_delta = 0
    elif desired_xp:
        session.add(
            RewardTransaction(
                participant_id=activity.participant_id,
                business_key=f"reward:activity:{activity.id}",
                source_entity="activity",
                source_id=str(activity.id),
                reward_type="activity",
                xp_delta=desired_xp,
                occurred_at=activity.ended_at or activity.started_at,
                created_by="activity-eligibility-recalculation",
                metadata_json={"gameplay_eligible": True},
            )
        )


def _rebuild_balances(session: Session, plan: list[dict[str, Any]]) -> None:
    grouped: dict[Any, list[dict[str, Any]]] = {}
    for item in plan:
        grouped.setdefault(item["activity"].participant_id, []).append(item)
    for participant_id, items in grouped.items():
        balance = session.scalar(
            select(XPBalance)
            .where(XPBalance.participant_id == participant_id)
            .with_for_update()
        )
        current_total = int(balance.total_xp) if balance else 0
        current_activity_xp = sum(item["current_xp"] for item in items)
        target_activity_xp = sum(item["target_xp"] for item in items)
        target_total = max(0, current_total - current_activity_xp + target_activity_xp)
        if balance is None:
            balance = XPBalance(
                participant_id=participant_id,
                total_xp=target_total,
                current_level=_active_level(session, target_total).level,
            )
            session.add(balance)
        else:
            balance.total_xp = target_total
            balance.current_level = _active_level(session, target_total).level
            balance.recalculated_at = utc_now()


def _rebuild_season_stats(session: Session, plan: list[dict[str, Any]]) -> None:
    participant_ids = {item["activity"].participant_id for item in plan}
    seasons = session.scalars(select(Season).order_by(Season.season_number)).all()
    stats = session.scalars(
        select(SeasonParticipantStat).where(
            SeasonParticipantStat.participant_id.in_(participant_ids)
        )
    ).all()
    stats_by_key = {(stat.season_id, stat.participant_id): stat for stat in stats}
    for season in seasons:
        for participant_id in participant_ids:
            items = [
                item
                for item in plan
                if item["activity"].participant_id == participant_id
                and _season_for_activity(item["activity"], [season]) is not None
            ]
            stat = stats_by_key.get((season.id, participant_id))
            if not stat and not any(item["target_eligible"] for item in items):
                continue
            if stat is None:
                stat = SeasonParticipantStat(season_id=season.id, participant_id=participant_id)
                session.add(stat)
            current_activity_xp = sum(item["current_xp"] for item in items)
            target_activity_xp = sum(item["target_xp"] for item in items)
            stat.season_xp = max(0, int(stat.season_xp) - current_activity_xp + target_activity_xp)
            stat.season_distance_km = sum(
                (item["activity"].distance_km for item in items if item["target_eligible"]),
                Decimal("0"),
            )
            stat.season_activity_count = sum(item["target_eligible"] for item in items)


def recalculate_activity_gameplay(
    session: Session, cutoff_date: date, preview_fingerprint: str
) -> dict[str, Any]:
    from .services import activity_cutoff_date

    acquire_activity_gameplay_lock(session)
    if activity_cutoff_date(session) != cutoff_date:
        raise DomainError(
            "GAMEPLAY_RECALCULATION_STALE",
            "Gameplay cut-off changed after preview. Run preview again.",
            409,
        )
    plan, fingerprint, _ = _plan(session, cutoff_date)
    if fingerprint != preview_fingerprint:
        raise DomainError(
            "GAMEPLAY_RECALCULATION_STALE",
            "Activity data changed after preview. Run preview again.",
            409,
        )
    before = _impact(session, plan)
    for item in plan:
        activity = item["activity"]
        activity.gameplay_eligible = item["target_eligible"]
        _sync_activity_rewards(session, activity, item["target_xp"], item["current_rows"])
    _rebuild_balances(session, plan)
    _rebuild_season_stats(session, plan)
    return {
        "status": "COMPLETED",
        "cutoff_date": cutoff_date.isoformat(),
        **before,
    }
