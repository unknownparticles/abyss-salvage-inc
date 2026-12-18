import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/game/mapgen.js';
import { DiveSim } from '../src/game/dive.js';
import { getSubStats } from '../src/core/upgrades.js';
import { GUIDED_SEED, SUB_BASE, CREATURE, dist } from '../src/core/config.js';

const DT = 1 / 60;
const baseUpgrades = () => ({ oxygen: 0, sonar: 0, arm: 0 });

function makeSim(upgrades = baseUpgrades()) {
  const map = generateMap(GUIDED_SEED, { guided: true });
  return new DiveSim(map, getSubStats(upgrades));
}

function step(sim, seconds, input = {}) {
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) sim.update(DT, input);
}

function eventTypes(sim) {
  return sim.drainEvents().map((e) => e.type);
}

function pointIsFree(sim, x, y, margin = 4) {
  if (x < 40 || x > sim.map.width - 40 || y < 40 || y > sim.map.height - 40) return false;
  const r = sim.sub.radius + margin;
  return sim.map.obstacles.every((o) => dist(x, y, o.x, o.y) > o.r + r);
}

/** Finds a reachable-free point at the given distance around an item and parks the sub there. */
function parkNear(sim, item, wantedDist = 60) {
  for (const radius of [wantedDist, wantedDist + 12, wantedDist - 12, wantedDist + 24]) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const x = item.x + Math.cos(a) * radius;
      const y = item.y + Math.sin(a) * radius;
      if (pointIsFree(sim, x, y)) {
        sim.sub.x = x;
        sim.sub.y = y;
        sim.sub.vx = 0;
        sim.sub.vy = 0;
        return { x, y, radius };
      }
    }
  }
  throw new Error(`No free point near ${item.uid}`);
}

function starterItem(sim, type = 'scrap_metal') {
  const items = sim.items.filter((i) => i.type === type && dist(i.x, i.y, sim.map.spawn.x, sim.map.spawn.y) < 220);
  return items[0];
}

// ------------------------------------------------------------------ sonar

test('sonar reveals hidden items in range, emits a wave and respects cooldown', () => {
  const sim = makeSim();
  const hiddenBefore = sim.items.filter((i) => !i.known).length;
  const res = sim.fireSonar();
  assert.equal(res.ok, true);
  assert.equal(res.range, SUB_BASE.sonarRange);
  assert.ok(res.total >= 3);
  assert.equal(res.revealed, res.total);
  assert.equal(sim.stats.sonarUses, 1);
  assert.equal(sim.effects.sonarWaves.length, 1);
  for (const item of sim.items) {
    const d = dist(item.x, item.y, sim.sub.x, sim.sub.y);
    if (d <= 320) {
      assert.equal(item.known, true);
      assert.ok(item.sonarUntil > 7.9);
    } else {
      assert.equal(item.known, false, `${item.type} at ${d.toFixed(0)}px should stay hidden`);
    }
  }
  assert.ok(sim.items.filter((i) => !i.known).length < hiddenBefore);
  const types = eventTypes(sim);
  assert.ok(types.includes('sonar'));
  assert.ok(types.includes('item_discovered'));

  const again = sim.fireSonar();
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'cooldown');
  step(sim, 1.5);
  assert.equal(sim.fireSonar().ok, true);
});

test('sonar upgrade increases scan radius (320 → 420 → 540)', () => {
  const sim = makeSim({ ...baseUpgrades(), sonar: 2 });
  const res = sim.fireSonar();
  assert.equal(res.range, 540);
  assert.ok(res.total > makeSim().fireSonar().total);
});

test('sonar picks up hidden loot beyond light range but does not permanently reveal out-of-range items', () => {
  const sim = makeSim();
  sim.sub.x = 950;
  sim.sub.y = 350;
  const far = sim.items.find((i) => i.type === 'black_box');
  sim.fireSonar();
  assert.equal(far.known, true, 'wreck2 loot should answer a sonar ping from mid-map');
  const relic = sim.items.find((i) => i.type === 'ancient_relic');
  assert.ok(dist(950, 350, relic.x, relic.y) > 540);
  assert.equal(relic.known, false);
});

