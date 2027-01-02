from __future__ import annotations

import re
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from threading import Lock
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .models import (
    Activity,
    ActivityGPSPoint,
    AttendanceRecord,
    AttendanceRewardRule,
    Configuration,
    Division,
    Event,
    Guild,
    Level,
    Participant,
    ParticipantCredential,
    ParticipantMembership,
    Quest,
    QuestClaim,
    RewardTransaction,
    StreakFact,
    XPBalance,
    XPLedger,
)
from .security import hash_qr_token, hash_session_token, new_session_token, verify_pin

JAKARTA = ZoneInfo("Asia/Jakarta")
DEFAULT_XP_PER_KM = Decimal("10")
MIN_DISTANCE_VALID_RUN_KM = Decimal("1.0")
DEFAULT_ACTIVITY_CUTOFF_DATE = date(2027, 1, 1)
ACTIVITY_GAMEPLAY_LOCK_KEY = 481923
DEFAULT_NICKNAME_MIN_LENGTH = 3
DEFAULT_NICKNAME_MAX_LENGTH = 16
DEFAULT_NICKNAME_ALLOW_SPACES = True
DEFAULT_NICKNAME_ALLOW_NUMBERS = True

RUN_FEATURE_DEFAULTS = {
    "LIVE_RUN_ENABLED": False,
    "ACTIVITY_IMPORT_ENABLED": True,
    "ATTENDANCE_ENABLED": True,
    "ACTIVITY_HISTORY_ENABLED": True,
    "OCR_SUBMISSION_ENABLED": False,
}


class DomainError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400, fields=None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.fields = fields


class LoginRateLimiter:
    def __init__(self) -> None:
        self._lock = Lock()
        self._attempts: dict[str, list[datetime]] = defaultdict(list)

    def allowed(self, key: str, now: datetime, limit: int, window_seconds: int) -> bool:
        cutoff = now - timedelta(seconds=window_seconds)
        with self._lock:
            values = [value for value in self._attempts[key] if value > cutoff]
            self._attempts[key] = values
            if len(values) >= limit:
                return False
            values.append(now)
            return True

    def clear(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)


login_rate_limiter = LoginRateLimiter()


def utc_now() -> datetime:
    return datetime.now(UTC)


def normalize_nik(value: str) -> str:
    nik = value.strip()
    if not nik or len(nik) > 64 or any(char.isspace() for char in nik):
        raise DomainError("INVALID_CREDENTIALS", "NIK atau PIN tidak valid.")
    return nik


def _config_value(session: Session | None, key: str) -> str | None:
    if session is None:
        return None
    row = session.scalar(
        select(Configuration)
        .where(Configuration.config_key == key, Configuration.active.is_(True))
        .order_by(Configuration.version.desc())
    )
    return row.config_value.strip() if row and row.config_value is not None else None


def _config_int(session: Session | None, key: str, default: int) -> int:
    try:
        value = int(_config_value(session, key) or default)
    except (TypeError, ValueError):
        return default
    return value


def _config_bool(session: Session | None, key: str, default: bool) -> bool:
    value = (_config_value(session, key) or "").lower()
    if not value:
        return default
    return value in {"1", "true", "yes", "on", "enabled"}


def _config_date(session: Session | None, key: str, default: date) -> date:
    value = _config_value(session, key)
    if not value:
        return default
    try:
        return date.fromisoformat(value)
    except ValueError:
        return default


def nickname_rules(session: Session | None = None) -> dict[str, int | bool]:
    minimum = _config_int(session, "gameplay.nickname_min_length", DEFAULT_NICKNAME_MIN_LENGTH)
    maximum = _config_int(session, "gameplay.nickname_max_length", DEFAULT_NICKNAME_MAX_LENGTH)
    if minimum < 1:
        minimum = DEFAULT_NICKNAME_MIN_LENGTH
    if maximum < minimum:
        maximum = max(DEFAULT_NICKNAME_MAX_LENGTH, minimum)
    return {
        "min_length": minimum,
        "max_length": maximum,
        "allow_spaces": _config_bool(
            session, "gameplay.nickname_allow_spaces", DEFAULT_NICKNAME_ALLOW_SPACES
        ),
        "allow_numbers": _config_bool(
            session, "gameplay.nickname_allow_numbers", DEFAULT_NICKNAME_ALLOW_NUMBERS
        ),
    }


def normalize_nickname(value: str, session: Session | None = None) -> str:
    rules = nickname_rules(session)
    nickname = " ".join(value.strip().split()).upper()
    minimum = int(rules["min_length"])
    maximum = int(rules["max_length"])
    if not nickname or len(nickname) < minimum or len(nickname) > maximum:
        raise DomainError(
            "INVALID_NICKNAME",
            f"Nickname harus berisi {minimum}-{maximum} karakter.",
        )
    if not rules["allow_spaces"] and " " in nickname:
        raise DomainError("INVALID_NICKNAME", "Nickname tidak boleh mengandung spasi.")
    if not rules["allow_numbers"] and any(char.isdigit() for char in nickname):
        raise DomainError("INVALID_NICKNAME", "Nickname tidak boleh mengandung angka.")
    if not re.fullmatch(r"[A-Z0-9 ]+", nickname):
        raise DomainError(
            "INVALID_NICKNAME",
            "Nickname hanya boleh berisi huruf, angka, dan spasi.",
        )
    return nickname


def _active_level(session: Session, total_xp: int) -> Level:
    levels = session.scalars(
        select(Level).where(Level.active.is_(True)).order_by(Level.required_total_xp)
    ).all()
    if not levels:
        raise DomainError("LEVEL_CONFIG_EMPTY", "Level configuration is empty.", 500)
    current = levels[0]
    for level in levels:
        if level.required_total_xp <= total_xp:
            current = level
    return current


def level_payload(session: Session, total_xp: int) -> dict:
    levels = session.scalars(
        select(Level).where(Level.active.is_(True)).order_by(Level.required_total_xp)
    ).all()
    if not levels:
        raise DomainError("LEVEL_CONFIG_EMPTY", "Level configuration is empty.", 500)
    current = levels[0]
    for level in levels:
        if level.required_total_xp <= total_xp:
            current = level
    next_level = next((level for level in levels if level.required_total_xp > total_xp), None)
    return {
        "current_level": current.level,
        "current_level_name": current.name,
        "current_level_xp": current.required_total_xp,
        "next_level_xp": next_level.required_total_xp if next_level else None,
    }


