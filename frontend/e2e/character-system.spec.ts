import { expect, test, type Page, type Route } from '@playwright/test';

const current = {
  id: 'adventure-runner',
  name: 'Adventure Runner',
  min_level: 10,
  max_level: 24,
  theme_color: '#6F8F4E',
  visual_effect: null,
  sprite_asset: 'characters/v1/adventure-runner.png',
  enabled: true,
  sort_order: 1,
  unlocked: true,
  eligible: true,
  equipped: true,
  fallback: false,
};
const collection = [
  { ...current, id: 'novice-adventurer', name: 'Novice Adventurer', min_level: 1, max_level: 9, equipped: false },
  current,
  { ...current, id: 'crimson-guardian', name: 'Crimson Guardian', min_level: 25, max_level: 49, visual_effect: 'red-foot-aura', unlocked: false, eligible: false, equipped: false, locked_reason: 'Unlocks at level 25' },
  { ...current, id: 'orathian-champion', name: 'Orathian Champion', min_level: 50, max_level: null, visual_effect: 'gold-body-aura,star-glow', unlocked: false, eligible: false, equipped: false, locked_reason: 'Unlocks at level 50' },
];
const character = {
  version: 1,
  level: 12,
  mode: 'AUTO' as const,
  current,
  collection,
  unlocked_count: 2,
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'character-test' } };
}

async function installParticipantApi(page: Page) {
  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({
          participant: { id: 'p1', nik: '1234', nickname: 'RUNNER', status: 'ACTIVE', division: 'TRAIL WALKER', guild: 'Emerald Foxes' },
          stats: { total_xp: 1200, current_level: 12, current_level_name: 'Adventure Runner', next_level_xp: 1600, total_activities: 9, total_distance_km: 46.8, total_duration_seconds: 20640 },
          character,
        })),
      });
    }
    if (path.endsWith('/run/features')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ verified: true, features: { LIVE_RUN_ENABLED: true, ACTIVITY_IMPORT_ENABLED: true, ATTENDANCE_ENABLED: false, ACTIVITY_HISTORY_ENABLED: true, OCR_SUBMISSION_ENABLED: false } })) });
    }
    if (path.endsWith('/character/wardrobe') || path.endsWith('/character/current')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope(character)) });
    }
    if (path.endsWith('/character/equipment')) {
      const payload = JSON.parse(route.request().postData() ?? '{}') as { mode?: string };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ ...character, mode: payload.mode === 'CUSTOM' ? 'CUSTOM' : 'AUTO' })) });
    }
    if (path.endsWith('/activities')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ activities: [], total: 0 })) });
    }
    if (path.endsWith('/quests')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ quests: [] })) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(envelope({ items: [] })) });
  });
}

for (const width of [360, 390, 430]) {
  test(`character system remains usable at ${width}px portrait`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await installParticipantApi(page);
    await page.goto('/home');
    await expect(page.locator('[data-character-id="adventure-runner"]')).toBeVisible();
    await expect(page.locator('[data-character-id="adventure-runner"]')).toHaveAttribute('data-animation-state', /IDLE|WALK|RUN/);
    await expect(page.locator('body')).toHaveCSS('overflow-x', 'visible');
    await page.goto('/profile');
    await page.getByRole('link', { name: 'CUSTOMIZE CHARACTER' }).click();
    await expect(page.getByRole('heading', { name: 'WARDROBE' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'LOCKED' })).toHaveCount(2);
    await page.getByRole('button', { name: 'RUN', exact: true }).click();
    await expect(page.locator('.wardrobe-preview .ora-character')).toHaveAttribute('data-animation-state', 'RUN');
    await page.getByRole('button', { name: 'CUSTOM COSTUME' }).click();
    await expect(page.getByRole('button', { name: 'CUSTOM COSTUME' })).toBeVisible();
  });
}

test('Home cycles through the actual idle, walk, and run animation states', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installParticipantApi(page);
  await page.goto('/home');
  const runner = page.locator('[data-character-id="adventure-runner"]');
  await expect(runner).toHaveAttribute('data-animation-state', 'IDLE');
  await page.waitForTimeout(3600);
  await expect(runner).toHaveAttribute('data-animation-state', 'WALK');
  await page.waitForTimeout(3200);
  await expect(runner).toHaveAttribute('data-animation-state', 'RUN');
  await page.waitForTimeout(4200);
  await expect(runner).toHaveAttribute('data-animation-state', 'IDLE');
});
