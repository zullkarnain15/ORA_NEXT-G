import { expect, test, type Route } from '@playwright/test';

const session = {
  participant: {
    id: 'you-visual-participant',
    nik: 'YOU-001',
    nickname: 'TRAIL RUNNER',
    status: 'active',
    division: 'Forest Division',
    guild: 'EMERALD GUILD',
  },
  stats: {
    total_xp: 540,
    current_level: 2,
    current_level_name: 'Trail Walker',
    next_level_xp: 700,
    total_activities: 11,
    total_distance_km: 54.1,
    total_duration_seconds: 20640,
  },
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'you-visual' } };
}

test('YOU keeps profile actions, idle runner, frames, and legacy navigation', async ({
  page,
}, testInfo) => {
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new globalThis.URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(session)),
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
                id: 'activity-1',
                activity_id: 'run-1',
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
            ],
            total: 1,
          }),
        ),
      });
    }
    if (path.endsWith('/auth/profile') && method === 'PATCH') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            participant: { ...session.participant, nickname: 'UPDATED RUNNER' },
          }),
        ),
      });
    }
    if (path.endsWith('/auth/logout') && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ logged_out: true })),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope({})),
    });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/profile');
  await expect(
    page.getByRole('heading', { name: 'ADVENTURER PROFILE' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'IDENTITY' })).toBeVisible();
  await expect(
    page.getByText('Guild: EMERALD GUILD', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('.you-profile-runner')).toBeVisible();
  await expect(page.locator('.you-card.ora-pixel-frame')).toHaveCount(3);

  const profileBackground = await page
    .locator('.you-profile-stage')
    .evaluate((node) => window.getComputedStyle(node).backgroundImage);
  expect(profileBackground).toContain('profile-stage.webp');
  expect(profileBackground).not.toContain('linear-gradient');
  await expect(page.locator('.you-profile-stage')).toHaveCSS('filter', 'none');
  await expect(page.locator('.you-profile-stage')).toHaveCSS(
    'border-top-width',
    '0px',
  );

  const navSources = await page
    .locator('.bottom-nav a img')
    .evaluateAll((images) => images.map((image) => image.getAttribute('src')));
  expect(navSources).toEqual([
    '/local-ora-assets/home.png',
    '/local-ora-assets/quest.png',
    '/local-ora-assets/run.png',
    '/local-ora-assets/guild.png',
    '/local-ora-assets/you.png',
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await expect(page.locator('.you-profile-runner canvas')).toBeVisible({
    timeout: 10_000,
  });
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 1366, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBeTruthy();
    await expect(page.locator('.you-profile-runner canvas')).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({
      path: testInfo.outputPath(`you-visual-${viewport.width}.png`),
      fullPage: true,
    });
  }

  await page.getByLabel('NICKNAME').fill('UPDATED');
  await page.getByRole('button', { name: 'SAVE PROFILE' }).click();
  await expect(page.getByText('Profile saved.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'LOG OUT' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
