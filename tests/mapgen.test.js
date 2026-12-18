import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, analyzeConnectivity, zoneForPoint } from '../src/game/mapgen.js';
import { WORLD, SUB_BASE, CREATURE, GUIDED_SEED } from '../src/core/config.js';
import { ITEMS } from '../src/core/items.js';

const GUIDED = () => generateMap(GUIDED_SEED, { guided: true });

test('map uses the GDD 64×40 grid at 32px per tile', () => {
  const map = GUIDED();
  assert.equal(map.cols, 64);
  assert.equal(map.rows, 40);
  assert.equal(map.tile, 32);
  assert.equal(map.width, 2048);
  assert.equal(map.height, 1280);
  assert.equal(map.width, WORLD.width);
});

test('guided map is deterministic and always connectivity-valid', () => {
  const a = GUIDED();
  const b = GUIDED();
  assert.equal(a.seed, GUIDED_SEED);
  assert.equal(a.guided, true);
  assert.equal(a.connectivity.ok, true);
  assert.deepEqual(a.connectivity.unreachableLoot, []);
  assert.deepEqual(a.loot.map((l) => [l.type, l.x, l.y]), b.loot.map((l) => [l.type, l.x, l.y]));
  assert.deepEqual(a.rocks.map((r) => [r.kind, r.x, r.y, r.r]), b.rocks.map((r) => [r.kind, r.x, r.y, r.r]));
});

test('guided map delivers the scripted first-dive beats', () => {
  const map = GUIDED();
  const types = map.loot.map((l) => l.type);
  assert.equal(map.loot.length, 17);
  assert.ok(map.legendaryLootUid, 'guided map guarantees the unknown relic');
  assert.equal(map.loot.find((l) => l.uid === map.legendaryLootUid).type, 'ancient_relic');
  assert.equal(map.loot.filter((l) => l.origin === 'wreck1').length, 4);
  assert.ok(map.loot.some((l) => l.origin === 'wreck1' && l.type === 'gold_watch'));
  assert.ok(map.loot.some((l) => l.origin === 'wreck2' && l.type === 'wreck_crate'));
  assert.ok(map.loot.some((l) => l.origin === 'wreck2' && l.type === 'ancient_statue'));
  assert.ok(map.loot.some((l) => l.origin === 'wreck2' && l.type === 'black_box'));
  assert.ok(map.loot.some((l) => l.origin === 'ruin' && l.type === 'deep_crystal'));
  assert.ok(map.loot.some((l) => l.origin === 'danger' && l.type === 'deep_crystal'));
  assert.equal(map.creature.waypoints.length, 5);
  assert.equal(map.wrecks.length, 2);
  assert.equal(map.ruins.length, 1);
  assert.equal(map.wrecks[0].name, 'SS MERCURY');
  for (const id of ['scrap_metal', 'copper_coil', 'old_toolbox']) {
    assert.ok(types.includes(id), `starter trail should include ${id}`);
  }
  // Loot near spawn exists so the first sonar press is rewarding.
  const startPings = map.loot.filter((l) => Math.hypot(l.x - map.spawn.x, l.y - map.spawn.y) <= 320);
  assert.ok(startPings.length >= 3);
});

test("guided map: first wreck comes before the danger zone and the ruin lies beyond it", () => {
  const map = GUIDED();
  const w1 = map.wrecks[0];
  const w2 = map.wrecks[1];
  assert.ok(w1.x < map.danger.x && w2.x > w1.x);
  assert.ok(map.ruins[0].x > map.danger.x);
  // The patrolling creature starts well outside detection range from spawn.
  const cr = map.creature;
  assert.ok(Math.hypot(cr.x - map.spawn.x, cr.y - map.spawn.y) > CREATURE.lightDetect + 300);
});

test('guided map spawns every item type needed for the archive', () => {
  const map = GUIDED();
  const types = new Set(map.loot.map((l) => l.type));
  for (const id of Object.keys(ITEMS)) assert.ok(types.has(id), `missing ${id}`);
});

