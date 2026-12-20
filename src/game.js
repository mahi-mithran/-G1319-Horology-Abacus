// Game state, scene machine, the single animation loop, scoring, health, timer and restart.

import { LEVELS } from './levels.js';
import {
  computeTargets, createBeads, slideBy, slideTo, updateBeads,
  allSettled, columnSums, isBalanced, isSolvable
} from './beads.js';
import { createWater, updateWater, timeToRise } from './water.js';
import { createCoils, updateCoils } from './coils.js';

export const SCENES = Object.freeze({
  MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused',
  LEVEL_DONE: 'levelDone', OVER: 'over', WIN: 'win'
});

const MAX_DT = 0.05;          // capped delta time (seconds)
const MAX_HEALTH = 3;
const AUTO_ADVANCE = 4.5;     // seconds on the level-complete screen before moving on

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createState() {
  return {
    scene: SCENES.MENU,
    levels: LEVELS,
    levelIndex: 0,
    level: LEVELS[0],
    columns: 0,
    rods: 0,
    beads: [],
    targets: [],
    sums: [],
    selected: 0,
    water: null,
    coils: null,
    timeLeft: 0,
    health: MAX_HEALTH,
    maxHealth: MAX_HEALTH,
    score: 0,
    scoreAtLevelStart: 0,
    lastLevelScore: null,
    moves: 0,
    totalMoves: 0,
    totalTime: 0,
    loseReason: null,
    loseDetail: '',
    levelDoneTimer: 0,
    autoAdvancePaused: false,
    clock: 0,          // always-running visual clock
    levelTime: 0,      // time spent playing this level
    flags: {},
    rng: Math.random,
    seed: 0,
    events: []
  };
}

export class Game {
  constructor({ renderer = null, hooks = {}, raf = null, seed = null } = {}) {
    this.renderer = renderer;
    this.hooks = hooks;
    this.raf = raf;
    this.fixedSeed = seed;
    this.state = createState();
    this.loopRunning = false;
    this.lastTs = null;
    this.frame = this.frame.bind(this);
    this.emitScene();
  }

  // ---- loop -------------------------------------------------------------
  start() {
    if (this.loopRunning || !this.raf) return; // exactly one loop for the page lifetime
    this.loopRunning = true;
    this.raf(this.frame);
  }

