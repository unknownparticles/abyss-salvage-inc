import { ECONOMY } from './config.js';
import { ITEM_IDS } from './items.js';
import { isBiomeId } from './biomes.js';
import { createEmptyTools, sanitizeTools } from './tools.js';
import { UPGRADE_KEYS, UPGRADES } from './upgrades.js';

export const SAVE_KEY = 'abyss_salvage_save_v1';
export const SAVE_VERSION = 1;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    createdAt: null,
    cash: ECONOMY.startingCash,
    debt: ECONOMY.startingDebt,
    debtCleared: false,
    upgrades: { oxygen: 0, sonar: 0, arm: 0 },
    selectedBiome: 'sulfur_rift',
    tools: createEmptyTools(),
    discoveredItems: [],
    discoveryCounts: {},
    runsCompleted: 0,
    runsExtracted: 0,
    runsFailed: 0,
    firstRunDone: false,
    bestHaul: 0,
    lifetimeEarnings: 0,
    legendaryPity: 0,
    stats: {
      totalPlaySeconds: 0,
      totalDistance: 0,
      totalSalvaged: 0,
      totalSonarUses: 0,
      totalDamageTaken: 0,
      totalToolsUsed: 0,
      totalSuppliesUsed: 0
    },
    settings: {
      language: 'zh',
      sfx: true,
      music: true,
      screenShake: true,
      cinematicFx: true
    }
  };
}

function toFiniteNumber(value, fallback, min = -Infinity, max = Infinity) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function toCount(value, fallback = 0, min = 0) {
  return Math.floor(toFiniteNumber(value, fallback, min, 1e12));
}

/** Sanitises unknown / old / corrupted saves into a complete, safe state object. */
export function normalizeSave(raw) {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;

  const save = createDefaultSave();
  save.version = SAVE_VERSION;
  save.createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : Date.now();
  save.cash = toCount(raw.cash, def.cash, 0);
  save.debt = toCount(raw.debt, def.debt, 0);
  save.debtCleared = Boolean(raw.debtCleared) || save.debt === 0;

  for (const key of UPGRADE_KEYS) {
    save.upgrades[key] = Math.min(UPGRADES[key].maxLevel, toCount(raw.upgrades?.[key], 0, 0));
  }
  save.selectedBiome = isBiomeId(raw.selectedBiome) ? raw.selectedBiome : 'sulfur_rift';
  save.tools = sanitizeTools(raw.tools);

  const discovered = Array.isArray(raw.discoveredItems) ? raw.discoveredItems : [];
  save.discoveredItems = [...new Set(discovered.filter((id) => ITEM_IDS.includes(id)))];

  const counts = raw.discoveryCounts && typeof raw.discoveryCounts === 'object' ? raw.discoveryCounts : {};
  for (const id of ITEM_IDS) {
    const n = toCount(counts[id], 0, 0);
    if (n > 0) save.discoveryCounts[id] = n;
  }
  // Keep discovered list & counts consistent if only one of them was present.
  for (const id of ITEM_IDS) {
    if (save.discoveredItems.includes(id) && !save.discoveryCounts[id]) save.discoveryCounts[id] = 1;
    if (save.discoveryCounts[id] > 0 && !save.discoveredItems.includes(id)) save.discoveredItems.push(id);
  }

  save.runsCompleted = toCount(raw.runsCompleted, 0);
  save.runsExtracted = Math.min(save.runsCompleted, toCount(raw.runsExtracted, 0));
  save.runsFailed = Math.min(save.runsCompleted - save.runsExtracted, toCount(raw.runsFailed, 0));
  save.firstRunDone = Boolean(raw.firstRunDone);
  save.bestHaul = toCount(raw.bestHaul, 0);
  save.lifetimeEarnings = toCount(raw.lifetimeEarnings, 0);
  save.legendaryPity = Math.min(ECONOMY.legendaryPityLimit + 1, toCount(raw.legendaryPity, 0));

  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  save.stats.totalPlaySeconds = toFiniteNumber(stats.totalPlaySeconds, 0, 0);
  save.stats.totalDistance = toFiniteNumber(stats.totalDistance, 0, 0);
  save.stats.totalSalvaged = toCount(stats.totalSalvaged, 0);
  save.stats.totalSonarUses = toCount(stats.totalSonarUses, 0);
  save.stats.totalDamageTaken = toFiniteNumber(stats.totalDamageTaken, 0, 0);
  save.stats.totalToolsUsed = toCount(stats.totalToolsUsed, 0);
  save.stats.totalSuppliesUsed = toCount(stats.totalSuppliesUsed, 0);

  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  save.settings.language = settings.language === 'en' ? 'en' : 'zh';
  save.settings.sfx = settings.sfx !== false;
  save.settings.music = settings.music !== false;
  save.settings.screenShake = settings.screenShake !== false;
  save.settings.cinematicFx = settings.cinematicFx !== false;

  return save;
}

export class SaveManager {
  /**
   * @param {Storage|null} storage - localStorage-compatible; falls back to memory when unavailable.
   * @param {string} key
   */
  constructor(storage = null, key = SAVE_KEY) {
    this.key = key;
    this.memory = null;
    this.storage = storage;
    if (storage === null) {
      try {
        if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
          const probe = '__abyss_probe__';
          globalThis.localStorage.setItem(probe, '1');
          globalThis.localStorage.removeItem(probe);
          this.storage = globalThis.localStorage;
        }
      } catch {
        this.storage = null;
      }
    }
  }

  load() {
    const fresh = createDefaultSave();
    fresh.createdAt = Date.now();
    if (!this.storage) return fresh;
    try {
      const text = this.storage.getItem(this.key);
      if (!text) {
        const initial = { ...fresh };
        this.save(initial);
        return initial;
      }
      const parsed = JSON.parse(text);
      return normalizeSave(parsed);
    } catch {
      // Corrupted save: do not crash the game; keep the raw data under a backup key.
      try {
        const raw = this.storage.getItem(this.key);
        if (raw) this.storage.setItem(`${this.key}_corrupt_backup`, raw);
      } catch {
        /* ignore */
      }
      return fresh;
    }
  }

  save(save) {
    this.memory = save;
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify(save));
      return true;
    } catch {
      return false;
    }
  }

  reset() {
    const fresh = createDefaultSave();
    fresh.createdAt = Date.now();
    if (this.storage) {
      try {
        this.storage.removeItem(this.key);
      } catch {
        /* ignore */
      }
    }
    this.save(fresh);
    return fresh;
  }

  /** Export for manual backups / debugging. */
  export() {
    return this.memory ? JSON.parse(JSON.stringify(this.memory)) : null;
  }
}

export function isStorageAvailable() {
  try {
    const probe = '__abyss_probe__';
    globalThis.localStorage.setItem(probe, '1');
    globalThis.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
