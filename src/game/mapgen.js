// Procedural dive map generator: biome template + seeded fixtures + connectivity validation.
import { WORLD, SUB_BASE, CREATURE, clamp, dist } from '../core/config.js';
import { ITEMS, ITEM_IDS } from '../core/items.js';
import { RNG } from '../core/rng.js';
import { BIOMES, BIOME_IDS, getBiome } from '../core/biomes.js';

const CELL = 16;
const SUB_RADIUS = SUB_BASE.radius;
const TAU = Math.PI * 2;

const WRECK_NAMES = ['SS MERCURY', 'MV CALYPSO', 'THE RUSTED LADY', 'SS ORPHEUS', 'MV HALCYON', 'THE GLOOM'];

const DECOR_KINDS = {
  sulfur: ['kelp', 'kelp', 'grass', 'coral', 'coral', 'sponge', 'pebble', 'pebble', 'shell', 'anemone', 'bone'],
  kelp: ['kelp', 'kelp', 'kelp', 'red_kelp', 'red_kelp', 'grass', 'grass', 'coral', 'coral', 'anemone', 'anemone', 'shell', 'sponge', 'pebble'],
  crystal: ['crystal_spire', 'crystal_spire', 'rune_stone', 'violet_coral', 'violet_coral', 'anemone', 'sponge', 'pebble', 'bone', 'red_kelp', 'grass']
};

function rotateLocal(ox, oy, angle, along, lateral) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [ox + along * c - lateral * s, oy + along * s + lateral * c];
}

function buildWreck(x, y, angle, name, seed) {
  const collision = [-58, 0, 58].map((along) => {
    const [cx, cy] = rotateLocal(x, y, angle, along, 0);
    return { x: cx, y: cy, r: 36, kind: 'wreck', wreck: name };
  });
  return { x, y, angle, name, seed, length: 196, width: 68, collision };
}

function buildRuin(x, y) {
  const pillars = [
    [x - 42, y - 42],
    [x + 42, y - 42],
    [x - 42, y + 42],
    [x + 42, y + 42]
  ].map(([px, py], i) => ({ x: px, y: py, r: 18, kind: 'pillar', pillar: i, broken: i === 1 }));
  return { x, y, r: 122, pillars, altar: { x, y, r: 27 } };
}

function buildAllObstacles(map) {
  const obs = [];
  for (const w of map.wrecks) obs.push(...w.collision);
  for (const p of map.ruins[0].pillars) obs.push(p);
  obs.push({ ...map.ruins[0].altar, kind: 'altar' });
  for (const r of map.rocks) obs.push(r);
  return obs;
}

function addLoot(map, type, x, y, origin, meta = {}) {
  const def = ITEMS[type];
  if (!def) throw new Error(`Unknown loot type: ${type}`);
  const uid = `loot_${String(map.loot.length + 1).padStart(2, '0')}`;
  map.loot.push({
    uid,
    type,
    x: clamp(Math.round(x * 10) / 10, 64, WORLD.width - 64),
    y: clamp(Math.round(y * 10) / 10, 64, WORLD.height - 64),
    hidden: true,
    origin,
    size: def.size,
    rarity: def.rarity,
    value: def.value,
    ...meta
  });
}

function addWreckLoot(map, wreck, entries, origin) {
  for (const entry of entries) {
    if (!entry) continue;
    const { type, along, lateral, extra = {} } = entry;
    const [x, y] = rotateLocal(wreck.x, wreck.y, wreck.angle, along, lateral);
    addLoot(map, type, x, y, origin, extra);
  }
}

