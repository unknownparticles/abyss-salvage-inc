#!/usr/bin/env node
// Browser acceptance suite for ABYSS SALVAGE INC.
// Uses the locally installed Google Chrome via playwright-core; spins up the zero-dependency static server in-process.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createStaticServer } from './serve.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SHOTS = resolve(ROOT, 'docs', 'screenshots');
mkdirSync(SHOTS, { recursive: true });
const PORT = Number(process.env.E2E_PORT || 4199);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'abyss_salvage_save_v1';
const GUIDED_SEED = 20261218;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!executablePath) {
  console.error('No Chrome/Chromium executable found. Set CHROME_PATH to run browser E2E tests.');
  process.exit(1);
}

const server = createStaticServer(ROOT);
await new Promise((res, rej) => {
  server.once('error', rej);
  server.listen(PORT, '127.0.0.1', res);
});
const browser = await chromium.launch({ executablePath, headless: true, args: ['--mute-audio'] });
const contexts = [];
const allRequests = [];
const allFailedRequests = [];
let stepCount = 0;
let suiteCount = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (page, name) => page.screenshot({ path: resolve(SHOTS, name) });

async function newContext(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options });
  contexts.push(ctx);
  return ctx;
}

async function openGame(ctx, { save = null, blockStorage = false } = {}) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`CONSOLE: ${m.text()}`);
  });
  page.on('request', (req) => {
    const u = req.url();
    allRequests.push(u);
    if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) {
      errors.push(`EXTERNAL REQUEST: ${u}`);
    }
  });
  page.on('requestfailed', (req) => {
    allFailedRequests.push(req.url());
  });
  if (blockStorage) {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new Error('storage blocked by test');
      };
    });
  } else if (save) {
    await page.addInitScript(
      ({ key, value }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
      },
      { key: SAVE_KEY, value: save }
    );
  }
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ABYSS__ && window.__ABYSS__.state === 'menu');
  await page.waitForTimeout(850);
  return { page, errors };
}

async function suite(name, fn) {
  suiteCount++;
  console.log(`\n[${suiteCount}] ${name}`);
  await fn();
}

async function step(name, fn) {
  stepCount++;
  try {
    await fn();
    console.log(`  ✔ ${name}`);
  } catch (err) {
    console.log(`  ✖ ${name}`);
    throw err;
  }
}

const txt = async (page, selector) => (await page.locator(selector).textContent())?.trim();
const stateOf = (page) => page.evaluate(() => window.__ABYSS__.state);
const simOf = (page) => page.evaluate(() => window.__ABYSS__.sim);
const saveOf = (page) => page.evaluate(() => window.__ABYSS__.save);

async function waitForDive(page, ms = 1500) {
  await page.waitForFunction(() => window.__ABYSS__.state === 'dive');
  await page.waitForTimeout(ms);
}

async function worldToClient(page, x, y) {
  return page.evaluate(
    ({ wx, wy }) => {
      const r = window.__ABYSS__.app.renderer;
      const rect = document.getElementById('dive-canvas').getBoundingClientRect();
      return { x: rect.left + (wx - r.camX) * r.view.scale, y: rect.top + (wy - r.camY) * r.view.scale };
    },
    { wx: x, wy: y }
  );
}

async function salvageByMouse(page, uid) {
  await page.evaluate((u) => window.__ABYSS__.teleportNearItem(u, 58), uid);
  await page.waitForTimeout(380);
  const pt = await page.evaluate((u) => window.__ABYSS__.itemScreenPoint(u), uid);
  await page.mouse.move(pt.x, pt.y);
  await page.waitForTimeout(110);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(950);
}

async function findItemUid(page, type) {
  return page.evaluate((tp) => {
    const sim = window.__ABYSS__.sim;
    return sim.items.find((i) => i.type === tp && !i.salvaged)?.uid || null;
  }, type);
}

async function extractToResult(page) {
  await page.evaluate(() => {
    const m = window.__ABYSS__.sim.map;
    window.__ABYSS__.teleport(m.spawn.x, m.spawn.y);
  });
  await page.waitForTimeout(180);
  await page.keyboard.press('KeyR');
  await page.waitForSelector('#result-overlay:not(.hidden)', { timeout: 6500 });
  await page.waitForTimeout(1000);
}

function assertNoErrors(errors) {
  assert.deepEqual(errors, [], `browser errors: ${JSON.stringify(errors)}`);
}

const SEEDED_SAVE = {
  cash: 6000,
  debt: 2500,
  upgrades: { oxygen: 1, sonar: 1, arm: 0 },
  discoveredItems: ['scrap_metal', 'gold_watch'],
  discoveryCounts: { scrap_metal: 2, gold_watch: 1 },
  runsCompleted: 3,
  runsExtracted: 2,
  runsFailed: 1,
  firstRunDone: true,
  bestHaul: 1400,
  lifetimeEarnings: 3000,
  legendaryPity: 1,
  stats: { totalPlaySeconds: 100, totalDistance: 1000, totalSalvaged: 5, totalSonarUses: 10, totalDamageTaken: 25 },
  settings: { language: 'zh', sfx: true, music: true, screenShake: true }
};

const EXPANSION_SAVE = {
  cash: 2000,
  debt: 5000,
  upgrades: { oxygen: 0, sonar: 1, arm: 0 },
  selectedBiome: 'sulfur_rift',
  tools: { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 0 },
  discoveredItems: ['scrap_metal'],
  discoveryCounts: { scrap_metal: 1 },
  runsCompleted: 1,
  runsExtracted: 1,
  runsFailed: 0,
  firstRunDone: true,
  bestHaul: 120,
  lifetimeEarnings: 120,
  legendaryPity: 0,
  stats: { totalPlaySeconds: 10, totalDistance: 100, totalSalvaged: 1, totalSonarUses: 1, totalDamageTaken: 0, totalToolsUsed: 0, totalSuppliesUsed: 0 },
  settings: { language: 'zh', sfx: true, music: true, screenShake: true, cinematicFx: true }
};

