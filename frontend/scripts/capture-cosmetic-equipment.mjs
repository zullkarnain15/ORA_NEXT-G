/* global URL, document, window, console */

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const outputDir = path.resolve('../docs/design/screenshots/local/cosmetic-equipment-refinement');
const baseUrl = globalThis.process?.env?.ORA_VISUAL_BASE_URL ?? 'http://127.0.0.1:5173';
const envelope = (data) => ({ data, meta: { request_id: 'cosmetic-equipment-visual-test' } });

const characters = [
  {
    id: 'adventure-runner',
    name: 'Emerald Runner',
    min_level: 10,
    max_level: 24,
    theme_color: '#6F8F4E',
    visual_effect: null,
    sprite_asset: 'characters/v1/adventure-runner.png',
    enabled: true,
    sort_order: 1,
    unlocked: true,
    eligible: true,
    equipped: true,
  },
];

const primaryAuras = [
  { id: 'flame-gold', aura_id: 'flame-gold', type: 'flame', color: 'gold', label: 'Gold Flame', name: 'Gold Flame', slot: 'PRIMARY_AURA', unlocked: true, equipped: true, active: true, required_level: 1 },
  { id: 'power-green', aura_id: 'power-green', type: 'power', color: 'green', label: 'Green Power', name: 'Green Power', slot: 'PRIMARY_AURA', unlocked: true, equipped: false, active: true, required_level: 1 },
  { id: 'storm-verdant-tempest', aura_id: 'storm-verdant-tempest', type: 'storm', color: 'green', label: 'Emerald Tempest', name: 'Emerald Tempest', slot: 'PRIMARY_AURA', unlocked: true, equipped: false, active: true, required_level: 1 },
];

const secondaryAuras = [
  { id: 'sparkle-gold', aura_id: 'sparkle-gold', type: 'sparkle', color: 'gold', label: 'Gold Sparkle', name: 'Gold Sparkle', slot: 'SECONDARY_AURA', unlocked: true, equipped: true, active: true, required_level: 1 },
  { id: 'orbit-blue', aura_id: 'orbit-blue', type: 'orbit', color: 'blue', label: 'Blue Orbit', name: 'Blue Orbit', slot: 'SECONDARY_AURA', unlocked: true, equipped: false, active: true, required_level: 1 },
];

const headAccessories = [
  { id: 'halo-gold', aura_id: 'halo-gold', type: 'halo', color: 'gold', label: 'Gold Halo', name: 'Gold Halo', slot: 'HEAD_ACCESSORY', unlocked: true, equipped: true, active: true, required_level: 1 },
  { id: 'crown-inferno', aura_id: 'crown-inferno', type: 'crown', color: 'gold', label: 'Inferno Crown', name: 'Inferno Crown', slot: 'HEAD_ACCESSORY', unlocked: true, equipped: false, active: true, required_level: 1 },
];

const wings = [
  { id: 'guardian_wings', aura_id: 'guardian_wings', type: 'wings', color: 'default', label: 'Guardian Wings', name: 'Guardian Wings', slot: 'WINGS', unlocked: true, equipped: true, active: true, required_level: 1 },
  { id: 'emerald_elemental_wings', aura_id: 'emerald_elemental_wings', type: 'wings', color: 'default', label: 'Emerald Elemental Wings', name: 'Emerald Elemental Wings', slot: 'WINGS', unlocked: true, equipped: false, active: true, required_level: 1 },
];

const state = {
  version: 1,
  level: 52,
  mode: 'CUSTOM',
  current: {
    ...characters[0],
    fallback: false,
    aura: primaryAuras[0],
    secondary_aura: secondaryAuras[0],
  },
  collection: characters,
  unlocked_count: 1,
  primary_aura: primaryAuras[0],
  equipped_aura: primaryAuras[0],
  secondary_aura: secondaryAuras[0],
  head_accessory: headAccessories[0],
  equipped_head_effect: headAccessories[0],
  wings: wings[0],
  equipped_wings: wings[0],
  primary_aura_catalog: primaryAuras,
  secondary_aura_catalog: secondaryAuras,
  head_accessory_catalog: headAccessories,
  wings_catalog: wings,
  aura_catalog: primaryAuras,
  head_effect_catalog: headAccessories,
};

const adminAuras = [
  ...primaryAuras,
  ...secondaryAuras,
  ...headAccessories,
  ...wings,
].map((item, index) => ({
  ...item,
  rarity: item.type === 'storm' ? 'MYTHIC' : 'STANDARD',
  description: `Configurable ${item.name} cosmetic.`,
  auto_equip_priority: 10 - index,
  unlock_condition: 'MINIMUM_LEVEL',
  animation_fps: item.type === 'storm' ? 10 : 12,
  animation_loop: true,
  display_scale: item.type === 'storm' ? 1.1 : 1,
  display_width: item.type === 'storm' ? 1.1 : 1,
  display_height: item.type === 'storm' ? 1.18 : 1,
  opacity: item.type === 'storm' ? 0.5 : 1,
  offset_x: 0,
  offset_y: 0,
  render_layer: item.type === 'halo' || item.type === 'crown' ? 'above-character' : 'behind-character',
  asset_ref: `auras/${item.id}.png`,
  display_order: index + 1,
}));

