/* global URL, console, document, window */

import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const outputDir = path.resolve('docs/design/screenshots/local/title-system-v1');
const envelope = (data) => ({ data, meta: { request_id: 'title-system-visual-test' } });
const titleText = {
  id: 'trail-adventurer', title_id: 'trail-adventurer', name: 'Trail Adventurer',
  family: 'CLASSIC', display_type: 'TEXT', rarity: 'COMMON', text_color: '#EABF98',
  text_gradient: null, text_outline: { color: '#151019', width: 1 },
  glow_config: { enabled: false, color: '#EABF98' }, nameplate_asset_ref: null,
  nameplate_text_safe_area: null, unlock_method: 'LEVEL', unlock_config: { minimum_level: 1 },
  required_level: 1, enabled: true, sort_order: 1, unlocked: true, equipped: false,
};
const titlePlate = {
  ...titleText, id: 'century-runner', title_id: 'century-runner', name: 'Century Runner',
  display_type: 'NAMEPLATE', rarity: 'RARE', nameplate_asset_ref: 'nameplates/classic/gold.png',
  nameplate_text_safe_area: { x: 106, y: 56, width: 556, height: 48 }, text_color: '#FFD700',
  sort_order: 3, unlocked: true, equipped: true,
};
const titles = [
  titleText,
  { ...titleText, id: 'road-warrior', title_id: 'road-warrior', name: 'Road Warrior', rarity: 'UNCOMMON', required_level: 5, unlock_config: { minimum_level: 5 }, unlocked: true, sort_order: 2 },
  titlePlate,
  { ...titleText, id: 'emerald-guardian', title_id: 'emerald-guardian', name: 'Emerald Guardian', family: 'ROYAL', display_type: 'NAMEPLATE', rarity: 'EPIC', nameplate_asset_ref: 'nameplates/royal/emerald.png', nameplate_text_safe_area: { x: 198, y: 58, width: 372, height: 44 }, text_color: '#6EE7B7', required_level: 15, unlocked: false, locked_reason: 'Unlocks at level 15.', sort_order: 4 },
  { ...titleText, id: 'imperial-champion', title_id: 'imperial-champion', name: 'Imperial Champion', family: 'ROYAL', display_type: 'NAMEPLATE', rarity: 'LEGENDARY', nameplate_asset_ref: 'nameplates/royal/imperial-gold.png', nameplate_text_safe_area: { x: 150, y: 58, width: 468, height: 44 }, text_color: '#FFD700', required_level: 25, unlocked: false, locked_reason: 'Unlocks at level 25.', sort_order: 5 },
  { ...titleText, id: 'astral-sovereign', title_id: 'astral-sovereign', name: 'Astral Sovereign', family: 'ROYAL', display_type: 'NAMEPLATE', rarity: 'MYTHIC', nameplate_asset_ref: 'nameplates/royal/amethyst.png', nameplate_text_safe_area: { x: 170, y: 58, width: 428, height: 44 }, text_color: '#E9D5FF', required_level: 50, unlocked: false, locked_reason: 'Unlocks at level 50.', sort_order: 6 },
  { ...titleText, id: 'inferno-walker', title_id: 'inferno-walker', name: 'Inferno Walker', family: 'ELEMENTAL', display_type: 'NAMEPLATE', rarity: 'EPIC', nameplate_asset_ref: 'nameplates/elemental/inferno.png', nameplate_text_safe_area: { x: 146, y: 58, width: 476, height: 44 }, text_color: '#FFB74D', unlock_method: 'QUEST_REWARD', unlock_config: {}, required_level: null, unlocked: false, locked_reason: 'Earn this title from a quest reward.', sort_order: 7 },
  { ...titleText, id: 'frost-guardian', title_id: 'frost-guardian', name: 'Frost Guardian', family: 'ELEMENTAL', display_type: 'NAMEPLATE', rarity: 'EPIC', nameplate_asset_ref: 'nameplates/elemental/frost.png', nameplate_text_safe_area: { x: 146, y: 58, width: 476, height: 44 }, text_color: '#B9F3FF', unlock_method: 'MANUAL_GRANT', unlock_config: {}, required_level: null, unlocked: false, locked_reason: 'This title must be granted by an admin.', sort_order: 8 },
  { ...titleText, id: 'thunder-lord', title_id: 'thunder-lord', name: 'Thunder Lord', family: 'ELEMENTAL', display_type: 'NAMEPLATE', rarity: 'LEGENDARY', nameplate_asset_ref: 'nameplates/elemental/thunder.png', nameplate_text_safe_area: { x: 146, y: 58, width: 476, height: 44 }, text_color: '#FFE57A', unlock_method: 'MANUAL_GRANT', unlock_config: {}, required_level: null, unlocked: false, locked_reason: 'This title must be granted by an admin.', sort_order: 9 },
];
const titleState = (active = null) => ({ active_title: active, catalog: titles, owned_count: active ? 3 : 2, level: 52 });
const characters = [
  { id: 'novice-adventurer', name: 'Novice Adventurer', min_level: 1, max_level: 9, theme_color: '#4D9DE0', visual_effect: null, sprite_asset: 'characters/v1/novice-adventurer.png', enabled: true, sort_order: 0, unlocked: true, eligible: true, equipped: false },
  { id: 'adventure-runner', name: 'Adventure Runner', min_level: 10, max_level: 24, theme_color: '#6F8F4E', visual_effect: null, sprite_asset: 'characters/v1/adventure-runner.png', enabled: true, sort_order: 1, unlocked: true, eligible: true, equipped: false },
  { id: 'crimson-guardian', name: 'Crimson Guardian', min_level: 25, max_level: 49, theme_color: '#D86F32', visual_effect: null, sprite_asset: 'characters/v1/crimson-guardian.png', enabled: true, sort_order: 2, unlocked: true, eligible: true, equipped: false },
  { id: 'orathian-champion', name: 'Orathian Champion', min_level: 50, max_level: null, theme_color: '#F6C65B', visual_effect: null, sprite_asset: 'characters/v1/orathian-champion.png', enabled: true, sort_order: 3, unlocked: true, eligible: true, equipped: true },
];
const state = { version: 1, level: 52, mode: 'CUSTOM', current: { ...characters[3], fallback: false }, collection: characters, unlocked_count: 4, primary_aura: { type: 'flame', color: 'gold', aura_id: 'flame-gold', name: 'Gold Flame' }, equipped_aura: { type: 'flame', color: 'gold', aura_id: 'flame-gold', name: 'Gold Flame' }, secondary_aura: { type: 'sparkle', color: 'gold', aura_id: 'sparkle-gold', name: 'Gold Sparkle' }, head_accessory: { type: 'halo', color: 'gold', aura_id: 'halo-gold', name: 'Gold Halo' }, primary_aura_catalog: [], secondary_aura_catalog: [], head_accessory_catalog: [], aura_catalog: [], head_effect_catalog: [] };
const participant = { participant: { id: 'visual', nik: 'VISUAL-UAT', nickname: 'RUNNER', status: 'active', division: 'EMERALD', guild: 'SUNRISE' }, stats: { total_xp: 9999, current_level: 52, current_level_name: 'Orathian Champion', current_level_xp: 5000, next_level_xp: null, total_activities: 12, total_distance_km: 48.2, total_duration_seconds: 1938 }, character: state };
const adminTitles = titles.map((item) => ({ ...item, owner_count: item.unlocked ? 2 : 0 }));

