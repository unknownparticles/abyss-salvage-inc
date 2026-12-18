// Static artwork for the seabed: all drawn procedurally with Canvas 2D (no bitmap assets).
import { RNG } from '../core/rng.js';
import { RARITY } from '../core/items.js';

const TAU = Math.PI * 2;

export const BIOME_PALETTES = {
  sulfur_rift: {
    bg: ['#0d3949', '#0a2a39', '#071d2b', '#04121c'],
    explore: '#1f7276', explore2: '#1f9382', ruin: '#6250b4', deep: '#15465a',
    siltA: '#2f7680', siltB: '#205e6b', light: '#cdeff2'
  },
  kelp_labyrinth: {
    bg: ['#0d4039', '#0a342f', '#072624', '#041617'],
    explore: '#2f8f6d', explore2: '#2fa17c', ruin: '#625bb4', deep: '#1c5e4f',
    siltA: '#3c9174', siltB: '#286a5a', light: '#d5f5df'
  },
  crystal_abyss: {
    bg: ['#0b304f', '#092642', '#07192f', '#030c1a'],
    explore: '#2f6fa4', explore2: '#3484bc', ruin: '#7c5bdb', deep: '#1c4a7a',
    siltA: '#3a709f', siltB: '#254d70', light: '#ddd9ff'
  }
};

export function rgba(hex, alpha = 1) {
  if (!hex) return `rgba(255,255,255,${alpha})`;
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function smoothClosedPath(ctx, pts) {
  const n = pts.length;
  if (!n) return;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  let m = mid(pts[n - 1], pts[0]);
  ctx.beginPath();
  ctx.moveTo(m.x, m.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const next = pts[(i + 1) % n];
    const mn = mid(p, next);
    ctx.quadraticCurveTo(p.x, p.y, mn.x, mn.y);
  }
  ctx.closePath();
}

function blobPoints(rng, cx, cy, rx, ry, count = 12, rough = 0.25, rot = 0) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rot;
    const k = 1 + rng.float(-rough, rough);
    pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
  }
  return pts;
}

