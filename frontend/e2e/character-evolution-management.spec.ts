import { expect, test, type Page, type Route } from '@playwright/test';

const adminSession = {
  actor: 'synthetic-character-admin',
  role: 'SUPER_ADMIN',
  permissions: [
    'config.write',
    'character.read',
    'character.write',
    'participants.read',
    'activities.read',
    'dashboard.read',
  ],
  must_change_password: false,
};

const adminCharacters = [
  {
    id: 'novice-adventurer',
    name: 'Novice Adventurer',
    min_level: 1,
    max_level: 9,
    theme_color: '#4D9DE0',
    visual_effect: null,
    sprite_asset: 'characters/v1/novice-adventurer.png',
    asset_id: 'novice-adventurer',
    enabled: true,
    sort_order: 0,
    default_aura_type: 'sparkle',
    default_aura_color: 'blue',
  },
  {
    id: 'adventure-runner',
    name: 'Adventure Runner',
    min_level: 10,
    max_level: 24,
    theme_color: '#6F8F4E',
    visual_effect: null,
    sprite_asset: 'characters/v1/adventure-runner.png',
    asset_id: 'adventure-runner',
    enabled: true,
    sort_order: 1,
    default_aura_type: 'power',
    default_aura_color: 'green',
  },
  {
    id: 'crimson-guardian',
    name: 'Crimson Guardian',
    min_level: 25,
    max_level: 49,
    theme_color: '#D86F32',
    visual_effect: 'red-foot-aura',
    sprite_asset: 'characters/v1/crimson-guardian.png',
    asset_id: 'crimson-guardian',
    enabled: true,
    sort_order: 2,
    default_aura_type: 'flame',
    default_aura_color: 'red',
  },
  {
    id: 'orathian-champion',
    name: 'Orathian Champion',
    min_level: 50,
    max_level: null,
    theme_color: '#E0A83A',
    visual_effect: 'gold-body-aura,star-glow',
    sprite_asset: 'characters/v1/orathian-champion.png',
    asset_id: 'orathian-champion',
    enabled: true,
    sort_order: 3,
    default_aura_type: 'flame',
    default_aura_color: 'gold',
    secondary_aura_type: 'sparkle',
    secondary_aura_color: 'gold',
  },
];

const gameplaySettings = {
  experience_rules: {
    xp_per_km: {
      value: '10',
      active: true,
      editable: true,
      unit: 'XP / KM',
      description: 'Synthetic gameplay setting.',
    },
    daily_base_xp_cap: {
      value: null,
      active: false,
      editable: false,
      unit: 'XP / DAY',
      description: 'Inactive synthetic setting.',
    },
  },
  activity_requirements: {
    minimum_valid_run_distance_km: {
      value: '1',
      active: true,
      editable: true,
      unit: 'KM',
      description: 'Synthetic activity requirement.',
    },
    minimum_distance_to_earn_xp: {
      value: null,
      active: false,
      editable: false,
      unit: 'KM',
      description: 'Inactive synthetic setting.',
    },
    ocr_daily_submission_limit: {
      value: 2,
      active: true,
      editable: true,
      unit: 'SUBMISSION / DAY',
      description: 'Synthetic OCR limit.',
    },
  },
  adventurer_settings: {
    min_length: 3,
    max_length: 16,
    allow_spaces: true,
    allow_numbers: true,
    description: 'Synthetic nickname rules.',
  },
  configuration_audit: [],
};

const participantCharacter = {
  version: 1,
  level: 12,
  mode: 'CUSTOM' as const,
  current: { ...adminCharacters[1], fallback: false },
  collection: [
    { ...adminCharacters[0], unlocked: true, eligible: true, equipped: false },
    { ...adminCharacters[1], unlocked: true, eligible: true, equipped: true },
    {
      ...adminCharacters[2],
      unlocked: false,
      eligible: false,
      equipped: false,
      locked_reason: 'Unlocks at level 25',
    },
    {
      ...adminCharacters[3],
      unlocked: false,
      eligible: false,
      equipped: false,
      locked_reason: 'Unlocks at level 50',
    },
  ],
  unlocked_count: 2,
  aura_catalog: [],
  primary_aura_catalog: [],
  secondary_aura_catalog: [],
  head_accessory_catalog: [],
  wings_catalog: [],
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'character-evolution-visual' } };
}

