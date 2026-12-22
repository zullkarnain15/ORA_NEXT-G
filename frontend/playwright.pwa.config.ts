import { defineConfig, devices } from '@playwright/test';

const port = process.env.ORA_PWA_TEST_PORT || '15174';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/pwa.spec.ts',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${port}`, serviceWorkers: 'allow' },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port}`,
    url: `http://127.0.0.1:${port}/login`,
    timeout: 30_000,
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
