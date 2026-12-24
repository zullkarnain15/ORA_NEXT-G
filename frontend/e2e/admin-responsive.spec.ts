import { expect, test } from '@playwright/test';
import { URL } from 'node:url';

const session = {
  actor: 'synthetic-owner',
  role: 'SUPER_ADMIN',
  permissions: [
    'participants.read',
    'participants.write',
    'mapping.write',
    'strava.read',
    'strava.sync',
    'strava.retry',
    'strava.scheduler',
    'admin.users.read',
    'quests.write',
    'events.write',
    'xp.adjust',
    'activities.read',
    'activities.write',
    'config.write',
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
    else if (path.endsWith('/strava/control/status')) {
      data = {
        server: 'online',
        session: { state: 'CONNECTED', auth_state: 'active' },
        sync: { PENDING: 0, SYNCED: 0, UNMAPPED: 0, FAILED: 0 },
        scheduler: { enabled: false, interval_minutes: 120, config_version: 1 },
        ora: { connection_status: 'CONNECTED' },
        active_job: null,
      };
    } else if (path.endsWith('/strava/control/account')) {
      data = {
        account: {
          target_google_email: 'owner@example.com',
          auto_recovery_enabled: true,
          max_recovery_attempts: 2,
          bound_strava_athlete_id: '1310617363',
          identity_verification_status: 'VERIFIED',
          config_version: 1,
        },
        session: { state: 'CONNECTED', auth_state: 'active' },
      };
    } else if (path.endsWith('/strava/control/recovery-history')) {
      data = { items: [] };
    } else if (path.endsWith('/strava/control/scheduler')) {
      data = { enabled: false, interval_minutes: 120, config_version: 1 };
    } else if (path.endsWith('/dashboard')) {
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
        configurations: [],
        attendance_rewards: [],
      };
    } else if (path.endsWith('/participants')) {
      data = {
        items: [
          {
            participant_id: 'synthetic-public-id',
            id: 'synthetic-db-id',
            nik_masked: 'SYN•••001',
            nik: 'SYNTHETIC-001',
            nickname: 'PIXEL RUNNER',
            status: 'active',
            guild: 'FOREST GUILD',
            guild_id: 'synthetic-guild-id',
            division: 'Synthetic Division',
            current_level: 3,
            total_xp: 120,
            total_distance_km: 24.5,
            total_activities: 6,
          },
        ],
        count: 1,
      };
    } else if (path.endsWith('/activities')) {
      data = {
        items: [
          {
            id: 'synthetic-activity-id',
            activity_id: 'admin-synthetic-activity',
            source_system: 'manual',
            source_label: 'ADMIN_MANUAL',
            started_at: '2026-12-23T07:00:00+07:00',
            ended_at: '2026-12-23T07:30:00+07:00',
            duration_seconds: 1800,
            distance_km: 5,
            avg_pace_seconds_per_km: 360,
            status: 'accepted',
            source_url: null,
            participant_id: 'synthetic-public-id',
            nickname: 'PIXEL RUNNER',
            nik: 'SYNTHETIC-001',
            guild: 'FOREST GUILD',
            xp_awarded: 50,
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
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

for (const width of [375, 1366]) {
  test(`activity and XP forms render at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/admin/');
    if (width <= 700) {
      await page
        .getByRole('button', { name: 'Toggle admin navigation' })
        .click();
    }
    await page.getByRole('button', { name: 'ACTIVITIES', exact: true }).click();
    await expect(
      page.getByRole('table', { name: 'Activity monitor' }),
    ).toBeVisible();
    if (width > 700) {
      await expect(
        page.getByRole('columnheader', { name: 'NICKNAME' }),
      ).toBeVisible();
    }
    await page
      .getByRole('button', { name: 'ADD ACTIVITY', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'ADD ADMIN ACTIVITY' }),
    ).toBeVisible();
    await expect(page.getByLabel('DURATION (MINUTES)')).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath(`admin-activity-${width}.png`),
      fullPage: true,
    });
    await page.getByRole('button', { name: 'CANCEL' }).click();
    if (width <= 700) {
      await page
        .getByRole('button', { name: 'Toggle admin navigation' })
        .click();
    }
    await page
      .getByRole('button', { name: 'MASTER DATA', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'XP ADJUSTMENT' }),
    ).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath(`admin-xp-${width}.png`),
      fullPage: true,
    });
  });
}
