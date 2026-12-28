/* global console */

import { chromium } from 'playwright';

const outputDir = '../_design/ora-aura-v2/validation';
const characters = [
  ['novice-adventurer', 'Novice Adventurer', 1, 9, '#4D9DE0', 'sparkle', 'blue'],
  ['adventure-runner', 'Emerald Runner', 10, 24, '#6F8F4E', 'power', 'green'],
  ['crimson-guardian', 'Crimson Guardian', 25, 49, '#FF8379', 'flame', 'red'],
  ['orathian-champion', 'Orathian Champion', 50, null, '#F6C65B', 'flame', 'gold'],
].map(([id, name, min_level, max_level, theme_color, auraType, auraColor], sort_order) => ({
  id,
  name,
  min_level,
  max_level,
  theme_color,
  visual_effect: null,
  sprite_asset: `characters/v1/${id}.png`,
  enabled: true,
  sort_order,
  unlocked: true,
  eligible: true,
  equipped: id === 'orathian-champion',
  default_aura: { type: auraType, color: auraColor },
  secondary_aura: id === 'orathian-champion' ? { type: 'sparkle', color: 'gold' } : null,
}));

const types = ['flame', 'power', 'shield', 'orbit', 'sparkle'];
const colors = ['blue', 'green', 'red', 'gold'];
const unlocked = new Set(['sparkle-blue', 'power-green', 'flame-red', 'flame-gold', 'sparkle-gold']);
const auraCatalog = types.flatMap((type) => colors.map((color) => ({
  id: `${type}-${color}`,
  type,
  color,
  label: `${color[0].toUpperCase()}${color.slice(1)} ${type[0].toUpperCase()}${type.slice(1)}`,
  unlocked: unlocked.has(`${type}-${color}`),
  equipped: type === 'flame' && color === 'gold',
  locked_reason: unlocked.has(`${type}-${color}`) ? null : 'Unlocks with its matching character evolution',
})));

const current = {
  ...characters[3],
  aura: { type: 'flame', color: 'gold' },
  secondary_aura: { type: 'sparkle', color: 'gold' },
  fallback: false,
};
const state = {
  version: 1,
  level: 52,
  mode: 'CUSTOM',
  current,
  collection: characters,
  unlocked_count: 4,
  equipped_aura: current.aura,
  secondary_aura: current.secondary_aura,
  aura_catalog: auraCatalog,
};
const envelope = (data) => ({ data, meta: { request_id: 'visual-test' } });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.route('**/api/v1/auth/me', (route) => route.fulfill({
  contentType: 'application/json',
  body: JSON.stringify(envelope({
    participant: { id: 'p1', nik: 'NIK-001', nickname: 'RUNNER', status: 'active', division: 'EMERALD', guild: 'A' },
    stats: { total_xp: 1200, current_level: 52, current_level_name: 'Orathian Champion', next_level_xp: null, total_activities: 12, total_distance_km: 48.2, total_duration_seconds: 1938 },
    character: state,
  })),
}));
await page.route('**/api/v1/character/wardrobe', (route) => route.fulfill({
  contentType: 'application/json',
  body: JSON.stringify(envelope(state)),
}));
await page.goto('http://127.0.0.1:5173/wardrobe');
await page.waitForTimeout(1000);
await page.screenshot({ path: `${outputDir}/wardrobe-390-top.png`, fullPage: true });
await page.locator('.wardrobe-auras').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.getByRole('button', { name: 'CHANGE', exact: true }).first().click();
await page.getByRole('dialog', { name: 'CHANGE AURA' }).waitFor();
await page.screenshot({ path: `${outputDir}/wardrobe-390-auras.png` });
console.log(`Captured compact Wardrobe with ${await page.locator('.wardrobe-aura-slot').count()} aura slots and ${await page.locator('.wardrobe-aura-option').count()} sheet options.`);
await page.goto('http://127.0.0.1:5173/prototype/aura-v2');
await page.waitForTimeout(300);
const sequenceCard = page.locator('.aura-validation-card').nth(3);
const sequenceTimes = [0, 2400, 3200, 5200, 7200, 9200];
const sequenceStart = Date.now();
for (const [index, time] of sequenceTimes.entries()) {
  const remaining = time - (Date.now() - sequenceStart);
  if (remaining > 0) await page.waitForTimeout(remaining);
  await sequenceCard.screenshot({ path: `${outputDir}/aura-sequence-${String(index).padStart(2, '0')}.png` });
}
const reducedPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
await reducedPage.emulateMedia({ reducedMotion: 'reduce' });
await reducedPage.goto('http://127.0.0.1:5173/prototype/aura-v2');
await reducedPage.waitForTimeout(500);
const reducedFrame = await reducedPage.locator('.aura-validation-card').nth(3).locator('.ora-character__aura').first().evaluate((element) => element.style.backgroundPosition);
if (reducedFrame !== '0% 100%') throw new Error(`Reduced-motion frame was ${reducedFrame}`);
console.log('Reduced-motion validation: PASS');
await reducedPage.close();
await browser.close();