test('random maps: 40 seeds are valid, bounded, loot-safe and deterministic', () => {
  for (let i = 0; i < 40; i++) {
    const seed = `test-seed-${i}`;
    const map = generateMap(seed, { legendaryGuaranteed: i % 3 === 0 });
    assert.equal(map.guided, false);
    assert.equal(map.connectivity.ok, true, `${seed} connectivity: ${JSON.stringify(map.connectivity)}`);
    assert.ok(map.connectivity.reachableRatio > 0.9);
    assert.ok(map.loot.length >= 16 && map.loot.length <= 23, `${seed} loot=${map.loot.length}`);
    assert.ok(map.rocks.length >= 18, `${seed} rocks=${map.rocks.length}`);
    assert.ok(map.decor.length >= 120);
    if (i % 3 === 0) {
      assert.ok(map.legendaryLootUid, 'pity guarantee must spawn the relic');
      assert.equal(map.loot.find((l) => l.uid === map.legendaryLootUid).type, 'ancient_relic');
    }
    const uids = new Set(map.loot.map((l) => l.uid));
    assert.equal(uids.size, map.loot.length, 'loot uids unique');
    for (const loot of map.loot) {
      assert.ok(loot.x > 40 && loot.x < map.width - 40, 'loot in bounds x');
      assert.ok(loot.y > 40 && loot.y < map.height - 40, 'loot in bounds y');
      for (const o of map.obstacles) {
        const d = Math.hypot(loot.x - o.x, loot.y - o.y);
        assert.ok(d > o.r + 28, `${seed} loot ${loot.uid} overlaps obstacle ${o.kind}: ${d.toFixed(1)} vs ${(o.r + 28).toFixed(1)}`);
      }
    }
    for (const o of map.obstacles) {
      assert.ok(o.x - o.r > 40 && o.x + o.r < map.width - 40, 'rock in bounds x');
      assert.ok(o.y - o.r > 40 && o.y + o.r < map.height - 40, 'rock in bounds y');
    }
    const agent = generateMap(seed, { legendaryGuaranteed: i % 3 === 0 });
    assert.equal(agent.attempt, map.attempt);
    assert.deepEqual(agent.loot.map((l) => [l.uid, l.type, l.x, l.y]), map.loot.map((l) => [l.uid, l.type, l.x, l.y]));
  }
});

test('different random seeds produce different layouts', () => {
  const a = generateMap('alpha-seed');
  const b = generateMap('beta-seed');
  const sig = (m) => m.loot.map((l) => `${l.type}@${l.x},${l.y}`).join('|');
  assert.notEqual(sig(a), sig(b));
  assert.notEqual(a.wrecks[0].x, b.wrecks[0].x);
});

test('legendary relic is never in the guided map twice and never in random non-guaranteed only by chance pool', () => {
  let withRelic = 0;
  for (let i = 0; i < 30; i++) {
    const map = generateMap(`pity-${i}`);
    const relicCount = map.loot.filter((l) => l.type === 'ancient_relic').length;
    assert.ok(relicCount <= 1);
    if (relicCount) withRelic++;
  }
  assert.ok(withRelic > 4 && withRelic < 30, `expected chance-based relic spawns, got ${withRelic}/30`);
});

test('zoneForPoint classifies safe, danger, ruin and wild space', () => {
  const map = GUIDED();
  assert.equal(zoneForPoint(map, map.spawn.x, map.spawn.y).type, 'safe');
  assert.equal(zoneForPoint(map, map.danger.x, map.danger.y).type, 'danger');
  assert.equal(zoneForPoint(map, map.ruins[0].x, map.ruins[0].y).type, 'ruin');
  assert.equal(zoneForPoint(map, 1990, 90).type, 'explore');
  assert.equal(zoneForPoint(map, map.wrecks[0].x, map.wrecks[0].y).type, 'wreck');
});

test('analyzeConnectivity catches an unreachable enclosed item', () => {
  const map = GUIDED();
  const target = map.loot[0];
  // Surround the item with a ring of large obstacles; item stays inside, sub cannot reach within arm range.
  const ring = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ring.push({ x: target.x + Math.cos(a) * 72, y: target.y + Math.sin(a) * 72, r: 34, kind: 'test_ring' });
  }
  const blocked = { ...map, obstacles: [...map.obstacles, ...ring] };
  const result = analyzeConnectivity(blocked);
  assert.equal(result.ok, false);
  assert.ok(result.unreachableLoot.includes(target.uid));
});

test('spawn & extraction are clear of collision geometry and all fixed points are inside the map', () => {
  for (let i = 0; i < 12; i++) {
    const map = generateMap(`clear-${i}`);
    for (const o of map.obstacles) {
      assert.ok(Math.hypot(o.x - map.spawn.x, o.y - map.spawn.y) > o.r + 150, 'spawn clearance');
      // Extraction zone centre must be free.
      assert.ok(Math.hypot(o.x - map.extraction.x, o.y - map.extraction.y) > o.r + SUB_BASE.radius + 8, 'extraction free');
    }
    for (const wp of map.creature.waypoints) {
      assert.ok(wp.x > 60 && wp.x < map.width - 60 && wp.y > 60 && wp.y < map.height - 60, 'waypoint in bounds');
    }
  }
});