function adminData(pathname) {
  if (pathname.endsWith('/auth/me')) return { actor: 'ora_admin', role: 'SUPER_ADMIN', permissions: ['title.read', 'title.write', 'quests.write', 'dashboard.read', 'participants.read', 'participants.write', 'aura.read', 'character.read'] };
  if (pathname.endsWith('/titles')) return { items: adminTitles, total: adminTitles.length };
  if (pathname.endsWith('/auras')) return { items: [{ id: 'guardian_wings', aura_id: 'guardian_wings', type: 'wings', color: 'default', name: 'Guardian Wings', label: 'Guardian Wings', slot: 'WINGS', active: true }], total: 1, limit: 100, offset: 0 };
  if (pathname.includes('/titles/') && pathname.endsWith('/owners')) return { items: [{ participant_id: 'visual', nik: 'VISUAL-UAT', nickname: 'RUNNER', unlock_source: 'LEVEL', unlocked_at: new Date().toISOString() }] };
  if (pathname.includes('/dashboard') || pathname.includes('/reports')) return { active_participants: 1, total_activities: 12, total_distance_km: 48.2, guild_count: 1, generated_at: new Date().toISOString() };
  if (pathname.endsWith('/master-data')) return { levels: [{ level: 52, name: 'Orathian Champion', required_total_xp: 5000 }], configurations: [], attendance_rewards: [] };
  if (pathname.endsWith('/quests')) return { items: [{ id: 'quest-title', name: 'Elemental Trial', quest_type: 'DISTANCE', target_value: 10, unit: 'km', reward_xp: 100, reward_title_id: 'inferno-walker', period_type: 'weekly', starts_at: null, ends_at: null, active: true, archived: false }] };
  if (pathname.endsWith('/characters')) return { active_version: 1, active: characters, draft_version: 1, draft: characters };
  if (pathname.includes('/strava/control/account')) return { account: {}, session: {} };
  if (pathname.includes('/strava/control/recovery-history')) return { items: [] };
  if (pathname.includes('/strava/control/status')) return { active_job: null, session: {} };
  if (pathname.includes('/strava/control/scheduler')) return { enabled: false, interval_minutes: 60, timezone: 'Asia/Bangkok', date_scope: 'today' };
  if (pathname.includes('/strava/verifications')) return { items: [], total: 0, limit: 50, offset: 0 };
  if (pathname.includes('/strava/athletes')) return { items: [], total: 0, mapped_count: 0, unmapped_count: 0 };
  if (pathname.includes('/strava/activity-history')) return { items: [], total: 0 };
  if (pathname.endsWith('/participants')) return { items: [{ id: 'visual', participant_id: 'visual', nik: '001', nik_masked: '001', nickname: 'RUNNER', guild: null, guild_id: null, current_level: 1, total_xp: 0, total_distance_km: 0, status: 'active' }], count: 1 };
  if (pathname.endsWith('/guilds')) return { items: [] };
  if (pathname.includes('/activities') || pathname.includes('/activity-imports')) return { items: [], total: 0, limit: 50, offset: 0 };
  if (pathname.endsWith('/events') || pathname.endsWith('/audit') || pathname.endsWith('/attendance') || pathname.endsWith('/users')) return { items: [] };
  return {};
}

