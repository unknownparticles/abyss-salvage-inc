// Pure gameplay simulation: no DOM, no canvas, no audio. Runs identically in the browser and Node tests.
import { SUB_BASE, CREATURE, clamp, dist, angleDiff, easeOutCubic } from '../core/config.js';
import { ITEMS } from '../core/items.js';
import { TOOLS, TOOL_MAX, sanitizeTools, createEmptyTools } from '../core/tools.js';
import { SUPPLY } from '../core/tools.js';

const TAU = Math.PI * 2;

export function segmentBlocked(ax, ay, bx, by, obstacles, factor = 0.82) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy || 1;
  for (const o of obstacles) {
    if (!o || o.r < 10) continue;
    const t = clamp(((o.x - ax) * dx + (o.y - ay) * dy) / lenSq, 0, 1);
    const px = ax + dx * t;
    const py = ay + dy * t;
    const r = o.r * factor;
    const ex = px - o.x;
    const ey = py - o.y;
    if (ex * ex + ey * ey < r * r) return true;
  }
  return false;
}

export const CREATURE_TYPES = Object.freeze({
  anglerfish: { ...CREATURE },
  warden: {
    ...CREATURE,
    lightDetect: 220,
    darkDetect: 120,
    proximityDetect: 70,
    patrolSpeed: 42,
    suspiciousSpeed: 70,
    chaseSpeed: 130,
    searchSpeed: 70,
    returnSpeed: 80,
    touchDamage: 30,
    loseTime: 3.5,
    alertTime: 0.45,
    searchTime: 3.5,
    biteRecover: 1.5,
    radius: 46,
    attackRange: 60,
    territoryRadius: 330
  }
});

function makeCreature(def) {
  const waypoints = (def.waypoints || [{ x: 0, y: 0 }]).map((w) => ({ x: w.x, y: w.y }));
  const first = waypoints[0];
  const type = def.type || 'anglerfish';
  const cfg = CREATURE_TYPES[type] || CREATURE_TYPES.anglerfish;
  return {
    type,
    cfg,
    x: first.x,
    y: first.y,
    angle: 0,
    radius: cfg.radius,
    state: 'patrol',
    stateTime: 0,
    waypointIndex: 1 % waypoints.length,
    waypoints,
    home: def.home ? { x: def.home.x, y: def.home.y } : null,
    territoryRadius: def.territoryRadius || cfg.territoryRadius || 0,
    lastSeen: { x: first.x, y: first.y },
    investigate: { x: first.x, y: first.y },
    searchOrigin: { x: first.x, y: first.y },
    searchAngle: 0,
    alertTimer: 0,
    searchTimer: 0,
    loseTimer: 0,
    detection: 0,
    noisePing: 0,
    biteCooldown: 0,
    hasChased: false,
    tailPhase: 0,
    noticeCooldown: 0
  };
}

function makeJelly(def, index) {
  return {
    type: 'jelly',
    id: def.id || `jelly_${index}`,
    x: def.x,
    y: def.y,
    homeX: def.x,
    homeY: def.y,
    angle: 0,
    radius: 22,
    pulseRadius: 100,
    anchor: { x: def.x, y: def.y },
    wander: index % 2 === 0 ? 1 : -1,
    phase: index * 1.71 + 0.4,
    driftRadius: 32,
    state: 'idle', // idle | charging | cooldown
    stateTime: 0,
    chargeTimer: 0,
    cooldown: 0,
    dischargeTimer: 0,
    detection: 0,
    radiusHint: 100
  };
}

const EMPTY_CREATURE_CFG = CREATURE;

function makeFloatsLookup(items) {
  const map = new Map();
  for (const item of items) map.set(item.uid, item);
  return map;
}

export class DiveSim {
  /**
   * @param {object} map - generated map from generateMap()
   * @param {object} shipStats - from getSubStats(save.upgrades)
   */
  constructor(map, shipStats, options = {}) {
    this.map = map;
    this.shipStats = shipStats;
    this.cinematic = options.cinematic !== false;
    this.time = 0;
    this.status = 'diving'; // 'diving' | 'extracted' | 'oxygen' | 'hull'
    this.failReason = null;
    this.extracting = false;
    this.extractTimer = 0;
    this.extractionRequested = false;
    this.boostNoiseTimer = 0;

    this.sub = {
      x: map.spawn.x,
      y: map.spawn.y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: shipStats.radius,
      oxygen: shipStats.maxOxygen,
      hull: shipStats.maxHull,
      cargo: [],
      cargoUsed: 0,
      cargoValue: 0,
      lightOn: true,
      boosting: false,
      boostTimer: 0,
      boostCooldown: 0,
      sonarCooldown: 0,
      invuln: 0,
      collisionCooldown: 0,
      salvaging: null
    };

    this.items = map.loot.map((loot, index) => ({
      ...loot,
      known: false,
      discoveredAt: null,
      revealSource: null,
      sonarUntil: 0,
      glint: 0,
      salvageReserved: false,
      salvaged: false,
      bobPhase: index * 1.73
    }));
    this.itemsByUid = makeFloatsLookup(this.items);
    this.creatures = [makeCreature(map.creature)];
    for (const j of (map.jellies || [])) this.creatures.push(makeJelly(j, this.creatures.length));
    this.tools = sanitizeTools(options.tools);
    this.toolsUsed = createEmptyTools();
    this.decoys = [];
    this.stations = (map.supplyStations || []).map((st) => ({ ...st, used: false }));

    this.effects = {
      sonarWaves: [],
      structurePings: [],
      rings: [],
      particles: [],
      bubbles: [],
      floats: []
    };

    this.events = [];
    this.records = {
      salvageAttempts: 0,
      collisions: 0,
      closeCalls: 0,
      sonarPingsRevealed: 0,
      creatureFirstChaseAt: null,
      legendaryDiscoveredAt: null,
      legendaryFound: false
    };
    this.stats = {
      time: 0,
      distance: 0,
      itemsSalvaged: 0,
      sonarUses: 0,
      damageTaken: 0,
      boostUses: 0,
      suppliesUsed: 0,
      toolsUsed: 0,
      decoysDeployed: 0,
      jellyShocks: 0
    };
    this.warned = { oxygenLow: false, oxygenCritical: false, hullLow: false, hullCritical: false };
    this._lastMove = { x: 0, y: 0 };
    this._bubbleTimer = 0;
  }