function weightedPick(rng, weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = rng.next() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function inBounds(x, y, margin = 64) {
  return x >= margin && x <= WORLD.width - margin && y >= margin && y <= WORLD.height - margin;
}

/** Finds a clear spot near an anchor, first trying a jittered sample then rings around it. */
function sampleFree(rng, anchor, jitter, test) {
  const bx = anchor.x + (jitter ? rng.float(-jitter, jitter) : 0);
  const by = anchor.y + (jitter ? rng.float(-jitter, jitter) : 0);
  if (test(bx, by)) return { x: bx, y: by };
  for (let i = 0; i < 36; i++) {
    const a = rng.float(0, TAU);
    const r = rng.float(18, 120);
    const x = bx + Math.cos(a) * r;
    const y = by + Math.sin(a) * r;
    if (test(x, y)) return { x, y };
  }
  for (const r of [130, 160, 190, 220]) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const x = bx + Math.cos(a) * r;
      const y = by + Math.sin(a) * r;
      if (test(x, y)) return { x, y };
    }
  }
  return null;
}

function isClearForRock(map, rock, opts) {
  const { spawn, waypoints, vents, ruin, wreckSpots, stations, jellies } = opts;
  const margin = 66;
  if (rock.x - rock.r < margin || rock.x + rock.r > WORLD.width - margin) return false;
  if (rock.y - rock.r < margin || rock.y + rock.r > WORLD.height - margin) return false;
  if (dist(rock.x, rock.y, spawn.x, spawn.y) < rock.r + 250) return false;
  for (const item of map.loot) {
    if (dist(rock.x, rock.y, item.x, item.y) < rock.r + 74) return false;
  }
  for (const [wx, wy] of wreckSpots) {
    if (dist(rock.x, rock.y, wx, wy) < rock.r + 128) return false;
  }
  if (dist(rock.x, rock.y, ruin.x, ruin.y) < rock.r + 156) return false;
  for (const wp of waypoints) {
    if (dist(rock.x, rock.y, wp.x, wp.y) < rock.r + 98) return false;
  }
  for (const v of vents) {
    if (dist(rock.x, rock.y, v.x, v.y) < rock.r + 66) return false;
  }
  for (const s of stations) {
    if (dist(rock.x, rock.y, s.x, s.y) < rock.r + 78) return false;
  }
  for (const jl of jellies) {
    if (dist(rock.x, rock.y, jl.x, jl.y) < rock.r + 46) return false;
  }
  for (const other of map.rocks) {
    const d = dist(rock.x, rock.y, other.x, other.y);
    if (d < (rock.r + other.r) * 0.72) return false;
  }
  return true;
}

function scatterSpot(rng, bounds, map, spawn, waypoints) {
  const { xMin, xMax, yMin, yMax, clearance = 46 } = bounds;
  for (let i = 0; i < 60; i++) {
    const x = rng.float(xMin, xMax);
    const y = rng.float(yMin, yMax);
    if (!inBounds(x, y, 70)) continue;
    if (dist(x, y, spawn.x, spawn.y) < 120) continue;
    if (dist(x, y, map.ruins[0].x, map.ruins[0].y) < 150) continue;
    if (waypoints.some((w) => dist(x, y, w.x, w.y) < 58)) continue;
    if (map.wrecks.some((w) => w.collision.some((o) => dist(x, y, o.x, o.y) < o.r + clearance + 14))) continue;
    if (map.loot.some((l) => dist(x, y, l.x, l.y) < 42)) continue;
    if (map.supplyStations.some((s) => dist(x, y, s.x, s.y) < 86)) continue;
    if (map.jellies.some((j) => dist(x, y, j.x, j.y) < 62)) continue;
    if (map.obstacles.some((o) => dist(x, y, o.x, o.y) < o.r + clearance)) continue;
    return { x, y };
  }
  return null;
}

