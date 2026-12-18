// Procedural dive map generator: fixed template rules + seeded randomised fixtures + connectivity check.
import { WORLD, SUB_BASE, CREATURE, ECONOMY, clamp, dist } from '../core/config.js';
import { ITEMS, ITEM_IDS } from '../core/items.js';
import { RNG } from '../core/rng.js';

const CELL = 16;
const SUB_RADIUS = SUB_BASE.radius;

const WRECK_NAMES = ['SS MERCURY', 'MV CALYPSO', 'THE RUSTED LADY', 'SS ORPHEUS', 'MV HALCYON', 'THE GLOOM'];

const SCATTER_WEIGHTS = {
  scrap_metal: 30,
  copper_coil: 24,
  old_toolbox: 16,
  wreck_crate: 5,
  silverware: 4,
  gold_watch: 2,
  ancient_statue: 1,
  black_box: 1
};

const ROCK_KINDS = ['rock', 'rock', 'basalt', 'basalt', 'red_rock'];

function rotateLocal(ox, oy, angle, along, lateral) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // +lateral is the right-hand side (downwards when facing +x).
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

function isClearForRock(map, rock, opts) {
  const { spawn, waypoints, vents, ruin, wreckSpots } = opts;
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
  for (const other of map.rocks) {
    const d = dist(rock.x, rock.y, other.x, other.y);
    if (d < (rock.r + other.r) * 0.72) return false;
  }
  return true;
}

function scatterSpot(rng, bounds, map, spawn, waypoints) {
  const { xMin, xMax, yMin, yMax, clearance = 46 } = bounds;
  for (let i = 0; i < 50; i++) {
    const x = rng.float(xMin, xMax);
    const y = rng.float(yMin, yMax);
    if (dist(x, y, spawn.x, spawn.y) < 120) continue;
    if (dist(x, y, map.ruins[0].x, map.ruins[0].y) < 150) continue;
    if (waypoints.some((w) => dist(x, y, w.x, w.y) < 58)) continue;
    if (map.wrecks.some((w) => w.collision.some((o) => dist(x, y, o.x, o.y) < o.r + clearance + 14))) continue;
    if (map.loot.some((l) => dist(x, y, l.x, l.y) < 42)) continue;
    if (map.obstacles.some((o) => dist(x, y, o.x, o.y) < o.r + clearance)) continue;
    return { x, y };
  }
  return null;
}

function addDecor(map, rng) {
  const kinds = ['kelp', 'kelp', 'grass', 'coral', 'coral', 'sponge', 'pebble', 'pebble', 'shell', 'anemone', 'bone'];
  const target = 148 + rng.int(0, 24);
  let attempts = 0;
  while (map.decor.length < target && attempts < target * 4) {
    attempts++;
    const x = rng.float(38, WORLD.width - 38);
    const y = rng.float(38, WORLD.height - 38);
    // Keep spawn pad and immediate wreck decks tidy.
    if (dist(x, y, map.spawn.x, map.spawn.y) < 95) continue;
    const inDanger = dist(x, y, map.danger.x, map.danger.y) < 235;
    let kind = rng.pick(kinds);
    if (inDanger && (kind === 'coral' || kind === 'kelp') && rng.chance(0.55)) kind = rng.pick(['bone', 'red_kelp', 'anemone']);
    if (dist(x, y, map.ruins[0].x, map.ruins[0].y) < 190 && rng.chance(0.5)) kind = rng.pick(['rune_stone', 'violet_coral', 'anemone']);
    map.decor.push({
      kind,
      x,
      y,
      size: rng.float(0.7, 1.45),
      rot: rng.float(-0.5, 0.5),
      phase: rng.float(0, Math.PI * 2),
      seed: rng.int(1, 999999)
    });
  }
}

