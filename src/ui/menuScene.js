// Animated main-menu backdrop: the SS Raven-07 moored at Deep Dock 07 on the seabed.
import { clamp } from '../core/config.js';
import { rgba, roundRectPath } from '../game/art.js';

const TAU = Math.PI * 2;

function fract(n) { return n - Math.floor(n); }
function h01(i, salt = 0) { return fract(Math.sin(i * 127.1 + salt * 311.7 + 7.13) * 43758.5453); }

function fishShape(ctx, x, y, size, dir, color, phase) {
  const wag = Math.sin(phase) * 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * size, size);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 4.2, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-20, -5 + wag * 9);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-20, 5 + wag * 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class MenuSceneRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1280;
    this.h = 720;
    this.dpr = 1;
    this.cinematicFx = true;
    this.px = 0;
    this.py = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
    const h = Math.max(240, Math.round(rect.height || window.innerHeight || 720));
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  setParallax(x, y) {
    this.targetX = clamp(x, -1, 1);
    this.targetY = clamp(y, -1, 1);
  }

  render(now) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const t = now / 1000;
    const s = clamp(Math.min(w / 1280, h / 720), 0.48, 1.75);
    const cx = w * 0.515;
    const cy = h * 0.575;
    const k = this.cinematicFx ? 0.08 : 0;
    this.px += (this.targetX - this.px) * k;
    this.py += (this.targetY - this.py) * k;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // ---- Deep water gradient.
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0c3a4c');
    bg.addColorStop(0.32, '#082b3c');
    bg.addColorStop(0.68, '#051a28');
    bg.addColorStop(1, '#020a12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // ---- Volumetric light shafts from the surface.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rays = [
      [w * 0.2, w * 0.06, 180, 0.085],
      [w * 0.48, w * 0.34, 250, 0.075],
      [w * 0.74, w * 0.62, 200, 0.06]
    ];
    for (const [top, bottom, width, alpha] of rays) {
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.86);
      g.addColorStop(0, `rgba(156,232,238,${alpha})`);
      g.addColorStop(0.55, `rgba(110,205,215,${alpha * 0.45})`);
      g.addColorStop(1, 'rgba(80,180,200,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(top - width * 0.4, 0);
      ctx.lineTo(top + width * 0.5, 0);
      ctx.lineTo(bottom + width * 1.5, h * 0.86);
      ctx.lineTo(bottom - width * 0.6, h * 0.86);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // ---- Distant rock ridges / silhouettes.
    this._drawRidge(ctx, w, h, t, 0.7, '#06202d', 0.86);
    this._drawRidge(ctx, w, h, t, 0.82, '#04151f', 0.94);

    // ---- Distant sunken freighter silhouette on the left horizon.
    this._drawDistantWreck(ctx, w * 0.14, h * 0.67, s * 0.9);

    // ---- Fish school drifting behind the dock.
    for (let i = 0; i < 16; i++) {
      const speed = 14 + (i % 4) * 4;
      const x = ((h01(i, 3) * (w + 260) + t * speed) % (w + 260)) - 130;
      const y = h * (0.3 + h01(i, 4) * 0.3) + Math.sin(t * 0.6 + i) * 18;
      if (x > cx - 300 * s && x < cx + 380 * s && y > cy - 180 * s) continue;
      fishShape(ctx, x, y, (0.55 + h01(i, 5) * 0.7) * s, 1, `rgba(3,22,31,${0.36 + h01(i, 6) * 0.25})`, t * 7 + i);
    }

    // ---- Background kelp on the far edges.
    for (let i = 0; i < 7; i++) this._drawKelp(ctx, w * 0.025 + i * 24 * s, h + 30, (180 + h01(i, 7) * 170) * s, i * 1.3 + t, s, '#0b3235', 0.85);
    for (let i = 0; i < 6; i++) this._drawKelp(ctx, w * 0.86 + i * 28 * s, h + 24, (160 + h01(i, 8) * 150) * s, i * 1.7 + t, s, '#0a2c33', 0.8);

    // ---- Deep-water glow pool behind the dock (layered depth).
    const pool = ctx.createRadialGradient(cx, cy + 20 * s, 20 * s, cx, cy + 40 * s, 420 * s);
    pool.addColorStop(0, 'rgba(70,165,175,.24)');
    pool.addColorStop(0.5, 'rgba(40,115,135,.1)');
    pool.addColorStop(1, 'rgba(20,70,90,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(cx - 430 * s, cy - 380 * s, 860 * s, 800 * s);

    // ---- Parallax mid-ground group (dock, hero sub, crane, moorings).
    ctx.save();
    ctx.translate(-this.px * 10 * s, -this.py * 6 * s);

    // ---- Dock gantry framing the submarine.
    this._drawGantry(ctx, cx, cy, s, t);

    // ---- Sweeping volumetric spotlight from the gantry.
    if (this.cinematicFx) {
      const sweep = Math.sin(t * 0.32) * 0.3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const cone = ctx.createLinearGradient(0, cy - 210 * s, 0, cy + 160 * s);
      cone.addColorStop(0, `rgba(190,245,252,${0.13 + 0.035 * Math.sin(t * 0.7)})`);
      cone.addColorStop(0.6, 'rgba(150,232,242,.055)');
      cone.addColorStop(1, 'rgba(120,220,235,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(cx - 26 * s, cy - 206 * s);
      ctx.lineTo(cx + 76 * s, cy - 206 * s);
      ctx.lineTo(cx + (330 + sweep * 300) * s, cy + 170 * s);
      ctx.lineTo(cx - (270 - sweep * 230) * s, cy + 170 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // ---- Dock pad under the sub.
    this._drawPad(ctx, cx + 16 * s, cy + 114 * s, s, t);

    // ---- Submarine floating shadow (larger and softer for a hovering 3D read).
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.34)';
    ctx.beginPath();
    ctx.ellipse(cx + 40 * s, cy + 142 * s, 252 * s, 44 * s, -0.04, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.52)';
    ctx.beginPath();
    ctx.ellipse(cx + 30 * s, cy + 128 * s, 226 * s, 36 * s, -0.04, 0, TAU);
    ctx.fill();
    ctx.restore();

    // ---- Hero sub.
    this._drawHeroSub(ctx, cx, cy, s, t);

    // ---- Rim-light / lens bloom on the hero sub.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rim = ctx.createRadialGradient(cx - 60 * s, cy - 65 * s, 2, cx - 60 * s, cy - 65 * s, 190 * s);
    rim.addColorStop(0, 'rgba(210,245,250,.2)');
    rim.addColorStop(0.5, 'rgba(150,220,235,.06)');
    rim.addColorStop(1, 'rgba(120,200,220,0)');
    ctx.fillStyle = rim;
    ctx.fillRect(cx - 280 * s, cy - 200 * s, 440 * s, 300 * s);
    ctx.restore();

    // ---- Mooring cables & clamps in front of the sub.
    this._drawMoorings(ctx, cx, cy, s, t);

    ctx.restore();

    // ---- Foreground bubbles.
    for (let i = 0; i < 18; i++) {
      const ph = fract(t * (0.035 + h01(i, 9) * 0.035) + h01(i, 10));
      const baseX = i % 3 === 0 ? cx - 140 * s + i * 22 * s : w * (0.06 + h01(i, 11) * 0.9);
      const x = baseX + Math.sin(t * 1.2 + i * 3) * (8 + (i % 4) * 3) * s;
      const y = h * 0.92 - ph * h * 0.62;
      const radius = (1.6 + h01(i, 12) * 3.6) * s;
      ctx.strokeStyle = rgabs('#c9f6ff', 0.24 * (1 - ph * 0.65));
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = rgabs('#e6fdff', 0.24 * (1 - ph * 0.7));
      ctx.beginPath();
      ctx.arc(x - radius * 0.3, y - radius * 0.3, Math.max(0.6, radius * 0.24), 0, TAU);
      ctx.fill();
    }

    // ---- Foreground kelp silhouettes (move opposite to the mid-ground for depth).
    ctx.save();
    ctx.translate(this.px * 24 * s, this.py * 7 * s);
    for (let i = 0; i < 4; i++) this._drawKelp(ctx, w * 0.02 + i * 38 * s, h + 40, (210 + h01(i, 13) * 100) * s, i * 2.1 + t * 1.15, s * 1.2, '#04171e', 0.96, true);
    for (let i = 0; i < 3; i++) this._drawKelp(ctx, w * 0.95 - i * 42 * s, h + 40, (190 + h01(i, 14) * 90) * s, i * 1.8 + t * 1.05, s * 1.15, '#04151c', 0.95, true);
    ctx.restore();

    // ---- Marine snow.
    for (let i = 0; i < 90; i++) {
      const speed = 5 + (i % 5) * 3;
      const x = ((h01(i, 21) * w + Math.sin(t * 0.3 + i) * 28 + t * speed * 0.35) % w + w) % w;
      const y = ((h01(i, 22) * h + t * speed * 0.42) % h + h) % h;
      const a = 0.08 + 0.2 * (0.5 + 0.5 * Math.sin(t * (0.8 + (i % 3) * 0.4) + i));
      ctx.fillStyle = i % 9 === 0 ? `rgba(160,235,225,${a * 1.5})` : `rgba(190,230,235,${a})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + (i % 4) * 0.5, 0, TAU);
      ctx.fill();
    }

    // ---- Legibility gradients (left text, right panel, bottom bar).
    const leftG = ctx.createLinearGradient(0, 0, w * 0.52, 0);
    leftG.addColorStop(0, 'rgba(2,10,17,.88)');
    leftG.addColorStop(0.62, 'rgba(2,10,17,.46)');
    leftG.addColorStop(1, 'rgba(2,10,17,0)');
    ctx.fillStyle = leftG;
    ctx.fillRect(0, 0, w * 0.52, h);

    const rightG = ctx.createLinearGradient(w, 0, w * 0.6, 0);
    rightG.addColorStop(0, 'rgba(2,9,16,.86)');
    rightG.addColorStop(0.65, 'rgba(2,9,16,.35)');
    rightG.addColorStop(1, 'rgba(2,9,16,0)');
    ctx.fillStyle = rightG;
    ctx.fillRect(w * 0.6, 0, w * 0.4, h);

    const botG = ctx.createLinearGradient(0, h * 0.7, 0, h);
    botG.addColorStop(0, 'rgba(2,8,14,0)');
    botG.addColorStop(1, 'rgba(1,6,11,.9)');
    ctx.fillStyle = botG;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
  }

  _drawRidge(ctx, w, h, t, level, color, alpha) {
    const baseY = h * level;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, baseY);
    const segs = 9;
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * w;
      const peak = (0.5 + 0.5 * Math.sin(i * 1.9 + level * 9)) * 74 * (0.5 + level) + h01(i, 30) * 45;
      ctx.lineTo(x, baseY - peak);
      if (i < segs) ctx.lineTo(x + w / segs * 0.5, baseY - peak * 0.35);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawDistantWreck(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.12);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(4,22,30,.86)';
    ctx.beginPath();
    ctx.moveTo(-130, 10); ctx.lineTo(-104, -22); ctx.lineTo(44, -24); ctx.quadraticCurveTo(108, -14, 142, 8); ctx.lineTo(60, 24); ctx.lineTo(-92, 24); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(4,22,30,.86)';
    ctx.fillRect(-44, -48, 54, 28);
    ctx.fillRect(-10, -76, 8, 34);
    ctx.strokeStyle = 'rgba(90,160,160,.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(-56 + i * 22, 6, 30, -1.1, 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawKelp(ctx, x, baseY, height, phase, s, color, alpha, foreground = false) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    const stems = foreground ? 3 : 4;
    for (let i = 0; i < stems; i++) {
      const sway = Math.sin(phase + i * 0.9) * 26 * s;
      const sway2 = Math.cos(phase * 0.8 + i * 1.3) * 34 * s;
      const hh = height * (0.72 + i * 0.11);
      const ox = (i - stems / 2) * 13 * s;
      ctx.strokeStyle = color;
      ctx.lineWidth = (foreground ? 8 : 5) * s * 0.6;
      ctx.beginPath();
      ctx.moveTo(x + ox, baseY);
      ctx.bezierCurveTo(x + ox - 24 * s + sway, baseY - hh * 0.36, x + ox + 30 * s + sway2, baseY - hh * 0.68, x + ox - 12 * s + sway2, baseY - hh);
      ctx.stroke();
      if (!foreground) {
        ctx.fillStyle = color;
        for (let k = 1; k <= 5; k++) {
          const f = k / 6;
          const px = x + ox + Math.sin(phase + f * 3 + i) * 24 * s;
          const py = baseY - hh * f;
          ctx.beginPath();
          ctx.ellipse(px + (k % 2 ? 15 : -15) * s, py, 17 * s * 0.6, 5.5 * s * 0.6, k % 2 ? -0.5 : 0.5, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  _drawGantry(ctx, cx, cy, s, t) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const beamY = cy - 218 * s;
    const leftX = cx - 292 * s;
    const rightX = cx + 322 * s;
    const floorY = cy + 136 * s;

    // Vertical truss tower on the right.
    const towerTop = beamY - 42 * s;
    ctx.strokeStyle = '#132c36';
    ctx.lineWidth = 14 * s;
    ctx.beginPath(); ctx.moveTo(rightX - 24 * s, floorY); ctx.lineTo(rightX - 24 * s, towerTop); ctx.moveTo(rightX + 24 * s, floorY); ctx.lineTo(rightX + 24 * s, towerTop); ctx.stroke();
    ctx.strokeStyle = 'rgba(105,165,175,.32)';
    ctx.lineWidth = 2.2 * s;
    for (let i = 0; i < 12; i++) {
      const y1 = floorY - i * 28 * s;
      const y2 = y1 - 28 * s;
      ctx.beginPath();
      ctx.moveTo(rightX - 24 * s, y1); ctx.lineTo(rightX + 24 * s, y2);
      ctx.moveTo(rightX + 24 * s, y1); ctx.lineTo(rightX - 24 * s, y2);
      ctx.stroke();
    }
    // Warning lights on the tower.
    for (let i = 0; i < 3; i++) {
      const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 - i * 1.1), 3);
      ctx.fillStyle = rgba('#F2B84B', blink * 0.9);
      ctx.shadowColor = '#F2B84B';
      ctx.shadowBlur = 12 * s;
      ctx.beginPath(); ctx.arc(rightX + 8 * s, towerTop + 30 * s + i * 62 * s, 4.5 * s, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Horizontal crane beam.
    ctx.fillStyle = '#122b35';
    ctx.strokeStyle = 'rgba(110,170,180,.35)';
    ctx.lineWidth = 2 * s;
    roundRectPath(ctx, leftX, beamY - 16 * s, rightX - leftX + 28 * s, 32 * s, 5 * s);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110,170,180,.22)';
    ctx.lineWidth = 1.8 * s;
    for (let x = leftX + 20 * s; x < rightX - 40 * s; x += 34 * s) {
      ctx.beginPath();
      ctx.moveTo(x, beamY - 14 * s); ctx.lineTo(x + 17 * s, beamY + 14 * s); ctx.lineTo(x + 34 * s, beamY - 14 * s);
      ctx.stroke();
    }
    // Hazard stripe on the beam's lower edge.
    ctx.fillStyle = 'rgba(242,184,75,.6)';
    for (let x = leftX + 8 * s; x < rightX; x += 26 * s) {
      ctx.beginPath();
      ctx.moveTo(x, beamY + 16 * s); ctx.lineTo(x + 12 * s, beamY + 16 * s); ctx.lineTo(x + 20 * s, beamY + 23 * s); ctx.lineTo(x + 8 * s, beamY + 23 * s); ctx.closePath();
      ctx.fill();
    }

    // Hoist trolley and cables.
    const trolleyX = cx - 24 * s;
    ctx.fillStyle = '#29444f';
    ctx.strokeStyle = 'rgba(242,184,75,.7)';
    ctx.lineWidth = 2 * s;
    roundRectPath(ctx, trolleyX - 28 * s, beamY - 27 * s, 56 * s, 23 * s, 4 * s);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#3f5d67';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(trolleyX - 16 * s, beamY + 16 * s); ctx.lineTo(trolleyX - 16 * s, cy - 72 * s);
    ctx.moveTo(trolleyX + 16 * s, beamY + 16 * s); ctx.lineTo(trolleyX + 16 * s, cy - 72 * s);
    ctx.stroke();
    // Spreader bar.
    ctx.fillStyle = '#1f3741';
    ctx.strokeStyle = 'rgba(140,195,200,.4)';
    ctx.lineWidth = 2 * s;
    roundRectPath(ctx, trolleyX - 92 * s, cy - 84 * s, 184 * s, 14 * s, 5 * s);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F2B84B';
    for (const dx of [-84, 0, 84]) {
      ctx.beginPath(); ctx.arc(trolleyX + dx * s, cy - 77 * s, 3.8 * s, 0, TAU); ctx.fill();
    }
    // Hook lights under the spreader.
    const blink = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + 1), 2);
    ctx.fillStyle = rgba('#F2B84B', blink);
    ctx.shadowColor = '#F2B84B';
    ctx.shadowBlur = 14 * s;
    ctx.beginPath(); ctx.arc(trolleyX, cy - 62 * s, 4.5 * s, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  _drawPad(ctx, x, y, s, t) {
    ctx.save();
    ctx.translate(x, y);
    // Support legs disappearing into the dark.
    ctx.fillStyle = '#0a1e27';
    ctx.beginPath();
    ctx.moveTo(-210 * s, 28 * s); ctx.lineTo(-170 * s, 28 * s); ctx.lineTo(-180 * s, 260 * s); ctx.lineTo(-222 * s, 260 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(170 * s, 28 * s); ctx.lineTo(210 * s, 28 * s); ctx.lineTo(226 * s, 260 * s); ctx.lineTo(184 * s, 260 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,150,160,.24)';
    ctx.lineWidth = 2 * s;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(-208 * s + i * 7 * s, 70 * s + i * 36 * s);
      ctx.lineTo(-172 * s + i * 6 * s, 70 * s + i * 36 * s);
      ctx.moveTo(172 * s - i * 6 * s, 70 * s + i * 36 * s);
      ctx.lineTo(210 * s - i * 7 * s, 70 * s + i * 36 * s);
      ctx.stroke();
    }

    // Elliptical steel deck in flattened perspective.
    const outer = ctx.createRadialGradient(-60 * s, -20 * s, 10 * s, 0, 0, 270 * s);
    outer.addColorStop(0, '#234c58');
    outer.addColorStop(0.55, '#112f3a');
    outer.addColorStop(1, '#071720');
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.beginPath(); ctx.ellipse(0, 16 * s, 262 * s, 64 * s, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = outer;
    ctx.beginPath(); ctx.ellipse(0, 0, 256 * s, 58 * s, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(120,195,200,.35)';
    ctx.lineWidth = 3 * s;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,210,210,.2)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.ellipse(0, 0, 224 * s, 46 * s, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, 158 * s, 30 * s, 0, 0, TAU); ctx.stroke();

    // Hazard chevrons on the rim.
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, 0, 240 * s, 52 * s, 0, 0, TAU); ctx.clip();
    ctx.strokeStyle = 'rgba(242,184,75,.6)';
    ctx.lineWidth = 9 * s;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 242 * s, Math.sin(a) * 52 * s);
      ctx.lineTo(Math.cos(a + 0.11) * 242 * s, Math.sin(a + 0.11) * 52 * s);
      ctx.stroke();
    }
    ctx.restore();

    // Deck seams and bolts.
    ctx.strokeStyle = 'rgba(4,15,21,.5)';
    ctx.lineWidth = 2 * s;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 160 * s, Math.sin(a) * 30 * s);
      ctx.lineTo(Math.cos(a) * 222 * s, Math.sin(a) * 45 * s);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(170,220,220,.35)';
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 212 * s, Math.sin(a) * 42 * s, 2.2 * s, 0, TAU);
      ctx.fill();
    }

    // Big dock hull number painted on the deck.
    ctx.save();
    ctx.fillStyle = 'rgba(205,236,232,.16)';
    ctx.font = `800 ${58 * s}px "DIN Alternate", "Bahnschrift", "Arial Narrow", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('07', 0, 42 * s);
    ctx.restore();

    // Deck lights along the front rim.
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + (i / 6) * (Math.PI - 0.7);
      const px = Math.cos(a) * 232 * s;
      const py = Math.sin(a) * 50 * s;
      const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4 - i * 0.7));
      ctx.fillStyle = rgba('#57D6C5', blink * 0.85);
      ctx.shadowColor = '#57D6C5';
      ctx.shadowBlur = 10 * s;
      ctx.beginPath(); ctx.arc(px, py, 3.2 * s, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  _drawHeroSub(ctx, cx, cy, s, t) {
    const k = s * 4.05;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.045 + Math.sin(t * 0.35) * 0.006);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Docking bumpers underneath.
    ctx.fillStyle = '#0b1c24';
    roundRectPath(ctx, -26, 21, 12, 8, 3); ctx.fill();
    roundRectPath(ctx, 16, 21, 12, 8, 3); ctx.fill();

    // Rear thruster shroud.
    ctx.fillStyle = '#3d3222';
    ctx.strokeStyle = 'rgba(190,170,130,.5)';
    ctx.lineWidth = 0.55;
    roundRectPath(ctx, -41, -7, 10, 14, 3);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#101f27';
    roundRectPath(ctx, -43, -4.8, 4, 9.6, 1.5); ctx.fill();

    // Tail fin assembly.
    for (const sy of [-1, 1]) {
      const fin = ctx.createLinearGradient(0, sy * 8, 0, sy * 28);
      fin.addColorStop(0, '#d59a36');
      fin.addColorStop(1, '#8d5e1b');
      ctx.fillStyle = fin;
      ctx.strokeStyle = '#ffe1a3';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(-21, sy * 10);
      ctx.lineTo(-37, sy * 26);
      ctx.lineTo(-44, sy * 22);
      ctx.lineTo(-33, sy * 8);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(70,42,10,.45)';
      ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(-26, sy * 12); ctx.lineTo(-38, sy * 22); ctx.stroke();
    }

    // Upper conning fin / antenna.
    ctx.fillStyle = '#b47c25';
    ctx.strokeStyle = '#ffe1a3';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(-8, -20);
    ctx.quadraticCurveTo(-2, -25, 8, -24);
    ctx.lineTo(6, -20.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8fa7ad';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-1, -23); ctx.lineTo(-3, -32); ctx.stroke();
    const blink = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.4), 3);
    ctx.fillStyle = rgba('#ff7c62', blink);
    ctx.shadowColor = '#ff7c62';
    ctx.shadowBlur = 3.2;
    ctx.beginPath(); ctx.arc(-3, -32.6, 0.9, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;

    // Mid fins.
    for (const sy of [-1, 1]) {
      ctx.fillStyle = '#bd8328';
      ctx.strokeStyle = '#ffe1a3';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(-5, sy * 16);
      ctx.lineTo(-19, sy * 29);
      ctx.lineTo(5, sy * 22.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Main pressure hull.
    const hull = ctx.createLinearGradient(0, -22, 0, 22);
    hull.addColorStop(0, '#fff0bd');
    hull.addColorStop(0.14, '#ffd56e');
    hull.addColorStop(0.4, '#F2B84B');
    hull.addColorStop(0.72, '#c88b27');
    hull.addColorStop(1, '#7d4c12');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#fff3d2';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(-36, -12);
    ctx.quadraticCurveTo(-26, -21, 0, -22);
    ctx.quadraticCurveTo(26, -22, 37, -10);
    ctx.quadraticCurveTo(45, 0, 37, 10);
    ctx.quadraticCurveTo(26, 22, 0, 22);
    ctx.quadraticCurveTo(-26, 21, -36, 12);
    ctx.quadraticCurveTo(-41, 0, -36, -12);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Soft top highlight.
    ctx.strokeStyle = 'rgba(255,248,214,.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-26, -16);
    ctx.quadraticCurveTo(0, -21, 24, -15);
    ctx.stroke();

    // Dark lower belly stripe.
    const belly = ctx.createLinearGradient(0, 6, 0, 22);
    belly.addColorStop(0, 'rgba(70,36,6,0)');
    belly.addColorStop(1, 'rgba(55,28,4,.45)');
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.moveTo(-35, 5);
    ctx.quadraticCurveTo(0, 17, 37, 4);
    ctx.quadraticCurveTo(27, 21, 0, 21.5);
    ctx.quadraticCurveTo(-26, 21, -35, 5);
    ctx.closePath();
    ctx.fill();

    // Panel seams.
    ctx.strokeStyle = 'rgba(68,38,8,.42)';
    ctx.lineWidth = 0.55;
    for (const px of [-27, -15, 19, 28]) {
      ctx.beginPath(); ctx.moveTo(px, -19.5); ctx.lineTo(px + 1.5, 19.5); ctx.stroke();
    }
    // Vertical welding seams & rivets.
    ctx.fillStyle = 'rgba(70,40,10,.55)';
    for (let i = 0; i < 13; i++) {
      const x = -33 + i * 5.4;
      ctx.beginPath(); ctx.arc(x, 15 + Math.sin(i * 0.5) * 1.4, 0.55, 0, TAU); ctx.fill();
    }

    // Hazard bands at stern and bow.
    const hazard = (x, w) => {
      ctx.save();
      roundRectPath(ctx, x, -13.6, w, 8.4, 1.2);
      ctx.clip();
      ctx.fillStyle = '#1e1d19';
      ctx.fillRect(x, -13.6, w, 8.4);
      ctx.fillStyle = '#F2B84B';
      for (let i = -1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * 3.2, -13.6); ctx.lineTo(x + i * 3.2 + 1.7, -13.6); ctx.lineTo(x + i * 3.2 + 3.4, -5.2); ctx.lineTo(x + i * 3.2 + 1.7, -5.2); ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,235,180,.45)';
      ctx.lineWidth = 0.45;
      roundRectPath(ctx, x, -13.6, w, 8.4, 1.2); ctx.stroke();
    };
    hazard(-40, 10);
    hazard(35, 7.5);

    // Cockpit dome.
    const dome = ctx.createRadialGradient(4.5, -4.2, 0.6, 8.5, 0, 15);
    dome.addColorStop(0, '#f4ffff');
    dome.addColorStop(0.18, '#a8ecf6');
    dome.addColorStop(0.52, '#3b9db5');
    dome.addColorStop(0.85, '#145169');
    dome.addColorStop(1, '#092a3a');
    ctx.fillStyle = dome;
    ctx.strokeStyle = '#e2fcff';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(8.5, 0, 13.2, 10.6, 0, 0, TAU);
    ctx.fill(); ctx.stroke();

    // Cockpit frame bar and inner glow.
    ctx.strokeStyle = 'rgba(8,38,52,.65)';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(8.5, 0, 13.2, 10.6, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -10); ctx.quadraticCurveTo(1.5, 0, 4, 10); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,250,255,.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(8.5, 0, 10.5, -2.3, -1.35); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.ellipse(5.2, -4.4, 2.8, 1.5, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath(); ctx.arc(11.8, 4.5, 1.15, 0, TAU); ctx.fill();

    // Hull number & company stencil.
    ctx.save();
    ctx.fillStyle = 'rgba(45,26,7,.82)';
    ctx.font = '800 8.5px "DIN Alternate", "Bahnschrift", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('07', -24, 4.2);
    ctx.font = '700 3.1px "DIN Alternate", "Arial Narrow", sans-serif';
    ctx.fillStyle = 'rgba(45,26,7,.62)';
    ctx.fillText('ABYSS SALVAGE INC.', 21, 12.4);
    ctx.restore();

    // Hatch and grab rails.
    ctx.strokeStyle = 'rgba(75,44,12,.55)';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(-15, 4, 5.2, 0.1, Math.PI * 1.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(-15, 4, 2.2, 0, TAU); ctx.stroke();

    // Service lights.
    ctx.fillStyle = 'rgba(160,240,210,.9)';
    ctx.shadowColor = '#7fffe0'; ctx.shadowBlur = 2.5;
    ctx.beginPath(); ctx.arc(20, -14.5, 0.8, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,120,95,.9)';
    ctx.beginPath(); ctx.arc(20, 14.5, 0.8, 0, TAU); ctx.fill();

    // Bow landing lights and sonar probe.
    ctx.fillStyle = '#f7feff';
    ctx.strokeStyle = 'rgba(150,232,250,.9)';
    ctx.lineWidth = 0.65;
    roundRectPath(ctx, 35.5, -5.2, 6.6, 10.4, 2.4);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(210,248,255,.9)';
    ctx.beginPath(); ctx.arc(41, -1.8, 1.4, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(210,248,255,.9)';
    ctx.beginPath(); ctx.arc(41, 2.4, 1.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2e434c';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(30, 8.5); ctx.lineTo(42, 10.4); ctx.stroke();
    ctx.fillStyle = '#7de6db';
    ctx.beginPath(); ctx.arc(42.2, 10.4, 0.9, 0, TAU); ctx.fill();

    // Mechanical arm (folded, below the hull).
    const strokeArm = (pts) => {
      ctx.strokeStyle = '#152228';
      ctx.lineWidth = 2.7;
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.lineTo(pts[2], pts[3]); ctx.lineTo(pts[4], pts[5]); ctx.stroke();
      ctx.strokeStyle = '#d8a33f';
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.lineTo(pts[2], pts[3]); ctx.lineTo(pts[4], pts[5]); ctx.stroke();
      ctx.fillStyle = '#8e6627'; ctx.strokeStyle = '#ffe2a0'; ctx.lineWidth = 0.45;
      for (const [x, y] of [[pts[0], pts[1]], [pts[2], pts[3]], [pts[4], pts[5]]]) {
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill(); ctx.stroke();
      }
    };
    strokeArm([21, 17, 13, 28, 0, 25]);
    ctx.strokeStyle = '#ffe2a0'; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(0, 25); ctx.lineTo(-4.5, 22); ctx.moveTo(0, 25); ctx.lineTo(-4.5, 28); ctx.stroke();

    // Scuffs & tiny barnacles so it feels used.
    ctx.strokeStyle = 'rgba(80,50,20,.35)';
    ctx.lineWidth = 0.4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-18 + i * 8, -15 + i * 2.4);
      ctx.lineTo(-13 + i * 8, -14.4 + i * 2.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(150,190,175,.24)';
    for (const [bx, by] of [[-31, 8], [-28, 11], [30, -6], [12, 17]]) {
      ctx.beginPath(); ctx.arc(bx, by, 0.7, 0, TAU); ctx.fill();
    }

    ctx.restore();
  }

  _drawMoorings(ctx, cx, cy, s, t) {
    ctx.save();
    ctx.lineCap = 'round';
    const sway = Math.sin(t * 0.8) * 2 * s;
    const cables = [
      [cx - 150 * s, cy - 26 * s, cx - 176 * s, cy + 108 * s],
      [cx + 170 * s, cy - 6 * s, cx + 186 * s, cy + 112 * s]
    ];
    for (const [x1, y1, x2, y2] of cables) {
      ctx.strokeStyle = 'rgba(5,17,23,.9)';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2 + sway, (y1 + y2) / 2 + 14 * s, x2, y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(130,180,185,.4)';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
    }
    // Clamp brackets at the pad.
    for (const dx of [-160, 172]) {
      const bx = cx + dx * s + (dx < 0 ? -12 : 8) * s;
      const by = cy + 112 * s;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(0.08 * Math.sign(dx));
      ctx.fillStyle = '#18313b';
      ctx.strokeStyle = 'rgba(242,184,75,.8)';
      ctx.lineWidth = 2.2 * s;
      roundRectPath(ctx, -24 * s, 0, 48 * s, 26 * s, 5 * s);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#F2B84B';
      roundRectPath(ctx, -11 * s, 5 * s, 22 * s, 8 * s, 2 * s);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

function rgabs(hex, a) { return rgba(hex, a); }
