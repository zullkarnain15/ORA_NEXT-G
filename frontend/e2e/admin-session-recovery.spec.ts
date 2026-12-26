import { expect, test, type Page, type Route } from '@playwright/test';
import { URL } from 'node:url';

const session = {
  actor: 'owner',
  role: 'SUPER_ADMIN',
  permissions: [
    'dashboard.read',
    'participants.read',
    'participants.write',
    'mapping.write',
    'activities.read',
    'activities.write',
    'quests.write',
    'events.write',
    'xp.adjust',
    'admin.users.read',
    'strava.read',
    'strava.sync',
    'strava.retry',
    'strava.scheduler',
  ],
  must_change_password: false,
};

const account = {
  target_google_email: 'owner@example.com',
  auto_recovery_enabled: true,
  max_recovery_attempts: 2,
  bound_strava_athlete_id: '1310617363',
  identity_verification_status: 'VERIFIED',
  last_successful_authentication: '2026-12-24T12:00:00Z',
  config_version: 1,
};

function envelope(data: unknown) {
  return { data, meta: { request_id: 'admin-session-recovery-test' } };
}

async function fulfill(route: Route, data: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(status >= 400 ? { error: data } : envelope(data)),
  });
}

async function installApi(
  page: Page,
  options: { loginRequired?: boolean; waitingForConfirmation?: boolean } = {},
) {
  let loggedIn = !options.loginRequired;
  let confirmed = !options.waitingForConfirmation;
  let checkMode: 'success' | 'error' = 'success';
  let reconnectMode: 'success' | 'error' = 'success';
  let savedPayload: Record<string, unknown> | null = null;
  let jobStatusChecks = 0;
  const sessionSnapshot = () => ({
    state: confirmed ? 'CONNECTED' : 'WAITING_FOR_CONFIRMATION',
    lifecycle_state: confirmed ? 'CONNECTED' : 'WAITING_FOR_CONFIRMATION',
    auth_state: 'active',
    strava_auth_status: 'CONNECTED',
    observed_athlete_id: '1310617363',
    last_successful_authentication: '2026-12-24T12:05:00Z',
  });
  const accountSnapshot = () => ({
    account: {
      ...account,
      bound_strava_athlete_id: confirmed
        ? account.bound_strava_athlete_id
        : null,
      identity_verification_status: confirmed ? 'VERIFIED' : 'UNCONFIRMED',
      trusted_strava_account_status: confirmed ? 'VERIFIED' : 'UNCONFIRMED',
    },
    session: sessionSnapshot(),
  });

  await page.route('**/api/v1/admin/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    if (path.endsWith('/auth/me')) {
      if (!loggedIn) return fulfill(route, { message: 'Unauthorized' }, 401);
      return fulfill(route, session);
    }
    if (path.endsWith('/auth/login')) {
      loggedIn = true;
      return fulfill(route, session);
    }
    if (!loggedIn) return fulfill(route, { message: 'Unauthorized' }, 401);
    if (path.endsWith('/strava/control/session/check')) {
      if (checkMode === 'error') {
        return fulfill(route, { message: 'Session probe unavailable.' }, 503);
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (options.waitingForConfirmation && !confirmed) {
        return fulfill(route, accountSnapshot());
      }
      return fulfill(route, {
        state: 'CONNECTED',
        auth_state: 'active',
        last_successful_authentication: '2026-12-24T12:05:00Z',
      });
    }
    if (path.endsWith('/strava/control/session/reconnect')) {
      if (reconnectMode === 'error') {
        return fulfill(route, { message: 'Reconnect unavailable.' }, 503);
      }
      return fulfill(route, { state: 'CONNECTED', auth_state: 'active' });
    }
    if (path.endsWith('/strava/control/account/confirm')) {
      confirmed = true;
      return fulfill(route, accountSnapshot());
    }
    if (path.endsWith('/strava/control/account') && method === 'PUT') {
      savedPayload = JSON.parse(route.request().postData() ?? '{}') as Record<
        string,
        unknown
      >;
      return fulfill(route, accountSnapshot());
    }
    if (path.endsWith('/strava/control/account')) {
      return fulfill(route, accountSnapshot());
    }
    if (path.endsWith('/strava/control/status')) {
      return fulfill(route, {
        server: 'online',
        session: sessionSnapshot(),
        sync: { PENDING: 0, SYNCED: 0, UNMAPPED: 0, FAILED: 0 },
        scheduler: { enabled: false, interval_minutes: 120, config_version: 1 },
        ora: { connection_status: 'CONNECTED' },
        active_job: null,
      });
    }
    if (path.endsWith('/strava/control/sync') && method === 'POST') {
      return fulfill(route, {
        job_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        status: 'PENDING',
        phase: 'QUEUED',
        created_at: '2026-12-24T12:10:00Z',
      });
    }
    if (
      path.endsWith('/strava/control/jobs/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    ) {
      jobStatusChecks += 1;
      if (jobStatusChecks === 1) {
        return fulfill(route, {
          job_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          status: 'RUNNING',
          phase: 'EXTRACTING_FEED',
          started_at: '2026-12-24T12:10:00Z',
        });
      }
      return fulfill(route, {
        job_id: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        status: 'COMPLETED',
        phase: 'COMPLETED',
        started_at: '2026-12-24T12:10:00Z',
        completed_at: '2026-12-24T12:10:01Z',
        result: {
          summary: {
            feed_items_found: 1,
            unique_activities: 1,
            new_records_saved: 1,
            execution_duration_seconds: 1,
          },
          ora: { inserted: 1, statuses: [{ status: 'NEW' }] },
        },
      });
    }
    if (
      path.endsWith(
        '/strava/control/jobs/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/result',
      )
    ) {
      return fulfill(route, {
        summary: {
          feed_items_found: 1,
          unique_activities: 1,
          new_records_saved: 1,
          execution_duration_seconds: 1,
        },
        ora: { inserted: 1, statuses: [{ status: 'NEW' }] },
      });
    }
    if (path.endsWith('/strava/control/recovery-history')) {
      return fulfill(route, { items: [] });
    }
    if (path.endsWith('/strava/control/scheduler')) {
      return fulfill(route, {
        enabled: false,
        interval_minutes: 120,
        config_version: 1,
      });
    }
    if (path.endsWith('/dashboard')) {
      return fulfill(route, {
        active_participants: 0,
        total_activities: 0,
        total_distance_km: 0,
        guild_count: 0,
        generated_at: '2026-12-24T00:00:00Z',
      });
    }
    if (path.endsWith('/master-data')) {
      return fulfill(route, {
        levels: [],
        config: [],
        configurations: [],
        attendance_rewards: [],
      });
    }
    if (
      path.endsWith('/guilds') ||
      path.endsWith('/events') ||
      path.endsWith('/audit') ||
      path.endsWith('/attendance') ||
      path.endsWith('/users')
    ) {
      return fulfill(route, { items: [] });
    }
    if (
      path.endsWith('/participants') ||
      path.endsWith('/activities') ||
      path.endsWith('/quests') ||
      path.endsWith('/strava/athletes') ||
      path.endsWith('/strava/activity-history')
    ) {
      return fulfill(route, {
        items: [],
        total: 0,
        mapped_count: 0,
        unmapped_count: 0,
      });
    }
    return fulfill(route, { items: [] });
  });

  return {
    loginRequired: Boolean(options.loginRequired),
    setCheckMode: (mode: 'success' | 'error') => (checkMode = mode),
    setReconnectMode: (mode: 'success' | 'error') => (reconnectMode = mode),
    getSavedPayload: () => savedPayload,
  };
}