def activity_xp(
    distance_km: Decimal | float, status: str, xp_per_km: Decimal = DEFAULT_XP_PER_KM
) -> int:
    if status.upper() != "COMPLETED" or distance_km <= 0 or xp_per_km < 0:
        return 0
    return int(
        (Decimal(str(distance_km)) * xp_per_km).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    )


def _config_decimal(session: Session, key: str, default: Decimal) -> Decimal:
    row = session.scalar(
        select(Configuration)
        .where(Configuration.config_key == key, Configuration.active.is_(True))
        .order_by(Configuration.version.desc())
    )
    if row is None:
        return default
    try:
        value = Decimal(row.config_value)
    except Exception:
        return default
    return value if value >= 0 else default


def _setting_field(
    value: str | int | bool | None,
    *,
    active: bool,
    editable: bool,
    unit: str,
    description: str,
) -> dict:
    return {
        "value": value,
        "active": active,
        "editable": editable,
        "unit": unit,
        "description": description,
    }


def gameplay_settings_payload(session: Session) -> dict:
    xp_per_km = _config_decimal(session, "gameplay.xp_per_km", DEFAULT_XP_PER_KM)
    minimum_valid_run = _config_decimal(
        session, "gameplay.min_distance_km", MIN_DISTANCE_VALID_RUN_KM
    )
    cutoff_date = activity_cutoff_date(session)
    ocr_limit = max(0, _config_int(session, "OCR_DAILY_SUBMISSION_LIMIT", 2))
    rules = nickname_rules(session)
    return {
        "experience_rules": {
            "xp_per_km": _setting_field(
                str(xp_per_km),
                active=True,
                editable=True,
                unit="XP / KM",
                description="Dipakai oleh activity ingestion dan quest berbasis XP.",
            ),
            "daily_base_xp_cap": _setting_field(
                None,
                active=False,
                editable=False,
                unit="XP / HARI",
                description="Belum memiliki consumer di backend saat ini; tidak mengubah XP.",
            ),
        },
        "activity_requirements": {
            "gameplay_cutoff_date": _setting_field(
                cutoff_date.isoformat(),
                active=True,
                editable=True,
                unit="ASIA/JAKARTA",
                description=(
                    "Activity sebelum tanggal ini tetap masuk history, tetapi tidak "
                    "berkontribusi ke gameplay progression."
                ),
            ),
            "minimum_valid_run_distance_km": _setting_field(
                str(minimum_valid_run),
                active=True,
                editable=True,
                unit="KM",
                description="Dipakai untuk menghitung progres quest TOTAL_RUNS.",
            ),
            "minimum_distance_to_earn_xp": _setting_field(
                None,
                active=False,
                editable=False,
                unit="KM",
                description=(
                    "Belum memiliki consumer di backend; activity_xp hanya mensyaratkan "
                    "distance > 0."
                ),
            ),
            "ocr_daily_submission_limit": _setting_field(
                ocr_limit,
                active=True,
                editable=True,
                unit="SUBMISSION / HARI",
                description=(
                    "Batas OCR submission yang dikonfirmasi per participant per hari Jakarta."
                ),
            ),
        },
        "adventurer_settings": {
            "min_length": int(rules["min_length"]),
            "max_length": int(rules["max_length"]),
            "allow_spaces": bool(rules["allow_spaces"]),
            "allow_numbers": bool(rules["allow_numbers"]),
            "description": (
                "Spasi awal/akhir dan spasi berulang dinormalisasi. "
                "Emoji dan simbol khusus selalu ditolak."
            ),
        },
        "configuration_audit": [
            {
                "key": "gameplay.xp_per_km",
                "status": "OFFICIAL_ACTIVE",
                "consumers": ["activity ingestion", "XP quest progress"],
            },
            {
                "key": "XP_PER_KM",
                "status": "UNCONSUMED_REDUNDANT",
                "consumers": [],
            },
            {
                "key": "DAILY_BASE_XP_CAP",
                "status": "UNCONSUMED",
                "consumers": [],
            },
            {
                "key": "gameplay.min_distance_km",
                "status": "OFFICIAL_ACTIVE",
                "consumers": ["TOTAL_RUNS quest progress"],
            },
            {
                "key": "gameplay.activity_cutoff_date",
                "status": "OFFICIAL_ACTIVE",
                "consumers": [
                    "activity eligibility",
                    "XP",
                    "quest progress",
                    "gameplay distance",
                    "season and guild contribution",
                    "leaderboard",
                ],
            },
            {
                "key": "MIN_DISTANCE_VALID_RUN_KM",
                "status": "CODE_DEFAULT",
                "consumers": ["fallback for gameplay.min_distance_km"],
            },
            {
                "key": "MIN_DISTANCE_XP_KM",
                "status": "UNCONSUMED",
                "consumers": [],
            },
            {
                "key": "NICKNAME_MAX_LENGTH",
                "status": "UNCONSUMED_REDUNDANT",
                "consumers": [],
            },
            {
                "key": "OCR_DAILY_SUBMISSION_LIMIT",
                "status": "OFFICIAL_ACTIVE",
                "consumers": ["OCR daily quota"],
            },
            {
                "key": "attendance.base_xp",
                "status": "BOOTSTRAP_ONLY",
                "consumers": [],
            },
        ],
    }


def configuration_enabled(session: Session, key: str, default: bool = False) -> bool:
    row = session.scalar(
        select(Configuration)
        .where(Configuration.config_key == key, Configuration.active.is_(True))
        .order_by(Configuration.version.desc())
    )
    if row is None:
        return default
    return row.config_value.strip().lower() in {"1", "true", "yes", "on", "enabled"}


def run_feature_flags(session: Session) -> dict[str, bool]:
    return {
        key: configuration_enabled(session, key, default)
        for key, default in RUN_FEATURE_DEFAULTS.items()
    }


def require_run_feature(session: Session, key: str) -> None:
    if not configuration_enabled(session, key, RUN_FEATURE_DEFAULTS.get(key, False)):
        raise DomainError("FEATURE_DISABLED", f"Feature {key} is currently disabled.", 403)


