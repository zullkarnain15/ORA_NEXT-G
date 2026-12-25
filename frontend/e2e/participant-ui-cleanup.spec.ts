import { expect, test, type Page, type Route } from '@playwright/test';
import { URL } from 'node:url';

const participantSession = {
  participant: {
    id: 'synthetic-public-id',
    nik: 'SYNTHETIC-001',
    nickname: 'PIXEL RUNNER',
    status: 'active',
    division: 'Synthetic Division',
    guild: 'Forest Guild',
  },
  stats: {
    total_xp: 100,
    current_level: 2,
    current_level_name: 'Runner',
    next_level_xp: 250,
    total_activities: 2,
    total_distance_km: 10,
    total_duration_seconds: 3600,
  },
};

const activities = [
  {
    id: 'activity-one',
    activity_id: 'strava-activity-one',
    activity_type: 'RUN',
    source_system: 'strava_sync',
    started_at: '2026-12-25T07:00:00Z',
    ended_at: '2026-12-25T07:30:00Z',
    duration_seconds: 1800,
    distance_km: 5,
    avg_pace_seconds_per_km: 360,
    status: 'accepted',
    source_url: null,
  },
  {
    id: 'activity-two',
    activity_id: 'legacy-activity-two',
    activity_type: 'RUN',
    source_system: 'legacy',
    started_at: '2026-12-24T07:00:00Z',
    ended_at: '2026-12-24T07:30:00Z',
    duration_seconds: 1800,
    distance_km: 5,
    avg_pace_seconds_per_km: 360,
    status: 'accepted',
    source_url: null,
  },
];

const allFlags = {
  LIVE_RUN_ENABLED: true,
  ACTIVITY_IMPORT_ENABLED: true,
  ATTENDANCE_ENABLED: true,
  ACTIVITY_HISTORY_ENABLED: true,
  OCR_SUBMISSION_ENABLED: false,
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'participant-ui-cleanup' } };
}

async function installParticipantApi(page: Page) {
  const state = {
    flags: { ...allFlags },
    attendanceStatus: 'SUCCESS',
    attendanceCalls: 0,
  };
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(participantSession)),
      });
    }
    if (path.endsWith('/run/features')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ features: state.flags, verified: true })),
      });
    }
    if (path.endsWith('/activities')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ activities, total: activities.length })),
      });
    }
    if (path.endsWith('/quests')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ quests: [] })),
      });
    }
    if (path.endsWith('/attendance/check-in') && method === 'POST') {
      state.attendanceCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({ status: state.attendanceStatus, xp_awarded: 11 }),
        ),
      });
    }
    if (path.endsWith('/activity-import/history')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ items: [] })),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope({ items: [] })),
    });
  });
  return state;
}

async function installCameraMock(page: Page) {
  await page.addInitScript(() => {
    const state = globalThis as typeof globalThis & {
      __oraCameraDenied?: boolean;
      __oraQrValue?: string;
      __oraStoppedTracks?: number;
    };
    state.__oraCameraDenied = false;
    state.__oraQrValue = '';
    state.__oraStoppedTracks = 0;
    const track = {
      stop: () => {
        state.__oraStoppedTracks = (state.__oraStoppedTracks ?? 0) + 1;
      },
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (state.__oraCameraDenied) throw new Error('Camera permission denied.');
          const MediaStreamCtor = (globalThis as unknown as {
            MediaStream: new () => { getTracks(): unknown[] };
          }).MediaStream;
          const stream = new MediaStreamCtor();
          Object.defineProperty(stream, 'getTracks', {
            configurable: true,
            value: () => [track],
          });
          return stream;
        },
      },
    });
    Object.defineProperty(window, 'BarcodeDetector', {
      configurable: true,
      value: class {
        async detect() {
          return state.__oraQrValue ? [{ rawValue: state.__oraQrValue }] : [];
        }
      },
    });
    const videoPrototype = Object.getPrototypeOf(
      document.createElement('video'),
    ) as { play: () => Promise<void> };
    videoPrototype.play = () => Promise.resolve();
  });
}

