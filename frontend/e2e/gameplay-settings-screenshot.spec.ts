import { test, expect } from '@playwright/test';

const gameplaySettings = {
  experience_rules: {
    xp_per_km: {
      value: '10',
      active: true,
      editable: true,
      unit: 'XP / KM',
      description: 'Dipakai oleh activity ingestion dan quest berbasis XP.',
    },
    daily_base_xp_cap: {
      value: null,
      active: false,
      editable: false,
      unit: 'XP / HARI',
      description:
        'Belum memiliki consumer di backend saat ini; tidak mengubah XP.',
    },
  },
  activity_requirements: {
    minimum_valid_run_distance_km: {
      value: '1.0',
      active: true,
      editable: true,
      unit: 'KM',
      description: 'Dipakai untuk menghitung progres quest TOTAL_RUNS.',
    },
    minimum_distance_to_earn_xp: {
      value: null,
      active: false,
      editable: false,
      unit: 'KM',
      description:
        'Belum memiliki consumer di backend; activity_xp hanya mensyaratkan distance > 0.',
    },
    ocr_daily_submission_limit: {
      value: 2,
      active: true,
      editable: true,
      unit: 'SUBMISSION / HARI',
      description:
        'Batas OCR submission yang dikonfirmasi per participant per hari Jakarta.',
    },
  },
  adventurer_settings: {
    min_length: 3,
    max_length: 16,
    allow_spaces: true,
    allow_numbers: true,
    description:
      'Spasi awal/akhir dan spasi berulang dinormalisasi. Emoji dan simbol khusus selalu ditolak.',
  },
  configuration_audit: [],
};

function response(data: unknown) {
  return { data, meta: { request_id: 'visual-check' } };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = {};
    if (path.endsWith('/admin/auth/me')) {
      data = {
        actor: 'visual-admin',
        role: 'SUPER_ADMIN',
        permissions: [
          'dashboard.read',
          'config.write',
          'xp.adjust',
          'levels.write',
          'attendance.write',
          'participants.read',
          'participants.write',
        ],
      };
    } else if (path.endsWith('/admin/master-data')) {
      data = {
        levels: [],
        configurations: [],
        attendance_rewards: [],
        gameplay_settings: gameplaySettings,
      };
    } else if (path.endsWith('/admin/participants'))
      data = { items: [], count: 0 };
    else if (path.endsWith('/admin/strava/verifications'))
      data = { items: [], total: 0 };
    else if (path.endsWith('/admin/strava/athletes'))
      data = { items: [], total: 0, mapped_count: 0, unmapped_count: 0 };
    else if (path.endsWith('/admin/strava/activity-history'))
      data = { items: [], total: 0 };
    else if (path.endsWith('/admin/strava/control/status'))
      data = { active_job: null };
    else if (path.endsWith('/admin/strava/control/account'))
      data = { account: {}, session: {} };
    else if (path.endsWith('/admin/strava/control/recovery-history'))
      data = { items: [] };
    else if (path.endsWith('/admin/strava/control/scheduler'))
      data = { enabled: false, interval_minutes: 60 };
    else if (path.endsWith('/admin/guilds')) data = { items: [] };
    else if (path.endsWith('/admin/activities')) data = { items: [], total: 0 };
    else if (path.endsWith('/admin/activity-imports'))
      data = { items: [], status_counts: {} };
    else if (path.endsWith('/admin/ocr-submissions')) data = { items: [] };
    else if (path.endsWith('/admin/quests')) data = { items: [] };
    else if (path.endsWith('/admin/titles')) data = { items: [] };
    else if (path.endsWith('/admin/events')) data = { items: [] };
    else if (path.endsWith('/admin/audit')) data = { items: [] };
    else if (path.endsWith('/admin/users')) data = { items: [] };
    else if (path.endsWith('/admin/attendance')) data = { items: [] };
    else if (path.endsWith('/admin/dashboard'))
      data = {
        active_participants: 0,
        total_activities: 0,
        total_distance_km: 0,
        guild_count: 0,
        generated_at: new Date().toISOString(),
      };
    else if (path.endsWith('/admin/gameplay-settings/preview'))
      data = {
        distance_km: '5',
        xp_per_km: '10',
        raw_xp: '50',
        xp_awarded: 50,
        formula: 'distance_km × xp_per_km, rounded HALF_UP',
        rounding: 'ROUND_HALF_UP',
        minimum_valid_run_distance_km: '1.0',
        daily_base_xp_cap_active: false,
        minimum_distance_to_earn_xp_active: false,
      };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response(data)),
    });
  });
});

test('Gameplay Settings is readable on desktop and mobile', async ({
  page,
}, testInfo) => {
  await page.goto('/admin');
  if (testInfo.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Toggle admin navigation' }).click();
  }
  await page.getByRole('button', { name: 'MASTER DATA', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Gameplay Settings' }),
  ).toBeVisible();
  await expect(page.getByText('XP per Kilometer')).toBeVisible();
  await expect(page.getByText('Daily Base XP Cap')).toBeVisible();
  await expect(page.getByText('NOT ACTIVE').first()).toBeVisible();
  await expect(page.locator('.admin-preview-result')).toContainText('50 XP');
  await expect(page.getByText('APPLICATION CONFIGURATION')).toHaveCount(0);
  await expect(page.locator('body')).toHaveCSS('overflow-x', 'visible');
  const filename =
    testInfo.project.name === 'mobile'
      ? 'gameplay-settings-mobile.png'
      : 'gameplay-settings-desktop.png';
  await page.screenshot({ path: `../.run/${filename}`, fullPage: true });
});
