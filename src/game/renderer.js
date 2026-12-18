// Dynamic Canvas 2D renderer for a dive: lighting, sonar, searchlight, anglerfish shadow, particles & HUD inlays.
import { clamp, easeOutCubic, WORLD, SUB_BASE, CREATURE, dist } from '../core/config.js';
import { ITEMS, RARITY, itemName } from '../core/items.js';
import { t as tr, getLanguage } from '../core/i18n.js';
import { rgba, roundRectPath, buildStaticMap, drawItemGlyph, BIOME_PALETTES } from './art.js';

const TAU = Math.PI * 2;
const LIGHT_DARKNESS = 'rgba(2, 8, 16, 0.865)';

function fract(n) {
  return n - Math.floor(n);
}

function hash01(i, salt = 0) {
  return fract(Math.sin(i * 127.1 + salt * 311.7 + 1.23) * 43758.5453);
}

function itemVisualSize(rarity) {
  switch (rarity) {
    case 'legendary': return 54;
    case 'epic': return 46;
    case 'rare': return 42;
    case 'fine': return 40;
    default: return 36;
  }
}

function itemBob(item, t) {
  return Math.sin(t * 1.7 + item.bobPhase) * 1.5;
}

export function creatureLureLocal(cr) {
  if (cr.type === 'warden') return { x: 52, y: -10 };
  return { x: 74, y: -8 + Math.sin(cr.tailPhase * 0.8) * 5.5 };
}

export function creatureLureWorld(cr) {
  const l = creatureLureLocal(cr);
  const c = Math.cos(cr.angle);
  const s = Math.sin(cr.angle);
  return { x: cr.x + l.x * c - l.y * s, y: cr.y + l.x * s + l.y * c };
}