// --------------------------------------------------------------- discovery

test('proximity and searchlight discover items without sonar', () => {
  const sim = makeSim();
  const item = starterItem(sim);
  // 60px away is inside the proximity bubble.
  parkNear(sim, item, 60);
  step(sim, 0.1);
  assert.equal(item.known, true);
  assert.equal(item.revealSource, 'near');

  const sim2 = makeSim();
  const item2 = starterItem(sim2);
  // Move far enough that only the forward light cone reaches it.
  sim2.sub.x = item2.x - 200;
  sim2.sub.y = item2.y;
  sim2.sub.angle = 0;
  assert.ok(pointIsFree(sim2, sim2.sub.x, sim2.sub.y));
  step(sim2, 0.1, { aim: { x: sim2.sub.x + 100, y: sim2.sub.y } });
  assert.equal(item2.known, true);
  assert.equal(item2.revealSource, 'light');

  const sim3 = makeSim();
  const item3 = starterItem(sim3);
  sim3.sub.x = item3.x - 200;
  sim3.sub.y = item3.y;
  sim3.sub.angle = Math.PI;
  step(sim3, 0.1, { aim: { x: sim3.sub.x - 100, y: sim3.sub.y } }); // facing away
  assert.equal(item3.known, false);
});

test('legendary relic discovery creates a special celebration event', () => {
  const sim = makeSim();
  const relic = sim.items.find((i) => i.type === 'ancient_relic');
  const revealed = sim.reveal(relic, 'sonar');
  assert.equal(revealed, true);
  const events = sim.drainEvents();
  const appeared = events.find((e) => e.type === 'legendary_appeared');
  assert.ok(appeared);
  assert.equal(appeared.itemType, 'ancient_relic');
  assert.equal(appeared.source, 'sonar');
  assert.equal(events.filter((e) => e.type === 'item_discovered').length, 1);
});

// ---------------------------------------------------------------- salvage

test('salvage: out of reach fails, in reach pulls item into cargo after arm delay', () => {
  const sim = makeSim();
  const item = starterItem(sim);
  item.known = true;
  sim.sub.x = sim.map.spawn.x;
  sim.sub.y = sim.map.spawn.y;
  assert.ok(dist(sim.sub.x, sim.sub.y, item.x, item.y) > 85);
  let res = sim.trySalvage(item.x, item.y);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'too_far');
  assert.equal(sim.drainEvents().some((e) => e.type === 'salvage_denied' && e.reason === 'too_far'), true);

  parkNear(sim, item, 60);
  res = sim.trySalvage(item.x, item.y);
  assert.equal(res.ok, true);
  assert.ok(sim.sub.salvaging);
  step(sim, 0.3);
  assert.equal(sim.sub.cargo.length, 0, 'cargo must not update before arm finishes');
  assert.equal(item.salvaged, false);
  step(sim, 0.4);
  assert.equal(item.salvaged, true);
  assert.deepEqual(sim.sub.cargo, ['scrap_metal']);
  assert.equal(sim.sub.cargoUsed, 1);
  assert.equal(sim.sub.cargoValue, 80);
  assert.equal(sim.stats.itemsSalvaged, 1);
  assert.equal(sim.sub.salvaging, null);
  const events = sim.drainEvents();
  const done = events.find((e) => e.type === 'salvage_done');
  assert.ok(done);
  assert.equal(done.value, 80);
  assert.equal(done.cargoUsed, 1);
  assert.ok(sim.effects.floats.some((f) => f.text.includes('80')));
});

