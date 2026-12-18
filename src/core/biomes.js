// Three dive sectors: each owns a map template, threat roster, loot bias and palette key.
export const BIOME_IDS = ['sulfur_rift', 'kelp_labyrinth', 'crystal_abyss'];

export const BIOMES = Object.freeze({
  sulfur_rift: {
    id: 'sulfur_rift',
    name: { zh: '硫磺裂谷', en: 'Sulfur Rift' },
    desc: { zh: '热泉与鮟鱇鱼的领地，均衡而危险。', en: 'Thermal vents and anglerfish. Balanced and dangerous.' },
    tag: { zh: '均衡 · 鮟鱇鱼', en: 'BALANCED · ANGLERFISH' },
    palette: 'sulfur_rift',
    primary: 'anglerfish',
    jellyAnchors: [],
    jellyJitter: 0,
    stationAnchors: [
      { x: 838, y: 752 },
      { x: 1472, y: 634 }
    ],
    stationJitter: 22,
    rockTarget: 25,
    rockExtra: 0,
    rockBias: { rock: 3, basalt: 1, red_rock: 1 },
    decorMode: 'sulfur',
    lootBias: 'balanced',
    scatterRegions: [
      { xMin: 300, xMax: 450, yMin: 470, yMax: 810 },
      { xMin: 330, xMax: 560, yMin: 400, yMax: 880 },
      { xMin: 450, xMax: 820, yMin: 560, yMax: 900 },
      { xMin: 460, xMax: 860, yMin: 170, yMax: 400 },
      { xMin: 800, xMax: 1020, yMin: 470, yMax: 680 },
      { xMin: 1260, xMax: 1580, yMin: 180, yMax: 380 },
      { xMin: 1400, xMax: 1850, yMin: 780, yMax: 1080 },
      { xMin: 760, xMax: 1040, yMin: 120, yMax: 280 }
    ],
    w1: { x: 690, y: 495, angle: -0.24, jx: 46, jy: 48, ja: 0.1 },
    w2: { x: 1090, y: 325, angle: 0.18, jx: 42, jy: 34, ja: 0.1 },
    ruin: { x: 1705, y: 400, jx: 42, jy: 36 },
    danger: { x: 1125, y: 820, jx: 34, jy: 30 },
    waypointOffsets: [
      [-55, 10],
      [155, -38],
      [212, -196],
      [48, -268],
      [-92, -138]
    ],
    scatterWeights: { scrap_metal: 30, copper_coil: 24, old_toolbox: 16, wreck_crate: 5, silverware: 4, gold_watch: 2, ancient_statue: 1, black_box: 1 },
    zoneLabel: 'EXPLORATION SECTOR // 01',
    explore: { x: 520, y: 650, r: 340 }
  },
  kelp_labyrinth: {
    id: 'kelp_labyrinth',
    name: { zh: '藻冢迷宫', en: 'Kelp Labyrinth' },
    desc: { zh: '沉船被巨藻吞没，电光水母在幽绿的海藻林间漂浮。', en: 'Wrecks swallowed by giant kelp, with electric jellies drifting between the fronds.' },
    tag: { zh: '藻海 · 电光水母', en: 'KELP · ELECTRIC JELLIES' },
    palette: 'kelp_labyrinth',
    primary: 'anglerfish',
    jellyAnchors: [
      { x: 1445, y: 470 },
      { x: 1300, y: 640 },
      { x: 700, y: 392 },
      { x: 1368, y: 968 }
    ],
    jellyJitter: 26,
    stationAnchors: [
      { x: 800, y: 640 },
      { x: 1400, y: 540 }
    ],
    stationJitter: 22,
    rockTarget: 30,
    rockExtra: 4,
    rockBias: { rock: 4, basalt: 1, red_rock: 1 },
    decorMode: 'kelp',
    lootBias: 'kelp',
    scatterRegions: [
      { xMin: 320, xMax: 560, yMin: 420, yMax: 860 },
      { xMin: 460, xMax: 840, yMin: 520, yMax: 820 },
      { xMin: 760, xMax: 1080, yMin: 600, yMax: 1080 },
      { xMin: 1180, xMax: 1580, yMin: 660, yMax: 1060 },
      { xMin: 1380, xMax: 1840, yMin: 800, yMax: 1100 },
      { xMin: 1080, xMax: 1480, yMin: 120, yMax: 300 },
      { xMin: 1400, xMax: 1880, yMin: 260, yMax: 600 },
      { xMin: 440, xMax: 900, yMin: 120, yMax: 300 }
    ],
    w1: { x: 610, y: 955, angle: 0.34, jx: 44, jy: 30, ja: 0.12 },
    w2: { x: 1130, y: 860, angle: -0.22, jx: 46, jy: 32, ja: 0.12 },
    ruin: { x: 1680, y: 700, jx: 38, jy: 38 },
    danger: { x: 1010, y: 410, jx: 36, jy: 30 },
    waypointOffsets: [
      [-55, 10],
      [150, -36],
      [190, -172],
      [40, -224],
      [-90, -122]
    ],
    scatterWeights: { scrap_metal: 25, copper_coil: 21, old_toolbox: 15, wreck_crate: 10, silverware: 9, gold_watch: 3, ancient_statue: 1, black_box: 1 },
    zoneLabel: 'KELP LABYRINTH // K-02',
    explore: { x: 640, y: 700, r: 360 }
  },
  crystal_abyss: {
    id: 'crystal_abyss',
    name: { zh: '晶渊遗境', en: 'Crystal Abyss' },
    desc: { zh: '巨型晶簇环绕的远古遗迹，沉默的守卫仍在履行职责。', en: 'Ancient ruins ringed by giant crystals. A silent warden still keeps its vigil.' },
    tag: { zh: '遗迹 · 遗迹守卫', en: 'RUINS · RUIN WARDEN' },
    palette: 'crystal_abyss',
    primary: 'warden',
    jellyAnchors: [
      { x: 1420, y: 300 },
      { x: 1460, y: 600 }
    ],
    jellyJitter: 24,
    stationAnchors: [
      { x: 820, y: 480 },
      { x: 1430, y: 760 }
    ],
    stationJitter: 22,
    rockTarget: 27,
    rockExtra: 3,
    rockBias: { rock: 1, basalt: 4, red_rock: 1 },
    decorMode: 'crystal',
    lootBias: 'crystal',
    scatterRegions: [
      { xMin: 320, xMax: 540, yMin: 460, yMax: 840 },
      { xMin: 430, xMax: 760, yMin: 470, yMax: 640 },
      { xMin: 760, xMax: 1120, yMin: 420, yMax: 760 },
      { xMin: 820, xMax: 1180, yMin: 160, yMax: 300 },
      { xMin: 1180, xMax: 1640, yMin: 760, yMax: 1100 },
      { xMin: 1340, xMax: 1840, yMin: 660, yMax: 1000 },
      { xMin: 1300, xMax: 1620, yMin: 520, yMax: 640 },
      { xMin: 1520, xMax: 1900, yMin: 220, yMax: 310 }
    ],
    w1: { x: 650, y: 310, angle: 0.22, jx: 44, jy: 34, ja: 0.12 },
    w2: { x: 990, y: 960, angle: -0.26, jx: 44, jy: 30, ja: 0.12 },
    ruin: { x: 1610, y: 420, jx: 34, jy: 34 },
    danger: { x: 1260, y: 790, jx: 32, jy: 28 },
    waypointOffsets: [
      [-150, -20],
      [-20, -140],
      [125, -40],
      [80, 125],
      [-80, 110]
    ],
    wardenRing: [
      [-150, -20],
      [-20, -140],
      [125, -40],
      [80, 125],
      [-80, 110]
    ],
    scatterWeights: { scrap_metal: 22, copper_coil: 19, old_toolbox: 14, wreck_crate: 8, silverware: 6, gold_watch: 4, ancient_statue: 3, black_box: 2 },
    zoneLabel: 'CRYSTAL ABYSS // C-03',
    explore: { x: 680, y: 640, r: 360 }
  }
});

export function getBiome(id) {
  return BIOMES[id] || BIOMES.sulfur_rift;
}

export function isBiomeId(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(BIOMES, id);
}
