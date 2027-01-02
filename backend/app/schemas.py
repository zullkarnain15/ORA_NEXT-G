from datetime import date
from decimal import Decimal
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


class AuraSelectionRequest(BaseModel):
    type: str
    color: str


class CharacterEquipmentRequest(BaseModel):
    mode: str
    character_id: str | None = None
    primary_aura_id: str | None = None
    secondary_aura_id: str | None = None
    head_accessory_id: str | None = None
    wings_id: str | None = None
    aura: AuraSelectionRequest | None = None
    secondary_aura: AuraSelectionRequest | None = None
    head_effect_id: str | None = None
    storm_aura_id: str | None = None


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


class ActivityImportLinkRequest(BaseModel):
    url: str = Field(min_length=12, max_length=500)


class StravaVerificationDecisionRequest(BaseModel):
    confirm_change: bool = False


class StravaVerificationRejectRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class ActivityImportRejectRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class ActivityImportBulkRequest(BaseModel):
    submission_ids: list[str] = Field(min_length=1, max_length=100)
    reason: str | None = Field(default=None, max_length=500)


class OCRCorrectionRequest(BaseModel):
    activity_date: str | None = None
    distance_km: float | None = Field(default=None, gt=0)
    duration_seconds: int | None = Field(default=None, gt=0)
    activity_start_time: str | None = None
    activity_title: str | None = None
    athlete_name: str | None = None


class OCRApprovalRequest(BaseModel):
    reason: str | None = Field(default=None, min_length=3, max_length=500)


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


class StravaAthleteRequest(BaseModel):
    athlete_id: str
    athlete_name: str | None = None


class StravaIngestionRequest(BaseModel):
    source_system: str
    idempotency_key: str
    activities: list[StravaActivityRequest] = Field(default_factory=list)
    athletes: list[StravaAthleteRequest] = Field(default_factory=list)


class AdminStravaSyncRequest(BaseModel):
    lookback_days: int = Field(default=2, ge=0, le=31)


class AdminStravaAccountRequest(BaseModel):
    target_google_email: str | None = None
    auto_recovery_enabled: bool | None = None
    max_recovery_attempts: int | None = Field(default=None, ge=1, le=2)
    config_version: int | None = Field(default=None, ge=1)


class AdminStravaSchedulerRequest(BaseModel):
    enabled: bool
    interval_minutes: int = Field(default=60, ge=30, le=1440)
    timezone: str = "Asia/Jakarta"
    date_scope: str = "TODAY_ONLY"
    config_version: int | None = Field(default=None, ge=1)


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class AdminPasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str


class AdminUserCreateRequest(BaseModel):
    username: str
    temporary_password: str
    role: str


class AdminUserUpdateRequest(BaseModel):
    role: str | None = None
    active: bool | None = None
    password: str | None = None


class AdminParticipantUpdate(BaseModel):
    nickname: str | None = None
    status: str | None = None
    guild_id: str | None = None
    clear_guild: bool = False


class AdminParticipantPinReset(BaseModel):
    new_pin: str


class AdminParticipantCreate(BaseModel):
    nik: str
    nickname: str
    pin: str


class AdminGuildRequest(BaseModel):
    name: str
    display_name: str | None = None
    description: str | None = None
    sort_order: int = 0
    division_name: str | None = None


class AdminGuildUpdateRequest(BaseModel):
    name: str | None = None
    display_name: str | None = None
    description: str | None = None
    sort_order: int | None = None
    status: str | None = None


class AdminLevelRequest(BaseModel):
    level: int
    name: str
    required_total_xp: int
    active: bool = True


class AdminConfigurationRequest(BaseModel):
    key: str
    value: str
    data_type: str = "string"
    description: str | None = None
    active: bool = True


class AdminGameplaySettingsRequest(BaseModel):
    xp_per_km: Decimal = Field(ge=0, le=100000)
    minimum_valid_run_distance_km: Decimal = Field(ge=0, le=100000)
    gameplay_cutoff_date: date = date(2027, 1, 1)
    ocr_daily_submission_limit: int = Field(ge=1, le=100)
    nickname_min_length: int = Field(ge=1, le=64)
    nickname_max_length: int = Field(ge=1, le=64)
    nickname_allow_spaces: bool = True
    nickname_allow_numbers: bool = True


class AdminGameplayRecalculationPreviewRequest(BaseModel):
    cutoff_date: date


class AdminGameplayRecalculationRequest(BaseModel):
    cutoff_date: date
    preview_fingerprint: str = Field(min_length=32, max_length=128)


class AdminGameplayXpPreviewRequest(BaseModel):
    distance_km: Decimal = Field(ge=0, le=100000)
    xp_per_km: Decimal | None = Field(default=None, ge=0, le=100000)


class AdminSeasonRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    start_date: date
    end_date: date


class AdminSeasonTransitionRequest(AdminSeasonRequest):
    current_season_id: str
    confirmation: str = ""


class AdminCharacterEvolution(BaseModel):
    id: str
    name: str
    min_level: int = Field(ge=1)
    max_level: int | None = Field(default=None, ge=1)
    theme_color: str
    visual_effect: str | None = None
    default_aura_type: str | None = None
    default_aura_color: str | None = None
    secondary_aura_type: str | None = None
    secondary_aura_color: str | None = None
    sprite_asset: str
    asset_id: str | None = None
    enabled: bool = True
    sort_order: int = 0


