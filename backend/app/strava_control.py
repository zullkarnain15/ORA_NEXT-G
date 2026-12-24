"""Small server-side client for the local STRAVA_SYNC control API."""

from __future__ import annotations

import json
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from .config import Settings


class StravaControlError(RuntimeError):
    pass


def request_control(
    settings: Settings,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    *,
    timeout_seconds: float = 5,
) -> dict[str, Any]:
    base = settings.strava_sync_control_url.rstrip("/")
    token = settings.strava_sync_control_token
    if not base or not token:
        return {"status": "NOT_CONFIGURED", "detail": "STRAVA_SYNC control is not configured."}
    body = None
    headers = {"Accept": "application/json", "X-API-Key": token}
    if payload is not None:
        body = json.dumps(payload, separators=(",", ":")).encode()
        headers["Content-Type"] = "application/json"
    request = Request(f"{base}/{path.lstrip('/')}", data=body, headers=headers, method=method)
    try:
        with urlopen(request, timeout=timeout_seconds) as response:
            result = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise StravaControlError(f"STRAVA_SYNC control unavailable: {type(exc).__name__}") from exc
    if not result.get("ok", False):
        raise StravaControlError("STRAVA_SYNC control returned an error.")
    return result.get("data", {})


def request_configured_control(
    settings: Settings,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    *,
    timeout_seconds: float = 5,
) -> dict[str, Any]:
    result = request_control(
        settings, method, path, payload, timeout_seconds=timeout_seconds
    )
    if result.get("status") == "NOT_CONFIGURED":
        raise StravaControlError("STRAVA_SYNC control is not configured.")
    return result
