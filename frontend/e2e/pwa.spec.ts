import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

test('production routes show the real participant login flow', async ({
  page,
}) => {
  const apiCalls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiCalls.push(request.url());
  });
  await page.goto('/prototype/home');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'ENTER ORA' })).toBeVisible();
  await expect(page.getByLabel('NIK')).toBeEnabled();
  await expect(page.getByLabel('PIN')).toBeEnabled();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({
    path: test.info().outputPath('login-375.png'),
    fullPage: true,
  });
  for (const slug of ['home', 'quest', 'run', 'guild', 'profile']) {
    await page.goto(`/${slug}`);
    await expect(
      page.getByRole('heading', { name: 'ENTER ORA' }),
    ).toBeVisible();
  }
  expect(apiCalls.some((url) => url.endsWith('/auth/me'))).toBe(true);
});

test('manifest, registration, offline shell, and responsive layout', async ({
  page,
  context,
}) => {
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          participant: {
            id: 'synthetic',
            nik: 'SYNTHETIC-PARTICIPANT-001',
            nickname: 'RUNNER1',
            status: 'ACTIVE',
            division: 'Synthetic Division Alpha',
            guild: 'Synthetic Sunrise',
          },
          stats: {
            total_xp: 50,
            current_level: 1,
            current_level_name: 'Synthetic Novice',
            next_level_xp: 100,
            total_activities: 1,
            total_distance_km: 5,
            total_duration_seconds: 1800,
          },
        },
        meta: { request_id: 'pwa-test' },
      }),
    }),
  );
  const manifest = await context.request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).theme_color).toBe('#09150F');
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/home');
    await expect(
      page.getByRole('navigation', { name: 'Main navigation' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: test.info().outputPath(`home-${width}.png`),
      fullPage: true,
    });
  }
  await page.waitForFunction(
    () => Boolean(navigator.serviceWorker.controller),
    undefined,
    { timeout: 10000 },
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'ADVENTURER CARD' }).first(),
  ).toBeVisible();
  const cachedStaticPaths = await page.evaluate(async () => {
    const cacheName = (await caches.keys()).find((key) =>
      key.startsWith('ora-shell-'),
    );
    if (!cacheName) return [];
    const cache = await caches.open(cacheName);
    return (await cache.keys()).map(
      (request) => new globalThis.URL(request.url).pathname,
    );
  });
  expect(
    cachedStaticPaths.some((path) =>
      /\/assets\/home-city-promenade-.*\.webp$/.test(path),
    ),
  ).toBe(true);
  expect(cachedStaticPaths.some((path) => path.startsWith('/api/'))).toBe(
    false,
  );
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'ADVENTURER CARD' }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('Offline. Data actions will wait for a connection.'),
  ).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'ADVENTURER CARD' }).first(),
  ).toBeVisible();
});

test('offers an update and removes the previous shell cache', async ({
  page,
}) => {
  const workerPath = resolve('dist/sw.js');
  const original = await readFile(workerPath, 'utf8');
  await page.goto('/home');
  await page.waitForFunction(
    () => Boolean(navigator.serviceWorker.controller),
    undefined,
    { timeout: 10000 },
  );
  try {
    const revised = original.replace(
      /ora-shell-[a-f0-9]{12}/,
      'ora-shell-test-updated',
    );
    expect(revised).not.toBe(original);
    await writeFile(workerPath, revised);
    await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistration())?.update(),
    );
    await expect(
      page.getByRole('button', { name: 'UPDATE NOW' }),
    ).toBeVisible();
    const reloaded = page.waitForEvent('load');
    await page.getByRole('button', { name: 'UPDATE NOW' }).click();
    await reloaded;
    await expect
      .poll(() => page.evaluate(() => caches.keys()), { timeout: 10000 })
      .toEqual(['ora-shell-test-updated']);
  } finally {
    await writeFile(workerPath, original);
  }
});
