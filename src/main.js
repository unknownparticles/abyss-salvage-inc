// ABYSS SALVAGE INC. — application controller: menus, HUD, input, flow, settlement.
import { ECONOMY, GUIDED_SEED, SUB_BASE, clamp, dist, formatMoney } from './core/config.js';
import { ITEMS, ITEM_IDS, itemName, rarityLabel } from './core/items.js';
import {
  UPGRADE_KEYS,
  UPGRADES,
  currentUpgradeValue,
  nextUpgradeValue,
  upgradeCost,
  upgradeLevel,
  buyUpgrade,
  canBuyUpgrade,
  getSubStats,
  payDebt
} from './core/upgrades.js';
import { SaveManager } from './core/save.js';
import { randomSeed } from './core/rng.js';
import { t, setLanguage, getLanguage, i18n } from './core/i18n.js';
import { BIOMES, BIOME_IDS, getBiome, isBiomeId } from './core/biomes.js';
import { TOOLS, TOOL_IDS, TOOL_MAX, SUPPLY, buyTool, canBuyTool, sanitizeTools } from './core/tools.js';
import { AudioEngine } from './core/audio.js';
import { generateMap, zoneForPoint } from './game/mapgen.js';
import { DiveSim } from './game/dive.js';
import { DiveRenderer } from './game/renderer.js';
import { MenuSceneRenderer } from './ui/menuScene.js';
import { uiIcon, itemIconSvg } from './ui/icons.js';

const $ = (id) => document.getElementById(id);

