"""Bounded server-side orchestration for the existing STRAVA_SYNC recovery API."""

from __future__ import annotations

import asyncio
import logging

from .config import Settings
from .strava_control import StravaControlError, ensure_browser_session

logger = logging.getLogger("ora_next_g.strava_recovery")


class StravaRecoveryMonitor:
    """Poll the VPS account state and delegate recovery to STRAVA_SYNC.

    Authentication, identity checks, retry limits, and job replay remain owned by
    STRAVA_SYNC. This worker only provides the server-side trigger so recovery is
    independent of an open Admin Center tab and of the scrape scheduler.
    """

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._task: asyncio.Task[None] | None = None

    def start(self) -> None:
        if not self.settings.strava_auto_recovery_monitor_enabled:
            return
        if not self.settings.strava_sync_control_url or not self.settings.strava_sync_control_token:
            return
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run(), name="strava-recovery-monitor")

    async def stop(self) -> None:
        if self._task is None:
            return
        self._task.cancel()
        try:
            await self._task
        except asyncio.CancelledError:
            pass
        finally:
            self._task = None

    async def _run(self) -> None:
        while True:
            await self.poll_once()
            await asyncio.sleep(self.settings.strava_auto_recovery_monitor_interval_seconds)

    async def poll_once(self) -> None:
        try:
            await asyncio.to_thread(ensure_browser_session, self.settings)
        except (StravaControlError, OSError) as exc:
            logger.warning(
                "strava_session_check_failed",
                extra={"error_type": type(exc).__name__},
            )