async function mockApi(page, activeTitle) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    let data = {};
    if (url.pathname.startsWith('/api/v1/admin/')) data = adminData(url.pathname);
    else if (url.pathname.endsWith('/auth/me')) data = { ...participant, title: titleState(activeTitle) };
    else if (url.pathname.endsWith('/character/wardrobe')) data = state;
    else if (url.pathname.endsWith('/titles')) data = titleState(activeTitle);
    else if (url.pathname.endsWith('/activities')) data = { activities: [], total: 0 };
    else if (url.pathname.endsWith('/strava/account/verification')) data = { status: 'NOT_CONNECTED', athlete_id: null, athlete_name: null, activity_id: null, source_url: null, submitted_at: null, reviewed_at: null, rejection_reason: null };
    else if (url.pathname.endsWith('/quests')) data = { quests: [] };
    else if (url.pathname.endsWith('/health')) data = { status: 'ok', service: 'ora-next-g', uptime_seconds: 1 };
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(envelope(data)) });
  });
}

await fs.mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const homeNone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mockApi(homeNone, null);
  await homeNone.goto('http://127.0.0.1:5173/home', { waitUntil: 'networkidle' });
  await homeNone.getByText('RUNNER', { exact: true }).first().waitFor();
  await homeNone.screenshot({ path: `${outputDir}/home-without-title.png`, fullPage: true });
  await homeNone.close();

  const homeTitle = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mockApi(homeTitle, titles.find((title) => title.id === 'astral-sovereign'));
  await homeTitle.goto('http://127.0.0.1:5173/home', { waitUntil: 'networkidle' });
  await homeTitle.getByText('RUNNER').first().waitFor();
  await homeTitle.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 384, 430, 390]) {
    await homeTitle.setViewportSize({ width, height: 844 });
    const labels = homeTitle.locator('.orathia-hero-card .ora-title__nameplate-text');
    if (await labels.count() !== 1) throw new Error('Expected only the HUD title on Home.');
    if (await homeTitle.locator('.orathia-phaser .ora-title').count() !== 0) {
      throw new Error('Home character title should be hidden.');
    }
    for (const label of await labels.all()) {
      const fits = await label.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        const safe = element.getBoundingClientRect();
        return text.width > 0 && text.width <= safe.width + 1 &&
          Math.abs(text.left + text.width / 2 - safe.left - safe.width / 2) < 1 &&
          Math.abs(text.top + text.height / 2 - safe.top - safe.height / 2) < 2;
      });
      if (!fits) throw new Error(`Astral Sovereign does not fit at ${width}px.`);
    }
  }
  await homeTitle.screenshot({ path: `${outputDir}/home-with-nameplate-title.png`, fullPage: true });
  await homeTitle.close();

  const profile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mockApi(profile, titleText);
  await profile.goto('http://127.0.0.1:5173/profile', { waitUntil: 'networkidle' });
  await profile.getByRole('heading', { name: 'ADVENTURER PROFILE' }).waitFor();
  await profile.getByText('STRAVA ACCOUNT', { exact: true }).waitFor();
  if (await profile.locator('.you-profile-stage .ora-title--character').count() !== 0) {
    throw new Error('Profile character title should be hidden below the feet.');
  }
  if (await profile.locator('.you-identity-card .ora-title--hud').count() !== 1) {
    throw new Error('Profile HUD title should remain visible.');
  }
  await profile.screenshot({ path: `${outputDir}/you-rpg-profile.png`, fullPage: true });
  await profile.close();

  const wardrobe = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mockApi(wardrobe, titleText);
  await wardrobe.goto('http://127.0.0.1:5173/wardrobe', { waitUntil: 'networkidle' });
  await wardrobe.getByText('TITLE COLLECTION').waitFor();
  await wardrobe.screenshot({ path: `${outputDir}/customize-title-collection.png`, fullPage: true });
  await wardrobe.getByRole('button', { name: 'CHANGE TITLE' }).click();
  await wardrobe.getByRole('dialog', { name: 'CHANGE TITLE' }).waitFor();
  await wardrobe.screenshot({ path: `${outputDir}/title-selection-sheet.png`, fullPage: true });
  await wardrobe.close();

  for (const width of [360, 375, 390, 412, 430]) {
    const mobile = await browser.newPage({ viewport: { width, height: 844 } });
    await mockApi(mobile, titleText);
    await mobile.goto('http://127.0.0.1:5173/wardrobe', { waitUntil: 'networkidle' });
    await mobile.getByText('TITLE COLLECTION').waitFor();
    await mobile.getByRole('button', { name: 'CHANGE TITLE' }).click();
    await mobile.getByRole('dialog', { name: 'CHANGE TITLE' }).waitFor();
    const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) throw new Error(`Wardrobe horizontal overflow at ${width}px.`);
    await mobile.close();
  }

  const portraits = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await portraits.setContent(`<main style="background:#142e2a;color:#fff3db;font:16px sans-serif;padding:16px"><h1 style="font-family:monospace">AVATAR PORTRAITS · EVOLUTIONS</h1><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">${['novice-adventurer','adventure-runner','crimson-guardian','orathian-champion'].map((id) => `<figure style="margin:0;border:2px solid #f6c65b;padding:8px;background:#1e4038"><img style="width:100%;image-rendering:pixelated;display:block" src="http://127.0.0.1:5173/src/assets/orathia/portraits/${id}.png" alt="${id}"><figcaption>${id}</figcaption></figure>`).join('')}</div></main>`);
  await portraits.locator('img').first().waitFor({ state: 'visible' });
  await portraits.screenshot({ path: `${outputDir}/avatar-portrait-evolutions.png`, fullPage: true });
  await portraits.close();

  const admin = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await mockApi(admin, titlePlate);
  await admin.goto('http://127.0.0.1:5173/admin/', { waitUntil: 'networkidle' });
  await admin.getByRole('button', { name: 'TITLE MASTER', exact: true }).click();
  await admin.getByRole('heading', { name: 'TITLE MASTER' }).waitFor();
  const adminPreviewLayout = await admin.locator('.admin-title-row-preview .ora-title').evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect();
    const text = node.querySelector('.ora-title__nameplate-text');
    if (!text || node.ownerDocument.defaultView?.getComputedStyle(text).display === 'none') {
      return { height: box.height, textFits: true, isNameplate: node.classList.contains('ora-title--nameplate') };
    }
    const textBox = text.getBoundingClientRect();
    return {
      height: box.height,
      textFits: textBox.right <= box.right + 1 && textBox.bottom <= box.bottom + 1,
      isNameplate: node.classList.contains('ora-title--nameplate'),
    };
  }));
  if (adminPreviewLayout.some(({ height, textFits, isNameplate }) => height > 45 || !textFits || (isNameplate && height < 28))) {
    throw new Error('Admin title previews are oversized or clipped.');
  }
  await admin.screenshot({ path: `${outputDir}/admin-title-master.png`, fullPage: true });
  await admin.getByRole('button', { name: 'EDIT' }).first().click();
  await admin.screenshot({ path: `${outputDir}/admin-title-edit-preview.png`, fullPage: true });
  await admin.getByRole('button', { name: 'QUESTS', exact: true }).click();
  await admin.getByText('TITLE REWARD', { exact: true }).waitFor();
  await admin.getByLabel('AURA REWARD').first().waitFor();
  await admin.getByRole('option', { name: /Guardian Wings/ }).waitFor({ state: 'attached' });
  await admin.screenshot({ path: `${outputDir}/admin-quest-title-reward.png`, fullPage: true });
  await admin.getByLabel('QUEST NAME').fill('Synthetic Aura Quest');
  await admin.getByLabel('AURA REWARD').selectOption('guardian_wings');
  const createRequest = admin.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/admin/quests');
  await admin.getByRole('button', { name: 'CREATE QUEST' }).click();
  if ((await createRequest).postDataJSON().reward_aura_id !== 'guardian_wings') throw new Error('Quest create did not send Aura reward.');
  await admin.getByRole('button', { name: 'SET AURA' }).click();
  await admin.getByLabel('AURA REWARD').last().selectOption('guardian_wings');
  const updateRequest = admin.waitForRequest((request) => request.method() === 'PATCH' && new URL(request.url()).pathname === '/api/v1/admin/quests/quest-title');
  await admin.getByRole('button', { name: 'SAVE AURA' }).click();
  if ((await updateRequest).postDataJSON().reward_aura_id !== 'guardian_wings') throw new Error('Quest update did not send Aura reward.');
  await admin.setViewportSize({ width: 390, height: 844 });
  const questOverflow = await admin.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (questOverflow) throw new Error('Admin quest horizontal overflow at 390px.');
  await admin.screenshot({ path: `${outputDir}/admin-quest-aura-mobile.png`, fullPage: true });
  await admin.reload({ waitUntil: 'networkidle' });
  await admin.getByLabel('AURA REWARD').first().waitFor();
  await admin.setViewportSize({ width: 1440, height: 1000 });
  await admin.getByRole('navigation', { name: 'Admin navigation' }).getByRole('button', { name: 'PARTICIPANTS', exact: true }).click();
  await admin.locator('summary').filter({ hasText: 'ACTIONS' }).first().click();
  await admin.getByRole('button', { name: 'EDIT PROFILE' }).click();
  await admin.getByRole('button', { name: 'CLOSE', exact: true }).waitFor();
  await admin.screenshot({ path: `${outputDir}/admin-participant-dialog.png`, fullPage: true });
  await admin.setViewportSize({ width: 390, height: 844 });
  if (await admin.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error('Participant dialog overflows mobile viewport.');
  await admin.screenshot({ path: `${outputDir}/admin-participant-dialog-mobile.png`, fullPage: true });
  await admin.route('**/api/v1/admin/participants/visual', async (route) => {
    await delay(500);
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify(envelope({ participant: { nickname: 'RUNNER' } })) });
  });
  await admin.getByRole('button', { name: 'SAVE CHANGES' }).click();
  await admin.getByRole('status').filter({ hasText: 'Processing...' }).waitFor();
  await admin.getByRole('dialog', { name: 'EDIT PARTICIPANT' }).waitFor({ state: 'hidden' });
  await admin.getByText('Participant profile updated.').waitFor();
  if (await admin.locator('details.admin-action-menu[open]').count()) throw new Error('Participant actions remained open after save.');
  await admin.setViewportSize({ width: 1440, height: 1000 });
  await admin.reload({ waitUntil: 'networkidle' });
  await admin.getByRole('navigation', { name: 'Admin navigation' }).getByRole('button', { name: 'PARTICIPANTS', exact: true }).evaluate((node) => { if (!node.classList.contains('selected')) throw new Error('Admin tab not restored'); });
  await admin.getByRole('tablist', { name: 'Participant views' }).getByRole('button', { name: 'STRAVA VERIFICATION', exact: true }).click();
  await admin.getByText('NO STRAVA VERIFICATION REQUESTS', { exact: true }).waitFor();
  await admin.screenshot({ path: `${outputDir}/admin-strava-verification.png`, fullPage: true });
  await admin.setViewportSize({ width: 390, height: 844 });
  if (await admin.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error('Strava verification overflows mobile viewport.');
  await admin.screenshot({ path: `${outputDir}/admin-strava-verification-mobile.png`, fullPage: true });
  await admin.close();
} finally {
  await browser.close();
}
console.log('Captured Title System V1 screenshots.');
