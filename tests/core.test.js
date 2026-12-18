import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_IDS, cargoUsed, cargoValue } from '../src/core/items.js';
import { UPGRADES, getSubStats, buyUpgrade, canBuyUpgrade, upgradeCost, payDebt } from '../src/core/upgrades.js';
import { createDefaultSave, normalizeSave, SaveManager, SAVE_KEY } from '../src/core/save.js';
import { RNG } from '../src/core/rng.js';
import { i18n, t, setLanguage } from '../src/core/i18n.js';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

test('GDD §3.2: ten items with exact rarities, values and cargo sizes', () => {
  const expected = {
    scrap_metal: ['common', 80, 1],
    copper_coil: ['common', 120, 1],
    old_toolbox: ['common', 180, 1],
    wreck_crate: ['fine', 350, 2],
    silverware: ['fine', 500, 1],
    gold_watch: ['rare', 900, 1],
    ancient_statue: ['rare', 1400, 2],
    black_box: ['rare', 1800, 1],
    deep_crystal: ['epic', 3000, 1],
    ancient_relic: ['legendary', 6000, 1]
  };
  assert.equal(ITEM_IDS.length, 10);
  for (const [id, [rarity, value, size]] of Object.entries(expected)) {
    assert.equal(ITEMS[id].rarity, rarity, id);
    assert.equal(ITEMS[id].value, value, id);
    assert.equal(ITEMS[id].size, size, id);
    assert.ok(ITEMS[id].name.zh && ITEMS[id].name.en);
    assert.ok(ITEMS[id].desc.zh && ITEMS[id].desc.en);
  }
  assert.equal(cargoUsed(['wreck_crate', 'gold_watch', 'ancient_statue', 'scrap_metal']), 6);
  assert.equal(cargoValue(['gold_watch', 'black_box', 'deep_crystal']), 5700);
});

test('GDD §3.4: three upgrades with locked values and costs', () => {
  assert.deepEqual(UPGRADES.oxygen.values, [240, 300, 360]);
  assert.deepEqual(UPGRADES.oxygen.costs, [1200, 3000]);
  assert.deepEqual(UPGRADES.sonar.values, [320, 420, 540]);
  assert.deepEqual(UPGRADES.sonar.costs, [1000, 2500]);
  assert.deepEqual(UPGRADES.arm.values, [85, 120, 160]);
  assert.deepEqual(UPGRADES.arm.costs, [1500, 3000]);

  const base = getSubStats({ oxygen: 0, sonar: 0, arm: 0 });
  assert.equal(base.maxOxygen, 240);
  assert.equal(base.sonarRange, 320);
  assert.equal(base.armRange, 85);
  assert.equal(base.cargoCapacity, 8);
  assert.equal(base.maxSpeed, 190);

  const max = getSubStats({ oxygen: 2, sonar: 2, arm: 2 });
  assert.equal(max.maxOxygen, 360);
  assert.equal(max.sonarRange, 540);
  assert.equal(max.armRange, 160);
});

test('upgrade purchases mutate cash and respect poor / maxed states', () => {
  const save = createDefaultSave();
  assert.equal(canBuyUpgrade(save, 'oxygen'), false);
  assert.equal(buyUpgrade(save, 'oxygen').reason, 'poor');
  save.cash = 1000;
  const r1 = buyUpgrade(save, 'sonar');
  assert.equal(r1.ok, true);
  assert.equal(save.cash, 0);
  assert.equal(save.upgrades.sonar, 1);
  save.cash = 2500;
  assert.equal(buyUpgrade(save, 'sonar').ok, true);
  assert.equal(save.cash, 0);
  assert.equal(save.upgrades.sonar, 2);
  save.cash = 99999;
  const maxed = buyUpgrade(save, 'sonar');
  assert.equal(maxed.ok, false);
  assert.equal(maxed.reason, 'maxed');
  assert.equal(upgradeCost('sonar', 2), null);
  assert.equal(save.cash, 99999);
});

test('debt repayment is optional, incremental and cannot overdraw', () => {
  const save = createDefaultSave();
  save.cash = 1000;
  const r = payDebt(save);
  assert.equal(r.ok, true);
  assert.equal(r.paid, 500);
  assert.equal(save.cash, 500);
  assert.equal(save.debt, 4500);
  save.cash = 100;
  assert.equal(payDebt(save).reason, 'poor');
  save.cash = 4500;
  const done = payDebt(save, 100000);
  assert.equal(done.ok, true);
  assert.equal(save.debt, 0);
  assert.equal(save.cash, 0);
  assert.equal(save.debtCleared, true);
  assert.equal(payDebt(save).reason, 'cleared');
});

