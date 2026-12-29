"""Small server-side client for the local STRAVA_SYNC control API."""

from __future__ import annotations

import json
import re
import threading
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from .config import Settings


class StravaControlError(RuntimeError):
    def __init__(self, message: str, *, reason_code: str | None = None):
        super().__init__(message)
        self.reason_code = reason_code


_CONTROL_LOCK = threading.RLock()
_BROWSER_OPERATION_LOCK = threading.RLock()
_SESSION_READY_STATES = {"CONNECTED", "READY", "ACTIVE"}
_SESSION_READY_AUTH_STATES = {"active", "authenticated", "connected", "logged-in"}
_SESSION_RECOVERY_STATES = {"EXPIRED", "LOGIN_REQUIRED", "WAITING_FOR_LOGIN"}
_SESSION_ERROR_CODES = {
    "BROWSER_SESSION_UNAVAILABLE",
    "CDP_UNAVAILABLE",
    "LOGIN_REQUIRED",
    "VPS_BROWSER_SESSION",
}
_STRAVA_PREVIEW_PATH = "/activity/import/preview"
_BRANCH_LINK_HOST = "strava.app.link"
_BRANCH_LINK_API = "https://api2.branch.io/v1/url"
_STRAVA_ACTIVITY_URL = re.compile(
    r"https://(?:www\.)?strava\.com/activities/(\d+)(?:[/?#]|$)", re.IGNORECASE
)


def _find_strava_activity_url(value: Any) -> str | None:
    if isinstance(value, str):
        match = _STRAVA_ACTIVITY_URL.search(value)
        if match:
            return f"https://www.strava.com/activities/{match.group(1)}"
        return None
    if isinstance(value, dict):
        for item in value.values():
            found = _find_strava_activity_url(item)
            if found:
                return found
    elif isinstance(value, (list, tuple, set)):
        for item in value:
            found = _find_strava_activity_url(item)
            if found:
                return found
    return None


def resolve_strava_share_link(settings: Settings, value: str) -> str:
    """Resolve Strava's Branch share URL to the web activity URL.

    The VPS browser has Strava cookies but it does not have the mobile Strava
    app. Branch therefore falls back to its generic onboarding page instead of
    exposing the app's target in browser location.href. The Branch link API is
    the server-side equivalent of the mobile SDK's link resolution step.
    """
    parsed = urlsplit(value)
    if (parsed.hostname or "").lower() != _BRANCH_LINK_HOST:
        return value
    if not settings.strava_branch_key:
        raise StravaControlError(
            "Strava share-link resolver is not configured.",
            reason_code="ACTIVITY_LINK_RESOLVER_UNAVAILABLE",
        )
    query = urlencode({"url": value, "branch_key": settings.strava_branch_key})
    request = Request(
        f"{_BRANCH_LINK_API}?{query}",
        headers={"Accept": "application/json"},
        method="GET",
    )
    try:
        with _CONTROL_LOCK:
            with urlopen(request, timeout=10) as response:
                result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        if exc.code == 404:
            raise StravaControlError(
                "Strava share link was not found or has expired.",
                reason_code="ACTIVITY_LINK_UNRESOLVED",
            ) from exc
        raise StravaControlError(
            "Strava share-link resolver returned an error.",
            reason_code="ACTIVITY_LINK_RESOLVER_UNAVAILABLE",
        ) from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise StravaControlError(
            "Strava share-link resolver is unavailable.",
            reason_code="ACTIVITY_LINK_RESOLVER_UNAVAILABLE",
        ) from exc
    resolved = _find_strava_activity_url(result.get("data") if isinstance(result, dict) else result)
    if not resolved:
        raise StravaControlError(
            "Strava share link did not contain an activity URL.",
            reason_code="ACTIVITY_LINK_UNRESOLVED",
        )
    return resolved


def _resolve_preview_payload(settings: Settings, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload.get("url"), str):
        return payload
    try:
        resolved = resolve_strava_share_link(settings, payload["url"].strip())
    except StravaControlError as exc:
        # Keep STRAVA_SYNC's browser/deepview fallback available during a
        # transient Branch outage. A definitive 404 remains a hard failure.
        if exc.reason_code == "ACTIVITY_LINK_RESOLVER_UNAVAILABLE":
            return payload
        raise
    if resolved == payload["url"]:
        return payload
    return {**payload, "url": resolved}


