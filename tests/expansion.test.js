import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/game/mapgen.js';
import { DiveSim, CREATURE_TYPES } from '../src/game/dive.js';
import { getSubStats } from '../src/core/upgrades.js';
import { createDefaultSave, normalizeSave } from '../src/core/save.js';
import { BIOME_IDS, BIOMES, getBiome } from '../src/core/biomes.js';
import { TOOLS, TOOL_IDS, TOOL_MAX, SUPPLY, buyTool, canBuyTool, sanitizeTools, createEmptyTools } from '../src/core/tools.js';
import { GUIDED_SEED, SUB_BASE, CREATURE, dist } from '../src/core/config.js';

const DT = 1 / 60;
const baseUpgrades = () => ({ oxygen: 0, sonar: 0, arm: 0 });

function step(sim, seconds, input = {}) {
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) sim.update(DT, input);
}

function newSim(biome, seed, options = {}) {
  const map = generateMap(seed, { biome, ...(options.map || {}) });
  const sim = new DiveSim(map, getSubStats(baseUpgrades()), options.sim || {});
  return { map, sim };
}

function isolateJellies(sim, keepIndex = null) {
  sim.creatures.forEach((cr, i) => {
    if (cr.type === 'jelly' && i !== keepIndex) {
      cr.state = 'cooldown';
      cr.cooldown = 999;
    }
  });
  const fish = sim.creatures[0];
  fish.x = 1900;
  fish.y = 100;
  fish.state = 'patrol';
  fish.waypoints = [{ x: 1900, y: 100 }];
  fish.waypointIndex = 0;
}

// ------------------------------------------------------------------ tools & save

test('tools catalog, pricing, stock cap and purchase rules', () => {
  assert.deepEqual(TOOL_IDS, ['oxygen_canister', 'repair_kit', 'decoy_beacon']);
  assert.equal(TOOLS.oxygen_canister.price, 120);
  assert.equal(TOOLS.oxygen_canister.oxygen, 50);
  assert.equal(TOOLS.repair_kit.price, 150);
  assert.equal(TOOLS.repair_kit.hull, 35);
  assert.equal(TOOLS.decoy_beacon.price, 100);
  assert.equal(TOOLS.decoy_beacon.ttl, 7);
  assert.equal(TOOLS.decoy_beacon.noiseRadius, 520);
  assert.deepEqual(SUPPLY, { hull: 30, oxygen: 45, decoy: 1, radius: 86 });

  const save = createDefaultSave();
  save.cash = 1000;
  assert.deepEqual(save.tools, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 0 });
  assert.equal(canBuyTool(save, 'decoy_beacon'), true);
  const r1 = buyTool(save, 'decoy_beacon');
  assert.equal(r1.ok, true);
  assert.equal(save.cash, 900);
  assert.equal(save.tools.decoy_beacon, 1);
  buyTool(save, 'decoy_beacon');
  buyTool(save, 'decoy_beacon');
  assert.equal(save.cash, 700);
  assert.equal(save.tools.decoy_beacon, 3);
  const full = buyTool(save, 'decoy_beacon');
  assert.equal(full.ok, false);
  assert.equal(full.reason, 'full');
  assert.equal(save.cash, 700);
  assert.equal(save.tools.decoy_beacon, 3);

  save.cash = 50;
  const poor = buyTool(save, 'oxygen_canister');
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'poor');
  assert.equal(poor.cost, 120);
  assert.equal(save.cash, 50);
  assert.equal(save.tools.oxygen_canister, 0);
  assert.equal(canBuyTool(save, 'oxygen_canister'), false);

  assert.equal(TOOL_MAX, 3);
  assert.deepEqual(sanitizeTools({ oxygen_canister: 9, repair_kit: -3, decoy_beacon: '2' }), { oxygen_canister: 3, repair_kit: 0, decoy_beacon: 2 });
  assert.deepEqual(sanitizeTools(null), createEmptyTools());
});

