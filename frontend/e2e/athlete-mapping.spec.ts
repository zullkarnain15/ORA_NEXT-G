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
  return { data, meta: { request_id: 'synthetic-athlete-mapping-ui' } };
}

test('admin can map an unmapped athlete with recovery feedback', async ({
  page,
}) => {
  let mapped = false;
  let mappingPostCount = 0;
  let mappingPayload: Record<string, unknown> | null = null;
  let mappingPatchCount = 0;
  let mappingPatchPayload: Record<string, unknown> | null = null;

  await page.route('**/api/v1/admin/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data: unknown = { items: [] };

    if (path.endsWith('/auth/me')) data = session;
    else if (path.endsWith('/dashboard')) {
      data = {
        active_participants: 1,
        total_activities: 1,
        total_distance_km: 5,
        guild_count: 1,
        generated_at: '2026-12-23T00:00:00Z',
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
            status: 'ACTIVE',
            guild: 'FOREST GUILD',
            guild_id: 'synthetic-guild-id',
            division: 'Synthetic Division',
            current_level: 3,
            total_xp: 120,
            total_distance_km: 24.5,
            total_activities: 6,
          },
          {
            participant_id: 'synthetic-public-id-2',
            id: 'synthetic-db-id-2',
            nik_masked: 'SYN•••002',
            nik: 'SYNTHETIC-002',
            nickname: 'SECOND RUNNER',
            status: 'ACTIVE',
            guild: 'FOREST GUILD',
            guild_id: 'synthetic-guild-id',
            division: 'Synthetic Division',
            current_level: 2,
            total_xp: 80,
            total_distance_km: 12,
            total_activities: 3,
          },
        ],
        count: 2,
      };
    } else if (path.endsWith('/strava/athletes')) {
      data = {
        items: [
          {
            athlete_id: '1310617363',
            athlete_name: 'Synthetic Athlete',
            participant: mapped
              ? {
                  participant_id: 'synthetic-public-id',
                  id: 'synthetic-db-id',
                  nik_masked: 'SYN•••001',
                  nik: 'SYNTHETIC-001',
                  nickname: 'PIXEL RUNNER',
                  status: 'ACTIVE',
                  guild: 'FOREST GUILD',
                  guild_id: 'synthetic-guild-id',
                  division: 'Synthetic Division',
                  current_level: 3,
                  total_xp: 120,
                  total_distance_km: 24.5,
                  total_activities: 6,
                }
              : null,
            discovered_activity_count: 1,
            last_seen_at: '2026-12-23T07:00:00Z',
            mapping_id: mapped ? 'synthetic-mapping-id' : null,
            mapped,
            pending_activity_count: mapped ? 0 : 1,
            synced_activity_count: mapped ? 1 : 0,
          },
        ],
        total: 1,
        mapped_count: mapped ? 1 : 0,
        unmapped_count: mapped ? 0 : 1,
      };
    } else if (
      path.endsWith('/strava/mappings/synthetic-mapping-id') &&
      request.method() === 'PATCH'
    ) {
      mappingPatchCount += 1;
      mappingPatchPayload = request.postDataJSON() as Record<string, unknown>;
      const patch = mappingPatchPayload;
      mapped = patch.active === false ? false : true;
      data = {
        id: 'synthetic-mapping-id',
        active: mapped,
        status: 'UPDATED',
        processed: mapped ? 0 : 0,
        failed: 0,
      };
    } else if (
      path.endsWith('/strava/mappings') &&
      request.method() === 'POST'
    ) {
      mappingPostCount += 1;
      mappingPayload = request.postDataJSON() as Record<string, unknown>;
      await new Promise((resolve) => setTimeout(resolve, 250));
      mapped = true;
      data = {
        status: 'MAPPED',
        mapping_id: 'synthetic-mapping-id',
        processed: 1,
        failed: 0,
      };
    } else if (path.endsWith('/strava/activity-history')) {
      data = { items: [], total: 0 };
    } else if (path.endsWith('/strava/control/status')) {
      data = {
        server: 'online',
        session: { state: 'CONNECTED', auth_state: 'active' },
        sync: {
          PENDING: 0,
          SYNCED: mapped ? 1 : 0,
          UNMAPPED: mapped ? 0 : 1,
          FAILED: 0,
        },
        scheduler: { enabled: false, interval_minutes: 60, config_version: 1 },
        ora: { connection_status: 'CONNECTED' },
        active_job: null,
      };
    } else if (path.endsWith('/strava/control/account')) {
      data = {
        account: {
          target_google_email: 'owner@example.com',
          auto_recovery_enabled: true,
          max_recovery_attempts: 2,
          config_version: 1,
        },
        session: { state: 'CONNECTED', auth_state: 'active' },
      };
    } else if (path.endsWith('/strava/control/recovery-history')) {
      data = { items: [] };
    } else if (path.endsWith('/strava/control/scheduler')) {
      data = { enabled: false, interval_minutes: 60, config_version: 1 };
    } else if (path.endsWith('/master-data')) {
      data = { levels: [], configurations: [], attendance_rewards: [] };
    } else if (path.endsWith('/activities')) {
      data = { items: [], total: 0 };
    } else if (path.endsWith('/activity-imports')) {
      data = { items: [], total: 0 };
    } else if (path.endsWith('/quests')) {
      data = { items: [] };
    } else if (path.endsWith('/events')) {
      data = { items: [] };
    } else if (path.endsWith('/audit')) {
      data = { items: [] };
    } else if (path.endsWith('/users')) {
      data = { items: [] };
    } else if (path.endsWith('/attendance')) {
      data = { items: [] };
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response(data)),
    });
  });

  await page.goto('/admin/');
  if ((page.viewportSize()?.width ?? 1366) <= 700) {
    await page.getByRole('button', { name: 'Toggle admin navigation' }).click();
  }
  await page.getByRole('button', { name: 'STRAVA INTEGRATION' }).click();
  await page.getByRole('button', { name: 'ATHLETES', exact: true }).click();
  await expect(page.getByText('Synthetic Athlete')).toBeVisible();

  await page.getByRole('button', { name: 'MAPPING', exact: true }).click();
  await page.getByLabel('PARTICIPANT NIK OR NICKNAME').fill('SYNTHETIC-001');
  const saveButton = page.getByRole('button', {
    name: 'SAVE MAPPING',
    exact: true,
  });
  await page.getByLabel('PARTICIPANT NIK OR NICKNAME').fill('UNKNOWN-999');
  await saveButton.click();
  await expect(page.getByRole('alert')).toContainText(
    'Select a participant by NIK or nickname.',
  );
  await page.getByLabel('PARTICIPANT NIK OR NICKNAME').fill('SYNTHETIC-001');
  await saveButton.dblclick();
  await expect(
    page.getByRole('button', { name: 'SAVING...', exact: true }),
  ).toBeDisabled();
  await expect(page.getByText(/Mapping saved\./)).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'MAPPED', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'CHANGE MAPPING' }),
  ).toBeVisible();

  expect(mappingPostCount).toBe(1);
  expect(mappingPayload).toMatchObject({
    athlete_id: '1310617363',
    participant_id: 'synthetic-public-id',
    participant_nik: 'SYNTHETIC-001',
    confirmed: true,
  });

  await page.getByRole('button', { name: 'CHANGE MAPPING' }).click();
  await page.getByLabel('PARTICIPANT NIK OR NICKNAME').fill('SYNTHETIC-002');
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('Change this athlete mapping?');
    void dialog.accept();
  });
  await page.getByRole('button', { name: 'SAVE CHANGES', exact: true }).click();
  await expect(page.getByText(/Mapping updated\./)).toBeVisible();
  expect(mappingPatchCount).toBe(1);
  expect(mappingPatchPayload).toMatchObject({
    participant_id: 'synthetic-public-id-2',
  });

  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('Unmap this athlete?');
    void dialog.accept();
  });
  await page.getByRole('button', { name: 'UNMAP', exact: true }).click();
  await expect(page.getByText(/Mapping removed\./)).toBeVisible();
  expect(mappingPatchCount).toBe(2);
});