function addDecor(map, rng, biome) {
  const kinds = DECOR_KINDS[biome.decorMode] || DECOR_KINDS.sulfur;
  const target = biome.decorMode === 'kelp' ? 218 + rng.int(0, 24) : biome.decorMode === 'crystal' ? 184 + rng.int(0, 20) : 148 + rng.int(0, 24);
  let attempts = 0;
  while (map.decor.length < target && attempts < target * 4) {
    attempts++;
    const x = rng.float(38, WORLD.width - 38);
    const y = rng.float(38, WORLD.height - 38);
    if (dist(x, y, map.spawn.x, map.spawn.y) < 95) continue;
    // Do not bury supply stations or jellies under dense kelp/rune decorations.
    if (map.supplyStations.some((s) => dist(x, y, s.x, s.y) < 64)) continue;
    if (map.jellies.some((j) => dist(x, y, j.x, j.y) < 52)) continue;
    const inDanger = dist(x, y, map.danger.x, map.danger.y) < 235;
    const inRuin = dist(x, y, map.ruins[0].x, map.ruins[0].y) < 195;
    let kind = rng.pick(kinds);
    if (inDanger && (kind === 'coral' || kind === 'kelp') && rng.chance(0.55)) kind = rng.pick(['bone', 'red_kelp', 'anemone']);
    if (inRuin && biome.decorMode !== 'crystal' && rng.chance(0.55)) kind = rng.pick(['rune_stone', 'violet_coral', 'anemone']);
    if (inRuin && biome.decorMode === 'crystal' && rng.chance(0.45)) kind = rng.pick(['crystal_spire', 'violet_coral', 'rune_stone']);
    map.decor.push({
      kind,
      x,
      y,
      size: rng.float(0.7, 1.45) * (biome.decorMode === 'kelp' && (kind === 'kelp' || kind === 'red_kelp') ? 1.15 : 1),
      rot: rng.float(-0.5, 0.5),
      phase: rng.float(0, TAU),
      seed: rng.int(1, 999999)
    });
  }
}

function placeStations(map, biome, rng, spawn) {
  const stations = [];
  for (let i = 0; i < biome.stationAnchors.length; i++) {
    const anchor = biome.stationAnchors[i];
    const test = (x, y) => {
      if (!inBounds(x, y, 82)) return false;
      if (dist(x, y, spawn.x, spawn.y) < 300) return false;
      if (dist(x, y, map.ruins[0].x, map.ruins[0].y) < 172) return false;
      if (map.wrecks.some((w) => w.collision.some((o) => dist(x, y, o.x, o.y) < o.r + 74))) return false;
      if (stations.some((s) => dist(x, y, s.x, s.y) < 250)) return false;
      if (map.jellies.some((j) => dist(x, y, j.x, j.y) < 74)) return false;
      return true;
    };
    const spot = sampleFree(rng, anchor, biome.stationJitter || 0, test);
    if (spot) stations.push({ id: `supply_${i + 1}`, x: Math.round(spot.x * 10) / 10, y: Math.round(spot.y * 10) / 10, r: 86, used: false });
  }
  return stations;
}

function placeJellies(map, biome, rng, spawn) {
  const jellies = [];
  for (let i = 0; i < biome.jellyAnchors.length; i++) {
    const anchor = biome.jellyAnchors[i];
    const test = (x, y) => {
      if (!inBounds(x, y, 70)) return false;
      if (dist(x, y, spawn.x, spawn.y) < 270) return false;
      if (dist(x, y, map.ruins[0].x, map.ruins[0].y) < 180) return false;
      if (map.wrecks.some((w) => w.collision.some((o) => dist(x, y, o.x, o.y) < o.r + 70))) return false;
      if (map.supplyStations.some((s) => dist(x, y, s.x, s.y) < 76)) return false;
      if (jellies.some((j) => dist(x, y, j.x, j.y) < 120)) return false;
      return true;
    };
    const spot = sampleFree(rng, anchor, biome.jellyJitter || 0, test);
    if (spot) jellies.push({ id: `jelly_${i + 1}`, x: Math.round(spot.x * 10) / 10, y: Math.round(spot.y * 10) / 10 });
  }
  return jellies;
}