test('old v1 saves normalize new expansion fields to safe defaults without losing assets', () => {
  const legacy = {
    cash: 2400,
    debt: 3200,
    upgrades: { oxygen: 2, sonar: 1, arm: 1 },
    discoveredItems: ['gold_watch', 'deep_crystal'],
    discoveryCounts: { gold_watch: 2, deep_crystal: 1 },
    runsCompleted: 4,
    runsExtracted: 3,
    runsFailed: 1,
    firstRunDone: true,
    bestHaul: 4600,
    lifetimeEarnings: 9000,
    legendaryPity: 1,
    stats: { totalPlaySeconds: 600, totalSalvaged: 12, totalSonarUses: 20, totalDamageTaken: 75, totalDistance: 8000 },
    settings: { language: 'en', sfx: true, music: false, screenShake: false }
  };
  const save = normalizeSave(legacy);
  assert.equal(save.cash, 2400);
  assert.equal(save.upgrades.oxygen, 2);
  assert.equal(save.selectedBiome, 'sulfur_rift');
  assert.deepEqual(save.tools, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 0 });
  assert.equal(save.stats.totalToolsUsed, 0);
  assert.equal(save.stats.totalSuppliesUsed, 0);
  assert.equal(save.discoveredItems.length, 2);
  assert.equal(save.settings.language, 'en');
  assert.equal(save.settings.screenShake, false);

  const weird = normalizeSave({ selectedBiome: 'atlantis', tools: { oxygen_canister: 99, repair_kit: 'x', decoy_beacon: 2 } });
  assert.equal(weird.selectedBiome, 'sulfur_rift');
  assert.deepEqual(weird.tools, { oxygen_canister: 3, repair_kit: 0, decoy_beacon: 2 });
  assert.equal(normalizeSave({ selectedBiome: 'kelp_labyrinth' }).selectedBiome, 'kelp_labyrinth');
  assert.equal(normalizeSave({ selectedBiome: 'crystal_abyss' }).selectedBiome, 'crystal_abyss');
});

// -------------------------------------------------------------------- biomes & mapgen

test('three biomes expose distinct templates, rosters, station anchors and palettes', () => {
  assert.deepEqual(BIOME_IDS, ['sulfur_rift', 'kelp_labyrinth', 'crystal_abyss']);
  assert.equal(BIOMES.sulfur_rift.primary, 'anglerfish');
  assert.equal(BIOMES.kelp_labyrinth.primary, 'anglerfish');
  assert.equal(BIOMES.crystal_abyss.primary, 'warden');
  assert.equal(BIOMES.sulfur_rift.jellyAnchors.length, 0);
  assert.equal(BIOMES.kelp_labyrinth.jellyAnchors.length, 4);
  assert.equal(BIOMES.crystal_abyss.jellyAnchors.length, 2);
  assert.equal(BIOMES.sulfur_rift.stationAnchors.length, 2);
  assert.equal(BIOMES.kelp_labyrinth.stationAnchors.length, 2);
  assert.equal(BIOMES.crystal_abyss.stationAnchors.length, 2);
  assert.equal(getBiome('nope').id, 'sulfur_rift');

  const sulfur = generateMap('bio-seed', { biome: 'sulfur_rift', legendaryGuaranteed: true });
  const kelp = generateMap('bio-seed', { biome: 'kelp_labyrinth', legendaryGuaranteed: true });
  const crystal = generateMap('bio-seed', { biome: 'crystal_abyss', legendaryGuaranteed: true });
  assert.notEqual(sulfur.wrecks[0].y, kelp.wrecks[0].y);
  assert.notEqual(sulfur.wrecks[1].y, crystal.wrecks[1].y);
  assert.notEqual(sulfur.ruins[0].y, kelp.ruins[0].y);
  assert.notDeepEqual(sulfur.supplyStations.map((s) => [s.x, s.y]), kelp.supplyStations.map((s) => [s.x, s.y]));

  // Same seed + same biome is reproducible.
  const kelp2 = generateMap('bio-seed', { biome: 'kelp_labyrinth', legendaryGuaranteed: true });
  assert.deepEqual(kelp.loot.map((l) => [l.type, l.x, l.y]), kelp2.loot.map((l) => [l.type, l.x, l.y]));
  assert.deepEqual(kelp.supplyStations, kelp2.supplyStations);
  assert.deepEqual(kelp.jellies, kelp2.jellies);
});