def _normalize_quest_type(value: str) -> str:
    aliases = {
        "DISTANCE_KM": "DISTANCE",
        "TOTAL_DISTANCE": "DISTANCE",
        "DISTANCE_TOTAL": "DISTANCE",
        "RUNS": "RUN_COUNT",
        "RUNCOUNT": "RUN_COUNT",
        "COUNT": "RUN_COUNT",
        "ACTIVITIES": "RUN_COUNT",
        "ACTIVITY_COUNT": "RUN_COUNT",
        "ACTIVE_DAYS": "RUN_DAYS",
        "LONGEST_RUN": "SINGLE_RUN",
        "DURATION_SEC": "DURATION",
        "DURATION_SECONDS": "DURATION",
        "TOTAL_DURATION": "DURATION",
        "TIME": "DURATION",
        "EXP": "XP",
        "TOTAL_XP": "XP",
        "EXPERIENCE": "XP",
        "EXPERIENCE_POINTS": "XP",
        "RUN_STREAK": "STREAK",
        "DAILY_STREAK": "STREAK",
        "CONSECUTIVE_DAYS": "STREAK",
    }
    normalized = str(value or "").strip().upper().replace("-", "_").replace(" ", "_")
    return aliases.get(normalized, normalized)


def local_date(value: datetime) -> date:
    return value.astimezone(JAKARTA).date()


def activity_cutoff_date(session: Session | None = None) -> date:
    return _config_date(
        session, "gameplay.activity_cutoff_date", DEFAULT_ACTIVITY_CUTOFF_DATE
    )


def activity_is_gameplay_eligible(session: Session, started_at: datetime) -> bool:
    return local_date(started_at) >= activity_cutoff_date(session)


def acquire_activity_gameplay_lock(session: Session) -> None:
    session.execute(select(func.pg_advisory_xact_lock(ACTIVITY_GAMEPLAY_LOCK_KEY)))


def period_key(quest: Quest, now: datetime | None = None) -> str:
    if quest.starts_at and quest.ends_at:
        starts = quest.starts_at.date().isoformat()
        ends = quest.ends_at.date().isoformat()
        return f"{quest.period_type}:{starts}:{ends}"
    current = (now or utc_now()).astimezone(JAKARTA)
    period = quest.period_type.lower()
    if period == "weekly":
        iso = current.isocalendar()
        return f"weekly:{iso.year}-W{iso.week:02d}"
    if period == "monthly":
        return f"monthly:{current.year:04d}-{current.month:02d}"
    return f"daily:{current.date().isoformat()}"


def in_quest_period(value: datetime, quest: Quest) -> bool:
    return (quest.starts_at is None or value >= quest.starts_at) and (
        quest.ends_at is None or value <= quest.ends_at
    )


def participant_context(session: Session, participant: Participant) -> dict:
    membership = session.scalars(
        select(ParticipantMembership)
        .where(
            ParticipantMembership.participant_id == participant.id,
            ParticipantMembership.current.is_(True),
        )
        .order_by(ParticipantMembership.valid_from.desc())
    ).first()
    guild = session.get(Guild, membership.guild_id) if membership else None
    division = session.get(Division, membership.division_id) if membership else None
    return {
        "id": str(participant.public_id),
        "nik": participant.nik,
        "nickname": participant.nickname,
        "status": participant.status.upper(),
        "division": division.name if division else None,
        "guild": guild.display_name or guild.name if guild else None,
    }


def stats_payload(
    session: Session, participant: Participant, *, include_season: bool = False
) -> dict:
    balance = session.get(XPBalance, participant.id)
    total_xp = balance.total_xp if balance else 0
    activity_count, distance, duration = session.execute(
        select(
            func.count(Activity.id),
            func.coalesce(func.sum(Activity.distance_km), 0),
            func.coalesce(func.sum(Activity.duration_seconds), 0),
        ).where(
            Activity.participant_id == participant.id,
            Activity.status == "accepted",
            Activity.gameplay_eligible.is_(True),
        )
    ).one()
    level = level_payload(session, total_xp)
    result = {
        "total_xp": total_xp,
        "current_level": level["current_level"],
        "current_level_name": level["current_level_name"],
        "current_level_xp": level["current_level_xp"],
        "next_level_xp": level["next_level_xp"],
        "total_activities": int(activity_count or 0),
        "total_distance_km": float(distance or 0),
        "total_duration_seconds": int(duration or 0),
    }
    if include_season:
        from .season_services import participant_season_snapshot

        result["season"] = participant_season_snapshot(session, participant)
    return result


def login(
    session: Session,
    nik_value: str,
    pin: str,
    client_key: str,
    now: datetime,
    limit: int,
    window: int,
    ttl_seconds: int = 30 * 24 * 60 * 60,
) -> tuple[Participant, str]:
    nik = normalize_nik(nik_value)
    if not pin.isdigit() or len(pin) != 4:
        raise DomainError("INVALID_CREDENTIALS", "NIK atau PIN tidak valid.", 401)
    if not login_rate_limiter.allowed(client_key, now, limit, window):
        raise DomainError("RATE_LIMITED", "Terlalu banyak percobaan login. Coba lagi nanti.", 429)
    participant = session.scalar(select(Participant).where(Participant.nik == nik))
    credential = (
        session.scalar(
            select(ParticipantCredential).where(
                ParticipantCredential.participant_id == participant.id
            )
        )
        if participant
        else None
    )
    if not participant or not credential or not verify_pin(pin, credential.credential_hash):
        raise DomainError("INVALID_CREDENTIALS", "NIK atau PIN tidak valid.", 401)
    if participant.status.lower() != "active":
        raise DomainError("ACCOUNT_INACTIVE", "Akun ORA tidak aktif.", 403)
    login_rate_limiter.clear(client_key)
    token = new_session_token()
    from .models import ParticipantSession

    session.add(
        ParticipantSession(
            participant_id=participant.id,
            token_hash=hash_session_token(token),
            issued_at=now,
            expires_at=now + timedelta(seconds=ttl_seconds),
        )
    )
    session.commit()
    return participant, token


