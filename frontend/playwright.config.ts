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

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  outputDir: 'test-results',
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'on-first-retry' },
  webServer: [
    {
      command: `${pythonCommand} -m uvicorn app.main:app --app-dir ${backendAppDir} --host 127.0.0.1 --port 8000`,
      url: 'http://127.0.0.1:8000/api/v1/health',
      timeout: 30_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5173',
      cwd: '.',
      url: 'http://127.0.0.1:5173',
      timeout: 30_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 5'] } },
  ],
});