test('every biome generates valid maps across 20 seeds with correct rosters', () => {
  for (const biomeId of BIOME_IDS) {
    const biome = BIOMES[biomeId];
    for (let i = 0; i < 20; i++) {
      const seed = `${biomeId}-seed-${i}`;
      const map = generateMap(seed, { biome: biomeId, legendaryGuaranteed: i === 0 });
      assert.equal(map.biome, biomeId, seed);
      assert.equal(map.palette, biome.palette);
      assert.equal(map.connectivity.ok, true, `${seed} connectivity ${JSON.stringify(map.connectivity)}`);
      assert.ok(map.loot.length >= 16 && map.loot.length <= 23, `${seed} loot=${map.loot.length}`);
      assert.equal(map.supplyStations.length, 2, `${seed} stations`);
      assert.equal(new Set(map.supplyStations.map((s) => s.id)).size, 2);
      for (const st of map.supplyStations) {
        assert.equal(st.used, false);
        assert.ok(st.r === 86);
        assert.ok(dist(st.x, st.y, map.spawn.x, map.spawn.y) > 300, `${seed} station too close to spawn`);
        for (const rock of map.rocks) {
          assert.ok(dist(st.x, st.y, rock.x, rock.y) >= rock.r + 77, `${seed} rock intrudes supply station`);
        }
      }
      for (const j of map.jellies) {
        for (const rock of map.rocks) {
          assert.ok(dist(j.x, j.y, rock.x, rock.y) >= rock.r + 45, `${seed} rock intrudes jelly anchor`);
        }
        assert.ok(j.x > 60 && j.x < map.width - 60 && j.y > 60 && j.y < map.height - 60);
      }
      const jellyCount = map.jellies.length;
      if (biomeId === 'sulfur_rift') {
        assert.equal(map.creature.type, 'anglerfish');
        assert.equal(jellyCount, 0);
      } else if (biomeId === 'kelp_labyrinth') {
        assert.equal(map.creature.type, 'anglerfish');
        assert.equal(jellyCount, 4);
        assert.ok(map.rocks.length >= 29, `kelp rocks=${map.rocks.length}`);
        assert.ok(map.decor.length >= 200, `kelp decor=${map.decor.length}`);
        assert.ok(map.decor.filter((d) => ['kelp', 'red_kelp', 'grass'].includes(d.kind)).length >= 60);
      } else {
        assert.equal(map.creature.type, 'warden');
        assert.equal(jellyCount, 2);
        assert.ok(map.creature.home, 'warden needs a territory home at the ruin');
        assert.ok(dist(map.creature.home.x, map.creature.home.y, map.ruins[0].x, map.ruins[0].y) < 0.01);
        assert.equal(map.creature.territoryRadius, 330);
        assert.ok(map.loot.filter((l) => l.type === 'deep_crystal').length >= 2, 'crystal abyss guarantees 2+ deep crystals');
        assert.ok(map.rocks.filter((r) => r.kind === 'basalt').length >= map.rocks.filter((r) => r.kind === 'red_rock').length);
        assert.ok(map.decor.some((d) => ['crystal_spire', 'rune_stone', 'violet_coral'].includes(d.kind)));
      }
      for (const loot of map.loot) {
        assert.ok(loot.x > 40 && loot.x < map.width - 40 && loot.y > 40 && loot.y < map.height - 40);
      }
      // Unknown relic uniqueness and rule hold in every biome.
      assert.ok(map.loot.filter((l) => l.type === 'ancient_relic').length <= 1);
    }
  }
});

test('guided sulfur map stays intact with expansion data attached', () => {
  const map = generateMap(GUIDED_SEED, { guided: true });
  assert.equal(map.biome, 'sulfur_rift');
  assert.equal(map.loot.length, 17);
  assert.equal(map.creature.type, 'anglerfish');
  assert.equal(map.jellies.length, 0);
  assert.equal(map.supplyStations.length, 2);
  assert.ok(map.legendaryLootUid);
  assert.ok(map.loot.some((l) => l.origin === 'wreck1' && l.type === 'gold_watch'));
  assert.ok(map.loot.some((l) => l.origin === 'ruin' && l.type === 'ancient_relic'));
  const counts = {};
  for (const l of map.loot) counts[l.type] = (counts[l.type] || 0) + 1;
  assert.deepEqual(counts, {
    scrap_metal: 4,
    copper_coil: 3,
    old_toolbox: 2,
    gold_watch: 1,
    wreck_crate: 1,
    silverware: 1,
    ancient_statue: 1,
    black_box: 1,
    deep_crystal: 2,
    ancient_relic: 1
  });
});