def current_participant(session: Session, token: str | None) -> Participant:
    if not token:
        raise DomainError("UNAUTHORIZED", "Session token wajib diisi.", 401)
    from .models import ParticipantSession

    record = session.scalar(
        select(ParticipantSession).where(ParticipantSession.token_hash == hash_session_token(token))
    )
    if not record or record.revoked_at or record.expires_at <= utc_now():
        raise DomainError("SESSION_EXPIRED", "Sesi telah berakhir. Silakan login kembali.", 401)
    participant = session.get(Participant, record.participant_id)
    if not participant or participant.status.lower() != "active":
        raise DomainError("ACCOUNT_INACTIVE", "Akun ORA tidak aktif.", 403)
    return participant


def logout(session: Session, token: str | None) -> None:
    if token:
        from .models import ParticipantSession

        record = session.scalar(
            select(ParticipantSession).where(
                ParticipantSession.token_hash == hash_session_token(token)
            )
        )
        if record and not record.revoked_at:
            record.revoked_at = utc_now()
            session.commit()


def update_nickname(session: Session, participant: Participant, raw: str) -> Participant:
    nickname = normalize_nickname(raw, session)
    existing = session.scalar(
        select(Participant).where(
            func.lower(Participant.nickname) == nickname.lower(), Participant.id != participant.id
        )
    )
    if existing:
        raise DomainError("NICKNAME_TAKEN", "Nickname sudah digunakan participant lain.", 409)
    participant.nickname = nickname
    session.commit()
    return participant


def _ensure_balance(session: Session, participant_id) -> XPBalance:
    balance = session.scalar(
        select(XPBalance).where(XPBalance.participant_id == participant_id).with_for_update()
    )
    if balance is None:
        balance = XPBalance(participant_id=participant_id, total_xp=0, current_level=1)
        session.add(balance)
        session.flush()
    return balance


def _grant_xp(
    session: Session,
    participant: Participant,
    xp: int,
    source_entity: str,
    source_id: str,
    business_key: str,
    reward_type: str,
    occurred_at: datetime,
    metadata: dict | None = None,
    *,
    season_at: datetime | None = None,
) -> None:
    if xp < 0:
        raise DomainError("INVALID_REWARD", "XP reward cannot be negative.", 500)
    session.add(
        XPLedger(
            participant_id=participant.id,
            entry_type=reward_type,
            source_entity=source_entity,
            source_id=source_id,
            business_key=business_key,
            xp_delta=xp,
            rule_version="legacy-parity-v1",
            occurred_at=occurred_at,
            created_by="ora-next-g",
            metadata_json=metadata,
        )
    )
    session.add(
        RewardTransaction(
            participant_id=participant.id,
            business_key=f"reward:{business_key}",
            source_entity=source_entity,
            source_id=source_id,
            reward_type=reward_type,
            xp_delta=xp,
            occurred_at=occurred_at,
            created_by="ora-next-g",
            metadata_json=metadata,
        )
    )
    balance = _ensure_balance(session, participant.id)
    balance.total_xp += xp
    balance.current_level = _active_level(session, balance.total_xp).level
    balance.recalculated_at = utc_now()
    from .season_services import add_season_xp

    add_season_xp(session, participant, xp, season_at or occurred_at)


def submit_activity(session: Session, participant: Participant, payload: dict) -> dict:
    activity_id = str(payload.get("activity_id", "")).strip()
    idempotency_key = str(payload.get("idempotency_key", "")).strip()
    if not activity_id or not idempotency_key:
        raise DomainError("MISSING_ACTIVITY_ID", "activity_id dan idempotency_key wajib diisi.")
    source_system = str(payload.get("source_system", "manual")).strip().lower()
    if source_system not in {
        "manual",
        "gps",
        "offline",
        "strava_sync",
        "strava_import",
        "ocr_import",
    }:
        raise DomainError(
            "UNSUPPORTED_ACTIVITY_SOURCE",
            "Supported sources are manual, gps, offline, strava_sync, and strava_import.",
        )
    started_at = payload.get("started_at")
    ended_at = payload.get("ended_at")
    if (
        not isinstance(started_at, datetime)
        or not isinstance(ended_at, datetime)
        or ended_at < started_at
    ):
        raise DomainError("INVALID_ACTIVITY_TIME", "Activity start/end time is invalid.")
    duration = int(payload.get("duration_seconds", 0))
    distance = Decimal(str(payload.get("distance_km", 0)))
    if duration <= 0 or distance <= 0:
        raise DomainError(
            "INVALID_ACTIVITY_MEASURE", "Duration and distance must be greater than zero."
        )
    acquire_activity_gameplay_lock(session)
    gameplay_eligible = activity_is_gameplay_eligible(session, started_at)
    existing = session.scalar(
        select(Activity).where(
            or_(
                Activity.idempotency_key == idempotency_key,
                Activity.source_activity_id == activity_id,
            )
        )
    )
    if existing:
        return {"status": "DUPLICATE", "activity_id": str(existing.id), "xp_awarded": 0}
    if source_system in {"gps", "offline"}:
        require_run_feature(session, "LIVE_RUN_ENABLED")
    activity = Activity(
        participant_id=participant.id,
        source_system=source_system,
        source_activity_id=activity_id,
        source_athlete_id=payload.get("athlete_id"),
        idempotency_key=idempotency_key,
        started_at=started_at,
        ended_at=ended_at,
        duration_seconds=duration,
        distance_km=distance,
        avg_pace_seconds_per_km=(Decimal(duration) / distance if distance else None),
        status="accepted",
        gameplay_eligible=gameplay_eligible,
        device_time=payload.get("device_time"),
        source_url=payload.get("source_url"),
    )
    session.add(activity)
    session.flush()
    if gameplay_eligible:
        from .season_services import add_season_activity

        add_season_activity(session, participant, distance, started_at)
    for point in payload.get("gps_points", []) or []:
        session.add(ActivityGPSPoint(activity_id=activity.id, **point))
    xp = 0
    if gameplay_eligible:
        xp = activity_xp(
            distance,
            "COMPLETED",
            _config_decimal(session, "gameplay.xp_per_km", DEFAULT_XP_PER_KM),
        )
        _grant_xp(
            session,
            participant,
            xp,
            "activity",
            str(activity.id),
            f"activity:{activity.id}",
            "activity",
            ended_at,
            season_at=started_at,
        )
        streak_day = local_date(ended_at)
        if not session.scalar(
            select(StreakFact).where(
                StreakFact.participant_id == participant.id,
                StreakFact.streak_type == "activity",
                StreakFact.date_key == streak_day,
            )
        ):
            session.add(
                StreakFact(
                    participant_id=participant.id,
                    streak_type="activity",
                    date_key=streak_day,
                    count=1,
                    source_entity="activity",
                    source_id=str(activity.id),
                )
            )
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = session.scalar(
            select(Activity).where(
                or_(
                    Activity.idempotency_key == idempotency_key,
                    Activity.source_activity_id == activity_id,
                )
            )
        )
        if existing:
            return {"status": "DUPLICATE", "activity_id": str(existing.id), "xp_awarded": 0}
        raise
    return {
        "status": "SAVED",
        "activity_id": str(activity.id),
        "xp_awarded": xp,
        "gameplay_eligible": gameplay_eligible,
        "history_only": not gameplay_eligible,
    }