test('Run uses the unified Adventure Log shortcut and YOU shows consistent history', async ({ page }, testInfo) => {
  await installParticipantApi(page);
  await page.goto('/run');
  await expect(page.getByRole('heading', { name: 'RUN ADVENTURE' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ADVENTURE LOG' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ACTIVITY HISTORY' })).toHaveCount(0);
  await expect(page.getByText('OPEN ADVENTURE LOG')).toBeVisible();
  await page.getByRole('link', { name: 'OPEN ADVENTURE LOG' }).click();
  await expect(page).toHaveURL(/\/profile#adventure-log$/);
  await expect(page.getByRole('heading', { name: 'ADVENTURE LOG' })).toBeVisible();
  await expect(page.getByRole('list').getByText('STRAVA SYNC')).toBeVisible();
  await expect(page.getByRole('list').getByText('LEGACY')).toBeVisible();
  await expect(page.getByText('5.00 KM')).toHaveCount(2);
  await expect(page.getByText('30 MIN')).toHaveCount(2);
  await expect(page.getByText('6:00 / KM')).toHaveCount(2);
  await expect(page.getByRole('list').getByText('ACCEPTED')).toHaveCount(2);
  await page.screenshot({ path: testInfo.outputPath('adventure-log.png'), fullPage: true });
});

test('Attendance opens directly from Home and closes with camera cleanup', async ({ page }, testInfo) => {
  const state = await installParticipantApi(page);
  await installCameraMock(page);
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'EVENT ATTENDANCE' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'RUN ADVENTURE' })).toHaveCount(0);
  await page.getByRole('button', { name: 'OPEN QR SCANNER' }).click();
  await expect(page.getByRole('button', { name: 'Close attendance scanner' })).toBeVisible();
  await expect(page.getByText(/Align the event QR inside the frame/)).toBeVisible();
  await expect(page.locator('#qr-token')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('attendance-scanner.png'), fullPage: true });
  await page.getByRole('button', { name: 'Close attendance scanner' }).click();
  await expect(page.getByRole('button', { name: 'OPEN QR SCANNER' })).toBeVisible();
  await expect(page).toHaveURL(/\/home$/);
  expect(state.attendanceCalls).toBe(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (globalThis as typeof globalThis & { __oraStoppedTracks?: number })
            .__oraStoppedTracks,
      ),
    )
    .toBeGreaterThan(0);
});

test('Attendance feedback handles success, duplicate, invalid QR, and denied camera', async ({ page }) => {
  const state = await installParticipantApi(page);
  await installCameraMock(page);
  await page.goto('/home');

  await page.evaluate(() => {
    (globalThis as typeof globalThis & { __oraQrValue?: string }).__oraQrValue =
      'valid-qr';
  });
  await page.getByRole('button', { name: 'OPEN QR SCANNER' }).click();
  await expect(page.getByText('Attendance Successful.')).toBeVisible();
  expect(state.attendanceCalls).toBe(1);

  state.attendanceStatus = 'ALREADY_CHECKED_IN';
  await page.getByRole('button', { name: 'OPEN QR SCANNER' }).click();
  await expect(page.getByText('Already Attended.')).toBeVisible();

  state.attendanceStatus = 'INVALID_QR';
  await page.getByRole('button', { name: 'OPEN QR SCANNER' }).click();
  await expect(page.getByText('Invalid QR Code.')).toBeVisible();

  await page.evaluate(() => {
    const state = globalThis as typeof globalThis & {
      __oraCameraDenied?: boolean;
      __oraQrValue?: string;
    };
    state.__oraQrValue = '';
    state.__oraCameraDenied = true;
  });
  await page.getByRole('button', { name: 'OPEN QR SCANNER' }).click();
  await expect(page.getByText('Camera Permission Denied.')).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
});

test('Attendance and Run history shortcut follow feature flags', async ({ page }) => {
  const state = await installParticipantApi(page);
  await page.goto('/home');
  await expect(page.getByRole('heading', { name: 'EVENT ATTENDANCE' })).toBeVisible();

  state.flags.ATTENDANCE_ENABLED = false;
  state.flags.ACTIVITY_HISTORY_ENABLED = false;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('heading', { name: 'EVENT ATTENDANCE' })).toHaveCount(0);

  await page.goto('/run');
  await expect(page.getByText('OPEN ADVENTURE LOG')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'EVENT CHECK-IN' })).toHaveCount(0);
});