const participantData = {
  participant: { id: 'visual', nik: 'VISUAL-UAT', nickname: 'RUNNER', status: 'active', division: 'EMERALD', guild: 'A' },
  stats: { total_xp: 9999, current_level: 52, current_level_name: 'Orathian Champion', next_level_xp: null, total_activities: 12, total_distance_km: 48.2, total_duration_seconds: 1938 },
  character: state,
  title: { active_title: null, catalog: [], owned_count: 0, level: 52 },
};

function adminData(pathname) {
  if (pathname.endsWith('/auth/me')) return { actor: 'ora_admin', role: 'SUPER_ADMIN', permissions: ['aura.read', 'aura.write'] };
  if (pathname.endsWith('/auras')) return { items: adminAuras, total: adminAuras.length, limit: 50, offset: 0 };
  if (pathname.includes('/dashboard') || pathname.includes('/reports')) return { active_participants: 1, total_activities: 12, total_distance_km: 48.2, guild_count: 1, generated_at: new Date().toISOString() };
  if (pathname.endsWith('/master-data')) return { levels: [], configurations: [], attendance_rewards: [] };
  if (pathname.endsWith('/characters')) return { active_version: 1, active: [], draft_version: 1, draft: [] };
  if (pathname.includes('/strava/control/account')) return { account: {}, session: {} };
  if (pathname.includes('/strava/control/recovery-history')) return { items: [] };
  if (pathname.includes('/strava/control/status')) return { active_job: null, session: {} };
  if (pathname.includes('/strava/control/scheduler')) return { enabled: false, interval_minutes: 60, timezone: 'Asia/Bangkok', date_scope: 'today' };
  if (pathname.includes('/strava/athletes')) return { items: [], total: 0, mapped_count: 0, unmapped_count: 0 };
  if (pathname.includes('/strava/activity-history')) return { items: [], total: 0 };
  if (pathname.endsWith('/participants')) return { items: [], count: 0 };
  if (pathname.endsWith('/guilds')) return { items: [] };
  if (pathname.includes('/activities')) return { items: [], total: 0, limit: 50, offset: 0 };
  if (pathname.includes('/activity-imports')) return { items: [], total: 0, limit: 50, offset: 0 };
  if (pathname.endsWith('/quests')) return { items: [] };
  if (pathname.endsWith('/events')) return { items: [] };
  if (pathname.endsWith('/audit')) return { items: [] };
  if (pathname.endsWith('/attendance')) return { items: [] };
  if (pathname.endsWith('/users')) return { items: [] };
  return {};
}

async function mockApi(page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    let data = {};
    if (url.pathname.endsWith('/auth/me')) data = participantData;
    else if (url.pathname.endsWith('/character/wardrobe')) data = state;
    else if (url.pathname.endsWith('/character/equipment')) data = state;
    else if (url.pathname.endsWith('/titles')) data = participantData.title;
    else if (url.pathname.endsWith('/titles/equip')) data = participantData.title;
    else if (url.pathname.startsWith('/api/v1/admin/')) data = adminData(url.pathname);
    else if (url.pathname.endsWith('/health')) data = { status: 'ok', service: 'ora-next-g', uptime_seconds: 1 };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(envelope(data)) });
  });
}

async function assertNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) throw new Error(`Horizontal overflow at ${await page.evaluate(() => window.innerWidth)}px`);
}

await fs.mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [360, 375, 390, 412, 430]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
    await mockApi(page);
    await page.goto(`${baseUrl}/wardrobe`, { waitUntil: 'networkidle' });
    await page.getByText('CUSTOMIZE LOOK').waitFor();
    await assertNoHorizontalOverflow(page);
    if (width === 390) {
      await page.screenshot({ path: `${outputDir}/customize-390.png`, fullPage: true });
      await page.locator('.wardrobe-aura-slots button').first().click();
      await page.getByRole('dialog', { name: 'CHANGE PRIMARY AURA' }).waitFor();
      await page.screenshot({ path: `${outputDir}/primary-aura-sheet-390.png`, fullPage: true });
    }
    await page.close();
  }

  const admin = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await mockApi(admin);
  await admin.goto(`${baseUrl}/admin/`, { waitUntil: 'networkidle' });
  await admin.getByRole('button', { name: 'AURA MANAGEMENT', exact: true }).click();
  await admin.getByRole('heading', { name: 'AURA MANAGEMENT' }).waitFor();
  await admin.screenshot({ path: `${outputDir}/cosmetic-management.png`, fullPage: true });
  await admin.close();
} finally {
  await browser.close();
}

console.log('Captured compact cosmetic equipment screenshots.');