function buildMap(rawSeed, guided, legendaryGuaranteed, attempt) {
  const rng = new RNG(`abyss:${rawSeed}:${attempt}`);
  const j = (amp) => (guided ? 0 : rng.float(-amp, amp));
  const spawn = { x: 228, y: 640 };

  const w1x = 690 + j(46);
  const w1y = 495 + j(48);
  const w1a = -0.24 + j(0.1);
  const w2x = 1090 + j(42);
  const w2y = 325 + j(34);
  const w2a = 0.18 + j(0.1);
  const ruinX = 1705 + j(42);
  const ruinY = 400 + j(36);
  const danger = { x: 1125 + j(34), y: 820 + j(30), r: 236 };

  const wrecks = [
    buildWreck(w1x, w1y, w1a, WRECK_NAMES[0], rng.int(1, 99999)),
    buildWreck(w2x, w2y, w2a, WRECK_NAMES[guided ? 1 : rng.int(1, WRECK_NAMES.length - 1)], rng.int(1, 99999))
  ];
  const ruin = buildRuin(ruinX, ruinY);

  // Anglerfish patrol loop: hovers around the danger zone and brushes the northern wreck on each lap.
  const wpOffsets = [
    [-55, 10],
    [155, -38],
    [212, -196],
    [48, -268],
    [-92, -138]
  ];
  const waypoints = wpOffsets.map(([dx, dy]) => ({ x: danger.x + dx, y: danger.y + dy }));
  const vents = [
    { x: danger.x - 10, y: danger.y + 20, r: 30 },
    { x: danger.x + 70, y: danger.y - 30, r: 20 },
    { x: danger.x - 70, y: danger.y + 55, r: 18 }
  ];

  const map = {
    seed: rawSeed,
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
    zones: [
      { type: 'safe', x: spawn.x, y: spawn.y, r: 245 },
      { type: 'explore', x: 520, y: 650, r: 340 },
      { type: 'wreck', x: wrecks[0].x, y: wrecks[0].y, r: 168 },
      { type: 'danger', x: danger.x, y: danger.y, r: danger.r },
      { type: 'wreck', x: wrecks[1].x, y: wrecks[1].y, r: 168 },
      { type: 'ruin', x: ruin.x, y: ruin.y, r: 206 }
    ],
    creature: {
      x: waypoints[0].x,
      y: waypoints[0].y,
      waypoints: waypoints.map((w) => ({ ...w })),
      seed: rng.int(1, 999999)
    },
    legendaryLootUid: null,
    connectivity: null
  };

  // Seed the fixed structures so loot/rock placement can honour them.
  map.obstacles = buildAllObstacles(map);

  if (guided) {
    // ---- Guided first dive: designed beats from GDD §4.1 ----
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
    // Starter trail: sonar from spawn immediately pings the first two.
    addLoot(map, 'scrap_metal', 345, 596, 'scatter');
    addLoot(map, 'copper_coil', 356, 704, 'scatter');
    addLoot(map, 'scrap_metal', 505, 716, 'scatter');
    addLoot(map, 'copper_coil', 486, 456, 'scatter');
    addLoot(map, 'old_toolbox', 842, 628, 'scatter');
    addLoot(map, 'scrap_metal', 890, 430, 'scatter');
  } else {
    // ---- Random dives: seeded composition inside the same ruleset ----
    const commons = ['scrap_metal', 'copper_coil', 'old_toolbox'];
    const fines = ['wreck_crate', 'silverware'];
    const rares = ['gold_watch', 'ancient_statue', 'black_box'];
    const weighted = (weights) => weightedPick(rng, weights);

    const w1Common1 = weighted({ scrap_metal: 34, copper_coil: 28, old_toolbox: 18 });
    const w1Common2 = weighted({ scrap_metal: 34, copper_coil: 28, old_toolbox: 18 });
    const w1Fine = rng.pick(fines);
    const w1Rare = rng.chance(0.62) ? rng.pick(rares) : rng.pick(commons);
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
    const w2Other = rng.chance(0.55) ? rng.pick(rares) : rng.pick([...fines, ...commons]);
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
      const extraRare = rng.pick(['ancient_statue', 'black_box', 'gold_watch', 'deep_crystal']);
      addLoot(map, extraRare, ruin.x + 86, ruin.y + 72, 'ruin');
    } else {
      const extraRare = rng.pick(['ancient_statue', 'black_box', 'gold_watch']);
      addLoot(map, extraRare, ruin.x - 4, ruin.y + 88, 'ruin');
      addLoot(map, 'deep_crystal', ruin.x + 86, ruin.y + 72, 'ruin');
    }
    addLoot(map, rng.chance(0.7) ? 'deep_crystal' : 'ancient_statue', danger.x + 150, danger.y + 106, 'danger');

    const scatterRegions = [
      { xMin: 300, xMax: 450, yMin: 470, yMax: 810 },
      { xMin: 330, xMax: 560, yMin: 400, yMax: 880 },
      { xMin: 450, xMax: 820, yMin: 560, yMax: 900 },
      { xMin: 460, xMax: 860, yMin: 170, yMax: 400 },
      { xMin: 800, xMax: 1020, yMin: 470, yMax: 680 },
      { xMin: 1260, xMax: 1580, yMin: 180, yMax: 380 },
      { xMin: 1400, xMax: 1850, yMin: 780, yMax: 1080 },
      { xMin: 760, xMax: 1040, yMin: 120, yMax: 280 }
    ];
    for (const region of scatterRegions) {
      const spot = scatterSpot(rng, region, map, spawn, waypoints);
      if (!spot) continue;
      const type = weightedPick(rng, SCATTER_WEIGHTS);
      addLoot(map, type, spot.x, spot.y, 'scatter');
    }
  }

  // ---- Rocks ----
  const wreckSpots = wrecks.flatMap((w) => w.collision.map((c) => [c.x, c.y]));
  let rockAttempts = 0;
  const baseObstacleCount = map.obstacles.length;
  const rockTarget = guided ? 25 : 24 + rng.int(0, 6);
  while (map.obstacles.length < baseObstacleCount + rockTarget && rockAttempts < 1600) {
    rockAttempts++;
    const kind = rng.pick(ROCK_KINDS);
    const radius = kind === 'basalt' ? rng.float(42, 60) : rng.float(22, 46);
    const rock = {
      x: rng.float(0, WORLD.width),
      y: rng.float(0, WORLD.height),
      r: Math.round(radius),
      kind,
      seed: rng.int(1, 999999),
      solid: true
    };
    if (!isClearForRock(map, rock, { spawn, waypoints, vents, ruin, wreckSpots })) continue;
    map.rocks.push(rock);
    map.obstacles.push(rock);
  }

  // A handful of decorative non-solid rubble piles for texture.
  addDecor(map, rng);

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

  // Precompute reachable cell centres (small grid, cheap enough).
  const reachable = [];
  let reachableCells = 0;
  let totalFree = 0;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const idx = gy * cols + gx;
      if (!blocked[idx]) totalFree++;
      if (visited[idx]) {
        reachableCells++;
        reachable.push([(gx + 0.5) * cell, (gy + 0.5) * cell]);
      }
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
    // Any reachable cell within the standard arm reach validates the item.
    if (!hasReachableWithin(item.x, item.y, armReach + item.size * 2)) {
      unreachableLoot.push(item.uid);
    }
  }
  const extractionReachable = hasReachableWithin(map.extraction.x, map.extraction.y, map.extraction.r - 12);
  const creatureReachable = map.creature.waypoints.every((wp) => hasReachableWithin(wp.x, wp.y, CREATURE.radius + 34));

  return {
    ok: spawnReachable && extractionReachable && unreachableLoot.length === 0 && creatureReachable,
    spawnReachable,
    extractionReachable,
    creatureReachable,
    unreachableLoot,
    reachableCells,
    totalFree,
    reachableRatio: totalFree ? reachableCells / totalFree : 0
  };
}

/**
 * Generate a complete, validated dive map.
 * @param {string|number} seed
 * @param {{guided?: boolean, legendaryGuaranteed?: boolean}} options
 */
export function generateMap(seed, options = {}) {
  const guided = Boolean(options.guided);
  const legendaryGuaranteed = Boolean(options.legendaryGuaranteed);
  let last = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const map = buildMap(seed, guided, legendaryGuaranteed, attempt);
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
    guided: map.guided,
    loot: map.loot.length,
    rocks: map.rocks.length,
    legendary: Boolean(map.legendaryLootUid),
    connectivity: map.connectivity
  };
}

export { ITEM_IDS, ECONOMY };
