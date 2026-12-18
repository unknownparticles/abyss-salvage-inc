import { ECONOMY, SUB_BASE } from './config.js';

export const UPGRADE_KEYS = Object.freeze(['oxygen', 'sonar', 'arm']);

// Values and costs follow GDD §3.4. Index = current level, each purchase raises one level.
export const UPGRADES = Object.freeze({
  oxygen: {
    key: 'oxygen',
    maxLevel: 2,
    values: [240, 300, 360],
    costs: [1200, 3000],
    unit: 's'
  },
  sonar: {
    key: 'sonar',
    maxLevel: 2,
    values: [320, 420, 540],
    costs: [1000, 2500],
    unit: 'px'
  },
  arm: {
    key: 'arm',
    maxLevel: 2,
    values: [85, 120, 160],
    costs: [1500, 3000],
    unit: 'px'
  }
});

export function upgradeLevel(upgrades, key) {
  return Math.max(0, Math.min(UPGRADES[key].maxLevel, Number(upgrades?.[key] ?? 0)));
}

export function upgradeCost(key, currentLevel) {
  const def = UPGRADES[key];
  if (!def || currentLevel >= def.maxLevel) return null;
  return def.costs[currentLevel];
}

export function nextUpgradeValue(key, currentLevel) {
  const def = UPGRADES[key];
  if (!def || currentLevel >= def.maxLevel) return null;
  return def.values[currentLevel + 1];
}

export function currentUpgradeValue(key, currentLevel) {
  return UPGRADES[key].values[upgradeLevel({ [key]: currentLevel }, key)];
}

export function canBuyUpgrade(save, key) {
  const level = upgradeLevel(save.upgrades, key);
  const cost = upgradeCost(key, level);
  return cost !== null && save.cash >= cost;
}

/** Mutates `save`; callers persist afterwards. Returns a structured result. */
export function buyUpgrade(save, key) {
  if (!UPGRADES[key]) return { ok: false, reason: 'unknown' };
  const level = upgradeLevel(save.upgrades, key);
  if (level >= UPGRADES[key].maxLevel) return { ok: false, reason: 'maxed' };
  const cost = UPGRADES[key].costs[level];
  if (save.cash < cost) return { ok: false, reason: 'poor', cost };
  save.cash -= cost;
  save.upgrades[key] = level + 1;
  return { ok: true, key, fromLevel: level, toLevel: level + 1, cost };
}

export function getSubStats(upgrades) {
  const o = upgradeLevel(upgrades, 'oxygen');
  const s = upgradeLevel(upgrades, 'sonar');
  const a = upgradeLevel(upgrades, 'arm');
  return {
    maxSpeed: SUB_BASE.maxSpeed,
    boostSpeed: SUB_BASE.boostSpeed,
    accel: SUB_BASE.accel,
    decel: SUB_BASE.decel,
    maxOxygen: UPGRADES.oxygen.values[o],
    maxHull: SUB_BASE.hull,
    cargoCapacity: SUB_BASE.cargo,
    sonarRange: UPGRADES.sonar.values[s],
    armRange: UPGRADES.arm.values[a],
    lightRange: SUB_BASE.lightRange,
    boostDuration: SUB_BASE.boostDuration,
    boostCooldown: SUB_BASE.boostCooldown,
    invulnTime: SUB_BASE.invulnTime,
    radius: SUB_BASE.radius,
    levels: { oxygen: o, sonar: s, arm: a }
  };
}

export function payDebt(save, amount = null) {
  if (save.debt <= 0) return { ok: false, reason: 'cleared', paid: 0 };
  const pay = Math.min(save.debt, amount ?? ECONOMY.debtPayStep);
  if (pay <= 0 || save.cash < pay) {
    return { ok: false, reason: 'poor', needed: pay };
  }
  save.cash -= pay;
  save.debt -= pay;
  if (save.debt <= 0) {
    save.debt = 0;
    save.debtCleared = true;
  }
  return { ok: true, paid: pay, debtLeft: save.debt, cleared: save.debtCleared };
}