def activity_payload(activity: Activity) -> dict:
    return {
        "id": str(activity.id),
        "activity_id": activity.source_activity_id,
        "athlete_id": activity.source_athlete_id,
        "activity_type": "RUN",
        "source_system": activity.source_system,
        "started_at": activity.started_at.isoformat(),
        "ended_at": activity.ended_at.isoformat() if activity.ended_at else None,
        "duration_seconds": activity.duration_seconds,
        "distance_km": float(activity.distance_km),
        "avg_pace_seconds_per_km": float(activity.avg_pace_seconds_per_km)
        if activity.avg_pace_seconds_per_km
        else None,
        "status": activity.status,
        "gameplay_eligible": bool(activity.gameplay_eligible),
        "history_only": not activity.gameplay_eligible,
        "source_url": activity.source_url,
    }


def activity_history(session: Session, participant: Participant, limit: int, offset: int) -> dict:
    limit = min(max(limit, 1), 100)
    offset = max(offset, 0)
    query = (
        select(Activity)
        .where(Activity.participant_id == participant.id)
        .order_by(Activity.started_at.desc())
    )
    rows = session.scalars(query.offset(offset).limit(limit)).all()
    total = (
        session.scalar(
            select(func.count(Activity.id)).where(Activity.participant_id == participant.id)
        )
        or 0
    )
    return {
        "activities": [activity_payload(row) for row in rows],
        "total": int(total),
        "limit": limit,
        "offset": offset,
    }


def _participant_activities(session: Session, participant_id) -> list[Activity]:
    return session.scalars(
        select(Activity).where(
            Activity.participant_id == participant_id,
            Activity.status == "accepted",
            Activity.gameplay_eligible.is_(True),
        )
    ).all()


def _attendance_records(session: Session, participant_id) -> list[AttendanceRecord]:
    return session.scalars(
        select(AttendanceRecord).where(
            AttendanceRecord.participant_id == participant_id,
            AttendanceRecord.validation_status == "valid",
        )
    ).all()


def _attendance_streak(records: list[AttendanceRecord], events: dict) -> int:
    current = longest = 0
    for record in sorted(records, key=lambda item: events[item.event_id].starts_at):
        if not events[record.event_id].count_for_streak:
            continue
        current += 1
        longest = max(longest, current)
    return longest


def _quest_progress(session: Session, participant: Participant, quest: Quest) -> dict:
    activities = [
        item
        for item in _participant_activities(session, participant.id)
        if in_quest_period(item.started_at, quest)
    ]
    records = _attendance_records(session, participant.id)
    event_map = {
        event.id: event
        for event in session.scalars(
            select(Event).where(Event.id.in_([record.event_id for record in records]))
        ).all()
    }
    records = [
        record
        for record in records
        if record.event_id in event_map
        and in_quest_period(event_map[record.event_id].starts_at, quest)
    ]
    kind = _normalize_quest_type(quest.quest_type)
    if kind in {"DISTANCE", "TOTAL_DISTANCE"}:
        progress = sum((item.distance_km for item in activities), Decimal("0"))
    elif kind in {"RUN_COUNT", "ACTIVITIES", "COUNT"}:
        progress = Decimal(len(activities))
    elif kind == "TOTAL_RUNS":
        minimum_distance = _config_decimal(
            session, "gameplay.min_distance_km", MIN_DISTANCE_VALID_RUN_KM
        )
        progress = Decimal(sum(item.distance_km >= minimum_distance for item in activities))
    elif kind == "RUN_DAYS":
        progress = Decimal(
            len({local_date(item.started_at) for item in activities})
        )
    elif kind == "SINGLE_RUN":
        progress = max((item.distance_km for item in activities), default=Decimal("0"))
    elif kind == "DURATION":
        progress = Decimal(sum(item.duration_seconds for item in activities))
    elif kind == "XP":
        xp_per_km = _config_decimal(session, "gameplay.xp_per_km", DEFAULT_XP_PER_KM)
        progress = Decimal(
            sum(activity_xp(item.distance_km, "COMPLETED", xp_per_km) for item in activities)
        )
    elif kind == "STREAK":
        dates = sorted({local_date(item.started_at) for item in activities})
        longest = current = 0
        previous = None
        for day in dates:
            current = current + 1 if previous and day == previous + timedelta(days=1) else 1
            longest = max(longest, current)
            previous = day
        progress = Decimal(longest)
    elif kind == "ATTENDANCE":
        if quest.unit.upper() == "STREAK":
            progress = Decimal(_attendance_streak(records, event_map))
        else:
            progress = Decimal(
                len(
                    {
                        str(record.event_id)
                        for record in records
                        if event_map[record.event_id].count_for_streak
                    }
                )
            )
    elif kind == "GUILD_DISTANCE":
        membership = session.scalars(
            select(ParticipantMembership)
            .where(
                ParticipantMembership.participant_id == participant.id,
                ParticipantMembership.current.is_(True),
            )
            .order_by(ParticipantMembership.valid_from.desc())
        ).first()
        if not membership:
            progress = Decimal("0")
        else:
            member_ids = (
                select(ParticipantMembership.participant_id)
                .join(Participant, Participant.id == ParticipantMembership.participant_id)
                .where(
                    ParticipantMembership.guild_id == membership.guild_id,
                    ParticipantMembership.current.is_(True),
                    func.lower(Participant.status) == "active",
                )
            )
            guild_activity_filters = [
                Activity.participant_id.in_(member_ids),
                Activity.status == "accepted",
                Activity.gameplay_eligible.is_(True),
            ]
            if quest.starts_at:
                guild_activity_filters.append(Activity.started_at >= quest.starts_at)
            if quest.ends_at:
                guild_activity_filters.append(Activity.started_at <= quest.ends_at)
            progress = session.scalar(
                select(func.coalesce(func.sum(Activity.distance_km), 0)).where(
                    *guild_activity_filters
                )
            ) or Decimal("0")
    else:
        raise DomainError("QUEST_TYPE_UNSUPPORTED", "Quest type is not supported.")
    progress = Decimal(progress).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
    target = Decimal(str(quest.target_value))
    completed = target > 0 and progress >= target
    claim_key = period_key(quest)
    claim = session.scalar(
        select(QuestClaim).where(
            QuestClaim.participant_id == participant.id,
            QuestClaim.quest_id == quest.id,
            QuestClaim.period_key == claim_key,
        )
    )
    return {
        "id": str(quest.id),
        "name": quest.name,
        "quest_type": quest.quest_type,
        "target_value": float(target),
        "unit": quest.unit,
        "reward_xp": quest.reward_xp,
        "reward_title_id": quest.reward_title_id,
        "reward_aura_id": quest.reward_aura_id,
        "period_type": quest.period_type,
        "starts_at": quest.starts_at.isoformat() if quest.starts_at else None,
        "ends_at": quest.ends_at.isoformat() if quest.ends_at else None,
        "progress": float(progress),
        "progress_percent": min(100, float(progress / target * 100)) if target > 0 else 0,
        "completed": completed,
        "claimed": claim is not None,
        "claim_id": str(claim.id) if claim else None,
        "claimable": completed and claim is None and kind != "GUILD_DISTANCE",
        "claim_blocked_reason": (
            "NO_GUILD"
            if kind == "GUILD_DISTANCE"
            and not session.scalar(
                select(ParticipantMembership).where(
                    ParticipantMembership.participant_id == participant.id,
                    ParticipantMembership.current.is_(True),
                )
            )
            else "GUILD_REWARD_NOT_READY"
            if kind == "GUILD_DISTANCE"
            else None
        ),
    }


