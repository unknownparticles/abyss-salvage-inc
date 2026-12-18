// Procedural Web Audio: ambient deep-sea score + synthesized SFX. No audio files to download.
export class AudioEngine {
  constructor(settings = { sfx: true, music: true }) {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.sfxOn = settings.sfx !== false;
    this.musicOn = settings.music !== false;
    this.scene = 'menu';
    this.tensionTarget = 0;
    this.tension = 0;
    this.tensionGain = null;
    this.noiseBuffer = null;
    this.ambientCooldown = 0;
    this.heartbeat = 0;
    this.ready = false;
    this.musicNodes = [];
  }

  init() {
    if (this.ready) {
      this.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.86;
      this.master.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? 0.62 : 0;
      this.sfxBus.connect(this.master);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? 0.42 : 0;
      this.musicBus.connect(this.master);

      // 1-second white-noise buffer reused by all noisy effects.
      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this._buildScore();
      this.ready = true;
      this.resume();
    } catch {
      this.ready = false;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _buildScore() {
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Deep drone pad: three detuned low oscillators through a slowly breathing low-pass.
    const padGain = ctx.createGain();
    padGain.gain.value = 0.2;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 260;
    padFilter.Q.value = 0.8;
    padGain.connect(padFilter);
    padFilter.connect(this.musicBus);

    const freqs = [43.65, 65.41, 87.31, 130.81];
    const types = ['sine', 'triangle', 'sine', 'sine'];
    const gains = [0.5, 0.26, 0.2, 0.08];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = gains[i];
      osc.connect(g);
      g.connect(padGain);
      osc.start(now);
      this.musicNodes.push(osc);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.035 + i * 0.017;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = gains[i] * 0.32;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      lfo.start(now);
      this.musicNodes.push(lfo);
    });

    const filterLfo = ctx.createOscillator();
    filterLfo.frequency.value = 0.055;
    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 95;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(padFilter.frequency);
    filterLfo.start(now);
    this.musicNodes.push(filterLfo);

    // Distant water movement: looped low-passed noise, very quiet.
    const surf = ctx.createBufferSource();
    surf.buffer = this.noiseBuffer;
    surf.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'bandpass';
    surfFilter.frequency.value = 170;
    surfFilter.Q.value = 0.5;
    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.055;
    surf.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(this.musicBus);
    surf.start(now);
    this.musicNodes.push(surf);

    // Tension layer (only audible while the anglerfish hunts / low oxygen): dissonant growl + pulse.
    this.tensionGain = ctx.createGain();
    this.tensionGain.gain.value = 0;
    this.tensionGain.connect(this.musicBus);
    const growlFilter = ctx.createBiquadFilter();
    growlFilter.type = 'lowpass';
    growlFilter.frequency.value = 320;
    growlFilter.Q.value = 2.4;
    growlFilter.connect(this.tensionGain);
    [55, 58.3, 82.4].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 2 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 0.12 : 0.28;
      osc.connect(g);
      g.connect(growlFilter);
      osc.start(now);
      this.musicNodes.push(osc);
      // slow vibrato for unease
      const vib = ctx.createOscillator();
      vib.frequency.value = 0.31 + i * 0.13;
      const vibGain = ctx.createGain();
      vibGain.gain.value = 0.8 + i * 0.3;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);
      vib.start(now);
      this.musicNodes.push(vib);
    });

    const hb = ctx.createOscillator();
    hb.type = 'sine';
    hb.frequency.value = 48;
    const hbGain = ctx.createGain();
    hbGain.gain.value = 0.0;
    hb.connect(hbGain);
    hbGain.connect(this.tensionGain);
    hb.start(now);
    this.musicNodes.push(hb);
    this.heartbeatGain = hbGain;
  }

  applySettings(settings = {}) {
    if (typeof settings.sfx === 'boolean') this.sfxOn = settings.sfx;
    if (typeof settings.music === 'boolean') this.musicOn = settings.music;
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? 0.62 : 0, t, 0.04);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? 0.42 : 0, t, 0.15);
  }

  setScene(scene) {
    this.scene = scene;
    if (scene === 'menu') {
      this.ambientCooldown = 2.5;
      this.tensionTarget = 0;
    } else if (scene === 'dive') {
      this.ambientCooldown = 999;
    }
  }

  setTension(level) {
    this.tensionTarget = Math.max(0, Math.min(1, level));
  }

  /** Called every animation frame with real delta seconds. */
  tick(dt) {
    if (!this.ready) return;
    this.tension += (this.tensionTarget - this.tension) * Math.min(1, dt * 2.8);
    if (this.tensionGain) this.tensionGain.gain.setTargetAtTime(this.tension * 0.5, this.ctx.currentTime, 0.12);
    // Heartbeat-ish amplitude flutter while tension is high.
    this.heartbeat += dt;
    if (this.heartbeatGain) {
      const beat = this.tension > 0.35 ? 0.11 * Math.pow(Math.max(0, Math.sin(this.heartbeat * 5.4)), 6) * this.tension : 0;
      this.heartbeatGain.gain.setTargetAtTime(beat, this.ctx.currentTime, 0.03);
    }
    if (this.scene === 'menu' && this.ctx.state === 'running') {
      this.ambientCooldown -= dt;
      if (this.ambientCooldown <= 0) {
        this.ambientCooldown = 7 + Math.random() * 5;
        this._tone({ freq: 760 + Math.random() * 120, endFreq: 420, dur: 0.75, type: 'sine', vol: 0.035, bus: 'music' });
        this._tone({ freq: 380, endFreq: 210, dur: 0.9, type: 'sine', vol: 0.025, bus: 'music', delay: 0.16 });
      }
    }
  }

  _can(bus) {
    if (!this.ready || !this.ctx) return false;
    if (!this.sfxOn && bus === 'sfx') return false;
    if (!this.musicOn && bus === 'music') return false;
    return true;
  }

  _tone({ freq, endFreq = null, dur = 0.2, type = 'sine', vol = 0.1, delay = 0, bus = 'sfx', filterFreq = null, attack = 0.008 }) {
    if (!this._can(bus)) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + Math.max(0.004, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    let node = osc;
    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(bus === 'music' ? this.musicBus : this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.04);
  }

  _noise({ dur = 0.2, vol = 0.1, delay = 0, type = 'bandpass', freq = 800, endFreq = null, q = 0.9, bus = 'sfx', attack = 0.008 }) {
    if (!this._can(bus)) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, start);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + Math.max(0.004, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus === 'music' ? this.musicBus : this.sfxBus);
    src.start(start, Math.random() * 0.4, dur + 0.05);
  }

  // ------------------------------------------------------------- public SFX

  click() {
    this._tone({ freq: 620, endFreq: 360, dur: 0.07, type: 'triangle', vol: 0.09 });
    this._noise({ dur: 0.035, vol: 0.035, type: 'highpass', freq: 2400 });
  }

  hover() {
    this._tone({ freq: 980, endFreq: 860, dur: 0.035, type: 'sine', vol: 0.022 });
  }

  sonar() {
    this._tone({ freq: 980, endFreq: 480, dur: 0.65, type: 'sine', vol: 0.2 });
    this._tone({ freq: 650, endFreq: 300, dur: 0.55, type: 'sine', vol: 0.07, delay: 0.18 });
    this._noise({ dur: 0.5, vol: 0.035, type: 'bandpass', freq: 2600, endFreq: 900, q: 2.5 });
  }

  ping() {
    this._tone({ freq: 1380, endFreq: 1220, dur: 0.2, type: 'sine', vol: 0.045 });
  }

  salvageStart() {
    this._noise({ dur: 0.14, vol: 0.04, type: 'bandpass', freq: 1300, endFreq: 1900, q: 3 });
    this._tone({ freq: 150, endFreq: 215, dur: 0.18, type: 'sawtooth', vol: 0.035, filterFreq: 800 });
  }

  salvageDone(rarity = 'common') {
    const notes = {
      common: [523.3, 659.3],
      fine: [523.3, 659.3, 784],
      rare: [523.3, 659.3, 784, 1046.5],
      epic: [523.3, 659.3, 784, 1046.5, 1318.5],
      legendary: [392, 523.3, 659.3, 784, 1046.5, 1318.5, 1568]
    }[rarity] || [523.3, 659.3];
    notes.forEach((f, i) => {
      this._tone({ freq: f, dur: 0.34, type: 'triangle', vol: 0.09, delay: i * 0.075 });
      this._tone({ freq: f * 2, dur: 0.2, type: 'sine', vol: 0.025, delay: i * 0.075 });
    });
    this._noise({ dur: 0.08, vol: 0.06, type: 'highpass', freq: 3200, delay: 0.02 });
  }

  legendary() {
    this._noise({ dur: 1.3, vol: 0.035, type: 'bandpass', freq: 1600, endFreq: 4200, q: 1.5, attack: 0.4 });
    [261.6, 392, 523.3, 784, 1046.5].forEach((f, i) => {
      this._tone({ freq: f, dur: 2.1, type: 'sine', vol: 0.055, delay: i * 0.08, attack: 0.35 });
      this._tone({ freq: f * 1.5, dur: 1.7, type: 'triangle', vol: 0.022, delay: 0.15 + i * 0.09, attack: 0.3 });
    });
  }

  deny() {
    this._tone({ freq: 165, endFreq: 120, dur: 0.13, type: 'square', vol: 0.045, filterFreq: 700 });
    this._tone({ freq: 140, endFreq: 105, dur: 0.16, type: 'square', vol: 0.04, delay: 0.11, filterFreq: 650 });
  }

  boost() {
    this._noise({ dur: 0.65, vol: 0.16, type: 'bandpass', freq: 280, endFreq: 1700, q: 0.7, attack: 0.04 });
    this._tone({ freq: 72, endFreq: 148, dur: 0.55, type: 'sawtooth', vol: 0.075, filterFreq: 520 });
  }

  boostEnd() {
    this._noise({ dur: 0.3, vol: 0.05, type: 'lowpass', freq: 900, endFreq: 200 });
  }

  lightToggle(on) {
    this._noise({ dur: 0.05, vol: 0.055, type: 'highpass', freq: on ? 2200 : 1200 });
    this._tone({ freq: on ? 720 : 420, endFreq: on ? 960 : 300, dur: 0.08, type: 'triangle', vol: 0.04 });
  }

  hit() {
    this._tone({ freq: 125, endFreq: 42, dur: 0.42, type: 'sine', vol: 0.42 });
    this._noise({ dur: 0.28, vol: 0.24, type: 'lowpass', freq: 600, endFreq: 120 });
    this._tone({ freq: 74, endFreq: 30, dur: 0.6, type: 'triangle', vol: 0.16, delay: 0.04, filterFreq: 300 });
  }

  collision(damage = 5) {
    const v = Math.min(0.2, 0.06 + damage * 0.009);
    this._noise({ dur: 0.15, vol: v, type: 'lowpass', freq: 800, endFreq: 180 });
    this._tone({ freq: 95, endFreq: 52, dur: 0.18, type: 'triangle', vol: v * 0.8 });
    this._tone({ freq: 420, endFreq: 300, dur: 0.07, type: 'square', vol: 0.025, filterFreq: 1200 });
  }

  creatureAlert(kind = 'sight') {
    this._tone({ freq: 68, endFreq: 49, dur: 0.7, type: 'sawtooth', vol: 0.09, filterFreq: 230, attack: 0.08 });
    this._noise({ dur: 0.65, vol: 0.09, type: 'lowpass', freq: 190, q: 1.4, attack: 0.1 });
    if (kind !== 'sonar') this._tone({ freq: 330, endFreq: 280, dur: 0.16, type: 'triangle', vol: 0.04, delay: 0.05 });
  }

  creatureChase() {
    this._tone({ freq: 104, endFreq: 86, dur: 0.8, type: 'sawtooth', vol: 0.11, filterFreq: 380, attack: 0.05 });
    this._tone({ freq: 156, endFreq: 126, dur: 0.7, type: 'sawtooth', vol: 0.075, delay: 0.22, filterFreq: 460 });
    this._noise({ dur: 0.9, vol: 0.11, type: 'lowpass', freq: 330, endFreq: 170, q: 1.2, attack: 0.1 });
  }

  creatureBite() {
    this._noise({ dur: 0.16, vol: 0.2, type: 'highpass', freq: 900 });
    this._tone({ freq: 190, endFreq: 55, dur: 0.32, type: 'sawtooth', vol: 0.16, filterFreq: 520 });
  }

  creatureLost() {
    this._tone({ freq: 300, endFreq: 170, dur: 0.55, type: 'sine', vol: 0.06 });
    this._noise({ dur: 0.5, vol: 0.04, type: 'lowpass', freq: 400, endFreq: 160 });
  }

  extractRequest() {
    this._tone({ freq: 690, dur: 0.14, type: 'sine', vol: 0.09 });
    this._tone({ freq: 920, dur: 0.18, type: 'sine', vol: 0.085, delay: 0.14 });
  }

  extractStart() {
    this._tone({ freq: 220, endFreq: 520, dur: 1.5, type: 'sawtooth', vol: 0.07, filterFreq: 750, attack: 0.15 });
    this._tone({ freq: 330, endFreq: 780, dur: 1.5, type: 'triangle', vol: 0.055, delay: 0.1, attack: 0.2 });
    this._noise({ dur: 1.6, vol: 0.08, type: 'bandpass', freq: 400, endFreq: 1800, q: 0.8, attack: 0.4 });
  }

  extractDone() {
    [196, 293.7, 392, 587.3].forEach((f, i) => {
      this._tone({ freq: f, dur: 1.5, type: 'triangle', vol: 0.075, delay: i * 0.08, attack: 0.04 });
      this._tone({ freq: f * 2, dur: 1.2, type: 'sine', vol: 0.03, delay: 0.1 + i * 0.08 });
    });
    this._noise({ dur: 0.8, vol: 0.04, type: 'highpass', freq: 2500, attack: 0.3 });
  }

  fail() {
    this._tone({ freq: 190, endFreq: 38, dur: 1.6, type: 'sawtooth', vol: 0.14, filterFreq: 360, attack: 0.02 });
    this._tone({ freq: 75, endFreq: 28, dur: 1.8, type: 'sine', vol: 0.35 });
    this._noise({ dur: 1.5, vol: 0.2, type: 'lowpass', freq: 900, endFreq: 90, q: 1.2 });
  }

  warning(critical = false) {
    const base = critical ? 980 : 760;
    this._tone({ freq: base, dur: critical ? 0.1 : 0.08, type: 'triangle', vol: critical ? 0.09 : 0.055 });
    this._tone({ freq: base * 0.75, dur: 0.1, type: 'triangle', vol: critical ? 0.08 : 0.045, delay: critical ? 0.14 : 0.19 });
    if (critical) this._tone({ freq: base, dur: 0.1, type: 'triangle', vol: 0.09, delay: 0.28 });
  }

  upgrade() {
    this._noise({ dur: 0.1, vol: 0.07, type: 'bandpass', freq: 900, q: 4 });
    [392, 523.3, 659.3, 784].forEach((f, i) => this._tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.085, delay: 0.09 + i * 0.065 }));
    this._noise({ dur: 0.12, vol: 0.06, type: 'bandpass', freq: 1400, q: 4, delay: 0.32 });
  }

  coins() {
    this._tone({ freq: 1560, dur: 0.12, type: 'triangle', vol: 0.055 });
    this._tone({ freq: 2080, dur: 0.16, type: 'sine', vol: 0.04, delay: 0.06 });
  }

  fanfare() {
    [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => {
      this._tone({ freq: f, dur: 0.9, type: 'triangle', vol: 0.085, delay: i * 0.11 });
      this._tone({ freq: f / 2, dur: 1.1, type: 'sine', vol: 0.05, delay: i * 0.11 });
    });
    this._noise({ dur: 0.9, vol: 0.04, type: 'highpass', freq: 2800, delay: 0.3, attack: 0.3 });
  }

  toolUse(kind = 'oxygen_canister') {
    if (kind === 'oxygen_canister') {
      this._noise({ dur: 0.35, vol: 0.11, type: 'highpass', freq: 1800, endFreq: 900, q: 0.8, attack: 0.02 });
      this._tone({ freq: 420, endFreq: 640, dur: 0.32, type: 'sine', vol: 0.07 });
      this._tone({ freq: 840, dur: 0.2, type: 'triangle', vol: 0.035, delay: 0.16 });
    } else if (kind === 'repair_kit') {
      for (let i = 0; i < 3; i++) this._noise({ dur: 0.07, vol: 0.08, type: 'bandpass', freq: 1300 + i * 120, q: 4, delay: i * 0.085 });
      [392, 523.3, 659.3].forEach((f, i) => this._tone({ freq: f, dur: 0.24, type: 'triangle', vol: 0.075, delay: 0.27 + i * 0.055 }));
    } else {
      this._tone({ freq: 880, endFreq: 660, dur: 0.35, type: 'sine', vol: 0.13 });
      this._tone({ freq: 1320, endFreq: 990, dur: 0.3, type: 'sine', vol: 0.07, delay: 0.16 });
      this._tone({ freq: 660, endFreq: 495, dur: 0.4, type: 'sine', vol: 0.05, delay: 0.32 });
    }
  }

  resupply() {
    [392, 523.3, 659.3, 784].forEach((f, i) => this._tone({ freq: f, dur: 0.42, type: 'triangle', vol: 0.08, delay: i * 0.075 }));
    this._noise({ dur: 0.45, vol: 0.06, type: 'bandpass', freq: 700, endFreq: 1500, q: 1.4, attack: 0.08 });
    this._tone({ freq: 261.6, dur: 0.7, type: 'sine', vol: 0.06, attack: 0.05 });
  }

  jellyCharge() {
    this._tone({ freq: 180, endFreq: 520, dur: 0.85, type: 'sawtooth', vol: 0.07, filterFreq: 900, attack: 0.25 });
    this._tone({ freq: 1360, endFreq: 1980, dur: 0.8, type: 'sine', vol: 0.04, attack: 0.3 });
    this._noise({ dur: 0.85, vol: 0.035, type: 'bandpass', freq: 2400, endFreq: 3600, q: 3, attack: 0.35 });
  }

  jellyShock() {
    this._noise({ dur: 0.22, vol: 0.22, type: 'highpass', freq: 1200 });
    this._tone({ freq: 140, endFreq: 60, dur: 0.35, type: 'sawtooth', vol: 0.14, filterFreq: 520 });
    this._tone({ freq: 1760, endFreq: 880, dur: 0.18, type: 'square', vol: 0.05 });
    this._noise({ dur: 0.4, vol: 0.07, type: 'bandpass', freq: 3000, endFreq: 800, q: 2, delay: 0.06 });
  }
}
