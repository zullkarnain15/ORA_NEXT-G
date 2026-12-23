import { expect, test } from '@playwright/test';
import { URL } from 'node:url';

const session = {
  actor: 'synthetic-owner',
  role: 'SUPER_ADMIN',
  permissions: [
    'participants.read',
    'participants.write',
    'mapping.write',
    'admin.users.read',
    'quests.write',
    'events.write',
    'xp.adjust',
  ],
  must_change_password: false,
};

function response(data: unknown) {
  return { data, meta: { request_id: 'synthetic-admin-ui' } };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/admin/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = { items: [] };
    if (path.endsWith('/auth/me')) data = session;
    else if (path.endsWith('/dashboard')) {
      data = {
        active_participants: 0,
        total_activities: 0,
        total_distance_km: 0,
        guild_count: 0,
        generated_at: '2026-12-23T00:00:00Z',
      };
    } else if (path.endsWith('/master-data')) {
      data = {
        levels: [],
        config: [],
        attendance_rewards: [],
      };
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response(data)),
    });
  });
});

for (const width of [375, 390, 768, 1024, 1366, 1440]) {
  test(`admin center has no page overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/admin/');
    await expect(
      page.getByRole('heading', { name: 'OPERATIONS CONSOLE' }),
    ).toBeVisible();
    if (width <= 700) {
      await page
        .getByRole('button', { name: 'Toggle admin navigation' })
        .click();
    }
    await expect(
      page.getByRole('button', { name: 'STRAVA INTEGRATION' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`admin-${width}.png`),
      fullPage: true,
    });
  });
}