// -------------------------------------------------------------------- supply stations

test('supply station heals hull, oxygen and grants one decoy, once per dive and with caps', () => {
  const { map, sim } = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true } });
  const [st1, st2] = sim.stations;
  sim.sub.hull = 50;
  sim.sub.oxygen = 120;
  sim.tools.decoy_beacon = 0;
  sim.sub.x = st1.x + 40;
  sim.sub.y = st1.y;
  assert.equal(sim.getNearbyStation(), st1);
  const res = sim.useSupplyStation();
  assert.equal(res.ok, true);
  assert.equal(res.hull, 30);
  assert.equal(res.oxygen, 45);
  assert.equal(res.decoy, 1);
  assert.equal(sim.sub.hull, 80);
  assert.equal(sim.sub.oxygen, 165);
  assert.equal(sim.tools.decoy_beacon, 1);
  assert.equal(st1.used, true);
  assert.equal(sim.stats.suppliesUsed, 1);
  assert.equal(sim.getNearbyStation(), null);
  const events = sim.drainEvents();
  assert.ok(events.some((e) => e.type === 'supply_used' && e.hull === 30 && e.oxygen === 45 && e.decoy === 1));
  assert.equal(sim.useSupplyStation().ok, false);
  assert.equal(sim.stats.suppliesUsed, 1);

  // Caps: hull 90→100, oxygen 230→240, decoy already 3 stays 3.
  sim.sub.hull = 90;
  sim.sub.oxygen = 230;
  sim.tools.decoy_beacon = 3;
  sim.sub.x = st2.x;
  sim.sub.y = st2.y;
  const capped = sim.useSupplyStation();
  assert.equal(capped.ok, true);
  assert.equal(capped.hull, 10);
  assert.equal(capped.oxygen, 10);
  assert.equal(capped.decoy, 0);
  assert.equal(sim.sub.hull, 100);
  assert.equal(sim.sub.oxygen, 240);
  assert.equal(sim.tools.decoy_beacon, 3);
  assert.equal(sim.stats.suppliesUsed, 2);

  // Fresh sim: far away and extracting both refuse.
  const simB = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true } }).sim;
  simB.sub.x = map.spawn.x;
  simB.sub.y = map.spawn.y;
  assert.equal(simB.useSupplyStation().reason, 'far');
  // Start ascent from the spawn ring first, then park next to an unused station while ascending.
  simB.requestExtract();
  assert.equal(simB.extracting, true);
  simB.sub.x = simB.stations[0].x;
  simB.sub.y = simB.stations[0].y;
  assert.equal(simB.useSupplyStation().reason, 'busy');
  const result = simB.getResult();
  assert.equal(result.stats.suppliesUsed, 0);
  assert.equal(result.biome, 'sulfur_rift');
});

test('sonar reports unused supply stations as supply contacts', () => {
  const { sim } = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true } });
  const st = sim.stations[0];
  sim.sub.x = st.x - 60;
  sim.sub.y = st.y;
  sim.fireSonar();
  const supplyPings = sim.effects.structurePings.filter((p) => p.kind === 'supply');
  assert.ok(supplyPings.length >= 1);
  assert.equal(supplyPings[0].x, st.x);
  // Already-used stations are not pinged.
  sim.drainEvents();
  step(sim, 1.5);
  sim.useSupplyStation();
  sim.effects.structurePings = [];
  sim.fireSonar();
  assert.equal(sim.effects.structurePings.filter((p) => p.kind === 'supply').length, 0);
});

// ------------------------------------------------------------------------- tools in DiveSim