  emit(type, payload = {}) {
    this.events.push({ type, ...payload });
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  // ---------------------------------------------------------------- queries

  getCargoCapacity() {
    return this.shipStats.cargoCapacity;
  }

  getExtractionDistance() {
    return dist(this.sub.x, this.sub.y, this.map.extraction.x, this.map.extraction.y);
  }

  isInExtractionZone() {
    return this.getExtractionDistance() <= this.map.extraction.r;
  }

  knownItems() {
    return this.items.filter((i) => i.known && !i.salvaged);
  }

  getKnownItem(uid) {
    const item = this.itemsByUid.get(uid);
    return item && item.known && !item.salvaged ? item : null;
  }

  /** Closest known, unsalvaged item inside arm reach (used for HUD prompts and touch salvage). */
  getReachableItem() {
    let best = null;
    let bestD = Infinity;
    for (const item of this.items) {
      if (!item.known || item.salvaged || item.salvageReserved) continue;
      const d = dist(this.sub.x, this.sub.y, item.x, item.y);
      if (d <= this.shipStats.armRange && d < bestD) {
        best = item;
        bestD = d;
      }
    }
    return best;
  }

  /** Item the mouse is hovering near, regardless of range (for cursor state). */
  getHoveredItem(worldX, worldY) {
    let best = null;
    let bestD = Infinity;
    for (const item of this.items) {
      if (!item.known || item.salvaged) continue;
      const d = dist(worldX, worldY, item.x, item.y);
      const hit = 24 + item.size * 4;
      if (d <= hit && d < bestD) {
        best = item;
        bestD = d;
      }
    }
    return best;
  }

  hasLineOfSight(ax, ay, bx, by) {
    return !segmentBlocked(ax, ay, bx, by, this.map.obstacles, 0.8);
  }

  /** Current maximum range at which the creature can notice the sub (for HUD / debugging). */
  getCreatureSenseRange(cr = this.creatures[0]) {
    const cfg = cr && cr.cfg ? cr.cfg : EMPTY_CREATURE_CFG;
    return this.sub.lightOn ? cfg.lightDetect : cfg.darkDetect;
  }

  // --------------------------------------------------------------- actions

  requestBoost() {
    if (this.status !== 'diving' || this.extracting) return { ok: false, reason: 'busy' };
    if (this.sub.boosting) return { ok: false, reason: 'active' };
    if (this.sub.boostCooldown > 0) {
      this.emit('boost_denied', { cooldown: this.sub.boostCooldown });
      return { ok: false, reason: 'cooldown', cooldown: this.sub.boostCooldown };
    }
    this.sub.boosting = true;
    this.sub.boostTimer = this.shipStats.boostDuration;
    this.boostNoiseTimer = 0;
    this.stats.boostUses++;
    this.emit('boost');
    this.emitNoise(this.sub.x, this.sub.y, CREATURE.boostNoise, 'boost');
    return { ok: true };
  }

  toggleLight() {
    if (this.status !== 'diving' || this.extracting) return this.sub.lightOn;
    this.sub.lightOn = !this.sub.lightOn;
    this.emit('light', { on: this.sub.lightOn });
    return this.sub.lightOn;
  }

  fireSonar() {
    if (this.status !== 'diving' || this.extracting) return { ok: false, reason: 'busy' };
    if (this.sub.sonarCooldown > 0) return { ok: false, reason: 'cooldown', cooldown: this.sub.sonarCooldown };
    const range = this.shipStats.sonarRange;
    const s = this.sub;
    this.sub.sonarCooldown = SUB_BASE.sonarCooldown;
    this.stats.sonarUses++;

    this.effects.sonarWaves.push({
      x: s.x,
      y: s.y,
      age: 0,
      life: 0.95,
      maxR: range,
      color: '#57D6C5'
    });
    this.effects.rings.push({ x: s.x, y: s.y, age: 0, life: 0.7, startR: 20, endR: 90, color: '#8ef2e4', width: 2 });

    let total = 0;
    let revealed = 0;
    for (const item of this.items) {
      if (item.salvaged) continue;
      const d = dist(s.x, s.y, item.x, item.y);
      if (d > range) continue;
      total++;
      item.sonarUntil = this.time + SUB_BASE.sonarRevealTime;
      item.glint = 1;
      if (this.reveal(item, 'sonar')) revealed++;
    }

    // Non-loot sonar signatures: wrecks, ruins, danger vents, and a very large bio-signature.
    const delayFor = (x, y) => clamp(dist(s.x, s.y, x, y) / Math.max(range, 1), 0, 1) * 0.4;
    for (const wreck of this.map.wrecks) {
      if (dist(s.x, s.y, wreck.x, wreck.y) <= range + 80) {
        this.effects.structurePings.push({ kind: 'wreck', x: wreck.x, y: wreck.y, age: 0, life: 5.5, delay: delayFor(wreck.x, wreck.y), color: '#F2B84B' });
      }
    }
    for (const ruin of this.map.ruins) {
      if (dist(s.x, s.y, ruin.x, ruin.y) <= range + 80) {
        this.effects.structurePings.push({ kind: 'ruin', x: ruin.x, y: ruin.y, age: 0, life: 5.5, delay: delayFor(ruin.x, ruin.y), color: '#D9AEFF' });
      }
    }
    if (dist(s.x, s.y, this.map.danger.x, this.map.danger.y) <= range + 70) {
      this.effects.structurePings.push({ kind: 'danger', x: this.map.danger.x, y: this.map.danger.y, age: 0, life: 5.5, delay: delayFor(this.map.danger.x, this.map.danger.y), color: '#E45C4C' });
    }
    const primary = this.creatures[0];
    if (primary && primary.state !== 'chase' && dist(s.x, s.y, primary.x, primary.y) <= range + 70) {
      this.effects.structurePings.push({ kind: 'creature', x: primary.x, y: primary.y, age: 0, life: 4.2, delay: delayFor(primary.x, primary.y), color: '#E45C4C', track: true });
    }
    for (const st of this.stations) {
      if (!st.used && dist(s.x, s.y, st.x, st.y) <= range + 60) {
        this.effects.structurePings.push({ kind: 'supply', x: st.x, y: st.y, age: 0, life: 5.5, delay: delayFor(st.x, st.y), color: '#F2B84B' });
      }
    }

    this.records.sonarPingsRevealed += revealed;
    this.emitNoise(s.x, s.y, range + CREATURE.sonarNoise, 'sonar');
    this.emit('sonar', { x: s.x, y: s.y, range, total, revealed });
    return { ok: true, total, revealed, range };
  }

  /**
   * Attempt to start salvaging.
   * With explicit world coordinates (mouse click) the arm only grabs the clicked item.
   * Without coordinates (touch / keyboard action button) the nearest known item in reach is selected.
   */
  trySalvage(worldX = null, worldY = null) {
    if (this.status !== 'diving' || this.extracting) return { ok: false, reason: 'busy' };
    const s = this.sub;
    if (s.salvaging) return { ok: false, reason: 'busy' };
    this.records.salvageAttempts++;

    let target = null;
    let reason = null;
    const explicit = Number.isFinite(worldX) && Number.isFinite(worldY);

    if (explicit) {
      let bestD = Infinity;
      for (const item of this.items) {
        if (!item.known || item.salvaged || item.salvageReserved) continue;
        const dc = dist(worldX, worldY, item.x, item.y);
        if (dc <= 24 + item.size * 4 && dc < bestD) {
          target = item;
          bestD = dc;
        }
      }
      if (target) {
        if (dist(s.x, s.y, target.x, target.y) > this.shipStats.armRange) {
          this.emit('salvage_denied', { reason: 'too_far', uid: target.uid, itemType: target.type, x: target.x, y: target.y });
          return { ok: false, reason: 'too_far' };
        }
      } else {
        return { ok: false, reason: 'no_target' };
      }
    } else {
      let bestD = Infinity;
      let nearestAny = null;
      let nearestAnyD = Infinity;
      for (const item of this.items) {
        if (!item.known || item.salvaged || item.salvageReserved) continue;
        const d = dist(s.x, s.y, item.x, item.y);
        if (d < nearestAnyD) {
          nearestAny = item;
          nearestAnyD = d;
        }
        if (d <= this.shipStats.armRange && d < bestD) {
          target = item;
          bestD = d;
        }
      }
      if (!target) {
        if (nearestAny) {
          this.emit('salvage_denied', { reason: 'too_far', uid: nearestAny.uid, itemType: nearestAny.type, x: nearestAny.x, y: nearestAny.y });
          return { ok: false, reason: 'too_far' };
        }
        return { ok: false, reason: 'no_target' };
      }
    }

    if (s.cargoUsed + target.size > this.shipStats.cargoCapacity) {
      this.emit('salvage_denied', { reason: 'cargo_full', uid: target.uid, itemType: target.type, x: target.x, y: target.y });
      return { ok: false, reason: 'cargo_full' };
    }

    target.salvageReserved = true;
    const duration = target.rarity === 'legendary' ? 0.95 : target.rarity === 'epic' ? 0.72 : 0.55;
    s.salvaging = { uid: target.uid, elapsed: 0, duration };
    this.emit('salvage_start', { uid: target.uid, itemType: target.type, x: target.x, y: target.y, duration, rarity: target.rarity });
    return { ok: true, uid: target.uid, duration };
  }

  // --------------------------------------------------------------- tools & supplies

  getNearbyStation() {
    if (this.status !== 'diving' || this.extracting) return null;
    const s = this.sub;
    for (const st of this.stations) {
      if (!st.used && dist(s.x, s.y, st.x, st.y) <= st.r) return st;
    }
    return null;
  }

  useSupplyStation() {
    if (this.status !== 'diving' || this.extracting) return { ok: false, reason: 'busy' };
    const st = this.getNearbyStation();
    if (!st) return { ok: false, reason: 'far' };
    const s = this.sub;
    const stats = this.shipStats;
    const hullGain = Math.max(0, Math.min(SUPPLY.hull, stats.maxHull - s.hull));
    const oxygenGain = Math.max(0, Math.min(SUPPLY.oxygen, stats.maxOxygen - s.oxygen));
    const decoyGain = this.tools.decoy_beacon < TOOL_MAX ? SUPPLY.decoy : 0;
    s.hull = Math.min(stats.maxHull, s.hull + SUPPLY.hull);
    s.oxygen = Math.min(stats.maxOxygen, s.oxygen + SUPPLY.oxygen);
    this.tools.decoy_beacon = Math.min(TOOL_MAX, this.tools.decoy_beacon + SUPPLY.decoy);
    st.used = true;
    this.stats.suppliesUsed++;
    this.effects.rings.push({ x: st.x, y: st.y, age: 0, life: 0.8, startR: 14, endR: 128, color: '#8fffe0', width: 4 });
    this.effects.particles.push(...Array.from({ length: 16 }, () => ({ x: s.x + (Math.random() - 0.5) * 26, y: s.y + (Math.random() - 0.5) * 26, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70, age: 0, life: 0.6 + Math.random() * 0.4, size: 1.4 + Math.random() * 2, color: Math.random() > 0.35 ? '#8fffe0' : '#ffe39a', drag: 2.2, gravity: 0 })));
    this.spawnFloatingText(s.x, s.y - 26, 'SUPPLY', '#8fffe0', 18);
    this.emit('supply_used', { id: st.id, x: st.x, y: st.y, hull: Math.round(hullGain), oxygen: Math.round(oxygenGain), decoy: decoyGain });
    return { ok: true, hull: Math.round(hullGain), oxygen: Math.round(oxygenGain), decoy: decoyGain };
  }

  useTool(type) {
    if (this.status !== 'diving' || this.extracting) return { ok: false, reason: 'busy' };
    const def = TOOLS[type];
    if (!def) return { ok: false, reason: 'unknown' };
    if ((this.tools[type] || 0) <= 0) {
      this.emit('tool_denied', { tool: type, reason: 'empty' });
      return { ok: false, reason: 'empty' };
    }
    const s = this.sub;
    const stats = this.shipStats;
    if (type === 'oxygen_canister') {
      if (s.oxygen >= stats.maxOxygen - 0.5) {
        this.emit('tool_denied', { tool: type, reason: 'full' });
        return { ok: false, reason: 'full' };
      }
      const before = s.oxygen;
      s.oxygen = Math.min(stats.maxOxygen, s.oxygen + def.oxygen);
      const amount = Math.round(s.oxygen - before);
      this.tools[type]--;
      this.toolsUsed[type]++;
      this.stats.toolsUsed++;
      this.spawnFloatingText(s.x, s.y - 26, `+O₂ ${amount}s`, '#8fffe0', 17);
      this.effects.rings.push({ x: s.x, y: s.y, age: 0, life: 0.5, startR: 12, endR: 66, color: '#8fffe0', width: 2.5 });
      this.emit('tool_used', { tool: type, amount });
      return { ok: true, type, amount };
    }
    if (type === 'repair_kit') {
      if (s.hull >= stats.maxHull - 0.01) {
        this.emit('tool_denied', { tool: type, reason: 'full' });
        return { ok: false, reason: 'full' };
      }
      const before = s.hull;
      s.hull = Math.min(stats.maxHull, s.hull + def.hull);
      const amount = Math.round(s.hull - before);
      this.tools[type]--;
      this.toolsUsed[type]++;
      this.stats.toolsUsed++;
      this.spawnFloatingText(s.x, s.y - 26, `+HULL ${amount}`, '#b9f2ae', 17);
      this.effects.rings.push({ x: s.x, y: s.y, age: 0, life: 0.55, startR: 12, endR: 72, color: '#b9f2ae', width: 2.5 });
      this.spawnParticles(s.x, s.y, 10, ['#b9f2ae', '#e8ffb0', '#ffe39a'], 110, 0.5);
      this.emit('tool_used', { tool: type, amount });
      return { ok: true, type, amount };
    }
    // decoy_beacon
    if (this.decoys.length >= 1) {
      this.emit('tool_denied', { tool: type, reason: 'active' });
      return { ok: false, reason: 'active' };
    }
    this.tools[type]--;
    this.toolsUsed[type]++;
    this.stats.toolsUsed++;
    this.stats.decoysDeployed++;
    const decoy = { x: s.x, y: s.y, ttl: def.ttl, maxTtl: def.ttl, noiseTimer: def.pulseInterval, noiseRadius: def.noiseRadius };
    this.decoys.push(decoy);
    this.spawnRing(s.x, s.y, '#d9aeff', 0.7, 10, 90, 3);
    this.spawnFloatingText(s.x, s.y - 26, 'DECOY 7s', '#e6ccff', 17);
    this.emit('tool_used', { tool: type, ttl: def.ttl, x: s.x, y: s.y, amount: 0 });
    this.emitNoise(s.x, s.y, def.noiseRadius, 'decoy');
    return { ok: true, type, ttl: def.ttl };
  }

  requestExtract() {
    if (this.status !== 'diving' || this.extracting) return { ok: false, reason: 'busy' };
    this.extractionRequested = true;
    if (this.isInExtractionZone()) {
      this.startExtraction();
      return { ok: true, started: true };
    }
    const d = this.getExtractionDistance();
    this.emit('extract_request', { distance: d });
    return { ok: false, reason: 'not_in_zone', distance: d };
  }

  startExtraction() {
    const s = this.sub;
    if (s.salvaging) {
      const reserved = this.itemsByUid.get(s.salvaging.uid);
      if (reserved) reserved.salvageReserved = false;
      s.salvaging = null;
      this.emit('salvage_cancel', { reason: 'extracting' });
    }
    this.extracting = true;
    this.extractTimer = SUB_BASE.extractTime;
    s.invuln = 999; // winch sequence is protected; hazards are frozen while ascending
    this.effects.rings.push({ x: this.map.extraction.x, y: this.map.extraction.y, age: 0, life: 0.9, startR: 20, endR: 190, color: '#7dffbf', width: 4 });
    this.emit('extract_start', { duration: SUB_BASE.extractTime });
  }

  // -------------------------------------------------------------- monsters

  emitNoise(x, y, radius, kind) {
    for (const cr of this.creatures) {
      if (cr.type === 'jelly') continue;
      const d = dist(cr.x, cr.y, x, y);
      if (d > radius) continue;
      cr.noisePing = 1;
      if (cr.state === 'patrol' || cr.state === 'return' || cr.state === 'search') {
        this.enterSuspicious(cr, { x, y }, kind);
      } else if (cr.state === 'suspicious') {
        cr.investigate = { x, y };
        cr.lastSeen = { x, y };
        cr.alertTimer = Math.max(cr.alertTimer, 0.3);
        cr.detection = Math.max(cr.detection, 0.3);
      } else if (cr.state === 'chase') {
        cr.loseTimer = 0;
        if (kind === 'decoy') {
          cr.lastSeen = { x, y };
        } else {
          cr.lastSeen = { x: this.sub.x, y: this.sub.y };
        }
      }
    }
  }

  creatureCanSense(cr) {
    const s = this.sub;
    const cfg = cr.cfg || EMPTY_CREATURE_CFG;
    const d = dist(cr.x, cr.y, s.x, s.y);
    if (d <= cfg.proximityDetect) return d < 34 || this.hasLineOfSight(cr.x, cr.y, s.x, s.y);
    const range = s.lightOn ? cfg.lightDetect : cfg.darkDetect;
    if (d > range) return false;
    return this.hasLineOfSight(cr.x, cr.y, s.x, s.y);
  }

  enterSuspicious(cr, point, kind) {
    if (cr.state === 'chase') return;
    const was = cr.state;
    cr.state = 'suspicious';
    cr.stateTime = 0;
    cr.alertTimer = (cr.cfg || EMPTY_CREATURE_CFG).alertTime;
    cr.investigate = { x: point.x, y: point.y };
    cr.lastSeen = { x: point.x, y: point.y };
    cr.loseTimer = 0;
    cr.detection = Math.max(cr.detection, kind === 'sight' ? 0.4 : 0.22);
    if (was !== 'suspicious') this.emit('creature_alert', { kind, state: cr.state, x: point.x, y: point.y, creatureType: cr.type });
  }

  enterChase(cr, kind = 'sight') {
    const first = !cr.hasChased;
    cr.state = 'chase';
    cr.stateTime = 0;
    cr.loseTimer = 0;
    cr.detection = 1;
    cr.lastSeen = { x: this.sub.x, y: this.sub.y };
    cr.hasChased = true;
    if (first) this.records.creatureFirstChaseAt = this.time;
    this.emit('creature_chase', { first, kind, creatureType: cr.type });
  }

  enterSearch(cr, x, y, duration = (cr.cfg || EMPTY_CREATURE_CFG).searchTime) {
    cr.state = 'search';
    cr.stateTime = 0;
    cr.searchTimer = duration;
    cr.searchOrigin = { x, y };
    cr.searchAngle = Math.atan2(cr.y - y, cr.x - x);
    cr.detection = 0;
    this.emit('creature_search', { x, y });
  }

  enterReturn(cr) {
    let best = 0;
    let bestD = Infinity;
    cr.waypoints.forEach((wp, i) => {
      const d = dist(cr.x, cr.y, wp.x, wp.y);
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    cr.state = 'return';
    cr.stateTime = 0;
    cr.waypointIndex = best;
    cr.detection = 0;
    this.emit('creature_return');
  }

  moveCreatureToward(cr, tx, ty, speed, dt) {
    const dx = tx - cr.x;
    const dy = ty - cr.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const desired = Math.atan2(dy, dx);
    cr.angle += clamp(angleDiff(cr.angle, desired), -5.2 * dt, 5.2 * dt);
    const step = Math.min(d, speed * dt);
    cr.x += (dx / d) * step;
    cr.y += (dy / d) * step;
    this.resolveCreatureCollisions(cr);
  }

  resolveCreatureCollisions(cr) {
    const eff = 26; // the fish may overlap ledges slightly, which keeps its chase behaviour smooth
    for (const o of this.map.obstacles) {
      const minD = o.r + eff;
      let dx = cr.x - o.x;
      let dy = cr.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 0.001) {
        dx = 1;
        dy = 0;
      } else {
        dx /= d;
        dy /= d;
      }
      cr.x += dx * (minD - d);
      cr.y += dy * (minD - d);
    }
    const m = 48;
    cr.x = clamp(cr.x, m, this.map.width - m);
    cr.y = clamp(cr.y, m, this.map.height - m);
  }

  updateCreature(cr, dt) {
    const s = this.sub;
    const cfg = cr.cfg || EMPTY_CREATURE_CFG;
    cr.stateTime += dt;
    cr.tailPhase += dt * (cr.state === 'chase' ? 9 : 3.6);
    cr.noisePing = Math.max(0, cr.noisePing - dt * 1.5);
    if (cr.biteCooldown > 0) cr.biteCooldown = Math.max(0, cr.biteCooldown - dt);
    const sees = this.creatureCanSense(cr);
    if (sees) {
      cr.lastSeen.x = s.x;
      cr.lastSeen.y = s.y;
    }
    const dSub = dist(cr.x, cr.y, s.x, s.y);
    const senseRange = this.getCreatureSenseRange();

    switch (cr.state) {
      case 'patrol': {
        cr.detection = sees ? clamp(1 - (dSub - senseRange * 0.45) / (senseRange * 0.55), 0.25, 1) : 0;
        if (sees) {
          this.enterSuspicious(cr, { x: s.x, y: s.y }, 'sight');
          break;
        }
        const wp = cr.waypoints[cr.waypointIndex];
        this.moveCreatureToward(cr, wp.x, wp.y, cfg.patrolSpeed, dt);
        if (dist(cr.x, cr.y, wp.x, wp.y) < 16) {
          cr.waypointIndex = (cr.waypointIndex + 1) % cr.waypoints.length;
        }
        break;
      }
      case 'suspicious': {
        cr.alertTimer -= dt;
        cr.detection = clamp(cr.detection + (sees ? 2.8 : -1.4) * dt, 0, 1);
        const target = sees ? cr.lastSeen : cr.investigate;
        if (dist(cr.x, cr.y, target.x, target.y) > 34) {
          this.moveCreatureToward(cr, target.x, target.y, cfg.suspiciousSpeed, dt);
        } else {
          cr.angle += dt * 0.9;
        }
        if (cr.alertTimer <= 0) {
          if (sees) {
            this.enterChase(cr, 'sight');
          } else {
            this.enterSearch(cr, target.x, target.y, cfg.searchTime * 0.65);
          }
        }
        break;
      }
      case 'chase': {
        if (sees) {
          cr.loseTimer = 0;
          cr.detection = 1;
        } else {
          cr.loseTimer += dt;
          cr.detection = clamp(1 - cr.loseTimer / cfg.loseTime, 0.2, 1);
        }
        const dTarget = dist(cr.x, cr.y, cr.lastSeen.x, cr.lastSeen.y);
        if (dTarget > 14) {
          this.moveCreatureToward(cr, cr.lastSeen.x, cr.lastSeen.y, cfg.chaseSpeed, dt);
        } else if (!sees) {
          cr.angle += dt * 1.6;
        } else {
          this.moveCreatureToward(cr, s.x, s.y, cfg.chaseSpeed, dt);
        }
        if (cr.loseTimer >= cfg.loseTime) {
          this.records.closeCalls++;
          this.emit('creature_lost', { closeCall: true, creatureType: cr.type, reason: 'lost' });
          this.enterSearch(cr, cr.lastSeen.x, cr.lastSeen.y, cfg.searchTime);
          break;
        }
        if (cr.home && cr.territoryRadius > 0 && dist(cr.x, cr.y, cr.home.x, cr.home.y) > cr.territoryRadius) {
          this.records.closeCalls++;
          this.emit('creature_lost', { closeCall: true, creatureType: cr.type, reason: 'territory' });
          this.enterReturn(cr);
          break;
        }
        const hitRange = Math.max(cfg.attackRange, cr.radius + s.radius - 6);
        if (dist(cr.x, cr.y, s.x, s.y) < hitRange && cr.biteCooldown <= 0 && s.invuln <= 0) {
          this.bitePlayer(cr);
        }
        break;
      }
      case 'search': {
        cr.detection = sees ? 0.6 : 0;
        if (sees) {
          this.enterChase(cr, 'sight');
          break;
        }
        cr.searchTimer -= dt;
        const ang = cr.searchAngle + cr.stateTime * 1.35;
        const rad = 46 + Math.sin(cr.stateTime * 1.8) * 16;
        const tx = cr.searchOrigin.x + Math.cos(ang) * rad;
        const ty = cr.searchOrigin.y + Math.sin(ang) * rad;
        this.moveCreatureToward(cr, tx, ty, cfg.searchSpeed, dt);
        if (cr.searchTimer <= 0) this.enterReturn(cr);
        break;
      }
      case 'return': {
        cr.detection = sees ? 0.45 : 0;
        if (cr.stateTime > 0.35 && sees) {
          this.enterSuspicious(cr, { x: s.x, y: s.y }, 'sight');
          break;
        }
        const wp = cr.waypoints[cr.waypointIndex];
        this.moveCreatureToward(cr, wp.x, wp.y, cfg.returnSpeed, dt);
        if (dist(cr.x, cr.y, wp.x, wp.y) < 18) {
          cr.state = 'patrol';
          cr.stateTime = 0;
          cr.waypointIndex = (cr.waypointIndex + 1) % cr.waypoints.length;
          this.emit('creature_returned');
        }
        break;
      }
      default:
        break;
    }
  }

  bitePlayer(cr) {
    const s = this.sub;
    const cfg = cr.cfg || EMPTY_CREATURE_CFG;
    let nx = s.x - cr.x;
    let ny = s.y - cr.y;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    s.invuln = cfg.biteRecover;
    cr.biteCooldown = cfg.biteRecover;
    s.vx += nx * 280;
    s.vy += ny * 280;
    s.x += nx * 12;
    s.y += ny * 12;
    this.spawnParticles(s.x, s.y, 14, ['#ffb36b', '#E45C4C', '#ffe0a0'], 170, 0.55);
    this.spawnRing(cr.x, cr.y, '#E45C4C', 0.55, 20, cr.type === 'warden' ? 120 : 96, 4);
    this.emit('creature_bite', { x: cr.x, y: cr.y, creatureType: cr.type });
    this.damageSub(cfg.touchDamage, 'creature', { x: s.x, y: s.y, creatureType: cr.type });
  }

  updateJelly(j, dt) {
    const s = this.sub;
    j.stateTime += dt;
    if (j.state === 'cooldown') {
      j.cooldown -= dt;
      j.dischargeTimer = Math.max(0, j.dischargeTimer - dt);
      j.detection = 0.25;
      if (j.cooldown <= 0) {
        j.state = 'idle';
        j.stateTime = 0;
      }
      return;
    }
    if (j.state === 'charging') {
      j.chargeTimer -= dt;
      j.detection = clamp(1 - j.chargeTimer / 0.9, 0, 1);
      // barely drifts while charging
      j.x += Math.cos(j.phase) * 4 * dt;
      j.y += Math.sin(j.phase) * 4 * dt;
      if (j.chargeTimer <= 0) {
        j.state = 'cooldown';
        j.cooldown = 2.2;
        j.dischargeTimer = 0.48;
        j.chargeTimer = 0;
        j.detection = 1;
        const d = dist(j.x, j.y, s.x, s.y);
        this.effects.rings.push({ x: j.x, y: j.y, age: 0, life: 0.6, startR: 14, endR: j.pulseRadius, color: '#9ff6ff', width: 5 });
        this.spawnParticles(j.x, j.y, 18, ['#bff8ff', '#57d6c5', '#e8d1ff'], 170, 0.6);
        const hit = d <= j.pulseRadius && s.invuln <= 0 && this.status === 'diving';
        this.emit('jelly_discharge', { x: j.x, y: j.y, hit, id: j.id });
        if (hit) {
          s.invuln = 1.0;
          const len = d || 1;
          s.vx += ((s.x - j.x) / len) * 130;
          s.vy += ((s.y - j.y) / len) * 130;
          this.stats.jellyShocks++;
          this.damageSub(15, 'jelly', { x: j.x, y: j.y, hit: true });
        }
      }
      return;
    }
    // idle drift around the anchor
    const t = this.time;
    j.x = j.homeX + Math.cos(t * 0.26 * j.wander + j.phase) * j.driftRadius + Math.cos(t * 0.11 + j.phase) * 8;
    j.y = j.homeY + Math.sin(t * 0.22 * j.wander + j.phase * 1.3) * j.driftRadius * 0.8;
    j.detection = 0;
    const d = dist(j.x, j.y, s.x, s.y);
    const trigger = s.lightOn ? 120 : 75;
    if (d <= trigger) {
      j.state = 'charging';
      j.chargeTimer = 0.9;
      j.stateTime = 0;
      j.detection = 0.05;
      this.emit('jelly_charge', { x: j.x, y: j.y, id: j.id });
    }
  }

  updateDecoys(dt) {
    if (!this.decoys.length) return;
    const def = TOOLS.decoy_beacon;
    for (const d of this.decoys) {
      d.ttl -= dt;
      d.noiseTimer -= dt;
      if (d.noiseTimer <= 0) {
        d.noiseTimer += def.pulseInterval;
        this.emitNoise(d.x, d.y, d.noiseRadius, 'decoy');
      }
    }
    const had = this.decoys.length;
    this.decoys = this.decoys.filter((d) => d.ttl > 0);
    if (had > 0 && this.decoys.length === 0) this.emit('decoy_expired', {});
  }

  // --------------------------------------------------------------- update

  update(dt, input = {}) {
    if (dt <= 0) return;
    if (this.status !== 'diving') {
      this.updateEffects(dt);
      return;
    }
    if (this.extracting) {
      this.updateExtraction(dt);
      return;
    }

    this.time += dt;
    this.stats.time = this.time;
    const s = this.sub;
    const stats = this.shipStats;

    // ---- input vector
    let mx = Number(input.moveX) || 0;
    let my = Number(input.moveY) || 0;
    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }
    this._lastMove.x = mx;
    this._lastMove.y = my;

    // ---- facing / aiming
    let targetAngle = null;
    if (input.aim && Number.isFinite(input.aim.x) && Number.isFinite(input.aim.y)) {
      targetAngle = Math.atan2(input.aim.y - s.y, input.aim.x - s.x);
    } else if (s.salvaging) {
      const t = this.itemsByUid.get(s.salvaging.uid);
      if (t) targetAngle = Math.atan2(t.y - s.y, t.x - s.x);
    } else if (mLen > 0.05) {
      targetAngle = Math.atan2(my, mx);
    }
    if (targetAngle !== null) {
      s.angle += clamp(angleDiff(s.angle, targetAngle), -13 * dt, 13 * dt);
    }

    // ---- boost timers & oxygen
    let extraOxygen = 0;
    if (s.boosting) {
      s.boostTimer -= dt;
      extraOxygen = SUB_BASE.boostOxygenCost;
      this.boostNoiseTimer -= dt;
      if (this.boostNoiseTimer <= 0) {
        this.boostNoiseTimer = 0.28;
        this.emitNoise(s.x, s.y, CREATURE.boostNoise, 'boost');
      }
      this._bubbleTimer -= dt;
      if (this._bubbleTimer <= 0) {
        this._bubbleTimer = 0.045;
        this.spawnBubble(s.x - Math.cos(s.angle) * 26, s.y - Math.sin(s.angle) * 26, 450);
      }
      if (s.boostTimer <= 0) {
        s.boostTimer = 0;
        s.boosting = false;
        s.boostCooldown = stats.boostCooldown;
        this.emit('boost_end');
      }
    } else if (s.boostCooldown > 0) {
      s.boostCooldown = Math.max(0, s.boostCooldown - dt);
    }
    if (s.sonarCooldown > 0) s.sonarCooldown = Math.max(0, s.sonarCooldown - dt);
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
    if (s.collisionCooldown > 0) s.collisionCooldown = Math.max(0, s.collisionCooldown - dt);

    s.oxygen = Math.max(0, s.oxygen - (1 + extraOxygen) * dt);
    if (s.oxygen <= 45 && !this.warned.oxygenLow) {
      this.warned.oxygenLow = true;
      this.emit('oxygen_low', { oxygen: s.oxygen });
    }
    if (s.oxygen <= 20 && !this.warned.oxygenCritical) {
      this.warned.oxygenCritical = true;
      this.emit('oxygen_critical', { oxygen: s.oxygen });
    }
    if (s.oxygen <= 0) {
      this.finish('oxygen', 'oxygen');
      this.updateEffects(dt);
      return;
    }

    // ---- movement physics (light inertia, snappy response)
    let inX = mx;
    let inY = my;
    if (mLen <= 0.01 && s.boosting) {
      inX = Math.cos(s.angle) * 0.92;
      inY = Math.sin(s.angle) * 0.92;
    }
    const moving = Math.hypot(inX, inY) > 0.01;
    const maxSpeed = s.boosting ? stats.boostSpeed : stats.maxSpeed;
    if (moving) {
      // While a boost has just ended, let excess speed bleed off instead of adding more thrust on top.
      const beforeSp = Math.hypot(s.vx, s.vy);
      if (s.boosting || beforeSp < maxSpeed) {
        const accel = s.boosting ? SUB_BASE.boostAccel : stats.accel;
        s.vx += inX * accel * dt;
        s.vy += inY * accel * dt;
      }
    } else {
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > 0) {
        const newSp = Math.max(0, sp - stats.decel * dt);
        const f = newSp / sp;
        s.vx *= f;
        s.vy *= f;
      }
    }
    let sp = Math.hypot(s.vx, s.vy);
    if (sp > maxSpeed) {
      // Boost caps hard at 360; after it ends, excess velocity bleeds off quickly toward 190.
      const newSp = s.boosting ? maxSpeed : Math.max(maxSpeed, sp - 1100 * dt);
      s.vx *= newSp / sp;
      s.vy *= newSp / sp;
      sp = newSp;
    }

    const prevX = s.x;
    const prevY = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const collided = this.resolveSubCollisions();
    this.stats.distance += Math.hypot(s.x - prevX, s.y - prevY) * (collided ? 0.5 : 1);
    if (this.status !== 'diving') {
      this.updateEffects(dt);
      return;
    }

    // ---- discovery by proximity and searchlight
    this.updateDiscovery();

    // ---- mechanical arm progress
    this.updateSalvage(dt);
    if (this.status !== 'diving') {
      this.updateEffects(dt);
      return;
    }

    // ambient bubbles trailing from the propeller
    this._bubbleTimer -= dt;
    if (this._bubbleTimer <= 0) {
      this._bubbleTimer = s.boosting ? 0.045 : sp > 45 ? 0.14 : 0.55;
      if (sp > 25) this.spawnBubble(s.x - Math.cos(s.angle) * 23 + (Math.random() - 0.5) * 5, s.y - Math.sin(s.angle) * 23 + (Math.random() - 0.5) * 5, sp * 0.3);
    }

    // ---- decoys & creatures
    this.updateDecoys(dt);
    for (const cr of this.creatures) {
      if (cr.type === 'jelly') this.updateJelly(cr, dt);
      else this.updateCreature(cr, dt);
      if (this.status !== 'diving') break;
    }

    this.updateEffects(dt);
  }