test('default save matches GDD starting values', () => {
  const save = createDefaultSave();
  assert.equal(save.cash, 1000);
  assert.equal(save.debt, 5000);
  assert.deepEqual(save.upgrades, { oxygen: 0, sonar: 0, arm: 0 });
  assert.deepEqual(save.discoveredItems, []);
  assert.equal(save.runsCompleted, 0);
  assert.equal(save.firstRunDone, false);
});

test('normalizeSave sanitises malformed and partial saves', () => {
  const normalized = normalizeSave({
    cash: -50,
    debt: 'abc',
    upgrades: { oxygen: 99, sonar: -2, arm: '1' },
    discoveredItems: ['gold_watch', 'not_an_item', 'gold_watch'],
    discoveryCounts: { gold_watch: 3, deep_crystal: 2, fake: 7 },
    runsCompleted: 3,
    runsExtracted: 5,
    runsFailed: 9,
    settings: { language: 'fr', sfx: false }
  });
  assert.equal(normalized.cash, 0);
  assert.equal(normalized.debt, 5000);
  assert.deepEqual(normalized.upgrades, { oxygen: 2, sonar: 0, arm: 1 });
  assert.deepEqual(normalized.discoveredItems.sort(), ['deep_crystal', 'gold_watch']);
  assert.equal(normalized.discoveryCounts.deep_crystal, 2);
  assert.equal(normalized.discoveryCounts.gold_watch, 3);
  assert.equal(normalized.discoveryCounts.fake, undefined);
  assert.equal(normalized.runsExtracted, 3);
  assert.equal(normalized.runsFailed, 0);
  assert.equal(normalized.settings.language, 'zh');
  assert.equal(normalized.settings.sfx, false);
  assert.deepEqual(normalizeSave(null), createDefaultSave());
  assert.deepEqual(normalizeSave('garbage'), createDefaultSave());
});

test('SaveManager persists, survives reload, handles corruption and reset', () => {
  const storage = new MemoryStorage();
  const manager = new SaveManager(storage);
  const save = manager.load();
  assert.equal(save.cash, 1000);
  save.cash = 4321;
  save.upgrades.oxygen = 2;
  save.discoveredItems = ['gold_watch'];
  assert.equal(manager.save(save), true);

  const reloaded = new SaveManager(storage).load();
  assert.equal(reloaded.cash, 4321);
  assert.equal(reloaded.upgrades.oxygen, 2);
  assert.deepEqual(reloaded.discoveredItems, ['gold_watch']);

  storage.setItem(SAVE_KEY, '{broken json');
  const recovered = new SaveManager(storage).load();
  assert.equal(recovered.cash, 1000);
  assert.equal(storage.getItem(`${SAVE_KEY}_corrupt_backup`), '{broken json');

  const reset = manager.reset();
  assert.equal(reset.cash, 1000);
  assert.equal(manager.load().cash, 1000);
});

test('SaveManager works without storage (private mode fallback)', () => {
  const manager = new SaveManager(undefined);
  manager.storage = null;
  const save = manager.load();
  save.cash = 777;
  assert.equal(manager.save(save), false);
  assert.equal(manager.export().cash, 777);
});

test('RNG is deterministic per seed and streams differ', () => {
  const a = new RNG('seed-1');
  const b = new RNG('seed-1');
  const c = new RNG('seed-2');
  const seqA = Array.from({ length: 8 }, () => a.next());
  const seqB = Array.from({ length: 8 }, () => b.next());
  const seqC = Array.from({ length: 8 }, () => c.next());
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
});

test('i18n has matching zh/en keys and switches language', () => {
  const zhKeys = Object.keys(i18n.zh).sort();
  const enKeys = Object.keys(i18n.en).sort();
  assert.deepEqual(zhKeys, enKeys);
  setLanguage('en');
  assert.equal(t('menu.start'), 'START DIVE');
  setLanguage('zh');
  assert.equal(t('menu.start'), '开始打捞');
  assert.equal(t('missing.key', {}, 'fallback'), 'fallback');
});
