/* global console, document, window */

import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const outputDir = '../docs/design/screenshots/local/storm-aura-v4';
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

const bodyCatalog = ['flame', 'power', 'shield', 'orbit', 'sparkle'].flatMap((type) =>
  ['blue', 'green', 'red', 'gold'].map((color) => ({
    id: `${type}-${color}`,
    aura_id: `${type}-${color}`,
    type,
    color,
    label: `${color} ${type}`.toUpperCase(),
    unlocked: true,
    equipped: false,
    slot: 'BODY_AURA',
  })),
);
const stormCatalog = [
  ['storm-verdant-tempest', 'green', 'Emerald Tempest'],
  ['storm-inferno-tempest', 'orange', 'Astral Tempest'],
].map(([id, color, name], display_order) => ({
  id,
  aura_id: id,
  type: 'storm',
  color,
  label: name,
  name,
  unlocked: true,
  equipped: false,
  slot: 'STORM_AURA',
  display_order,
  animation_fps: 10,
  animation_loop: true,
  display_scale: 1.1,
  display_width: 1.1,
  display_height: 1.18,
  opacity: 0.5,
  offset_x: 0,
  offset_y: 0,
  render_layer: 'behind-character',
}));
const headCatalog = [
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
  offset_y: type === 'crown' ? -66 : -80,
  render_layer: 'above-character',
}));

const envelope = (data) => ({ data, meta: { request_id: 'storm-aura-visual-test' } });

function stateFor(stormId = null, bodyId = 'shield-blue', headId = null, characterIndex = 3, stormWidth = 1.1, secondaryId = null) {
  const current = {
    ...characters[characterIndex],
    aura: bodyCatalog.find((item) => item.id === bodyId) ?? null,
    secondary_aura: bodyCatalog.find((item) => item.id === secondaryId) ?? null,
    fallback: false,
  };
  const stormBase = stormCatalog.find((item) => item.id === stormId) ?? null;
  const storm = stormBase ? { ...stormBase, display_width: stormWidth } : null;
  const head = headCatalog.find((item) => item.id === headId) ?? null;
  return {
    version: 1,
    level: 52,
    mode: 'CUSTOM',
    current,
    collection: characters,
    unlocked_count: 4,
    equipped_aura: current.aura,
    secondary_aura: current.secondary_aura,
    equipped_storm_aura: storm,
    equipped_head_effect: head,
    aura_catalog: bodyCatalog.map((item) => ({ ...item, equipped: item.id === bodyId })),
    storm_aura_catalog: stormCatalog.map((item) => ({ ...item, equipped: item.id === stormId })),
    head_effect_catalog: headCatalog.map((item) => ({ ...item, equipped: item.id === headId })),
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

async function openWardrobe(browser, state, width = 390) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  await mockApi(page, state);
  await page.goto('http://127.0.0.1:5173/wardrobe', { waitUntil: 'networkidle' });
  await page.getByText('ANIMATED AURAS', { exact: false }).first().waitFor();
  const unexpectedErrors = errors.filter((error) => !error.includes('401 (Unauthorized)'));
  if (unexpectedErrors.length) throw new Error(`Browser errors: ${unexpectedErrors.join(' | ')}`);
  return page;
}

await fs.mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const sheetPage = await openWardrobe(browser, stateFor('storm-verdant-tempest'));
  await sheetPage.screenshot({ path: `${outputDir}/wardrobe-390-storm.png`, fullPage: true });
  await sheetPage.locator('.wardrobe-auras .wardrobe-aura-slot').nth(2).getByRole('button', { name: 'CHANGE' }).click();
  await sheetPage.getByRole('dialog', { name: 'CHANGE STORM AURA' }).waitFor();
  await sheetPage.screenshot({ path: `${outputDir}/wardrobe-390-storm-sheet.png`, fullPage: true });
  await sheetPage.close();

  const combinations = [
    ['storm-only', 'storm-verdant-tempest', null, null],
    ['shield-only', null, 'shield-blue', null],
    ['storm-plus-shield', 'storm-verdant-tempest', 'shield-blue', null],
    ['astral-plus-shield-crown', 'storm-inferno-tempest', 'flame-gold', 'crown-inferno', 'shield-blue'],
  ];
  for (const [name, stormId, bodyId, headId, secondaryId] of combinations) {
    const page = await openWardrobe(browser, stateFor(stormId, bodyId, headId, 3, 1.1, secondaryId));
    await page.locator('.wardrobe-preview-character').screenshot({ path: `${outputDir}/${name}.png` });
    await page.close();
  }

  const animationPage = await openWardrobe(browser, stateFor('storm-verdant-tempest', 'flame-gold', 'halo-gold', 3, 1.1, 'shield-blue'));
  const animationButtons = animationPage.locator('.wardrobe-animation-selector .pixel-button');
  for (const [index, name] of [[0, 'idle'], [1, 'walk'], [2, 'run']]) {
    await animationButtons.nth(index).click();
    await animationPage.waitForTimeout(300);
    await animationPage.locator('.wardrobe-preview-character').screenshot({
      path: `${outputDir}/full-combo-${name}.png`,
    });
  }
  await animationPage.close();

  for (let index = 0; index < characters.length; index += 1) {
    const page = await openWardrobe(browser, stateFor('storm-verdant-tempest', 'shield-blue', 'halo-blue', index));
    await page.locator('.wardrobe-preview-character').screenshot({ path: `${outputDir}/evolution-${index + 1}.png` });
    await page.close();
  }

  for (const [variant, stormId] of [['emerald', 'storm-verdant-tempest'], ['astral', 'storm-inferno-tempest']]) {
    for (const scale of [1, 1.1, 1.2]) {
      const page = await openWardrobe(browser, stateFor(stormId, 'shield-blue', null, 3, scale));
      await page.locator('.wardrobe-preview-character').screenshot({
        path: `${outputDir}/${variant}-shield-scale-${Math.round(scale * 100)}.png`,
      });
      await page.close();
    }
  }

  for (const width of [360, 375, 390, 412, 430]) {
    const page = await openWardrobe(browser, stateFor('storm-verdant-tempest', 'shield-blue', 'halo-blue'), width);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) throw new Error(`Horizontal overflow at ${width}px`);
    await page.locator('.wardrobe-auras .wardrobe-aura-slot').nth(2).getByRole('button', { name: 'CHANGE' }).click();
    const sheetBottom = await page.locator('.wardrobe-aura-sheet').evaluate((element) => element.getBoundingClientRect().bottom);
    if (sheetBottom > 844) throw new Error(`Bottom sheet overflow at ${width}px: ${sheetBottom}`);
    await page.close();
  }
  console.log('Captured Storm Aura combinations, bottom sheet, and four evolution previews.');
} finally {
  await browser.close();
}