  updateExtraction(dt) {
    this.time += dt;
    this.stats.time = this.time;
    this.extractTimer -= dt;
    const s = this.sub;
    s.vx *= Math.max(0, 1 - 7 * dt);
    s.vy *= Math.max(0, 1 - 7 * dt);
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.boosting = false;
    this._bubbleTimer -= dt;
    if (this._bubbleTimer <= 0) {
      this._bubbleTimer = 0.04;
      this.spawnBubble(this.map.extraction.x + (Math.random() - 0.5) * 70, this.map.extraction.y + (Math.random() - 0.5) * 70, 520);
    }
    this.updateEffects(dt);
    if (this.extractTimer <= 0) {
      this.extractTimer = 0;
      this.finish('extracted', 'extracted');
    }
  }

  updateDiscovery() {
    const s = this.sub;
    const ambient = s.lightOn ? 150 : 96;
    const coneRange = this.shipStats.lightRange;
    for (const item of this.items) {
      if (item.known || item.salvaged) continue;
      const d = dist(s.x, s.y, item.x, item.y);
      if (d <= ambient) {
        this.reveal(item, 'near');
        continue;
      }
      if (s.lightOn && d <= coneRange) {
        const ang = Math.atan2(item.y - s.y, item.x - s.x);
        if (Math.abs(angleDiff(s.angle, ang)) <= 0.48 && this.hasLineOfSight(s.x, s.y, item.x, item.y)) {
          this.reveal(item, 'light');
        }
      }
    }
  }

