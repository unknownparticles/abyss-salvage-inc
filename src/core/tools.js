// Carry-in consumable tools bought in the refit bay and used during a dive.
export const TOOL_MAX = 3;
export const SUPPLY = Object.freeze({ hull: 30, oxygen: 45, decoy: 1, radius: 86 });
export const TOOL_IDS = ['oxygen_canister', 'repair_kit', 'decoy_beacon'];

export const TOOLS = Object.freeze({
  oxygen_canister: {
    id: 'oxygen_canister',
    price: 120,
    oxygen: 50,
    key: '1',
    icon: 'canister',
    color: '#57d6c5',
    name: { zh: '应急氧气罐', en: 'Emergency O₂ Canister' },
    short: { zh: '氧气', en: 'O₂' },
    desc: { zh: '立即恢复 50 秒氧气（不超过上限）。', en: 'Instantly restores 50s of oxygen (up to max).' }
  },
  repair_kit: {
    id: 'repair_kit',
    price: 150,
    hull: 35,
    key: '2',
    icon: 'wrench',
    color: '#a9d69c',
    name: { zh: '维修工具箱', en: 'Repair Kit' },
    short: { zh: '维修', en: 'FIX' },
    desc: { zh: '立即修复 35 点船体耐久（不超过上限）。', en: 'Instantly repairs 35 hull (up to max).' }
  },
  decoy_beacon: {
    id: 'decoy_beacon',
    price: 100,
    ttl: 7,
    noiseRadius: 520,
    pulseInterval: 1,
    key: '3',
    icon: 'decoy',
    color: '#d9aeff',
    name: { zh: '声呐诱饵浮标', en: 'Sonar Decoy Beacon' },
    short: { zh: '诱饵', en: 'DECOY' },
    desc: { zh: '原地部署 7 秒，持续发出噪声把追击者引开。', en: 'Deploys for 7s, pulsing noise that lures pursuers away.' }
  }
});

export function createEmptyTools() {
  return { oxygen_canister: 0, repair_kit: 0, decoy_beacon: 0 };
}

export function sanitizeTools(raw) {
  const out = createEmptyTools();
  if (!raw || typeof raw !== 'object') return out;
  for (const id of TOOL_IDS) {
    const n = Math.floor(Number(raw[id]));
    out[id] = Number.isFinite(n) ? Math.max(0, Math.min(TOOL_MAX, n)) : 0;
  }
  return out;
}

export function canBuyTool(save, type) {
  const def = TOOLS[type];
  if (!def) return false;
  const stock = Number(save.tools?.[type] || 0);
  return stock < TOOL_MAX && save.cash >= def.price;
}

/** Mutates save; caller persists afterwards. */
export function buyTool(save, type) {
  const def = TOOLS[type];
  if (!def) return { ok: false, reason: 'unknown' };
  if (!save.tools || typeof save.tools !== 'object') save.tools = createEmptyTools();
  const stock = Number(save.tools[type] || 0);
  if (stock >= TOOL_MAX) return { ok: false, reason: 'full', stock, max: TOOL_MAX };
  if (save.cash < def.price) return { ok: false, reason: 'poor', cost: def.price, short: def.price - save.cash };
  save.cash -= def.price;
  save.tools[type] = stock + 1;
  return { ok: true, type, stock: stock + 1, cost: def.price };
}
