// Data-driven loot table — exact values from the GDD (§3.2).
export const RARITY = Object.freeze({
  common: { key: 'common', color: '#A7B7BC', glow: 'rgba(167,183,188,0.55)', order: 0 },
  fine: { key: 'fine', color: '#8FB8D8', glow: 'rgba(143,184,216,0.65)', order: 1 },
  rare: { key: 'rare', color: '#57D6C5', glow: 'rgba(87,214,197,0.75)', order: 2 },
  epic: { key: 'epic', color: '#F0C86A', glow: 'rgba(240,200,106,0.85)', order: 3 },
  legendary: { key: 'legendary', color: '#D9AEFF', glow: 'rgba(217,174,255,0.95)', order: 4 }
});

export const RARITY_WEIGHTS = Object.freeze({
  common: 58,
  fine: 25,
  rare: 14,
  epic: 2.5,
  legendary: 0.5
});

export const ITEMS = Object.freeze({
  scrap_metal: {
    id: 'scrap_metal',
    name: { zh: '废铁', en: 'Scrap Metal' },
    desc: { zh: '锈蚀的船体钢板，压舱也值几个钱。', en: 'Corroded hull plating. Worth a few credits by weight.' },
    rarity: 'common',
    value: 80,
    size: 1,
    weight: 34,
    zoneHint: { zh: '探索区', en: 'Exploration zone' }
  },
  copper_coil: {
    id: 'copper_coil',
    name: { zh: '铜线圈', en: 'Copper Coil' },
    desc: { zh: '旧电机里拆出的纯铜绕组，回收站来者不拒。', en: 'Pure copper windings from an old motor. Scrapyards always pay.' },
    rarity: 'common',
    value: 120,
    size: 1,
    weight: 28,
    zoneHint: { zh: '探索区', en: 'Exploration zone' }
  },
  old_toolbox: {
    id: 'old_toolbox',
    name: { zh: '旧工具箱', en: 'Old Toolbox' },
    desc: { zh: '工具早已锈死，但箱扣上的黄铜还算完整。', en: 'The tools are seized with rust, but the brass latches held up.' },
    rarity: 'common',
    value: 180,
    size: 1,
    weight: 18,
    zoneHint: { zh: '沉船区', en: 'Wreck zone' }
  },
  wreck_crate: {
    id: 'wreck_crate',
    name: { zh: '沉船货箱', en: 'Wreck Cargo Crate' },
    desc: { zh: '封条完好，里面的货物应该还没被海水泡烂。', en: 'Seals intact. Whatever is inside may have survived the water.' },
    rarity: 'fine',
    value: 350,
    size: 2,
    weight: 10,
    zoneHint: { zh: '沉船区', en: 'Wreck zone' }
  },
  silverware: {
    id: 'silverware',
    name: { zh: '银质餐具', en: 'Silverware Set' },
    desc: { zh: '某位船长的最后晚宴，银叉依旧发亮。', en: 'A captain’s last dinner service. The silver still catches the light.' },
    rarity: 'fine',
    value: 500,
    size: 1,
    weight: 8,
    zoneHint: { zh: '沉船区', en: 'Wreck zone' }
  },
  gold_watch: {
    id: 'gold_watch',
    name: { zh: '黄金怀表', en: 'Gold Pocket Watch' },
    desc: { zh: '指针停在 03:17。表壳是实打实的足金。', en: 'Frozen at 03:17. The case is solid gold.' },
    rarity: 'rare',
    value: 900,
    size: 1,
    weight: 8,
    zoneHint: { zh: '沉船区', en: 'Wreck zone' }
  },
  ancient_statue: {
    id: 'ancient_statue',
    name: { zh: '古代雕像', en: 'Ancient Statue' },
    desc: { zh: '不属于任何已知文明的神像，看久了会让人不安。', en: 'A deity from no known civilisation. Staring too long makes you uneasy.' },
    rarity: 'rare',
    value: 1400,
    size: 2,
    weight: 5,
    zoneHint: { zh: '沉船区 / 遗迹区', en: 'Wreck / Ruin zone' }
  },
  black_box: {
    id: 'black_box',
    name: { zh: '黑匣子', en: 'Black Box' },
    desc: { zh: '飞行记录仪。里面的最后一段录音，也许不该被听见。', en: 'A flight recorder. The last audio log is perhaps better left unheard.' },
    rarity: 'rare',
    value: 1800,
    size: 1,
    weight: 4,
    zoneHint: { zh: '沉船区', en: 'Wreck zone' }
  },
  deep_crystal: {
    id: 'deep_crystal',
    name: { zh: '深海晶体', en: 'Deep-Sea Crystal' },
    desc: { zh: '在高压黑暗中生长的发光晶体，黑市愿意高价收购。', en: 'A luminous crystal grown under crushing darkness. The black market pays well.' },
    rarity: 'epic',
    value: 3000,
    size: 1,
    weight: 3,
    zoneHint: { zh: '危险区 / 遗迹区', en: 'Danger / Ruin zone' }
  },
  ancient_relic: {
    id: 'ancient_relic',
    name: { zh: '未知遗物', en: 'Unknown Relic' },
    desc: { zh: '声呐无法识别的物体。它似乎在回应你的探照灯。', en: 'An object sonar cannot classify. It seems to answer your searchlight.' },
    rarity: 'legendary',
    value: 6000,
    size: 1,
    weight: 1.5,
    zoneHint: { zh: '遗迹区', en: 'Ruin zone' }
  }
});

export const ITEM_IDS = Object.freeze(Object.keys(ITEMS));

export function getItem(id) {
  return ITEMS[id] || null;
}

export function itemName(id, lang = 'zh') {
  const item = ITEMS[id];
  return item ? item.name[lang] || item.name.zh : id;
}

export function rarityLabel(rarity, lang = 'zh') {
  const labels = {
    common: { zh: '普通', en: 'Common' },
    fine: { zh: '优秀', en: 'Fine' },
    rare: { zh: '稀有', en: 'Rare' },
    epic: { zh: '史诗', en: 'Epic' },
    legendary: { zh: '传说', en: 'Legendary' }
  };
  return labels[rarity]?.[lang] || rarity;
}

export function itemsByRarity(rarity, pool = ITEM_IDS) {
  return pool.filter((id) => ITEMS[id].rarity === rarity);
}

export function rollWeightedItem(rng, options = {}) {
  const { allow = ITEM_IDS, exclude = [], rarity = null } = options;
  let pool = ITEM_IDS.filter((id) => allow.includes(id) && !exclude.includes(id));
  if (rarity) pool = pool.filter((id) => ITEMS[id].rarity === rarity);
  if (!pool.length) return null;
  const total = pool.reduce((sum, id) => sum + ITEMS[id].weight, 0);
  let roll = rng.next() * total;
  for (const id of pool) {
    roll -= ITEMS[id].weight;
    if (roll <= 0) return id;
  }
  return pool[pool.length - 1];
}

export function cargoUsed(cargo) {
  return cargo.reduce((sum, id) => {
    const item = ITEMS[id];
    if (!item || item.size <= 0) return sum + 1;
    return sum + item.size;
  }, 0);
}

export function cargoValue(cargo) {
  return cargo.reduce((sum, id) => sum + (ITEMS[id]?.value || 0), 0);
}

export function cargoCells(cargo) {
  // Used by the HUD: expand item entries into occupied cargo cells payload.
  return cargo.map((id) => {
    const item = ITEMS[id];
    return { id, size: item?.size || 1, rarity: item?.rarity || 'common', value: item?.value || 0 };
  });
}
