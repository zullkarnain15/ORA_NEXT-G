import { expect, test } from '@playwright/test';

test('opens all six prototype screens with working navigation', async ({
  page,
}) => {
  await page.goto('/prototype/login');
  await page.getByLabel('NIK').fill('SYNTHETIC-NIK');
  await page.getByLabel('PIN').fill('0000');
  await page.getByRole('button', { name: 'ENTER ORA' }).click();
  await expect(page).toHaveURL(/\/prototype\/home$/);
  for (const [label, title] of [
    ['QUEST', 'QUEST BOARD'],
    ['RUN', 'RUN ADVENTURE'],
    ['GUILD', 'GUILD HALL'],
    ['YOU', 'ADVENTURER PROFILE'],
    ['HOME', 'ADVENTURER CARD'],
  ]) {
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('link', { name: label })
      .click();
    await expect(
      page.getByRole('heading', { name: title }).first(),
    ).toBeVisible();
  }
});

test('simulates run controls without requesting geolocation', async ({
  page,
  context,
}) => {
  await context.grantPermissions([]);
  await page.goto('/prototype/run');
  await page.getByRole('button', { name: 'START ADVENTURE' }).click();
  await page.getByRole('button', { name: 'PAUSE' }).click();
  await page.getByRole('button', { name: 'RESUME' }).click();
  await page.getByRole('button', { name: 'FINISH', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'FINISH PREVIEW' }).click();
  await expect(
    page.getByRole('button', { name: 'START ADVENTURE' }),
  ).toBeVisible();
});

test('keeps mobile controls touch sized with visible keyboard focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/prototype/login');
  await expect(page.getByLabel('NIK')).toBeVisible();
  for (const control of await page.locator('input, button').all()) {
    const bounds = await control.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Tab');
  const nik = page.getByLabel('NIK');
  await expect(nik).toBeFocused();
  expect(
    await nik.evaluate(
      (element) => globalThis.getComputedStyle(element).outlineWidth,
    ),
  ).not.toBe('0px');
});
