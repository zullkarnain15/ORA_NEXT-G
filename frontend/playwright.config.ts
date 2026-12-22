import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const windowsVenvPython = join(
  '..',
  'backend',
  '.venv312',
  'Scripts',
  'python.exe',
);
const pythonCommand =
  process.platform === 'win32' && existsSync(windowsVenvPython)
    ? windowsVenvPython
    : process.platform === 'win32'
      ? 'py -3.12'
      : 'python';
const backendAppDir =
  process.platform === 'win32' ? '..\\backend' : '../backend';
const backendPort = process.env.ORA_BACKEND_TEST_PORT || '18000';
const frontendPort = process.env.ORA_FRONTEND_TEST_PORT || '15173';
const baseURL = `http://127.0.0.1:${frontendPort}`;

export default defineConfig({
  testDir: './e2e',
  testIgnore: '**/pwa.spec.ts',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  outputDir: 'test-results',
  use: { baseURL, trace: 'on-first-retry' },
  webServer: [
    {
      command: `${pythonCommand} -m uvicorn app.main:app --app-dir ${backendAppDir} --host 127.0.0.1 --port ${backendPort}`,
      url: `http://127.0.0.1:${backendPort}/api/v1/health`,
      timeout: 30_000,
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${frontendPort}`,
      cwd: '.',
      url: baseURL,
      timeout: 30_000,
      reuseExistingServer: false,
      env: {
        ...process.env,
        ORA_BACKEND_TEST_PORT: backendPort,
        ORA_FRONTEND_TEST_PORT: frontendPort,
      },
    },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
  ],
});
