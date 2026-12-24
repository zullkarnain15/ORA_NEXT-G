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
  options: { loginRequired?: boolean } = {},
) {
  let loggedIn = !options.loginRequired;
  let checkMode: 'success' | 'error' = 'success';
  let reconnectMode: 'success' | 'error' = 'success';
  let savedPayload: Record<string, unknown> | null = null;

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
    if (path.endsWith('/strava/control/account') && method === 'PUT') {
      savedPayload = JSON.parse(route.request().postData() ?? '{}') as Record<
        string,
        unknown
      >;
      return fulfill(route, { account, session: { state: 'CONNECTED' } });
    }
    if (path.endsWith('/strava/control/account')) {
      return fulfill(route, {
        account,
        session: { state: 'CONNECTED', auth_state: 'active' },
      });
    }
    if (path.endsWith('/strava/control/status')) {
      return fulfill(route, {
        server: 'online',
        session: { state: 'CONNECTED', auth_state: 'active' },
        sync: { PENDING: 0, SYNCED: 0, UNMAPPED: 0, FAILED: 0 },
        scheduler: { enabled: false, interval_minutes: 120, config_version: 1 },
        ora: { connection_status: 'CONNECTED' },
        active_job: null,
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
  if (await page.getByLabel('USERNAME').isVisible()) {
    await page.getByLabel('USERNAME').fill('owner');
    await page.getByLabel('PASSWORD').fill('test-password');
    await page.getByRole('button', { name: 'ENTER ADMIN CENTER' }).click();
  }
  await expect(
    page.getByRole('heading', { name: 'OPERATIONS CONSOLE' }),
  ).toBeVisible();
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
  await expect(page.getByText('SESSION:')).toBeVisible();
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