  reveal(item, source) {
    if (item.known || item.salvaged) return false;
    item.known = true;
    item.discoveredAt = this.time;
    item.revealSource = source;
    if (source === 'sonar') item.glint = 1;
    if (item.rarity === 'legendary' && this.records.legendaryDiscoveredAt === null) {
      this.records.legendaryDiscoveredAt = this.time;
    }
    this.emit('item_discovered', {
      uid: item.uid,
      itemType: item.type,
      rarity: item.rarity,
      source,
      x: item.x,
      y: item.y
    });
    if (item.rarity === 'legendary') {
      this.spawnParticles(item.x, item.y, 22, ['#D9AEFF', '#f5e3ff', '#F0C86A'], 90, 1.5);
      this.spawnRing(item.x, item.y, '#D9AEFF', 1.2, 8, 120, 3);
      this.emit('legendary_appeared', { uid: item.uid, itemType: item.type, source, x: item.x, y: item.y });
    }
    return true;
  }

  updateSalvage(dt) {
    const s = this.sub;
    if (!s.salvaging) return;
    const item = this.itemsByUid.get(s.salvaging.uid);
    if (!item || item.salvaged) {
      s.salvaging = null;
      return;
    }
    const d = dist(s.x, s.y, item.x, item.y);
    if (d > this.shipStats.armRange + 12) {
      item.salvageReserved = false;
      s.salvaging = null;
      this.emit('salvage_cancel', { reason: 'out_of_range', uid: item.uid });
      return;
    }
    s.salvaging.elapsed += dt;
    if (s.salvaging.elapsed < s.salvaging.duration) return;

    // Complete the salvage.
    item.salvageReserved = false;
    item.salvaged = true;
    s.salvaging = null;
    s.cargo.push(item.type);
    s.cargoUsed += item.size;
    s.cargoValue += item.value;
    this.stats.itemsSalvaged++;

    const def = ITEMS[item.type];
    this.spawnFloatingText(item.x, item.y - 18, `+¥${item.value.toLocaleString('en-US')}`, def.rarity === 'legendary' ? '#D9AEFF' : def.rarity === 'common' ? '#dfe9ec' : '#f6d27a');
    this.spawnParticles(item.x, item.y, item.rarity === 'legendary' ? 26 : 12, [def.rarity === 'common' ? '#A7B7BC' : '#57D6C5', '#ffe5a3', '#ffffff'], 120, 0.7);
    this.spawnRing(item.x, item.y, def.rarity === 'legendary' ? '#D9AEFF' : '#F2B84B', 0.65, 6, item.rarity === 'legendary' ? 100 : 52, 2.5);
    if (item.rarity === 'legendary') {
      this.records.legendaryFound = true;
      this.emit('legendary_salvaged', { uid: item.uid, itemType: item.type, value: item.value });
    }

    this.emit('salvage_done', {
      uid: item.uid,
      itemType: item.type,
      rarity: item.rarity,
      value: item.value,
      size: item.size,
      x: item.x,
      y: item.y,
      cargoUsed: s.cargoUsed,
      cargoCapacity: this.shipStats.cargoCapacity,
      cargoValue: s.cargoValue
    });
    this.emitNoise(item.x, item.y, item.rarity === 'legendary' ? CREATURE.legendaryNoise : CREATURE.salvageNoise, 'salvage');
  }