function fillBlob(ctx, rng, cx, cy, rx, ry, fill, stroke = null, lineWidth = 1, rough = 0.24, count = 13) {
  const pts = blobPoints(rng, cx, cy, rx, ry, count, rough);
  smoothClosedPath(ctx, pts);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function radialPatch(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.55, rgba(color, alpha * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ------------------------------------------------------------------ items

/** Draws a 48×48 item glyph centred at (0,0) in local coordinates. */
export function drawItemGlyph(ctx, type) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (type) {
    case 'scrap_metal': {
      ctx.fillStyle = '#6f858d';
      ctx.strokeStyle = '#d2e0e3';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-19, 12); ctx.lineTo(-8, -14); ctx.lineTo(6, -9); ctx.lineTo(4, 1); ctx.lineTo(19, 8); ctx.lineTo(14, 19); ctx.lineTo(-11, 18); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#2f444d'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(0, 2); ctx.lineTo(-5, 10); ctx.moveTo(4, 1); ctx.lineTo(14, 19); ctx.stroke();
      ctx.fillStyle = '#22343b';
      for (const [x, y] of [[-12, 14], [11, 12], [2, 17]]) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = 'rgba(160,90,55,.85)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-17, 15); ctx.quadraticCurveTo(-9, 8, -3, 14); ctx.stroke();
      break;
    }
    case 'copper_coil': {
      for (let i = 2; i >= 0; i--) {
        ctx.fillStyle = ['#8e4a29', '#b56438', '#da8447'][i];
        ctx.strokeStyle = ['#f2a36a', '#ffc289', '#ffe0ba'][i];
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(-3, 4 + (2 - i) * 4, 15, 8, 0, 0, TAU); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#273f47'; ctx.strokeStyle = '#f6c193'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(-3, 4, 6.5, 3.2, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f2a05f'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(9, 8); ctx.bezierCurveTo(17, 6, 20, 13, 19, 17); ctx.moveTo(13, 14); ctx.bezierCurveTo(19, 10, 22, 12, 23, 15); ctx.stroke();
      break;
    }
    case 'old_toolbox': {
      ctx.fillStyle = '#733922'; ctx.strokeStyle = '#f2b84b'; ctx.lineWidth = 1.8;
      roundRectPath(ctx, -20, -4, 40, 24, 4); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#d5bc98'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-10, -11); ctx.quadraticCurveTo(-10, -15, -6, -15); ctx.lineTo(6, -15); ctx.quadraticCurveTo(10, -15, 10, -11); ctx.lineTo(10, -4); ctx.stroke();
      ctx.strokeStyle = '#f2b84b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-20, 5); ctx.lineTo(20, 5); ctx.stroke();
      ctx.fillStyle = '#f2b84b'; roundRectPath(ctx, -5, 1, 10, 9, 1.5); ctx.fill();
      ctx.fillStyle = '#3b2418'; ctx.beginPath(); ctx.arc(0, 5.5, 1.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,10,.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(-8, 12); ctx.moveTo(9, 12); ctx.lineTo(15, 12); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,130,70,.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-16, 19); ctx.quadraticCurveTo(-9, 16, -4, 19); ctx.stroke();
      break;
    }
    case 'wreck_crate': {
      ctx.fillStyle = '#214557'; ctx.strokeStyle = '#93bdd8'; ctx.lineWidth = 2;
      roundRectPath(ctx, -21, -15, 42, 30, 3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(130,175,200,.65)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-21, -6); ctx.lineTo(21, -6); ctx.moveTo(-21, 8); ctx.lineTo(21, 8); ctx.moveTo(-9, -15); ctx.lineTo(-9, 15); ctx.moveTo(9, -15); ctx.lineTo(9, 15); ctx.stroke();
      ctx.fillStyle = '#F2B84B'; ctx.fillRect(-21, -2.5, 42, 5.5);
      ctx.fillStyle = '#13232b';
      for (let x = -19; x < 21; x += 8) { ctx.beginPath(); ctx.moveTo(x, -2.5); ctx.lineTo(x + 4, -2.5); ctx.lineTo(x + 2, 3); ctx.lineTo(x - 2, 3); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#f2b84b'; ctx.strokeStyle = '#3a2b12'; ctx.lineWidth = 1.2;
      roundRectPath(ctx, -5, -7, 10, 14, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#203038'; ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(155,205,230,.6)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-17, -11); ctx.lineTo(-11, -11); ctx.moveTo(11, 12); ctx.lineTo(17, 11); ctx.stroke();
      break;
    }
    case 'silverware': {
      ctx.save(); ctx.rotate(-0.42);
      ctx.strokeStyle = '#eef7f8'; ctx.fillStyle = '#e3eef0'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-11, -21); ctx.lineTo(-11, -8); ctx.moveTo(-7, -21); ctx.lineTo(-7, -5); ctx.moveTo(-3, -21); ctx.lineTo(-3, -8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, -8); ctx.quadraticCurveTo(-7, -1, -3, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(-7, -1); ctx.lineTo(-7, 21); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, -21); ctx.bezierCurveTo(4, -15, 4, -4, 9, 0); ctx.lineTo(9, 21); ctx.stroke();
      ctx.strokeStyle = '#a9bcc2'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(8, -20); ctx.bezierCurveTo(5, -15, 5, -6, 8, -2); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(13, 12, 2, 0, TAU); ctx.fill();
      break;
    }
    case 'gold_watch': {
      ctx.strokeStyle = '#F2B84B'; ctx.lineWidth = 2; ctx.setLineDash([2.4, 3]);
      ctx.beginPath(); ctx.moveTo(7, -19); ctx.bezierCurveTo(17, -25, 24, -19, 21, -10); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#F2B84B'; ctx.beginPath(); ctx.arc(21, -8, 3.8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ab7a24'; roundRectPath(ctx, -3.5, -20, 7, 6, 2); ctx.fill();
      ctx.fillStyle = '#3b2c16'; ctx.strokeStyle = '#F2B84B'; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(0, 3, 16.5, 0, TAU); ctx.fill(); ctx.stroke();
      const g = ctx.createRadialGradient(-5, -3, 2, 0, 3, 14);
      g.addColorStop(0, '#fff6d6'); g.addColorStop(0.6, '#f2d896'); g.addColorStop(1, '#c79a48');
      ctx.fillStyle = g; ctx.strokeStyle = '#9c6e25'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(0, 3, 12.4, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6d5324'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 9.5, 3 + Math.sin(a) * 9.5); ctx.lineTo(Math.cos(a) * 11, 3 + Math.sin(a) * 11); ctx.stroke(); }
      ctx.strokeStyle = '#2c2416'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(0, -6); ctx.moveTo(0, 3); ctx.lineTo(6, 6.5); ctx.stroke();
      ctx.fillStyle = '#7b5220'; ctx.beginPath(); ctx.arc(0, 3, 1.8, 0, TAU); ctx.fill();
      break;
    }
    case 'ancient_statue': {
      const g = ctx.createLinearGradient(-15, -20, 15, 20);
      g.addColorStop(0, '#8fafb4'); g.addColorStop(0.5, '#5c787e'); g.addColorStop(1, '#365057');
      ctx.fillStyle = g; ctx.strokeStyle = '#c5e0e2'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-13, 21); ctx.lineTo(-10, 11); ctx.lineTo(-17, 1); ctx.lineTo(-13, -9); ctx.lineTo(-8, -12); ctx.lineTo(-7, -18); ctx.quadraticCurveTo(0, -23, 7, -18); ctx.lineTo(8, -12); ctx.lineTo(13, -9); ctx.lineTo(17, 1); ctx.lineTo(10, 11); ctx.lineTo(13, 21); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(28,48,54,.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-11, 3); ctx.lineTo(11, 3); ctx.moveTo(-8, 10); ctx.lineTo(8, 10); ctx.moveTo(0, 3); ctx.lineTo(0, 21); ctx.stroke();
      ctx.fillStyle = '#57D6C5'; ctx.shadowColor = '#57D6C5'; ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(-3, -1); ctx.lineTo(-9, 1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(9, -3); ctx.lineTo(3, -1); ctx.lineTo(9, 1); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#233c42'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(4, 6); ctx.stroke();
      break;
    }
    case 'black_box': {
      ctx.fillStyle = '#182329'; ctx.strokeStyle = '#78919c'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-13, -12); ctx.lineTo(13, -12); ctx.lineTo(19, -5); ctx.lineTo(19, 14); ctx.quadraticCurveTo(19, 18, 15, 18); ctx.lineTo(-15, 18); ctx.quadraticCurveTo(-19, 18, -19, 14); ctx.lineTo(-19, -5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F2B84B'; ctx.fillRect(-19, 0, 38, 4.5);
      ctx.fillStyle = '#E45C4C'; ctx.fillRect(-19, 6, 38, 1.4);
      for (const [x, c] of [[-12, '#E45C4C'], [-5, '#F2B84B'], [2, '#57D6C5']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, -6.5, 2, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#52666e'; roundRectPath(ctx, -12, 11, 24, 3.5, 1); ctx.fill();
      ctx.strokeStyle = '#9fb4bc'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -20); ctx.moveTo(-4, -17); ctx.lineTo(0, -21); ctx.lineTo(4, -17); ctx.stroke();
      break;
    }
    case 'deep_crystal': {
      ctx.shadowColor = 'rgba(87,214,197,.8)'; ctx.shadowBlur = 10;
      ctx.fillStyle = '#158a93'; ctx.strokeStyle = '#9ffcf0'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(1, -23); ctx.lineTo(11, -7); ctx.lineTo(6, 21); ctx.lineTo(-5, 21); ctx.lineTo(-11, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e2ad4d'; ctx.strokeStyle = '#fff0bd';
      ctx.beginPath(); ctx.moveTo(14, -14); ctx.lineTo(22, -3); ctx.lineTo(17, 16); ctx.lineTo(11, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0e6a7d'; ctx.strokeStyle = '#6de6da';
      ctx.beginPath(); ctx.moveTo(-15, -8); ctx.lineTo(-20, 1); ctx.lineTo(-14, 17); ctx.lineTo(-9, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(220,255,250,.9)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(1, -22); ctx.lineTo(0, 18); ctx.moveTo(-9, -3); ctx.lineTo(1, 4); ctx.lineTo(9, -6); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(-3, 8, 1.8, 0, TAU); ctx.fill();
      break;
    }
    case 'ancient_relic':
    default: {
      ctx.shadowColor = 'rgba(217,174,255,.9)'; ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(217,174,255,.6)'; ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 3.5]);
      ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.shadowBlur = 0;
      const g = ctx.createLinearGradient(-10, -20, 10, 20);
      g.addColorStop(0, '#6c4b9e'); g.addColorStop(0.5, '#38225a'); g.addColorStop(1, '#20143a');
      ctx.fillStyle = g; ctx.strokeStyle = '#D9AEFF'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(0, -23); ctx.lineTo(11, -8); ctx.lineTo(7, 21); ctx.lineTo(-7, 21); ctx.lineTo(-11, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(244,224,255,.85)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, 20); ctx.moveTo(-10, -8); ctx.lineTo(10, -8); ctx.moveTo(-7, 13); ctx.lineTo(0, 18); ctx.lineTo(7, 13); ctx.stroke();
      ctx.fillStyle = '#F0C86A'; ctx.strokeStyle = '#fff3cc'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(0, -1, 5.6, 3.4, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1c1128'; ctx.beginPath(); ctx.arc(0, -1, 1.7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#F0C86A';
      for (const [x, y] of [[-17, -14], [17, -14], [-16, 15], [16, 15]]) { ctx.beginPath(); ctx.arc(x, y, 1.5, 0, TAU); ctx.fill(); }
      break;
    }
  }
}

// ------------------------------------------------------------------ rocks

export function drawRock(ctx, rock) {
  const rng = new RNG(rock.seed);
  const r = rock.r;
  const n = 9 + rng.int(0, 3);
  const pts = [];
  const rot = rng.float(0, TAU);
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    const rr = r * rng.float(0.86, 1.02);
    pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
  }
  // 2.5D: key light top-left, extruded body toward bottom-right.
  const ex = Math.max(5, r * 0.2);
  const ey = Math.max(7, r * 0.28);
  const palettes = {
    rock: ['#557f8b', '#1e3a45', '#08141b', 'rgba(190,238,234,.58)'],
    basalt: ['#505c76', '#171f31', '#070b14', 'rgba(196,210,255,.55)'],
    red_rock: ['#82503f', '#2e1a16', '#120908', 'rgba(255,176,128,.55)']
  };
  const [c1, c2, c3, rim] = palettes[rock.kind] || palettes.rock;

  // Floating soft cast shadow + contact AO.
  ctx.save();
  ctx.translate(ex * 1.95, ey * 2.1);
  smoothClosedPath(ctx, pts);
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(ex * 0.55, ey * 0.62);
  smoothClosedPath(ctx, pts);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fill();
  ctx.restore();

  // Extruded side wall.
  ctx.save();
  ctx.translate(ex, ey);
  const sg = ctx.createLinearGradient(-r * 0.5, -r * 0.2, r * 0.7, r * 0.9);
  sg.addColorStop(0, c2);
  sg.addColorStop(0.55, c3);
  sg.addColorStop(1, '#020609');
  smoothClosedPath(ctx, pts);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Vertical facets to sell the block thickness.
  ctx.strokeStyle = 'rgba(255,255,255,.055)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    const p0 = pts[(i * 2 + 1) % n];
    if (p0.y < 0) continue;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y + ey * 0.1);
    ctx.lineTo(p0.x - ex * 0.15, p0.y + ey * 0.82);
    ctx.stroke();
  }
  ctx.restore();

  // Raised top face.
  const g = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.08, 0, 0, r * 1.05);
  g.addColorStop(0, c1);
  g.addColorStop(0.58, c2);
  g.addColorStop(1, '#0c1820');
  smoothClosedPath(ctx, pts);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.stroke();

  // Top-left edge light + inner facet.
  const top = pts.map((p) => ({ x: p.x * 0.6 - r * 0.12, y: p.y * 0.6 - r * 0.16 }));
  smoothClosedPath(ctx, top);
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.17)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.34)';
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = pts[i % n];
    if (a.x + a.y > r * 0.2) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * 0.82, a.y * 0.82);
    ctx.lineTo(a.x * 0.94 - 1, a.y * 0.94 - 1.5);
    ctx.stroke();
  }

  // Cracks.
  ctx.strokeStyle = 'rgba(0,0,0,.42)';
  ctx.lineWidth = Math.max(1, r * 0.03);
  const crackCount = 2 + rng.int(0, 2);
  for (let i = 0; i < crackCount; i++) {
    let a = rng.float(0, TAU);
    let x = rng.float(-r * 0.2, r * 0.2);
    let y = rng.float(-r * 0.2, r * 0.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      const len = r * rng.float(0.16, 0.28);
      a += rng.float(-0.7, 0.7);
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Moss / barnacle specks.
  for (let i = 0; i < 8; i++) {
    const a = rng.float(0, TAU);
    const rr = rng.float(0.1, 0.72) * r;
    ctx.fillStyle = rock.kind === 'red_rock' ? 'rgba(240,150,105,.24)' : rock.kind === 'basalt' ? 'rgba(150,190,255,.24)' : 'rgba(140,200,175,.24)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rr - r * 0.12, Math.sin(a) * rr - r * 0.16, rng.float(1, 2.6), 0, TAU);
    ctx.fill();
  }
  if (rock.kind === 'red_rock') {
    ctx.strokeStyle = 'rgba(255,120,80,.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.1); ctx.lineTo(-r * 0.06, -r * 0.1); ctx.lineTo(r * 0.1, r * 0.14); ctx.lineTo(r * 0.36, -r * 0.05);
    ctx.stroke();
  }
  if (rock.kind === 'basalt') {
    ctx.fillStyle = 'rgba(170,205,255,.6)';
    for (let i = 0; i < 4; i++) {
      const a = rng.float(0, TAU);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35 - r * 0.1, rng.float(1.2, 2.2), 0, TAU);
      ctx.fill();
    }
  }
}

// ------------------------------------------------------------------ wrecks

export function drawWreck(ctx, wreck) {
  const rng = new RNG(wreck.seed);
  ctx.save();
  ctx.translate(wreck.x, wreck.y);
  ctx.rotate(wreck.angle);
  ctx.lineJoin = 'round';

  const hullPath = () => {
    ctx.beginPath();
    ctx.moveTo(-99, -22);
    ctx.quadraticCurveTo(-106, -2, -96, 20);
    ctx.quadraticCurveTo(-83, 35, -52, 33);
    ctx.lineTo(28, 34);
    ctx.quadraticCurveTo(62, 30, 92, 11);
    ctx.quadraticCurveTo(104, 1, 95, -13);
    ctx.quadraticCurveTo(72, -31, 34, -33);
    ctx.lineTo(-58, -33);
    ctx.quadraticCurveTo(-88, -34, -99, -22);
    ctx.closePath();
  };

  // 2.5D: far cast shadow, extruded hull side wall, then raised deck.
  ctx.save();
  ctx.translate(24, 32);
  hullPath();
  ctx.fillStyle = 'rgba(0,0,0,.46)';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(10, 15);
  hullPath();
  const sideGrad = ctx.createLinearGradient(0, -34, 0, 36);
  sideGrad.addColorStop(0, '#1c2427');
  sideGrad.addColorStop(0.55, '#0a1216');
  sideGrad.addColorStop(1, '#03080b');
  ctx.fillStyle = sideGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Raised hull.
  const hullGrad = ctx.createLinearGradient(0, -34, 0, 34);
  hullGrad.addColorStop(0, '#757a69');
  hullGrad.addColorStop(0.32, '#565d51');
  hullGrad.addColorStop(0.7, '#353c39');
  hullGrad.addColorStop(1, '#232a2b');
  hullPath();
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(215,203,158,.7)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Inner rim shadow + top-left highlight for thickness.
  ctx.save();
  hullPath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 7;
  ctx.translate(3, 4);
  hullPath();
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,245,205,.42)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-92, -22);
  ctx.quadraticCurveTo(-78, -31, -56, -31);
  ctx.lineTo(28, -31);
  ctx.stroke();

  // Deck plates.
  ctx.strokeStyle = 'rgba(0,0,0,.26)';
  ctx.lineWidth = 1.2;
  for (const x of [-74, -48, -20, 12, 40, 68]) {
    ctx.beginPath(); ctx.moveTo(x, -31 + Math.abs(x + 30) * 0.02); ctx.lineTo(x + 4, 31); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(200,185,140,.14)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-88, -8); ctx.lineTo(82, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-86, 14); ctx.lineTo(76, 15); ctx.stroke();

  // Gunwale highlight.
  ctx.strokeStyle = 'rgba(245,225,170,.22)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-84, -27); ctx.lineTo(32, -27); ctx.quadraticCurveTo(68, -25, 88, -9); ctx.stroke();

  // Hull breaches.
  const holes = [
    [20, 7, 21, 12],
    [-34, 10, 11, 8],
    [62, -4, 8, 7]
  ];
  for (const [x, y, rx, ry] of holes) {
    ctx.save();
    ctx.fillStyle = '#061118';
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      pts.push({ x: x + Math.cos(a) * rx * rng.float(0.75, 1.1), y: y + Math.sin(a) * ry * rng.float(0.7, 1.1) });
    }
    smoothClosedPath(ctx, pts);
    ctx.fill();
    ctx.strokeStyle = 'rgba(215,185,125,.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Exposed ribs inside the hole.
    ctx.strokeStyle = 'rgba(205,175,115,.3)';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath(); ctx.moveTo(x + k * rx * 0.45, y - ry * 0.7); ctx.lineTo(x + k * rx * 0.45 + 2, y + ry * 0.7); ctx.stroke();
    }
    ctx.restore();
  }

  // Superstructure block.
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  roundRectPath(ctx, -64, -10, 44, 28, 4);
  ctx.fill();
  ctx.fillStyle = '#475350';
  ctx.strokeStyle = 'rgba(210,200,160,.62)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -68, -17, 44, 28, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(87,214,197,.28)';
  roundRectPath(ctx, -61, -11, 9, 6, 1.5); ctx.fill();
  roundRectPath(ctx, -47, -11, 9, 6, 1.5); ctx.fill();
  ctx.fillStyle = 'rgba(10,20,24,.55)';
  roundRectPath(ctx, -59, 1, 28, 6, 2); ctx.fill();

  // Torn exposed ribs near the stern.
  ctx.strokeStyle = 'rgba(210,185,130,.3)';
  ctx.lineWidth = 2.2;
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.arc(-8 + k * 8, 0, 30, -1.15, 1.15);
    ctx.stroke();
  }

  // Portholes.
  for (const x of [-26, 42, 70]) {
    ctx.fillStyle = '#0a171e';
    ctx.strokeStyle = 'rgba(190,175,130,.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, -19, 4.2, 0, TAU); ctx.fill(); ctx.stroke();
    if (x === 42) {
      ctx.fillStyle = 'rgba(242,184,75,.45)';
      ctx.beginPath(); ctx.arc(x, -19, 2.2, 0, TAU); ctx.fill();
    }
  }

  // Rust & barnacles.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = `rgba(165,85,50,${rng.float(0.12, 0.28)})`;
    ctx.beginPath();
    ctx.ellipse(rng.float(-88, 76), rng.float(-25, 27), rng.float(6, 15), rng.float(3, 8), rng.float(-0.5, 0.5), 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    const edge = rng.chance(0.5) ? -1 : 1;
    ctx.fillStyle = `rgba(165,200,180,${rng.float(0.14, 0.36)})`;
    ctx.beginPath();
    ctx.arc(rng.float(-92, 84), edge * rng.float(22, 33), rng.float(1, 2.8), 0, TAU);
    ctx.fill();
  }

  // Stencilled name on the foredeck.
  ctx.save();
  ctx.fillStyle = 'rgba(232,222,190,.42)';
  ctx.font = '700 9px "DIN Alternate", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.translate(-2, 27);
  ctx.fillText(wreck.name, 0, 0);
  ctx.restore();

  // A little kelp growing off the bow.
  ctx.strokeStyle = 'rgba(52,122,108,.65)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(88 + i * 3, -20 + i * 8);
    ctx.quadraticCurveTo(103 + i * 5, -28 + i * 12, 111 - i * 4, -35 + i * 15);
    ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ ruin

