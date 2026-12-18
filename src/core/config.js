// Central balance & world constants. Everything here comes from the GDD unless noted.
export const GAME_TITLE = 'ABYSS SALVAGE INC.';

export const WORLD = Object.freeze({
  cols: 64,
  rows: 40,
  tile: 32,
  width: 64 * 32, // 2048
  height: 40 * 32 // 1280
});

export const SUB_BASE = Object.freeze({
  maxSpeed: 190,
  accel: 700,
  decel: 640,
  oxygen: 240,
  hull: 100,
  cargo: 8,
  sonarRange: 320,
  lightRange: 260,
  boostSpeed: 360,
  boostAccel: 1450,
  boostDuration: 1.2,
  boostCooldown: 10,
  armRange: 85,
  radius: 21,
  boostOxygenCost: 0.5,
  sonarCooldown: 1.4,
  sonarRevealTime: 8.0,
  invulnTime: 1.35,
  extractTime: 1.8,
  extractRadius: 112
});

export const CREATURE = Object.freeze({
  lightDetect: 260,
  darkDetect: 135,
  proximityDetect: 62,
  patrolSpeed: 56,
  suspiciousSpeed: 86,
  chaseSpeed: 155,
  searchSpeed: 92,
  returnSpeed: 96,
  touchDamage: 25,
  loseTime: 5.0,
  alertTime: 0.55,
  searchTime: 4.5,
  biteRecover: 1.35,
  radius: 42,
  attackRange: 54,
  chaseGiveUpDistance: 760,
  sonarNoise: 200,
  boostNoise: 300,
  salvageNoise: 170,
  legendaryNoise: 300
});

export const ECONOMY = Object.freeze({
  startingCash: 1000,
  startingDebt: 5000,
  debtPayStep: 500,
  legendaryPityLimit: 2
});

export const COLORS = Object.freeze({
  abyss: '#071722',
  mid: '#0B2C3B',
  lamp: '#D6EAF0',
  amber: '#F2B84B',
  danger: '#E45C4C',
  common: '#A7B7BC',
  fine: '#8FB8D8',
  rare: '#57D6C5',
  epic: '#F0C86A',
  legendary: '#D9AEFF'
});

export const GUIDED_SEED = 20261218;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function moveToward(current, target, maxDelta) {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

export function easeOutCubic(t) {
  const p = 1 - clamp(t, 0, 1);
  return 1 - p * p * p;
}

export function formatMoney(n) {
  return Math.round(n).toLocaleString('en-US');
}
