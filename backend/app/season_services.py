"""Season attribution and leaderboard helpers.

Season values are additive snapshots alongside the existing lifetime ledgers.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from .models import (
    Guild,
    Participant,
    ParticipantMembership,
    Season,
    SeasonParticipantStat,
    XPBalance,
)
from .services import DomainError

JAKARTA = ZoneInfo("Asia/Jakarta")
SEASON_STATUSES = {"DRAFT", "ACTIVE", "ENDED", "ARCHIVED"}


def local_date(value: datetime) -> date:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(JAKARTA).date()


def effective_status(season: Season, today: date | None = None) -> str:
    today = today or datetime.now(JAKARTA).date()
    if season.status == "ACTIVE" and today > season.end_date:
        return "ENDED"
    return season.status


def season_for_timestamp(session: Session, occurred_at: datetime) -> Season | None:
    occurred_date = local_date(occurred_at)
    return session.scalar(
        select(Season)
        .where(
            Season.status == "ACTIVE",
            Season.start_date <= occurred_date,
            Season.end_date >= occurred_date,
        )
        .order_by(Season.season_number.desc())
    )


def current_season(session: Session) -> Season | None:
    return session.scalar(
        select(Season)
        .where(Season.status.in_(("ACTIVE", "ENDED")))
        .order_by(Season.season_number.desc())
    )


def _stat_for_update(
    session: Session, season_id: UUID, participant_id: UUID
) -> SeasonParticipantStat:
    stat = session.scalar(
        select(SeasonParticipantStat)
        .where(
            SeasonParticipantStat.season_id == season_id,
            SeasonParticipantStat.participant_id == participant_id,
        )
        .with_for_update()
    )
    if stat:
        return stat
    stat = SeasonParticipantStat(season_id=season_id, participant_id=participant_id)
    session.add(stat)
    session.flush()
    return stat


def add_season_xp(
    session: Session,
    participant: Participant,
    xp_delta: int,
    occurred_at: datetime,
) -> Season | None:
    season = season_for_timestamp(session, occurred_at)
    if not season or xp_delta == 0:
        return season
    stat = _stat_for_update(session, season.id, participant.id)
    stat.season_xp = max(0, stat.season_xp + xp_delta)
    return season


def add_season_activity(
    session: Session,
    participant: Participant,
    distance_km: Decimal,
    occurred_at: datetime,
) -> Season | None:
    season = season_for_timestamp(session, occurred_at)
    if not season:
        return None
    stat = _stat_for_update(session, season.id, participant.id)
    stat.season_distance_km += distance_km
    stat.season_activity_count += 1
    return season


def _participant_rows(session: Session, season: Season) -> list[dict[str, Any]]:
    rows = session.execute(
        select(
            SeasonParticipantStat,
            Participant,
            ParticipantMembership,
            Guild,
            XPBalance,
        )
        .join(Participant, Participant.id == SeasonParticipantStat.participant_id)
        .outerjoin(
            ParticipantMembership,
            and_(
                ParticipantMembership.participant_id == Participant.id,
                ParticipantMembership.current.is_(True),
            ),
        )
        .outerjoin(Guild, Guild.id == ParticipantMembership.guild_id)
        .outerjoin(XPBalance, XPBalance.participant_id == Participant.id)
        .where(SeasonParticipantStat.season_id == season.id)
    ).all()
    result = []
    for stat, participant, membership, guild, balance in rows:
        result.append(
            {
                "stat": stat,
                "participant": participant,
                "membership": membership,
                "guild": guild,
                "current_level": balance.current_level if balance else 1,
            }
        )
    return sorted(
        result,
        key=lambda item: (
            -item["stat"].season_xp,
            -Decimal(item["stat"].season_distance_km),
            item["participant"].nik,
        ),
    )


def _individual_ranking(session: Session, season: Season) -> list[dict[str, Any]]:
    return [
        {
            "rank": index,
            "participant_id": str(item["participant"].public_id),
            "nickname": item["participant"].nickname or item["participant"].nik,
            "nik": item["participant"].nik,
            "guild": item["guild"].display_name if item["guild"] else None,
            "guild_id": str(item["membership"].guild_id) if item["membership"] else None,
            "season_xp": int(item["stat"].season_xp),
            "season_distance_km": float(item["stat"].season_distance_km),
            "season_activity_count": int(item["stat"].season_activity_count),
            "current_level": item["current_level"],
        }
        for index, item in enumerate(_participant_rows(session, season), 1)
    ]


def _guild_ranking(individual: list[dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[str, dict[str, Any]] = {}
    for item in individual:
        guild_id = item["guild_id"] or "NO_GUILD"
        row = grouped.setdefault(
            guild_id,
            {
                "guild_id": None if guild_id == "NO_GUILD" else guild_id,
                "name": item["guild"] or "NO GUILD",
                "member_count": 0,
                "season_xp": 0,
                "season_distance_km": 0.0,
                "season_activity_count": 0,
            },
        )
        row["member_count"] += 1
        row["season_xp"] += item["season_xp"]
        row["season_distance_km"] += item["season_distance_km"]
        row["season_activity_count"] += item["season_activity_count"]
    result = list(grouped.values())
    result.sort(key=lambda item: (-item["season_xp"], -item["season_distance_km"], item["name"]))
    for index, row in enumerate(result, 1):
        row["rank"] = index
    return result


def season_meta(season: Season) -> dict[str, Any]:
    return {
        "id": str(season.id),
        "season_number": season.season_number,
        "name": season.name,
        "start_date": season.start_date.isoformat(),
        "end_date": season.end_date.isoformat(),
        "status": effective_status(season),
    }


def participant_season_snapshot(session: Session, participant: Participant) -> dict[str, Any] | None:
    season = season_for_timestamp(session, datetime.now(UTC))
    if not season:
        return None
    stat = session.scalar(
        select(SeasonParticipantStat).where(
            SeasonParticipantStat.season_id == season.id,
            SeasonParticipantStat.participant_id == participant.id,
        )
    )
    rows = _individual_ranking(session, season)
    current = next((row for row in rows if row["nik"] == participant.nik), None)
    return {
        **season_meta(season),
        "season_xp": int(stat.season_xp) if stat else 0,
        "season_distance_km": float(stat.season_distance_km) if stat else 0.0,
        "season_activity_count": int(stat.season_activity_count) if stat else 0,
        "rank": current["rank"] if current else None,
    }


def season_leaderboard(
    session: Session, participant: Participant, scope: str, metric: str
) -> dict[str, Any] | None:
    season = season_for_timestamp(session, datetime.now(UTC))
    if not season:
        return None
    scope = scope.upper()
    metric = metric.upper()
    if scope not in {"GLOBAL", "GUILD"} or metric not in {
        "TOTAL_XP",
        "TOTAL_DISTANCE",
        "TOTAL_ACTIVITIES",
    }:
        raise DomainError("INVALID_LEADERBOARD", "Leaderboard scope or metric is not supported.")
    individual = _individual_ranking(session, season)
    if scope == "GUILD":
        membership = session.scalar(
            select(ParticipantMembership).where(
                ParticipantMembership.participant_id == participant.id,
                ParticipantMembership.current.is_(True),
            )
        )
        guild_id = str(membership.guild_id) if membership else "NO_GUILD"
        individual = [
            row for row in individual if (row["guild_id"] or "NO_GUILD") == guild_id
        ]
    metric_field = {
        "TOTAL_XP": "season_xp",
        "TOTAL_DISTANCE": "season_distance_km",
        "TOTAL_ACTIVITIES": "season_activity_count",
    }[metric]
    individual.sort(
        key=lambda row: (-row[metric_field], -row["season_xp"], row["nik"])
    )
    for index, row in enumerate(individual, 1):
        row["rank"] = index
    entries = [
        {
            "rank": row["rank"],
            "nickname": row["nickname"],
            "nik": row["nik"],
            "guild": row["guild"],
            "guild_emblem": "/local-ora-assets/guild.png",
            "total_xp": row["season_xp"],
            "total_distance_km": row["season_distance_km"],
            "total_activities": row["season_activity_count"],
            "current_level": row["current_level"],
            "season_xp": row["season_xp"],
            "season_distance_km": row["season_distance_km"],
            "season_activity_count": row["season_activity_count"],
        }
        for row in individual
    ]
    current = next((entry for entry in entries if entry["nik"] == participant.nik), None)
    return {
        "scope": scope,
        "metric": metric,
        "ranking": "SEASON",
        "season": season_meta(season),
        "entries": entries[:50],
        "current_user_rank": current["rank"] if current else None,
    }


def season_guild_rankings(session: Session) -> tuple[list[dict[str, Any]], Season | None]:
    season = season_for_timestamp(session, datetime.now(UTC))
    if not season:
        return [], None
    return _guild_ranking(_individual_ranking(session, season)), season


def season_management_payload(session: Session) -> dict[str, Any]:
    seasons = session.scalars(select(Season).order_by(Season.season_number.desc())).all()
    current = current_season(session)
    if current and current.status != "ARCHIVED":
        rows = _individual_ranking(session, current)
        guilds = _guild_ranking(rows)
        current_payload = {
            **season_meta(current),
            "total_participants": len(rows),
            "total_distance_km": sum(row["season_distance_km"] for row in rows),
            "total_xp": sum(row["season_xp"] for row in rows),
            "individual_ranking": rows[:50],
            "guild_ranking": guilds[:50],
        }
    else:
        current_payload = None
    history = []
    for season in seasons:
        if season.status != "ARCHIVED":
            continue
        history.append(
            {
                **season_meta(season),
                "total_participants": season.total_participants,
                "total_distance_km": float(season.total_distance_km),
                "total_xp": season.total_xp,
                "archived_at": season.archived_at.isoformat() if season.archived_at else None,
                "archived_by": season.archived_by,
            }
        )
    return {"current": current_payload, "drafts": [season_meta(row) for row in seasons if row.status == "DRAFT"], "history": history}


def validate_period(session: Session, start_date: date, end_date: date, exclude_id: UUID | None = None) -> None:
    if end_date < start_date:
        raise DomainError("INVALID_SEASON_PERIOD", "Season end date must be on or after start date.")
    overlap = session.scalar(
        select(Season).where(
            Season.start_date <= end_date,
            Season.end_date >= start_date,
            Season.id != exclude_id if exclude_id else True,
        )
    )
    if overlap:
        raise DomainError("SEASON_PERIOD_OVERLAP", "Season dates overlap an existing season.")


def rank_snapshots(session: Session, season: Season) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    individual = _individual_ranking(session, season)
    return individual, _guild_ranking(individual)


def _season_summary(session: Session, season: Season) -> dict[str, Any]:
    if season.status == "ARCHIVED" and season.individual_ranking is not None:
        individual = season.individual_ranking
        guilds = season.guild_ranking or []
        return {
            **season_meta(season),
            "total_participants": season.total_participants,
            "total_distance_km": float(season.total_distance_km),
            "total_xp": season.total_xp,
            "individual_ranking": individual,
            "guild_ranking": guilds,
        }
    individual, guilds = rank_snapshots(session, season)
    return {
        **season_meta(season),
        "total_participants": len(individual),
        "total_distance_km": sum(row["season_distance_km"] for row in individual),
        "total_xp": sum(row["season_xp"] for row in individual),
        "individual_ranking": individual[:50],
        "guild_ranking": guilds[:50],
    }


def create_season(
    session: Session, principal: dict, name: str, start_date: date, end_date: date
) -> dict[str, Any]:
    validate_period(session, start_date, end_date)
    latest = session.scalar(select(func.max(Season.season_number))) or 0
    season = Season(
        season_number=int(latest) + 1,
        name=name.strip(),
        start_date=start_date,
        end_date=end_date,
        status="DRAFT",
        created_by=principal["actor"],
    )
    if not season.name:
        raise DomainError("INVALID_SEASON_NAME", "Season name is required.")
    session.add(season)
    session.flush()
    from .admin_services import _audit

    _audit(session, principal, "season.create", "season", str(season.id), "SUCCESS")
    session.commit()
    return season_meta(season)


def update_season(
    session: Session,
    principal: dict,
    season_id: str,
    name: str,
    start_date: date,
    end_date: date,
) -> dict[str, Any]:
    season = session.scalar(select(Season).where(Season.id == season_id).with_for_update())
    if not season:
        raise DomainError("SEASON_NOT_FOUND", "Season not found.", 404)
    if season.status != "DRAFT":
        raise DomainError("SEASON_NOT_EDITABLE", "Only draft seasons can be edited.", 409)
    validate_period(session, start_date, end_date, season.id)
    if not name.strip():
        raise DomainError("INVALID_SEASON_NAME", "Season name is required.")
    season.name = name.strip()
    season.start_date = start_date
    season.end_date = end_date
    from .admin_services import _audit

    _audit(session, principal, "season.update", "season", str(season.id), "SUCCESS")
    session.commit()
    return season_meta(season)


def activate_season(session: Session, principal: dict, season_id: str) -> dict[str, Any]:
    season = session.scalar(select(Season).where(Season.id == season_id).with_for_update())
    if not season:
        raise DomainError("SEASON_NOT_FOUND", "Season not found.", 404)
    if season.status != "DRAFT":
        raise DomainError("SEASON_NOT_DRAFT", "Only a draft season can be activated.", 409)
    active = session.scalar(select(Season).where(Season.status == "ACTIVE").with_for_update())
    if active:
        raise DomainError("SEASON_ALREADY_ACTIVE", "Another season is already active.", 409)
    season.status = "ACTIVE"
    season.activated_at = datetime.now(UTC)
    from .admin_services import _audit

    _audit(session, principal, "season.activate", "season", str(season.id), "SUCCESS")
    session.commit()
    return season_meta(season)


def transition_preview(
    session: Session,
    current_season_id: str,
    next_name: str,
    next_start_date: date,
    next_end_date: date,
) -> dict[str, Any]:
    current = session.get(Season, current_season_id)
    if not current:
        raise DomainError("SEASON_NOT_FOUND", "Current season not found.", 404)
    if current.status not in {"ACTIVE", "ENDED"}:
        raise DomainError("SEASON_NOT_TRANSITIONABLE", "Current season cannot be transitioned.", 409)
    validate_period(session, next_start_date, next_end_date, current.id)
    if not next_name.strip():
        raise DomainError("INVALID_SEASON_NAME", "Next season name is required.")
    return {
        "current": _season_summary(session, current),
        "next": {
            "season_number": current.season_number + 1,
            "name": next_name.strip(),
            "start_date": next_start_date.isoformat(),
            "end_date": next_end_date.isoformat(),
        },
        "confirmation_text": "RESET SEASON",
        "lifetime_preserved": True,
    }


def transition_season(
    session: Session,
    principal: dict,
    current_season_id: str,
    next_name: str,
    next_start_date: date,
    next_end_date: date,
    confirmation: str,
) -> dict[str, Any]:
    if confirmation.strip() != "RESET SEASON":
        raise DomainError("SEASON_CONFIRMATION_REQUIRED", "Type RESET SEASON to continue.", 422)
    current = session.scalar(
        select(Season).where(Season.id == current_season_id).with_for_update()
    )
    if not current:
        raise DomainError("SEASON_NOT_FOUND", "Current season not found.", 404)
    if current.status not in {"ACTIVE", "ENDED"}:
        raise DomainError("SEASON_ALREADY_TRANSITIONED", "This season was already transitioned.", 409)
    validate_period(session, next_start_date, next_end_date, current.id)
    if not next_name.strip():
        raise DomainError("INVALID_SEASON_NAME", "Next season name is required.")
    individual, guilds = rank_snapshots(session, current)
    current.status = "ARCHIVED"
    current.archived_at = datetime.now(UTC)
    current.archived_by = principal["actor"]
    current.total_participants = len(individual)
    current.total_distance_km = Decimal(str(sum(row["season_distance_km"] for row in individual)))
    current.total_xp = sum(row["season_xp"] for row in individual)
    current.individual_ranking = individual[:50]
    current.guild_ranking = guilds[:50]
    next_season = Season(
        season_number=current.season_number + 1,
        name=next_name.strip(),
        start_date=next_start_date,
        end_date=next_end_date,
        status="ACTIVE",
        created_by=principal["actor"],
        activated_at=datetime.now(UTC),
    )
    session.add(next_season)
    session.flush()
    from .admin_services import _audit

    _audit(
        session,
        principal,
        "season.transition",
        "season",
        str(current.id),
        "SUCCESS",
        {"new_season_id": str(next_season.id)},
    )
    session.commit()
    return {
        "archived": _season_summary(session, current),
        "current": season_meta(next_season),
    }


def season_detail(session: Session, season_id: str) -> dict[str, Any]:
    season = session.get(Season, season_id)
    if not season:
        raise DomainError("SEASON_NOT_FOUND", "Season not found.", 404)
    return _season_summary(session, season)
