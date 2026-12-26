import { expect, test, type Route } from '@playwright/test';

const session = {
  participant: {
    id: 'guild-visual-participant',
    nik: 'GUILD-001',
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
    total_activities: 9,
    total_distance_km: 54.1,
    total_duration_seconds: 20640,
  },
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'guild-visual' } };
}

test('Guild Hall keeps dynamic tabs and scenic portrait layout', async ({
  page,
}, testInfo) => {
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new globalThis.URL(route.request().url()).pathname;
    if (path.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(session)),
      });
    }
    if (path.endsWith('/guild')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            status: 'ACTIVE',
            guild: {
              id: 'emerald-guild',
              name: 'EMERALD GUILD',
              emblem: 'guild.png',
              member_count: 2,
              total_xp: 540,
              total_distance_km: 54.1,
              total_activities: 9,
            },
            members: [
              {
                nickname: 'TRAIL RUNNER',
                total_xp: 540,
                current_level: 2,
                total_distance_km: 54.1,
              },
              {
                nickname: 'LONG NAME RUNNER',
                total_xp: 280,
                current_level: 1,
                total_distance_km: 22.4,
              },
            ],
            guild_rankings: [
              {
                rank: 1,
                id: 'emerald-guild',
                emblem: 'guild.png',
                name: 'EMERALD GUILD',
                member_count: 2,
                total_xp: 540,
                total_distance_km: 54.1,
              },
            ],
          }),
        ),
      });
    }
    if (path.endsWith('/leaderboard')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          envelope({
            scope: 'GLOBAL',
            metric: 'TOTAL_XP',
            entries: [
              {
                rank: 1,
                nickname: 'TRAIL RUNNER',
                nik: 'GUILD-001',
                guild: 'EMERALD GUILD',
                guild_emblem: 'guild.png',
                total_xp: 540,
                total_distance_km: 54.1,
                total_activities: 9,
                current_level: 2,
              },
            ],
            current_user_rank: 1,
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

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/guild');
  await expect(page.getByRole('heading', { name: 'GUILD HALL' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'EMERALD GUILD' }),
  ).toBeVisible();
  await expect(page.getByText('54.1 KM', { exact: true })).toBeVisible();

  const backgroundImage = await page
    .locator('.guild-hero-artwork')
    .evaluate((node) => window.getComputedStyle(node).backgroundImage);
  expect(backgroundImage).toContain('guild-hall.webp');
  const heroBorder = await page
    .locator('.guild-hero-panel')
    .evaluate((node) => {
      const style = window.getComputedStyle(node);
      return {
        borderWidth: style.borderTopWidth,
        clipPath: style.clipPath,
        hasSharedFrame: node.classList.contains('ora-pixel-frame'),
      };
    });
  expect(heroBorder.borderWidth).toBe('0px');
  expect(heroBorder.clipPath).toBe('none');
  expect(heroBorder.hasSharedFrame).toBeTruthy();

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: testInfo.outputPath('guild-visual-390.png'),
    fullPage: true,
  });

  await page.getByRole('tab', { name: 'GLOBAL RANKING' }).click();
  await expect(
    page.getByRole('table', { name: 'Global ranking' }),
  ).toBeVisible();
  await expect(page.getByText('Your rank: 1', { exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'GUILD RANKING' }).click();
  await expect(
    page.getByRole('table', { name: 'Guild ranking' }),
  ).toBeVisible();
  await expect(page.getByText('EMERALD GUILD', { exact: true })).toBeVisible();
});
