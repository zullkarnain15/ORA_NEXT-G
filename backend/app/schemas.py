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