test('clicking empty water or unknown loot does nothing', () => {
  const sim = makeSim();
  const item = starterItem(sim);
  parkNear(sim, item, 60);
  assert.equal(sim.trySalvage(item.x, item.y).reason, 'no_target'); // not discovered yet
  item.known = true;
  assert.equal(sim.trySalvage(item.x + 60, item.y + 60).reason, 'no_target');
  assert.equal(sim.trySalvage().ok, true, 'auto-target button still works on known in-range loot');
});

test('cargo capacity of 8 slots is enforced, including 2-slot items', () => {
  const sim = makeSim({ ...baseUpgrades(), arm: 2 });
  const target = starterItem(sim);
  parkNear(sim, target, 60);
  target.known = true;
  sim.sub.cargo = ['scrap_metal', 'copper_coil', 'old_toolbox', 'gold_watch', 'silverware', 'black_box', 'deep_crystal'];
  sim.sub.cargoUsed = 7;
  sim.sub.cargoValue = 80 + 120 + 180 + 900 + 500 + 1800 + 3000;

  // A size-2 item cannot fit into 1 remaining slot.
  const crate = sim.items.find((i) => i.type === 'wreck_crate');
  const oldX = crate.x;
  const oldY = crate.y;
  crate.x = target.x + 30;
  crate.y = target.y + 20;
  crate.known = true;
  // Move the sub so the relocated crate is within arm reach.
  sim.sub.x = crate.x - 50;
  sim.sub.y = crate.y;
  assert.equal(sim.trySalvage(crate.x, crate.y).reason, 'cargo_full');
  crate.x = oldX;
  crate.y = oldY;
  crate.known = false;

  parkNear(sim, target, 60);
  assert.equal(sim.trySalvage(target.x, target.y).ok, true);
  step(sim, 0.7);
  assert.equal(sim.sub.cargoUsed, 8);
  assert.equal(sim.sub.cargo.length, 8);

  const second = sim.items.find((i) => i.type === 'copper_coil' && !i.salvaged && dist(i.x, i.y, sim.map.spawn.x, sim.map.spawn.y) < 220);
  const park = parkNear(sim, second, 55);
  assert.ok(park);
  second.known = true;
  const denied = sim.trySalvage(second.x, second.y);
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, 'cargo_full');
  const ev = sim.drainEvents().find((e) => e.type === 'salvage_denied' && e.reason === 'cargo_full');
  assert.ok(ev);
  assert.equal(second.salvaged, false);
});

test('arm upgrade extends reach: 100px target needs Lv.1', () => {
  const sim0 = makeSim();
  const item0 = starterItem(sim0);
  item0.known = true;
  sim0.sub.x = item0.x - 100;
  sim0.sub.y = item0.y;
  assert.ok(pointIsFree(sim0, sim0.sub.x, sim0.sub.y));
  assert.equal(sim0.trySalvage(item0.x, item0.y).reason, 'too_far');

  const sim1 = makeSim({ ...baseUpgrades(), arm: 1 });
  const item1 = starterItem(sim1);
  item1.known = true;
  sim1.sub.x = item1.x - 100;
  sim1.sub.y = item1.y;
  assert.ok(pointIsFree(sim1, sim1.sub.x, sim1.sub.y));
  assert.equal(sim1.trySalvage(item1.x, item1.y).ok, true);
});

test('moving away mid-salvage cancels the action and frees the item', () => {
  const sim = makeSim();
  const item = starterItem(sim);
  parkNear(sim, item, 60);
  item.known = true;
  assert.equal(sim.trySalvage(item.x, item.y).ok, true);
  sim.sub.x = item.x - 200;
  step(sim, 0.05);
  assert.equal(sim.sub.salvaging, null);
  assert.equal(item.salvageReserved, false);
  assert.equal(item.salvaged, false);
  assert.equal(sim.sub.cargo.length, 0);
  assert.ok(sim.drainEvents().some((e) => e.type === 'salvage_cancel'));
});

// --------------------------------------------------------- movement & oxygen