function buildMap(rawSeed, guided, legendaryGuaranteed, attempt, biome) {
  const streamKey = biome.id === 'sulfur_rift' ? `abyss:${rawSeed}:${attempt}` : `abyss:${biome.id}:${rawSeed}:${attempt}`;
  const rng = new RNG(streamKey);
  const j = (amp) => (guided ? 0 : rng.float(-amp, amp));
  const spawn = { x: 228, y: 640 };

  const w1x = biome.w1.x + j(biome.w1.jx);
  const w1y = biome.w1.y + j(biome.w1.jy);
  const w1a = biome.w1.angle + j(biome.w1.ja);
  const w2x = biome.w2.x + j(biome.w2.jx);
  const w2y = biome.w2.y + j(biome.w2.jy);
  const w2a = biome.w2.angle + j(biome.w2.ja);
  const ruinX = biome.ruin.x + j(biome.ruin.jx);
  const ruinY = biome.ruin.y + j(biome.ruin.jy);
  const danger = { x: biome.danger.x + j(biome.danger.jx), y: biome.danger.y + j(biome.danger.jy), r: 236 };

  const wrecks = [
    buildWreck(w1x, w1y, w1a, WRECK_NAMES[0], rng.int(1, 99999)),
    buildWreck(w2x, w2y, w2a, WRECK_NAMES[guided ? 1 : rng.int(1, WRECK_NAMES.length - 1)], rng.int(1, 99999))
  ];
  const ruin = buildRuin(ruinX, ruinY);

  const useWarden = biome.primary === 'warden';
  const wpCenter = useWarden ? { x: ruinX, y: ruinY } : danger;
  const wpOffsets = useWarden ? biome.wardenRing : biome.waypointOffsets;
  const waypoints = wpOffsets.map(([dx, dy]) => ({
    x: clamp(wpCenter.x + dx, 80, WORLD.width - 80),
    y: clamp(wpCenter.y + dy, 80, WORLD.height - 80)
  }));
  const vents = [
    { x: danger.x - 10, y: danger.y + 20, r: 30 },
    { x: danger.x + 70, y: danger.y - 30, r: 20 },
    { x: danger.x - 70, y: danger.y + 55, r: 18 }
  ];

  const map = {
    seed: rawSeed,
    biome: biome.id,
    palette: biome.palette,
    zoneLabel: biome.zoneLabel,
    guided,
    legendaryGuaranteed,
    attempt,
    width: WORLD.width,
    height: WORLD.height,
    cols: WORLD.cols,
    rows: WORLD.rows,
    tile: WORLD.tile,
    spawn,
    extraction: { x: spawn.x, y: spawn.y, r: SUB_BASE.extractRadius },
    wrecks,
    ruins: [ruin],
    danger,
    vents,
    rocks: [],
    obstacles: [],
    loot: [],
    decor: [],
    supplyStations: [],
    jellies: [],
    zones: [
      { type: 'safe', x: spawn.x, y: spawn.y, r: 245 },
      { type: 'explore', x: biome.explore.x, y: biome.explore.y, r: biome.explore.r },
      { type: 'wreck', x: wrecks[0].x, y: wrecks[0].y, r: 168 },
      { type: 'danger', x: danger.x, y: danger.y, r: danger.r },
      { type: 'wreck', x: wrecks[1].x, y: wrecks[1].y, r: 168 },
      { type: 'ruin', x: ruin.x, y: ruin.y, r: 206 }
    ],
    creature: {
      type: biome.primary,
      x: waypoints[0].x,
      y: waypoints[0].y,
      waypoints: waypoints.map((w) => ({ ...w })),
      seed: rng.int(1, 999999),
      home: useWarden ? { x: ruinX, y: ruinY } : null,
      territoryRadius: useWarden ? 330 : 0
    },
    legendaryLootUid: null,
    connectivity: null
  };

  map.obstacles = buildAllObstacles(map);
  map.supplyStations = placeStations(map, biome, rng, spawn);
  map.jellies = placeJellies(map, biome, rng, spawn);

  if (guided) {
    // ---- Guided first dive: designed beats from GDD §4.1 (sulfur rift) ----
    addWreckLoot(
      map,
      wrecks[0],
      [
        { type: 'scrap_metal', along: -100, lateral: 62 },
        { type: 'copper_coil', along: 0, lateral: 72 },
        { type: 'old_toolbox', along: 118, lateral: 36 },
        { type: 'gold_watch', along: 118, lateral: -52 }
      ],
      'wreck1'
    );
    addWreckLoot(
      map,
      wrecks[1],
      [
        { type: 'wreck_crate', along: -40, lateral: 74 },
        { type: 'silverware', along: 50, lateral: 76 },
        { type: 'ancient_statue', along: 124, lateral: 40 },
        { type: 'black_box', along: -20, lateral: -74 }
      ],
      'wreck2'
    );
    addLoot(map, 'deep_crystal', ruin.x - 84, ruin.y + 74, 'ruin');
    addLoot(map, 'ancient_relic', ruin.x - 4, ruin.y + 88, 'ruin', { legendary: true });
    map.loot[map.loot.length - 1].uid = 'loot_relic';
    map.legendaryLootUid = 'loot_relic';
    addLoot(map, 'deep_crystal', danger.x + 150, danger.y + 106, 'danger');
    addLoot(map, 'scrap_metal', 345, 596, 'scatter');
    addLoot(map, 'copper_coil', 356, 704, 'scatter');
    addLoot(map, 'scrap_metal', 505, 716, 'scatter');
    addLoot(map, 'copper_coil', 486, 456, 'scatter');
    addLoot(map, 'old_toolbox', 842, 628, 'scatter');
    addLoot(map, 'scrap_metal', 890, 430, 'scatter');
  } else {
    // ---- Random dives: seeded composition, biome-biased ----
    const bias = biome.lootBias;
    const commons = ['scrap_metal', 'copper_coil', 'old_toolbox'];
    const fines = ['wreck_crate', 'silverware'];
    const rares = ['gold_watch', 'ancient_statue', 'black_box'];
    const weighted = (weights) => weightedPick(rng, weights);

    const w1Common1 = weighted({ scrap_metal: 34, copper_coil: 28, old_toolbox: 18 });
    const w1Common2 = weighted({ scrap_metal: 34, copper_coil: 28, old_toolbox: 18 });
    const w1Fine = rng.pick(fines);
    const w1RareChance = bias === 'crystal' ? 0.78 : bias === 'kelp' ? 0.72 : 0.62;
    const w1Rare = rng.chance(w1RareChance) ? rng.pick(rares) : rng.pick(bias === 'kelp' ? fines : commons);
    addWreckLoot(
      map,
      wrecks[0],
      [
        { type: w1Common1, along: -100, lateral: 62 },
        { type: w1Common2, along: 0, lateral: 70 },
        { type: w1Rare, along: 118, lateral: -52 },
        { type: w1Fine, along: 118, lateral: 36 }
      ],
      'wreck1'
    );

    const w2Fine = rng.pick(fines);
    const w2Rare = rng.pick(rares);
    const w2OtherChance = bias === 'sulfur_rift' ? 0.55 : 0.68;
    const w2Other = rng.chance(w2OtherChance) ? rng.pick(rares) : rng.pick(bias === 'kelp' ? [...fines, 'old_toolbox'] : [...fines, ...commons]);
    const w2Common = rng.pick(commons);
    addWreckLoot(
      map,
      wrecks[1],
      [
        { type: w2Fine, along: -40, lateral: 74 },
        { type: w2Fine === 'wreck_crate' ? w2Other : w2Common, along: 50, lateral: 76 },
        { type: w2Rare, along: 124, lateral: 40 },
        { type: w2Other, along: -20, lateral: -74 }
      ],
      'wreck2'
    );

    const includeRelic = legendaryGuaranteed || rng.chance(0.45);
    addLoot(map, 'deep_crystal', ruin.x - 84, ruin.y + 74, 'ruin');
    if (includeRelic) {
      addLoot(map, 'ancient_relic', ruin.x - 4, ruin.y + 88, 'ruin', { legendary: true });
      map.loot[map.loot.length - 1].uid = 'loot_relic';
      map.legendaryLootUid = 'loot_relic';
      const extraRare = bias === 'crystal' ? 'deep_crystal' : bias === 'kelp' ? rng.pick(['ancient_statue', 'silverware', 'black_box']) : rng.pick(['ancient_statue', 'black_box', 'gold_watch', 'deep_crystal']);
      addLoot(map, extraRare, ruin.x + 86, ruin.y + 72, 'ruin');
    } else {
      const extraRare = bias === 'kelp' ? rng.pick(['silverware', 'ancient_statue', 'gold_watch']) : rng.pick(['ancient_statue', 'black_box', 'gold_watch']);
      addLoot(map, extraRare, ruin.x - 4, ruin.y + 88, 'ruin');
      addLoot(map, 'deep_crystal', ruin.x + 86, ruin.y + 72, 'ruin');
    }
    let dangerBait;
    if (bias === 'crystal') dangerBait = 'deep_crystal';
    else if (bias === 'kelp') dangerBait = rng.chance(0.45) ? 'deep_crystal' : rng.pick(['silverware', 'black_box', 'ancient_statue']);
    else dangerBait = rng.chance(0.7) ? 'deep_crystal' : 'ancient_statue';
    addLoot(map, dangerBait, danger.x + 150, danger.y + 106, 'danger');

    const scatterWeights = biome.scatterWeights || BIOMES.sulfur_rift.scatterWeights;
    for (const region of biome.scatterRegions) {
      const spot = scatterSpot(rng, region, map, spawn, waypoints);
      if (!spot) continue;
      const type = weightedPick(rng, scatterWeights);
      addLoot(map, type, spot.x, spot.y, 'scatter');
    }
  }

  // ---- Rocks ----
  const wreckSpots = wrecks.flatMap((w) => w.collision.map((c) => [c.x, c.y]));
  const rockKinds = [];
  for (const [kind, count] of Object.entries(biome.rockBias)) {
    for (let i = 0; i < count; i++) rockKinds.push(kind);
  }
  let rockAttempts = 0;
  const baseObstacleCount = map.obstacles.length;
  const rockTarget = (guided ? 25 : biome.rockTarget) + (biome.rockExtra ? rng.int(0, biome.rockExtra) : 0);
  const rockOpts = { spawn, waypoints, vents, ruin, wreckSpots, stations: map.supplyStations, jellies: map.jellies };
  while (map.obstacles.length < baseObstacleCount + rockTarget && rockAttempts < 2400) {
    rockAttempts++;
    const kind = rng.pick(rockKinds);
    const radius = kind === 'basalt' ? rng.float(42, 60) : kind === 'red_rock' ? rng.float(28, 50) : rng.float(22, 46);
    const rock = {
      x: rng.float(0, WORLD.width),
      y: rng.float(0, WORLD.height),
      r: Math.round(radius),
      kind,
      seed: rng.int(1, 999999),
      solid: true
    };
    if (!isClearForRock(map, rock, rockOpts)) continue;
    map.rocks.push(rock);
    map.obstacles.push(rock);
  }

  addDecor(map, rng, biome);

  map.zones.forEach((z, i) => {
    z.id = `zone_${i}`;
  });

  return map;
}