def quest_progress(session: Session, participant: Participant) -> list[dict]:
    now = utc_now()
    quests = session.scalars(
        select(Quest).where(Quest.active.is_(True), Quest.archived.is_(False))
    ).all()
    return [
        _quest_progress(session, participant, quest)
        for quest in quests
        if (quest.starts_at is None or quest.starts_at <= now)
        and (quest.ends_at is None or quest.ends_at >= now)
    ]


def claim_quest(session: Session, participant: Participant, quest_id: str) -> dict:
    quest = session.get(Quest, quest_id)
    if not quest or not quest.active:
        raise DomainError("QUEST_NOT_ACTIVE", "Quest tidak ditemukan atau sudah tidak aktif.")
    progress = _quest_progress(session, participant, quest)
    if progress["claimed"]:
        return {"status": "ALREADY_CLAIMED", "claim_id": progress["claim_id"], "xp_awarded": 0}
    if not progress["completed"] or not progress["claimable"]:
        raise DomainError("QUEST_NOT_COMPLETED", "Quest belum selesai.")
    key = period_key(quest)
    business_key = f"quest:{participant.id}:{quest.id}:{key}"
    legacy_business_key = f"quest:{quest.id}:{key}"

    def recover_existing_reward(reward: RewardTransaction) -> dict:
        if quest.reward_title_id:
            from .title_services import grant_title

            grant_title(
                session,
                participant,
                quest.reward_title_id,
                source="QUEST_REWARD",
                reward_reference=business_key,
            )
        if quest.reward_aura_id:
            from .aura_services import grant_quest_aura

            grant_quest_aura(session, participant, quest.reward_aura_id)
        recovered = QuestClaim(
            participant_id=participant.id,
            quest_id=quest.id,
            period_key=key,
            reward_xp=reward.xp_delta,
            status="claimed",
        )
        session.add(recovered)
        try:
            session.flush()
            session.commit()
        except IntegrityError:
            session.rollback()
            existing_claim = session.scalar(
                select(QuestClaim).where(
                    QuestClaim.participant_id == participant.id,
                    QuestClaim.quest_id == quest.id,
                    QuestClaim.period_key == key,
                )
            )
            if existing_claim:
                return {
                    "status": "ALREADY_CLAIMED",
                    "claim_id": str(existing_claim.id),
                    "xp_awarded": 0,
                }
            raise
        return {"status": "ALREADY_CLAIMED", "claim_id": str(recovered.id), "xp_awarded": 0}

    existing_reward = session.scalar(
        select(RewardTransaction).where(
            RewardTransaction.participant_id == participant.id,
            RewardTransaction.business_key.in_(
                [f"reward:{business_key}", f"reward:{legacy_business_key}"]
            ),
        )
    )
    if existing_reward:
        return recover_existing_reward(existing_reward)

    claim = QuestClaim(
        participant_id=participant.id,
        quest_id=quest.id,
        period_key=key,
        reward_xp=quest.reward_xp,
        status="claimed",
    )
    session.add(claim)
    session.flush()
    _grant_xp(
        session,
        participant,
        quest.reward_xp,
        "quest",
        str(quest.id),
        business_key,
        "quest",
        utc_now(),
    )
    if quest.reward_title_id:
        from .title_services import grant_title

        grant_title(
            session,
            participant,
            quest.reward_title_id,
            source="QUEST_REWARD",
            reward_reference=business_key,
        )
    if quest.reward_aura_id:
        from .aura_services import grant_quest_aura

        grant_quest_aura(session, participant, quest.reward_aura_id)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = session.scalar(
            select(QuestClaim).where(
                QuestClaim.participant_id == participant.id,
                QuestClaim.quest_id == quest.id,
                QuestClaim.period_key == key,
            )
        )
        if existing:
            return {"status": "ALREADY_CLAIMED", "claim_id": str(existing.id), "xp_awarded": 0}
        existing_reward = session.scalar(
            select(RewardTransaction).where(
                RewardTransaction.participant_id == participant.id,
                RewardTransaction.business_key.in_(
                    [f"reward:{business_key}", f"reward:{legacy_business_key}"]
                ),
            )
        )
        if existing_reward:
            return recover_existing_reward(existing_reward)
        raise
    return {"status": "CLAIMED", "claim_id": str(claim.id), "xp_awarded": quest.reward_xp}