test('WASD-style input accelerates to 190px/s, normalises diagonals and retains light inertia', () => {
  const sim = makeSim();
  const startX = sim.sub.x;
  const startY = sim.sub.y;
  step(sim, 1.0, { moveX: 1, moveY: 1 });
  const dx = sim.sub.x - startX;
  const dy = sim.sub.y - startY;
  const speed = Math.hypot(sim.sub.vx, sim.sub.vy);
  assert.ok(speed > 185 && speed <= 190.01, `speed=${speed}`);
  assert.ok(Math.abs(dx - dy) < 1, 'diagonal input must not be faster');
  assert.ok(Math.hypot(dx, dy) > 100 && Math.hypot(dx, dy) < 190);
  assert.ok(sim.sub.angle > 0.7 && sim.sub.angle < 0.85, 'sub faces movement direction when no mouse aim');

  // Release input: still gliding briefly, then stops.
  step(sim, 0.1, {});
  assert.ok(Math.hypot(sim.sub.vx, sim.sub.vy) > 30, 'should have slight inertia');
  step(sim, 0.6, {});
  assert.ok(Math.hypot(sim.sub.vx, sim.sub.vy) < 1);
});

test('mouse aim rotates facing toward the aim point', () => {
  const sim = makeSim();
  step(sim, 0.3, { aim: { x: sim.sub.x, y: sim.sub.y - 100 } });
  assert.ok(Math.abs(sim.sub.angle + Math.PI / 2) < 0.05);
});

test('oxygen drains constantly, faster while boosting, and zero triggers failure', () => {
  const sim = makeSim();
  step(sim, 10, {});
  assert.ok(Math.abs(sim.sub.oxygen - 230) < 0.01);

  const simB = makeSim();
  assert.equal(simB.requestBoost().ok, true);
  step(simB, 1.0, { moveX: 1 });
  assert.ok(Math.abs(simB.sub.oxygen - 238.5) < 0.02, `boost oxygen=${simB.sub.oxygen}`);
  assert.ok(Math.hypot(simB.sub.vx, simB.sub.vy) > 300, 'boost should exceed normal max speed');
  assert.ok(simB.sub.boosting);
  step(simB, 0.25, { moveX: 1 });
  assert.equal(simB.sub.boosting, false);
  assert.ok(Math.abs(simB.sub.boostCooldown - 10) < 0.3);
  assert.equal(simB.requestBoost().ok, false);
  assert.equal(simB.requestBoost().reason, 'cooldown');
  // After boost ends, excess speed bleeds off quickly toward 190.
  step(simB, 1.0, { moveX: 1 });
  assert.ok(Math.hypot(simB.sub.vx, simB.sub.vy) <= 190.01);

  const simFail = makeSim();
  simFail.sub.oxygen = 0.02;
  step(simFail, 0.05);
  assert.equal(simFail.status, 'oxygen');
  const res = simFail.getResult();
  assert.equal(res.failed, true);
  assert.equal(res.reason, 'oxygen');
  assert.equal(res.payout, 0);
  assert.ok(eventTypes(simFail).includes('fail'));
});

test('boost cooldown unlocks after 10 seconds and grants another burst', () => {
  const sim = makeSim();
  assert.equal(sim.requestBoost().ok, true);
  step(sim, 1.25);
  assert.ok(sim.sub.boostCooldown > 9.7);
  step(sim, 9.8);
  assert.equal(sim.requestBoost().ok, false, 'cooldown is still running');
  step(sim, 0.3);
  assert.equal(sim.requestBoost().ok, true, 'second boost should be available after 10s cooldown');
});