try {
  // ======================================================================= desktop main
  await suite('Desktop 1280×720 — menu, panels, guided dive, settlement, upgrade, persistence', async () => {
    const ctx = await newContext();
    const { page, errors } = await openGame(ctx);

    await step('boots into the interactive menu with GDD starting values and audio ready after a gesture', async () => {
      assertNoErrors(errors);
      assert.equal(await stateOf(page), 'menu');
      assert.equal(await txt(page, '#menu-cash'), '¥1,000');
      assert.equal(await txt(page, '#menu-debt-label'), '¥5,000');
      assert.equal(await txt(page, '#menu-discovered'), '0/10');
      assert.equal(await txt(page, '#menu-runs'), '0');
      assert.equal(await txt(page, '#btn-start-title'), '开始打捞');
      assert.ok((await txt(page, '#btn-start-sub')).includes('引导航线'));
      assert.equal(await page.locator('.biome-chip').count(), 3);
      assert.equal(await page.locator('.biome-chip:disabled').count(), 2, 'only Sulfur Rift is unlocked before the first dive');
      await page.waitForTimeout(250);
      await shot(page, '01-menu.png');
      // The menu canvas should be rendering actual pixels, not just a blank canvas.
      const canvasData = await page.evaluate(() => {
        const c = document.getElementById('menu-canvas');
        return c.toDataURL('image/png').length;
      });
      assert.ok(canvasData > 50000, 'menu canvas should contain rendered artwork');
      assert.equal(await page.evaluate(() => window.__ABYSS__.audioReady), false, 'audio must wait for first gesture');
      await page.mouse.click(640, 30);
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => window.__ABYSS__.audioReady), true, 'audio initializes on first pointer gesture');
    });

    await step('upgrades, archive, settings and help modals open, close and gate purchases correctly', async () => {
      await page.click('#btn-upgrades');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await page.locator('.upgrade-card').count(), 3);
      assert.equal(await txt(page, '[data-testid=modal-cash]'), '¥1,000');
      assert.equal(await page.locator('[data-testid=buy-oxygen]').isDisabled(), true);
      assert.equal(await page.locator('[data-testid=buy-sonar]').isDisabled(), false);
      assert.equal(await page.locator('[data-testid=buy-arm]').isDisabled(), true);
      await page.locator('#modal button[data-action=close-modal]').first().click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('#modal').evaluate((el) => el.classList.contains('hidden')), true);

      await page.click('#btn-compendium');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await page.locator('.archive-card').count(), 10);
      assert.equal(await page.locator('.archive-card[data-known=true]').count(), 0);
      assert.equal(await txt(page, '[data-testid=archive-progress]'), '0 / 10');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      assert.equal(await page.locator('#modal').evaluate((el) => el.classList.contains('hidden')), true);

      await page.click('#btn-settings');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await page.locator('.switch').count(), 4);
      const labels = await page.locator('.setting-info strong').allTextContents();
      assert.deepEqual(labels, ['语言 / Language', '音效', '环境配乐', '镜头震动', '电影化特效']);
      await page.click('[data-testid=toggle-music]');
      await page.waitForTimeout(220);
      assert.deepEqual(await page.evaluate(() => ({ m: window.__ABYSS__.save.settings.music, engine: window.__ABYSS__.app.audio.musicOn })), { m: false, engine: false });
      await page.click('[data-testid=toggle-music]');
      await page.waitForTimeout(180);
      assert.deepEqual(await page.evaluate(() => ({ m: window.__ABYSS__.save.settings.music, engine: window.__ABYSS__.app.audio.musicOn })), { m: true, engine: true });
      // First reset click only arms confirmation; closing cancels it.
      await page.click('[data-testid=reset-save]');
      await page.waitForTimeout(180);
      assert.ok((await txt(page, '[data-testid=reset-save]')).includes('再次点击确认'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      assert.equal((await saveOf(page)).cash, 1000);
      await page.click('#btn-settings');
      await page.waitForTimeout(200);
      assert.equal(await txt(page, '[data-testid=reset-save]'), '重置存档');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      await page.click('#btn-help');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await page.locator('.help-row').count(), 8);
      await page.click('#modal button[data-action=close-modal]');
      await page.waitForTimeout(200);
      assert.equal(await page.locator('#modal').evaluate((el) => el.classList.contains('hidden')), true);
      assert.equal((await saveOf(page)).cash, 1000);
    });

    await step('starts the guided first dive with tutorial, HUD and audio initialized', async () => {
      await page.click('#btn-start');
      await waitForDive(page, 1650);
      const info = await page.evaluate(() => ({
        state: window.__ABYSS__.state,
        guided: window.__ABYSS__.sim.map.guided,
        seed: window.__ABYSS__.sim.map.seed,
        audioReady: window.__ABYSS__.audioReady,
        audioState: window.__ABYSS__.app.audio.ctx?.state || null,
        cargo: window.__ABYSS__.sim.sub.cargo,
        tutorialHidden: document.getElementById('tutorial-panel').classList.contains('hidden')
      }));
      assert.equal(info.state, 'dive');
      assert.equal(info.guided, true);
      assert.equal(info.seed, GUIDED_SEED);
      assert.equal(info.audioReady, true);
      assert.ok(['running', 'suspended'].includes(info.audioState));
      assert.deepEqual(info.cargo, []);
      assert.equal(info.tutorialHidden, false);
      assert.equal(await txt(page, '#hud-prompt-key'), 'WASD');
      assert.ok((await txt(page, '#hud-prompt-text')).includes('驾驶潜艇'));
      const o2Start = parseInt(await txt(page, '#hud-o2-val'), 10);
      assert.ok(o2Start >= 237 && o2Start <= 240, `initial oxygen should be near 240s, got ${o2Start}`);
      assert.equal(await txt(page, '#hud-hull-val'), '100');
      assert.equal(await txt(page, '#hud-cargo-used'), '0 / 8');
      assert.ok((await txt(page, '#hud-zone')).length > 0);
      // Aim somewhere pleasant for the screenshot and let the intro overlay fade completely.
      await page.mouse.move(780, 340);
      await page.waitForTimeout(450);
      await shot(page, '02-dive-start.png');
    });

    await step('WASD moves the submarine with inertia and completes tutorial step 1', async () => {
      const x0 = await page.evaluate(() => window.__ABYSS__.sim.sub.x);
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(950);
      await page.keyboard.up('KeyD');
      await page.waitForTimeout(80);
      const after = await page.evaluate(() => ({
        x: window.__ABYSS__.sim.sub.x,
        moveMet: window.__ABYSS__.app.tutorial.moveMet,
        prompt: document.getElementById('hud-prompt-text').textContent,
        scrollY: window.scrollY
      }));
      assert.ok(after.x > x0 + 45, `expected movement to the right, delta=${(after.x - x0).toFixed(1)}`);
      assert.equal(after.moveMet, true);
      assert.equal(after.scrollY, 0);
      await page.waitForTimeout(450);
    });

    await step('E fires the sonar, reveals starters, starts cooldown and completes tutorial step 2', async () => {
      const knownBefore = await page.evaluate(() => window.__ABYSS__.sim.items.filter((i) => i.known).length);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(260);
      const info = await page.evaluate(() => ({
        uses: window.__ABYSS__.sim.stats.sonarUses,
        known: window.__ABYSS__.sim.items.filter((i) => i.known).length,
        sonarMet: window.__ABYSS__.app.tutorial.sonarMet,
        cooling: document.getElementById('act-sonar').classList.contains('is-cooling'),
        waves: window.__ABYSS__.sim.effects.sonarWaves.length
      }));
      assert.equal(info.uses, 1);
      assert.ok(info.known >= knownBefore + 2 && info.known >= 6, `sonar should reveal new items (${knownBefore} -> ${info.known})`);
      assert.equal(info.sonarMet, true);
      assert.equal(info.cooling, true);
      assert.ok(info.waves >= 1);
      await page.waitForTimeout(1300);
      assert.equal(await page.locator('#act-sonar').evaluate((el) => el.classList.contains('is-cooling')), false);
    });

    let cargoUid = null;
    await step('left-clicking an in-range item starts the arm animation and adds it to cargo', async () => {
      cargoUid = await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        const items = sim.items.filter((i) => i.type === 'scrap_metal' && i.known && Math.hypot(i.x - 228, i.y - 640) < 220);
        return items[0]?.uid || null;
      });
      assert.ok(cargoUid, 'a known starter scrap should exist');
      await page.evaluate((u) => window.__ABYSS__.teleportNearItem(u, 58), cargoUid);
      await page.waitForTimeout(420);
      const pt = await page.evaluate((u) => window.__ABYSS__.itemScreenPoint(u), cargoUid);
      await page.mouse.move(pt.x, pt.y);
      await page.waitForTimeout(110);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(180);
      assert.ok(await page.evaluate(() => Boolean(window.__ABYSS__.sim.sub.salvaging)), 'salvage action should be in progress');
      await shot(page, '03-salvage.png');
      await page.waitForTimeout(780);
      const info = await page.evaluate(() => ({
        cargo: window.__ABYSS__.sim.sub.cargo,
        used: window.__ABYSS__.sim.sub.cargoUsed,
        value: window.__ABYSS__.sim.sub.cargoValue,
        salvaged: window.__ABYSS__.sim.stats.itemsSalvaged,
        salvageMet: window.__ABYSS__.app.tutorial.salvageMet,
        hudValue: document.getElementById('hud-cargo-value').textContent,
        hudUsed: document.getElementById('hud-cargo-used').textContent,
        filled: document.querySelectorAll('#hud-cargo-slots .cargo-slot.filled').length,
        prompt: document.getElementById('hud-prompt-text').textContent
      }));
      assert.deepEqual(info.cargo, ['scrap_metal']);
      assert.equal(info.used, 1);
      assert.equal(info.value, 80);
      assert.equal(info.salvaged, 1);
      assert.equal(info.salvageMet, true);
      assert.equal(info.hudValue, '¥80');
      assert.equal(info.hudUsed, '1 / 8');
      assert.equal(info.filled, 1);
      assert.ok(info.prompt.includes('撤离点'));
    });

    await step('Escape pauses the simulation (oxygen, time and AI frozen) and resumes from the same state', async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      assert.equal(await stateOf(page), 'paused');
      assert.equal(await page.locator('#pause-overlay').evaluate((el) => el.classList.contains('hidden')), false);
      const a = await page.evaluate(() => ({ o2: window.__ABYSS__.sim.sub.oxygen, time: window.__ABYSS__.sim.time, fish: window.__ABYSS__.sim.creatures[0].state }));
      await page.waitForTimeout(650);
      const b = await page.evaluate(() => ({ o2: window.__ABYSS__.sim.sub.oxygen, time: window.__ABYSS__.sim.time, fish: window.__ABYSS__.sim.creatures[0].state }));
      assert.equal(a.o2, b.o2);
      assert.equal(a.time, b.time);
      assert.equal(a.fish, b.fish);
      assert.ok(a.time > 1.5);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(420);
      assert.equal(await stateOf(page), 'dive');
      const c = await page.evaluate(() => ({ o2: window.__ABYSS__.sim.sub.oxygen, time: window.__ABYSS__.sim.time }));
      assert.ok(c.o2 < b.o2 - 0.25);
      assert.ok(c.time > b.time + 0.25);
    });

    await step('hitting a rock in the browser damages hull, emits collision feedback and updates the HUD', async () => {
      await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        const rock = sim.map.rocks.find((r) => r.r >= 24) || sim.map.rocks[0];
        sim.sub.x = rock.x - rock.r - sim.sub.radius - 2;
        sim.sub.y = rock.y;
        sim.sub.vx = 260;
        sim.sub.vy = 0;
        sim.sub.collisionCooldown = 0;
        sim.sub.oxygen = Math.max(sim.sub.oxygen, 200);
      });
      await page.waitForTimeout(240);
      const info = await page.evaluate(() => ({
        hull: window.__ABYSS__.sim.sub.hull,
        hudHull: parseInt(document.getElementById('hud-hull-val').textContent, 10),
        collisions: window.__ABYSS__.sim.records.collisions,
        damageTaken: window.__ABYSS__.sim.stats.damageTaken
      }));
      assert.ok(info.collisions >= 1, 'a collision should be recorded');
      assert.ok(info.damageTaken > 0, 'hull damage should be recorded');
      assert.ok(info.hull < 100 && info.hull > 0, `hull should drop below 100, got ${info.hull}`);
      assert.equal(info.hudHull, Math.ceil(info.hull));
    });

    await step('R outside the ring only pings the beacon; R inside starts the 1.8s ascent and result screen', async () => {
      // Outside the ring first.
      await page.evaluate(() => window.__ABYSS__.teleport(900, 640));
      await page.waitForTimeout(200);
      await page.keyboard.press('KeyR');
      await page.waitForTimeout(220);
      const outside = await page.evaluate(() => ({
        state: window.__ABYSS__.state,
        extracting: window.__ABYSS__.sim.extracting,
        requested: window.__ABYSS__.sim.extractionRequested,
        alert: document.getElementById('hud-alert-title').textContent
      }));
      assert.equal(outside.state, 'dive');
      assert.equal(outside.extracting, false);
      assert.equal(outside.requested, true);
      assert.ok(outside.alert.includes('返航') || outside.alert.includes('撤离') || outside.alert.length > 0);
      // Now inside: ascent starts, tutorial step 4 completes and auto-hides after ~1.9s.
      await page.evaluate(() => {
        const m = window.__ABYSS__.sim.map;
        window.__ABYSS__.teleport(m.spawn.x, m.spawn.y);
      });
      await page.waitForTimeout(180);
      await page.keyboard.press('KeyR');
      await page.waitForTimeout(300);
      const ascending = await page.evaluate(() => ({
        extracting: window.__ABYSS__.sim.extracting,
        extractMet: window.__ABYSS__.app.tutorial.extractMet,
        tutorialText: document.getElementById('tutorial-panel').textContent,
        tutorialVisible: !document.getElementById('tutorial-panel').classList.contains('hidden')
      }));
      assert.equal(ascending.extracting, true);
      assert.equal(ascending.extractMet, true);
      assert.ok(ascending.tutorialText.includes('教学完成'));
      assert.equal(ascending.tutorialVisible, true);
      await page.waitForTimeout(2000);
      const tutDone = await page.evaluate(() => ({
        hidden: window.__ABYSS__.app.tutorial.hidden,
        panelHidden: document.getElementById('tutorial-panel').classList.contains('hidden')
      }));
      assert.equal(tutDone.hidden, true);
      assert.equal(tutDone.panelHidden, true);
      await page.waitForSelector('#result-overlay:not(.hidden)', { timeout: 6500 });
      await page.waitForTimeout(1000);
      assert.equal(await stateOf(page), 'result');
      assert.equal(await txt(page, '[data-testid=result-title]'), '安全返航');
      assert.equal(await page.locator('[data-testid=result-payout]').getAttribute('data-value'), '80');
      assert.equal(await page.locator('[data-testid=result-cash-after]').getAttribute('data-value'), '1080');
      assert.equal(await page.locator('[data-testid=result-payout]').textContent(), '+¥80');
      assert.equal(await page.locator('[data-testid=result-cash-after]').textContent(), '¥1,080');
      assert.equal(await page.locator('#result-overlay .loot-row').count(), 1);
      assert.equal(await page.locator('#result-overlay .loot-row').getAttribute('data-item'), 'scrap_metal');
      assert.equal(await page.locator('#result-overlay .badge.first').count(), 1);
      assert.equal(await page.locator('#result-overlay .result-record').count(), 1);
      assert.equal(await txt(page, '[data-testid=result-debt]'), '¥5,000');
      const beforeSettle = await page.evaluate(() => ({ cash: window.__ABYSS__.save.cash, pending: Boolean(window.__ABYSS__.pendingResult) }));
      assert.equal(beforeSettle.cash, 1000, 'pending loot must not touch permanent cash');
      assert.equal(beforeSettle.pending, true);
      await shot(page, '04-result-success.png');
    });

    await step('leaving the result banks the haul exactly once and refreshes menu/upgrade/archive state', async () => {
      await page.click('[data-testid=result-base]');
      await page.waitForTimeout(500);
      const s = await saveOf(page);
      assert.equal(s.cash, 1080);
      assert.equal(s.runsCompleted, 1);
      assert.equal(s.runsExtracted, 1);
      assert.equal(s.runsFailed, 0);
      assert.equal(s.firstRunDone, true);
      assert.equal(s.bestHaul, 80);
      assert.deepEqual(s.discoveredItems, ['scrap_metal']);
      assert.equal(s.discoveryCounts.scrap_metal, 1);
      assert.ok(s.stats.totalPlaySeconds > 2);
      assert.equal(s.stats.totalSalvaged, 1);
      assert.equal(s.stats.totalSonarUses, 1);
      assert.ok(s.stats.totalDistance > 30);
      assert.equal(await txt(page, '#menu-cash'), '¥1,080');
      assert.equal(await txt(page, '#btn-start-title'), '再次下潜');
      assert.ok((await txt(page, '#btn-start-sub')).includes('随机航线'));
      assert.equal(await page.locator('.biome-chip:disabled').count(), 0, 'all sectors unlock after the first run');
      // Idempotent settlement guard.
      const again = await page.evaluate(() => window.__ABYSS__.app.finalizePendingResult());
      assert.equal(again, false);
      assert.equal((await saveOf(page)).cash, 1080);

      await page.click('#btn-upgrades');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await txt(page, '[data-testid=modal-cash]'), '¥1,080');
      assert.equal(await page.locator('[data-testid=buy-oxygen]').isDisabled(), true);
      assert.equal(await page.locator('[data-testid=buy-sonar]').isDisabled(), false);
      await page.click('[data-testid=buy-sonar]');
      await page.waitForTimeout(380);
      const upgraded = await saveOf(page);
      assert.equal(upgraded.cash, 80);
      assert.equal(upgraded.upgrades.sonar, 1);
      assert.equal(await txt(page, '[data-testid=modal-cash]'), '¥80');
      assert.equal(await page.locator('[data-testid=buy-sonar]').isDisabled(), true);
      assert.equal(await page.locator('[data-testid=pay-debt-step]').isDisabled(), true);
      assert.equal(await page.locator('[data-testid=buy-sonar]').getAttribute('data-upgrade'), null);
      await shot(page, '06-upgrades.png');
      // Click the backdrop (outside the modal) to close.
      await page.locator('#modal').click({ position: { x: 6, y: 6 } });
      await page.waitForTimeout(250);
      assert.equal(await page.locator('#modal').evaluate((el) => el.classList.contains('hidden')), true);
      assert.equal(await txt(page, '#menu-cash'), '¥80');
    });

    await step('reload restores cash, upgrades, archive, first-run flag and language', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__ABYSS__ && window.__ABYSS__.state === 'menu');
      await page.waitForTimeout(850);
      const s = await saveOf(page);
      assert.equal(s.cash, 80);
      assert.equal(s.upgrades.sonar, 1);
      assert.equal(s.runsCompleted, 1);
      assert.equal(s.firstRunDone, true);
      assert.deepEqual(s.discoveredItems, ['scrap_metal']);
      assert.equal(await txt(page, '#menu-cash'), '¥80');
      assert.equal(await txt(page, '#btn-start-title'), '再次下潜');
      await page.click('#btn-compendium');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await txt(page, '[data-testid=archive-progress]'), '1 / 10');
      assert.equal(await page.locator('.archive-card[data-known=true]').count(), 1);
      assert.equal(await page.locator('.archive-card[data-known=true]').getAttribute('data-item-card'), 'scrap_metal');
      await shot(page, '07-archive.png');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);

      // English switch in settings (persists and updates all screens).
      await page.click('#btn-settings');
      await page.waitForSelector('#modal:not(.hidden)');
      await page.click('[data-testid=lang-en]');
      await page.waitForTimeout(320);
      assert.equal(await txt(page, '.modal-title'), 'SYSTEM SETTINGS');
      assert.deepEqual(await page.locator('.setting-info strong').allTextContents(), ['Language / 语言', 'Sound Effects', 'Ambient Score', 'Screen Shake', 'Cinematic Effects']);
      await shot(page, '15-settings-en.png');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      assert.equal(await txt(page, '#btn-start-title'), 'DIVE AGAIN');
      assert.ok((await txt(page, '#btn-start-sub')).includes('RANDOM SEED'));
      assert.equal((await saveOf(page)).settings.language, 'en');
      await page.click('#btn-compendium');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await txt(page, '.modal-title'), 'SALVAGE ARCHIVE');
      assert.equal(await page.locator('.archive-card[data-known=true] .archive-name').textContent(), 'Scrap Metal');
      await shot(page, '15b-archive-en.png');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      await page.click('#btn-settings');
      await page.waitForTimeout(220);
      await page.click('[data-testid=lang-zh]');
      await page.waitForTimeout(250);
      assert.equal(await txt(page, '.modal-title'), '终端设置');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      assert.equal(await txt(page, '#btn-start-title'), '再次下潜');
    });

    await step('second dive uses a random seed and upgraded sonar; restart keeps seed; abandon discards loot', async () => {
      await page.click('#btn-start');
      await waitForDive(page, 1950);
      const second = await page.evaluate(() => ({
        guided: window.__ABYSS__.sim.map.guided,
        seed: window.__ABYSS__.sim.map.seed,
        sonarRange: window.__ABYSS__.sim.shipStats.sonarRange,
        oxygen: Math.ceil(window.__ABYSS__.sim.sub.oxygen),
        tutorialHidden: document.getElementById('tutorial-panel').classList.contains('hidden'),
        connectivity: window.__ABYSS__.sim.map.connectivity.ok
      }));
      assert.equal(second.guided, false);
      assert.notEqual(second.seed, GUIDED_SEED);
      assert.equal(second.sonarRange, 420);
      assert.ok(second.oxygen >= 239);
      assert.equal(second.tutorialHidden, true);
      assert.equal(second.connectivity, true);
      await page.mouse.move(820, 330);
      await page.waitForTimeout(260);
      await shot(page, '05-second-dive-random.png');

      // Pause → restart this dive: same seed, fresh state, no settlement.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      await page.click('#btn-restart-dive');
      await waitForDive(page, 1000);
      const restarted = await page.evaluate(() => ({
        seed: window.__ABYSS__.sim.map.seed,
        guided: window.__ABYSS__.sim.map.guided,
        cargo: window.__ABYSS__.sim.sub.cargo,
        runs: window.__ABYSS__.save.runsCompleted,
        cash: window.__ABYSS__.save.cash
      }));
      assert.equal(restarted.seed, second.seed);
      assert.equal(restarted.guided, false);
      assert.deepEqual(restarted.cargo, []);
      assert.equal(restarted.runs, 1);
      assert.equal(restarted.cash, 80);

      // Abandon requires two clicks; resuming between clicks cancels the confirmation.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      await page.click('#btn-abandon');
      await page.waitForTimeout(150);
      assert.ok((await txt(page, '#btn-abandon-label')).includes('再次点击确认'));
      await page.click('#btn-resume');
      await page.waitForTimeout(220);
      assert.deepEqual(await page.evaluate(() => ({ state: window.__ABYSS__.state, confirm: window.__ABYSS__.app._confirmAbandon })), { state: 'dive', confirm: false });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      await page.click('#btn-abandon');
      await page.waitForTimeout(110);
      await page.click('#btn-abandon');
      await page.waitForTimeout(420);
      const abandoned = await page.evaluate(() => ({
        state: window.__ABYSS__.state,
        sim: window.__ABYSS__.sim,
        pending: window.__ABYSS__.pendingResult,
        runs: window.__ABYSS__.save.runsCompleted,
        cash: window.__ABYSS__.save.cash,
        pauseHidden: document.getElementById('pause-overlay').classList.contains('hidden')
      }));
      assert.equal(abandoned.state, 'menu');
      assert.equal(abandoned.sim, null);
      assert.equal(abandoned.pending, null);
      assert.equal(abandoned.runs, 1);
      assert.equal(abandoned.cash, 80);
      assert.equal(abandoned.pauseHidden, true);
    });

    assertNoErrors(errors);
    await ctx.close();
  });

  // ======================================================================= edge flows
  await suite('Desktop — failure payout, first-run abandon, pagehide auto-settle, debt/upgrade/reset, storage fallback', async () => {
    await step('failure (oxygen): lost loot, zero payout, cash untouched, but archive recorded; DIVE AGAIN opens a random dive', async () => {
      const ctx = await newContext();
      const { page, errors } = await openGame(ctx);
      await page.click('#btn-start');
      await waitForDive(page, 1600);
      const uid = await findItemUid(page, 'gold_watch');
      assert.ok(uid);
      await salvageByMouse(page, uid);
      assert.deepEqual(await page.evaluate(() => window.__ABYSS__.sim.sub.cargo), ['gold_watch']);
      await page.evaluate(() => {
        window.__ABYSS__.sim.sub.oxygen = 2.2;
      });
      await page.waitForSelector('#result-overlay:not(.hidden)', { timeout: 7000 });
      await page.waitForTimeout(950);
      assert.equal(await stateOf(page), 'result');
      assert.equal(await txt(page, '[data-testid=result-title]'), '信号丢失');
      assert.ok((await txt(page, '[data-testid=result-sub]')).includes('氧气耗尽'));
      assert.equal(await page.locator('[data-testid=result-payout]').getAttribute('data-value'), '0');
      assert.equal(await page.locator('[data-testid=result-payout]').textContent(), '+¥0');
      assert.equal(await page.locator('[data-testid=result-cash-after]').getAttribute('data-value'), '1000');
      assert.equal(await page.locator('#result-overlay .loot-row.is-lost').count(), 1);
      assert.equal(await page.locator('#result-overlay .loot-row').getAttribute('data-item'), 'gold_watch');
      assert.ok((await txt(page, '#result-overlay .finance-note')).includes('现金未受影响'));
      assert.equal((await saveOf(page)).cash, 1000);
      assert.equal((await saveOf(page)).runsCompleted, 0);
      await shot(page, '13-result-failure.png');
      await page.click('[data-testid=result-again]');
      await waitForDive(page, 1000);
      const s = await saveOf(page);
      assert.equal(s.cash, 1000);
      assert.equal(s.runsCompleted, 1);
      assert.equal(s.runsExtracted, 0);
      assert.equal(s.runsFailed, 1);
      assert.deepEqual(s.discoveredItems, ['gold_watch']);
      assert.equal(s.legendaryPity, 1);
      assert.equal(s.firstRunDone, true);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.map.guided), false);
      assertNoErrors(errors);
      await ctx.close();
    });

    await step('abandoning the guided first dive keeps firstRunDone=false so the next dive is still guided', async () => {
      const ctx = await newContext();
      const { page, errors } = await openGame(ctx);
      await page.click('#btn-start');
      await waitForDive(page, 1200);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.click('#btn-abandon');
      await page.waitForTimeout(120);
      await page.click('#btn-abandon');
      await page.waitForTimeout(380);
      let s = await saveOf(page);
      assert.equal(await stateOf(page), 'menu');
      assert.equal(s.firstRunDone, false);
      assert.equal(s.runsCompleted, 0);
      assert.equal(s.cash, 1000);
      assert.equal(await txt(page, '#btn-start-title'), '开始打捞');
      // Enter on the unfocused menu must start the dive as well (keyboard-only entry).
      await page.evaluate(() => {
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      });
      await page.keyboard.press('Enter');
      await waitForDive(page, 900);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.map.guided), true);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.map.seed), GUIDED_SEED);
      assertNoErrors(errors);
      await ctx.close();
    });

    await step('closing/reloading on the result screen auto-settles exactly once while mid-dive reload never banks loot', async () => {
      const ctx = await newContext();
      const { page, errors } = await openGame(ctx);
      await page.click('#btn-start');
      await waitForDive(page, 1500);
      // Mid-dive reload first: salvage then reload before extraction.
      const uid1 = await findItemUid(page, 'scrap_metal');
      await salvageByMouse(page, uid1);
      assert.deepEqual(await page.evaluate(() => window.__ABYSS__.sim.sub.cargo), ['scrap_metal']);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__ABYSS__ && window.__ABYSS__.state === 'menu');
      await page.waitForTimeout(700);
      let s = await saveOf(page);
      assert.equal(s.cash, 1000);
      assert.equal(s.runsCompleted, 0);
      assert.deepEqual(s.discoveredItems, []);
      // Now run again, extract, reach result screen, and reload without clicking.
      await page.click('#btn-start');
      await waitForDive(page, 1500);
      const uid2 = await findItemUid(page, 'scrap_metal');
      await salvageByMouse(page, uid2);
      await extractToResult(page);
      assert.equal(await stateOf(page), 'result');
      assert.equal((await saveOf(page)).cash, 1000);
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__ABYSS__ && window.__ABYSS__.state === 'menu');
      await page.waitForTimeout(700);
      s = await saveOf(page);
      assert.equal(s.cash, 1080);
      assert.equal(s.runsCompleted, 1);
      assert.equal(s.runsExtracted, 1);
      assert.equal(s.firstRunDone, true);
      assert.deepEqual(s.discoveredItems, ['scrap_metal']);
      assert.equal(await txt(page, '#menu-cash'), '¥1,080');
      assertNoErrors(errors);
      await ctx.close();
    });

    await step('debt repayment (step + pay off all), upgrading oxygen, then double-confirm reset restores defaults', async () => {
      const ctx = await newContext();
      const { page, errors } = await openGame(ctx, { save: SEEDED_SAVE });
      assert.equal(await txt(page, '#menu-cash'), '¥6,000');
      assert.equal(await txt(page, '#menu-debt-label'), '¥2,500');
      await page.click('#btn-upgrades');
      await page.waitForSelector('#modal:not(.hidden)');
      await page.click('[data-testid=pay-debt-step]');
      await page.waitForTimeout(300);
      let s = await saveOf(page);
      assert.equal(s.cash, 5500);
      assert.equal(s.debt, 2000);
      assert.equal(s.debtCleared, false);
      assert.equal(await txt(page, '[data-testid=modal-cash]'), '¥5,500');
      await page.click('[data-testid=pay-debt-all]');
      await page.waitForTimeout(380);
      s = await saveOf(page);
      assert.equal(s.cash, 3500);
      assert.equal(s.debt, 0);
      assert.equal(s.debtCleared, true);
      assert.ok((await page.locator('.debt-cleared').textContent()).includes('无债一身轻'));
      await shot(page, '14-upgrades-debt-cleared.png');
      // Oxygen Lv.1 -> Lv.2 costs 3000.
      await page.click('[data-testid=buy-oxygen]');
      await page.waitForTimeout(350);
      s = await saveOf(page);
      assert.equal(s.cash, 500);
      assert.equal(s.upgrades.oxygen, 2);
      assert.equal(await page.locator('[data-testid=buy-oxygen]').isDisabled(), true);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      assert.equal(await txt(page, '#menu-cash'), '¥500');
      assert.equal(await txt(page, '#menu-debt-label'), '已结清');
      assert.ok((await page.locator('.ledger-main-label small').textContent()).includes('债务已清零'));

      // Reset save with double confirmation.
      await page.click('#btn-settings');
      await page.waitForSelector('#modal:not(.hidden)');
      await page.click('[data-testid=reset-save]');
      await page.waitForTimeout(160);
      assert.ok((await txt(page, '[data-testid=reset-save]')).includes('再次点击确认'));
      assert.equal((await saveOf(page)).cash, 500, 'first click must not reset yet');
      await page.click('[data-testid=reset-save]');
      await page.waitForTimeout(380);
      s = await saveOf(page);
      assert.equal(s.cash, 1000);
      assert.equal(s.debt, 5000);
      assert.equal(s.debtCleared, false);
      assert.deepEqual(s.upgrades, { oxygen: 0, sonar: 0, arm: 0 });
      assert.equal(s.runsCompleted, 0);
      assert.deepEqual(s.discoveredItems, []);
      assert.equal(s.firstRunDone, false);
      assert.equal(await stateOf(page), 'menu');
      assert.equal(await page.locator('#modal').evaluate((el) => el.classList.contains('hidden')), true);
      assert.equal(await txt(page, '#menu-cash'), '¥1,000');
      assert.equal(await txt(page, '#btn-start-title'), '开始打捞');
      // Reload confirms reset was persisted.
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__ABYSS__ && window.__ABYSS__.state === 'menu');
      await page.waitForTimeout(650);
      s = await saveOf(page);
      assert.equal(s.cash, 1000);
      assert.equal(s.debt, 5000);
      assertNoErrors(errors);
      await ctx.close();
    });

    await step('blocked localStorage degrades to an in-memory save without crashing; gameplay still starts', async () => {
      const ctx = await newContext();
      const { page, errors } = await openGame(ctx, { blockStorage: true });
      const info = await page.evaluate(() => ({ state: window.__ABYSS__.state, storageOk: window.__ABYSS__.app.storageOk, cash: window.__ABYSS__.save.cash }));
      assert.equal(info.state, 'menu');
      assert.equal(info.storageOk, false);
      assert.equal(info.cash, 1000);
      await page.waitForTimeout(700);
      assert.ok((await txt(page, '#toast-stack')).length > 0, 'storage warning toast should appear');
      await page.click('#btn-start');
      await waitForDive(page, 900);
      assert.equal(await stateOf(page), 'dive');
      // The dive still runs against the in-memory save.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.click('#btn-pause-settings');
      await page.waitForSelector('#modal:not(.hidden)');
      assert.equal(await page.locator('.storage-warning').count(), 1);
      assertNoErrors(errors);
      await ctx.close();
    });

    await step('cargo full in the browser: clicking a reachable item is refused, banner shown, hold unchanged', async () => {
      const ctx = await newContext();
      const { page, errors } = await openGame(ctx);
      await page.click('#btn-start');
      await waitForDive(page, 1500);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(250);
      // Reach the full-hold state through the real salvage UI for one item, then fill the remaining seven slots via the debug hook (capacity math is unit-tested).
      const copperUid = await page.evaluate(() => window.__ABYSS__.sim.items.find((i) => i.type === 'copper_coil' && i.known && Math.hypot(i.x - 228, i.y - 640) < 220)?.uid || null);
      assert.ok(copperUid);
      await salvageByMouse(page, copperUid);
      assert.deepEqual(await page.evaluate(() => window.__ABYSS__.sim.sub.cargo), ['copper_coil']);
      await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        sim.sub.cargo = ['copper_coil', 'scrap_metal', 'old_toolbox', 'gold_watch', 'silverware', 'black_box', 'deep_crystal', 'scrap_metal'];
        sim.sub.cargoUsed = 8;
        sim.sub.cargoValue = 120 + 80 + 180 + 900 + 500 + 1800 + 3000 + 80;
      });
      await page.waitForTimeout(220);
      assert.equal(await txt(page, '#hud-cargo-used'), '8 / 8');
      assert.equal(await txt(page, '#hud-cargo-value'), '¥6,660');
      const scrapUid = await page.evaluate(() => window.__ABYSS__.sim.items.find((i) => i.type === 'scrap_metal' && !i.salvaged && i.known)?.uid || null);
      assert.ok(scrapUid);
      await page.evaluate((u) => window.__ABYSS__.teleportNearItem(u, 58), scrapUid);
      await page.waitForTimeout(360);
      const pt = await page.evaluate((u) => window.__ABYSS__.itemScreenPoint(u), scrapUid);
      await page.mouse.move(pt.x, pt.y);
      await page.waitForTimeout(110);
      await page.mouse.click(pt.x, pt.y);
      await page.waitForTimeout(280);
      const info = await page.evaluate((u) => {
        const sim = window.__ABYSS__.sim;
        return {
          cargoLen: sim.sub.cargo.length,
          cargoUsed: sim.sub.cargoUsed,
          salvaging: Boolean(sim.sub.salvaging),
          targetSalvaged: sim.itemsByUid.get(u).salvaged,
          alert: document.getElementById('hud-alert-title').textContent,
          alertActive: document.getElementById('hud-alert').classList.contains('is-active'),
          salvageBlocked: document.getElementById('act-salvage').classList.contains('is-blocked')
        };
      }, scrapUid);
      assert.equal(info.cargoLen, 8);
      assert.equal(info.cargoUsed, 8);
      assert.equal(info.salvaging, false);
      assert.equal(info.targetSalvaged, false);
      assert.ok(info.alert.includes('货舱已满'));
      assert.equal(info.alertActive, true);
      assert.equal(info.salvageBlocked, true);
      assertNoErrors(errors);
      await ctx.close();
    });

  });

  // ======================================================================= touch landscape
  await suite('Touch landscape 844×390 — joystick, action buttons, salvage, return, compact result', async () => {
    const ctx = await newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const { page, errors } = await openGame(ctx);

    await step('enters touch mode, fits the menu on screen and starts the dive with the Start button in view', async () => {
      const info = await page.evaluate(() => {
        const start = document.getElementById('btn-start').getBoundingClientRect();
        const menu = document.getElementById('screen-menu');
        return {
          bodyClass: document.body.className,
          coarse: matchMedia('(pointer: coarse)').matches,
          start: { top: start.top, bottom: start.bottom, left: start.left, right: start.right },
          overflowX: menu.scrollWidth > menu.clientWidth + 1,
          vw: innerWidth,
          vh: innerHeight
        };
      });
      assert.ok(info.coarse);
      assert.ok(info.bodyClass.includes('touch-mode'));
      assert.ok(info.start.top >= 0 && info.start.bottom <= info.vh, 'Start button must be inside the viewport');
      assert.equal(info.overflowX, false);
      await shot(page, '16-touch-menu-landscape.png');
      await page.tap('#btn-start');
      await waitForDive(page, 2050);
      const dive = await page.evaluate(() => {
        const joy = document.getElementById('joystick').getBoundingClientRect();
        const belt = document.getElementById('tool-belt').getBoundingClientRect();
        const promptBox = document.getElementById('hud-prompt').getBoundingClientRect();
        const prompt = document.getElementById('hud-prompt-text').textContent;
        const toolBoxes = [...document.querySelectorAll('#tool-belt .tool:not(.hidden)')].map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
        return {
          state: window.__ABYSS__.state,
          joyDisplay: getComputedStyle(document.getElementById('joystick')).display,
          joyBox: { left: joy.left, top: joy.top, right: joy.right, bottom: joy.bottom },
          belt: { left: belt.left, top: belt.top, right: belt.right, bottom: belt.bottom },
          promptBox: { top: promptBox.top, bottom: promptBox.bottom },
          toolBoxes,
          prompt,
          actionKeysHidden: [...document.querySelectorAll('#hud-actions .act-key')].every((el) => getComputedStyle(el).display === 'none')
        };
      });
      assert.equal(dive.state, 'dive');
      assert.equal(dive.joyDisplay, 'flex');
      assert.ok(dive.joyBox.left >= 0 && dive.joyBox.right <= 844 && dive.joyBox.bottom <= 390);
      assert.ok(dive.belt.left >= 0 && dive.belt.right <= 844 && dive.belt.top >= 0 && dive.belt.bottom <= 390, `tool belt outside landscape viewport: ${JSON.stringify(dive.belt)}`);
      assert.equal(dive.toolBoxes.length, 3);
      assert.ok(dive.toolBoxes.every((b) => b.l >= 0 && b.r <= 844 && b.t >= 0 && b.b <= 390));
      assert.ok(dive.promptBox.bottom <= dive.belt.top + 1, 'prompt must sit above the tool belt in landscape');
      assert.ok(dive.prompt.includes('摇杆'), `touch tutorial should mention joystick, got: ${dive.prompt}`);
      assert.equal(dive.actionKeysHidden, true);
      await shot(page, '17-touch-dive-landscape.png');
    });

    await step('virtual joystick drag moves the submarine and resets on touch end', async () => {
      const b = await page.locator('#joystick').boundingBox();
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const cdp = await ctx.newCDPSession(page);
      const x0 = await page.evaluate(() => window.__ABYSS__.sim.sub.x);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + 34, y: cy, id: 1 }] });
      await page.waitForTimeout(820);
      const mid = await page.evaluate(() => ({ x: window.__ABYSS__.sim.sub.x, active: window.__ABYSS__.app.joy.active, joyX: window.__ABYSS__.app.joy.x, moveMet: window.__ABYSS__.app.tutorial.moveMet }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(140);
      const end = await page.evaluate(() => ({ active: window.__ABYSS__.app.joy.active, joyX: window.__ABYSS__.app.joy.x, transform: document.getElementById('joy-knob').style.transform }));
      assert.ok(mid.x > x0 + 20, `joystick should move sub (${x0.toFixed(1)} -> ${mid.x.toFixed(1)})`);
      assert.equal(mid.active, true);
      assert.ok(mid.joyX > 0.5);
      assert.equal(mid.moveMet, true);
      assert.equal(end.active, false);
      assert.equal(end.joyX, 0);
      assert.equal(end.transform, 'translate(0px, 0px)');
      await cdp.detach();
    });

    let touchUid = null;
    await step('touch buttons trigger sonar, light, boost and arm salvage', async () => {
      await page.tap('#act-sonar');
      await page.waitForTimeout(260);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.stats.sonarUses), 1);
      await page.tap('#act-light');
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.sub.lightOn), false);
      await page.tap('#act-light');
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.sub.lightOn), true);
      await page.tap('#act-boost');
      await page.waitForTimeout(220);
      const boosting = await page.evaluate(() => ({
        boosting: window.__ABYSS__.sim.sub.boosting,
        activeClass: document.getElementById('act-boost').classList.contains('is-active'),
        speed: Math.hypot(window.__ABYSS__.sim.sub.vx, window.__ABYSS__.sim.sub.vy)
      }));
      assert.equal(boosting.boosting, true);
      assert.equal(boosting.activeClass, true);
      assert.ok(boosting.speed > 50);
      // Let the boost finish so the sub does not drift away while parked.
      await page.waitForTimeout(2300);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.sub.boosting), false);
      touchUid = await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        return sim.items.find((i) => i.type === 'copper_coil' && i.known && Math.hypot(i.x - 228, i.y - 640) < 220)?.uid || null;
      });
      assert.ok(touchUid, 'known copper coil near spawn');
      await page.evaluate((u) => window.__ABYSS__.teleportNearItem(u, 58), touchUid);
      await page.waitForTimeout(350);
      await page.tap('#act-salvage');
      await page.waitForTimeout(220);
      assert.ok(await page.evaluate(() => Boolean(window.__ABYSS__.sim.sub.salvaging)), 'ARM should start auto-targeted salvage');
      await page.waitForTimeout(750);
      const info = await page.evaluate(() => ({ cargo: window.__ABYSS__.sim.sub.cargo, value: window.__ABYSS__.sim.sub.cargoValue, hud: document.getElementById('hud-cargo-value').textContent }));
      assert.deepEqual(info.cargo, ['copper_coil']);
      assert.equal(info.value, 120);
      assert.equal(info.hud, '¥120');
    });

    await step('touch RETURN extracts and the compact result buttons stay inside the 844×390 viewport', async () => {
      await page.evaluate(() => {
        const m = window.__ABYSS__.sim.map;
        window.__ABYSS__.teleport(m.spawn.x, m.spawn.y);
      });
      await page.waitForTimeout(220);
      await page.tap('#act-return');
      await page.waitForTimeout(220);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.extracting), true);
      await page.waitForSelector('#result-overlay:not(.hidden)', { timeout: 6500 });
      await page.waitForTimeout(950);
      assert.equal(await txt(page, '[data-testid=result-title]'), '安全返航');
      assert.equal(await page.locator('[data-testid=result-payout]').getAttribute('data-value'), '120');
      const boxes = await page.evaluate(() => {
        const base = document.querySelector('[data-testid=result-base]').getBoundingClientRect();
        const card = document.querySelector('.result-card').getBoundingClientRect();
        const main = document.querySelector('.result-main');
        return { base: { top: base.top, bottom: base.bottom, left: base.left, right: base.right }, cardBottom: card.bottom, cols: getComputedStyle(main).gridTemplateColumns };
      });
      assert.ok(boxes.base.top >= 0 && boxes.base.bottom <= 390 && boxes.base.right <= 844, `result button out of viewport: ${JSON.stringify(boxes)}`);
      assert.ok(boxes.cols.split(' ').length >= 2, 'landscape result should use two columns');
      await shot(page, '18-touch-result.png');
      await page.tap('[data-testid=result-base]');
      await page.waitForTimeout(450);
      const s = await saveOf(page);
      assert.equal(await stateOf(page), 'menu');
      assert.equal(s.cash, 1120);
      assert.equal(s.runsCompleted, 1);
      assert.equal(s.firstRunDone, true);
      assert.deepEqual(s.discoveredItems, ['copper_coil']);
    });

    assertNoErrors(errors);
    await ctx.close();
  });

  // ======================================================================= touch portrait
  await suite('Touch portrait 390×844 — usable menu, rotate hint in dive, controls inside viewport', async () => {
    const ctx = await newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const { page, errors } = await openGame(ctx);

    await step('portrait menu has no horizontal overflow and Start is fully visible', async () => {
      const info = await page.evaluate(() => {
        const start = document.getElementById('btn-start').getBoundingClientRect();
        const menu = document.getElementById('screen-menu');
        return {
          cls: document.body.className,
          start: { left: start.left, top: start.top, right: start.right, bottom: start.bottom },
          overflowX: menu.scrollWidth > menu.clientWidth + 1,
          appOverflow: document.getElementById('app').scrollWidth > innerWidth + 1,
          vw: innerWidth,
          vh: innerHeight
        };
      });
      assert.ok(info.cls.includes('touch-mode'));
      assert.ok(info.cls.includes('is-portrait'));
      assert.equal(info.overflowX, false);
      assert.equal(info.appOverflow, false);
      assert.ok(info.start.left >= 0 && info.start.right <= info.vw && info.start.bottom <= info.vh, 'Start button must fit in portrait viewport');
      await shot(page, '19-mobile-menu-portrait.png');
    });

    await step('portrait dive shows rotate-to-landscape hint while joystick and action buttons stay tappable', async () => {
      await page.tap('#btn-start');
      await waitForDive(page, 2150);
      const info = await page.evaluate(() => {
        const box = (id) => {
          const r = document.getElementById(id).getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
        };
        const hint = document.getElementById('rotate-hint');
        const cs = getComputedStyle(hint);
        return {
          state: window.__ABYSS__.state,
          hintDisplay: cs.display,
          hintText: hint.textContent.trim(),
          joy: box('joystick'),
          salvage: box('act-salvage'),
          ret: box('act-return'),
          prompt: box('hud-prompt'),
          belt: box('tool-belt'),
          toolOxygen: box('tool-oxygen'),
          toolDecoy: box('tool-decoy'),
          vw: innerWidth,
          vh: innerHeight
        };
      });
      assert.equal(info.state, 'dive');
      assert.notEqual(info.hintDisplay, 'none');
      assert.ok(info.hintText.includes('横屏'));
      for (const key of ['joy', 'salvage', 'ret', 'prompt', 'belt', 'toolOxygen', 'toolDecoy']) {
        const b = info[key];
        assert.ok(b.left >= -1 && b.right <= info.vw + 1 && b.bottom <= info.vh + 1, `${key} outside portrait viewport: ${JSON.stringify(b)}`);
      }
      // Prompt must sit above the tool belt, which itself sits above the joystick/action cluster.
      assert.ok(info.prompt.bottom <= info.belt.top + 1, 'prompt should sit above the tool belt in portrait');
      assert.ok(info.belt.bottom <= Math.min(info.joy.top, info.salvage.top) + 1, 'tool belt should sit above the bottom controls');
      await page.tap('#act-light');
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.sub.lightOn), false);
      await shot(page, '20-mobile-dive-portrait.png');
      assertNoErrors(errors);
    });

    await ctx.close();
  });

  // ======================================================================= visual tour
  await suite('Visual tour 1280×720 — wreck sonar, relic discovery, lights off, anglerfish chase, pause', async () => {
    const ctx = await newContext();
    const { page, errors } = await openGame(ctx);
    await page.click('#btn-start');
    await waitForDive(page, 1650);
    // Hide the tutorial checklist for cleaner feature screenshots (it is covered in the main suite).
    await page.click('[data-action=skip-tutorial]');
    await page.waitForTimeout(200);

    await step('wreck area with active sonar waves and contact brackets', async () => {
      await page.evaluate(() => window.__ABYSS__.teleport(760, 590));
      await page.waitForTimeout(500);
      const aim = await worldToClient(page, 690, 480);
      await page.mouse.move(aim.x, aim.y);
      await page.waitForTimeout(220);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(430);
      const targeting = await page.evaluate(() => ({
        knownItems: window.__ABYSS__.sim.items.filter((i) => i.known).length,
        pings: window.__ABYSS__.sim.effects.structurePings.length,
        waves: window.__ABYSS__.sim.effects.sonarWaves.length
      }));
      assert.ok(targeting.knownItems >= 4);
      assert.ok(targeting.pings >= 1);
      await shot(page, '08-wreck-sonar.png');
    });

    await step('unknown relic discovery produces purple alert and sonar contact', async () => {
      const relicUid = await page.evaluate(() => window.__ABYSS__.sim.items.find((i) => i.type === 'ancient_relic').uid);
      await page.evaluate((u) => window.__ABYSS__.teleportNearItem(u, 155), relicUid);
      await page.waitForTimeout(450);
      const aim = await page.evaluate((u) => window.__ABYSS__.itemScreenPoint(u), relicUid);
      await page.mouse.move(aim.x, aim.y);
      await page.waitForTimeout(300);
      // Wait for sonar cooldown from the previous step, then fire and aim at the ruin.
      await page.waitForTimeout(650);
      await page.keyboard.press('KeyE');
      await page.waitForTimeout(520);
      const info = await page.evaluate(() => ({
        relicKnown: window.__ABYSS__.sim.items.find((i) => i.type === 'ancient_relic').known,
        alert: document.getElementById('hud-alert-title').textContent,
        tone: document.getElementById('hud-alert').className
      }));
      assert.equal(info.relicKnown, true);
      assert.ok(info.alert.includes('未知遗物'));
      assert.ok(info.tone.includes('tone-legendary'));
      await shot(page, '09-relic.png');
    });

    await step('lights off removes the searchlight cone and cools the scene', async () => {
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(450);
      assert.equal(await page.evaluate(() => window.__ABYSS__.sim.sub.lightOn), false);
      assert.equal(await page.locator('#act-light').evaluate((el) => el.classList.contains('is-off')), true);
      await shot(page, '10-lights-off.png');
      await page.keyboard.press('KeyF');
      await page.waitForTimeout(250);
    });

    await step('anglerfish chase: alert banner, red edge, state icon and warning copy', async () => {
      await page.evaluate(() => {
        const a = window.__ABYSS__;
        const cr = a.sim.creatures[0];
        a.teleport(cr.x - 130, cr.y);
      });
      await page.waitForTimeout(2100);
      const info = await page.evaluate(() => ({
        fish: window.__ABYSS__.sim.creatures[0].state,
        alert: document.getElementById('hud-alert-title').textContent,
        alertClass: document.getElementById('hud-alert').className,
        prompt: document.getElementById('hud-prompt-text').textContent,
        promptClass: document.getElementById('hud-prompt').className,
        hull: window.__ABYSS__.sim.sub.hull
      }));
      assert.equal(info.fish, 'chase');
      assert.ok(info.alert.includes('鮟鱇鱼'));
      assert.ok(info.alertClass.includes('tone-danger'));
      assert.ok(info.promptClass.includes('is-danger'));
      assert.ok(info.hull <= 75, 'anglerfish should have bitten at least once');
      await shot(page, '11-anglerfish-chase.png');
    });

    await step('pause overlay is captured while the chase is frozen', async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      assert.equal(await stateOf(page), 'paused');
      await shot(page, '12-pause.png');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      assert.equal(await stateOf(page), 'dive');
      assertNoErrors(errors);
      await ctx.close();
    });
  });

    // ======================================================================= expansion
  await suite('Expansion — 3 biomes, 3 creatures, tools, supply stations & cinematic toggle', async () => {
    const ctx = await newContext();
    const { page, errors } = await openGame(ctx, { save: EXPANSION_SAVE });

    await step('biome picker is unlocked after first run; settings exposes the cinematic effects toggle', async () => {
      assert.equal(await page.locator('.biome-chip').count(), 3);
      assert.equal(await page.locator('.biome-chip:disabled').count(), 0);
      await page.click('#btn-settings');
      await page.waitForSelector('#modal:not(.hidden)');
      const labels = await page.locator('.setting-info strong').allTextContents();
      assert.ok(labels.includes('电影化特效'));
      assert.equal(await page.locator('[data-testid=toggle-cinematicFx]').getAttribute('aria-checked'), 'true');
      await page.click('[data-testid=toggle-cinematicFx]');
      await page.waitForTimeout(200);
      let st = await page.evaluate(() => ({ save: window.__ABYSS__.save.settings.cinematicFx, r: window.__ABYSS__.app.renderer.cinematicFx, m: window.__ABYSS__.app.menuRenderer.cinematicFx }));
      assert.deepEqual(st, { save: false, r: false, m: false });
      await page.click('[data-testid=toggle-cinematicFx]');
      await page.waitForTimeout(200);
      st = await page.evaluate(() => ({ save: window.__ABYSS__.save.settings.cinematicFx, r: window.__ABYSS__.app.renderer.cinematicFx, m: window.__ABYSS__.app.menuRenderer.cinematicFx }));
      assert.deepEqual(st, { save: true, r: true, m: true });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
    });

    await step('selecting Kelp Labyrinth persists across reload; supply rack sells tools with stock caps', async () => {
      await page.click('[data-testid=biome-kelp_labyrinth]');
      await page.waitForTimeout(280);
      let info = await page.evaluate(() => ({ sel: window.__ABYSS__.save.selectedBiome, active: document.querySelector('.biome-chip.is-active')?.dataset.biome, sector: document.getElementById('menu-sector-name').textContent }));
      assert.deepEqual(info, { sel: 'kelp_labyrinth', active: 'kelp_labyrinth', sector: '藻冢迷宫' });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__ABYSS__ && window.__ABYSS__.state === 'menu');
      await page.waitForTimeout(800);
      info = await page.evaluate(() => ({ sel: window.__ABYSS__.save.selectedBiome, active: document.querySelector('.biome-chip.is-active')?.dataset.biome }));
      assert.deepEqual(info, { sel: 'kelp_labyrinth', active: 'kelp_labyrinth' });

      await page.click('#btn-upgrades');
      await page.waitForSelector('#modal:not(.hidden)');
      await page.waitForTimeout(420);
      assert.equal(await page.locator('.supply-card').count(), 3);
      await shot(page, '28-upgrades-supply-rack.png');
      await page.click('[data-testid=buy-tool-oxygen_canister]');
      await page.waitForTimeout(240);
      await page.click('[data-testid=buy-tool-repair_kit]');
      await page.waitForTimeout(240);
      await page.click('[data-testid=buy-tool-decoy_beacon]');
      await page.waitForTimeout(300);
      const s = await saveOf(page);
      assert.equal(s.cash, 1630);
      assert.deepEqual(s.tools, { oxygen_canister: 1, repair_kit: 1, decoy_beacon: 1 });
      assert.equal(await txt(page, '[data-testid=modal-cash]'), '¥1,630');
      assert.ok((await page.locator('[data-tool-card=decoy_beacon] .supply-stock').textContent()).includes('1/3'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(240);
    });

    await step('Kelp Labyrinth dive uses the emerald biome, 4 jellies, starter tools and the cinematic renderer', async () => {
      await page.click('#btn-start');
      await waitForDive(page, 2000);
      await page.mouse.move(820, 330);
      await page.waitForTimeout(260);
      const info = await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        return {
          state: window.__ABYSS__.state,
          biome: sim.map.biome,
          primary: sim.creatures[0].type,
          jellies: sim.creatures.filter((c) => c.type === 'jelly').length,
          stations: sim.stations.length,
          tools: sim.tools,
          cinematic: window.__ABYSS__.app.renderer.cinematicFx,
          tutorialHidden: document.getElementById('tutorial-panel').classList.contains('hidden'),
          toolButtons: [...document.querySelectorAll('#tool-belt .tool')].filter((b) => !b.classList.contains('hidden')).length
        };
      });
      assert.equal(info.state, 'dive');
      assert.equal(info.biome, 'kelp_labyrinth');
      assert.equal(info.primary, 'anglerfish');
      assert.equal(info.jellies, 4);
      assert.equal(info.stations, 2);
      assert.deepEqual(info.tools, { oxygen_canister: 1, repair_kit: 1, decoy_beacon: 1 });
      assert.equal(info.cinematic, true);
      assert.equal(info.toolButtons, 3, '3 tools visible (supply hidden until near a station)');
      await shot(page, '22-kelp-start.png');
    });

    await step('electric jelly telegraphs 0.9s, discharges for 15 hull damage and updates the alert banner', async () => {
      // Park one jelly in the hazard-free anchorage basin so only its discharge can hurt the sub.
      const parked = await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        const app = window.__ABYSS__.app;
        const j = sim.creatures.find((c) => c.type === 'jelly');
        j.homeX = 300; j.homeY = 640; j.x = 300; j.y = 640; j.driftRadius = 6; j.state = 'idle'; j.cooldown = 0;
        sim.sub.x = 376; sim.sub.y = 640; sim.sub.vx = 0; sim.sub.vy = 0; sim.sub.lightOn = true; sim.sub.hull = 100; sim.sub.invuln = 0;
        app.renderer.snapCamera();
        return { x: j.x, y: j.y };
      });
      assert.ok(parked);
      await page.waitForFunction(() => window.__ABYSS__.sim.creatures.some((c) => c.type === 'jelly' && c.state === 'charging'), { timeout: 1600 });
      await page.waitForTimeout(140);
      const charging = await page.evaluate(() => ({ alert: document.getElementById('hud-alert-title').textContent, cls: document.getElementById('hud-alert').className }));
      assert.ok(charging.alert.includes('电光水母'));
      await shot(page, '23-kelp-jelly-charge.png');
      await page.waitForFunction(() => window.__ABYSS__.sim.stats.jellyShocks >= 1, { timeout: 2600 });
      await page.waitForTimeout(140);
      const hit = await page.evaluate(() => ({
        hull: window.__ABYSS__.sim.sub.hull,
        shocks: window.__ABYSS__.sim.stats.jellyShocks,
        alert: document.getElementById('hud-alert-title').textContent,
        cooldown: window.__ABYSS__.sim.creatures.filter((c) => c.type === 'jelly').some((c) => c.state === 'cooldown')
      }));
      assert.equal(hit.hull, 85);
      assert.equal(hit.shocks, 1);
      assert.ok(hit.alert.includes('电光水母放电'));
      assert.equal(hit.cooldown, true);
    });

    await step('keys 1/2/3 trigger carry-in tools; empty stock is refused without consuming anything', async () => {
      await page.evaluate(() => {
        const sim = window.__ABYSS__.sim;
        sim.sub.oxygen = 100;
        sim.sub.hull = 50;
      });
      await page.keyboard.press('Digit1');
      await page.waitForTimeout(160);
      let info = await page.evaluate(() => ({ o2: window.__ABYSS__.sim.sub.oxygen, tools: window.__ABYSS__.sim.tools, alert: document.getElementById('hud-alert-title').textContent }));
      assert.ok(info.o2 > 145 && info.o2 <= 152, `oxygen should rise by ~50, got ${info.o2}`);
      assert.equal(info.tools.oxygen_canister, 0);
      assert.ok(info.alert.includes('应急氧气罐'));
      await page.keyboard.press('Digit2');
      await page.waitForTimeout(160);
      info = await page.evaluate(() => ({ hull: window.__ABYSS__.sim.sub.hull, tools: window.__ABYSS__.sim.tools, alert: document.getElementById('hud-alert-title').textContent }));
      assert.equal(info.hull, 85);
      assert.equal(info.tools.repair_kit, 0);
      assert.ok(info.alert.includes('维修工具箱'));
      await page.keyboard.press('Digit3');
      await page.waitForTimeout(240);
      info = await page.evaluate(() => ({
        decoys: window.__ABYSS__.sim.decoys.length,
        tools: window.__ABYSS__.sim.tools,
        alert: document.getElementById('hud-alert-title').textContent,
        alertCls: document.getElementById('hud-alert').className,
        decoyActive: document.getElementById('tool-decoy').classList.contains('is-active'),
        oxygenEmpty: document.getElementById('tool-oxygen').classList.contains('is-empty')
      }));
      assert.equal(info.decoys, 1);
      assert.equal(info.tools.decoy_beacon, 0);
      assert.ok(info.alert.includes('声呐诱饵'));
      assert.ok(info.alertCls.includes('tone-legendary'));
      assert.equal(info.decoyActive, true);
      assert.equal(info.oxygenEmpty, true);
      await shot(page, '24-kelp-tools-decoy.png');
      // Refusals: keyboard and empty button.
      await page.keyboard.press('Digit1');
      await page.waitForTimeout(150);
      assert.ok((await txt(page, '#hud-alert-title')).includes('库存为 0'));
      await page.click('#tool-repair');
      await page.waitForTimeout(150);
      info = await page.evaluate(() => ({ tools: window.__ABYSS__.sim.tools, decoys: window.__ABYSS__.sim.decoys.length, alert: document.getElementById('hud-alert-title').textContent, decoyActive: document.getElementById('tool-decoy').classList.contains('is-active') }));
      assert.deepEqual(info.tools, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 0 });
      assert.equal(info.decoys, 1);
      assert.ok(info.alert.includes('库存为 0'));
    });

    await step('supply station: G prompt, one-shot hull/O2/decoy recovery with caps, spent station hides prompt', async () => {
      await page.evaluate(() => {
        window.__ABYSS__.app.timedAlert = null;
      });
      const st = await page.evaluate(() => window.__ABYSS__.teleportStation(0));
      assert.ok(st);
      await page.waitForTimeout(450);
      let info = await page.evaluate(() => ({
        key: document.getElementById('hud-prompt-key').textContent,
        prompt: document.getElementById('hud-prompt-text').textContent,
        supplyHidden: document.getElementById('tool-supply').classList.contains('hidden'),
        hull: window.__ABYSS__.sim.sub.hull,
        oxygen: window.__ABYSS__.sim.sub.oxygen
      }));
      assert.equal(info.key, 'G');
      assert.ok(info.prompt.includes('补给'));
      assert.equal(info.supplyHidden, false);
      await shot(page, '25-kelp-supply-station.png');
      const before = { hull: info.hull, oxygen: info.oxygen };
      await page.keyboard.press('KeyG');
      await page.waitForTimeout(280);
      info = await page.evaluate(() => ({
        hull: window.__ABYSS__.sim.sub.hull,
        oxygen: window.__ABYSS__.sim.sub.oxygen,
        decoy: window.__ABYSS__.sim.tools.decoy_beacon,
        supplies: window.__ABYSS__.sim.stats.suppliesUsed,
        alert: document.getElementById('hud-alert-title').textContent,
        supplyHidden: document.getElementById('tool-supply').classList.contains('hidden'),
        prompt: document.getElementById('hud-prompt-text').textContent,
        stationUsed: window.__ABYSS__.sim.stations[0].used
      }));
      assert.equal(info.hull, 100, 'hull should cap at 100');
      assert.ok(info.oxygen > before.oxygen + 30, `oxygen should gain up to +45 (${before.oxygen} -> ${info.oxygen})`);
      assert.equal(info.decoy, 1);
      assert.equal(info.supplies, 1);
      assert.ok(info.alert.includes('补给完成'));
      assert.equal(info.supplyHidden, true);
      assert.equal(info.stationUsed, true);
      assert.ok(!info.prompt.includes('补给'));
      await shot(page, '26-kelp-supplied.png');
      await page.keyboard.press('KeyG');
      await page.waitForTimeout(200);
      info = await page.evaluate(() => ({ supplies: window.__ABYSS__.sim.stats.suppliesUsed, hull: window.__ABYSS__.sim.sub.hull, decoy: window.__ABYSS__.sim.tools.decoy_beacon }));
      assert.deepEqual(info, { supplies: 1, hull: 100, decoy: 1 });
    });

    await step('settlement writes back remaining tools, counts tools/supplies and records the biome', async () => {
      await extractToResult(page);
      assert.equal(await stateOf(page), 'result');
      assert.equal(await txt(page, '[data-testid=result-title]'), '安全返航');
      assert.equal(await page.locator('.result-stats > div').count(), 8);
      assert.ok((await txt(page, '.result-seed')).includes('藻冢迷宫'));
      const statsText = await txt(page, '[data-testid=result-stats]');
      assert.ok(statsText.includes('补给站'));
      assert.ok(statsText.includes('工具使用'));
      assert.equal((await saveOf(page)).cash, 1630, 'pending haul must not be banked before leaving the result');
      await page.click('[data-testid=result-base]');
      await page.waitForTimeout(480);
      const s = await saveOf(page);
      assert.equal(s.cash, 1630);
      assert.deepEqual(s.tools, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 1 });
      assert.equal(s.stats.totalToolsUsed, 3);
      assert.equal(s.stats.totalSuppliesUsed, 1);
      assert.equal(s.selectedBiome, 'kelp_labyrinth');
      assert.equal(await stateOf(page), 'menu');
    });

    await step('Crystal Abyss: ruin warden is the primary predator, with 2 jellies and its own chase alert', async () => {
      await page.click('[data-testid=biome-crystal_abyss]');
      await page.waitForTimeout(260);
      await page.click('#btn-start');
      await waitForDive(page, 1950);
      await page.mouse.move(820, 330);
      const info = await page.evaluate(() => ({
        biome: window.__ABYSS__.sim.map.biome,
        primary: window.__ABYSS__.sim.creatures[0].type,
        jellies: window.__ABYSS__.sim.creatures.filter((c) => c.type === 'jelly').length,
        stations: window.__ABYSS__.sim.stations.length,
        tools: window.__ABYSS__.sim.tools
      }));
      assert.equal(info.biome, 'crystal_abyss');
      assert.equal(info.primary, 'warden');
      assert.equal(info.jellies, 2);
      assert.equal(info.stations, 2);
      assert.deepEqual(info.tools, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 1 });
      const parked = await page.evaluate(() => window.__ABYSS__.teleportNearCreature(214, 8));
      assert.ok(parked && parked.type === 'warden');
      await page.waitForFunction(() => window.__ABYSS__.sim.creatures[0].state === 'chase', { timeout: 2500 });
      await page.waitForTimeout(520);
      const chase = await page.evaluate(() => ({
        state: window.__ABYSS__.sim.creatures[0].state,
        alert: document.getElementById('hud-alert-title').textContent,
        promptCls: document.getElementById('hud-prompt').className,
        hull: window.__ABYSS__.sim.sub.hull
      }));
      assert.equal(chase.state, 'chase');
      assert.ok(chase.alert.includes('遗迹守卫'));
      assert.ok(chase.promptCls.includes('is-danger'));
      // Capture the warden clearly chasing before the bite lands.
      await shot(page, '27-crystal-warden.png');
      await page.waitForFunction(() => window.__ABYSS__.sim.sub.hull <= 70, { timeout: 3500 });
      await page.waitForTimeout(150);
      assert.ok((await page.evaluate(() => window.__ABYSS__.sim.sub.hull)) <= 70, 'warden bite should deal 30');
      assertNoErrors(errors);
      await ctx.close();
    });
  });