class AdminCharacterDraftRequest(BaseModel):
    characters: list[AdminCharacterEvolution] = Field(min_length=1, max_length=100)


class AdminCharacterApplyRequest(BaseModel):
    confirmed: bool = False


class AdminAuraUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    category: str | None = Field(default=None, min_length=1, max_length=48)
    rarity: str | None = Field(default=None, min_length=1, max_length=32)
    active: bool | None = None
    auto_equip_priority: int | None = Field(default=None, ge=-100000, le=100000)
    unlock_condition: str | None = None
    required_level: int | None = Field(default=None, ge=1)
    animation_fps: int | None = Field(default=None, ge=1, le=60)
    animation_loop: bool | None = None
    display_scale: float | None = Field(default=None, ge=0.25, le=3)
    display_width: float | None = Field(default=None, ge=0.25, le=3)
    display_height: float | None = Field(default=None, ge=0.25, le=3)
    opacity: float | None = Field(default=None, ge=0, le=1)
    offset_x: float | None = Field(default=None, ge=-200, le=200)
    offset_y: float | None = Field(default=None, ge=-200, le=200)
    render_layer: str | None = None
    slot: str | None = Field(default=None, min_length=1, max_length=32)
    display_order: int | None = Field(default=None, ge=-100000, le=100000)
    reset_visual_settings: bool = False


class AdminAttendanceRewardRequest(BaseModel):
    event_id: str | None = None
    reward_type: str
    milestone: int = 0
    xp_delta: int
    status: str = "active"


class AdminXpAdjustmentRequest(BaseModel):
    participant_id: str | None = None
    participant_nik: str | None = None
    delta: int | None = None
    amount: int | None = None
    direction: str | None = None
    reason: str
    idempotency_key: str | None = None


class AdminImportRequest(BaseModel):
    filename: str
    content: str


class AdminMappingRequest(BaseModel):
    athlete_id: str
    participant_id: str | None = None
    participant_nik: str | None = None
    idempotency_key: str
    confirmed: bool = False


class AdminStravaAthleteCreate(BaseModel):
    athlete_id: str
    athlete_name: str


class AdminQuestRequest(BaseModel):
    name: str
    quest_type: str
    target_value: float
    unit: str
    reward_xp: int
    reward_title_id: str | None = None
    reward_aura_id: str | None = None
    period_type: str = "daily"
    starts_at: str | None = None
    ends_at: str | None = None
    active: bool = True


class AdminQuestUpdateRequest(BaseModel):
    name: str | None = None
    quest_type: str | None = None
    target_value: float | None = None
    unit: str | None = None
    reward_xp: int | None = None
    reward_title_id: str | None = None
    reward_aura_id: str | None = None
    period_type: str | None = None
    starts_at: str | None = None
    ends_at: str | None = None
    active: bool | None = None
    archived: bool | None = None


class TitleEquipmentRequest(BaseModel):
    title_id: str | None = None


class AdminTitleRequest(BaseModel):
    title_id: str
    name: str
    description: str | None = None
    family: str
    display_type: str
    rarity: str
    nameplate_asset_ref: str | None = None
    nameplate_text_safe_area: dict | None = None
    text_color: str | None = None
    text_gradient: dict | None = None
    text_outline: dict | None = None
    glow_config: dict | None = None
    ornament: str | None = None
    unlock_method: str = "LEVEL"
    unlock_config: dict | None = None
    enabled: bool = True
    sort_order: int = 0


class AdminTitleUpdateRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    family: str | None = None
    display_type: str | None = None
    rarity: str | None = None
    nameplate_asset_ref: str | None = None
    nameplate_text_safe_area: dict | None = None
    text_color: str | None = None
    text_gradient: dict | None = None
    text_outline: dict | None = None
    glow_config: dict | None = None
    ornament: str | None = None
    unlock_method: str | None = None
    unlock_config: dict | None = None
    enabled: bool | None = None
    sort_order: int | None = None


class AdminTitleGrantRequest(BaseModel):
    participant_query: str


class AdminDivisionRequest(BaseModel):
    code: str
    name: str
    active: bool = True


class AdminDivisionUpdateRequest(BaseModel):
    code: str | None = None
    name: str | None = None
    active: bool | None = None


class AdminMappingUpdateRequest(BaseModel):
    active: bool | None = None
    participant_id: str | None = None


class AdminActivityUpdateRequest(BaseModel):
    status: str
    reason: str


class AdminActivityCreateRequest(BaseModel):
    participant_id: str | None = None
    participant_nik: str | None = None
    activity_id: str | None = None
    idempotency_key: str | None = None
    activity_date: str | None = None
    started_at: str | None = None
    ended_at: str | None = None
    duration_seconds: int | None = None
    duration_minutes: float | None = None
    distance_km: float
    source_url: str | None = None


class AdminEventRequest(BaseModel):
    name: str
    starts_at: str
    ends_at: str
    count_for_streak: bool = True
    status: str = "scheduled"
    base_reward_xp: int = 0


class AdminEventUpdateRequest(BaseModel):
    name: str | None = None
    starts_at: str | None = None
    ends_at: str | None = None
    count_for_streak: bool | None = None
    status: str | None = None
    regenerate_qr: bool = False
    base_reward_xp: int | None = None