function setText(el, text) {
  if (!el) return;
  const value = String(text);
  if (el._lastText !== value) {
    el._lastText = value;
    el.textContent = value;
  }
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const HELP_ROWS = ['move', 'aim', 'salvage', 'sonar', 'boost', 'light', 'extract', 'pause'];
const SETTING_TOGGLES = ['sfx', 'music', 'screenShake', 'cinematicFx'];

class GameApp {
  constructor() {
    this.state = 'boot'; // boot | menu | dive | paused | result
    this.saveManager = new SaveManager();
    this.save = null;
    this.audio = null;
    this.menuRenderer = null;
    this.renderer = null;
    this.sim = null;
    this.currentDiveNumber = 1;

    this.finishing = false;
    this.resultDelay = 0;
    this.pendingResult = null;
    this.resultSettled = true;
    this._bankedLast = false;

    this.modalOpen = false;
    this.modalType = null;
    this.resetArmed = false;
    this._resetArmTimer = 0;

    this.keys = new Set();
    this.joy = { active: false, pointerId: null, x: 0, y: 0, cx: 0, cy: 0 };
    this.mouse = { inside: false, pointerType: 'mouse', clientX: 0, clientY: 0, cssX: 0, cssY: 0, worldX: 0, worldY: 0 };
    this.touchMode = false;

    this.introRemaining = 0;
    this._introHidden = true;
    this.timedAlert = null;
    this.tutorial = null;
    this._cargoSig = '';
    this._bumpCargo = false;
    this._confirmAbandon = false;
    this._abandonTimer = 0;
    this._storageWarnShown = false;
    this._lastClock = '';
    this._countRafs = [];
    this._loop = this._loop.bind(this);
    this.lastNow = 0;
    this.ui = {};
  }

  // ===================================================================== boot

  init() {
    this.cacheUi();
    this.save = this.saveManager.load();
    this.storageOk = Boolean(this.saveManager.storage);
    setLanguage(this.save.settings.language);

    this.fillIcons();
    this.audio = new AudioEngine(this.save.settings);
    this.audio.setScene('menu');
    this.menuRenderer = new MenuSceneRenderer(this.ui.menuCanvas);
    this.renderer = new DiveRenderer(this.ui.diveCanvas);
    this.touchMode = this.detectTouch();
    if (this.touchMode) document.body.classList.add('touch-mode');
    this.renderer.touchMode = this.touchMode;

    this.bindEvents();
    this.applyStaticTranslations();
    this.applySettings();
    this.refreshMenu();
    this.updateOrientation();

    this.state = 'menu';
    this.setScreen('menu');
    if (this.ui.boot) {
      this.ui.bootStatus.textContent = t('boot.ready');
      this.ui.boot.classList.add('is-hiding');
      setTimeout(() => {
        if (this.ui.boot && this.ui.boot.parentNode) this.ui.boot.remove();
        this.ui.boot = null;
      }, 800);
    }
    if (!this.storageOk) {
      setTimeout(() => this.toast(t('toast.storageWarning'), 'warn'), 800);
    }
    this.installDebugApi();
    this.lastNow = performance.now();
    requestAnimationFrame(this._loop);
  }

  cacheUi() {
    const u = this.ui;
    u.app = $('app');
    u.boot = $('boot-screen');
    u.bootStatus = $('boot-status');
    u.menuCanvas = $('menu-canvas');
    u.diveCanvas = $('dive-canvas');
    u.screenMenu = $('screen-menu');
    u.screenDive = $('screen-dive');

    u.menuClock = $('menu-clock');
    u.menuCash = $('menu-cash');
    u.menuDebtLabel = $('menu-debt-label');
    u.menuDebtBar = $('menu-debt-bar');
    u.menuDebtNote = $('menu-debt-note');
    u.menuDebtGoal = document.querySelector('.ledger-main-label small');
    u.menuRuns = $('menu-runs');
    u.menuBest = $('menu-best');
    u.menuDiscovered = $('menu-discovered');
    u.menuUpgradesSummary = $('menu-upgrades-summary');
    u.menuSectorName = $('menu-sector-name');
    u.menuSectorNote = $('menu-sector-note');
    u.biomeOptions = $('biome-options');
    u.btnStart = $('btn-start');
    u.btnStartTitle = $('btn-start-title');
    u.btnStartSub = $('btn-start-sub');
    u.btnUpgrades = $('btn-upgrades');
    u.btnCompendium = $('btn-compendium');
    u.btnSettings = $('btn-settings');
    u.btnHelp = $('btn-help');

    u.diveUi = $('dive-ui');
    u.diveIntro = $('dive-intro');
    u.introKicker = $('intro-kicker');
    u.introTitle = $('intro-title');
    u.introObjective = $('intro-objective');
    u.introBoot = $('intro-boot');
    u.hudVitals = $('hud-vitals');
    u.vitalO2 = $('vital-o2');
    u.vitalHull = $('vital-hull');
    u.hudO2Val = $('hud-o2-val');
    u.hudO2Bar = $('hud-o2-bar');
    u.hudHullVal = $('hud-hull-val');
    u.hudHullBar = $('hud-hull-bar');
    u.navCompass = document.querySelector('.nav-compass');
    u.navArrow = $('hud-nav-arrow');
    u.hudZone = $('hud-zone');
    u.hudExtractDist = $('hud-extract-dist');
    u.hudTime = $('hud-time');
    u.hudCargoValue = $('hud-cargo-value');
    u.hudCargoUsed = $('hud-cargo-used');
    u.hudCargoSlots = $('hud-cargo-slots');
    u.hudAlert = $('hud-alert');
    u.hudAlertTitle = $('hud-alert-title');
    u.hudAlertSub = $('hud-alert-sub');
    u.tutorialPanel = $('tutorial-panel');
    u.hudPrompt = $('hud-prompt');
    u.hudPromptKey = $('hud-prompt-key');
    u.hudPromptText = $('hud-prompt-text');
    u.actSalvage = $('act-salvage');
    u.actSonar = $('act-sonar');
    u.actBoost = $('act-boost');
    u.actLight = $('act-light');
    u.actReturn = $('act-return');
    u.actReturnLabel = $('act-return-label');
    u.actLightState = $('act-light-state');
    u.toolBelt = $('tool-belt');
    u.toolSupply = $('tool-supply');
    u.toolOxygen = $('tool-oxygen');
    u.toolRepair = $('tool-repair');
    u.toolDecoy = $('tool-decoy');
    u.toolOxygenLabel = $('tool-oxygen-label');
    u.toolRepairLabel = $('tool-repair-label');
    u.toolDecoyLabel = $('tool-decoy-label');
    u.toolOxygenCount = $('tool-oxygen-count');
    u.toolRepairCount = $('tool-repair-count');
    u.toolDecoyCount = $('tool-decoy-count');
    u.cdSalvage = $('cd-salvage');
    u.cdSonar = $('cd-sonar');
    u.cdBoost = $('cd-boost');
    u.joystick = $('joystick');
    u.joyKnob = $('joy-knob');
    u.extractProgress = $('extract-progress');
    u.extractProgressBar = $('extract-progress-bar');
    u.rotateHint = $('rotate-hint');

    u.pauseOverlay = $('pause-overlay');
    u.btnResume = $('btn-resume');
    u.btnRestartDive = $('btn-restart-dive');
    u.btnPauseSettings = $('btn-pause-settings');
    u.btnAbandon = $('btn-abandon');
    u.btnAbandonLabel = $('btn-abandon-label');
    u.pauseTime = $('pause-time');
    u.pauseValue = $('pause-value');
    u.pauseCargo = $('pause-cargo');

    u.resultOverlay = $('result-overlay');
    u.modal = $('modal');
    u.modalContent = $('modal-content');
    u.toastStack = $('toast-stack');
  }

  fillIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      const name = el.dataset.icon;
      if (name) el.innerHTML = uiIcon(name);
    });
  }

  detectTouch() {
    try {
      return window.matchMedia('(pointer: coarse)').matches;
    } catch {
      return false;
    }
  }

  enableTouchMode() {
    if (this.touchMode) return;
    this.touchMode = true;
    document.body.classList.add('touch-mode');
    if (this.renderer) this.renderer.touchMode = true;
    this.mouse.inside = false;
    this.updateOrientation();
  }

  updateOrientation() {
    document.body.classList.toggle('is-portrait', window.innerHeight > window.innerWidth);
  }

  // ================================================================ settings / i18n

  applyStaticTranslations() {
    const lang = getLanguage();
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = lang === 'en' ? 'ABYSS SALVAGE INC. · Deep-Sea Salvage Roguelite' : 'ABYSS SALVAGE INC. · 深渊打捞局';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (key && i18n[lang][key] !== undefined) el.textContent = t(key);
    });
  }

  clearTextCache() {
    const root = this.ui.app || document.body;
    if (root._lastText !== undefined) root._lastText = undefined;
    root.querySelectorAll('*').forEach((el) => {
      if (el._lastText !== undefined) el._lastText = undefined;
    });
  }

  applySettings() {
    if (this.audio) this.audio.applySettings(this.save.settings);
    const cinematic = this.save.settings.cinematicFx !== false;
    if (this.renderer) {
      this.renderer.shakeEnabled = Boolean(this.save.settings.screenShake);
      this.renderer.touchMode = this.touchMode;
      this.renderer.cinematicFx = cinematic;
    }
    if (this.menuRenderer) this.menuRenderer.cinematicFx = cinematic;
  }

  persist() {
    const ok = this.saveManager.save(this.save);
    if (!ok && !this._storageWarnShown) {
      this._storageWarnShown = true;
      this.toast(t('toast.storageWarning'), 'warn');
    }
    return ok;
  }

  onLanguageChanged() {
    this.applyStaticTranslations();
    this.clearTextCache();
    this._cargoSig = '';
    if (this.tutorial) this.tutorial.sig = '';
    this.refreshMenu();
    if (this.state === 'paused') this.setAbandonConfirm(false);
    if (this.state === 'result' && this.pendingResult) {
      this.renderResult();
    } else if (this.sim) {
      this.updateHud();
    }
    if (this.modalOpen) this.rerenderModal();
  }

  setLanguagePreference(lang) {
    const next = lang === 'en' ? 'en' : 'zh';
    if (this.save.settings.language === next) return;
    this.save.settings.language = next;
    setLanguage(next);
    this.persist();
    this.onLanguageChanged();
  }

  toggleSetting(key) {
    if (!SETTING_TOGGLES.includes(key)) return;
    this.save.settings[key] = !this.save.settings[key];
    this.applySettings();
    this.persist();
    if (key === 'sfx' || key === 'music') this.audio.click();
    else this.audio.click();
    this.rerenderModal();
  }

  // ==================================================================== events

  bindEvents() {
    const u = this.ui;

    window.addEventListener('pointerdown', () => this.audio.init(), true);
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 150));
    window.addEventListener('pointermove', (e) => {
      if (this.state === 'menu' && this.menuRenderer) {
        this.menuRenderer.setParallax((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2, (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2);
      }
    });
    document.addEventListener('mouseleave', () => {
      if (this.menuRenderer) this.menuRenderer.setParallax(0, 0);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetJoystick();
      if (this.state === 'dive' && !this.finishing && !this.modalOpen) this.pauseGame(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.resetJoystick();
        if (this.state === 'dive' && !this.finishing && !this.modalOpen) this.pauseGame(true);
      }
    });
    const finishOnLeave = () => this.autoFinalizeOnUnload();
    window.addEventListener('pagehide', finishOnLeave);
    window.addEventListener('beforeunload', finishOnLeave);

    // Main menu.
    u.btnStart.addEventListener('click', () => {
      this.audio.init();
      this.audio.click();
      if (this.state === 'menu') this.startDive();
    });
    u.btnUpgrades.addEventListener('click', () => {
      this.audio.init();
      this.audio.click();
      this.openUpgrades();
    });
    u.btnCompendium.addEventListener('click', () => {
      this.audio.init();
      this.audio.click();
      this.openArchive();
    });
    u.btnSettings.addEventListener('click', () => {
      this.audio.init();
      this.audio.click();
      this.openSettings();
    });
    u.btnHelp.addEventListener('click', () => {
      this.audio.init();
      this.audio.click();
      this.openHelp();
    });
    u.biomeOptions.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="pick-biome"]');
      if (btn) this.onPickBiome(btn.dataset.biome);
    });

    // Dive action buttons.
    u.actSalvage.addEventListener('click', () => this.diveAction('salvage'));
    u.actSonar.addEventListener('click', () => this.diveAction('sonar'));
    u.actBoost.addEventListener('click', () => this.diveAction('boost'));
    u.actLight.addEventListener('click', () => this.diveAction('light'));
    u.actReturn.addEventListener('click', () => this.diveAction('return'));

    // Tool belt & contextual resupply.
    u.toolSupply.addEventListener('click', () => this.diveAction('supply'));
    u.toolOxygen.addEventListener('click', () => this.diveAction('tool', 'oxygen_canister'));
    u.toolRepair.addEventListener('click', () => this.diveAction('tool', 'repair_kit'));
    u.toolDecoy.addEventListener('click', () => this.diveAction('tool', 'decoy_beacon'));

    // Pause overlay.
    u.btnResume.addEventListener('click', () => {
      this.audio.click();
      this.resumeGame();
    });
    u.btnRestartDive.addEventListener('click', () => {
      this.audio.click();
      this.restartDive();
    });
    u.btnPauseSettings.addEventListener('click', () => {
      this.audio.click();
      this.openSettings();
    });
    u.btnAbandon.addEventListener('click', () => this.onAbandonClick());

    // Result overlay (content is rendered dynamically).
    u.resultOverlay.addEventListener('click', (e) => this.onResultClick(e));

    // Tutorial skip.
    u.tutorialPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="skip-tutorial"]');
      if (!btn || !this.tutorial) return;
      e.stopPropagation();
      this.audio.click();
      this.tutorial.dismissed = true;
      this.tutorial.hidden = true;
      this.tutorial.sig = '';
    });

    // Modal (event delegation).
    u.modal.addEventListener('click', (e) => {
      if (e.target === u.modal) {
        this.closeModal();
        return;
      }
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'close-modal') {
        this.audio.click();
        this.closeModal();
      } else if (action === 'buy-upgrade') {
        this.purchaseUpgrade(btn.dataset.upgrade);
      } else if (action === 'pay-debt') {
        this.payDebtAction(btn.dataset.amount);
      } else if (action === 'buy-tool') {
        this.purchaseTool(btn.dataset.tool);
      } else if (action === 'set-lang') {
        this.audio.click();
        this.setLanguagePreference(btn.dataset.lang);
      } else if (action === 'toggle-setting') {
        this.toggleSetting(btn.dataset.key);
      } else if (action === 'reset-save') {
        this.resetSaveFlow();
      }
    });

    this.bindCanvas();
    this.bindJoystick();
  }

  bindCanvas() {
    const c = this.ui.diveCanvas;
    c.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouse.inside = true;
      this.mouse.pointerType = e.pointerType || 'mouse';
      this.mouse.clientX = e.clientX;
      this.mouse.clientY = e.clientY;
      this.updateMouseWorld();
    });
    c.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouse.inside = true;
      this.mouse.pointerType = e.pointerType || 'mouse';
      this.mouse.clientX = e.clientX;
      this.mouse.clientY = e.clientY;
      this.updateMouseWorld();
    });
    c.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') this.mouse.inside = false;
    });
    c.addEventListener('pointerdown', (e) => this.onCanvasPointerDown(e));
    c.addEventListener('contextmenu', (e) => {
      if (this.state === 'dive') e.preventDefault();
    });
  }

  bindJoystick() {
    const j = this.ui.joystick;
    const knob = this.ui.joyKnob;
    const move = (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.pointerId) return;
      let dx = e.clientX - this.joy.cx;
      let dy = e.clientY - this.joy.cy;
      const len = Math.hypot(dx, dy);
      const max = 42;
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      if (Math.hypot(dx, dy) < 5) {
        this.joy.x = 0;
        this.joy.y = 0;
      } else {
        this.joy.x = dx / max;
        this.joy.y = dy / max;
      }
    };
    j.addEventListener('pointerdown', (e) => {
      if (this.state !== 'dive' || this.finishing) return;
      this.audio.init();
      this.enableTouchMode();
      e.preventDefault();
      const r = j.getBoundingClientRect();
      this.joy.active = true;
      this.joy.pointerId = e.pointerId;
      this.joy.cx = r.left + r.width / 2;
      this.joy.cy = r.top + r.height / 2;
      try {
        j.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      move(e);
    });
    j.addEventListener('pointermove', (e) => {
      if (this.joy.active && e.pointerId === this.joy.pointerId) {
        e.preventDefault();
        move(e);
      }
    });
    const end = (e) => {
      if (!this.joy.active) return;
      if (e.pointerId === undefined || e.pointerId === this.joy.pointerId) this.resetJoystick();
    };
    j.addEventListener('pointerup', end);
    j.addEventListener('pointercancel', end);
    j.addEventListener('lostpointercapture', end);
  }

  resetJoystick() {
    this.joy.active = false;
    this.joy.pointerId = null;
    this.joy.x = 0;
    this.joy.y = 0;
    if (this.ui.joyKnob) this.ui.joyKnob.style.transform = 'translate(0px, 0px)';
  }

  onResize() {
    if (this.menuRenderer) this.menuRenderer.resize();
    if (this.renderer && this.renderer.map) this.renderer.resize();
    this.updateOrientation();
  }

  // ================================================================= keyboard

  onKeyDown(e) {
    if (this.state === 'boot') return;
    this.audio.init();
    const tag = e.target && e.target.tagName ? e.target.tagName : '';
    if (['SELECT', 'INPUT', 'TEXTAREA'].includes(tag)) {
      if (e.code === 'Escape' && e.target.blur) e.target.blur();
      return;
    }

    if (e.code === 'Escape') {
      if (e.repeat) return;
      if (this.modalOpen) {
        e.preventDefault();
        this.closeModal();
      } else if (this.state === 'dive' && !this.finishing) {
        e.preventDefault();
        this.pauseGame();
      } else if (this.state === 'paused') {
        e.preventDefault();
        this.resumeGame();
      }
      return;
    }
    if (this.modalOpen) return;

    if (this.state === 'menu') {
      const onControl = tag === 'BUTTON' || tag === 'A';
      if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && !onControl) {
        e.preventDefault();
        this.startDive();
      }
      return;
    }
    if (this.state !== 'dive' || this.finishing || !this.sim) return;
    // Let focused buttons handle their own Space/Enter activation.
    if (tag === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) return;

    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyG', 'Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'KeyP') {
      if (!e.repeat) this.pauseGame();
      return;
    }
    this.keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'KeyE') {
      this.diveAction('sonar');
    } else if (e.code === 'Space') {
      this.diveAction('boost');
    } else if (e.code === 'KeyF') {
      this.diveAction('light');
    } else if (e.code === 'KeyR') {
      this.diveAction('return');
    } else if (e.code === 'KeyG') {
      this.diveAction('supply');
    } else if (e.code === 'Digit1') {
      this.diveAction('tool', 'oxygen_canister');
    } else if (e.code === 'Digit2') {
      this.diveAction('tool', 'repair_kit');
    } else if (e.code === 'Digit3') {
      this.diveAction('tool', 'decoy_beacon');
    }
  }

  diveAction(action, arg = null) {
    if (!this.sim || this.state !== 'dive' || this.finishing) return;
    this.audio.init();
    const sim = this.sim;
    let res = null;
    if (action === 'salvage') {
      res = sim.trySalvage();
      if (res && res.reason === 'no_target') {
        this.audio.deny();
        this.showTimedAlert('alert.noTarget', null, 'info', 1.6);
      }
    } else if (action === 'sonar') {
      res = sim.fireSonar();
      if (!res.ok && res.reason === 'cooldown') {
        /* silent: button already shows cooldown */
      }
    } else if (action === 'boost') {
      res = sim.requestBoost();
    } else if (action === 'light') {
      sim.toggleLight();
    } else if (action === 'return') {
      res = sim.requestExtract();
    } else if (action === 'tool' && arg) {
      res = sim.useTool(arg);
    } else if (action === 'supply') {
      res = sim.useSupplyStation();
    }
    this.handleEvents(sim.drainEvents());
  }

  onCanvasPointerDown(e) {
    if (this.state !== 'dive' || this.finishing || !this.sim) return;
    this.audio.init();
    if (e.pointerType === 'touch') {
      this.enableTouchMode();
      this.mouse.inside = false;
    } else if (e.pointerType === 'mouse' && e.button !== 0) {
      return;
    }
    if (e.cancelable) e.preventDefault();
    const rect = this.ui.diveCanvas.getBoundingClientRect();
    const w = this.renderer.screenToWorld(e.clientX, e.clientY, rect);
    this.sim.trySalvage(w.x, w.y);
    this.handleEvents(this.sim.drainEvents());
  }

  updateMouseWorld() {
    if (!this.sim || !this.mouse.inside) return;
    const rect = this.ui.diveCanvas.getBoundingClientRect();
    this.mouse.cssX = this.mouse.clientX - rect.left;
    this.mouse.cssY = this.mouse.clientY - rect.top;
    const w = this.renderer.screenToWorld(this.mouse.clientX, this.mouse.clientY, rect);
    this.mouse.worldX = w.x;
    this.mouse.worldY = w.y;
  }

  readDiveInput() {
    let mx = 0;
    let my = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (this.joy.active) {
      mx += this.joy.x;
      my += this.joy.y;
    }
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const aim = this.mouse.inside && this.mouse.pointerType === 'mouse' ? { x: this.mouse.worldX, y: this.mouse.worldY } : null;
    return { moveX: mx, moveY: my, aim };
  }

  // ================================================================ menu / flow

  setScreen(name) {
    const menu = name === 'menu';
    this.ui.screenMenu.classList.toggle('active', menu);
    this.ui.screenDive.classList.toggle('active', !menu);
    this.ui.app.dataset.screen = name;
  }

  onPickBiome(id) {
    if (this.state !== 'menu' || !isBiomeId(id)) return;
    this.audio.init();
    if (!this.save.firstRunDone && id !== 'sulfur_rift') {
      this.audio.deny();
      this.toast(t('biome.lockedHint'), 'warn');
      return;
    }
    if (this.save.selectedBiome === id) return;
    this.audio.click();
    this.save.selectedBiome = id;
    this.persist();
    this.refreshMenu();
    this.toast(`${t(`biome.${id}`)} · ${t(`biome.${id}Tag`)}`, 'good', 1900);
  }

  refreshMenu() {
    if (!this.save) return;
    const s = this.save;
    const u = this.ui;
    const displayBiome = getBiome(s.firstRunDone ? s.selectedBiome : 'sulfur_rift');
    setText(u.menuSectorName, t(`biome.${displayBiome.id}`));
    setText(u.menuSectorNote, t(`biome.${displayBiome.id}Tag`));
    if (u.biomeOptions) {
      u.biomeOptions.querySelectorAll('.biome-chip').forEach((btn) => {
        const id = btn.dataset.biome;
        const locked = !s.firstRunDone && id !== 'sulfur_rift';
        const active = displayBiome.id === id;
        btn.disabled = locked;
        btn.classList.toggle('is-active', active);
        btn.classList.toggle('is-locked', locked);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.title = locked ? t('biome.lockedHint') : '';
      });
    }
    setText(u.menuCash, `¥${formatMoney(s.cash)}`);
    setText(u.menuDebtLabel, s.debt > 0 ? `¥${formatMoney(s.debt)}` : t('menu.debtCleared'));
    const paid = clamp((ECONOMY.startingDebt - s.debt) / ECONOMY.startingDebt, 0, 1);
    u.menuDebtBar.style.width = `${(paid * 100).toFixed(1)}%`;
    setText(u.menuDebtNote, s.debt > 0 ? t('menu.debtAhead', { amount: formatMoney(s.debt) }) : t('menu.debtGoalDone'));
    setText(u.menuDebtGoal, s.debt > 0 ? t('menu.debtGoal') : t('menu.debtGoalDone'));
    setText(u.menuRuns, s.runsCompleted);
    setText(u.menuBest, `¥${formatMoney(s.bestHaul)}`);
    setText(u.menuDiscovered, `${s.discoveredItems.length}/${ITEM_IDS.length}`);
    setText(
      u.menuUpgradesSummary,
      t('menu.upgradesSummary', { oxygen: s.upgrades.oxygen, sonar: s.upgrades.sonar, arm: s.upgrades.arm })
    );
    setText(u.btnStartTitle, s.firstRunDone ? t('menu.startAgain') : t('menu.start'));
    setText(u.btnStartSub, s.firstRunDone ? t('menu.startSubAgain') : t('menu.startSubFirst'));
  }

  updateClock(now) {
    const d = new Date(now);
    const str = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
    if (str !== this._lastClock) {
      this._lastClock = str;
      setText(this.ui.menuClock, str);
    }
  }

  startDive(options = {}) {
    this.audio.init();
    this.audio.setScene('dive');
    this.audio.setTension(0);
    this.closeModal();
    this.hidePause(true);
    this.hideResult();

    const firstRun = !this.save.firstRunDone;
    let biomeId = options.biome ? getBiome(options.biome).id : getBiome(this.save.selectedBiome).id;
    const guided = options.guided !== undefined ? Boolean(options.guided) : firstRun;
    if (firstRun && options.biome === undefined) biomeId = 'sulfur_rift';
    const seed = options.seed !== undefined ? options.seed : guided ? GUIDED_SEED : randomSeed();
    const legendaryGuaranteed = guided || this.save.legendaryPity >= ECONOMY.legendaryPityLimit;
    const map = generateMap(seed, { biome: biomeId, guided, legendaryGuaranteed });
    const stats = getSubStats(this.save.upgrades);
    this.sim = new DiveSim(map, stats, { tools: this.save.tools, cinematic: this.save.settings.cinematicFx !== false });
    this.currentDiveBiome = biomeId;

    this.currentDiveNumber = this.save.runsCompleted + 1;
    this.currentDiveGuided = guided;
    this.finishing = false;
    this.resultDelay = 0;
    this.pendingResult = null;
    this.resultSettled = true;
    this._bankedLast = false;
    this.timedAlert = null;
    this._introHidden = false;
    this.introRemaining = 1.45;
    this._confirmAbandon = false;
    this._cargoSig = '';
    this._bumpCargo = false;
    this.keys.clear();
    this.resetJoystick();
    this.mouse.inside = false;
    this.mouse.pointerType = 'mouse';
    this.tutorial = {
      enabled: !this.save.firstRunDone || Boolean(options.forceTutorial),
      moveMet: false,
      sonarMet: false,
      salvageMet: false,
      extractMet: false,
      doneAt: null,
      dismissed: false,
      hidden: false,
      sig: ''
    };

    this.renderer.touchMode = this.touchMode;
    this.renderer.shakeEnabled = Boolean(this.save.settings.screenShake);
    this.renderer.setSim(this.sim);

    this.fillIntro(guided, seed, biomeId);
    this.state = 'dive';
    this.setScreen('dive');
    this.ui.screenDive.classList.remove('result-visible');
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.resultOverlay.classList.add('hidden');
    this.ui.extractProgress.classList.add('hidden');
    this.ui.diveIntro.classList.add('is-visible');

    this.clearTextCache();
    if (this.tutorial.enabled) this.ui.tutorialPanel.classList.remove('hidden');
    else this.ui.tutorialPanel.classList.add('hidden');
    this.updateHud();
  }

  fillIntro(guided, seed, biomeId = 'sulfur_rift') {
    setText(this.ui.introKicker, t('intro.dive', { n: this.currentDiveNumber }));
    setText(this.ui.introTitle, guided ? t('intro.guided') : `${t('intro.random', { seed: String(seed).toUpperCase() })} · ${t(`biome.${getBiome(biomeId).id}`)}`);
    setText(this.ui.introObjective, t('intro.objective'));
    setText(this.ui.introBoot, t('intro.boot'));
  }

  pauseGame() {
    if (this.state !== 'dive' || !this.sim || this.finishing) return;
    this.state = 'paused';
    this.keys.clear();
    this.resetJoystick();
    this.setAbandonConfirm(false);
    this.audio.setTension(0);
    setText(this.ui.pauseTime, formatTime(this.sim.time));
    setText(this.ui.pauseValue, `¥${formatMoney(this.sim.sub.cargoValue)}`);
    setText(this.ui.pauseCargo, `${this.sim.sub.cargoUsed} / ${this.sim.shipStats.cargoCapacity}`);
    this.ui.pauseOverlay.classList.remove('hidden');
  }

  hidePause(silent = false) {
    if (!silent) this.audio.click();
    this.ui.pauseOverlay.classList.add('hidden');
    this.setAbandonConfirm(false);
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.ui.pauseOverlay.classList.add('hidden');
    this.setAbandonConfirm(false);
    this.keys.clear();
    this.resetJoystick();
    this.lastNow = performance.now();
    this.state = 'dive';
    this.audio.setScene('dive');
  }

  restartDive() {
    if (!this.sim) return;
    const guided = Boolean(this.sim.map.guided);
    const seed = this.sim.map.seed;
    const biome = this.sim.map.biome || 'sulfur_rift';
    this.audio.click();
    this.startDive({ guided, seed, biome });
  }

  setAbandonConfirm(confirm) {
    this._confirmAbandon = Boolean(confirm);
    if (this.ui.btnAbandonLabel) setText(this.ui.btnAbandonLabel, this._confirmAbandon ? t('pause.abandonConfirm') : t('pause.abandon'));
    this.ui.btnAbandon.classList.toggle('is-confirming', this._confirmAbandon);
    if (this._abandonTimer) {
      clearTimeout(this._abandonTimer);
      this._abandonTimer = 0;
    }
    if (this._confirmAbandon) {
      this._abandonTimer = setTimeout(() => {
        this._abandonTimer = 0;
        if (this.state === 'paused' && this._confirmAbandon) this.setAbandonConfirm(false);
      }, 4200);
    }
  }

  onAbandonClick() {
    if (this.state !== 'paused') return;
    this.audio.click();
    if (!this._confirmAbandon) {
      this.setAbandonConfirm(true);
      return;
    }
    this.setAbandonConfirm(false);
    this.abandonToMenu();
  }

  abandonToMenu() {
    this.sim = null;
    this.pendingResult = null;
    this.resultSettled = true;
    this.finishing = false;
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.resultOverlay.classList.add('hidden');
    this.ui.resultOverlay.innerHTML = '';
    this.ui.extractProgress.classList.add('hidden');
    this.ui.screenDive.classList.remove('result-visible');
    this.state = 'menu';
    this.setScreen('menu');
    this.audio.setScene('menu');
    this.audio.setTension(0);
    this.clearTextCache();
    this.refreshMenu();
    this.toast(t('toast.abandoned'), 'warn');
  }

  // ===================================================================== loop

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000 || 0.016));
    this.lastNow = now;
    this.audio.tick(dt);

    if (this.state === 'menu') {
      this.menuRenderer.render(now);
      this.updateClock(now);
      return;
    }
    if (this.state === 'dive') {
      const sim = this.sim;
      if (!sim) return;
      if (this.introRemaining > 0) {
        this.introRemaining -= dt;
        if (this.introRemaining <= 0 && !this._introHidden) {
          this._introHidden = true;
          this.ui.diveIntro.classList.remove('is-visible');
        }
      }
      if (this.finishing) {
        sim.update(dt, {});
        this.renderer.updateCamera(dt, sim);
        this.resultDelay -= dt;
      } else {
        this.updateMouseWorld();
        const input = this.readDiveInput();
        sim.update(dt, input);
        this.handleEvents(sim.drainEvents());
        if (sim.status !== 'diving' && !this.finishing) this.startFinishing();
        this.renderer.updateCamera(dt, sim);
        if (this.finishing) this.resultDelay -= dt;
      }
      this.updateMouseWorld();
      this.renderer.render(sim, this.mouse);
      this.updateHud();
      this.updateAudioTension();
      if (this.finishing && this.resultDelay <= 0) this.showResult();
      return;
    }
    if (this.state === 'paused') {
      if (this.sim) this.renderer.render(this.sim, this.mouse);
      return;
    }
    if (this.state === 'result') {
      if (this.sim) {
        this.sim.update(dt, {});
        this.renderer.render(this.sim, this.mouse);
      }
    }
  }

  startFinishing() {
    if (this.finishing || !this.sim) return;
    this.finishing = true;
    this.keys.clear();
    this.resetJoystick();
    this.resultDelay = this.sim.status === 'extracted' ? 0.95 : 1.0;
    this.timedAlert = null;
    this.audio.setTension(0);
  }

  updateAudioTension() {
    if (!this.sim || this.state !== 'dive' || this.finishing) {
      this.audio.setTension(0);
      return;
    }
    const sim = this.sim;
    const s = sim.sub;
    const cr = sim.creatures[0];
    let tension = 0.04;
    if (cr) {
      if (cr.state === 'chase') tension = 0.8 + 0.2 * clamp(1 - cr.loseTimer / 5, 0, 1);
      else if (cr.state === 'suspicious') tension = 0.45;
      else if (cr.state === 'search') tension = 0.28;
    }
    if (s.oxygen <= 20 || s.hull <= 15) tension = Math.max(tension, 0.6);
    else if (s.oxygen <= 45 || s.hull <= 35) tension = Math.max(tension, 0.25);
    this.audio.setTension(tension);
  }

  // ============================================================ simulation events

  handleEvents(events) {
    for (const ev of events) this.handleEvent(ev);
  }

  handleEvent(ev) {
    const sim = this.sim;
    if (!sim) return;
    switch (ev.type) {
      case 'sonar':
        this.audio.sonar();
        break;
      case 'item_discovered':
        if (ev.source === 'sonar') this.audio.ping();
        break;
      case 'legendary_appeared':
        this.audio.legendary();
        this.showTimedAlert('alert.legendaryAppeared', 'alert.legendaryAppearedSub', 'legendary', 4.8);
        this.renderer.addShake(3, 0.3);
        break;
      case 'salvage_start':
        this.audio.salvageStart();
        break;
      case 'salvage_done': {
        this.audio.salvageDone(ev.rarity);
        this._bumpCargo = true;
        if (ev.rarity === 'legendary') {
          this.showTimedAlert('alert.legendarySalvaged', 'alert.legendarySalvagedSub', 'legendary', 3.8);
        } else if (ev.rarity === 'rare' || ev.rarity === 'epic') {
          this.toast(t('alert.salvageDone', { name: itemName(ev.itemType, getLanguage()), value: formatMoney(ev.value) }), ev.rarity === 'epic' ? 'legendary' : 'good');
        }
        break;
      }
      case 'salvage_denied':
        this.audio.deny();
        if (ev.reason === 'cargo_full') {
          this.showTimedAlert('alert.cargoFull', null, 'warn', 2.4, { used: sim.sub.cargoUsed, cap: sim.shipStats.cargoCapacity });
        } else if (ev.reason === 'too_far') {
          this.showTimedAlert('alert.salvageTooFar', null, 'info', 1.8);
        }
        break;
      case 'salvage_cancel':
        if (ev.reason === 'out_of_range') this.audio.deny();
        break;
      case 'boost':
        this.audio.boost();
        break;
      case 'boost_denied':
        this.audio.deny();
        break;
      case 'boost_end':
        this.audio.boostEnd();
        break;
      case 'light':
        this.audio.lightToggle(ev.on);
        break;
      case 'collision':
        this.audio.collision(ev.damage);
        this.renderer.addShake(Math.min(11, 2 + ev.damage * 0.7), 0.24);
        break;
      case 'damage':
        if (ev.source === 'creature') {
          this.audio.hit();
          this.renderer.addShake(14, 0.36);
        }
        break;
      case 'creature_alert':
        this.audio.creatureAlert(ev.kind);
        break;
      case 'creature_chase':
        this.audio.creatureChase();
        this.renderer.addShake(5, 0.3);
        break;
      case 'creature_bite':
        this.audio.creatureBite();
        this.renderer.addShake(ev.creatureType === 'warden' ? 22 : 18, 0.5);
        break;
      case 'creature_lost':
        this.audio.creatureLost();
        if (ev.creatureType === 'warden') this.showTimedAlert('alert.wardenLost', 'alert.wardenLostSub', 'info', 3.0);
        else this.showTimedAlert('alert.creatureLost', 'alert.creatureLostSub', 'info', 3.0);
        break;
      case 'tool_used':
        this.audio.toolUse(ev.tool);
        if (ev.tool === 'oxygen_canister') this.showTimedAlert('alert.toolOxygen', 'alert.toolOxygenSub', 'info', 2.4, { amount: ev.amount });
        else if (ev.tool === 'repair_kit') this.showTimedAlert('alert.toolRepair', 'alert.toolRepairSub', 'info', 2.4, { amount: ev.amount });
        else this.showTimedAlert('alert.toolDecoy', 'alert.toolDecoySub', 'legendary', 2.6);
        break;
      case 'tool_denied':
        this.audio.deny();
        if (ev.reason === 'empty') this.showTimedAlert('alert.toolEmpty', null, 'warn', 2.2);
        else if (ev.reason === 'full') this.showTimedAlert('alert.toolFull', null, 'warn', 2.0);
        else if (ev.reason === 'active') this.showTimedAlert('alert.toolActive', null, 'warn', 2.2);
        break;
      case 'supply_used':
        this.audio.resupply();
        this.renderer.addShake(1.5, 0.2);
        this.showTimedAlert('alert.supplyUsed', 'alert.supplyUsedSub', 'info', 3.0, { hull: ev.hull, oxygen: ev.oxygen, decoy: ev.decoy });
        break;
      case 'jelly_charge':
        this.audio.jellyCharge();
        this.showTimedAlert('alert.jellyCharge', 'alert.jellyChargeSub', 'warn', 1.5);
        break;
      case 'jelly_discharge':
        this.audio.jellyShock();
        this.renderer.addShake(8, 0.28);
        if (ev.hit) this.showTimedAlert('alert.jellyShock', null, 'danger', 2.0, { amount: 15 });
        else this.showTimedAlert('alert.jellyShockMiss', null, 'info', 1.5);
        break;
      case 'oxygen_low':
      case 'hull_low':
        this.audio.warning(false);
        break;
      case 'oxygen_critical':
      case 'hull_critical':
        this.audio.warning(true);
        break;
      case 'extract_request':
        this.audio.extractRequest();
        this.showTimedAlert('alert.extractRequest', 'alert.extractRequestSub', 'info', 3.4);
        break;
      case 'extract_start':
        this.audio.extractStart();
        this.timedAlert = null;
        this.renderer.addShake(2.5, 0.25);
        break;
      case 'extracted':
        this.audio.extractDone();
        break;
      case 'fail':
        this.audio.fail();
        this.renderer.addShake(22, 0.65);
        break;
      default:
        break;
    }
  }

  showTimedAlert(titleKey, subKey, tone, duration, vars = {}) {
    this.timedAlert = {
      titleKey,
      subKey,
      tone: tone || 'info',
      vars,
      until: performance.now() + duration * 1000
    };
  }

  // ================================================================ HUD update

  updateHud() {
    const sim = this.sim;
    if (!sim) return;
    const u = this.ui;
    const s = sim.sub;
    const stats = sim.shipStats;
    const cap = stats.cargoCapacity;
    const now = performance.now();
    const touch = this.touchMode;
    const lang = getLanguage();
    const station = sim.getNearbyStation();

    // ---- vitals
    const o2 = s.oxygen;
    const o2Text = o2 >= 10 ? `${Math.ceil(o2)}s` : `${Math.max(0, o2).toFixed(1)}s`;
    setText(u.hudO2Val, o2Text);
    u.hudO2Bar.style.width = `${clamp((o2 / stats.maxOxygen) * 100, 0, 100).toFixed(1)}%`;
    u.vitalO2.classList.toggle('is-critical', o2 <= 20);
    u.vitalO2.classList.toggle('is-low', o2 > 20 && o2 <= 45);
    const hull = s.hull;
    setText(u.hudHullVal, `${Math.ceil(Math.max(0, hull))}`);
    u.hudHullBar.style.width = `${clamp((hull / stats.maxHull) * 100, 0, 100).toFixed(1)}%`;
    u.vitalHull.classList.toggle('is-critical', hull <= 15);
    u.vitalHull.classList.toggle('is-low', hull > 15 && hull <= 35);

    // ---- navigation
    const ex = sim.map.extraction;
    const zone = zoneForPoint(sim.map, s.x, s.y);
    setText(u.hudZone, t(`hud.zone.${zone.type}`));
    setText(u.hudExtractDist, Math.max(0, Math.round(sim.getExtractionDistance() / 8)));
    const arrived = sim.isInExtractionZone();
    u.navCompass.classList.toggle('is-arrived', arrived || sim.extracting);
    const deg = arrived || sim.extracting ? 0 : (Math.atan2(ex.y - s.y, ex.x - s.x) * 180) / Math.PI + 90;
    u.navArrow.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    setText(u.hudTime, formatTime(sim.time));

    // ---- cargo
    setText(u.hudCargoValue, `¥${formatMoney(s.cargoValue)}`);
    setText(u.hudCargoUsed, `${s.cargoUsed} / ${cap}`);
    const baseSig = `${s.cargo.join(',')}|${cap}|${getLanguage()}`;
    if (baseSig !== this._cargoSig || this._bumpCargo) {
      const bumpNow = this._bumpCargo;
      let html = '';
      s.cargo.forEach((id, idx) => {
        const def = ITEMS[id];
        const bump = bumpNow && idx === s.cargo.length - 1 ? ' bump' : '';
        html += `<span class="cargo-slot filled rarity-${def.rarity}${bump}" data-item="${id}" style="grid-column: span ${def.size};" title="${itemName(id, getLanguage())} · ¥${formatMoney(def.value)}">${itemIconSvg(id, 24)}</span>`;
      });
      for (let i = 0; i < cap - s.cargoUsed; i++) html += '<span class="cargo-slot empty"></span>';
      u.hudCargoSlots.innerHTML = html;
      this._cargoSig = baseSig;
      this._bumpCargo = false;
    }

    // ---- tutorial + prompt
    const tutStep = this.updateTutorial(now);
    const reachable = sim.getReachableItem();
    const room = reachable ? s.cargoUsed + reachable.size <= cap : false;
    const cr = sim.creatures[0];
    let pKey = 'E';
    let pText = t('prompt.default');
    let pCls = '';
    if (sim.extracting) {
      pKey = '…';
      pText = t('prompt.extracting');
      pCls = 'is-good';
    } else if (sim.status === 'diving' && cr && cr.state === 'chase') {
      pKey = '!';
      pText = s.lightOn ? t('prompt.chase') : t('prompt.chaseDark');
      pCls = 'is-danger';
    } else if (s.salvaging) {
      pKey = touch ? t('hud.keyArm') : t('hud.keyLeftClick');
      pText = t('prompt.salvaging');
    } else if (reachable) {
      const def = ITEMS[reachable.type];
      if (!room) {
        pKey = touch ? t('hud.keyArm') : t('hud.keyLeftClick');
        pText = t('prompt.cargoFull', { used: s.cargoUsed, cap });
        pCls = 'is-danger';
      } else {
        pKey = touch ? t('hud.keyArm') : t('hud.keyLeftClick');
        pText = t('prompt.salvage', { name: itemName(reachable.type, getLanguage()), value: formatMoney(def.value) });
        pCls = def.rarity === 'legendary' ? 'is-good is-legendary' : 'is-good';
      }
    } else if (tutStep >= 0) {
      const keyList = touch ? ['JOY', 'E', t('hud.keyArm'), 'R'] : ['WASD', 'E', t('hud.keyLeftClick'), 'R'];
      const textKeys = touch
        ? ['tutorial.moveTouch', 'tutorial.sonar', 'tutorial.salvageTouch', 'tutorial.extract']
        : ['tutorial.move', 'tutorial.sonar', 'tutorial.salvage', 'tutorial.extract'];
      pKey = keyList[tutStep];
      pText = t(textKeys[tutStep]);
      pCls = 'is-good';
    } else if (station) {
      pKey = 'G';
      pText = t('prompt.supply');
      pCls = 'is-good';
    } else if (arrived && (s.cargo.length > 0 || sim.extractionRequested)) {
      pKey = 'R';
      pText = t('prompt.extractNear');
      pCls = 'is-good';
    } else if (sim.extractionRequested) {
      pKey = 'R';
      pText = t('prompt.extractRequested');
    } else if (cr && cr.state === 'suspicious') {
      pKey = '?';
      pText = t('prompt.suspicious');
    }
    setText(u.hudPromptKey, pKey);
    setText(u.hudPromptText, pText);
    u.hudPrompt.classList.toggle('is-danger', pCls.includes('is-danger'));
    u.hudPrompt.classList.toggle('is-good', pCls.includes('is-good'));
    u.hudPrompt.classList.toggle('is-legendary', pCls.includes('is-legendary'));

    // ---- alert banner (priority: chase > critical > timed > suspicious > low)
    let alert = null;
    const chase = cr && cr.state === 'chase' && sim.status === 'diving' && !sim.extracting;
    const criticalO2 = o2 <= 20;
    const criticalHull = hull <= 15;
    const lowO2 = o2 <= 45;
    const lowHull = hull <= 35;
    if (chase) {
      const warden = cr.type === 'warden';
      alert = {
        title: t(warden ? 'alert.chaseWarden' : 'alert.chase'),
        sub: s.lightOn ? t(warden ? 'alert.chaseWardenSub' : 'alert.chaseSub') : t('prompt.chaseDark'),
        tone: 'danger'
      };
    } else if (criticalO2 || criticalHull) {
      alert = criticalO2
        ? { title: t('alert.oxygenCritical'), sub: t('alert.oxygenCriticalSub'), tone: 'danger' }
        : { title: t('alert.hullCritical'), sub: t('alert.hullCriticalSub'), tone: 'danger' };
    } else if (this.timedAlert && now < this.timedAlert.until) {
      alert = {
        title: t(this.timedAlert.titleKey, this.timedAlert.vars),
        sub: this.timedAlert.subKey ? t(this.timedAlert.subKey, this.timedAlert.vars) : '',
        tone: this.timedAlert.tone
      };
    } else if (this.timedAlert && now >= this.timedAlert.until) {
      this.timedAlert = null;
    } else if (cr && cr.state === 'suspicious' && sim.status === 'diving' && !sim.extracting) {
      alert = { title: t('alert.suspicious'), sub: t('alert.suspiciousSub'), tone: 'warn' };
    } else if (lowO2 || lowHull) {
      alert = lowO2
        ? { title: t('alert.oxygenLow'), sub: t('alert.oxygenLowSub'), tone: 'warn' }
        : { title: t('alert.hullLow'), sub: t('alert.hullLowSub'), tone: 'warn' };
    }
    u.hudAlert.classList.toggle('is-active', Boolean(alert));
    u.hudAlert.classList.remove('tone-danger', 'tone-warn', 'tone-info', 'tone-legendary');
    if (alert) {
      u.hudAlert.classList.add(`tone-${alert.tone}`);
      setText(u.hudAlertTitle, alert.title);
      setText(u.hudAlertSub, alert.sub);
      u.hudAlertSub.style.display = alert.sub ? 'block' : 'none';
    }

    // ---- action buttons
    u.actSalvage.classList.toggle('is-ready', Boolean(reachable && room && !s.salvaging));
    u.actSalvage.classList.toggle('is-blocked', Boolean(reachable && !room && !s.salvaging));
    u.actSalvage.setAttribute('aria-label', t('hud.salvage'));

    const sonarCd = s.sonarCooldown;
    u.actSonar.classList.toggle('is-cooling', sonarCd > 0);
    u.actSonar.style.setProperty('--cd', clamp(sonarCd / SUB_BASE.sonarCooldown, 0, 1).toFixed(3));
    setText(u.cdSonar, sonarCd > 0.05 ? `${sonarCd.toFixed(1)}s` : '');
    u.cdSonar.classList.toggle('has-text', sonarCd > 0.05);
    u.actSonar.setAttribute('aria-label', t('hud.sonar'));

    const boostCooling = !s.boosting && s.boostCooldown > 0;
    u.actBoost.classList.toggle('is-active', s.boosting);
    u.actBoost.classList.toggle('is-cooling', boostCooling);
    u.actBoost.style.setProperty('--cd', clamp(s.boostCooldown / stats.boostCooldown, 0, 1).toFixed(3));
    setText(u.cdBoost, boostCooling && s.boostCooldown > 0.05 ? `${Math.ceil(s.boostCooldown)}s` : '');
    u.cdBoost.classList.toggle('has-text', boostCooling && s.boostCooldown > 0.05);
    u.actBoost.setAttribute('aria-label', t('hud.boost'));

    u.actLight.classList.toggle('is-off', !s.lightOn);
    setText(u.actLightState, s.lightOn ? t('hud.on') : t('hud.off'));
    u.actLight.setAttribute('aria-label', t('hud.light'));

    const inZone = arrived;
    u.actReturn.classList.toggle('is-ready', inZone && !sim.extracting);
    u.actReturn.classList.toggle('is-requested', sim.extractionRequested && !inZone && !sim.extracting);
    setText(u.actReturnLabel, inZone || sim.extracting ? t('hud.ascend') : t('hud.return'));
    u.actReturn.setAttribute('aria-label', t('hud.return'));
    if (u.cdSalvage) u.cdSalvage.textContent = '';

    // ---- tool belt & contextual resupply
    const toolCounts = { oxygen_canister: sim.tools.oxygen_canister, repair_kit: sim.tools.repair_kit, decoy_beacon: sim.tools.decoy_beacon };
    setText(u.toolOxygenLabel, TOOLS.oxygen_canister.short[lang]);
    setText(u.toolRepairLabel, TOOLS.repair_kit.short[lang]);
    setText(u.toolDecoyLabel, TOOLS.decoy_beacon.short[lang]);
    setText(u.toolOxygenCount, toolCounts.oxygen_canister);
    setText(u.toolRepairCount, toolCounts.repair_kit);
    setText(u.toolDecoyCount, toolCounts.decoy_beacon);
    u.toolOxygen.classList.toggle('is-empty', toolCounts.oxygen_canister <= 0);
    u.toolRepair.classList.toggle('is-empty', toolCounts.repair_kit <= 0);
    u.toolDecoy.classList.toggle('is-empty', toolCounts.decoy_beacon <= 0);
    u.toolDecoy.classList.toggle('is-active', sim.decoys.length > 0);
    u.toolOxygen.setAttribute('aria-label', `${TOOLS.oxygen_canister.name[lang]} ×${toolCounts.oxygen_canister}`);
    u.toolRepair.setAttribute('aria-label', `${TOOLS.repair_kit.name[lang]} ×${toolCounts.repair_kit}`);
    u.toolDecoy.setAttribute('aria-label', `${TOOLS.decoy_beacon.name[lang]} ×${toolCounts.decoy_beacon}`);
    u.toolSupply.classList.toggle('hidden', !station);
    if (station) u.toolSupply.setAttribute('aria-label', t('prompt.supply'));

    // ---- extraction progress
    if (sim.extracting) {
      u.extractProgress.classList.remove('hidden');
      const p = clamp(1 - sim.extractTimer / SUB_BASE.extractTime, 0, 1);
      u.extractProgressBar.style.width = `${(p * 100).toFixed(1)}%`;
    } else {
      u.extractProgress.classList.add('hidden');
    }
  }

  updateTutorial(now) {
    const tut = this.tutorial;
    const u = this.ui;
    if (!tut || !this.sim) {
      if (u.tutorialPanel) u.tutorialPanel.classList.add('hidden');
      return -1;
    }
    const sim = this.sim;
    if (!tut.enabled || tut.dismissed) {
      if (!u.tutorialPanel.classList.contains('hidden')) u.tutorialPanel.classList.add('hidden');
      return -1;
    }
    if (sim.stats.distance >= 110) tut.moveMet = true;
    if (sim.stats.sonarUses >= 1) tut.sonarMet = true;
    if (sim.stats.itemsSalvaged >= 1) tut.salvageMet = true;
    if (sim.extracting || (sim.stats.itemsSalvaged >= 1 && sim.extractionRequested && sim.isInExtractionZone())) tut.extractMet = true;
    const steps = [tut.moveMet, tut.sonarMet, tut.salvageMet, tut.extractMet];
    const doneCount = steps.filter(Boolean).length;
    if (doneCount === 4 && !tut.doneAt) tut.doneAt = now;
    if (tut.doneAt && now - tut.doneAt > 1900) tut.hidden = true;
    const current = steps.findIndex((v) => !v);
    const active = !tut.hidden && !tut.doneAt;
    if (tut.hidden) {
      if (!u.tutorialPanel.classList.contains('hidden')) u.tutorialPanel.classList.add('hidden');
      return -1;
    }
    u.tutorialPanel.classList.remove('hidden');
    const sig = `${steps.join('')}|${doneCount}|${getLanguage()}|${tut.doneAt ? 'd' : 'a'}|${this.touchMode ? 't' : 'm'}`;
    if (sig !== tut.sig) {
      tut.sig = sig;
      const stepKeys = this.touchMode
        ? ['tutorial.moveTouch', 'tutorial.sonar', 'tutorial.salvageTouch', 'tutorial.extract']
        : ['tutorial.move', 'tutorial.sonar', 'tutorial.salvage', 'tutorial.extract'];
      const items = stepKeys
        .map((key, idx) => {
          const done = steps[idx];
          const cur = !done && idx === current;
          return `<li class="tutorial-step ${done ? 'is-done' : ''} ${cur ? 'is-current' : ''}"><span class="t-step-dot">${done ? uiIcon('check') : idx + 1}</span><span>${t(key)}</span></li>`;
        })
        .join('');
      const doneLine = tut.doneAt ? `<div class="tutorial-done">${uiIcon('check')}<span>${t('tutorial.done')}</span></div>` : '';
      u.tutorialPanel.innerHTML = `
        <div class="tutorial-head">
          <div><span class="tutorial-kicker">${t('tutorial.sub')}</span><h3 class="tutorial-title">${t('tutorial.title')}</h3></div>
          <button class="tutorial-skip" type="button" data-action="skip-tutorial">${t('tutorial.skip')}</button>
        </div>
        <ol class="tutorial-steps">${items}</ol>
        ${doneLine}
      `;
    }
    return active ? current : -1;
  }

  // ==================================================================== result

  showResult() {
    if (!this.sim) return;
    const res = this.sim.getResult();
    this.pendingResult = res;
    this.resultSettled = false;
    this.finishing = false;
    this.state = 'result';
    this.keys.clear();
    this.resetJoystick();
    this.audio.setTension(0);
    this.timedAlert = null;
    this.ui.diveIntro.classList.remove('is-visible');
    this.ui.extractProgress.classList.add('hidden');
    this.ui.screenDive.classList.add('result-visible');
    this.renderResult();
    this.ui.resultOverlay.classList.remove('hidden');
    this.ui.resultOverlay.scrollTop = 0;
    this.updateHud();
  }

  hideResult() {
    this._countRafs.forEach((id) => cancelAnimationFrame(id));
    this._countRafs = [];
    if (!this.ui.resultOverlay) return;
    this.ui.resultOverlay.classList.add('hidden');
    this.ui.resultOverlay.innerHTML = '';
    if (this.ui.screenDive) this.ui.screenDive.classList.remove('result-visible');
  }

  renderResult() {
    if (!this.pendingResult || !this.ui.resultOverlay) return;
    this._countRafs.forEach((id) => cancelAnimationFrame(id));
    this._countRafs = [];
    const res = this.pendingResult;
    const lang = getLanguage();
    const extracted = res.extracted;
    const reasonKey = extracted ? 'extracted' : ['oxygen', 'hull', 'creature', 'collision', 'jelly'].includes(res.reason) ? res.reason : 'hull';
    const fresh = new Set(res.discovered.filter((id) => !this.save.discoveredItems.includes(id)));
    const cashBefore = this.save.cash;
    const cashAfter = extracted ? cashBefore + res.value : cashBefore;
    const newRecord = extracted && res.value > this.save.bestHaul && res.value > 0;

    const rows = res.cargo
      .map((c) => {
        const def = ITEMS[c.type];
        const tags = [`<span class="badge rarity rarity-${c.rarity}">${rarityLabel(c.rarity, lang)}</span>`];
        if (fresh.has(c.type)) tags.push(`<span class="badge first">${t('result.firstDiscovery')}</span>`);
        if (!extracted) tags.push(`<span class="badge lost">${t('result.lostTag')}</span>`);
        return `<div class="loot-row rarity-${c.rarity} ${extracted ? '' : 'is-lost'}" data-item="${c.type}">
          <span class="loot-icon">${itemIconSvg(c.type, 32)}</span>
          <span class="loot-info"><span class="loot-name">${itemName(c.type, lang)}</span><span class="loot-tags">${tags.join('')}</span></span>
          <span class="loot-val">¥${formatMoney(c.value)}</span>
        </div>`;
      })
      .join('');
    const lootHtml = rows || `<div class="loot-empty">${uiIcon('archive')}<span>${t('result.empty')}</span></div>`;

    const statCells = [
      [t('result.stat.time'), formatTime(res.stats.time)],
      [t('result.stat.distance'), `${Math.round(res.stats.distance / 8)} m`],
      [t('result.stat.items'), `${res.stats.itemsSalvaged}`],
      [t('result.stat.damage'), `${Math.round(res.stats.damageTaken)}`],
      [t('result.stat.closeCalls'), `${res.stats.closeCalls}`],
      [t('result.stat.sonar'), `${res.stats.sonarUses}`],
      [t('result.stat.supplies'), `${res.stats.suppliesUsed || 0}`],
      [t('result.stat.tools'), `${res.stats.toolsUsed || 0}`]
    ]
      .map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`)
      .join('');

    const primaryAction = extracted ? 'base' : 'again';
    const html = `
      <div class="result-card ${extracted ? 'is-success' : 'is-failure'}" role="dialog" aria-modal="true" aria-labelledby="result-title" data-outcome="${res.outcome}">
        <div class="result-hero">
          <span class="result-stamp">${extracted ? 'SALVAGE SECURED // ' + t('result.pending') : 'SIGNAL LOST // ' + t('result.reason.' + reasonKey).toUpperCase()}</span>
          <h2 id="result-title" data-testid="result-title">${extracted ? t('result.extracted') : t('result.failed')}</h2>
          <p class="result-sub" data-testid="result-sub">${extracted ? t('result.extractedSub') : `${t('result.failedSub')} · ${t('result.reason.' + reasonKey)}`}</p>
          ${newRecord ? `<span class="result-record">★ ${t('result.best')}</span>` : ''}
        </div>
        <div class="result-main">
          <section class="result-loot-panel" aria-label="${extracted ? t('result.haul') : t('result.lost')}">
            <div class="section-label"><span>${extracted ? t('result.haul') : t('result.lost')}</span><span class="badge ${extracted ? 'good' : 'bad'}">${extracted ? t('result.pending') : t('result.notBanked')}</span></div>
            <div class="result-loot-list" data-testid="result-loot-list">${lootHtml}</div>
          </section>
          <aside class="result-finance">
            <div class="finance-row big"><span>${t('result.payout')}</span><strong id="result-payout" data-testid="result-payout" data-countup="payout" data-to="${res.payout}" data-prefix="+¥" data-value="${res.payout}">+¥${formatMoney(res.payout)}</strong></div>
            <div class="finance-row"><span>${t('result.cashBefore')}</span><b>¥${formatMoney(cashBefore)}</b></div>
            <div class="finance-row"><span>${t('result.cashAfter')}</span><b id="result-cash-after" data-testid="result-cash-after" data-countup="cash" data-from="${cashBefore}" data-to="${cashAfter}" data-prefix="¥" data-value="${cashAfter}">¥${formatMoney(cashAfter)}</b></div>
            <div class="finance-row"><span>${t('result.debt')}</span><b data-testid="result-debt">¥${formatMoney(this.save.debt)}</b></div>
            ${extracted ? '' : `<div class="finance-note">${uiIcon('check')}<span>${t('result.cashSafe')}</span></div>`}
            <p class="result-note">${extracted ? t('result.extractedNote') : t('result.failNote')}</p>
          </aside>
        </div>
        <div class="result-stats" data-testid="result-stats">${statCells}</div>
        <div class="result-actions">
          <button class="btn ${primaryAction === 'base' ? 'btn-primary' : 'btn-amber'}" type="button" data-result-action="base" data-testid="result-base">${t('result.toBase')}</button>
          <button class="btn ${primaryAction === 'again' ? 'btn-primary' : 'btn-amber'}" type="button" data-result-action="again" data-testid="result-again">${t('result.again')}</button>
          <button class="btn btn-ghost" type="button" data-result-action="upgrades" data-testid="result-upgrades">${t('result.upgrades')}</button>
        </div>
        <div class="result-seed">${t('result.seed', { seed: String(res.seed).toUpperCase() })} · ${t(`biome.${getBiome(res.biome || 'sulfur_rift').id}`)}</div>
      </div>
    `;
    this.ui.resultOverlay.innerHTML = html;

    // Count-up animation for payout and post-settlement cash.
    this.ui.resultOverlay.querySelectorAll('[data-countup]').forEach((el, idx) => {
      const to = Number(el.dataset.to) || 0;
      const from = el.dataset.from !== undefined ? Number(el.dataset.from) || 0 : 0;
      const prefix = el.dataset.prefix || '';
      if (to === from || (el.dataset.countup === 'payout' && to === 0)) {
        el.dataset.done = '1';
        return;
      }
      const start = performance.now() + 120 + idx * 80;
      const duration = 720;
      const tick = (now) => {
        if (!el.isConnected) return;
        const k = clamp((now - start) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - k, 3);
        const value = Math.round(from + (to - from) * eased);
        el.textContent = `${prefix}${formatMoney(value)}`;
        if (k < 1) {
          const id = requestAnimationFrame(tick);
          this._countRafs.push(id);
        } else {
          el.textContent = `${prefix}${formatMoney(to)}`;
          el.dataset.done = '1';
        }
      };
      const id = requestAnimationFrame(tick);
      this._countRafs.push(id);
    });
  }

  onResultClick(e) {
    const btn = e.target.closest('[data-result-action]');
    if (!btn) return;
    this.audio.init();
    this.audio.click();
    this.onResultAction(btn.dataset.resultAction);
  }

  onResultAction(action) {
    const banked = this.finalizePendingResult();
    const wasExtracted = Boolean(this._lastFinalizedExtracted);
    this.hideResult();
    this.ui.screenDive.classList.remove('result-visible');
    this.ui.extractProgress.classList.add('hidden');
    this.pendingResult = null;
    this.resultSettled = true;

    if (action === 'again') {
      this._bankedLast = false;
      this.startDive();
      return;
    }
    this.sim = null;
    this.finishing = false;
    this.state = 'menu';
    this.setScreen('menu');
    this.audio.setScene('menu');
    this.audio.setTension(0);
    this.keys.clear();
    this.closeModal();
    this.clearTextCache();
    this.refreshMenu();
    if (action === 'upgrades') {
      this.openUpgrades();
    } else if (banked && wasExtracted && action === 'base') {
      this.toast(t('menu.returnBanner'), 'good');
    }
  }

  finalizePendingResult() {
    if (this.resultSettled || !this.pendingResult) return false;
    const res = this.pendingResult;
    const save = this.save;
    save.runsCompleted += 1;
    if (res.extracted) {
      save.runsExtracted += 1;
      save.cash += res.value;
      save.lifetimeEarnings += res.value;
      if (res.value > save.bestHaul) save.bestHaul = res.value;
      save.legendaryPity = res.legendaryLooted ? 0 : Math.min(ECONOMY.legendaryPityLimit + 1, save.legendaryPity + 1);
    } else {
      save.runsFailed += 1;
      save.legendaryPity = Math.min(ECONOMY.legendaryPityLimit + 1, save.legendaryPity + 1);
    }
    for (const id of res.discovered) {
      save.discoveryCounts[id] = (save.discoveryCounts[id] || 0) + 1;
      if (!save.discoveredItems.includes(id)) save.discoveredItems.push(id);
    }
    save.stats.totalPlaySeconds += res.stats.time;
    save.stats.totalDistance += res.stats.distance;
    save.stats.totalSalvaged += res.stats.itemsSalvaged;
    save.stats.totalSonarUses += res.stats.sonarUses;
    save.stats.totalDamageTaken += res.stats.damageTaken;
    if (res.toolsLeft) save.tools = sanitizeTools(res.toolsLeft);
    save.stats.totalToolsUsed = (save.stats.totalToolsUsed || 0) + (res.stats.toolsUsed || 0);
    save.stats.totalSuppliesUsed = (save.stats.totalSuppliesUsed || 0) + (res.stats.suppliesUsed || 0);
    save.firstRunDone = true;

    this._lastFinalizedExtracted = res.extracted;
    this.resultSettled = true;
    this.pendingResult = null;
    this.persist();
    this.clearTextCache();
    this.refreshMenu();
    return true;
  }

  autoFinalizeOnUnload() {
    if (this.state === 'result' && this.pendingResult && !this.resultSettled) {
      this.finalizePendingResult();
    }
  }

  // ==================================================================== modals

  openModal(type, html, silent = false) {
    this.modalType = type;
    this.modalOpen = true;
    if (type !== 'settings' || !silent) this.resetArmed = false;
    this.ui.modalContent.innerHTML = html;
    this.ui.modal.classList.remove('hidden');
    const panel = this.ui.modal.querySelector('.modal');
    if (panel) panel.scrollTop = 0;
    if (!silent) this.audio.click();
  }

  closeModal() {
    if (!this.modalOpen && this.ui.modal.classList.contains('hidden')) return;
    this.modalOpen = false;
    this.modalType = null;
    this.resetArmed = false;
    this.ui.modal.classList.add('hidden');
    this.ui.modalContent.innerHTML = '';
    if (this.state === 'paused') this.setAbandonConfirm(false);
  }

  rerenderModal() {
    if (!this.modalOpen || !this.modalType) return;
    if (this.modalType === 'upgrades') this.openModal('upgrades', this.buildUpgradesHTML(), true);
    else if (this.modalType === 'archive') this.openModal('archive', this.buildArchiveHTML(), true);
    else if (this.modalType === 'settings') this.openModal('settings', this.buildSettingsHTML(), true);
    else if (this.modalType === 'help') this.openModal('help', this.buildHelpHTML(), true);
  }

  modalHeader(kicker, title, desc, rightHtml = '') {
    return `
      <button class="modal-close" type="button" data-action="close-modal" aria-label="${t('common.close')}">${uiIcon('close')}</button>
      <div class="modal-head">
        <div>
          <span class="panel-kicker">${kicker}</span>
          <h2 class="modal-title">${title}</h2>
          ${desc ? `<p class="modal-desc">${desc}</p>` : ''}
        </div>
        ${rightHtml}
      </div>
    `;
  }

  openUpgrades(silent = false) {
    this.openModal('upgrades', this.buildUpgradesHTML(), silent);
  }

  buildUpgradesHTML() {
    const s = this.save;
    const lang = getLanguage();
    const unit = (key, value) => (key === 'oxygen' ? `${value} ${t('unit.sec')}` : `${value}px`);
    const cards = UPGRADE_KEYS.map((key) => {
      const def = UPGRADES[key];
      const lvl = upgradeLevel(s.upgrades, key);
      const maxed = lvl >= def.maxLevel;
      const cost = upgradeCost(key, lvl);
      const can = canBuyUpgrade(s, key);
      const cur = currentUpgradeValue(key, lvl);
      const next = nextUpgradeValue(key, lvl);
      const pips = [0, 1, 2].map((i) => `<span class="lv-pip ${i <= lvl ? 'on' : ''}"></span>`).join('');
      let button;
      if (maxed) {
        button = `<button class="btn" type="button" disabled data-testid="buy-${key}">${t('upgrades.max')} · Lv.${lvl}</button>`;
      } else if (can) {
        button = `<button class="btn btn-primary" type="button" data-action="buy-upgrade" data-upgrade="${key}" data-testid="buy-${key}">${t('upgrades.buy')} · ¥${formatMoney(cost)}</button>`;
      } else {
        button = `<button class="btn" type="button" disabled data-testid="buy-${key}">${t('upgrades.poor')} · ${t('upgrades.cantAfford', { amount: formatMoney(cost - s.cash) })}</button>`;
      }
      return `
        <article class="upgrade-card ${maxed ? 'is-maxed' : ''}" data-upgrade-card="${key}">
          <div class="upgrade-top">
            <span class="upgrade-icon">${uiIcon(key === 'arm' ? 'arm' : key)}</span>
            <div>
              <h3>${t(`upgrades.${key}.name`)}</h3>
              <div class="lv-pips" aria-hidden="true">${pips}</div>
            </div>
            <span class="upgrade-level">Lv.${lvl}</span>
          </div>
          <p class="upgrade-desc">${t(`upgrades.${key}.desc`)}</p>
          <div class="upgrade-stats">
            <div><span>${t('upgrades.current')} · ${t(`upgrades.${key}.benefit`)}</span><strong>${unit(key, cur)}</strong></div>
            <span class="arrow">→</span>
            <div><span>${t('upgrades.next')}</span><strong class="next">${next !== null ? unit(key, next) : t('upgrades.max')}</strong></div>
          </div>
          ${button}
        </article>
      `;
    }).join('');

    const step = Math.min(ECONOMY.debtPayStep, s.debt);
    const canPayStep = s.debt > 0 && s.cash >= step;
    const canPayAll = s.debt > 0 && s.cash >= s.debt;
    const paidPct = clamp(((ECONOMY.startingDebt - s.debt) / ECONOMY.startingDebt) * 100, 0, 100);
    let debtActions;
    if (s.debt <= 0) {
      debtActions = `<div class="debt-cleared">${uiIcon('check')}<span>${t('upgrades.debtDone')}</span></div>`;
    } else {
      const hint = canPayStep ? '' : `<small class="debt-hint">${t('upgrades.debtPoor', { amount: formatMoney(step) })}</small>`;
      debtActions = `
        <button class="btn btn-amber" type="button" data-action="pay-debt" data-amount="step" data-testid="pay-debt-step" ${canPayStep ? '' : 'disabled'}>${t('upgrades.payDebt')}</button>
        ${s.debt > step ? `<button class="btn" type="button" data-action="pay-debt" data-amount="all" data-testid="pay-debt-all" ${canPayAll ? '' : 'disabled'}>${t('upgrades.payDebtAll')}${canPayAll ? ` · ¥${formatMoney(s.debt)}` : ''}</button>` : ''}
        ${hint}
      `;
    }
    const debtCard = `
      <section class="debt-card" aria-label="${t('upgrades.debtTitle')}">
        <div>
          <h3>${t('upgrades.debtTitle')}</h3>
          <p>${s.debt > 0 ? t('upgrades.debtDesc') : t('upgrades.debtDone')}</p>
        </div>
        <div class="debt-progress">
          <div class="row"><span>${t('menu.debt')}</span><strong>${s.debt > 0 ? `¥${formatMoney(s.debt)}` : t('menu.debtCleared')}</strong></div>
          <div class="bar"><i style="width:${paidPct.toFixed(1)}%"></i></div>
        </div>
        <div class="debt-actions">${debtActions}</div>
      </section>
    `;

    const toolCards = TOOL_IDS.map((id) => {
      const def = TOOLS[id];
      const stock = Number(s.tools?.[id] || 0);
      const maxed = stock >= TOOL_MAX;
      const can = canBuyTool(s, id);
      let btn;
      if (maxed) btn = `<button class="btn" type="button" disabled data-testid="buy-tool-${id}">${t('upgrades.toolMax')} · ${stock}/${TOOL_MAX}</button>`;
      else if (can) btn = `<button class="btn btn-amber" type="button" data-action="buy-tool" data-tool="${id}" data-testid="buy-tool-${id}">${t('upgrades.buyTool')} · ¥${formatMoney(def.price)}</button>`;
      else btn = `<button class="btn" type="button" disabled data-testid="buy-tool-${id}">${t('upgrades.toolPoor')} · ¥${formatMoney(def.price)}</button>`;
      return `
        <article class="supply-card" data-tool-card="${id}" style="--tool-color:${def.color}">
          <div class="supply-top">
            <span class="supply-icon">${uiIcon(def.icon)}</span>
            <div class="supply-copy"><strong>${def.name[lang]}</strong><small>${def.desc[lang]}</small></div>
          </div>
          <div class="supply-foot">
            <span class="supply-stock">${t('upgrades.stockLabel', { stock, max: TOOL_MAX })}</span>
            ${btn}
          </div>
        </article>
      `;
    }).join('');
    const supplyRack = `
      <section class="supply-rack" aria-label="${t('upgrades.supplyTitle')}">
        <div class="supply-rack-head">
          <div><h3>${t('upgrades.supplyTitle')}</h3><p>${t('upgrades.supplyDesc')}</p></div>
        </div>
        <div class="supply-grid">${toolCards}</div>
      </section>
    `;

    return `
      ${this.modalHeader(t('upgrades.sub'), t('upgrades.title'), t('upgrades.note'), `<div class="modal-cash"><span>${t('upgrades.cash')}</span><strong data-testid="modal-cash">¥${formatMoney(s.cash)}</strong></div>`)}
      <div class="upgrade-grid">${cards}</div>
      ${debtCard}
      ${supplyRack}
      <div class="modal-footer">
        <button class="btn" type="button" data-action="close-modal">${t('upgrades.close')}</button>
      </div>
    `;
  }

  purchaseUpgrade(key) {
    const res = buyUpgrade(this.save, key);
    if (res.ok) {
      this.persist();
      this.audio.upgrade();
      this.toast(t('upgrades.bought', { name: t(`upgrades.${key}.name`), level: res.toLevel }), 'good');
      this.clearTextCache();
      this.refreshMenu();
      if (this.modalOpen && this.modalType === 'upgrades') this.openModal('upgrades', this.buildUpgradesHTML(), true);
    } else {
      this.audio.deny();
      if (res.reason === 'maxed') this.toast(t('upgrades.maxed'), 'warn');
      else if (res.reason === 'poor') this.toast(t('upgrades.poor'), 'warn');
      if (this.modalOpen && this.modalType === 'upgrades') this.openModal('upgrades', this.buildUpgradesHTML(), true);
    }
  }

  payDebtAction(amount) {
    const res = amount === 'all' ? payDebt(this.save, Number.POSITIVE_INFINITY) : payDebt(this.save);
    if (res.ok) {
      this.persist();
      if (res.cleared) {
        this.audio.fanfare();
        this.toast(t('toast.debtCleared'), 'legendary');
      } else {
        this.audio.coins();
        this.toast(t('toast.debtPaid', { amount: formatMoney(res.paid), left: formatMoney(res.debtLeft) }), 'good');
      }
      this.clearTextCache();
      this.refreshMenu();
    } else {
      this.audio.deny();
      this.toast(t('upgrades.debtPoor', { amount: formatMoney(res.needed || ECONOMY.debtPayStep) }), 'warn');
    }
    if (this.modalOpen && this.modalType === 'upgrades') this.openModal('upgrades', this.buildUpgradesHTML(), true);
  }

  purchaseTool(type) {
    const def = TOOLS[type];
    if (!def) return;
    const lang = getLanguage();
    const res = buyTool(this.save, type);
    if (res.ok) {
      this.persist();
      this.audio.coins();
      this.toast(t('upgrades.toolBought', { name: def.name[lang], stock: res.stock, max: TOOL_MAX }), 'good');
    } else {
      this.audio.deny();
      if (res.reason === 'full') this.toast(`${t('upgrades.toolMax')} · ${res.stock}/${res.max}`, 'warn');
      else this.toast(`${t('upgrades.toolPoor')} · ¥${formatMoney(def.price)}`, 'warn');
    }
    this.clearTextCache();
    this.refreshMenu();
    if (this.modalOpen && this.modalType === 'upgrades') this.openModal('upgrades', this.buildUpgradesHTML(), true);
  }

  openArchive(silent = false) {
    this.openModal('archive', this.buildArchiveHTML(), silent);
  }

  buildArchiveHTML() {
    const s = this.save;
    const lang = getLanguage();
    const found = s.discoveredItems.length;
    const cards = ITEM_IDS.map((id) => {
      const def = ITEMS[id];
      const known = s.discoveredItems.includes(id);
      if (!known) {
        return `
          <article class="archive-card is-locked" data-item-card="${id}" data-known="false">
            <div class="archive-top">
              <span class="archive-art">${itemIconSvg(id, 46)}</span>
              <span class="badge muted">${t('archive.undiscovered')}</span>
            </div>
            <div class="archive-name-row"><strong class="archive-name">???</strong></div>
            <p class="archive-desc">${t('archive.hint', { hint: def.zoneHint[lang] })}</p>
          </article>
        `;
      }
      const count = s.discoveryCounts[id] || 1;
      return `
        <article class="archive-card rarity-${def.rarity}" data-item-card="${id}" data-known="true">
          <div class="archive-top">
            <span class="archive-art">${itemIconSvg(id, 46)}</span>
            <span class="badge rarity rarity-${def.rarity}">${rarityLabel(def.rarity, lang)}</span>
          </div>
          <div class="archive-name-row"><strong class="archive-name">${itemName(id, lang)}</strong></div>
          <p class="archive-desc">${def.desc[lang]}</p>
          <div class="archive-meta">
            <span class="val">¥${formatMoney(def.value)}</span>
            <span>${def.size} ${t('unit.slot')}</span>
          </div>
          <div class="archive-count">${t('archive.foundCount', { count })}</div>
        </article>
      `;
    }).join('');

    return `
      ${this.modalHeader(t('archive.sub'), t('archive.title'), `${t('archive.progress', { found, total: ITEM_IDS.length })} · ${t('archive.note')}`, `<div class="modal-cash"><span>${t('menu.discovered')}</span><strong data-testid="archive-progress">${found} / ${ITEM_IDS.length}</strong></div>`)}
      <div class="archive-grid">${cards}</div>
      <div class="modal-footer">
        <button class="btn" type="button" data-action="close-modal">${t('archive.close')}</button>
      </div>
    `;
  }

  openSettings(silent = false) {
    this.openModal('settings', this.buildSettingsHTML(), silent);
  }

  buildSettingsHTML() {
    const s = this.save;
    const lang = s.settings.language;
    const toggles = SETTING_TOGGLES.map((key) => {
      const label = t(`settings.${key}`);
      const on = Boolean(s.settings[key]);
      return `
        <div class="setting-row">
          <div class="setting-info"><strong>${label}</strong><small>${t(`settings.${key}Desc`)}</small></div>
          <button class="switch" type="button" role="switch" aria-checked="${on}" aria-label="${label}" data-action="toggle-setting" data-key="${key}" data-testid="toggle-${key}"></button>
        </div>
      `;
    }).join('');

    const resetBtn = `<button class="btn ${this.resetArmed ? 'is-confirming' : ''}" type="button" data-action="reset-save" data-testid="reset-save">${this.resetArmed ? t('settings.resetConfirm') : t('settings.reset')}</button>`;
    return `
      ${this.modalHeader(t('settings.sub'), t('settings.title'), '', `<div class="modal-cash"><span>${t('settings.saveStatus')}</span><strong>${this.storageOk ? 'OK' : 'MEMORY'}</strong></div>`)}
      <div class="settings-list">
        <div class="setting-row">
          <div class="setting-info"><strong>${t('settings.language')}</strong><small>简体中文 / English</small></div>
          <div class="segmented" role="group" aria-label="${t('settings.language')}">
            <button type="button" class="${lang === 'zh' ? 'is-active' : ''}" aria-pressed="${lang === 'zh'}" data-action="set-lang" data-lang="zh" data-testid="lang-zh">简体中文</button>
            <button type="button" class="${lang === 'en' ? 'is-active' : ''}" aria-pressed="${lang === 'en'}" data-action="set-lang" data-lang="en" data-testid="lang-en">English</button>
          </div>
        </div>
        ${toggles}
      </div>
      <div class="save-box">
        <div><strong>${t('settings.save')}</strong><small>${t('settings.saveDesc')}</small></div>
        ${resetBtn}
      </div>
      ${this.storageOk ? '' : `<div class="storage-warning">${t('settings.storageWarning')}</div>`}
      <div class="modal-footer">
        <button class="btn" type="button" data-action="close-modal">${t('settings.close')}</button>
      </div>
    `;
  }

  resetSaveFlow() {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.audio.click();
      this.openModal('settings', this.buildSettingsHTML(), true);
      return;
    }
    this.performResetSave();
  }

  performResetSave() {
    // Drop any active dive / pause / result without settling or banking anything.
    this.sim = null;
    this.pendingResult = null;
    this.resultSettled = true;
    this.finishing = false;
    this.tutorial = null;
    this.keys.clear();
    this.resetJoystick();
    this.hideResult();
    this.ui.pauseOverlay.classList.add('hidden');
    this.ui.extractProgress.classList.add('hidden');
    this.setAbandonConfirm(false);
    this.modalOpen = false;
    this.modalType = null;
    this.resetArmed = false;
    this.ui.modal.classList.add('hidden');
    this.ui.modalContent.innerHTML = '';

    this.save = this.saveManager.reset();
    setLanguage(this.save.settings.language);
    this.applySettings();
    this.audio.setScene('menu');
    this.audio.setTension(0);
    this.state = 'menu';
    this.setScreen('menu');
    this.applyStaticTranslations();
    this.clearTextCache();
    this.refreshMenu();
    this.audio.fanfare();
    this.toast(t('toast.resetDone'), 'good');
  }

  openHelp(silent = false) {
    this.openModal('help', this.buildHelpHTML(), silent);
  }

  buildHelpHTML() {
    const rows = HELP_ROWS.map(
      (k) => `<div class="help-row"><span class="help-key">${t(`help.${k}`)}</span><span class="help-desc">${t(`help.${k}Desc`)}</span></div>`
    ).join('');
    return `
      ${this.modalHeader(t('help.sub'), t('help.title'))}
      <div class="help-grid">${rows}</div>
      <div class="help-tips">
        <h3>${t('help.tipsTitle')}</h3>
        <ul><li>${t('help.tip1')}</li><li>${t('help.tip2')}</li><li>${t('help.tip3')}</li></ul>
      </div>
      <p class="help-touch">${t('help.touch')}</p>
      <div class="modal-footer">
        <button class="btn btn-primary" type="button" data-action="close-modal">${t('help.close')}</button>
      </div>
    `;
  }

  // ==================================================================== toasts

  toast(message, tone = 'good', duration = 2800) {
    if (!this.ui.toastStack) return;
    const icons = { good: 'check', warn: 'warn', bad: 'warn', legendary: 'target' };
    const el = document.createElement('div');
    el.className = `toast tone-${tone}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${uiIcon(icons[tone] || 'check')}<span>${message}</span>`;
    this.ui.toastStack.appendChild(el);
    while (this.ui.toastStack.children.length > 4) this.ui.toastStack.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 300);
    }, duration);
  }

  // ===================================================================== debug

  installDebugApi() {
    const app = this;
    const api = {
      get app() {
        return app;
      },
      get state() {
        return app.state;
      },
      get sim() {
        return app.sim;
      },
      get save() {
        return app.save;
      },
      get pendingResult() {
        return app.pendingResult;
      },
      get audioReady() {
        return Boolean(app.audio && app.audio.ready);
      },
      teleport(x, y) {
        const sim = app.sim;
        if (!sim) return null;
        sim.sub.x = x;
        sim.sub.y = y;
        sim.sub.vx = 0;
        sim.sub.vy = 0;
        app.renderer.snapCamera();
        return { x, y };
      },
      teleportNearItem(uid, radius = 58) {
        const sim = app.sim;
        if (!sim) return null;
        const item = sim.itemsByUid.get(uid);
        if (!item) return null;
        const free = (x, y) => {
          if (x < 44 || x > sim.map.width - 44 || y < 44 || y > sim.map.height - 44) return false;
          const r = sim.sub.radius + 6;
          return sim.map.obstacles.every((o) => Math.hypot(x - o.x, y - o.y) > o.r + r);
        };
        for (const rad of [radius, radius + 10, radius - 8, radius + 22]) {
          for (let i = 0; i < 32; i++) {
            const a = (i / 32) * Math.PI * 2;
            const x = item.x + Math.cos(a) * rad;
            const y = item.y + Math.sin(a) * rad;
            if (free(x, y)) {
              sim.sub.x = x;
              sim.sub.y = y;
              sim.sub.vx = 0;
              sim.sub.vy = 0;
              app.renderer.snapCamera();
              return { x, y, radius: rad };
            }
          }
        }
        return null;
      },
      itemScreenPoint(uid) {
        const sim = app.sim;
        if (!sim) return null;
        const item = sim.itemsByUid.get(uid);
        if (!item) return null;
        const rect = app.ui.diveCanvas.getBoundingClientRect();
        const r = app.renderer;
        return {
          x: rect.left + (item.x - r.camX) * r.view.scale,
          y: rect.top + (item.y - r.camY) * r.view.scale
        };
      },
      teleportStation(index = 0) {
        const sim = app.sim;
        const st = sim?.stations?.[index];
        if (!st) return null;
        api.teleport(st.x - (st.r - 12), st.y);
        return { x: st.x, y: st.y };
      },
      teleportNearJelly(index = 0, radius = 86) {
        const sim = app.sim;
        const jelly = sim?.creatures?.filter((c) => c.type === 'jelly')?.[index];
        if (!jelly) return null;
        api.teleport(jelly.x + radius, jelly.y);
        return { x: jelly.x, y: jelly.y };
      },
      teleportNearCreature(offsetX = 140, offsetY = 0) {
        const sim = app.sim;
        const cr = sim?.creatures?.[0];
        if (!cr) return null;
        api.teleport(cr.x + offsetX, cr.y + offsetY);
        return { x: cr.x, y: cr.y, type: cr.type };
      }
    };
    window.__ABYSS__ = api;
  }
}

const game = new GameApp();
function bootGame() {
  try {
    game.init();
  } catch (err) {
    console.error('[ABYSS] init failed', err);
    const status = document.getElementById('boot-status');
    if (status) {
      status.textContent = `INIT ERROR: ${err && err.message ? err.message : err}`;
      status.style.color = '#ff9a8c';
    }
  }
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', bootGame, { once: true });
else bootGame();
