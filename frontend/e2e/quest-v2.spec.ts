import { expect, test, type Page, type Route } from '@playwright/test';

const participantSession = {
  participant: {
    id: 'quest-synthetic-public-id',
    nik: 'QUEST-001',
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

const baseQuests = [
  {
    id: 'quest-distance',
    name: '20 KM WEEKLY TRAIL',
    quest_type: 'DISTANCE',
    target_value: 20,
    unit: 'KM',
    reward_xp: 100,
    period_type: 'weekly',
    starts_at: '2026-12-22T00:00:00Z',
    ends_at: '2026-12-28T23:59:59Z',
    progress: 16.31,
    progress_percent: 81.55,
    completed: false,
    claimed: false,
    claim_id: null,
    claimable: false,
    claim_blocked_reason: null,
  },
  {
    id: 'quest-long-title',
    name: 'A LONG WEEKLY QUEST TITLE THAT MUST WRAP WITHOUT CLIPPING',
    quest_type: 'DURATION',
    target_value: 120,
    unit: 'MIN',
    reward_xp: 75,
    period_type: 'weekly',
    starts_at: '2026-12-22T00:00:00Z',
    ends_at: '2026-12-28T23:59:59Z',
    progress: 24,
    progress_percent: 20,
    completed: false,
    claimed: false,
    claim_id: null,
    claimable: false,
    claim_blocked_reason: 'In progress.',
  },
  {
    id: 'quest-claimable',
    name: 'RUN THREE DAYS',
    quest_type: 'RUN_DAYS',
    target_value: 3,
    unit: 'DAYS',
    reward_xp: 50,
    period_type: 'daily',
    starts_at: '2026-12-26T00:00:00Z',
    ends_at: '2026-12-26T23:59:59Z',
    progress: 3,
    progress_percent: 100,
    completed: true,
    claimed: false,
    claim_id: null,
    claimable: true,
    claim_blocked_reason: null,
  },
  {
    id: 'quest-neutral',
    name: 'MONTHLY EXPLORER',
    quest_type: 'CUSTOM',
    target_value: 1,
    unit: 'RUN',
    reward_xp: 25,
    period_type: 'monthly',
    starts_at: '2026-12-01T00:00:00Z',
    ends_at: '2026-12-31T23:59:59Z',
    progress: 0,
    progress_percent: 0,
    completed: false,
    claimed: false,
    claim_id: null,
    claimable: false,
    claim_blocked_reason: null,
  },
];

function envelope(data: unknown) {
  return { data, meta: { request_id: 'quest-v2-ui' } };
}

async function installQuestApi(page: Page) {
  let quests = baseQuests.map((quest) => ({ ...quest }));
  let failNextSessionRefresh = false;
  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new globalThis.URL(route.request().url());
    if (url.pathname.endsWith('/auth/me')) {
      if (failNextSessionRefresh) {
        failNextSessionRefresh = false;
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            error: { message: 'An unexpected error occurred.' },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope(participantSession)),
      });
    }
    if (
      url.pathname.endsWith('/quests') &&
      route.request().method() === 'GET'
    ) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ quests })),
      });
    }
    if (
      url.pathname.endsWith('/quests/quest-claimable/claim') &&
      route.request().method() === 'POST'
    ) {
      failNextSessionRefresh = true;
      quests = quests.map((quest) =>
        quest.id === 'quest-claimable'
          ? { ...quest, claimed: true, claimable: false, claim_id: 'claim-1' }
          : quest,
      );
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(envelope({ status: 'CLAIMED', xp_awarded: 50 })),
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
  test(`Quest V2 fits ${width}px portrait`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await installQuestApi(page);
    await page.goto('/quest');

    await expect(
      page.getByRole('heading', { name: 'QUEST BOARD' }),
    ).toBeVisible();
    await expect(page.getByText('LEGACY ORA MISSIONS')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(4);
    await expect(page.locator('.quest-mission-card')).toHaveCount(4);
    await expect(page.locator('.quest-mission-scenic')).toHaveCount(4);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      )
      .toBe(true);
    if (width === 390) {
      await page.screenshot({
        path: testInfo.outputPath('quest-v2-390.png'),
        fullPage: true,
      });
    }
  });
}

test('Quest filters and claim eligibility remain functional', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installQuestApi(page);
  await page.goto('/quest');

  await expect(page.getByRole('button', { name: 'CLAIM REWARD' })).toHaveCount(
    1,
  );
  await page.getByRole('tab', { name: 'DAILY' }).click();
  await expect(page.locator('.quest-mission-card')).toHaveCount(1);
  await expect(page.getByText('RUN THREE DAYS')).toBeVisible();
  await page.getByRole('tab', { name: 'ALL' }).click();
  await expect(
    page.getByText('A LONG WEEKLY QUEST TITLE THAT MUST WRAP WITHOUT CLIPPING'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'CLAIM REWARD' }).click();
  await expect(page.getByText('CLAIMED: 50 XP')).toBeVisible();
  await expect(page.getByText('Claimed for this period.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'CLAIM REWARD' })).toHaveCount(
    0,
  );
});

test('Quest claim is not marked failed when profile refresh fails afterward', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installQuestApi(page);
  await page.goto('/quest');

  await page.getByRole('button', { name: 'CLAIM REWARD' }).click();
  await expect(page.getByText('CLAIMED: 50 XP')).toBeVisible();
  await expect(page.getByText('Claimed for this period.')).toBeVisible();
  await expect(page.getByText('An unexpected error occurred.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'CLAIM REWARD' })).toHaveCount(
    0,
  );
});