test('DiveSim tools: oxygen/repair restore up to caps, refusals keep stock, decoy times out', () => {
  const { sim } = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true }, sim: { tools: { oxygen_canister: 1, repair_kit: 1, decoy_beacon: 2 } } });
  assert.deepEqual(sim.tools, { oxygen_canister: 1, repair_kit: 1, decoy_beacon: 2 });
  sim.sub.oxygen = 120;
  sim.sub.hull = 40;
  const o = sim.useTool('oxygen_canister');
  assert.equal(o.ok, true);
  assert.equal(o.amount, 50);
  assert.equal(sim.sub.oxygen, 170);
  assert.equal(sim.tools.oxygen_canister, 0);
  assert.equal(sim.toolsUsed.oxygen_canister, 1);
  const empty = sim.useTool('oxygen_canister');
  assert.equal(empty.ok, false);
  assert.equal(empty.reason, 'empty');
  assert.equal(sim.tools.oxygen_canister, 0);

  const r = sim.useTool('repair_kit');
  assert.equal(r.ok, true);
  assert.equal(r.amount, 35);
  assert.equal(sim.sub.hull, 75);
  assert.equal(sim.tools.repair_kit, 0);
  // At max hull the tool is refused without consuming stock.
  const simFull = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true }, sim: { tools: { oxygen_canister: 1, repair_kit: 1, decoy_beacon: 1 } } }).sim;
  assert.equal(simFull.useTool('oxygen_canister').reason, 'full');
  assert.equal(simFull.useTool('repair_kit').reason, 'full');
  assert.equal(simFull.tools.oxygen_canister, 1);
  assert.equal(simFull.tools.repair_kit, 1);

  // Decoy: only one active, consumed, expires after 7s and emits repeated noises.
  const simD = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true }, sim: { tools: { decoy_beacon: 2 } } }).sim;
  simD.drainEvents();
  const d1 = simD.useTool('decoy_beacon');
  assert.equal(d1.ok, true);
  assert.equal(simD.decoys.length, 1);
  assert.equal(simD.tools.decoy_beacon, 1);
  assert.equal(simD.stats.decoysDeployed, 1);
  const d2 = simD.useTool('decoy_beacon');
  assert.equal(d2.ok, false);
  assert.equal(d2.reason, 'active');
  assert.equal(simD.tools.decoy_beacon, 1);
  step(simD, 1.0);
  assert.equal(simD.decoys.length, 1);
  step(simD, 6.2);
  assert.equal(simD.decoys.length, 0);
  const evs = simD.drainEvents();
  assert.ok(evs.some((e) => e.type === 'tool_used' && e.tool === 'decoy_beacon'));
  assert.ok(evs.some((e) => e.type === 'decoy_expired'));

  const result = simD.getResult();
  assert.deepEqual(result.toolsLeft, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 1 });
  assert.deepEqual(result.toolsUsed, { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 1 });
  assert.equal(result.stats.toolsUsed, 1);
});

test('decoy diverts a chasing anglerfish away from a dark, distant sub', () => {
  const { sim } = newSim('sulfur_rift', GUIDED_SEED, { map: { guided: true }, sim: { tools: { decoy_beacon: 1 } } });
  const cr = sim.creatures[0];
  // Open water near the spawn anchorage.
  cr.x = 860;
  cr.y = 610;
  cr.waypoints = [{ x: 860, y: 610 }];
  cr.waypointIndex = 0;
  cr.state = 'chase';
  cr.hasChased = true;
  cr.lastSeen = { x: 600, y: 610 };
  cr.loseTimer = 0;
  sim.sub.x = 600;
  sim.sub.y = 610;
  sim.sub.lightOn = false;
  const deployed = sim.useTool('decoy_beacon');
  assert.equal(deployed.ok, true);
  // Player slips away in the dark; the beacon keeps pulsing at (600,610).
  sim.sub.x = 120;
  sim.sub.y = 1120;
  sim.sub.lightOn = false;
  step(sim, 2.5);
  assert.equal(cr.state, 'chase');
  assert.ok(dist(cr.x, cr.y, 600, 610) < 95, `anglerfish should be drawn to the decoy, at ${cr.x.toFixed(0)},${cr.y.toFixed(0)}`);
  assert.ok(dist(cr.x, cr.y, sim.sub.x, sim.sub.y) > 400);
  // After the decoy expires + 5s lose timer, the predator gives up.
  step(sim, 10.2);
  assert.notEqual(cr.state, 'chase');
  const evs = sim.drainEvents();
  assert.ok(evs.some((e) => e.type === 'creature_lost' && e.reason === 'lost'));
});

// ------------------------------------------------------------------------- warden