// ======================================================================= network integrity
  await suite('Network & resource integrity', async () => {
    await step('all requests are same-origin static assets; no external CDNs/fonts/audio and no failed requests', async () => {
      const external = allRequests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
      assert.deepEqual(external, [], `unexpected external requests: ${JSON.stringify(external)}`);
      const failed = allFailedRequests.filter((u) => !u.startsWith('data:'));
      assert.deepEqual(failed, [], `failed requests: ${JSON.stringify(failed)}`);
      const paths = allRequests.filter((u) => u.startsWith(BASE)).map((u) => new URL(u).pathname);
      for (const required of ['/', '/styles/main.css', '/src/main.js', '/src/core/audio.js', '/src/game/renderer.js', '/src/ui/menuScene.js']) {
        assert.ok(paths.includes(required), `expected request for ${required}`);
      }
      assert.ok(allRequests.every((u) => !/\.(mp3|wav|ogg|m4a|woff2?|ttf)(\?|$)/i.test(u)), 'no external audio or font files should be requested');
      console.log(`    requests: ${allRequests.length} all same-origin; external: 0; failed: 0`);
    });
  });

  console.log(`\nE2E PASSED — ${suiteCount} suites, ${stepCount} steps, ${allRequests.length} same-origin requests, 0 external requests, 0 failed requests.`);
  console.log(`Screenshots saved in ${SHOTS}`);
  await sleep(50);
} catch (err) {
  console.error('\nE2E FAILED:', err && err.stack ? err.stack : err);
  process.exitCode = 1;
} finally {
  for (const ctx of contexts) {
    try {
      await ctx.close();
    } catch {
      /* ignore */
    }
  }
  await browser.close();
  await new Promise((res) => server.close(res));
}
