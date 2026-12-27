/* global console */

import { chromium } from 'playwright';

const outputDir = '../docs/design/screenshots/local/head-effects';
const characters = [
  ['novice-adventurer', 'Novice Adventurer', 1, 9, '#4D9DE0'],
  ['adventure-runner', 'Emerald Runner', 10, 24, '#6F8F4E'],
  ['crimson-guardian', 'Crimson Guardian', 25, 49, '#FF8379'],
  ['orathian-champion', 'Orathian Champion', 50, null, '#F6C65B'],
].map(([id, name, min_level, max_level, theme_color], sort_order) => ({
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
}));

const bodyTypes = ['flame', 'power', 'shield', 'orbit', 'sparkle'];
const colors = ['blue', 'green', 'red', 'gold'];
const auraCatalog = bodyTypes.flatMap((type) => colors.map((color) => ({
  id: `${type}-${color}`,
  aura_id: `${type}-${color}`,
  type,
  color,
  label: `${color} ${type}`.toUpperCase(),
  unlocked: true,
  equipped: type === 'flame' && color === 'gold',
  slot: 'BODY_AURA',
})));
const headEffectCatalog = [
  ['halo-blue', 'halo', 'blue', 'Celestial Blue Halo'],
  ['halo-gold', 'halo', 'gold', 'Divine Gold Halo'],
  ['crown-inferno', 'crown', 'gold', 'Inferno Crown'],
].map(([id, type, color, name], display_order) => ({
  id,
  aura_id: id,
  type,
  color,
  label: name,
  name,
  unlocked: true,
  equipped: false,
  slot: 'HEAD_EFFECT',
  display_order,
  animation_fps: 12,
  animation_loop: true,
  display_scale: type === 'crown' ? 0.42 : 0.45,
  opacity: 1,
  offset_x: 0,
  offset_y: type === 'crown' ? -58 : -60,
  render_layer: 'above-character',
}));

const envelope = (data) => ({ data, meta: { request_id: 'head-effect-visual-test' } });

function stateFor(headEffectId = 'halo-blue') {
  const current = {
    ...characters[3],
    aura: { type: 'flame', color: 'gold' },
    secondary_aura: { type: 'sparkle', color: 'gold' },
    fallback: false,
  };
  const headEffect = headEffectCatalog.find((item) => item.id === headEffectId) ?? null;
  return {
    version: 1,
    level: 52,
    mode: 'CUSTOM',
    current,
    collection: characters,
    unlocked_count: 4,
    equipped_aura: current.aura,
    secondary_aura: current.secondary_aura,
    equipped_head_effect: headEffect,
    aura_catalog: auraCatalog,
    head_effect_catalog: headEffectCatalog.map((item) => ({
      ...item,
      equipped: item.id === headEffectId,
    })),
  };
}

async function mockApi(page, state) {
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(envelope({
      participant: { id: 'visual', nik: 'VISUAL-UAT', nickname: 'RUNNER', status: 'active', division: 'EMERALD', guild: 'A' },
      stats: { total_xp: 9999, current_level: 52, current_level_name: 'Orathian Champion', next_level_xp: null, total_activities: 12, total_distance_km: 48.2, total_duration_seconds: 1938 },
      character: state,
    })),
  }));
  await page.route('**/api/v1/character/wardrobe', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(envelope(state)),
  }));
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await mockApi(page, stateFor('halo-blue'));
await page.goto('http://127.0.0.1:5173/wardrobe');
await page.waitForTimeout(800);
await page.screenshot({ path: `${outputDir}/wardrobe-390-head-effects.png`, fullPage: true });
await page.locator('.wardrobe-head-effects .pixel-button').click();
await page.getByRole('dialog', { name: 'CHANGE HEAD EFFECT' }).waitFor();
await page.screenshot({ path: `${outputDir}/wardrobe-390-head-effect-sheet.png`, fullPage: true });

for (const effect of ['halo-blue', 'halo-gold', 'crown-inferno']) {
  const effectPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await mockApi(effectPage, stateFor(effect));
  await effectPage.goto('http://127.0.0.1:5173/wardrobe');
  await effectPage.waitForTimeout(700);
  await effectPage.locator('.wardrobe-preview-character').screenshot({ path: `${outputDir}/${effect}.png` });
  await effectPage.close();
}

const gifPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await mockApi(gifPage, stateFor('crown-inferno'));
await gifPage.goto('http://127.0.0.1:5173/wardrobe');
await gifPage.waitForTimeout(700);
const animationButtons = gifPage.locator('.wardrobe-animation-selector .pixel-button');
let frame = 0;
for (const index of [0, 1, 2]) {
  await animationButtons.nth(index).click();
  for (let tick = 0; tick < 8; tick += 1) {
    await gifPage.waitForTimeout(100);
    await gifPage.locator('.wardrobe-preview-character').screenshot({
      path: `${outputDir}/head-transition-${String(frame).padStart(2, '0')}.png`,
    });
    frame += 1;
  }
}
await gifPage.close();
await page.close();
await browser.close();
console.log(`Captured head-effect screenshots and ${frame} animation frames.`);