  frame(ts) {
    const dt = this.lastTs === null ? 0 : Math.min(MAX_DT, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.tick(dt);
    this.raf(this.frame);
  }

  // One step of simulation + render; also used directly by headless tests.
  tick(dt) {
    dt = Math.min(MAX_DT, Math.max(0, dt));
    this.update(dt);
    if (this.renderer) this.renderer.render(this.state, dt);
    if (this.hooks.onEvents && this.state.events.length) this.hooks.onEvents(this.state.events, this.state);
    this.state.events.length = 0;
    if (this.hooks.onHud) this.hooks.onHud(this.state);
  }

  // ---- scene control ----------------------------------------------------
  emitScene() {
    if (this.hooks.onScene) this.hooks.onScene(this.state.scene, this.state);
  }

  setScene(scene) {
    this.state.scene = scene;
    this.emitScene();
  }

  newRun() {
    const s = this.state;
    s.score = 0;
    s.totalMoves = 0;
    s.totalTime = 0;
    s.lastLevelScore = null;
    s.seed = this.fixedSeed !== null ? this.fixedSeed : Math.floor(Math.random() * 1e9);
    s.rng = mulberry32(s.seed);
    this.loadLevel(0);
  }

  loadLevel(index) {
    const s = this.state;
    const level = LEVELS[index];
    s.levelIndex = index;
    s.level = level;
    s.columns = level.columns;
    s.rods = level.values.length;
    s.targets = computeTargets(level);
    s.beads = createBeads(level);            // fresh array: no duplicated beads
    s.sums = columnSums(s.beads, s.columns);
    s.selected = s.rods - 1;                 // start on the bottom rod: it drowns first
    s.water = createWater(level, s.rods);
    s.coils = createCoils(level);            // fresh list: no duplicated coils
    s.timeLeft = level.timeLimit;
    s.health = MAX_HEALTH;
    s.scoreAtLevelStart = s.score;
    s.loseReason = null;
    s.loseDetail = '';
    s.levelTime = 0;
    s.levelDoneTimer = 0;
    s.autoAdvancePaused = false;
    s.moves = 0;
    s.flags = { ledgerWarn: false, riseWarnAt: -1 };
    s.events.length = 0;
    s.events.push({ type: 'levelStart', level: level.id });
    this.setScene(SCENES.PLAYING);
  }

  // ---- actions (from input.js via main.js) ------------------------------
  handle(action) {
    const s = this.state;
    const type = action.type;

    if (type === 'menu') { this.toMenu(); return; }
    if (type === 'restart') { this.newRun(); return; }

    switch (s.scene) {
      case SCENES.MENU:
        if (type === 'start' || type === 'confirm') this.newRun();
        break;
      case SCENES.PLAYING:
        if (type === 'retry') { this.retryLevel(); break; }
        this.handlePlaying(action);
        break;
      case SCENES.PAUSED:
        if (type === 'pause' || type === 'resume' || type === 'confirm') this.setScene(SCENES.PLAYING);
        else if (type === 'retry') this.retryLevel();
        break;
      case SCENES.LEVEL_DONE:
        if (type === 'continue' || type === 'confirm') this.advance();
        else if (type === 'toggleAuto') s.autoAdvancePaused = !s.autoAdvancePaused;
        break;
      case SCENES.OVER:
        if (type === 'retry' || type === 'confirm') this.retryLevel();
        break;
      case SCENES.WIN:
        if (type === 'confirm' || type === 'retry') this.newRun();
        break;
      default:
        break;
    }
  }

  handlePlaying(action) {
    const s = this.state;
    switch (action.type) {
      case 'pause': this.setScene(SCENES.PAUSED); break;
      case 'up': this.moveSelection(-1, false); break;
      case 'down': this.moveSelection(1, false); break;
      case 'next': this.moveSelection(1, true); break;
      case 'left': this.slideSelected(-1); break;
      case 'right': this.slideSelected(1); break;
      case 'col':
        if (action.col >= 0 && action.col < s.columns) this.slideSelectedTo(action.col);
        break;
      case 'cell': {
        const { rod, col } = action;
        if (rod === null || rod === undefined) {
          this.slideSelectedTo(col);
        } else if (rod >= 0 && rod < s.rods) {
          if (s.beads[rod].locked) {
            s.events.push({ type: 'denied', rod, col: s.beads[rod].col });
          } else {
            s.selected = rod;
            this.slideSelectedTo(col);
          }
        }
        break;
      }
      default: break;
    }
  }

  dryRods() {
    return this.state.water.dryCount;
  }

  moveSelection(dir, wrap) {
    const s = this.state;
    const dry = this.dryRods();
    if (dry <= 0) return;
    let next = s.selected + dir;
    if (wrap) next = ((next % dry) + dry) % dry;
    next = Math.max(0, Math.min(dry - 1, next));
    if (next !== s.selected) {
      s.selected = next;
      s.events.push({ type: 'select', rod: next });
    }
  }

  slideSelected(delta) {
    const s = this.state;
    const bead = s.beads[s.selected];
    if (!bead || bead.locked) { s.events.push({ type: 'denied', rod: s.selected, col: bead ? bead.col : 0 }); return; }
    if (slideBy(bead, delta, s.columns)) this.afterMove(bead);
    else s.events.push({ type: 'bump', rod: s.selected, col: bead.col });
  }

  slideSelectedTo(col) {
    const s = this.state;
    const bead = s.beads[s.selected];
    if (!bead || bead.locked) return;
    if (slideTo(bead, col, s.columns)) this.afterMove(bead);
  }

  afterMove(bead) {
    const s = this.state;
    const before = s.sums.slice();
    s.moves += 1;
    s.totalMoves += 1;
    s.sums = columnSums(s.beads, s.columns);
    s.events.push({ type: 'move', rod: bead.rod, col: bead.col });
    s.sums.forEach((sum, c) => {
      if (sum === s.targets[c] && before[c] !== s.targets[c]) s.events.push({ type: 'colBalanced', col: c });
    });
  }

  // ---- simulation -------------------------------------------------------
  update(dt) {
    const s = this.state;
    s.clock += dt;

    if (s.scene === SCENES.LEVEL_DONE) {
      if (!s.autoAdvancePaused) {
        s.levelDoneTimer -= dt;
        if (s.levelDoneTimer <= 0) this.advance();
      }
      return;
    }
    if (s.scene !== SCENES.PLAYING) return; // paused/menus freeze timer, water and coils

    s.levelTime += dt;
    s.totalTime += dt;
    updateBeads(s.beads, dt);

    // Water
    for (const ev of updateWater(s.water, s.beads, dt)) {
      s.events.push(ev);
      if (ev.type === 'lock') {
        if (s.selected >= s.water.dryCount) s.selected = Math.max(0, s.water.dryCount - 1);
      }
    }
    if (s.water.dryCount > 0 && s.water.timer <= 3 && s.flags.riseWarnAt !== s.water.rises) {
      s.flags.riseWarnAt = s.water.rises;
      s.events.push({ type: 'riseSoon', rod: s.water.dryCount - 1 });
    }

    // Coils
    for (const ev of updateCoils(s.coils, s.beads, s.water.dryCount, s.columns, s.rng, dt, timeToRise(s.water))) {
      s.events.push(ev);
      if (ev.type === 'slip') {
        s.health = Math.max(0, s.health - ev.damage);
        s.sums = columnSums(s.beads, s.columns);
      }
    }

    s.sums = columnSums(s.beads, s.columns);

    if (s.health <= 0) {
      this.lose('mainspring', 'Your mainspring snapped — too many beads were slipped by the coils.');
      return;
    }

    if (isBalanced(s.beads, s.targets)) {
      if (allSettled(s.beads)) this.completeLevel();
      return;
    }

    if (s.events.some((e) => e.type === 'lock') && !isSolvable(s.beads, s.targets)) {
      this.lose('ledger', 'The ledger locked: a drowned rod froze a bead in a place no balance can fix.');
      return;
    }

    s.timeLeft -= dt;
    if (s.timeLeft <= 10 && !s.flags.ledgerWarn) {
      s.flags.ledgerWarn = true;
      s.events.push({ type: 'ledgerWarn' });
    }
    if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      this.lose('ledger', 'The ledger locked: time ran out before every column balanced.');
    }
  }

