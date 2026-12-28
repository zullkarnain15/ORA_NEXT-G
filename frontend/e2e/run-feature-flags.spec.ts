import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';

const allDisabled = {
  LIVE_RUN_ENABLED: false,
  ACTIVITY_IMPORT_ENABLED: false,
  ATTENDANCE_ENABLED: false,
  ACTIVITY_HISTORY_ENABLED: false,
  OCR_SUBMISSION_ENABLED: false,
};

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
    total_activities: 1,
    total_distance_km: 5,
    total_duration_seconds: 1800,
  },
};

function response(data: unknown) {
  return { data, meta: { request_id: 'synthetic-run-flags-ui' } };
}

for (const width of [375, 1366]) {
  test(`Run cards follow server flags at ${width}px`, async ({ page }) => {
    let flags = { ...allDisabled };
    let unavailable = false;
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/v1/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(response(participantSession)),
      }),
    );
    await page.route('**/api/v1/run/features', (route) => {
      if (unavailable) return route.abort();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(response({ features: flags, verified: true })),
      });
    });
    await page.route('**/api/v1/run/activity-history**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(response({ activities: [], total: 0 })),
      }),
    );
    await page.route('**/api/v1/activity-import/history', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(response({ items: [] })),
      }),
    );

    await page.goto('/run');
    await expect(
      page.getByRole('heading', { name: 'RUN ADVENTURE' }),
    ).toBeVisible();
    await expect(
      page.getByText('Run module features are currently inactive.'),
    ).toBeVisible();
    await expect(page.locator('.pixel-panel h2')).toHaveCount(0);

    const enabledCards = [
      ['LIVE_RUN_ENABLED', 'LIVE RUN'],
      ['ACTIVITY_IMPORT_ENABLED', 'STRAVA ACTIVITY IMPORT'],
    ] as const;
    for (const [key, title] of enabledCards) {
      flags = { ...allDisabled, [key]: true };
      await page.reload();
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
      await expect(page.locator('.pixel-panel h2')).toHaveCount(
        key === 'ACTIVITY_IMPORT_ENABLED' ? 2 : 1,
      );
    }

    flags = { ...allDisabled, LIVE_RUN_ENABLED: true };
    await page.reload();
    await page.getByRole('button', { name: 'START ADVENTURE' }).click();
    await expect(page.getByRole('button', { name: 'FINISH' })).toBeVisible();
    flags = { ...allDisabled };
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange')),
    );
    await expect(page.getByRole('button', { name: 'FINISH' })).toBeVisible();
    await page.getByRole('button', { name: 'FINISH' }).click();
    await expect(page.getByRole('heading', { name: 'LIVE RUN' })).toHaveCount(
      0,
    );
    await expect(
      page.getByText('Run module features are currently inactive.'),
    ).toBeVisible();

    flags = { ...allDisabled, ACTIVITY_HISTORY_ENABLED: true };
    await page.reload();
    await expect(page.getByRole('link', { name: 'VIEW ACTIVITY' })).toHaveCount(
      0,
    );
    await expect(page.getByRole('heading', { name: 'LIVE RUN' })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole('heading', { name: 'STRAVA ACTIVITY IMPORT' }),
    ).toHaveCount(0);

    await page.screenshot({
      path: test.info().outputPath(`run-features-${width}.png`),
      fullPage: true,
    });

    unavailable = true;
    await page.reload();
    await expect(
      page.getByText(
        /Run module features could not be verified\.|Backend is unavailable/,
      ),
    ).toBeVisible();
    await expect(page.locator('.pixel-panel h2')).toHaveCount(0);
  });
}

test('OCR waits for explicit submit after file selection', async ({ page }) => {
  let uploadCalls = 0;
  let historyItems: unknown[] = [];
  const readySubmission = {
    id: 'ocr-submission-1',
    status: 'READY',
    processing_status: 'COMPLETED',
    validation_status: 'GOOD',
    approval_status: 'PENDING',
    created_at: '2026-12-28T02:00:00Z',
    activity: {
      activity_title: 'Evening Run',
      activity_date: '2026-11-12',
      distance_km: 4.06,
      duration_seconds: 1799,
    },
    validation_reasons: [],
    confidence: { overall: 0.99 },
    failure_reason: null,
  };
  await page.setViewportSize({ width: 375, height: 900 });
  await page.route('**/api/v1/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (pathname.endsWith('/auth/me')) data = participantSession;
    if (pathname.endsWith('/run/features')) {
      data = { features: { ...allDisabled, OCR_SUBMISSION_ENABLED: true }, verified: true };
    }
    if (pathname.endsWith('/ocr-import/history')) {
      data = { items: historyItems, quota: { limit: 2, used: 0, remaining: 2 } };
    }
    if (pathname.endsWith('/ocr-import/upload')) {
      uploadCalls += 1;
      historyItems = [readySubmission];
      data = { submission: { id: readySubmission.id, ...readySubmission, quota: { limit: 2, used: 0, remaining: 2 } } };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response(data)),
    });
  });

  await page.goto('/run');
  await expect(page.getByRole('heading', { name: 'SCREENSHOT IMPORT' })).toBeVisible();
  await expect(page.getByText(/Upload a Strava screenshot/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'SUBMIT SCREENSHOT' })).toHaveCount(0);

  await page.getByLabel('ACTIVITY SCREENSHOT').setInputFiles({
    name: 'evening-run.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('synthetic-image'),
  });
  await expect(page.getByText('READY TO SUBMIT')).toBeVisible();
  await expect(page.getByText('evening-run.jpg')).toBeVisible();
  expect(uploadCalls).toBe(0);

  await page.getByRole('button', { name: 'SUBMIT SCREENSHOT' }).click();
  await expect.poll(() => uploadCalls).toBe(1);
  await expect(page.getByText('Evening Run', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'CONFIRM SUBMISSION' })).toBeVisible();
});
