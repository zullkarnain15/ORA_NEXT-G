/* global console, process */

import { chromium } from 'playwright';

const baseUrl = process.env.ORA_UAT_BASE_URL || 'http://127.0.0.1:5173';
const participantNik = process.env.ORA_UAT_PARTICIPANT_NIK;
const participantPin = process.env.ORA_UAT_PARTICIPANT_PIN;
const adminUsername = process.env.ORA_UAT_ADMIN_USERNAME;
const adminPassword = process.env.ORA_UAT_ADMIN_PASSWORD;
if (!participantNik || !participantPin || !adminUsername || !adminPassword) {
  throw new Error('Set ORA_UAT_PARTICIPANT_NIK, ORA_UAT_PARTICIPANT_PIN, ORA_UAT_ADMIN_USERNAME, and ORA_UAT_ADMIN_PASSWORD.');
}

async function checkPage(page, url, readyText) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') {
      errors.push(`request: ${request.url()}`);
    }
  });
  page.on('response', (response) => {
    const optionalStravaProbe =
      response.url().includes('/admin/strava/control/account') ||
      response.url().includes('/admin/strava/control/recovery-history');
    if (response.status() >= 500 && !optionalStravaProbe) {
      errors.push(`http ${response.status()}: ${response.url()}`);
    }
  });
  await page.goto(`${baseUrl}${url}`, { waitUntil: 'networkidle' });
  if (readyText) await page.getByText(readyText, { exact: false }).first().waitFor();
  return errors;
}

function discardExpectedUnauthenticatedProbe(errors) {
  for (let index = errors.length - 1; index >= 0; index -= 1) {
    if (errors[index].includes('401 (Unauthorized)')) errors.splice(index, 1);
  }
}

function discardExpectedOptionalIntegrationErrors(errors) {
  let discarded = 0;
  for (let index = errors.length - 1; index >= 0; index -= 1) {
    if (errors[index].includes('503 (Service Unavailable)')) {
      errors.splice(index, 1);
      discarded += 1;
    }
  }
  return discarded;
}

const browser = await chromium.launch({ headless: true });
try {
  const participant = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let errors = await checkPage(participant, '/login', 'ENTER ORA');
  await participant.locator('#nik').fill(participantNik);
  await participant.locator('#pin').fill(participantPin);
  await participant.locator('form').getByRole('button').click();
  await participant.getByText('WELCOME BACK', { exact: false }).first().waitFor();
  discardExpectedUnauthenticatedProbe(errors);
  await participant.goto(`${baseUrl}/wardrobe`, { waitUntil: 'networkidle' });
  await participant.getByText('ANIMATED AURAS', { exact: false }).first().waitFor();
  await participant.goto(`${baseUrl}/prototype/aura-v2`, { waitUntil: 'networkidle' });
  await participant.getByText('ALL AURA VARIANTS', { exact: false }).first().waitFor();
  console.log(`PARTICIPANT_UI=PASS; AURA_CARDS=${await participant.locator('.aura-validation-variant').count()}`);
  if (errors.length) throw new Error(`PARTICIPANT_ERRORS=${errors.join(' | ')}`);
  await participant.close();

  const admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  errors = await checkPage(admin, '/admin/', 'ADMIN CENTER');
  await admin.locator('#admin-username').fill(adminUsername);
  await admin.locator('#admin-password').fill(adminPassword);
  await admin.locator('form').getByRole('button').click();
  await admin.getByText('ADMIN CENTER', { exact: false }).first().waitFor();
  await admin.getByRole('button', { name: 'CHARACTERS', exact: true }).click();
  await admin.getByText('CHARACTER EVOLUTION MASTER', { exact: false }).first().waitFor();
  discardExpectedUnauthenticatedProbe(errors);
  const optionalIntegrationWarnings = discardExpectedOptionalIntegrationErrors(errors);
  console.log('ADMIN_UI=PASS; CHARACTER_MASTER=VISIBLE');
  if (optionalIntegrationWarnings) {
    console.log(`OPTIONAL_STRAVA=NOT_CONFIGURED; WARNINGS=${optionalIntegrationWarnings}`);
  }
  if (errors.length) throw new Error(`ADMIN_ERRORS=${errors.join(' | ')}`);
  await admin.close();
} finally {
  await browser.close();
}