def check_in(session: Session, participant: Participant, qr_token: str) -> dict:
    if not qr_token.strip():
        raise DomainError("INVALID_QR", "QR token is required.")
    event = session.scalar(
        select(Event).where(Event.qr_token_hash == hash_qr_token(qr_token.strip()))
    )
    if not event:
        return {"status": "INVALID_QR"}
    now = utc_now()
    if event.status.upper() != "ACTIVE":
        return {"status": "EVENT_INACTIVE", "event_id": str(event.id)}
    if now < event.starts_at:
        return {"status": "EVENT_NOT_STARTED", "event_id": str(event.id)}
    if now > event.ends_at:
        return {"status": "EVENT_CLOSED", "event_id": str(event.id)}
    existing = session.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.event_id == event.id, AttendanceRecord.participant_id == participant.id
        )
    )
    if existing:
        return {
            "status": "ALREADY_CHECKED_IN",
            "event_id": str(event.id),
            "attendance_id": str(existing.id),
            "xp_awarded": 0,
        }
    prior_events = session.execute(
        select(Event, AttendanceRecord)
        .join(AttendanceRecord, AttendanceRecord.event_id == Event.id)
        .where(
            AttendanceRecord.participant_id == participant.id,
            AttendanceRecord.validation_status == "valid",
            Event.count_for_streak.is_(True),
            func.upper(Event.status).in_(["ACTIVE", "COMPLETED"]),
            Event.starts_at < event.starts_at,
        )
        .order_by(Event.starts_at.desc())
    ).all()
    streak = 1
    expected = event.starts_at
    for prior_event, _ in prior_events:
        if prior_event.starts_at < expected:
            streak += 1
            expected = prior_event.starts_at
        else:
            break
    rules = session.scalars(
        select(AttendanceRewardRule).where(
            func.lower(AttendanceRewardRule.status) == "active",
            or_(AttendanceRewardRule.event_id.is_(None), AttendanceRewardRule.event_id == event.id),
        )
    ).all()
    event_base_rules = [
        rule
        for rule in rules
        if rule.event_id == event.id and rule.reward_type.upper() == "BASE" and rule.milestone == 1
    ]
    base_rules = event_base_rules or [
        rule
        for rule in rules
        if rule.event_id is None and rule.reward_type.upper() == "BASE" and rule.milestone == 1
    ]
    if len(base_rules) != 1:
        raise DomainError(
            "CONFIG_ERROR", "Exactly one active base attendance reward is required.", 500
        )
    base_xp = base_rules[0].xp_delta
    event_bonus = next(
        (
            rule.xp_delta
            for rule in rules
            if rule.event_id == event.id
            and rule.reward_type.upper() == "STREAK"
            and rule.milestone == streak
        ),
        None,
    )
    bonus = (
        event_bonus
        if event_bonus is not None
        else next(
            (
                rule.xp_delta
                for rule in rules
                if rule.event_id is None
                and rule.reward_type.upper() == "STREAK"
                and rule.milestone == streak
            ),
            0,
        )
    )
    total = base_xp + bonus
    record = AttendanceRecord(
        event_id=event.id,
        participant_id=participant.id,
        checked_in_at=now,
        validation_status="valid",
    )
    session.add(record)
    session.flush()
    streak_fact = session.scalar(
        select(StreakFact).where(
            StreakFact.participant_id == participant.id,
            StreakFact.streak_type == "attendance",
            StreakFact.date_key == local_date(event.starts_at),
        )
    )
    if streak_fact:
        streak_fact.count = max(streak_fact.count, streak)
    else:
        session.add(
            StreakFact(
                participant_id=participant.id,
                streak_type="attendance",
                date_key=local_date(event.starts_at),
                count=streak,
                source_entity="event",
                source_id=str(event.id),
            )
        )
    _grant_xp(
        session,
        participant,
        total,
        "attendance",
        str(event.id),
        f"attendance:{event.id}",
        "attendance",
        now,
        {"base_xp": base_xp, "streak_count": streak, "streak_bonus_xp": bonus},
    )
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = session.scalar(
            select(AttendanceRecord).where(
                AttendanceRecord.event_id == event.id,
                AttendanceRecord.participant_id == participant.id,
            )
        )
        if existing:
            return {
                "status": "ALREADY_CHECKED_IN",
                "event_id": str(event.id),
                "attendance_id": str(existing.id),
                "xp_awarded": 0,
            }
        raise
    return {
        "status": "SUCCESS",
        "event_id": str(event.id),
        "event_name": event.name,
        "attendance_id": str(record.id),
        "streak_count": streak,
        "base_xp": base_xp,
        "streak_bonus_xp": bonus,
        "xp_awarded": total,
    }


def _roster(session: Session) -> list[dict]:
    participants = session.scalars(
        select(Participant).where(func.lower(Participant.status) == "active")
    ).all()
    result = []
    for participant in participants:
        membership = session.scalars(
            select(ParticipantMembership)
            .where(
                ParticipantMembership.participant_id == participant.id,
                ParticipantMembership.current.is_(True),
            )
            .order_by(ParticipantMembership.valid_from.desc())
        ).first()
        guild = session.get(Guild, membership.guild_id) if membership else None
        stats = stats_payload(session, participant)
        result.append(
            {"participant": participant, "guild": guild, "stats": stats, "membership": membership}
        )
    return result