def _control_error_details(payload: Any) -> tuple[str | None, str | None]:
    """Extract only the safe message/code fields from a control API error."""
    detail = payload.get("detail") if isinstance(payload, dict) else None
    candidate = detail if detail is not None else payload
    if isinstance(candidate, dict):
        error = candidate.get("error")
        if isinstance(error, dict):
            message = error.get("message") or error.get("detail") or error.get("error")
            code = error.get("code") or error.get("reason_code")
        else:
            message = error if isinstance(error, str) else candidate.get("message")
            code = candidate.get("code") or candidate.get("reason_code")
        return (
            str(message).strip() if message else None,
            str(code).strip().upper() if code else None,
        )
    return (str(candidate).strip() if isinstance(candidate, str) else None, None)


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
    if path.rstrip("/") == _STRAVA_PREVIEW_PATH and payload is not None:
        payload = _resolve_preview_payload(settings, payload)
    body = None
    headers = {"Accept": "application/json", "X-API-Key": token}
    if payload is not None:
        body = json.dumps(payload, separators=(",", ":")).encode()
        headers["Content-Type"] = "application/json"
    request = Request(f"{base}/{path.lstrip('/')}", data=body, headers=headers, method=method)
    try:
        with _CONTROL_LOCK:
            with urlopen(request, timeout=timeout_seconds) as response:
                result = json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        message = None
        reason_code = None
        try:
            body = exc.read().decode("utf-8")
            message, reason_code = _control_error_details(json.loads(body))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            pass
        if path.rstrip("/") == _STRAVA_PREVIEW_PATH and exc.code == 422:
            reason_code = reason_code or "ACTIVITY_LINK_UNRESOLVED"
        raise StravaControlError(
            message or f"STRAVA_SYNC control returned HTTP {exc.code}.",
            reason_code=reason_code,
        ) from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise StravaControlError(f"STRAVA_SYNC control unavailable: {type(exc).__name__}") from exc
    if not isinstance(result, dict) or result.get("ok") is not True:
        message, reason_code = _control_error_details(result)
        raise StravaControlError(
            message or "STRAVA_SYNC control returned an error.",
            reason_code=reason_code,
        )
    data = result.get("data", {})
    if not isinstance(data, dict):
        raise StravaControlError("STRAVA_SYNC control returned an invalid response.")
    return data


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


def _session_data(payload: dict[str, Any]) -> dict[str, Any]:
    session = payload.get("session")
    return session if isinstance(session, dict) else payload


def _session_is_ready(payload: dict[str, Any]) -> bool:
    session = _session_data(payload)
    state = str(session.get("state") or session.get("lifecycle_state") or "").strip().upper()
    auth_state = str(session.get("auth_state") or "").strip().lower()
    if state in _SESSION_RECOVERY_STATES or auth_state in {
        "expired",
        "login-required",
        "logged-out",
    }:
        return False
    return state in _SESSION_READY_STATES or auth_state in _SESSION_READY_AUTH_STATES


def _session_needs_recovery(payload: dict[str, Any]) -> bool:
    session = _session_data(payload)
    state = str(session.get("state") or session.get("lifecycle_state") or "").strip().upper()
    auth_state = str(session.get("auth_state") or "").strip().lower()
    return state in _SESSION_RECOVERY_STATES or auth_state in {
        "expired",
        "login-required",
        "logged-out",
    }


def ensure_browser_session(settings: Settings) -> dict[str, Any]:
    """Return a fresh browser-session probe, using the existing bounded recovery path."""
    with _BROWSER_OPERATION_LOCK:
        account = request_configured_control(settings, "GET", "/account", timeout_seconds=10)
        checked = request_configured_control(
            settings, "POST", "/account/session/check", timeout_seconds=90
        )
        if _session_is_ready(checked):
            return checked
        account_settings = (
            account.get("account") if isinstance(account.get("account"), dict) else {}
        )
        if not bool(account_settings.get("auto_recovery_enabled")) or not _session_needs_recovery(
            checked
        ):
            raise StravaControlError(
                "STRAVA_SYNC browser session is unavailable.", reason_code="SESSION_UNAVAILABLE"
            )
        request_configured_control(
            settings, "POST", "/account/session/reconnect", timeout_seconds=90
        )
        recovered = request_configured_control(
            settings, "POST", "/account/session/check", timeout_seconds=90
        )
        if not _session_is_ready(recovered):
            raise StravaControlError(
                "STRAVA_SYNC browser session is unavailable.", reason_code="SESSION_UNAVAILABLE"
            )
        return recovered


def request_browser_control(
    settings: Settings,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    *,
    timeout_seconds: float = 5,
) -> dict[str, Any]:
    """Run one browser operation after a fresh session check, retrying once after recovery."""
    with _BROWSER_OPERATION_LOCK:
        ensure_browser_session(settings)
        try:
            return request_configured_control(
                settings, method, path, payload, timeout_seconds=timeout_seconds
            )
        except StravaControlError as exc:
            if exc.reason_code not in _SESSION_ERROR_CODES:
                raise
            ensure_browser_session(settings)
            return request_configured_control(
                settings, method, path, payload, timeout_seconds=timeout_seconds
            )