  // ------------------------------------------------------------ collisions

  handleImpact(impactSpeed, x, y, obstacle = null) {
    if (impactSpeed <= 50) return;
    const s = this.sub;
    if (s.collisionCooldown > 0) return;
    const damage = Math.max(1, Math.round(Math.min(18, (impactSpeed - 50) * 0.065)));
    s.collisionCooldown = 0.35;
    this.records.collisions++;
    this.spawnParticles(x, y, 9 + Math.min(8, damage), ['#ffcf87', '#ffe7c2', '#E45C4C'], 150, 0.55);
    this.spawnRing(x, y, '#F2B84B', 0.4, 6, 44, 3);
    this.emit('collision', { x, y, damage, impact: impactSpeed, kind: obstacle?.kind || 'boundary' });
    this.damageSub(damage, 'collision', { x, y });
  }

  resolveSubCollisions() {
    const s = this.sub;
    const w = this.map.width;
    const h = this.map.height;
    const margin = s.radius + 8;
    let collided = false;
    if (s.x < margin) {
      s.x = margin;
      if (s.vx < 0) {
        this.handleImpact(-s.vx, s.x, s.y);
        s.vx = 0;
        collided = true;
      }
    } else if (s.x > w - margin) {
      s.x = w - margin;
      if (s.vx > 0) {
        this.handleImpact(s.vx, s.x, s.y);
        s.vx = 0;
        collided = true;
      }
    }
    if (this.status !== 'diving') return collided;
    if (s.y < margin) {
      s.y = margin;
      if (s.vy < 0) {
        this.handleImpact(-s.vy, s.x, s.y);
        s.vy = 0;
        collided = true;
      }
    } else if (s.y > h - margin) {
      s.y = h - margin;
      if (s.vy > 0) {
        this.handleImpact(s.vy, s.x, s.y);
        s.vy = 0;
        collided = true;
      }
    }
    if (this.status !== 'diving') return collided;

    for (const o of this.map.obstacles) {
      const minD = o.r + s.radius;
      let dx = s.x - o.x;
      let dy = s.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      collided = true;
      if (d < 0.001) {
        dx = 1;
        dy = 0;
      } else {
        dx /= d;
        dy /= d;
      }
      s.x += dx * (minD - d);
      s.y += dy * (minD - d);
      const vn = s.vx * dx + s.vy * dy;
      if (vn < 0) {
        const impact = -vn;
        s.vx -= vn * dx * 1.06;
        s.vy -= vn * dy * 1.06;
        const px = o.x + dx * o.r;
        const py = o.y + dy * o.r;
        this.handleImpact(impact, px, py, o);
        if (this.status !== 'diving') return true;
      }
    }
    return collided;
  }