async function installApi(page: Page) {
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = { items: [] };
    if (path.endsWith('/admin/auth/me')) data = adminSession;
    else if (path.endsWith('/admin/characters'))
      data = {
        active_version: 1,
        active: adminCharacters,
        draft_version: 2,
        draft: adminCharacters,
        assets: adminCharacters.map(({ asset_id, name }) => ({
          id: asset_id,
          label: name,
        })),
      };
    else if (path.endsWith('/admin/master-data'))
      data = {
        levels: [],
        configurations: [],
        attendance_rewards: [],
        gameplay_settings: gameplaySettings,
      };
    else if (path.endsWith('/admin/strava/control/account'))
      data = {
        account: {
          target_google_email: 'owner@example.com',
          auto_recovery_enabled: true,
          max_recovery_attempts: 2,
          bound_strava_athlete_id: 'synthetic-athlete',
          identity_verification_status: 'VERIFIED',
          config_version: 1,
        },
        session: { state: 'CONNECTED', auth_state: 'active' },
      };
    else if (path.endsWith('/admin/strava/control/status'))
      data = {
        server: 'online',
        session: { state: 'CONNECTED', auth_state: 'active' },
        sync: { PENDING: 0, SYNCED: 0, UNMAPPED: 0, FAILED: 0 },
        active_job: null,
      };
    else if (path.endsWith('/admin/dashboard'))
      data = {
        active_participants: 1,
        total_activities: 4,
        total_distance_km: 22,
        guild_count: 1,
        generated_at: '2026-12-29T00:00:00Z',
      };
    else if (path.endsWith('/admin/participants'))
      data = { items: [], count: 0 };
    else if (path.endsWith('/admin/activities')) data = { items: [], total: 0 };
    else if (path.endsWith('/auth/me'))
      data = {
        participant: {
          id: 'p1',
          nik: 'SYNTHETIC-001',
          nickname: 'PIXEL RUNNER',
          status: 'ACTIVE',
          division: 'TRAIL WALKER',
          guild: 'Emerald Foxes',
        },
        nickname_rules: {
          min_length: 3,
          max_length: 16,
          allow_spaces: true,
          allow_numbers: true,
        },
        stats: {
          total_xp: 1200,
          current_level: 12,
          current_level_name: 'Adventure Runner',
          next_level_xp: 1600,
          total_activities: 9,
          total_distance_km: 46.8,
          total_duration_seconds: 20640,
        },
        character: participantCharacter,
      };
    else if (path.endsWith('/run/features'))
      data = {
        verified: true,
        features: {
          LIVE_RUN_ENABLED: true,
          ACTIVITY_IMPORT_ENABLED: true,
          ATTENDANCE_ENABLED: false,
          ACTIVITY_HISTORY_ENABLED: true,
          OCR_SUBMISSION_ENABLED: false,
        },
      };
    else if (
      path.endsWith('/character/wardrobe') ||
      path.endsWith('/character/current')
    )
      data = participantCharacter;
    else if (path.endsWith('/titles'))
      data = { active_title: null, catalog: [], owned_count: 0, level: 12 };
    else if (path.endsWith('/activities')) data = { activities: [], total: 0 };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(envelope(data)),
    });
  });
}

test('Character Evolution management is readable on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installApi(page);
  await page.goto('/admin/');
  await page.getByRole('button', { name: 'MASTER DATA', exact: true }).click();
  await page
    .getByRole('tab', { name: 'CHARACTER EVOLUTION', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'CHARACTER EVOLUTION', exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByLabel('EVOLUTION NAME').first()).toHaveValue(
    'Novice Adventurer',
  );
  await expect(page.getByLabel('MINIMUM LEVEL').first()).toHaveValue('1');
  await expect(page.getByText('Available from level 1 to 9')).toBeVisible();
  await expect(page.getByText('CHARACTER ART').first()).toBeVisible();
  await expect(page.getByText('IDLE', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('WALK', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('RUN', { exact: true }).first()).toBeVisible();
  await page.screenshot({
    path: '../.run/character-evolution-admin-desktop.png',
    fullPage: true,
  });
});

test('Character Evolution management remains usable on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApi(page);
  await page.goto('/admin/');
  await page.getByRole('button', { name: 'Toggle admin navigation' }).click();
  await page.getByRole('button', { name: 'MASTER DATA', exact: true }).click();
  await page
    .getByRole('tab', { name: 'CHARACTER EVOLUTION', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'PREVIEW CHANGES' }),
  ).toBeVisible();
  await expect(page.locator('body')).toHaveCSS('overflow-x', 'visible');
  await page.screenshot({
    path: '../.run/character-evolution-admin-mobile.png',
    fullPage: true,
  });
});

test('Choose Your Evolution shows unlock status on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installApi(page);
  await page.goto('/profile');
  await page.getByRole('link', { name: 'CUSTOMIZE CHARACTER' }).click();
  await expect(page.getByRole('heading', { name: 'WARDROBE' })).toBeVisible();
  await expect(page.getByLabel('CHOOSE YOUR EVOLUTION')).toBeVisible();
  await expect(page.getByText('LOCKED · LEVEL 25')).toBeVisible();
  await expect(
    page.getByText('EQUIPPED', { exact: true }).last(),
  ).toBeVisible();
  await page.screenshot({
    path: '../.run/character-evolution-choose-mobile.png',
    fullPage: true,
  });
});
