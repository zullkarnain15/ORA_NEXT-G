import { expect, test, type Page, type Route } from '@playwright/test';

const participantSession = {
  participant: {
    id: 'orathia-synthetic-public-id',
    nik: 'ORATHIA-001',
    nickname: 'TRAIL RUNNER',
    status: 'active',
    division: 'Forest Division',
    guild: 'Emerald Guild',
  },
  stats: {
    total_xp: 468,
    current_level: 2,
    current_level_name: 'Trail Walker',
    next_level_xp: 700,
    total_activities: 9,
    total_distance_km: 46.8,
    total_duration_seconds: 20640,
  },
};

const flags = {
  LIVE_RUN_ENABLED: true,
  ACTIVITY_IMPORT_ENABLED: true,
  ATTENDANCE_ENABLED: true,
  ACTIVITY_HISTORY_ENABLED: true,
  OCR_SUBMISSION_ENABLED: false,
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'orathia-home-ui' } };
}

async function installHomeApi(page: Page) {
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new globalThis.URL(route.request().url()).pathname;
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
        body: JSON.stringify(envelope({ features: flags, verified: true })),
      });
    }
    if (path.endsWith('/activities')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            activities: [
              {
                id: 'orathia-activity',
                activity_id: 'orathia-activity-id',
                activity_type: 'RUN',
                source_system: 'strava_sync',
                started_at: '2026-12-26T06:00:00Z',
                ended_at: '2026-12-26T06:32:00Z',
                duration_seconds: 1920,
                distance_km: 5,
                avg_pace_seconds_per_km: 384,
                status: 'accepted',
                source_url: null,
              },
            ],
            total: 1,
          }),
        ),
      });
    }
    if (path.endsWith('/quests')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            quests: [
              {
                id: 'orathia-quest',
                title: 'Emerald Morning Run',
                description: 'Run the city promenade.',
                quest_type: 'DAILY',
                period_start: '2026-12-26',
                period_end: '2026-12-26',
                target_value: 1,
                progress_value: 0,
                status: 'ACTIVE',
                xp_reward: 25,
              },
            ],
          }),
        ),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope({})),
    });
  });
}

for (const width of [360, 390, 430]) {
  test(`Orathia Home renders real participant data at ${width}px`, async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    });
    await installHomeApi(page);
    await page.goto('/home');

    await expect(
      page.getByRole('heading', { name: 'ADVENTURER CARD' }),
    ).toBeVisible();
    await expect(page.getByText('TRAIL RUNNER', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Forest Division', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('468 XP / 700 XP', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('46.8 KM', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'EVENT ATTENDANCE' }),
    ).toBeVisible();
    await expect(page.locator('.orathia-home .ora-pixel-frame')).toHaveCount(8);
    await expect(
      page.locator('.orathia-home .ora-pixel-frame .ora-pixel-frame'),
    ).toHaveCount(0);
    await expect(
      page.locator('.orathia-phaser canvas, .orathia-runner-fallback'),
    ).toHaveCount(1, { timeout: 5000 });
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);

    await page.getByRole('link', { name: 'QUEST', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'QUEST BOARD' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'HOME', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'ADVENTURER CARD' }),
    ).toBeVisible();
    await expect(page.locator('.orathia-phaser')).toHaveCount(1);
    expect(consoleErrors).toEqual([]);

    await page.screenshot({
      path: testInfo.outputPath(`orathia-home-${width}.png`),
      fullPage: true,
    });
  });
}