async function login(page: Page) {
  await page.goto('/admin/');
  await expect(page.locator('.admin-login, .admin-topbar').first()).toBeVisible(
    {
      timeout: 10000,
    },
  );
  if (await page.getByLabel('USERNAME').isVisible()) {
    await page.getByLabel('USERNAME').fill('owner');
    await page.getByLabel('PASSWORD').fill('test-password');
    await page.getByRole('button', { name: 'ENTER ADMIN CENTER' }).click();
  }
  await expect(
    page.getByRole('heading', { name: 'OPERATIONS CONSOLE' }),
  ).toBeVisible({ timeout: 10000 });
  const navigationToggle = page.getByRole('button', {
    name: 'Toggle admin navigation',
  });
  if (await navigationToggle.isVisible()) {
    await navigationToggle.click();
  }
  await page.getByRole('button', { name: 'STRAVA INTEGRATION' }).click();
  await expect(
    page.getByRole('heading', { name: 'ACCOUNT & SESSION' }),
  ).toBeVisible();
}

test('admin login renders the dashboard without a manual refresh', async ({
  page,
}) => {
  const errors: unknown[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await installApi(page, { loginRequired: true });
  await login(page);
  expect(errors).toEqual([]);
});

test('check session keeps the page visible and normalizes a flat probe response', async ({
  page,
}) => {
  const errors: unknown[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const api = await installApi(page);
  await login(page);
  const check = page.getByRole('button', { name: 'CHECK SESSION' });
  await check.click();
  await expect(page.getByRole('button', { name: 'CHECKING...' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'CHECK SESSION' }),
  ).toBeVisible();
  await expect(page.getByText('LIFECYCLE:')).toBeVisible();
  expect(api.loginRequired).toBe(false);
  expect(errors).toEqual([]);
});

test('save settings and re-login now use the existing page without a crash', async ({
  page,
}) => {
  const errors: unknown[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const api = await installApi(page);
  await login(page);
  await page.getByLabel('TARGET GOOGLE EMAIL').fill('owner@example.com');
  await page.getByRole('button', { name: 'SAVE SETTINGS' }).click();
  await expect(
    page.getByRole('button', { name: 'SAVE SETTINGS' }),
  ).toBeVisible();
  expect(api.getSavedPayload()).toMatchObject({
    target_google_email: 'owner@example.com',
    auto_recovery_enabled: true,
    max_recovery_attempts: 2,
  });
  await page.getByRole('button', { name: 'RE-LOGIN NOW' }).click();
  await expect(
    page.getByRole('button', { name: 'RECOVERING...' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'RE-LOGIN NOW' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('session API errors are shown in the Admin Center instead of a blank screen', async ({
  page,
}) => {
  const errors: unknown[] = [];
  page.on('pageerror', (error) => errors.push(error));
  const api = await installApi(page);
  api.setCheckMode('error');
  await login(page);
  await page.getByRole('button', { name: 'CHECK SESSION' }).click();
  await expect(page.getByText(/Session check failed:/)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'ACCOUNT & SESSION' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('owner completes Check, Confirm, Settings, Sync Now, extraction and ORA delivery without refresh', async ({
  page,
}) => {
  const errors: unknown[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await installApi(page, { waitingForConfirmation: true });
  await login(page);
  await page.getByRole('button', { name: 'CHECK SESSION' }).click();
  await expect(
    page.getByText('LIFECYCLE: WAITING FOR CONFIRMATION'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'CONFIRM ACCOUNT' }).click();
  await expect(page.getByText('LIFECYCLE: CONNECTED')).toBeVisible();
  await page.getByRole('button', { name: 'SAVE SETTINGS' }).click();
  await page.getByRole('button', { name: 'SYNC NOW' }).click();
  await expect(page.getByRole('button', { name: 'SYNCING...' })).toBeVisible();
  await expect(page.getByText('COMPLETION SUMMARY')).toBeVisible({
    timeout: 10000,
  });
  await expect(page.getByText('DISCOVERED')).toBeVisible();
  await expect(page.getByText('DELIVERED')).toBeVisible();
  expect(errors).toEqual([]);
});