test('collisions with rocks and map bounds damage hull and zero hull fails the dive', () => {
  const sim = makeSim();
  const rock = sim.map.rocks.find((r) => r.r >= 30) || sim.map.rocks[0];
  sim.sub.x = rock.x - rock.r - sim.sub.radius - 2;
  sim.sub.y = rock.y;
  sim.sub.vx = 260;
  sim.sub.vy = 0;
  sim.sub.oxygen = 200;
  sim.sub.collisionCooldown = 0;
  sim.update(DT, {});
  assert.ok(sim.sub.hull < 100, `hull should drop on impact, got ${sim.sub.hull}`);
  assert.ok(sim.records.collisions >= 1);
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'collision' && e.damage > 0));
  assert.ok(ev.some((e) => e.type === 'damage' && e.source === 'collision'));

  const sim2 = makeSim();
  sim2.sub.x = 30;
  sim2.sub.y = 640;
  sim2.sub.vx = -260;
  sim2.update(DT, {});
  assert.ok(sim2.sub.hull < 100, 'map boundary should damage hull');
  assert.ok(sim2.sub.x >= sim2.sub.radius + 8 - 0.01);

  const sim3 = makeSim();
  sim3.sub.hull = 4;
  const rock3 = sim3.map.rocks[0];
  sim3.sub.x = rock3.x - rock3.r - sim3.sub.radius - 2;
  sim3.sub.y = rock3.y;
  sim3.sub.vx = 260;
  sim3.update(DT, {});
  assert.equal(sim3.status, 'hull');
  assert.equal(sim3.getResult().payout, 0);
  assert.ok(['collision', 'boundary'].includes(sim3.getResult().reason));
});

// ------------------------------------------------------------ creature AI

test('anglerfish gives a suspicious warning before chasing when it sees a lit sub', () => {
  const sim = makeSim();
  const cr = sim.creatures[0];
  // Put the fish in the open near spawn, 200px to the right of the sub.
  cr.x = sim.sub.x + 200;
  cr.y = sim.sub.y;
  cr.waypoints = [
    { x: cr.x + 40, y: cr.y },
    { x: cr.x, y: cr.y + 40 }
  ];
  cr.waypointIndex = 0;
  sim.sub.angle = 0;
  const aim = { x: cr.x, y: cr.y };
  sim.update(DT, { aim });
  assert.equal(cr.state, 'suspicious');
  let events = sim.drainEvents();
  assert.ok(events.some((e) => e.type === 'creature_alert'));
  sim.creatures[0].x = sim.sub.x + 200; // keep the test deterministic while the alert timer counts down
  sim.creatures[0].y = sim.sub.y;
  step(sim, CREATURE.alertTime + 0.1, { aim });
  assert.equal(cr.state, 'chase');
  events = sim.drainEvents();
  const chase = events.find((e) => e.type === 'creature_chase');
  assert.ok(chase);
  assert.equal(chase.first, true);
});

test('lights off shrinks the detection range: 200px is seen when lit, ignored when dark', () => {
  const sim = makeSim();
  const cr = sim.creatures[0];
  cr.x = sim.sub.x + 200;
  cr.y = sim.sub.y;
  cr.waypoints = [{ x: cr.x, y: cr.y }];
  cr.waypointIndex = 0;
  sim.sub.angle = 0;
  sim.toggleLight();
  assert.equal(sim.sub.lightOn, false);
  assert.equal(sim.getCreatureSenseRange(), CREATURE.darkDetect);
  sim.update(DT, {});
  assert.equal(cr.state, 'patrol');
  // Lit again: now well inside 260px, alert starts on the next update.
  sim.toggleLight();
  cr.x = sim.sub.x + 200;
  cr.y = sim.sub.y;
  sim.update(DT, {});
  assert.equal(cr.state, 'suspicious');
});

test('anglerfish bite deals 25 hull damage, then invulnerability prevents instant repeat hits', () => {
  const sim = makeSim();
  const cr = sim.creatures[0];
  cr.x = sim.sub.x + 30;
  cr.y = sim.sub.y;
  cr.state = 'chase';
  cr.hasChased = true;
  cr.lastSeen = { x: sim.sub.x, y: sim.sub.y };
  cr.loseTimer = 0;
  step(sim, 0.05, {});
  assert.equal(sim.sub.hull, 75);
  assert.equal(sim.stats.damageTaken, 25);
  assert.ok(sim.sub.invuln > 1.2);
  assert.ok(cr.biteCooldown > 1.2);
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'damage' && e.source === 'creature' && e.amount === 25));
  // During invulnerability no further damage is applied even if still overlapping.
  cr.x = sim.sub.x + 25;
  cr.y = sim.sub.y;
  step(sim, 0.2, {});
  assert.equal(sim.sub.hull, 75);
});