test('ruin warden: heavier stats, 30-damage bite and territory leash at 330px', () => {
  assert.equal(CREATURE_TYPES.warden.chaseSpeed, 130);
  assert.equal(CREATURE_TYPES.warden.touchDamage, 30);
  assert.equal(CREATURE_TYPES.warden.loseTime, 3.5);
  assert.equal(CREATURE_TYPES.warden.biteRecover, 1.5);
  assert.equal(CREATURE_TYPES.warden.territoryRadius, 330);

  // Bite damage and invulnerability.
  const a = newSim('crystal_abyss', 'warden-bite');
  const w = a.sim.creatures[0];
  assert.equal(w.type, 'warden');
  assert.equal(a.sim.creatures.length, 3, 'one warden + two jellies');
  a.sim.creatures.slice(1).forEach((j) => { j.state = 'cooldown'; j.cooldown = 999; });
  // Stay inside the warden's territory around the ruin (otherwise the leash triggers first).
  a.sim.sub.x = w.home.x + 200;
  a.sim.sub.y = w.home.y;
  w.x = a.sim.sub.x + 34;
  w.y = a.sim.sub.y;
  w.waypoints = [{ x: w.x, y: w.y }];
  w.waypointIndex = 0;
  w.state = 'chase';
  w.hasChased = true;
  w.lastSeen = { x: a.sim.sub.x, y: a.sim.sub.y };
  w.loseTimer = 0;
  step(a.sim, 0.05);
  assert.equal(a.sim.sub.hull, 70);
  assert.ok(a.sim.sub.invuln > 1.3);
  assert.ok(w.biteCooldown > 1.3);
  const bite = a.sim.drainEvents().find((e) => e.type === 'damage' && e.source === 'creature');
  assert.ok(bite);
  assert.equal(bite.amount, 30);
  assert.equal(bite.creatureType, 'warden');

  // Warden sees a lit sub at 200px (under its 220px detection) and gives up when pulled outside territory.
  const b = newSim('crystal_abyss', 'warden-leash');
  const sim = b.sim;
  const w2 = sim.creatures[0];
  sim.creatures.slice(1).forEach((j) => { j.state = 'cooldown'; j.cooldown = 999; });
  const home = w2.home;
  assert.equal(w2.territoryRadius, 330);
  w2.x = home.x + 280;
  w2.y = home.y;
  w2.waypoints = [{ x: w2.x, y: w2.y }];
  w2.waypointIndex = 0;
  sim.sub.x = home.x + 300; // 300 from home, 20px from warden
  sim.sub.y = home.y;
  sim.sub.lightOn = true;
  sim.update(DT, { aim: { x: w2.x, y: w2.y } });
  assert.equal(w2.state, 'suspicious');
  w2.x = home.x + 286;
  w2.y = home.y;
  step(sim, CREATURE_TYPES.warden.alertTime + 0.1, { aim: { x: w2.x, y: w2.y } });
  assert.equal(w2.state, 'chase');
  sim.drainEvents();
  // Lure it just outside the 330px territory radius, with the player 40px beyond it.
  w2.state = 'chase';
  w2.x = home.x + 329;
  w2.y = home.y;
  w2.lastSeen = { x: home.x + 400, y: home.y };
  w2.loseTimer = 0;
  w2.biteCooldown = 9;
  sim.sub.biteCooldown = 0;
  sim.sub.x = home.x + 400;
  sim.sub.y = home.y;
  sim.update(DT, { aim: { x: sim.sub.x, y: sim.sub.y } });
  assert.notEqual(w2.state, 'chase', 'leaving 330px territory must end the chase');
  assert.equal(w2.state, 'return');
  const ev = sim.drainEvents().find((e) => e.type === 'creature_lost');
  assert.ok(ev);
  assert.equal(ev.reason, 'territory');
  assert.equal(ev.creatureType, 'warden');
  assert.equal(sim.records.closeCalls, 1);
});

// ------------------------------------------------------------------------- jelly