  damageSub(amount, source, info = {}) {
    const s = this.sub;
    s.hull = Math.max(0, s.hull - amount);
    this.stats.damageTaken += amount;
    const payload = { amount, source, hull: s.hull, ...info };
    this.emit('damage', payload);
    if (s.hull <= 35 && !this.warned.hullLow) {
      this.warned.hullLow = true;
      this.emit('hull_low', { hull: s.hull });
    }
    if (s.hull <= 15 && !this.warned.hullCritical) {
      this.warned.hullCritical = true;
      this.emit('hull_critical', { hull: s.hull });
    }
    if (s.hull <= 0) {
      this.finish('hull', source);
    }
  }

  finish(outcome, reason) {
    if (this.status !== 'diving') return;
    const s = this.sub;
    if (s.salvaging) {
      const reserved = this.itemsByUid.get(s.salvaging.uid);
      if (reserved) reserved.salvageReserved = false;
      s.salvaging = null;
    }
    this.status = outcome;
    this.failReason = outcome === 'extracted' ? null : reason || outcome;
    this.extracting = false;
    this.extractTimer = 0;
    s.boosting = false;
    s.vx = 0;
    s.vy = 0;

    if (outcome === 'extracted') {
      this.spawnParticles(s.x, s.y, 30, ['#7dffbf', '#d6fff0', '#F2B84B'], 130, 1.2);
      this.spawnRing(s.x, s.y, '#7dffbf', 1.0, 10, 160, 4);
      this.emit('extracted', {});
    } else {
      this.spawnParticles(s.x, s.y, 42, ['#ffb36b', '#E45C4C', '#8096a0', '#ffe0a0'], 230, 1.4);
      this.spawnRing(s.x, s.y, '#E45C4C', 0.9, 10, 220, 5);
      this.emit('fail', { outcome, reason: this.failReason });
    }
  }