def leaderboard(session: Session, participant: Participant, scope: str, metric: str) -> dict:
    scope = scope.upper()
    metric = metric.upper()
    if scope not in {"GLOBAL", "GUILD"} or metric not in {
        "TOTAL_XP",
        "TOTAL_DISTANCE",
        "TOTAL_ACTIVITIES",
    }:
        raise DomainError("INVALID_LEADERBOARD", "Leaderboard scope or metric is not supported.")
    current_membership = session.scalars(
        select(ParticipantMembership).where(
            ParticipantMembership.participant_id == participant.id,
            ParticipantMembership.current.is_(True),
        )
    ).first()
    guild_id = current_membership.guild_id if current_membership else None
    roster = [
        item
        for item in _roster(session)
        if scope == "GLOBAL"
        or (guild_id and item["membership"] and item["membership"].guild_id == guild_id)
    ]
    key = {
        "TOTAL_XP": "total_xp",
        "TOTAL_DISTANCE": "total_distance_km",
        "TOTAL_ACTIVITIES": "total_activities",
    }[metric]
    roster.sort(
        key=lambda item: (
            -item["stats"][key],
            (item["participant"].nickname or ""),
            item["participant"].nik,
        )
    )
    entries = [
        {
            "rank": index + 1,
            "nickname": item["participant"].nickname or item["participant"].nik,
            "nik": item["participant"].nik,
            "division": item["guild"].display_name if item["guild"] else None,
            "guild": item["guild"].display_name if item["guild"] else None,
            "guild_emblem": "/local-ora-assets/guild.png",
            "total_xp": item["stats"]["total_xp"],
            "total_distance_km": item["stats"]["total_distance_km"],
            "total_activities": item["stats"]["total_activities"],
            "current_level": item["stats"]["current_level"],
        }
        for index, item in enumerate(roster)
    ]
    current = next((entry for entry in entries if entry["nik"] == participant.nik), None)
    return {
        "scope": scope,
        "metric": metric,
        "entries": entries[:50],
        "current_user_rank": current["rank"] if current else None,
    }


def guild_summary(session: Session, participant: Participant, ranking: str = "LIFETIME") -> dict:
    membership = session.scalars(
        select(ParticipantMembership).where(
            ParticipantMembership.participant_id == participant.id,
            ParticipantMembership.current.is_(True),
        )
    ).first()
    guild = session.get(Guild, membership.guild_id) if membership else None
    members = [
        item
        for item in _roster(session)
        if membership and item["membership"] and item["membership"].guild_id == membership.guild_id
    ]
    ranking_mode = ranking.upper()
    if ranking_mode == "SEASON":
        from .season_services import season_guild_rankings, season_meta

        season_rankings, season = season_guild_rankings(session)
        if season:
            from .models import SeasonParticipantStat

            season_stats = {
                row.participant_id: row
                for row in session.scalars(
                    select(SeasonParticipantStat).where(
                        SeasonParticipantStat.season_id == season.id
                    )
                ).all()
            }
            current_guild_row = next(
                (
                    row
                    for row in season_rankings
                    if row["guild_id"] == (str(guild.id) if guild else None)
                ),
                None,
            )
            return {
                "status": "ACTIVE" if guild else "NO_GUILD",
                "ranking": "SEASON",
                "season": season_meta(season),
                "guild": {
                    "id": str(guild.id),
                    "name": guild.display_name or guild.name,
                    "emblem": "/local-ora-assets/guild.png",
                    "member_count": current_guild_row["member_count"] if current_guild_row else 0,
                    "total_xp": current_guild_row["season_xp"] if current_guild_row else 0,
                    "total_distance_km": current_guild_row["season_distance_km"] if current_guild_row else 0.0,
                    "total_activities": current_guild_row["season_activity_count"] if current_guild_row else 0,
                }
                if guild
                else None,
                "members": [
                    {
                        "nickname": item["participant"].nickname or item["participant"].nik,
                        "total_xp": int(season_stats.get(item["participant"].id).season_xp)
                        if season_stats.get(item["participant"].id)
                        else 0,
                        "current_level": item["stats"]["current_level"],
                        "total_distance_km": float(
                            season_stats.get(item["participant"].id).season_distance_km
                        )
                        if season_stats.get(item["participant"].id)
                        else 0.0,
                    }
                    for item in members
                ],
                "guild_rankings": [
                    {
                        "rank": row["rank"],
                        "id": row["guild_id"] or "NO_GUILD",
                        "emblem": "/local-ora-assets/guild.png",
                        "name": row["name"],
                        "member_count": row["member_count"],
                        "total_xp": row["season_xp"],
                        "total_distance_km": row["season_distance_km"],
                        "season_xp": row["season_xp"],
                        "season_distance_km": row["season_distance_km"],
                        "season_activity_count": row["season_activity_count"],
                    }
                    for row in season_rankings[:50]
                ],
            }

    guild_rankings = []
    for guild_row in session.scalars(
        select(Guild).where(func.lower(Guild.status) == "active").order_by(Guild.name)
    ).all():
        roster = [
            item
            for item in _roster(session)
            if item["membership"] and item["membership"].guild_id == guild_row.id
        ]
        guild_rankings.append(
            {
                "id": str(guild_row.id),
                "emblem": "/local-ora-assets/guild.png",
                "name": guild_row.display_name or guild_row.name,
                "member_count": len(roster),
                "total_xp": sum(item["stats"]["total_xp"] for item in roster),
                "total_distance_km": sum(item["stats"]["total_distance_km"] for item in roster),
            }
        )
    guild_rankings.sort(key=lambda item: (-item["total_xp"], item["name"]))
    for index, item in enumerate(guild_rankings, 1):
        item["rank"] = index
    return {
        "status": "ACTIVE" if guild else "NO_GUILD",
        "ranking": "LIFETIME",
        "season": None,
        "guild": {
            "id": str(guild.id),
            "name": guild.display_name or guild.name,
            "emblem": "/local-ora-assets/guild.png",
            "member_count": len(members),
            "total_xp": sum(item["stats"]["total_xp"] for item in members),
            "total_distance_km": sum(item["stats"]["total_distance_km"] for item in members),
            "total_activities": sum(item["stats"]["total_activities"] for item in members),
        }
        if guild
        else None,
        "members": [
            {
                "nickname": item["participant"].nickname or item["participant"].nik,
                "total_xp": item["stats"]["total_xp"],
                "current_level": item["stats"]["current_level"],
                "total_distance_km": item["stats"]["total_distance_km"],
            }
            for item in members
        ],
        "guild_rankings": guild_rankings,
    }