export function drawRuin(ctx, ruin) {
  const x = ruin.x;
  const y = ruin.y;
  ctx.save();
  ctx.translate(x, y);

  // Circular carved plinth: floating shadow, extruded rim wall, raised top.
  const base = ctx.createRadialGradient(-30, -36, 10, 0, 0, 132);
  base.addColorStop(0, '#3a556b');
  base.addColorStop(0.55, '#1d3145');
  base.addColorStop(1, '#0c1826');
  ctx.fillStyle = 'rgba(0,0,0,.46)';
  ctx.beginPath(); ctx.ellipse(20, 26, 134, 128, 0, 0, TAU); ctx.fill();
  const sideG = ctx.createLinearGradient(0, -116, 0, 150);
  sideG.addColorStop(0, '#0b1622');
  sideG.addColorStop(0.6, '#060e17');
  sideG.addColorStop(1, '#02060a');
  ctx.fillStyle = sideG;
  ctx.beginPath(); ctx.arc(8, 13, 128, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = base;
  ctx.beginPath(); ctx.arc(0, 0, 126, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(176,214,240,.48)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 122, Math.PI * 0.86, Math.PI * 1.56); ctx.stroke();

  // Concentric rings and inscribed geometry.
  ctx.strokeStyle = 'rgba(160,195,225,.2)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 102, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 72, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(217,174,255,.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const px = Math.cos(a) * 102;
    const py = Math.sin(a) * 102;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2 + Math.PI / 8;
    const b = a + (Math.PI * 3) / 4;
    ctx.moveTo(Math.cos(a) * 102, Math.sin(a) * 102);
    ctx.lineTo(Math.cos(b) * 102, Math.sin(b) * 102);
  }
  ctx.stroke();

  // Rune ticks around the outer ring.
  ctx.strokeStyle = 'rgba(217,174,255,.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    const r1 = 110;
    const r2 = i % 3 === 0 ? 119 : 114.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    ctx.stroke();
  }

  // Cracks.
  ctx.strokeStyle = 'rgba(3,8,12,.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = 0.6 + i * 1.55;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
    ctx.lineTo(Math.cos(a + 0.12) * 66, Math.sin(a + 0.12) * 66);
    ctx.lineTo(Math.cos(a - 0.06) * 96, Math.sin(a - 0.06) * 96);
    ctx.stroke();
  }

  // Altar.
  const ag = ctx.createRadialGradient(-8, -10, 2, 0, 0, 30);
  ag.addColorStop(0, '#526a80');
  ag.addColorStop(0.6, '#2a3c50');
  ag.addColorStop(1, '#131f2c');
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath(); ctx.arc(10, 14, 29, 0, TAU); ctx.fill();
  ctx.fillStyle = '#07101a';
  ctx.beginPath(); ctx.arc(4, 6, 27, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = ag;
  ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(232,200,255,.72)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.18)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0, 0, 23, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
  ctx.strokeStyle = 'rgba(217,174,255,.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(9, 0); ctx.lineTo(0, 14); ctx.lineTo(-9, 0); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = 'rgba(217,174,255,.75)';
  ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();

  // Rune dust glow.
  radialPatch(ctx, 0, 0, 140, '#9a7cff', 0.11);
  ctx.restore();

  // Pillars.
  for (const p of ruin.pillars) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,.52)';
    ctx.beginPath(); ctx.ellipse(10, 14, p.r + 4, p.r + 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#08121b';
    ctx.beginPath(); ctx.arc(4, 6, p.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (p.broken) {
      const pg = ctx.createLinearGradient(-p.r, -p.r, p.r, p.r);
      pg.addColorStop(0, '#7e9cae');
      pg.addColorStop(1, '#1f3242');
      ctx.fillStyle = pg;
      ctx.beginPath();
      const pts = [];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        pts.push({ x: Math.cos(a) * p.r * (i % 2 ? 0.92 : 0.7), y: Math.sin(a) * p.r * (i % 2 ? 0.72 : 0.9) });
      }
      smoothClosedPath(ctx, pts);
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,220,235,.4)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else {
      const pg = ctx.createRadialGradient(-p.r * 0.35, -p.r * 0.4, 2, 0, 0, p.r);
      pg.addColorStop(0, '#96b3c4');
      pg.addColorStop(0.5, '#49667c');
      pg.addColorStop(1, '#172838');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(205,225,240,.5)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20,35,45,.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(0, 0, p.r * 0.58, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-p.r * 0.58, 0); ctx.lineTo(p.r * 0.58, 0); ctx.moveTo(0, -p.r * 0.58); ctx.lineTo(0, p.r * 0.58); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(217,174,255,.7)';
    ctx.shadowColor = '#D9AEFF';
    ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

// ------------------------------------------------------------------ decor

export function drawDecor(ctx, d, t = 0) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  const s = d.size;
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const sway = Math.sin(t * 0.9 + d.phase) * 0.09;
  switch (d.kind) {
    case 'kelp':
    case 'red_kelp': {
      const c1 = d.kind === 'red_kelp' ? '#7c3b36' : '#2f7b70';
      const c2 = d.kind === 'red_kelp' ? '#b7654e' : '#57b39c';
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45 + sway;
        const len = 25 + (i % 3) * 8;
        ctx.strokeStyle = c1;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(i * 2 - 4, 8);
        ctx.quadraticCurveTo(Math.cos(a - Math.PI / 2) * len * 0.6 + 6, Math.sin(a - Math.PI / 2) * len * 0.6, Math.cos(a - Math.PI / 2) * len, Math.sin(a - Math.PI / 2) * len);
        ctx.stroke();
        ctx.fillStyle = c2;
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.ellipse(Math.cos(a - Math.PI / 2) * len * 0.72, Math.sin(a - Math.PI / 2) * len * 0.72, 6, 2.4, a + 0.5, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'grass': {
      ctx.strokeStyle = 'rgba(72,142,130,.6)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = -1.2 + i * 0.34 + sway * 0.5;
        ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(Math.cos(a - Math.PI / 2) * 10, Math.sin(a - Math.PI / 2) * 10, Math.cos(a - Math.PI / 2) * 22, Math.sin(a - Math.PI / 2) * 22); ctx.stroke();
      }
      break;
    }
    case 'coral':
    case 'violet_coral': {
      const c1 = d.kind === 'violet_coral' ? '#6a58ad' : '#a14e3c';
      const c2 = d.kind === 'violet_coral' ? '#c2a7ff' : '#de8764';
      ctx.strokeStyle = c1;
      ctx.fillStyle = c1;
      ctx.lineWidth = 5;
      const branches = [[-12, -16], [0, -25], [13, -18], [-6, -8], [7, -9]];
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -6); ctx.stroke();
      branches.forEach(([bx, by], i) => {
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(bx * 0.4, by * 0.5, bx, by); ctx.stroke();
        ctx.fillStyle = c2;
        ctx.beginPath(); ctx.arc(bx, by, 4.6 - (i % 2), 0, TAU); ctx.fill();
      });
      break;
    }
    case 'sponge': {
      ctx.fillStyle = '#a66a38';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(i * 8 - 8, -i % 2 * 5, 7, 14 + i * 3, -0.15 + i * 0.15, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#2a1b12';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(i * 8 - 8, -6 - (i % 2) * 5, 2.3, 0, TAU); ctx.fill(); }
      break;
    }
    case 'pebble': {
      ctx.fillStyle = 'rgba(75,105,114,.65)';
      ctx.beginPath(); ctx.ellipse(0, 0, 13, 8, 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(55,82,92,.6)';
      ctx.beginPath(); ctx.ellipse(11, 7, 7, 5, -0.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-11, 7, 5, 3.5, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'shell': {
      ctx.strokeStyle = 'rgba(220,185,170,.65)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 2, 11, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * 1.16 + i * 0.23;
        ctx.beginPath(); ctx.moveTo(0, 3); ctx.lineTo(Math.cos(a) * 11, 2 + Math.sin(a) * 11); ctx.stroke();
      }
      break;
    }
    case 'anemone': {
      ctx.fillStyle = '#1f5a62';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(105,220,205,.65)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + sway;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(180,255,240,.65)';
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + sway; ctx.beginPath(); ctx.arc(Math.cos(a) * 16, Math.sin(a) * 16, 1.8, 0, TAU); ctx.fill(); }
      break;
    }
    case 'bone': {
      ctx.strokeStyle = 'rgba(200,192,168,.55)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, 6); ctx.quadraticCurveTo(0, -10, 18, -3); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const px = -11 + i * 7;
        const py = 1 - i * 1.2;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + 6, py - 12, px + 2, py - 17); ctx.stroke();
      }
      break;
    }
    case 'rune_stone': {
      ctx.fillStyle = '#2a3848';
      ctx.strokeStyle = 'rgba(185,210,230,.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(-8, -14); ctx.lineTo(6, -18); ctx.lineTo(13, -5); ctx.lineTo(9, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(217,174,255,.65)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#D9AEFF'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(-2, -10); ctx.lineTo(-2, 4); ctx.lineTo(5, -3); ctx.lineTo(5, 3); ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }
    case 'crystal_spire': {
      const g = ctx.createRadialGradient(0, -8, 2, 0, -8, 30);
      g.addColorStop(0, 'rgba(160,130,255,.35)');
      g.addColorStop(0.55, 'rgba(120,100,230,.12)');
      g.addColorStop(1, 'rgba(110,90,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -8, 30, 0, TAU); ctx.fill();
      const shards = [[-10, 8, 6, -20, 15], [5, 10, 8, -28, 20], [15, 11, 10, -14, 18], [-2, 12, 6, -12, 24]];
      for (const [bx, by, bw, h, sw] of shards) {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath(); ctx.ellipse(bx + 4, by + 4, bw + 4, 4, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#3a3b83'; ctx.strokeStyle = '#b7a6ff'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw * 0.45, by + h * 0.45); ctx.lineTo(bx, by + h); ctx.lineTo(bx - bw * 0.45, by + h * 0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx, by + h); ctx.lineTo(bx + bw * 0.45, by + h * 0.45); ctx.lineTo(bx - bw * 0.45, by + h * 0.45); ctx.closePath();
        ctx.fillStyle = 'rgba(190,175,255,.45)'; ctx.fill();
        ctx.strokeStyle = 'rgba(230,225,255,.6)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + h); ctx.moveTo(bx - bw * 0.45, by + h * 0.45); ctx.lineTo(bx + bw * 0.45, by + h * 0.45); ctx.stroke();
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

// ------------------------------------------------------------------ extraction pad

function drawExtractionPad(ctx, map) {
  const e = map.extraction;
  ctx.save();
  ctx.translate(e.x, e.y);
  // Outer shadow, extruded steel rim and raised deck.
  ctx.fillStyle = 'rgba(0,0,0,.46)';
  ctx.beginPath(); ctx.arc(16, 22, e.r + 9, 0, TAU); ctx.fill();
  const rimG = ctx.createLinearGradient(0, -e.r, 0, e.r + 20);
  rimG.addColorStop(0, '#0c222c');
  rimG.addColorStop(0.6, '#061117');
  rimG.addColorStop(1, '#02070b');
  ctx.fillStyle = rimG;
  ctx.beginPath(); ctx.arc(7, 11, e.r + 2, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.5)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const deck = ctx.createRadialGradient(-30, -34, 10, 0, 0, e.r);
  deck.addColorStop(0, '#22596a');
  deck.addColorStop(0.58, '#113644');
  deck.addColorStop(1, '#071a23');
  ctx.fillStyle = deck;
  ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(125,235,225,.62)';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, e.r - 4, Math.PI * 0.86, Math.PI * 1.48); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,225,220,.24)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, e.r - 16, 0, TAU); ctx.stroke();
  // Hazard arcs.
  ctx.strokeStyle = 'rgba(242,184,75,.7)';
  ctx.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = i * (TAU / 8);
    ctx.beginPath(); ctx.arc(0, 0, e.r - 7, a, a + 0.28); ctx.stroke();
  }
  // Inner ring and spokes.
  ctx.strokeStyle = 'rgba(160,225,220,.28)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, TAU); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * (TAU / 8) + Math.PI / 8;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 64, Math.sin(a) * 64); ctx.lineTo(Math.cos(a) * 94, Math.sin(a) * 94); ctx.stroke();
  }
  // Grate.
  ctx.fillStyle = '#06141b';
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,195,.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath(); ctx.arc(0, 0, 8 + i * 4, 0, TAU); ctx.stroke();
  }
  // Mooring clamps.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * (Math.PI / 2);
    ctx.save();
    ctx.translate(Math.cos(a) * 100, Math.sin(a) * 100);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#394c55';
    ctx.strokeStyle = 'rgba(242,184,75,.75)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -11, -18, 22, 36, 4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F2B84B';
    roundRectPath(ctx, -6, -10, 12, 8, 2); ctx.fill();
    ctx.restore();
  }
  // Dock markings.
  ctx.fillStyle = 'rgba(190,235,232,.35)';
  ctx.font = '700 10px "DIN Alternate", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DOCK 07 // A-1', 0, e.r - 26);
  ctx.restore();
}

// ------------------------------------------------------------------ static map builder

export function buildStaticMap(map) {
  const canvas = document.createElement('canvas');
  canvas.width = map.width;
  canvas.height = map.height;
  const ctx = canvas.getContext('2d');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pal = BIOME_PALETTES[map.palette] || BIOME_PALETTES.sulfur_rift;

  // 1. Base depth gradient.
  const bg = ctx.createLinearGradient(0, 0, map.width, map.height);
  bg.addColorStop(0, pal.bg[0]);
  bg.addColorStop(0.42, pal.bg[1]);
  bg.addColorStop(0.78, pal.bg[2]);
  bg.addColorStop(1, pal.bg[3]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, map.width, map.height);

  // 2. Broad light pools per zone.
  radialPatch(ctx, 560, 620, 560, pal.explore, 0.3);
  radialPatch(ctx, map.spawn.x, map.spawn.y, 320, pal.explore2, 0.3);
  for (const w of map.wrecks) radialPatch(ctx, w.x, w.y, 260, '#9a7442', 0.2);
  radialPatch(ctx, map.ruins[0].x, map.ruins[0].y, 320, pal.ruin, 0.32);
  radialPatch(ctx, map.danger.x, map.danger.y, 330, '#843028', 0.38);
  radialPatch(ctx, 1400, 980, 380, pal.deep, 0.24);

  const rng = new RNG(`seabed:${map.seed}`);
  // 3. Silt banks & contour strata.
  for (let i = 0; i < 20; i++) {
    const cx = rng.float(80, map.width - 80);
    const cy = rng.float(80, map.height - 80);
    const rx = rng.float(110, 330);
    const ry = rx * rng.float(0.35, 0.7);
    const col = i % 3 === 0 ? pal.siltA : i % 3 === 1 ? pal.bg[2] : pal.siltB;
    fillBlob(ctx, rng, cx, cy, rx, ry, rgba(col, rng.float(0.07, 0.16)), rgba('#a8d6d2', rng.float(0.035, 0.075)), 1.4, 0.3, 14);
    if (i % 2 === 0) {
      fillBlob(ctx, rng, cx + rng.float(-30, 30), cy + rng.float(-14, 14), rx * 0.68, ry * 0.6, null, rgba('#a8d6d2', 0.055), 1.2, 0.3, 12);
    }
  }
  // Static caustic web impression (animated layer adds drifting highlights later).
  for (let i = 0; i < 22; i++) {
    const cx = rng.float(120, map.width - 120);
    const cy = rng.float(120, map.height - 120);
    const rx = rng.float(70, 190);
    const ry = rx * rng.float(0.35, 0.6);
    fillBlob(ctx, rng, cx, cy, rx, ry, null, rgba(pal.light, rng.float(0.035, 0.075)), 1.5, 0.3, 10);
  }

  // Dark trenches.
  for (let i = 0; i < 7; i++) {
    ctx.strokeStyle = `rgba(2,10,16,${rng.float(0.16, 0.3)})`;
    ctx.lineWidth = rng.float(16, 42);
    ctx.beginPath();
    let x = rng.float(0, map.width);
    let y = rng.float(0, map.height);
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += rng.float(80, 220);
      y += rng.float(-90, 90);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 4. Silt speckles & tiny shells.
  for (let i = 0; i < 1500; i++) {
    const x = rng.float(0, map.width);
    const y = rng.float(0, map.height);
    const bright = rng.chance(0.18);
    ctx.fillStyle = bright ? `rgba(200,235,225,${rng.float(0.1, 0.22)})` : `rgba(140,190,185,${rng.float(0.035, 0.11)})`;
    const r = rng.float(0.5, 1.9);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  // Faint survey marks.
  ctx.strokeStyle = 'rgba(120,200,200,.07)';
  ctx.lineWidth = 1;
  ctx.fillStyle = 'rgba(140,210,205,.13)';
  ctx.font = '600 11px "SF Mono", Menlo, monospace';
  for (let gx = 256; gx < map.width; gx += 512) {
    for (let gy = 256; gy < map.height; gy += 426) {
      ctx.beginPath(); ctx.moveTo(gx - 8, gy); ctx.lineTo(gx + 8, gy); ctx.moveTo(gx, gy - 8); ctx.lineTo(gx, gy + 8); ctx.stroke();
      ctx.fillText(`${String(gx).padStart(4, '0')} / ${String(gy).padStart(4, '0')}`, gx + 12, gy - 7);
    }
  }

  // 5. Zone floor art before props.
  drawDangerFloor(ctx, map, rng);
  drawRuin(ctx, map.ruins[0]);
  drawExtractionPad(ctx, map);

  // Zone labels stencilled onto the seabed.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = rgba(pal.light, 0.12);
  ctx.font = '700 25px "DIN Alternate", "Arial Narrow", sans-serif';
  ctx.fillText(map.zoneLabel || 'EXPLORATION SECTOR // 01', (map.zones.find((z) => z.type === 'explore') || { x: 520 }).x, 388);
  ctx.fillStyle = 'rgba(240,150,125,.12)';
  ctx.fillText('DANGER // BIOLOGICAL SIGNATURE', map.danger.x, map.danger.y + 150);
  ctx.fillStyle = 'rgba(217,174,255,.16)';
  ctx.fillText('RUIN SITE // UNCLASSIFIED', map.ruins[0].x, map.ruins[0].y - 152);
  ctx.fillStyle = 'rgba(242,184,75,.11)';
  ctx.fillText('WRECK FIELD', map.wrecks[0].x, map.wrecks[0].y - 118);
  ctx.fillText('WRECK FIELD', map.wrecks[1].x, map.wrecks[1].y + 116);
  ctx.restore();

  // 6. Decor (sorted so larger props overlap naturally).
  const decor = [...map.decor].sort((a, b) => a.y - b.y);
  for (const d of decor) drawDecor(ctx, d, 0);

  // 7. Wrecks and rocks.
  for (const w of map.wrecks) drawWreck(ctx, w);
  const rocks = [...map.rocks].sort((a, b) => a.y - b.y);
  for (const r of rocks) {
    ctx.save();
    ctx.translate(r.x, r.y);
    drawRock(ctx, r);
    ctx.restore();
  }

  // 8. Frame vignette into the abyss.
  const edge = 120;
  const edges = [
    [0, 0, edge, 0, 0, 0, 0, map.height],
    [map.width, 0, map.width - edge, 0, map.width, 0, map.width, map.height],
    [0, 0, 0, edge, 0, 0, map.width, 0],
    [0, map.height, 0, map.height - edge, 0, map.height, map.width, map.height]
  ];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(1,6,11,.92)');
    g.addColorStop(0.55, 'rgba(1,6,11,.45)');
    g.addColorStop(1, 'rgba(1,6,11,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }

  // A dark frame line marks the playable boundary.
  ctx.strokeStyle = 'rgba(87,170,170,.18)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 12]);
  ctx.strokeRect(24, 24, map.width - 48, map.height - 48);
  ctx.setLineDash([]);

  return canvas;
}

function drawDangerFloor(ctx, map, rng) {
  const d = map.danger;
  ctx.save();
  // Red haze.
  const haze = ctx.createRadialGradient(d.x, d.y, 20, d.x, d.y, d.r + 70);
  haze.addColorStop(0, 'rgba(130,42,28,.42)');
  haze.addColorStop(0.55, 'rgba(80,28,24,.25)');
  haze.addColorStop(1, 'rgba(40,15,18,0)');
  ctx.fillStyle = haze;
  ctx.beginPath(); ctx.arc(d.x, d.y, d.r + 70, 0, TAU); ctx.fill();

  // Darken cracked seafloor.
  fillBlob(ctx, rng, d.x + 8, d.y + 16, 160, 118, 'rgba(8,12,16,.35)', null, 1, 0.25, 12);

  // Vents and glowing fissures.
  for (const v of map.vents) {
    const g = ctx.createRadialGradient(v.x, v.y, 2, v.x, v.y, v.r * 2.7);
    g.addColorStop(0, 'rgba(255,120,70,.5)');
    g.addColorStop(0.35, 'rgba(200,64,40,.25)');
    g.addColorStop(1, 'rgba(120,30,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(v.x, v.y, v.r * 2.7, 0, TAU); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = rng.float(0, TAU);
      let x = v.x + Math.cos(a) * v.r * 0.3;
      let y = v.y + Math.sin(a) * v.r * 0.3;
      ctx.strokeStyle = `rgba(255,${Math.floor(rng.float(95, 150))},80,${rng.float(0.22, 0.48)})`;
      ctx.lineWidth = rng.float(1.5, 3.4);
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += Math.cos(a + rng.float(-0.6, 0.6)) * v.r * 0.55;
        y += Math.sin(a + rng.float(-0.6, 0.6)) * v.r * 0.55;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Vent mouth.
    cm: {
      ctx.fillStyle = '#0c0d12';
      ctx.beginPath();
      ctx.ellipse(v.x, v.y, v.r, v.r * 0.7, 0.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,120,70,.55)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }

  // Giant rib cage of something that lost to the anglerfish.
  ctx.save();
  ctx.translate(d.x - 86, d.y + 58);
  ctx.rotate(-0.28);
  ctx.strokeStyle = 'rgba(214,203,178,.38)';
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(-54, 0); ctx.quadraticCurveTo(0, 16, 58, -2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const px = -42 + i * 12;
    const h = 46 - Math.abs(i - 3.5) * 7;
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(px, 2); ctx.quadraticCurveTo(px + 9, -h * 0.6, px + 3, -h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px, 4); ctx.quadraticCurveTo(px + 9, h * 0.5, px + 4, h * 0.82); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(208,196,170,.32)';
  ctx.beginPath(); ctx.ellipse(-68, -3, 13, 9, 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(8,14,18,.7)';
  ctx.beginPath(); ctx.arc(-72, -4, 2.6, 0, TAU); ctx.fill();
  ctx.restore();

  // Dashed hazard perimeter.
  ctx.strokeStyle = 'rgba(228,92,76,.28)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, a, a + 0.21); ctx.stroke();
  }
  // Embers resting on the cracks.
  for (let i = 0; i < 26; i++) {
    const a = rng.float(0, TAU);
    const r = rng.float(20, 190);
    ctx.fillStyle = `rgba(255,${rng.int(110, 180)},80,${rng.float(0.25, 0.65)})`;
    ctx.beginPath(); ctx.arc(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r * 0.8, rng.float(1, 2.4), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export { RARITY };