export class DiveRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lightCanvas = document.createElement('canvas');
    this.lctx = this.lightCanvas.getContext('2d', { willReadFrequently: false });
    this.bloomCanvas = document.createElement('canvas');
    this.bloomCtx = this.bloomCanvas.getContext('2d');
    this.cinematicFx = true;
    this.palette = BIOME_PALETTES.sulfur_rift;
    this.sim = null;
    this.map = null;
    this.staticCanvas = null;
    this.view = { cssW: 1280, cssH: 720, dpr: 1, scale: 1, viewW: 1280, viewH: 720, pxScale: 1 };
    this.camX = 0;
    this.camY = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeTime = 0;
    this.shakeDur = 0.3;
    this.shakeMag = 0;
    this.shakeEnabled = true;
    this.touchMode = false;
    this.frame = 0;
  }

  setSim(sim) {
    this.sim = sim;
    this.map = sim.map;
    this.palette = BIOME_PALETTES[sim.map.palette] || BIOME_PALETTES.sulfur_rift;
    this.staticCanvas = buildStaticMap(sim.map);
    this.resize();
    this.snapCamera();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
    const cssH = Math.max(240, Math.round(rect.height || window.innerHeight || 720));
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const scale = clamp(Math.min(cssW / 1180, cssH / 650), 0.5, 2.2);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    if (this.lightCanvas.width !== pw || this.lightCanvas.height !== ph) {
      this.lightCanvas.width = pw;
      this.lightCanvas.height = ph;
    }
    const bw = Math.max(1, Math.min(960, Math.floor(pw * 0.5)));
    const bh = Math.max(1, Math.min(540, Math.floor(ph * 0.5)));
    if (this.bloomCanvas.width !== bw || this.bloomCanvas.height !== bh) {
      this.bloomCanvas.width = bw;
      this.bloomCanvas.height = bh;
    }
    this.view = {
      cssW,
      cssH,
      dpr,
      scale,
      viewW: cssW / scale,
      viewH: cssH / scale,
      pxScale: dpr * scale
    };
    if (this.map) {
      this.camX = this._clampCamX(this.camX);
      this.camY = this._clampCamY(this.camY);
    }
  }

  _clampCamX(x) {
    const vw = this.view.viewW;
    if (vw >= this.map.width) return (this.map.width - vw) / 2;
    return clamp(x, 0, this.map.width - vw);
  }

  _clampCamY(y) {
    const vh = this.view.viewH;
    if (vh >= this.map.height) return (this.map.height - vh) / 2;
    return clamp(y, 0, this.map.height - vh);
  }

  _cameraTarget(sim) {
    const s = sim.sub;
    const look = s.lightOn ? 26 : 8;
    const tx = s.x + clamp(s.vx * 0.22, -36, 36) + Math.cos(s.angle) * look;
    const ty = s.y + clamp(s.vy * 0.22, -36, 36) + Math.sin(s.angle) * look;
    return {
      x: this._clampCamX(tx - this.view.viewW / 2),
      y: this._clampCamY(ty - this.view.viewH / 2)
    };
  }

  snapCamera() {
    if (!this.sim || !this.map) return;
    this.resize();
    const target = this._cameraTarget(this.sim);
    this.camX = target.x;
    this.camY = target.y;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeTime = 0;
  }

  updateCamera(dt, sim) {
    if (!this.map) return;
    const target = this._cameraTarget(sim);
    const k = 1 - Math.exp(-Math.max(0, dt) * 5.4);
    this.camX += (target.x - this.camX) * k;
    this.camY += (target.y - this.camY) * k;
    this.camX = this._clampCamX(this.camX);
    this.camY = this._clampCamY(this.camY);

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const k2 = this.shakeDur > 0 ? this.shakeTime / this.shakeDur : 0;
      const amp = this.shakeMag * k2;
      this.shakeX = (Math.random() * 2 - 1) * amp;
      this.shakeY = (Math.random() * 2 - 1) * amp;
      if (this.shakeTime <= 0) {
        this.shakeMag = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  addShake(magnitude, duration = 0.3) {
    if (!this.shakeEnabled) return;
    if (magnitude >= this.shakeMag || this.shakeTime <= 0) {
      this.shakeMag = magnitude;
      this.shakeDur = duration;
      this.shakeTime = duration;
    }
  }

  screenToWorld(clientX, clientY, rect) {
    return {
      x: this.camX + (clientX - rect.left) / this.view.scale,
      y: this.camY + (clientY - rect.top) / this.view.scale
    };
  }

  _applyWorld(ctx) {
    const v = this.view;
    ctx.setTransform(v.pxScale, 0, 0, v.pxScale, (-this.camX + this.shakeX) * v.pxScale, (-this.camY + this.shakeY) * v.pxScale);
  }

  _inView(x, y, pad = 90) {
    return x > this.camX - pad && x < this.camX + this.view.viewW + pad && y > this.camY - pad && y < this.camY + this.view.viewH + pad;
  }

  render(sim, mouse = { inside: false, cssX: 0, cssY: 0, worldX: 0, worldY: 0 }) {
    if (!sim || !this.staticCanvas) return;
    this.frame++;
    const ctx = this.ctx;
    const v = this.view;
    const t = sim.time;
    const pixelW = this.canvas.width;
    const pixelH = this.canvas.height;

    // Clear (also covers the area beyond map bounds on ultra-wide / portrait screens).
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#030a11';
    ctx.fillRect(0, 0, pixelW, pixelH);

    // ------------------------------------------------------------------ base world
    this._applyWorld(ctx);
    ctx.drawImage(this.staticCanvas, 0, 0);
    this._drawCaustics(ctx, sim, t);
    this._drawBaseWorld(ctx, sim, t, mouse);

    // ------------------------------------------------------------------ lighting mask
    this._drawLightMask(sim, t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.lightCanvas, 0, 0);

    // ------------------------------------------------------------------ additive glows / particles
    this._applyWorld(ctx);
    this._drawGlows(ctx, sim, t);

    // ------------------------------------------------------------------ crisp overlays (labels, pings, floats)
    this._applyWorld(ctx);
    this._drawCrisp(ctx, sim, t, mouse);

    // ------------------------------------------------------------------ neon bloom post (half-res offscreen, capped)
    this._applyBloom();

    // ------------------------------------------------------------------ screen-space grading, reticle, vignette
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    this._drawPost(ctx, sim, t);
    this._drawReticle(ctx, sim, mouse);
  }

  _applyBloom() {
    if (!this.cinematicFx) return;
    const ctx = this.ctx;
    const pw = this.canvas.width;
    const ph = this.canvas.height;
    const bw = this.bloomCanvas.width;
    const bh = this.bloomCanvas.height;
    const bctx = this.bloomCtx;
    try {
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.globalCompositeOperation = 'source-over';
      bctx.globalAlpha = 1;
      bctx.clearRect(0, 0, bw, bh);
      bctx.filter = 'blur(5px) brightness(1.32) saturate(1.15)';
      bctx.drawImage(this.canvas, 0, 0, pw, ph, 0, 0, bw, bh);
      bctx.filter = 'none';
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.34;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.bloomCanvas, 0, 0, pw, ph);
      ctx.restore();
    } catch {
      /* Canvas filter is optional; bloom simply skips if unavailable. */
      try {
        bctx.filter = 'none';
      } catch {
        /* ignore */
      }
    }
  }

  _drawCaustics(ctx, sim, t) {
    if (!this.cinematicFx) return;
    const pal = this.palette;
    const vw = this.view.viewW;
    const vh = this.view.viewH;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < 15; i++) {
      const w = 90 + (i % 4) * 46;
      const x = this.camX + (((hash01(i, 51) * vw + t * (7 + (i % 4) * 2.5)) % (vw + w + 120)) + (vw + w + 120)) % (vw + w + 120) - w - 60;
      const y = this.camY + hash01(i, 52) * vh;
      const breathe = 0.55 + 0.45 * Math.sin(t * 0.5 + i * 1.3);
      ctx.strokeStyle = rgba(pal.light, 0.085 * breathe);
      ctx.lineWidth = 1.6 + (i % 3) * 0.9;
      ctx.beginPath();
      ctx.ellipse(x, y, w, w * 0.36, 0.25 + Math.sin(t * 0.13 + i) * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(pal.light, 0.05 * breathe);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x + w * 0.18, y - w * 0.1, w * 0.55, w * 0.22, -0.1, 0.2, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ================================================================ base world

  _drawBaseWorld(ctx, sim, t, mouse) {
    const map = sim.map;
    const ex = map.extraction;

    // Rising vent bubbles in the danger zone.
    for (let vi = 0; vi < map.vents.length; vi++) {
      const vent = map.vents[vi];
      if (!this._inView(vent.x, vent.y, 140)) continue;
      const count = vi === 0 ? 7 : 4;
      for (let i = 0; i < count; i++) {
        const phase = fract(t * (0.13 + i * 0.017) + i / count + vi * 0.29);
        const x = vent.x + Math.sin(i * 7.3 + phase * 5) * vent.r * 0.55;
        const y = vent.y - phase * (95 + (i % 3) * 25);
        const a = Math.sin(Math.PI * phase) * 0.38;
        ctx.strokeStyle = rgba('#ffd3b0', a);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + (i % 3) * 1.3 + phase * 2, 0, TAU);
        ctx.stroke();
      }
    }

    // Extraction pad hologram ring.
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    ctx.save();
    ctx.translate(ex.x, ex.y);
    ctx.strokeStyle = rgba(sim.extractionRequested ? '#eafff6' : '#57D6C5', 0.35 + pulse * 0.3);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ex.r + 5 + pulse * 5, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -t * 26;
    ctx.strokeStyle = rgba(sim.extracting ? '#c9fff0' : '#8fe9dc', 0.42);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, ex.r - 3, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.rotate(t * 0.25);
    ctx.strokeStyle = rgba('#F2B84B', 0.55);
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4);
      ctx.beginPath();
      ctx.arc(0, 0, ex.r + 17, a, a + 0.38);
      ctx.stroke();
    }
    ctx.restore();

    // Supply stations: raised buoy disc with beacon ring.
    for (const st of sim.stations) {
      if (!this._inView(st.x, st.y, 160)) continue;
      const unused = !st.used;
      const sp = 0.5 + 0.5 * Math.sin(t * 2.4 + st.x * 0.01);
      ctx.save();
      ctx.translate(st.x, st.y);
      // floating shadow, extruded rim, raised deck
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.ellipse(8, 12, 70, 64, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#071219';
      ctx.beginPath(); ctx.arc(4, 7, 64, 0, TAU); ctx.fill();
      const deck = ctx.createRadialGradient(-16, -18, 4, 0, 0, 64);
      if (unused) { deck.addColorStop(0, '#24545a'); deck.addColorStop(0.6, '#102e38'); deck.addColorStop(1, '#081820'); }
      else { deck.addColorStop(0, '#2b3338'); deck.addColorStop(0.6, '#171e23'); deck.addColorStop(1, '#0a0e12'); }
      ctx.fillStyle = deck;
      ctx.beginPath(); ctx.arc(0, 0, 64, 0, TAU); ctx.fill();
      ctx.strokeStyle = unused ? `rgba(125,255,191,${0.45 + sp * 0.35})` : 'rgba(120,140,148,.28)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // rim highlight + bolts
      ctx.strokeStyle = unused ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.08)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, 58, Math.PI * 0.86, Math.PI * 1.5); ctx.stroke();
      ctx.fillStyle = unused ? 'rgba(190,235,225,.5)' : 'rgba(140,160,165,.3)';
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * 53, Math.sin(a) * 53, 2, 0, TAU); ctx.fill(); }
      // rotator ring
      ctx.save();
      ctx.rotate(t * 0.35 * (unused ? 1 : 0.1));
      ctx.strokeStyle = unused ? 'rgba(242,184,75,.7)' : 'rgba(120,140,148,.25)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, 43, i * (TAU / 4), i * (TAU / 4) + 0.42); ctx.stroke(); }
      ctx.restore();
      // central buoy body
      const buoy = ctx.createRadialGradient(-6, -7, 1, 0, 0, 24);
      if (unused) { buoy.addColorStop(0, '#b9fff0'); buoy.addColorStop(0.4, '#2d8e8a'); buoy.addColorStop(1, '#0b2630'); }
      else { buoy.addColorStop(0, '#6c7a80'); buoy.addColorStop(0.5, '#2e393f'); buoy.addColorStop(1, '#10161a'); }
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.ellipse(7, 9, 22, 18, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = buoy;
      ctx.strokeStyle = unused ? '#c9ffee' : 'rgba(130,150,158,.45)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = unused ? '#082126' : '#0b1114';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      ctx.fillStyle = unused ? `rgba(242,184,75,${0.55 + sp * 0.4})` : 'rgba(110,125,132,.35)';
      ctx.beginPath(); ctx.arc(0, -27, 3.2, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // Active decoy beacons.
    for (const d of sim.decoys) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath(); ctx.ellipse(6, 8, 26, 18, 0, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(-4, -5, 1, 0, 0, 18);
      g.addColorStop(0, '#f3e3ff'); g.addColorStop(0.45, '#9a6ee0'); g.addColorStop(1, '#2a1848');
      ctx.fillStyle = g;
      ctx.strokeStyle = rgba('#e6ccff', 0.7 + pulse * 0.3);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,12,34,.8)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, -3); ctx.moveTo(0, 3); ctx.lineTo(0, 8); ctx.arc(0, 7, 2, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    // Loot on the seabed.
    for (const item of sim.items) {
      if (!item.known || item.salvaged) continue;
      if (!this._inView(item.x, item.y, 110)) continue;
      const def = ITEMS[item.type];
      const size = itemVisualSize(def.rarity);
      const bob = itemBob(item, t);
      const sonarActive = item.sonarUntil > t;
      const glint = clamp(item.glint, 0, 1);
      ctx.save();
      ctx.translate(item.x, item.y + bob);

      // contact shadow
      ctx.fillStyle = 'rgba(2,8,13,.55)';
      ctx.beginPath();
      ctx.ellipse(2, size * 0.38, size * 0.38, size * 0.14, 0, 0, TAU);
      ctx.fill();

      if (sonarActive) {
        const g = ctx.createRadialGradient(0, 0, size * 0.2, 0, 0, 48);
        g.addColorStop(0, rgba(RARITY[def.rarity].color, 0.16 * (0.7 + 0.3 * glint)));
        g.addColorStop(1, rgba(RARITY[def.rarity].color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 52, 0, TAU);
        ctx.fill();
      }
      ctx.scale(size / 48, size / 48);
      drawItemGlyph(ctx, item.type);
      ctx.restore();
    }

    // Predators, hazards, then sub on top.
    for (const cr of sim.creatures) {
      if (!this._inView(cr.x, cr.y, 200)) continue;
      if (cr.type === 'jelly') this._drawJelly(ctx, cr, t);
      else if (cr.type === 'warden') this._drawWarden(ctx, cr, t);
      else this._drawCreature(ctx, cr, t);
    }
    this._drawSub(ctx, sim, t);
  }

  _drawCreature(ctx, cr, t) {
    const chase = cr.state === 'chase';
    const suspicious = cr.state === 'suspicious';
    const accent = chase ? '#ff6f59' : suspicious ? '#ffd27a' : '#7fffe0';
    const wob = Math.sin(cr.tailPhase);

    // drop shadow
    ctx.save();
    ctx.translate(cr.x + 10, cr.y + 15);
    ctx.rotate(cr.angle);
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.beginPath();
    ctx.ellipse(-6, 0, 72, 32, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cr.x, cr.y);
    ctx.rotate(cr.angle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Tail fin.
    ctx.fillStyle = '#0c1e28';
    ctx.strokeStyle = 'rgba(98,155,168,.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-50, 0);
    ctx.quadraticCurveTo(-72, -10 + wob * 16, -106, -31 + wob * 28);
    ctx.quadraticCurveTo(-84, 2 + wob * 10, -106, 31 + wob * 28);
    ctx.quadraticCurveTo(-72, 10 + wob * 16, -50, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pectoral fins.
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-6, sy * 27);
      ctx.quadraticCurveTo(-16, sy * 62, -42, sy * 55);
      ctx.quadraticCurveTo(-29, sy * 40, -18, sy * 25);
      ctx.closePath();
      ctx.fillStyle = '#0f2b38';
      ctx.fill();
      ctx.stroke();
    }

    // Bulky body.
    const body = ctx.createRadialGradient(-14, -14, 4, 0, 0, 74);
    body.addColorStop(0, '#26525f');
    body.addColorStop(0.45, '#12303d');
    body.addColorStop(1, '#04111a');
    ctx.fillStyle = body;
    ctx.strokeStyle = rgba(accent, 0.38);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 62, 38, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Scars / scale arcs.
    ctx.strokeStyle = 'rgba(120,180,190,.2)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-22 + i * 13, 0, 24 - i * 3, -0.8, 0.8);
      ctx.stroke();
    }

    // Mighty jaw.
    const open = chase ? 0.3 : suspicious ? 0.12 : 0.05;
    const jaw = 58 + open * 34;
    ctx.fillStyle = '#240a0e';
    ctx.strokeStyle = rgba('#b14a45', 0.7);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, -11);
    ctx.quadraticCurveTo(44, -16 - open * 30, jaw, -7 - open * 18);
    ctx.lineTo(jaw, 7 + open * 18);
    ctx.quadraticCurveTo(44, 16 + open * 30, 22, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Teeth.
    ctx.fillStyle = '#e8e1c9';
    for (let i = 0; i < 6; i++) {
      const k = (i + 0.5) / 6;
      const x = 22 + k * (jaw - 26);
      const spread = 9 + k * (4 + open * 26);
      const len = 6 - Math.abs(k - 0.45) * 4;
      ctx.beginPath();
      ctx.moveTo(x - 3, -spread);
      ctx.lineTo(x + 1, -spread + len);
      ctx.lineTo(x + 3, -spread + 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 2, spread);
      ctx.lineTo(x + 2, spread - len);
      ctx.lineTo(x + 4, spread - 0.5);
      ctx.closePath();
      ctx.fill();
    }
    // Inner maw glow while hunting.
    if (chase) {
      const mg = ctx.createRadialGradient(40, 0, 2, 40, 0, 28);
      mg.addColorStop(0, 'rgba(255,95,70,.5)');
      mg.addColorStop(1, 'rgba(255,95,70,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(38, 0, 24, 13 + open * 8, 0, 0, TAU);
      ctx.fill();
    }

    // Eyes.
    for (const sy of [-1, 1]) {
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = chase ? 18 : 11;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(27, sy * 15, chase ? 4.2 : 3.4, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#051015';
      ctx.beginPath();
      ctx.arc(28.5, sy * 15, 1.6, 0, TAU);
      ctx.fill();
    }

    // Lure stalk and bulb.
    const lure = creatureLureLocal(cr);
    ctx.strokeStyle = 'rgba(115,180,190,.6)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(43, -7);
    ctx.quadraticCurveTo(62, -25, lure.x, lure.y);
    ctx.stroke();
    const bulb = ctx.createRadialGradient(lure.x, lure.y, 1, lure.x, lure.y, 16);
    bulb.addColorStop(0, '#ffffff');
    bulb.addColorStop(0.3, accent);
    bulb.addColorStop(0.62, rgba(accent, 0.55));
    bulb.addColorStop(1, rgba(accent, 0.0));
    ctx.fillStyle = bulb;
    ctx.beginPath();
    ctx.arc(lure.x, lure.y, 16, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  _drawWarden(ctx, cr, t) {
    const chase = cr.state === 'chase';
    const suspicious = cr.state === 'suspicious';
    const accent = chase ? '#ff6f59' : suspicious ? '#ffd27a' : '#8fe9ff';
    const wob = Math.sin(cr.tailPhase * 0.9);
    const open = chase ? 1 : suspicious ? 0.55 : 0.25;

    // Large floating shadow.
    ctx.save();
    ctx.translate(cr.x + 16, cr.y + 20);
    ctx.rotate(cr.angle);
    ctx.fillStyle = 'rgba(0,0,0,.46)';
    ctx.beginPath();
    ctx.ellipse(-4, 2, 84, 48, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cr.x, cr.y);
    ctx.rotate(cr.angle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Six armored legs.
    for (const sy of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const bx = -38 + i * 28;
        const sway = Math.sin(t * (chase ? 9 : 4) + i * 1.3 + sy) * (chase ? 6 : 3);
        ctx.strokeStyle = '#0a1a23';
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(bx, sy * 26);
        ctx.quadraticCurveTo(bx - 8 + sway, sy * 50, bx - 24 - sway, sy * 68);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(96,150,170,.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, sy * 27);
        ctx.quadraticCurveTo(bx - 8 + sway, sy * 50, bx - 22 - sway, sy * 65);
        ctx.stroke();
      }
    }

    // Massive front claws.
    for (const sy of [-1, 1]) {
      const clawY = sy * (40 + open * 8);
      // arm
      ctx.strokeStyle = '#0b1d27';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(34, sy * 28);
      ctx.quadraticCurveTo(56, sy * 46, 66, clawY);
      ctx.stroke();
      ctx.strokeStyle = '#3d6376';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(35, sy * 29);
      ctx.quadraticCurveTo(56, sy * 46, 66, clawY);
      ctx.stroke();
      // pincers
      const gap = 5 + open * 9;
      ctx.fillStyle = '#234454';
      ctx.strokeStyle = rgba(accent, 0.55);
      ctx.lineWidth = 1.8;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(62, clawY);
        ctx.quadraticCurveTo(80, clawY + side * (gap + 10), 94, clawY + side * (gap + 2) - wob * 2);
        ctx.quadraticCurveTo(84, clawY + side * (gap - 1), 74, clawY + side * 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Segmented carapace.
    const shell = ctx.createRadialGradient(-20, -20, 4, 0, 0, 76);
    shell.addColorStop(0, '#598397');
    shell.addColorStop(0.42, '#28495b');
    shell.addColorStop(1, '#081721');
    ctx.fillStyle = shell;
    ctx.strokeStyle = rgba(accent, 0.52);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 65, 47, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // Inner highlight band.
    ctx.strokeStyle = 'rgba(210,245,255,.3)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-4, -4, 52, 35, 0, Math.PI * 1.05, Math.PI * 1.72);
    ctx.stroke();
    // Carapace plates.
    ctx.strokeStyle = 'rgba(4,14,22,.55)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(-22 + i * 20, 0, 21, 43 - i * 2, 0, -1.15, 1.15);
      ctx.stroke();
    }
    // Amber mineral veins glowing along the shell.
    ctx.strokeStyle = rgba('#f2b84b', 0.42 + 0.18 * Math.sin(t * 3.4));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-42, -14); ctx.lineTo(-24, -5); ctx.lineTo(-30, 12); ctx.lineTo(-8, 18);
    ctx.moveTo(8, -24); ctx.lineTo(14, -8); ctx.lineTo(2, 4);
    ctx.stroke();
    // Head plate.
    ctx.fillStyle = '#1b394a';
    ctx.strokeStyle = rgba(accent, 0.6);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, -24);
    ctx.quadraticCurveTo(68, 0, 44, 24);
    ctx.quadraticCurveTo(54, 0, 44, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing eyes.
    for (const sy of [-1, 1]) {
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = chase ? 20 : 12;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(35, sy * 15, 5, 3.4, sy * 0.25, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff4e0';
      ctx.beginPath();
      ctx.arc(36.5, sy * 15, 1.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawJelly(ctx, j, t) {
    const charging = j.state === 'charging';
    const discharging = j.state === 'cooldown' && j.dischargeTimer > 0;
    const accent = charging ? '#ffd27a' : discharging ? '#f2ffff' : '#a9c8ff';
    const bob = Math.sin(t * 1.6 + j.phase) * 3.5;
    const charge = charging ? clamp(j.detection || 0, 0, 1) : 0;

    // Floating shadow.
    ctx.save();
    ctx.translate(j.x + 9, j.y + 12);
    ctx.fillStyle = 'rgba(0,0,0,.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 25, 17, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(j.x, j.y + bob);
    ctx.lineCap = 'round';
    // Tentacles trailing below the bell.
    for (let i = 0; i < 6; i++) {
      const ox = -15 + i * 6;
      const sway = Math.sin(t * 2.2 + i * 1.4 + j.phase) * 7;
      ctx.strokeStyle = rgba(accent, 0.42 + charge * 0.25);
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(ox, 7);
      ctx.bezierCurveTo(ox - 5, 20, ox + sway, 32, ox + sway * 0.6, 44 + (i % 2) * 5);
      ctx.stroke();
    }
    // Translucent bell.
    const bell = ctx.createRadialGradient(-7, -10, 2, 0, 0, 32);
    bell.addColorStop(0, 'rgba(255,255,255,.96)');
    bell.addColorStop(0.28, accent);
    bell.addColorStop(0.62, charging ? 'rgba(150,86,34,.85)' : 'rgba(42,64,150,.86)');
    bell.addColorStop(1, 'rgba(8,18,42,.92)');
    ctx.fillStyle = bell;
    ctx.strokeStyle = rgba(accent, 0.8);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -3, 24, 19, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // Bell ribs + highlight.
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 6, -19);
      ctx.quadraticCurveTo(i * 12, -2, i * 7, 14);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.beginPath();
    ctx.ellipse(-9, -10, 5.5, 3, -0.5, 0, TAU);
    ctx.fill();
    // Inner nucleus pulsing.
    const core = 5.5 + charge * 5 + (charging ? Math.sin(t * 20) * 1.6 : 0);
    ctx.fillStyle = rgba(accent, 0.9);
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, core), 0, TAU);
    ctx.fill();
    ctx.restore();
    // Charging electric arcs.
    if (charging) {
      ctx.strokeStyle = rgba('#ffe39a', 0.65 + 0.3 * Math.sin(t * 32));
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 5; i++) {
        const a = t * 2 + i * 1.26 + j.phase;
        const r1 = 25 + charge * 8;
        const r2 = r1 + 9 + charge * 14;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.8);
        ctx.lineTo(Math.cos(a + 0.16) * ((r1 + r2) / 2), Math.sin(a + 0.16) * ((r1 + r2) / 2) * 0.8);
        ctx.lineTo(Math.cos(a - 0.08) * r2, Math.sin(a - 0.08) * r2 * 0.8);
        ctx.stroke();
      }
    }
    if (discharging) {
      ctx.strokeStyle = `rgba(232,255,255,${0.5 + 0.4 * Math.sin(t * 40)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawSub(ctx, sim, t) {
    const s = sim.sub;
    const stats = sim.shipStats;
    const speed = Math.hypot(s.vx, s.vy);

    // drop shadow
    ctx.save();
    ctx.translate(s.x + 7, s.y + 11);
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 20, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Thruster plume.
    if (s.boosting) {
      const f = 34 + Math.sin(t * 44) * 8;
      const g = ctx.createLinearGradient(-28, 0, -42 - f - 28, 0);
      g.addColorStop(0, 'rgba(205,250,255,.9)');
      g.addColorStop(0.35, 'rgba(86,208,236,.58)');
      g.addColorStop(1, 'rgba(30,110,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-28, -9);
      ctx.lineTo(-f - 52, Math.sin(t * 55) * 2.4);
      ctx.lineTo(-28, 9);
      ctx.closePath();
      ctx.fill();
    } else if (speed > 28) {
      ctx.fillStyle = 'rgba(145,220,236,.24)';
      ctx.beginPath();
      ctx.moveTo(-29, -6);
      ctx.lineTo(-43 - Math.min(18, speed * 0.035), 0);
      ctx.lineTo(-29, 6);
      ctx.closePath();
      ctx.fill();
    }

    // Tail fins.
    for (const sy of [-1, 1]) {
      ctx.fillStyle = '#8c611c';
      ctx.strokeStyle = '#ffd77e';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-19, sy * 11);
      ctx.lineTo(-36, sy * 28);
      ctx.lineTo(-42, sy * 22);
      ctx.lineTo(-31, sy * 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Propeller housing.
    ctx.fillStyle = '#4d3e26';
    roundRectPath(ctx, -38, -8, 10, 16, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,238,238,.75)';
    ctx.lineWidth = 2;
    const propA = t * (s.boosting ? 36 : speed > 20 ? 18 : 3) + (s.boosting ? 0.8 : 0);
    ctx.beginPath();
    ctx.moveTo(-34 - Math.cos(propA) * 7, -Math.sin(propA) * 7);
    ctx.lineTo(-34 + Math.cos(propA) * 7, Math.sin(propA) * 7);
    ctx.stroke();

    // Side fins.
    for (const sy of [-1, 1]) {
      ctx.fillStyle = '#b47c24';
      ctx.strokeStyle = '#ffe0a0';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-6, sy * 17);
      ctx.lineTo(-18, sy * 30);
      ctx.lineTo(2, sy * 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Main yellow hull.
    const hull = ctx.createLinearGradient(0, -22, 0, 22);
    hull.addColorStop(0, '#ffe49a');
    hull.addColorStop(0.28, '#f5bd4c');
    hull.addColorStop(0.66, '#cb8e29');
    hull.addColorStop(1, '#845414');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#fff0c2';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-34, -13);
    ctx.quadraticCurveTo(-24, -22, 0, -22);
    ctx.quadraticCurveTo(26, -22, 36, -10);
    ctx.quadraticCurveTo(43, 0, 36, 10);
    ctx.quadraticCurveTo(26, 22, 0, 22);
    ctx.quadraticCurveTo(-24, 22, -34, 13);
    ctx.quadraticCurveTo(-38, 0, -34, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hull stripe and panel seams.
    ctx.strokeStyle = 'rgba(74,40,9,.48)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-28, 9);
    ctx.quadraticCurveTo(0, 17, 30, 6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(64,36,8,.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14, -20);
    ctx.lineTo(-14, 20);
    ctx.moveTo(20, -20);
    ctx.lineTo(20, 19);
    ctx.stroke();

    // Rivets.
    ctx.fillStyle = 'rgba(70,40,10,.55)';
    for (const [rx, ry] of [[-25, -12], [-25, 12], [-14, -16], [-14, 16], [20, -15], [20, 15]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.2, 0, TAU);
      ctx.fill();
    }

    // Stencilled hull number.
    ctx.save();
    ctx.fillStyle = 'rgba(42,26,8,.72)';
    ctx.font = '700 9px "DIN Alternate", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('07', -24, 3);
    ctx.restore();

    // Hazard band near the stern.
    ctx.fillStyle = 'rgba(28,26,22,.62)';
    roundRectPath(ctx, -34, -15, 5, 7, 2);
    ctx.fill();
    roundRectPath(ctx, -34, 8, 5, 7, 2);
    ctx.fill();

    // Cockpit glass dome.
    const dome = ctx.createRadialGradient(5, -4, 1, 8, 0, 14);
    dome.addColorStop(0, '#e9feff');
    dome.addColorStop(0.35, '#83d9ea');
    dome.addColorStop(0.8, '#1f6a81');
    dome.addColorStop(1, '#0c3445');
    ctx.fillStyle = dome;
    ctx.strokeStyle = '#dcfbff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(8, 0, 12, 9.5, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.beginPath();
    ctx.arc(4.5, -3.2, 2.3, 0, TAU);
    ctx.fill();

    // Bow lamp housing.
    ctx.fillStyle = '#f8feff';
    ctx.strokeStyle = 'rgba(140,230,250,.85)';
    ctx.lineWidth = 1.3;
    roundRectPath(ctx, 32, -6, 7, 12, 3);
    ctx.fill();
    ctx.stroke();

    // Mechanical arm.
    const armBaseX = 20;
    const armBaseY = 13.5;
    const target = s.salvaging ? sim.itemsByUid.get(s.salvaging.uid) : null;
    const strokeArm = (x1, y1, x2, y2, x3, y3) => {
      ctx.strokeStyle = '#17252c';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
      ctx.strokeStyle = '#d6a13f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
      ctx.fillStyle = '#8a6426';
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 1.2;
      for (const [jx, jy] of [[x1, y1], [x2, y2], [x3, y3]]) {
        ctx.beginPath();
        ctx.arc(jx, jy, 3.1, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
    };
    if (target) {
      const dx = target.x - s.x;
      const dy = target.y - s.y;
      const c = Math.cos(-s.angle);
      const sn = Math.sin(-s.angle);
      const lx = dx * c - dy * sn;
      const ly = dx * sn + dy * c;
      const p = clamp(s.salvaging.elapsed / s.salvaging.duration, 0, 1);
      const reach = easeOutCubic(clamp(p * 2.4, 0, 1));
      const tipX = armBaseX + (lx - armBaseX) * reach;
      const tipY = armBaseY + (ly - armBaseY) * reach * 0.86;
      const mx = (armBaseX + tipX) / 2;
      const my = (armBaseY + tipY) / 2;
      const nx = -(tipY - armBaseY);
      const ny = tipX - armBaseX;
      const nl = Math.hypot(nx, ny) || 1;
      const bend = 11 * Math.sin(Math.PI * reach);
      const elbowX = mx + (nx / nl) * bend;
      const elbowY = my + (ny / nl) * bend - 5;
      strokeArm(armBaseX, armBaseY, elbowX, elbowY, tipX, tipY);
      // Claw pincers once extended.
      if (reach > 0.55) {
        const ang = Math.atan2(tipY - elbowY, tipX - elbowX);
        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(ang);
        ctx.strokeStyle = '#ffe2a0';
        ctx.lineWidth = 2.4;
        const spread = 6.5 - p * 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(7, -spread, 12, -spread + 2);
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(7, spread, 12, spread - 2);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      strokeArm(armBaseX, armBaseY, 13, 25, 1, 22);
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(1, 22);
      ctx.lineTo(-5, 19);
      ctx.moveTo(1, 22);
      ctx.lineTo(-5, 25);
      ctx.stroke();
    }

    ctx.restore();

    // Smoke and sparks when the hull is badly damaged.
    if (s.hull <= 45 && s.hull > 0) {
      const intensity = s.hull <= 22 ? 1 : 0.55;
      for (let i = 0; i < 4; i++) {
        const ph = fract(t * (0.55 + i * 0.11) + i * 0.27);
        const a = (1 - ph) * 0.28 * intensity;
        ctx.fillStyle = `rgba(45,55,60,${a})`;
        ctx.beginPath();
        ctx.arc(s.x - Math.cos(s.angle) * 12 + Math.sin(i * 3.1 + t) * 9 * ph + (i - 1.5) * 5, s.y - 8 - ph * 42 + (i - 1.5) * 4, 4 + ph * 9, 0, TAU);
        ctx.fill();
      }
      if (s.hull <= 22) {
        const flick = 0.5 + 0.5 * Math.sin(t * 28);
        ctx.fillStyle = `rgba(255,140,70,${0.28 + flick * 0.3})`;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(s.angle) * 8 + Math.sin(t * 17) * 3, s.y + Math.sin(s.angle) * 8, 3 + flick * 2, 0, TAU);
        ctx.fill();
      }
    }

    // Invulnerability blink.
    if (s.invuln > 0 && s.invuln < 900) {
      const blink = 0.35 + 0.35 * Math.sin(t * 34);
      ctx.strokeStyle = `rgba(255,176,106,${blink})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 35 + Math.sin(t * 22) * 2, 0, TAU);
      ctx.stroke();
    }
  }

  // ================================================================ lighting

  _drawLightMask(sim, t) {
    const lctx = this.lctx;
    const s = sim.sub;
    const map = sim.map;
    const pw = this.lightCanvas.width;
    const ph = this.lightCanvas.height;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = s.lightOn ? LIGHT_DARKNESS : 'rgba(2, 8, 16, 0.895)';
    lctx.fillRect(0, 0, pw, ph);

    this._applyWorld(lctx);
    lctx.globalCompositeOperation = 'destination-out';

    const cutRadial = (x, y, r, strength = 1) => {
      const g = lctx.createRadialGradient(x, y, 0, x, y, Math.max(2, r));
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.5, `rgba(0,0,0,${strength * 0.8})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, Math.max(2, r), 0, TAU);
      lctx.fill();
    };
    const cutCone = (x, y, angle, len, half, strength) => {
      const g = lctx.createRadialGradient(x, y, 8, x, y, len);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.95})`);
      g.addColorStop(0.86, `rgba(0,0,0,${strength * 0.72})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.moveTo(x, y);
      lctx.arc(x, y, len, angle - half, angle + half);
      lctx.closePath();
      lctx.fill();
    };

    // Personal ambient glow around the sub.
    cutRadial(s.x, s.y, s.lightOn ? 192 : 124, s.lightOn ? 1 : 0.94);

    // Forward searchlight cone with layered soft edges.
    if (s.lightOn) {
      const len = sim.shipStats.lightRange * 1.22;
      cutCone(s.x, s.y, s.angle, len, 0.58, 0.56);
      cutCone(s.x, s.y, s.angle, len * 0.95, 0.46, 1);
      cutCone(s.x, s.y, s.angle, len * 0.86, 0.3, 1);
    }

    // Extraction beacon is always visible as a safe harbour.
    const ex = map.extraction;
    cutRadial(ex.x, ex.y, sim.extracting ? 220 : 140, 0.93);

    // Known loot glows faintly so it remains findable outside the cone.
    for (const item of sim.items) {
      if (!item.known || item.salvaged) continue;
      if (!this._inView(item.x, item.y, 160)) continue;
      const def = ITEMS[item.type];
      const base = def.rarity === 'legendary' ? 92 : def.rarity === 'epic' ? 66 : def.rarity === 'rare' ? 52 : 44;
      const pulse = item.rarity === 'legendary' ? 6 * Math.sin(t * 2.2 + item.bobPhase) : 2 * Math.sin(t * 2 + item.bobPhase);
      const sonarBoost = item.sonarUntil > t ? 8 : 0;
      cutRadial(item.x, item.y, base + pulse + sonarBoost, 0.9);
    }

    // Sonar signatures reveal silhouettes of structures in the distance.
    for (const ping of sim.effects.structurePings) {
      if (ping.age <= ping.delay) continue;
      const k = clamp((ping.life - ping.age) / 1.2, 0, 1);
      if (k <= 0) continue;
      let px = ping.x;
      let py = ping.y;
      if (ping.kind === 'creature' && sim.creatures[0]) {
        px = sim.creatures[0].x;
        py = sim.creatures[0].y;
      }
      const r = ping.kind === 'wreck' ? 130 : ping.kind === 'ruin' ? 160 : ping.kind === 'danger' ? 170 : 80;
      cutRadial(px, py, r, 0.58 * k);
    }

    // Predator lures, jelly bioluminescence and body silhouettes.
    for (const cr of sim.creatures) {
      if (!this._inView(cr.x, cr.y, 200)) continue;
      if (cr.type === 'jelly') {
        const charge = cr.state === 'charging' ? clamp(cr.detection || 0, 0, 1) : 0;
        cutRadial(cr.x, cr.y, 58 + charge * 46, 0.7 + charge * 0.2);
        continue;
      }
      const lure = creatureLureWorld(cr);
      const chase = cr.state === 'chase';
      const pulse = 4 * Math.sin(t * 4.2);
      cutRadial(lure.x, lure.y, (chase ? 116 : 86) + pulse, 0.82);
      cutRadial(cr.x, cr.y, chase ? 112 : 78, chase ? 0.46 : 0.32);
    }

    // Supply stations (unused ones glow, spent ones stay dim) and decoy beacons.
    for (const st of sim.stations) {
      if (!this._inView(st.x, st.y, 180)) continue;
      cutRadial(st.x, st.y, st.used ? 70 : 126, st.used ? 0.42 : 0.86);
    }
    for (const d of sim.decoys) {
      cutRadial(d.x, d.y, 96, 0.84);
    }

    // Thermal vents give the danger zone a faint red presence.
    for (const vent of map.vents) {
      cutRadial(vent.x, vent.y, vent.r * 3.1, 0.5);
    }

    lctx.globalCompositeOperation = 'source-over';
  }

  // ================================================================ additive glow pass

  _drawGlows(ctx, sim, t) {
    const s = sim.sub;
    const map = sim.map;
    const ex = map.extraction;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const radialGlow = (x, y, r, color, alpha) => {
      if (alpha <= 0) return;
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
      g.addColorStop(0, rgba(color, alpha));
      g.addColorStop(0.45, rgba(color, alpha * 0.42));
      g.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, r), 0, TAU);
      ctx.fill();
    };

    // Volumetric light shafts descending from the surface, plus dust motes in the beams.
    if (this.cinematicFx) {
      const vw = this.view.viewW;
      const vh = this.view.viewH;
      const pal = this.palette;
      const shaftDefs = [
        [0.16, 0.12, 0.085, 0.9],
        [0.43, 0.36, 0.07, 0.7],
        [0.71, 0.6, 0.06, 0.85],
        [0.9, 0.82, 0.05, 0.6]
      ];
      for (let i = 0; i < shaftDefs.length; i++) {
        const [fx, bx, wf, strength] = shaftDefs[i];
        const sway = Math.sin(t * 0.085 + i * 1.7) * vw * 0.035;
        const topX = this.camX + vw * fx + sway;
        const baseX = this.camX + vw * bx - vw * 0.05;
        const w = vw * wf;
        const y0 = this.camY - 30;
        const y1 = this.camY + vh + 30;
        const g = ctx.createLinearGradient(topX, y0, baseX, y1);
        g.addColorStop(0, rgba(pal.light, 0.15 * strength));
        g.addColorStop(0.45, rgba(pal.light, 0.055 * strength));
        g.addColorStop(1, rgba(pal.light, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(topX - w * 0.55, y0);
        ctx.lineTo(topX + w * 0.55, y0);
        ctx.lineTo(baseX + w * 1.85, y1);
        ctx.lineTo(baseX - w * 0.75, y1);
        ctx.closePath();
        ctx.fill();
      }
      // Dust motes drifting inside the lit water column.
      for (let i = 0; i < 28; i++) {
        const fx = 0.08 + hash01(i, 71) * 0.86;
        const fy = (hash01(i, 72) + t * (0.012 + (i % 4) * 0.004)) % 1;
        const px = this.camX + vw * fx + Math.sin(t * 0.3 + i) * 18;
        const py = this.camY + vh * fy;
        const tw = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * (0.6 + (i % 3) * 0.3) + i));
        radialGlow(px, py, 2.4 + (i % 3), pal.light, tw * 0.22);
      }
    }

    // Vent glow.
    for (const vent of map.vents) {
      if (!this._inView(vent.x, vent.y, 120)) continue;
      const pulse = 0.78 + 0.22 * Math.sin(t * 2.1 + vent.x * 0.01);
      radialGlow(vent.x, vent.y, vent.r * 3.4, '#ff6a45', 0.2 * pulse);
    }

    // Searchlight beam in the water.
    if (s.lightOn) {
      const range = sim.shipStats.lightRange * 1.22;
      const beam = (len, half, alpha) => {
        const g = ctx.createRadialGradient(s.x, s.y, 12, s.x, s.y, len);
        g.addColorStop(0, `rgba(214,240,248,${alpha})`);
        g.addColorStop(0.55, `rgba(184,228,240,${alpha * 0.52})`);
        g.addColorStop(1, 'rgba(140,215,235,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.arc(s.x, s.y, len, s.angle - half, s.angle + half);
        ctx.closePath();
        ctx.fill();
      };
      beam(range, 0.55, 0.075);
      beam(range * 0.9, 0.36, 0.095);
      // Lamp flare.
      const lx = s.x + Math.cos(s.angle) * 36;
      const ly = s.y + Math.sin(s.angle) * 36;
      radialGlow(lx, ly, 44, '#dcf6ff', 0.48);
      radialGlow(lx, ly, 14, '#ffffff', 0.7);
    }

    // Thruster glow.
    if (s.boosting) {
      radialGlow(s.x - Math.cos(s.angle) * 42, s.y - Math.sin(s.angle) * 42, 62, '#7fe9ff', 0.36);
    }

    // Loot auras, legendary halo & sonar ping rings.
    for (const item of sim.items) {
      if (!item.salvaged) {
        const def = ITEMS[item.type];
        const col = RARITY[def.rarity].color;
        const sonarActive = item.sonarUntil > t;
        if (item.known && this._inView(item.x, item.y, 130)) {
          const phase = item.bobPhase;
          const pulse = 0.82 + 0.18 * Math.sin(t * 2.7 + phase);
          const baseR = def.rarity === 'legendary' ? 68 : def.rarity === 'epic' ? 52 : def.rarity === 'rare' ? 42 : 34;
          radialGlow(item.x, item.y, baseR * pulse + (sonarActive ? 12 : 0), col, def.rarity === 'legendary' ? 0.4 : def.rarity === 'epic' ? 0.3 : 0.2);
          if (def.rarity === 'legendary') {
            // Slowly rotating rays around the unknown relic.
            ctx.save();
            ctx.translate(item.x, item.y);
            ctx.rotate(t * 0.35);
            ctx.strokeStyle = rgba(col, 0.26 + 0.1 * Math.sin(t * 3));
            ctx.lineWidth = 2;
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
              ctx.lineTo(Math.cos(a) * (54 + 8 * Math.sin(t * 4 + i)), Math.sin(a) * (54 + 8 * Math.sin(t * 4 + i)));
              ctx.stroke();
            }
            ctx.restore();
          }
        }
        if (sonarActive) {
          const k = clamp((item.sonarUntil - t) / 1.5, 0, 1);
          const cycle = (t * 1.6 + item.bobPhase) % 1;
          const radius = 24 + cycle * 34;
          ctx.strokeStyle = rgba(def.rarity === 'legendary' ? '#D9AEFF' : '#57D6C5', (1 - cycle) * 0.55 * k);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(item.x, item.y, radius, 0, TAU);
          ctx.stroke();
          if (item.glint > 0) {
            ctx.fillStyle = rgba('#e8fffb', item.glint * 0.7);
            const d = 14 + (1 - item.glint) * 12;
            ctx.beginPath();
            ctx.moveTo(item.x - d, item.y);
            ctx.lineTo(item.x, item.y - 2);
            ctx.lineTo(item.x + d, item.y);
            ctx.lineTo(item.x, item.y + 2);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // Extraction beacon.
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
    radialGlow(ex.x, ex.y, 178 + pulse * 14, '#57D6C5', 0.115 + pulse * 0.035);
    ctx.save();
    ctx.translate(ex.x, ex.y);
    ctx.strokeStyle = rgba('#8fffe0', 0.3 + pulse * 0.28);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ex.r + 6 + pulse * 7, 0, TAU);
    ctx.stroke();
    ctx.rotate(-t * 0.32);
    ctx.strokeStyle = rgba('#F2B84B', 0.55);
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4);
      ctx.beginPath();
      ctx.arc(0, 0, ex.r + 18, a, a + 0.33);
      ctx.stroke();
    }
    ctx.restore();

    // Winch beam while ascending.
    if (sim.extracting) {
      const k = 1 - clamp(sim.extractTimer / SUB_BASE.extractTime, 0, 1);
      const beam = ctx.createLinearGradient(0, ex.y, 0, ex.y - 900);
      beam.addColorStop(0, `rgba(125,255,191,${0.32 + 0.1 * pulse})`);
      beam.addColorStop(0.5, 'rgba(90,220,210,0.12)');
      beam.addColorStop(1, 'rgba(70,200,220,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(ex.x - 44, ex.y);
      ctx.lineTo(ex.x - 170, ex.y - 900);
      ctx.lineTo(ex.x + 170, ex.y - 900);
      ctx.lineTo(ex.x + 44, ex.y);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const ph = fract(k * 2.2 + i / 3);
        ctx.strokeStyle = rgba('#9fffd9', (1 - ph) * 0.55);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, 40 + ph * 130, 0, TAU);
        ctx.stroke();
      }
      radialGlow(s.x, s.y, 120, '#9fffd9', 0.35);
    }

    // Supply station beacons & decoy pings.
    for (const st of sim.stations) {
      if (!this._inView(st.x, st.y, 170) || st.used) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.8 + st.x * 0.01);
      radialGlow(st.x, st.y, 124 + pulse * 14, '#8fffe0', 0.13 + pulse * 0.05);
      radialGlow(st.x, st.y, 34, '#ffe6a0', 0.42 + pulse * 0.18);
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.strokeStyle = rgba('#f2b84b', 0.38 + pulse * 0.3);
      ctx.lineWidth = 2.4;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -t * 22;
      ctx.beginPath();
      ctx.arc(0, 0, st.r - 4, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (const d of sim.decoys) {
      const exist = 0.75 + 0.25 * Math.sin(t * 10);
      radialGlow(d.x, d.y, 88, '#c79bff', 0.46 * exist);
      const cycle = (t * 1.1) % 1;
      ctx.strokeStyle = rgba('#e6ccff', (1 - cycle) * 0.6);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 18 + cycle * 64, 0, TAU);
      ctx.stroke();
    }

    // Predator lures, eyes and state aura (warden / anglerfish).
    for (const cr of sim.creatures) {
      if (cr.type === 'jelly') continue;
      if (!this._inView(cr.x, cr.y, 200)) continue;
      const lure = creatureLureWorld(cr);
      const warden = cr.type === 'warden';
      const chase = cr.state === 'chase';
      const suspicious = cr.state === 'suspicious';
      const accent = chase ? '#ff6f59' : suspicious ? '#ffd27a' : warden ? '#8fe9ff' : '#7fffe0';
      const bob = 0.82 + 0.18 * Math.sin(t * (chase ? 9 : 3.8));
      radialGlow(lure.x, lure.y, chase ? 96 : 72, accent, (chase ? 0.55 : 0.42) * bob);
      radialGlow(lure.x, lure.y, 18, '#ffffff', 0.55 * bob);

      const c = Math.cos(cr.angle);
      const sn = Math.sin(cr.angle);
      for (const sy of [-1, 1]) {
        const lx = warden ? 35 : 27;
        const ly = warden ? 15 : 15;
        const exx = cr.x + lx * c - sy * ly * sn;
        const eyy = cr.y + lx * sn + sy * ly * c;
        radialGlow(exx, eyy, warden ? 22 : 20, accent, chase ? 0.55 : 0.36);
      }

      if (chase || suspicious) {
        const col = chase ? '#ff6f59' : '#ffd27a';
        ctx.save();
        ctx.translate(cr.x, cr.y);
        ctx.strokeStyle = rgba(col, (chase ? 0.42 : 0.28) + 0.15 * Math.sin(t * 7));
        ctx.lineWidth = chase ? 4 : 2.4;
        if (chase) {
          ctx.setLineDash([26, 18]);
          ctx.lineDashOffset = -t * 90;
        } else {
          ctx.setLineDash([8, 20]);
          ctx.lineDashOffset = t * 30;
        }
        ctx.beginPath();
        ctx.arc(0, 0, chase ? (warden ? 104 : 92) : (warden ? 92 : 80), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Electric jellies: glowing bell, pulsing nucleus and charge/discharge arcs.
    for (const cr of sim.creatures) {
      if (cr.type !== 'jelly' || !this._inView(cr.x, cr.y, 150)) continue;
      const charging = cr.state === 'charging';
      const discharging = cr.state === 'cooldown' && cr.dischargeTimer > 0;
      const charge = charging ? clamp(cr.detection || 0, 0, 1) : 0;
      const accent = charging ? '#ffd27a' : discharging ? '#e8ffff' : '#9fc0ff';
      const pulse = 0.78 + 0.22 * Math.sin(t * 4 + cr.phase);
      radialGlow(cr.x, cr.y, 52 + charge * 48, accent, (0.3 + charge * 0.35) * pulse);
      radialGlow(cr.x, cr.y, 20 + charge * 18, '#ffffff', 0.5 + charge * 0.3);
      if (charging) {
        radialGlow(cr.x, cr.y, 100, '#ffd27a', 0.14 * charge);
        ctx.strokeStyle = rgba('#ffe39a', 0.35 + 0.25 * Math.sin(t * 26));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cr.x, cr.y, 100, 0, TAU);
        ctx.stroke();
      }
      if (discharging) {
        radialGlow(cr.x, cr.y, 132, '#c8fbff', 0.34);
      }
    }

    // Sonar wave visuals — the signature moment.
    for (const w of sim.effects.sonarWaves) {
      const p = clamp(w.age / w.life, 0, 1);
      const radius = Math.max(2, w.maxR * easeOutCubic(p));
      const a = 1 - p;
      ctx.save();
      ctx.shadowColor = '#57D6C5';
      ctx.shadowBlur = 18 * a;
      ctx.strokeStyle = rgba('#57D6C5', 0.62 * a);
      ctx.lineWidth = 3.6 * (0.5 + a * 0.5);
      ctx.beginPath();
      ctx.arc(w.x, w.y, radius, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba('#bafff2', 0.5 * a);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w.x, w.y, Math.max(1, radius * 0.87), 0, TAU);
      ctx.stroke();
      if (radius > 34) {
        ctx.strokeStyle = rgba('#57D6C5', 0.28 * a);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(w.x, w.y, radius - 28, 0, TAU);
        ctx.stroke();
      }
      // Contact ticks riding the wave.
      ctx.strokeStyle = rgba('#d9fff9', 0.5 * a);
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * TAU + p * 0.4;
        ctx.beginPath();
        ctx.moveTo(w.x + Math.cos(ang) * (radius + 5), w.y + Math.sin(ang) * (radius + 5));
        ctx.lineTo(w.x + Math.cos(ang) * (radius + 13), w.y + Math.sin(ang) * (radius + 13));
        ctx.stroke();
      }
      ctx.restore();
      radialGlow(w.x, w.y, 70 * a, '#57D6C5', 0.16 * a);
    }

    // Expanding rings from events (pickup, impact, extraction).
    for (const r of sim.effects.rings) {
      const p = clamp(r.age / r.life, 0, 1);
      const rad = r.startR + (r.endR - r.startR) * easeOutCubic(p);
      ctx.strokeStyle = rgba(r.color, (1 - p) * 0.72);
      ctx.lineWidth = r.width * (0.5 + (1 - p) * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, TAU);
      ctx.stroke();
    }

    // Particles.
    for (const p of sim.effects.particles) {
      const k = 1 - p.age / p.life;
      ctx.fillStyle = rgba(p.color, Math.max(0, k) * 0.9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.45 + k * 0.55), 0, TAU);
      ctx.fill();
    }

    // Bubbles.
    for (const b of sim.effects.bubbles) {
      const k = 1 - b.age / b.life;
      ctx.strokeStyle = rgba('#c9f6ff', Math.max(0, k) * 0.38);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = rgba('#e8fdff', Math.max(0, k) * 0.35);
      ctx.beginPath();
      ctx.arc(b.x - b.size * 0.3, b.y - b.size * 0.3, Math.max(0.5, b.size * 0.25), 0, TAU);
      ctx.fill();
    }

    // Ambient bioluminescent plankton drifting through the view.
    const vw = this.view.viewW;
    const vh = this.view.viewH;
    for (let i = 0; i < 46; i++) {
      const sp = 6 + (i % 5) * 3;
      const dir = i % 3 === 0 ? -1 : 1;
      const x = this.camX + (((hash01(i, 1) * vw + t * sp * dir * 0.8) % vw) + vw) % vw;
      const y = this.camY + (((hash01(i, 2) * vh - t * sp * 0.35) % vh) + vh) % vh;
      const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.7 + (i % 4) * 0.3) + i));
      radialGlow(x, y, 3 + (i % 3) * 1.5, i % 7 === 0 ? '#d9aeff' : '#8fe9e0', tw * 0.5);
    }

    ctx.restore();
  }

  // ================================================================ crisp overlays

  _drawCrisp(ctx, sim, t, mouse) {
    const s = sim.sub;
    const stats = sim.shipStats;
    const map = sim.map;

    // ---- Sonar contacts.
    for (const ping of sim.effects.structurePings) {
      if (ping.age <= ping.delay) continue;
      const bodyAge = ping.age - ping.delay;
      const fadeIn = clamp(bodyAge / 0.16, 0, 1);
      const fadeOut = clamp((ping.life - ping.age) / 0.9, 0, 1);
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.01) continue;
      let px = ping.x;
      let py = ping.y;
      if (ping.kind === 'creature' && sim.creatures[0]) {
        px = sim.creatures[0].x;
        py = sim.creatures[0].y;
      }
      if (!this._inView(px, py, 170)) continue;
      const size = ping.kind === 'wreck' ? 82 : ping.kind === 'ruin' ? 128 : ping.kind === 'danger' ? 154 : ping.kind === 'supply' ? 70 : 60;
      const half = size * (1 + 0.03 * Math.sin(t * 5 + px * 0.01));
      const arm = 15;
      ctx.save();
      ctx.translate(px, py);
      ctx.strokeStyle = rgba(ping.color, alpha * 0.9);
      ctx.lineWidth = 2.4;
      ctx.shadowColor = ping.color;
      ctx.shadowBlur = 12;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx * half, sy * (half - arm));
          ctx.lineTo(sx * half, sy * half);
          ctx.lineTo(sx * (half - arm), sy * half);
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
      // Centre reticle mark.
      ctx.strokeStyle = rgba(ping.color, alpha * 0.6);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, 0); ctx.lineTo(9, 0);
      ctx.moveTo(0, -9); ctx.lineTo(0, 9);
      ctx.stroke();
      ctx.restore();

      const label = tr(`ping.${ping.kind}`).toUpperCase();
      ctx.save();
      ctx.font = '700 11px "DIN Alternate", "Bahnschrift", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelAlpha = alpha * (0.72 + 0.28 * Math.sin(t * 12));
      ctx.fillStyle = rgba(ping.color, labelAlpha);
      ctx.shadowColor = 'rgba(0,0,0,.9)';
      ctx.shadowBlur = 6;
      ctx.fillText(`◆ ${label}`, px, py - half - 14);
      ctx.restore();
    }

    // ---- Salvage progress ring.
    if (s.salvaging) {
      const item = sim.itemsByUid.get(s.salvaging.uid);
      if (item) {
        const p = clamp(s.salvaging.elapsed / s.salvaging.duration, 0, 1);
        const bob = itemBob(item, t);
        ctx.save();
        ctx.translate(item.x, item.y + bob);
        ctx.strokeStyle = 'rgba(5,16,23,.75)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, 31, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#9fffe6';
        ctx.shadowColor = '#57D6C5';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 3.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 31, -Math.PI / 2, -Math.PI / 2 + p * TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ---- Contextual salvage tag.
    const showHover = mouse && mouse.inside;
    const hovered = showHover ? sim.getHoveredItem(mouse.worldX, mouse.worldY) : null;
    const reachable = sim.getReachableItem();
    const tagTarget = hovered || reachable;
    if (tagTarget && !tagTarget.salvageReserved && sim.status === 'diving' && !sim.extracting) {
      const def = ITEMS[tagTarget.type];
      const inReach = dist(s.x, s.y, tagTarget.x, tagTarget.y) <= stats.armRange;
      const room = s.cargoUsed + def.size <= stats.cargoCapacity;
      let text;
      let color;
      if (!inReach) {
        text = `${tr('tag.far')} · ${itemName(tagTarget.type, getLanguage())}`;
        color = '#F2B84B';
      } else if (!room) {
        text = `${tr('tag.full')} · ${itemName(tagTarget.type, getLanguage())}`;
        color = '#E45C4C';
      } else {
        text = `${tr('tag.salvage')} · ${itemName(tagTarget.type, getLanguage())} · ¥${def.value.toLocaleString('en-US')}`;
        color = '#9fffe6';
      }
      this._drawPill(ctx, tagTarget.x, tagTarget.y + itemBob(tagTarget, t) - 40 - (def.size === 2 ? 4 : 0), text, color, 12);
    }

    // ---- Extraction ring label.
    const ex = map.extraction;
    if (sim.status === 'diving' && this._inView(ex.x, ex.y, 60)) {
      const label = sim.extracting ? tr('hud.extracting').toUpperCase() : `${tr('ping.extraction')} · R`;
      const color = sim.extracting ? '#c6ffe9' : sim.extractionRequested ? '#eafff6' : '#8fe9dc';
      this._drawPill(ctx, ex.x, ex.y - ex.r - 26, `▾ ${label}`, color, 11, true);
    }

    // ---- Supply station labels.
    if (sim.status === 'diving') {
      for (const st of sim.stations) {
        if (!this._inView(st.x, st.y, 18)) continue;
        const label = st.used ? `✕ ${tr('ping.supply')}` : `▾ ${tr('ping.supply')} · G`;
        this._drawPill(ctx, st.x, st.y - 92, label, st.used ? '#7f959c' : '#ffe0a0', 11, true);
      }
    }

    // ---- Creature state icons.
    for (const cr of sim.creatures) {
      if (!this._inView(cr.x, cr.y, 120)) continue;
      let icon = null;
      let col = '#D6EAF0';
      if (cr.type === 'jelly') {
        if (cr.state !== 'charging') continue;
        icon = '!';
        col = '#ffd27a';
      } else if (cr.state === 'chase') { icon = '!'; col = '#ff725f'; }
      else if (cr.state === 'suspicious') { icon = '?'; col = '#ffd27a'; }
      else if (cr.state === 'search') { icon = '…'; col = '#c6d7db'; }
      if (!icon) continue;
      const y = cr.y - (cr.type === 'jelly' ? 54 : 80) - Math.sin(t * 5) * 3;
      ctx.save();
      ctx.translate(cr.x, y);
      ctx.fillStyle = 'rgba(4,14,20,.86)';
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (cr.state === 'chase' || cr.state === 'suspicious' || (cr.type === 'jelly' && cr.state === 'charging')) {
        ctx.strokeStyle = rgba(col, 0.35 + 0.25 * Math.sin(t * 10));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 24 + 3 * Math.sin(t * 8), 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = col;
      ctx.font = '800 22px "DIN Alternate", "Bahnschrift", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, 0, cr.state === 'search' ? -6 : 1);
      ctx.restore();
    }

    // ---- Floating reward texts.
    for (const f of sim.effects.floats) {
      const k = f.age / f.life;
      const alpha = k < 0.15 ? k / 0.15 : clamp((1 - k) / 0.45, 0, 1);
      const y = f.y - easeOutCubic(k) * 20;
      ctx.save();
      ctx.font = `700 ${f.size}px "DIN Alternate", "Bahnschrift", "Arial Narrow", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(2,10,16,${alpha * 0.85})`;
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = rgba(f.color, alpha);
      ctx.fillText(f.text, f.x, y);
      ctx.restore();
    }
  }

  _drawPill(ctx, x, y, text, color, fontSize = 12, compact = false) {
    ctx.save();
    ctx.font = `600 ${fontSize}px "Avenir Next", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif`;
    const padX = compact ? 10 : 12;
    const w = ctx.measureText(text).width + padX * 2;
    const h = fontSize + (compact ? 12 : 14);
    const px = clamp(x, this.camX + w / 2 + 12, this.camX + this.view.viewW - w / 2 - 12);
    const py = y - h / 2;
    roundRectPath(ctx, px - w / 2, py, w, h, 5);
    ctx.fillStyle = 'rgba(4,15,22,.86)';
    ctx.fill();
    ctx.strokeStyle = rgba(color, 0.55);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (!compact) {
      ctx.fillStyle = rgba(color, 0.95);
      ctx.fillRect(px - w / 2, py + 4, 2.5, h - 8);
    }
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px, py + h / 2 + 0.5);
    ctx.restore();
  }

  // ================================================================ post / cursor

  _drawPost(ctx, sim, t) {
    const w = this.view.cssW;
    const h = this.view.cssH;
    // Cinematic dark vignette.
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.62, 'rgba(1,7,13,.2)');
    vg.addColorStop(0.86, 'rgba(1,6,11,.52)');
    vg.addColorStop(1, 'rgba(1,5,10,.86)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // Light-off cool wash.
    if (!sim.sub.lightOn) {
      ctx.fillStyle = 'rgba(3,14,26,.1)';
      ctx.fillRect(0, 0, w, h);
    }

    // State pulses at screen edges.
    const cr = sim.creatures[0];
    let danger = 0;
    if (cr && cr.state === 'chase') danger = 0.28 + 0.1 * Math.sin(t * 8.5);
    else if (cr && cr.state === 'suspicious') danger = 0.11 + 0.04 * Math.sin(t * 5);
    let warn = 0;
    if (sim.sub.oxygen <= 20 || sim.sub.hull <= 18) warn = 0.22 + 0.11 * Math.sin(t * 7);
    else if (sim.sub.oxygen <= 45 || sim.sub.hull <= 35) warn = 0.09 + 0.03 * Math.sin(t * 4);
    // Extracting gives a calm green edge glow.
    if (sim.extracting) {
      const eg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.72);
      eg.addColorStop(0, 'rgba(87,214,197,0)');
      eg.addColorStop(1, 'rgba(87,214,197,.2)');
      ctx.fillStyle = eg;
      ctx.fillRect(0, 0, w, h);
    }
    const sev = Math.max(danger * 0.9, warn);
    if (sev > 0.01) {
      const eg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
      eg.addColorStop(0, 'rgba(228,92,76,0)');
      eg.addColorStop(0.68, `rgba(228,92,76,${sev * 0.35})`);
      eg.addColorStop(1, `rgba(228,92,76,${sev})`);
      ctx.fillStyle = eg;
      ctx.fillRect(0, 0, w, h);
    }
    // A tiny top/bottom vignette bar keeps HUD legible.
    const topBar = ctx.createLinearGradient(0, 0, 0, 110);
    topBar.addColorStop(0, 'rgba(2,8,14,.6)');
    topBar.addColorStop(1, 'rgba(2,8,14,0)');
    ctx.fillStyle = topBar;
    ctx.fillRect(0, 0, w, 110);
  }

  _drawReticle(ctx, sim, mouse) {
    if (!mouse || !mouse.inside || this.touchMode || sim.status !== 'diving' || sim.extracting) return;
    const s = sim.sub;
    const stats = sim.shipStats;
    const hovered = sim.getHoveredItem(mouse.worldX, mouse.worldY);
    let col = 'rgba(214,234,240,.82)';
    let hot = false;
    let blocked = false;
    if (hovered) {
      const inReach = dist(s.x, s.y, hovered.x, hovered.y) <= stats.armRange;
      const room = s.cargoUsed + hovered.size <= stats.cargoCapacity;
      if (!inReach) col = '#F2B84B';
      else if (!room) { col = '#E45C4C'; blocked = true; }
      else { col = '#9fffe6'; hot = true; }
    }
    const x = mouse.cssX;
    const y = mouse.cssY;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.6;
    const r = hot ? 12 : 10;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + (hot ? Math.PI / 4 : 0);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
      ctx.lineTo(x + Math.cos(a) * (r + 9), y + Math.sin(a) * (r + 9));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, TAU);
    ctx.fill();
    if (hot) {
      ctx.strokeStyle = rgba('#9fffe6', 0.45);
      ctx.lineWidth = 1.2;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + sx * 20, y + sy * 14);
          ctx.lineTo(x + sx * 20, y + sy * 20);
          ctx.lineTo(x + sx * 14, y + sy * 20);
          ctx.stroke();
        }
      }
    }
    if (blocked) {
      // Tiny cross on the reticle for "cargo full".
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4);
      ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4);
      ctx.stroke();
    }
    if (s.salvaging) {
      const p = clamp(s.salvaging.elapsed / s.salvaging.duration, 0, 1);
      ctx.strokeStyle = '#9fffe6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + p * TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
}
