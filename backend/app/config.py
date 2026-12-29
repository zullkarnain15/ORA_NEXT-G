from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ORA_NEXT-G"
    app_version: str = "0.1.0"
    environment: str = Field(default="development", validation_alias="ORA_ENV")
    local_uat_nik: str | None = Field(default=None, validation_alias="ORA_LOCAL_UAT_NIK")
    log_level: str = Field(default="INFO", validation_alias="ORA_LOG_LEVEL")
    allowed_origins: list[str] = Field(default_factory=list, validation_alias="ORA_ALLOWED_ORIGINS")
    database_url: str | None = Field(default=None, validation_alias="ORA_DATABASE_URL")
    database_pool_size: int = Field(
        default=2, validation_alias="ORA_DATABASE_POOL_SIZE", ge=1, le=10
    )
    database_max_overflow: int = Field(
        default=1, validation_alias="ORA_DATABASE_MAX_OVERFLOW", ge=0, le=10
    )
    database_pool_timeout: int = Field(
        default=5, validation_alias="ORA_DATABASE_POOL_TIMEOUT", ge=1, le=60
    )
    database_connect_timeout: int = Field(
        default=5, validation_alias="ORA_DATABASE_CONNECT_TIMEOUT", ge=1, le=60
    )
    session_ttl_seconds: int = Field(
        default=2592000, validation_alias="ORA_SESSION_TTL_SECONDS", ge=300, le=31536000
    )
    session_cookie_secure: bool = Field(default=False, validation_alias="ORA_SESSION_COOKIE_SECURE")
    auth_rate_limit_attempts: int = Field(
        default=5, validation_alias="ORA_AUTH_RATE_LIMIT_ATTEMPTS", ge=1, le=20
    )
    auth_rate_limit_window_seconds: int = Field(
        default=60, validation_alias="ORA_AUTH_RATE_LIMIT_WINDOW_SECONDS", ge=10, le=3600
    )
    strava_ingestion_enabled: bool = Field(
        default=False, validation_alias="ORA_STRAVA_INGESTION_ENABLED"
    )
    strava_ingestion_token: str | None = Field(
        default=None, validation_alias="ORA_STRAVA_INGESTION_TOKEN"
    )
    strava_ingestion_max_batch: int = Field(
        default=100, validation_alias="ORA_STRAVA_INGESTION_MAX_BATCH", ge=1, le=500
    )
    strava_sync_control_url: str = Field(default="", validation_alias="ORA_STRAVA_SYNC_CONTROL_URL")
    strava_sync_control_token: str | None = Field(
        default=None, validation_alias="ORA_STRAVA_SYNC_CONTROL_TOKEN"
    )
    # Public Branch app key used only to resolve Strava's strava.app.link share URLs.
    # It is configurable because Strava may rotate the app's Branch configuration.
    strava_branch_key: str = Field(
        default="key_live_lmpPsfj2DP8CflI4rmzfiemerte7sgwm",
        validation_alias="ORA_STRAVA_BRANCH_KEY",
    )
    strava_auto_recovery_monitor_enabled: bool = Field(
        default=True, validation_alias="ORA_STRAVA_AUTO_RECOVERY_MONITOR_ENABLED"
    )
    strava_auto_recovery_monitor_interval_seconds: int = Field(
        default=60,
        validation_alias="ORA_STRAVA_AUTO_RECOVERY_MONITOR_INTERVAL_SECONDS",
        ge=30,
        le=300,
    )
    admin_session_ttl_seconds: int = Field(
        default=28800, validation_alias="ORA_ADMIN_SESSION_TTL_SECONDS", ge=300, le=86400
    )
    ocr_max_bytes: int = Field(
        default=8 * 1024 * 1024, validation_alias="ORA_OCR_MAX_BYTES", ge=1_000_000, le=20_000_000
    )
    ocr_max_width: int = Field(
        default=4096, validation_alias="ORA_OCR_MAX_WIDTH", ge=512, le=8192
    )
    ocr_max_height: int = Field(
        default=8192, validation_alias="ORA_OCR_MAX_HEIGHT", ge=512, le=12000
    )
    ocr_tesseract_command: str = Field(
        default="tesseract", validation_alias="ORA_OCR_TESSERACT_COMMAND"
    )
    ocr_processing_stale_seconds: int = Field(
        default=900, validation_alias="ORA_OCR_PROCESSING_STALE_SECONDS", ge=60, le=3600
    )
    activity_processing_stale_seconds: int = Field(
        default=900, validation_alias="ORA_ACTIVITY_PROCESSING_STALE_SECONDS", ge=60, le=3600
    )

    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def is_development(self) -> bool:
        return self.environment in {"development", "test"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