/** Grid BFS connectivity validation (GDD §2.3: every generated map must be validated). */
export function analyzeConnectivity(map, options = {}) {
  const { cell = CELL, subRadius = SUB_RADIUS, clearance = 1, armReach = SUB_BASE.armRange + 8 } = options;
  const cols = Math.ceil(map.width / cell);
  const rows = Math.ceil(map.height / cell);
  const blocked = new Uint8Array(cols * rows);
  const margin = subRadius + 8;

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const cx = (gx + 0.5) * cell;
      const cy = (gy + 0.5) * cell;
      let isBlocked = cx < margin || cx > map.width - margin || cy < margin || cy > map.height - margin;
      if (!isBlocked) {
        for (const o of map.obstacles) {
          const dx = cx - o.x;
          const dy = cy - o.y;
          const rr = o.r + subRadius + clearance;
          if (dx * dx + dy * dy < rr * rr) {
            isBlocked = true;
            break;
          }
        }
      }
      blocked[gy * cols + gx] = isBlocked ? 1 : 0;
    }
  }

  const cellOf = (x, y) => {
    const gx = clamp(Math.floor(x / cell), 0, cols - 1);
    const gy = clamp(Math.floor(y / cell), 0, rows - 1);
    return [gx, gy];
  };

  const [sx, sy] = cellOf(map.spawn.x, map.spawn.y);
  const visited = new Uint8Array(cols * rows);
  const queueX = new Int32Array(cols * rows);
  const queueY = new Int32Array(cols * rows);
  let head = 0;
  let tail = 0;
  let spawnReachable = false;
  if (!blocked[sy * cols + sx]) {
    spawnReachable = true;
    visited[sy * cols + sx] = 1;
    queueX[tail] = sx;
    queueY[tail] = sy;
    tail++;
  }
  while (head < tail) {
    const x = queueX[head];
    const y = queueY[head];
    head++;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const idx = ny * cols + nx;
      if (blocked[idx] || visited[idx]) continue;
      visited[idx] = 1;
      queueX[tail] = nx;
      queueY[tail] = ny;
      tail++;
    }
  }

  let reachableCells = 0;
  let totalFree = 0;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const idx = gy * cols + gx;
      if (!blocked[idx]) totalFree++;
      if (visited[idx]) reachableCells++;
    }
  }

  const hasReachableWithin = (x, y, radius) => {
    const radiusSq = radius * radius;
    const minX = Math.max(0, Math.floor((x - radius) / cell));
    const maxX = Math.min(cols - 1, Math.floor((x + radius) / cell));
    const minY = Math.max(0, Math.floor((y - radius) / cell));
    const maxY = Math.min(rows - 1, Math.floor((y + radius) / cell));
    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        if (!visited[gy * cols + gx]) continue;
        const cx = (gx + 0.5) * cell;
        const cy = (gy + 0.5) * cell;
        if ((cx - x) * (cx - x) + (cy - y) * (cy - y) <= radiusSq) return true;
      }
    }
    return false;
  };

  const unreachableLoot = [];
  for (const item of map.loot) {
    if (!hasReachableWithin(item.x, item.y, armReach + item.size * 2)) {
      unreachableLoot.push(item.uid);
    }
  }
  const extractionReachable = hasReachableWithin(map.extraction.x, map.extraction.y, map.extraction.r - 12);
  const creatureReachable = map.creature.waypoints.every((wp) => hasReachableWithin(wp.x, wp.y, CREATURE.radius + 34));
  const stationsReachable = (map.supplyStations || []).every((s) => hasReachableWithin(s.x, s.y, s.r - 14));

  return {
    ok: spawnReachable && extractionReachable && unreachableLoot.length === 0 && creatureReachable && stationsReachable,
    spawnReachable,
    extractionReachable,
    creatureReachable,
    stationsReachable,
    unreachableLoot,
    reachableCells,
    totalFree,
    reachableRatio: totalFree ? reachableCells / totalFree : 0
  };
}