test('electric jelly: charges 0.9s, discharges for 15 damage in 100px, can be dodged and respects darkness', () => {
  const { sim } = newSim('kelp_labyrinth', 'jelly-test');
  assert.equal(sim.creatures[0].type, 'anglerfish');
  const jellies = sim.creatures.filter((c) => c.type === 'jelly');
  assert.equal(jellies.length, 4);

  // --- Hit case
  isolateJellies(sim, sim.creatures.indexOf(jellies[0]));
  const j = jellies[0];
  sim.update(DT, {}); // let the jelly drift to its current anchor position
  sim.sub.lightOn = true;
  sim.sub.x = j.x + 80;
  sim.sub.y = j.y;
  sim.drainEvents();
  sim.update(DT, {});
  assert.equal(j.state, 'charging');
  let evs = sim.drainEvents();
  assert.ok(evs.some((e) => e.type === 'jelly_charge'));
  // Stay in range for the rest of the 0.9s charge.
  j.x = sim.sub.x - 80;
  j.y = sim.sub.y;
  step(sim, 0.95);
  evs = sim.drainEvents();
  const discharge = evs.find((e) => e.type === 'jelly_discharge');
  assert.ok(discharge);
  assert.equal(discharge.hit, true);
  assert.equal(sim.sub.hull, 85);
  assert.equal(sim.stats.jellyShocks, 1);
  assert.equal(j.state, 'cooldown');
  assert.ok(sim.sub.invuln > 0.7);
  // While cooling down, nearby sub isn't zapped again immediately.
  sim.sub.hull = 85;
  sim.update(DT, {});
  assert.equal(sim.sub.hull, 85);
  // After the 2.2s cooldown the jelly retriggers if the sub is still near (step past invuln and cooldown far enough).
  sim.sub.x = j.x + 200;
  sim.sub.y = j.y + 200;
  step(sim, 2.4);
  assert.equal(j.state, 'idle');

  // --- Dodge case
  const simB = newSim('kelp_labyrinth', 'jelly-dodge').sim;
  const jb = simB.creatures.filter((c) => c.type === 'jelly')[1];
  isolateJellies(simB, simB.creatures.indexOf(jb));
  simB.update(DT, {}); // let the jelly drift to its current anchor position
  simB.sub.lightOn = true;
  simB.sub.x = jb.x + 90;
  simB.sub.y = jb.y;
  simB.update(DT, {});
  assert.equal(jb.state, 'charging');
  simB.sub.x = jb.x + 140; // leave 100px discharge radius
  simB.sub.y = jb.y;
  simB.drainEvents();
  step(simB, 1.0);
  const evB = simB.drainEvents().find((e) => e.type === 'jelly_discharge');
  assert.ok(evB);
  assert.equal(evB.hit, false);
  assert.equal(simB.sub.hull, 100);
  assert.equal(simB.stats.jellyShocks, 0);

  // --- Darkness lowers trigger radius to 75px
  const simC = newSim('kelp_labyrinth', 'jelly-dark').sim;
  const jc = simC.creatures.filter((c) => c.type === 'jelly')[2];
  isolateJellies(simC, simC.creatures.indexOf(jc));
  simC.update(DT, {}); // settle drift
  simC.sub.lightOn = false;
  simC.sub.x = jc.x + 100;
  simC.sub.y = jc.y;
  simC.update(DT, {});
  simC.update(DT, {});
  assert.equal(jc.state, 'idle');
  simC.sub.x = jc.x + 70;
  simC.sub.y = jc.y;
  simC.update(DT, {});
  assert.equal(jc.state, 'charging');
});

test('multi-creature sim: jellies ignore decoys and sonar noise, and extraction freezes jellies', () => {
  const { sim } = newSim('crystal_abyss', 'jelly-freeze');
  const [warden, j1, j2] = sim.creatures;
  assert.equal(warden.type, 'warden');
  assert.equal(j1.type, 'jelly');
  assert.equal(j2.type, 'jelly');
  j1.state = 'idle';
  j1.cooldown = 0;
  sim.emitNoise(j1.x + 20, j1.y, 600, 'decoy');
  assert.equal(j1.state, 'idle', 'jellies must ignore noise and decoys');
  // Enter extraction: creatures/jellies must stop updating.
  sim.sub.x = sim.map.spawn.x;
  sim.sub.y = sim.map.spawn.y;
  const start = sim.requestExtract();
  assert.equal(start.ok, true);
  sim.sub.x = j1.x + 40;
  sim.sub.y = j1.y;
  step(sim, 0.5, {});
  assert.equal(j1.state, 'idle');
  assert.equal(j1.stateTime, 0);
  assert.equal(sim.sub.hull, 100);
});
