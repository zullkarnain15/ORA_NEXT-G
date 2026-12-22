import { expect, test } from '@playwright/test';

test('shows live backend connectivity', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  const failedRequests: string[] = [];
  page.on('requestfailed', (request) => failedRequests.push(request.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ORA_NEXT-G' })).toBeVisible();
  await expect(
    page.getByText('Application online; database pending'),
  ).toBeVisible();
  await expect(page.getByText('API health')).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
  await expect(page.locator('body')).toHaveScreenshot(
    'foundation-desktop.png',
    { animations: 'disabled' },
  );
});

test('renders without horizontal overflow on mobile', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ORA_NEXT-G' })).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  await expect(page.locator('body')).toHaveScreenshot('foundation-mobile.png', {
    animations: 'disabled',
  });
});
