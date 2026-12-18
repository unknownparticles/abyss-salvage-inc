// Small deterministic PRNG (mulberry32) so every dive seed is reproducible.
export function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    let h = seed >>> 0;
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b);
    h ^= h >>> 16;
    return h >>> 0;
  }
  const str = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return hashSeed(h >>> 0);
}

export class RNG {
  constructor(seed) {
    this.seed = seed;
    this.state = hashSeed(seed) || 0x9e3779b9;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  float(min = 0, max = 1) {
    return min + this.next() * (max - min);
  }

  int(min, maxInclusive) {
    return Math.floor(this.float(min, maxInclusive + 1));
  }

  chance(probability) {
    return this.next() < probability;
  }

  pick(list) {
    if (!list || !list.length) return undefined;
    return list[Math.floor(this.next() * list.length)];
  }

  shuffle(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  fork(salt) {
    return new RNG(`${this.seed}:${salt}:${this.state}`);
  }
}

export function randomSeed() {
  const a = Math.floor(Math.random() * 0xffffffff) >>> 0;
  return `${Date.now().toString(36)}-${a.toString(36)}`;
}