/**
 * Generate a complete, validated dive map.
 * @param {string|number} seed
 * @param {{guided?: boolean, legendaryGuaranteed?: boolean, biome?: string}} options
 */
export function generateMap(seed, options = {}) {
  const guided = Boolean(options.guided);
  const legendaryGuaranteed = Boolean(options.legendaryGuaranteed);
  const biome = getBiome(options.biome);
  let last = null;
  for (let attempt = 0; attempt < 16; attempt++) {
    const map = buildMap(seed, guided, legendaryGuaranteed, attempt, biome);
    const connectivity = analyzeConnectivity(map);
    map.connectivity = connectivity;
    last = map;
    if (connectivity.ok) break;
  }
  return last;
}

export function zoneForPoint(map, x, y) {
  let best = null;
  for (const zone of map.zones) {
    const d = dist(x, y, zone.x, zone.y);
    if (d <= zone.r && (!best || zone.r < best.r)) best = zone;
  }
  if (!best) return { type: 'explore', id: 'wild' };
  return best;
}

export function describeMapForTests(map) {
  return {
    seed: map.seed,
    biome: map.biome,
    guided: map.guided,
    loot: map.loot.length,
    rocks: map.rocks.length,
    legendary: Boolean(map.legendaryLootUid),
    connectivity: map.connectivity
  };
}

export { ITEM_IDS, BIOME_IDS };
