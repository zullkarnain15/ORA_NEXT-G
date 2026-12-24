import logging
from contextlib import asynccontextmanager
from time import monotonic
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .activity_import_worker import ActivityImportQueueWorker
from .config import get_settings
from .database import database_status
from .logging_config import configure_logging
from .schemas import ErrorResponse, Meta, SuccessResponse
from .services import DomainError
from .strava_recovery_monitor import StravaRecoveryMonitor

settings = get_settings()
started_at = monotonic()
logger = logging.getLogger("ora_next_g")


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging(settings.log_level)
    logger.info("application_started", extra={"request_id": "-"})
    monitor = StravaRecoveryMonitor(settings)
    activity_import_worker = ActivityImportQueueWorker(settings)
    monitor.start()
    activity_import_worker.start()
    try:
        yield
    finally:
        await activity_import_worker.stop()
        await monitor.stop()
        logger.info("application_stopped", extra={"request_id": "-"})


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    docs_url="/docs" if settings.is_development else None,
    redoc_url="/redoc" if settings.is_development else None,
    lifespan=lifespan,
)


def request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "-")


def envelope(request: Request, data: dict) -> dict:
    return SuccessResponse(data=data, meta=Meta(request_id=request_id(request))).model_dump()


def error_envelope(request: Request, code: str, message: str, fields=None) -> dict:
    return ErrorResponse(
        error={"code": code, "message": message, "fields": fields},
        meta=Meta(request_id=request_id(request)),
    ).model_dump(exclude_none=True)


@app.middleware("http")
async def correlation_middleware(request: Request, call_next):
    incoming = request.headers.get("X-Request-ID", "").strip()
    request.state.request_id = incoming[:64] if incoming else uuid4().hex
    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.request_id
    return response


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    fields = [
        {"field": ".".join(str(part) for part in item["loc"]), "message": item["msg"]}
        for item in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content=error_envelope(request, "validation_error", "Request validation failed.", fields),
    )


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(request: Request, exc: StarletteHTTPException):
    message = (
        str(exc.detail) if settings.is_development else "The requested resource was not found."
    )
    return JSONResponse(
        status_code=exc.status_code,
        content=error_envelope(request, "http_error", message),
    )


@app.exception_handler(DomainError)
async def domain_error_handler(request: Request, exc: DomainError):
    return JSONResponse(
        status_code=exc.status_code,
        content=error_envelope(request, exc.code, exc.message, exc.fields),
    )


@app.exception_handler(Exception)
async def unhandled_error_handler(request: Request, exc: Exception):
    logger.exception("unhandled_request_error", extra={"request_id": request_id(request)})
    message = "An unexpected error occurred."
    if settings.is_development:
        message = f"{type(exc).__name__}: {exc}"
    return JSONResponse(
        status_code=500,
        content=error_envelope(request, "internal_error", message),
    )


@app.get("/api/v1/health", response_model=SuccessResponse, tags=["system"])
async def health(request: Request):
    return envelope(
        request,
        {
            "status": "ok",
            "service": "ora-next-g",
            "uptime_seconds": round(monotonic() - started_at, 3),
        },
    )


@app.get("/api/v1/ready", response_model=SuccessResponse, tags=["system"])
async def readiness(request: Request):
    database = database_status()
    ready = database["state"] == "ready"
    return envelope(
        request,
        {
            "status": "ready" if ready else "limited",
            "ready": ready,
            "scope": "application and PostgreSQL schema"
            if ready
            else "application and database foundation",
            "checks": {
                "application": "ready",
                "database": database["state"],
                "schema": "ready" if database["schema_ready"] else "not_ready",
            },
        },
    )


@app.get("/api/v1/version", response_model=SuccessResponse, tags=["system"])
async def version(request: Request):
    return envelope(request, {"name": settings.app_name, "version": settings.app_version})


from .routes import router  # noqa: E402

app.include_router(router)