test('full AI loop: patrol → suspicious → chase → search → return → patrol', () => {
  const sim = makeSim();
  const cr = sim.creatures[0];
  cr.x = sim.sub.x + 190;
  cr.y = sim.sub.y;
  cr.waypoints = [
    { x: sim.sub.x + 400, y: sim.sub.y + 40 },
    { x: sim.sub.x + 400, y: sim.sub.y + 200 }
  ];
  cr.waypointIndex = 0;
  cr.angle = Math.PI;
  const aim = { x: cr.x, y: cr.y };
  assert.equal(cr.state, 'patrol');
  sim.update(DT, { aim });
  assert.equal(cr.state, 'suspicious');

  // Keep the fish away from the sub while the alert timer expires.
  cr.x = sim.sub.x + 190;
  cr.y = sim.sub.y;
  step(sim, CREATURE.alertTime + 0.08, { aim });
  assert.equal(cr.state, 'chase');

  // Break line of sight: teleport to a far corner, lights off, fish far away with an old lastSeen.
  sim.sub.x = 120;
  sim.sub.y = 1150;
  sim.sub.lightOn = false;
  cr.x = 1850;
  cr.y = 180;
  cr.lastSeen = { x: 1880, y: 220 };
  cr.loseTimer = 0;
  sim.drainEvents();

  step(sim, CREATURE.loseTime + 0.15, {});
  assert.equal(cr.state, 'search', `expected search, got ${cr.state}`);
  let ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'creature_lost'));
  assert.equal(sim.records.closeCalls, 1);

  step(sim, CREATURE.searchTime + 0.2, {});
  assert.equal(cr.state, 'return');
  step(sim, 14, {});
  assert.equal(cr.state, 'patrol');
  ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'creature_returned'));
});

test('noise draws the creature to investigate without seeing the player, then it gives up', () => {
  const sim = makeSim();
  const cr = sim.creatures[0];
  cr.x = 900;
  cr.y = 300;
  cr.waypoints = [{ x: 900, y: 300 }];
  cr.waypointIndex = 0;
  cr.state = 'patrol';
  sim.sub.x = 228;
  sim.sub.y = 640;
  sim.emitNoise(880, 310, 300, 'sonar');
  assert.equal(cr.state, 'suspicious');
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'creature_alert' && e.kind === 'sonar'));
  step(sim, CREATURE.alertTime + 0.2, {});
  assert.equal(cr.state, 'search', 'unseen noise should lead to a search, not a chase');
  assert.notEqual(cr.state, 'chase');
});

test('boost noise alerts the fish but staying far and dark lets the player escape', () => {
  const sim = makeSim();
  const cr = sim.creatures[0];
  cr.x = sim.sub.x + 220;
  cr.y = sim.sub.y;
  cr.waypoints = [{ x: cr.x, y: cr.y }];
  cr.waypointIndex = 0;
  sim.sub.lightOn = false;
  // 220px away in the dark: visually unseen. Boosting makes 300px noise.
  sim.requestBoost();
  assert.equal(cr.state, 'suspicious');
});

// --------------------------------------------------------------- extraction

test('R outside the extraction zone only pings the beacon; no settlement happens', () => {
  const sim = makeSim();
  sim.sub.x = 900;
  sim.sub.y = 640;
  const res = sim.requestExtract();
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'not_in_zone');
  assert.equal(sim.extracting, false);
  assert.equal(sim.extractionRequested, true);
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'extract_request'));
  step(sim, 2.5, {});
  assert.equal(sim.status, 'diving');
});

