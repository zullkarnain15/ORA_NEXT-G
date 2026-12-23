from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ORA_NEXT-G"
    app_version: str = "0.1.0"
    environment: str = Field(default="development", validation_alias="ORA_ENV")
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
