import { expect, test, type Page, type Route } from '@playwright/test';
import { URL } from 'node:url';

const session = {
  actor: 'batch2-owner',
  role: 'SUPER_ADMIN',
  permissions: [
    'dashboard.read',
    'participants.read',
    'participants.write',
    'mapping.write',
    'activities.read',
    'activities.write',
    'strava.read',
    'strava.sync',
    'strava.retry',
    'strava.scheduler',
    'admin.users.read',
    'config.write',
  ],
  must_change_password: false,
};

const participant = {
  participant_id: 'participant-public-id',
  id: 'participant-db-id',
  nik_masked: 'NIK•••001',
  nik: 'BATCH2-001',
  nickname: 'PIXEL RUNNER',
  status: 'ACTIVE',
  guild: 'FOREST GUILD',
  guild_id: 'guild-id',
  division: 'Synthetic Division',
  current_level: 3,
  total_xp: 120,
  total_distance_km: 24.5,
  total_activities: 6,
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'admin-batch2-ui' } };
}

async function fulfill(route: Route, data: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(status >= 400 ? { error: data } : envelope(data)),
  });
}

async function installApi(page: Page) {
  let athleteRegistered = false;
  let participantUpdated = false;
  let retryCount = 0;

  await page.route('**/api/v1/admin/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();

    if (path.endsWith('/auth/me')) return fulfill(route, session);
    if (path.endsWith('/dashboard') || path.endsWith('/reports')) {
      return fulfill(route, {
        active_participants: 1,
        total_activities: 2,
        total_distance_km: 12,
        guild_count: 1,
        generated_at: '2026-12-25T00:00:00Z',
      });
    }
    if (path.endsWith('/participants') && method === 'GET') {
      return fulfill(route, {
        items: [
          {
            ...participant,
            nickname: participantUpdated
              ? 'UPDATED RUNNER'
              : participant.nickname,
          },
        ],
        count: 1,
      });
    }
    if (
      path.endsWith('/participants/participant-public-id') &&
      method === 'PATCH'
    ) {
      participantUpdated = true;
      return fulfill(route, {
        participant: { ...participant, nickname: 'UPDATED RUNNER' },
      });
    }
    if (path.endsWith('/guilds')) {
      return fulfill(route, {
        items: [
          {
            id: 'guild-id',
            name: 'FOREST',
            display_name: 'FOREST GUILD',
            description: null,
            status: 'ACTIVE',
            sort_order: 1,
            member_count: 1,
            membership_history_count: 1,
            total_xp: 120,
            total_distance_km: 24.5,
          },
          {
            id: 'empty-guild-id',
            name: 'EMPTY',
            display_name: 'EMPTY GUILD',
            description: null,
            status: 'INACTIVE',
            sort_order: 2,
            member_count: 0,
            membership_history_count: 0,
            total_xp: 0,
            total_distance_km: 0,
          },
        ],
      });
    }
    if (path.endsWith('/strava/athletes') && method === 'POST') {
      athleteRegistered = true;
      const payload = request.postDataJSON() as Record<string, string>;
      return fulfill(route, {
        athlete_id: payload.athlete_id,
        athlete_name: payload.athlete_name,
        source: 'MANUAL_REGISTRATION',
      });
    }
    if (path.endsWith('/strava/athletes') && method === 'GET') {
      const items = [
        {
          athlete_id: athleteRegistered ? '987654321' : '1310617363',
          athlete_name: athleteRegistered ? 'Manual Athlete' : 'Synced Athlete',
          source: athleteRegistered ? 'MANUAL_REGISTRATION' : 'STRAVA_SYNC',
          participant: null,
          discovered_activity_count: 0,
          last_seen_at: null,
          mapping_id: null,
          mapped: false,
          pending_activity_count: 0,
          synced_activity_count: 0,
        },
      ];
      return fulfill(route, {
        items,
        total: 1,
        mapped_count: 0,
        unmapped_count: 1,
      });
    }
    if (path.endsWith('/activities')) {
      return fulfill(route, {
        items: [
          {
            id: 'activity-id',
            started_at: '2026-12-25T08:00:00Z',
            distance_km: 5,
            duration_seconds: 1800,
            avg_pace_seconds_per_km: 360,
            xp_awarded: 25,
            source_system: 'STRAVA_SYNC',
            source_label: 'STRAVA SYNC',
            status: 'accepted',
            nik: 'BATCH2-001',
            nickname: 'PIXEL RUNNER',
            guild: 'FOREST GUILD',
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });
    }
    if (path.endsWith('/activity-imports') && method === 'GET') {
      return fulfill(route, {
        items: [
          {
            id: 'import-id',
            activity_id: 'strava-activity-id',
            athlete_id: '1310617363',
            source_url: 'https://strava.example/activity',
            status: retryCount ? 'QUEUED' : 'FAILED',
            rejection_reason: null,
            failure_reason: retryCount ? null : 'Temporary processing error',
            created_at: '2026-12-25T08:00:00Z',
            nik: 'BATCH2-001',
            nickname: 'PIXEL RUNNER',
            athlete_name: 'Synced Athlete',
            activity: { activity_title: 'Morning Run', distance_km: 5 },
          },
        ],
        total: 1,
        limit: 50,
        offset: 0,
      });
    }
    if (
      path.endsWith('/activity-imports/import-id/retry') &&
      method === 'POST'
    ) {
      retryCount += 1;
      return fulfill(route, { id: 'import-id', status: 'QUEUED' });
    }
    if (path.endsWith('/master-data')) {
      return fulfill(route, {
        levels: [],
        configurations: [],
        attendance_rewards: [],
      });
    }
    if (
      path.endsWith('/users') ||
      path.endsWith('/audit') ||
      path.endsWith('/attendance')
    ) {
      return fulfill(route, { items: [] });
    }
    if (path.endsWith('/quests') || path.endsWith('/events')) {
      return fulfill(route, { items: [] });
    }
    if (
      path.endsWith('/strava/activity-history') ||
      path.endsWith('/strava/mappings')
    ) {
      return fulfill(route, {
        items: [],
        total: 0,
        mapped_count: 0,
        unmapped_count: 0,
      });
    }
    if (path.endsWith('/strava/control/status')) {
      return fulfill(route, {
        server: 'online',
        session: { state: 'CONNECTED', auth_state: 'active' },
        sync: { PENDING: 0, SYNCED: 0, UNMAPPED: 0, FAILED: 0 },
        scheduler: { enabled: false, interval_minutes: 60, config_version: 1 },
        ora: { connection_status: 'CONNECTED' },
        active_job: null,
      });
    }
    if (path.endsWith('/strava/control/account')) {
      return fulfill(route, {
        account: {
          target_google_email: 'owner@example.com',
          auto_recovery_enabled: true,
          max_recovery_attempts: 2,
          config_version: 1,
        },
        session: { state: 'CONNECTED', auth_state: 'active' },
      });
    }
    if (path.endsWith('/strava/control/recovery-history'))
      return fulfill(route, { items: [] });
    if (path.endsWith('/strava/control/scheduler'))
      return fulfill(route, {
        enabled: false,
        interval_minutes: 60,
        config_version: 1,
      });
    return fulfill(route, { items: [] });
  });

  return {
    get retryCount() {
      return retryCount;
    },
  };
}

async function openAdmin(page: Page) {
  await page.goto('/admin/');
  await expect(
    page.getByRole('heading', { name: 'OPERATIONS CONSOLE' }),
  ).toBeVisible();
  const navigationToggle = page.getByRole('button', {
    name: 'Toggle admin navigation',
  });
  if (await navigationToggle.isVisible()) await navigationToggle.click();
}

async function navigateAdmin(page: Page, name: string) {
  const target = page.getByRole('button', { name });
  if (!(await target.isVisible())) {
    await page.getByRole('button', { name: 'Toggle admin navigation' }).click();
  }
  await target.click();
}

test('admin center exposes Batch 2 activity, athlete, and participant controls', async ({
  page,
}) => {
  const state = await installApi(page);
  await openAdmin(page);

  await navigateAdmin(page, 'ACTIVITIES');
  await expect(
    page.getByRole('heading', { name: 'ACTIVITY MONITOR' }),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'SOURCE' })
    .selectOption('STRAVA_SYNC');
  await expect(page.getByRole('cell', { name: 'STRAVA SYNC' })).toBeVisible();
  await page.getByRole('button', { name: 'STRAVA LINK IMPORT QUEUE' }).click();
  await expect(page.getByText('Temporary processing error')).toBeVisible();
  await page.getByRole('button', { name: 'RETRY' }).click();
  await expect(
    page.getByText('Activity import returned to the automatic queue.'),
  ).toBeVisible();
  expect(state.retryCount).toBe(1);

  await navigateAdmin(page, 'STRAVA INTEGRATION');
  await page.getByRole('button', { name: 'ATHLETES', exact: true }).click();
  await page.getByRole('button', { name: 'ADD ATHLETE' }).click();
  await page.getByLabel('ATHLETE ID').fill('987654321');
  await page.getByLabel('ATHLETE NAME').fill('Manual Athlete');
  await page.getByRole('button', { name: 'REGISTER ATHLETE' }).click();
  await expect(
    page.getByText(/registered from MANUAL_REGISTRATION/),
  ).toBeVisible();
  await expect(page.getByText('Manual Athlete')).toBeVisible();

  await navigateAdmin(page, 'PARTICIPANTS');
  await page.locator('details.admin-action-menu summary').click();
  await page.getByRole('button', { name: 'EDIT PROFILE' }).click();
  await page
    .getByRole('dialog', { name: 'EDIT PARTICIPANT' })
    .getByLabel('NICKNAME')
    .fill('UPDATED RUNNER');
  await page.getByRole('button', { name: 'SAVE CHANGES' }).click();
  await expect(page.getByText('Participant profile updated.')).toBeVisible();
});

test('guild history blocks hard delete with specific operator guidance', async ({
  page,
}) => {
  await installApi(page);
  await openAdmin(page);
  await navigateAdmin(page, 'GUILD MANAGEMENT');

  const historicalRow = page
    .locator('.admin-row')
    .filter({ hasText: 'FOREST GUILD' });
  await expect(
    historicalRow.getByRole('button', { name: 'DELETE BLOCKED' }),
  ).toBeDisabled();
  await expect(
    historicalRow.getByText(
      'Cannot delete: 1 historical membership record retained.',
    ),
  ).toBeVisible();

  const emptyRow = page
    .locator('.admin-row')
    .filter({ hasText: 'EMPTY GUILD' });
  await expect(
    emptyRow.getByRole('button', { name: 'DELETE', exact: true }),
  ).toBeEnabled();
});
