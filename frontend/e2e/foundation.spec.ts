import { expect, test } from '@playwright/test';

test('shows live backend connectivity', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  const failedRequests: string[] = [];
  page.on('requestfailed', (request) => failedRequests.push(request.url()));

  await page.goto('/dev/status');
  await expect(page.getByRole('heading', { name: 'ORA_NEXT-G' })).toBeVisible();
  await expect(
    page.getByText(/Connected|Database schema pending|Database unavailable/),
  ).toBeVisible();
  await expect(page.getByText('API health')).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
  await page.screenshot({
    path: test.info().outputPath('foundation-desktop.png'),
    fullPage: true,
  });
});

test('renders without horizontal overflow on mobile', async ({ page }) => {
  await page.goto('/dev/status');
  await expect(page.getByRole('heading', { name: 'ORA_NEXT-G' })).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({
    path: test.info().outputPath('foundation-mobile.png'),
    fullPage: true,
  });
});

test('shows backend unavailable state and recovers after retry', async ({
  page,
}) => {
  await page.goto('/dev/status');
  await expect(
    page.getByText(/Connected|Database schema pending|Database unavailable/),
  ).toBeVisible();

  let failedOnce = false;
  await page.route('**/api/v1/health', async (route) => {
    if (!failedOnce) {
      failedOnce = true;
      await route.abort('failed');
      return;
    }
    await route.continue();
  });

  await page.getByRole('button', { name: 'Retry connection' }).click();
  await expect(page.getByText('Connection failed')).toBeVisible();
  await expect(
    page.getByText('Backend is unavailable. Check that the API is running.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry connection' }).click();
  await expect(
    page.getByText(/Connected|Database schema pending|Database unavailable/),
  ).toBeVisible();
  await expect(page.getByText('API health')).toBeVisible();
});