  completeLevel() {
    const s = this.state;
    const timeBonus = Math.ceil(s.timeLeft) * 10;
    const healthBonus = s.health * 200;
    const base = 500 + s.level.id * 150;
    const total = base + timeBonus + healthBonus;
    s.score += total;
    s.lastLevelScore = { base, timeBonus, healthBonus, total };
    s.coils.list.length = 0;
    const final = s.levelIndex === LEVELS.length - 1;
    s.events.push({ type: final ? 'victory' : 'levelComplete' });
    if (final) {
      this.setScene(SCENES.WIN);
    } else {
      s.levelDoneTimer = AUTO_ADVANCE;
      this.setScene(SCENES.LEVEL_DONE);
    }
  }

  lose(reason, detail) {
    const s = this.state;
    s.loseReason = reason;
    s.loseDetail = detail;
    s.events.push({ type: 'lose', reason });
    this.setScene(SCENES.OVER);
  }

  advance() {
    const s = this.state;
    if (s.scene !== SCENES.LEVEL_DONE) return;
    this.loadLevel(Math.min(LEVELS.length - 1, s.levelIndex + 1));
  }

  retryLevel() {
    const s = this.state;
    s.score = s.scoreAtLevelStart;
    this.loadLevel(s.levelIndex);
  }

  toMenu() {
    const s = this.state;
    s.coils = null;
    s.water = null;
    s.beads = [];
    s.events.length = 0;
    this.setScene(SCENES.MENU);
  }

  // Pause from outside (e.g. tab hidden).
  pauseIfPlaying() {
    if (this.state.scene === SCENES.PLAYING) this.setScene(SCENES.PAUSED);
  }
}
