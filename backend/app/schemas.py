from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class Meta(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: str


class SuccessResponse(BaseModel):
    data: dict[str, Any]
    meta: Meta


class ErrorDetail(BaseModel):
    code: str
    message: str
    fields: list[dict[str, str]] | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail
    meta: Meta


class LoginRequest(BaseModel):
    nik: str
    pin: str


class NicknameRequest(BaseModel):
    nickname: str


class GPSPointRequest(BaseModel):
    sequence: int
    latitude: float
    longitude: float
    recorded_at: str


class ActivityRequest(BaseModel):
    activity_id: str
    idempotency_key: str
    source_system: str = "manual"
    started_at: str
    ended_at: str
    duration_seconds: int
    distance_km: float
    device_time: str | None = None
    source_url: str | None = None
    gps_points: list[GPSPointRequest] = Field(default_factory=list)


class AttendanceRequest(BaseModel):
    qr_token: str


class StravaActivityRequest(BaseModel):
    activity_id: str
    athlete_id: str
    athlete: str | None = None
    activity_type: str | None = None
    start_date_utc: str
    activity_date_local: str | None = None
    timezone_name: str = "Asia/Jakarta"
    duration_seconds: int
    elapsed_time_seconds: int | None = None
    distance_km: float
    pace_seconds_per_km: float | None = None
    elevation_gain_meters: float | None = None
    source_url: str | None = None
    payload_version: str = "1"


class StravaIngestionRequest(BaseModel):
    source_system: str
    idempotency_key: str
    activities: list[StravaActivityRequest] = Field(default_factory=list)


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class AdminParticipantUpdate(BaseModel):
    nickname: str | None = None
    status: str | None = None
    guild_id: str | None = None


class AdminParticipantCreate(BaseModel):
    nik: str
    nickname: str
    pin: str


class AdminGuildRequest(BaseModel):
    name: str
    display_name: str | None = None
    division_name: str = "UAT Synthetic Division"


class AdminImportRequest(BaseModel):
    filename: str
    content: str


class AdminMappingRequest(BaseModel):
    athlete_id: str
    participant_id: str
    idempotency_key: str
    confirmed: bool = False


class AdminQuestRequest(BaseModel):
    name: str
    quest_type: str
    target_value: float
    unit: str
    reward_xp: int
    period_type: str = "daily"
    starts_at: str | None = None
    ends_at: str | None = None
    active: bool = True


class AdminEventRequest(BaseModel):
    name: str
    starts_at: str
    ends_at: str
    count_for_streak: bool = True
    status: str = "scheduled"
