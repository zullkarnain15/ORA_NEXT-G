from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine, inspect, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from .config import get_settings

EXPECTED_MIGRATION_REVISION = "0023_strava_account_verification"


def _validate_database_url(database_url: str) -> str:
    if not database_url.startswith("postgresql+psycopg://"):
        raise ValueError("ORA_DATABASE_URL must use the postgresql+psycopg scheme.")
    return database_url


@lru_cache(maxsize=4)
def get_engine(
    database_url: str,
    pool_size: int = 2,
    max_overflow: int = 1,
    pool_timeout: int = 5,
    connect_timeout: int = 5,
) -> Engine:
    url = _validate_database_url(database_url)
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=pool_size,
        max_overflow=max_overflow,
        pool_timeout=pool_timeout,
        connect_args={"connect_timeout": connect_timeout},
    )


def configured_engine() -> Engine | None:
    settings = get_settings()
    if not settings.database_url:
        return None
    return get_engine(
        settings.database_url,
        settings.database_pool_size,
        settings.database_max_overflow,
        settings.database_pool_timeout,
        settings.database_connect_timeout,
    )


def session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db_session() -> Generator[Session, None, None]:
    engine = configured_engine()
    if engine is None:
        raise RuntimeError("Database is not configured.")
    session = session_factory(engine)()
    try:
        yield session
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def database_status() -> dict[str, str | bool]:
    engine = configured_engine()
    if engine is None:
        return {
            "configured": False,
            "connected": False,
            "schema_ready": False,
            "state": "not_configured",
        }
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
            if not inspect(connection).has_table("alembic_version"):
                return {
                    "configured": True,
                    "connected": True,
                    "schema_ready": False,
                    "state": "schema_not_ready",
                }
            revision = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one_or_none()
            ready = revision == EXPECTED_MIGRATION_REVISION
            return {
                "configured": True,
                "connected": True,
                "schema_ready": ready,
                "state": "ready" if ready else "schema_not_ready",
            }
    except (SQLAlchemyError, ValueError):
        return {
            "configured": True,
            "connected": False,
            "schema_ready": False,
            "state": "unavailable",
        }


def dispose_engine() -> None:
    get_engine.cache_clear()