  // ---------------------------------------------------------------- effects

  spawnParticles(x, y, count, colors, speed = 100, life = 0.6) {
    if (!colors.length) colors = ['#ffffff'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.25 + Math.random() * 0.95);
      this.effects.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: life * (0.6 + Math.random() * 0.7),
        size: 1.2 + Math.random() * 2.4,
        color: colors[Math.floor(Math.random() * colors.length)],
        drag: 2.2,
        gravity: 0
      });
    }
    if (this.effects.particles.length > 460) this.effects.particles.splice(0, this.effects.particles.length - 460);
  }

  spawnBubble(x, y, speed = 60) {
    this.effects.bubbles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 26,
      vy: -Math.random() * 34 - 14,
      age: 0,
      life: 1.2 + Math.random() * 1.5,
      size: 1.4 + Math.random() * 3.2,
      phase: Math.random() * TAU,
      kick: speed
    });
    if (this.effects.bubbles.length > 220) this.effects.bubbles.splice(0, this.effects.bubbles.length - 220);
  }

  spawnRing(x, y, color, life = 0.6, startR = 8, endR = 60, width = 2) {
    this.effects.rings.push({ x, y, age: 0, life, startR, endR, color, width });
  }

  spawnFloatingText(x, y, text, color = '#ffffff', size = 17) {
    this.effects.floats.push({ x, y, text, color, size, age: 0, life: 1.5 });
  }

  updateEffects(dt) {
    const fx = this.effects;
    for (const w of fx.sonarWaves) w.age += dt;
    fx.sonarWaves = fx.sonarWaves.filter((w) => w.age < w.life);
    for (const p of fx.structurePings) p.age += dt;
    fx.structurePings = fx.structurePings.filter((p) => p.age < p.life);
    for (const r of fx.rings) r.age += dt;
    fx.rings = fx.rings.filter((r) => r.age < r.life);
    for (const p of fx.particles) {
      p.age += dt;
      p.vx *= Math.max(0, 1 - p.drag * dt);
      p.vy *= Math.max(0, 1 - p.drag * dt);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    fx.particles = fx.particles.filter((p) => p.age < p.life);
    for (const b of fx.bubbles) {
      b.age += dt;
      b.x += (b.vx + Math.sin(b.age * 5 + b.phase) * 14) * dt;
      b.y += b.vy * dt;
    }
    fx.bubbles = fx.bubbles.filter((b) => b.age < b.life);
    for (const f of fx.floats) {
      f.age += dt;
      f.y -= 25 * dt;
    }
    fx.floats = fx.floats.filter((f) => f.age < f.life);
  }

  // ---------------------------------------------------------------- results

  getResult() {
    const cargo = this.sub.cargo.map((type, index) => {
      const def = ITEMS[type];
      return { index, type, rarity: def.rarity, value: def.value, size: def.size };
    });
    const extracted = this.status === 'extracted';
    const value = cargo.reduce((sum, c) => sum + c.value, 0);
    return {
      outcome: this.status,
      extracted,
      failed: !extracted,
      reason: this.failReason,
      cargo,
      itemCount: cargo.length,
      cargoUsed: this.sub.cargoUsed,
      value,
      payout: extracted ? value : 0,
      discovered: [...new Set(cargo.map((c) => c.type))],
      legendaryLooted: cargo.some((c) => c.type === 'ancient_relic'),
      biome: this.map.biome || 'sulfur_rift',
      toolsLeft: { ...this.tools },
      toolsUsed: { ...this.toolsUsed },
      stats: {
        time: this.time,
        distance: this.stats.distance,
        itemsSalvaged: this.stats.itemsSalvaged,
        sonarUses: this.stats.sonarUses,
        damageTaken: this.stats.damageTaken,
        collisions: this.records.collisions,
        closeCalls: this.records.closeCalls,
        boostUses: this.stats.boostUses,
        suppliesUsed: this.stats.suppliesUsed,
        toolsUsed: this.stats.toolsUsed,
        decoysDeployed: this.stats.decoysDeployed,
        jellyShocks: this.stats.jellyShocks,
        oxygenLeft: this.sub.oxygen,
        hullLeft: this.sub.hull
      },
      seed: this.map.seed,
      guided: this.map.guided
    };
  }
}