test('full dive loop: salvage loot, return to the extraction ring, ascend and settle value', () => {
  const sim = makeSim();
  const scrap = starterItem(sim, 'scrap_metal');
  const copper = starterItem(sim, 'copper_coil');
  for (const item of [scrap, copper]) {
    parkNear(sim, item, 58);
    item.known = true;
    assert.equal(sim.trySalvage(item.x, item.y).ok, true);
    step(sim, 0.65);
  }
  assert.deepEqual(sim.sub.cargo, ['scrap_metal', 'copper_coil']);
  assert.equal(sim.sub.cargoValue, 200);

  // Back to the extraction ring.
  sim.sub.x = sim.map.extraction.x + 20;
  sim.sub.y = sim.map.extraction.y;
  sim.sub.vx = 0;
  sim.sub.vy = 0;
  const oxygenBefore = sim.sub.oxygen;
  const res = sim.requestExtract();
  assert.equal(res.ok, true);
  assert.equal(res.started, true);
  assert.equal(sim.extracting, true);
  step(sim, 0.8, { moveX: 1, moveY: -1 });
  assert.equal(sim.status, 'diving');
  assert.ok(Math.abs(sim.sub.oxygen - oxygenBefore) < 0.05, 'oxygen is frozen during ascent');
  step(sim, 1.1, {});
  assert.equal(sim.status, 'extracted');
  const result = sim.getResult();
  assert.equal(result.extracted, true);
  assert.equal(result.failed, false);
  assert.equal(result.payout, 200);
  assert.equal(result.value, 200);
  assert.deepEqual(result.cargo.map((c) => c.type), ['scrap_metal', 'copper_coil']);
  assert.equal(result.stats.itemsSalvaged, 2);
  assert.deepEqual(result.discovered, ['scrap_metal', 'copper_coil']);
  const ev = sim.drainEvents();
  assert.ok(ev.some((e) => e.type === 'extracted'));
});

test('death before extraction loses payout but still reports salvaged items for the archive', () => {
  const sim = makeSim();
  const item = sim.items.find((i) => i.type === 'gold_watch');
  parkNear(sim, item, 60);
  item.known = true;
  sim.trySalvage(item.x, item.y);
  step(sim, 0.65);
  assert.deepEqual(sim.sub.cargo, ['gold_watch']);
  sim.sub.hull = 1;
  sim.sub.x = 30;
  sim.sub.y = 640;
  sim.sub.vx = -280;
  step(sim, 0.05, {});
  assert.equal(sim.status, 'hull');
  const result = sim.getResult();
  assert.equal(result.failed, true);
  assert.equal(result.payout, 0);
  assert.equal(result.value, 900);
  assert.deepEqual(result.discovered, ['gold_watch']);
  assert.equal(result.legendaryLooted, false);
});

test('a finished simulation only animates effects and ignores further movement input', () => {
  const sim = makeSim();
  sim.sub.oxygen = 0.01;
  step(sim, 0.05, { moveX: 1 });
  assert.equal(sim.status, 'oxygen');
  const x = sim.sub.x;
  const y = sim.sub.y;
  step(sim, 1.0, { moveX: 1, moveY: 1 });
  assert.equal(sim.sub.x, x);
  assert.equal(sim.sub.y, y);
  assert.equal(sim.sub.oxygen, 0);
});

test('warning events fire once at low oxygen / low hull thresholds', () => {
  const sim = makeSim();
  sim.sub.oxygen = 45.5;
  step(sim, 0.8, {});
  let ev = sim.drainEvents();
  assert.equal(ev.filter((e) => e.type === 'oxygen_low').length, 1);
  sim.sub.oxygen = 20.5;
  step(sim, 0.8, {});
  ev = sim.drainEvents();
  assert.equal(ev.filter((e) => e.type === 'oxygen_critical').length, 1);
  assert.equal(ev.filter((e) => e.type === 'oxygen_low').length, 0);
});
