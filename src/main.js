// Entry point: finds the DOM, creates the Game, wires the view hooks and attaches listeners once.

import { Game, SCENES } from './game.js';
import { Renderer } from './renderer.js';
import { createInput } from './input.js';
import { LEVELS } from './levels.js';
import { balancedCount } from './beads.js';
import { createAudio } from './audio.js';

const $ = (id) => document.getElementById(id);

const dom = {
  body: document.body,
  canvas: $('game-canvas'),
  screens: Array.from(document.querySelectorAll('[data-screen]')),
  hudLevel: $('hud-level'),
  hudLevelDots: $('hud-level-dots'),
  hudName: $('hud-name'),
  hudBalanced: $('hud-balanced'),
  hudMoves: $('hud-moves'),
  hudScore: $('hud-score'),
  hudScorePop: $('hud-score-pop'),
  hudHealth: $('hud-health'),
  hudTimer: $('hud-timer'),
  hudTimerBar: $('hud-timer-bar'),
  hudWater: $('hud-water'),
  hudWaterBar: $('hud-water-bar'),
  btnSound: $('btn-sound'),
  btnHelp: $('btn-help'),
  screenHelp: $('screen-help'),
  btnHelpClose: $('btn-help-close'),
  doneEyebrow: $('done-eyebrow'),
  doneTally: $('done-tally'),
  doneNext: $('done-next'),
  doneAuto: $('done-auto'),
  btnHoldAuto: $('btn-hold-auto'),
  pauseStats: $('pause-stats'),
  overEyebrow: $('over-eyebrow'),
  overTitle: $('over-title'),
  overDetail: $('over-detail'),
  overStats: $('over-stats'),
  overScore: $('over-score'),
  overBest: $('over-best'),
  winScore: $('win-score'),
  winStats: $('win-stats'),
  winBest: $('win-best'),
  menuBest: $('menu-best'),
  menuBestVal: $('menu-best-val'),
  menuLevels: $('menu-levels'),
  srLive: $('sr-live')
};

function announce(msg) {
  if (!dom.srLive || !msg) return;
  dom.srLive.textContent = '';
  requestAnimationFrame(() => { if (dom.srLive) dom.srLive.textContent = msg; });
}

const BEST_KEY = 'horology-abacus-best-score';
function loadBestScore() {
  try { return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0); } catch { return 0; }
}
function saveBestScore(score) {
  const prev = loadBestScore();
  if (score > prev) {
    try { localStorage.setItem(BEST_KEY, String(score)); } catch {}
    return { best: score, isNew: true };
  }
  return { best: prev, isNew: false };
}
function renderMenuBest() {
  const best = loadBestScore();
  if (!dom.menuBest) return;
  dom.menuBest.hidden = best <= 0;
  if (dom.menuBestVal) dom.menuBestVal.textContent = String(best);
}
function renderMenuLevels() {
  if (!dom.menuLevels || dom.menuLevels.childElementCount > 0) return;
  for (const lvl of LEVELS) {
    const pill = document.createElement('span');
    pill.className = 'lvl-pill';
    pill.title = `${lvl.name} — ${lvl.blurb}`;
    const dot = document.createElement('i');
    dot.style.background = lvl.palette.accent;
    const label = document.createElement('strong');
    label.textContent = `${lvl.id}. ${lvl.difficulty}`;
    const dims = document.createTextNode(` ${lvl.columns}×${lvl.values.length}`);
    pill.append(dot, label, dims);
    dom.menuLevels.append(pill);
  }
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new Renderer(dom.canvas, { reducedMotion });

function showScreen(scene) {
  for (const el of dom.screens) {
    const active = el.dataset.screen === scene;
    el.hidden = !active;
    if (active) {
      const focusEl = el.querySelector('[data-focus]');
      if (focusEl) requestAnimationFrame(() => focusEl.focus({ preventScroll: true }));
    }
  }
  if (scene === SCENES.PLAYING) {
    // Return focus to the page so keyboard play never activates a hidden button.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  }
}

function fillTally(state) {
  const s = state.lastLevelScore;
  if (!s) return;
  dom.doneTally.innerHTML = '';
  const rows = [
    ['Moves', state.moves],
    ['Movement bonus', s.base], ['Time bonus', s.timeBonus], ['Mainspring bonus', s.healthBonus],
    ['Level total', s.total], ['Score', state.score]
  ];
  for (const [label, value] of rows) {
    const dt = document.createElement('dt'); dt.textContent = label;
    const dd = document.createElement('dd'); dd.textContent = `+${value}`;
    if (label === 'Score' || label === 'Moves') dd.textContent = String(value);
    dom.doneTally.append(dt, dd);
  }
}

function fillStats(container, items) {
  if (!container) return;
  container.innerHTML = '';
  for (const [label, value] of items) {
    const chip = document.createElement('div');
    chip.className = 'stat-chip';
    const span = document.createElement('span'); span.textContent = label;
    const strong = document.createElement('strong'); strong.textContent = value;
    chip.append(span, strong);
    container.append(chip);
  }
}

function onScene(scene, state) {
  dom.body.dataset.scene = scene;
  dom.body.dataset.theme = scene === SCENES.MENU ? 'menu' : state.level.theme;
  showScreen(scene);
  if (scene === SCENES.MENU) {
    renderMenuBest();
    renderMenuLevels();
  } else if (scene === SCENES.PAUSED) {
    announce('Game paused.');
    fillStats(dom.pauseStats, [
      ['Level', `${state.level.id} / ${LEVELS.length}`],
      ['Balanced', `${balancedCount(state.sums, state.targets)} / ${state.columns}`],
      ['Moves', String(state.moves)],
      ['Elapsed', `${state.levelTime.toFixed(1)}s`]
    ]);
  } else if (scene === SCENES.LEVEL_DONE) {
    saveBestScore(state.score);
    dom.doneEyebrow.textContent = `Level ${state.level.id} of ${LEVELS.length} complete`;
    fillTally(state);
    const next = LEVELS[state.levelIndex + 1];
    dom.doneNext.textContent = next ? `Next: ${next.name} (${next.difficulty}) — ${next.blurb}` : '';
  } else if (scene === SCENES.OVER) {
    const { best, isNew } = saveBestScore(state.score);
    const snap = state.loseReason === 'mainspring';
    if (dom.overEyebrow) dom.overEyebrow.textContent = snap ? '⚠ Mainspring Failure' : '⏱ Time / Lock Failure';
    dom.overTitle.textContent = snap ? 'Mainspring Snapped' : 'Ledger Locked';
    dom.overDetail.textContent = state.loseDetail;
    fillStats(dom.overStats, [
      ['Level', `${state.level.id} / ${LEVELS.length}`],
      ['Balanced', `${balancedCount(state.sums, state.targets)} / ${state.columns}`],
      ['Moves', String(state.moves)],
      ['Elapsed', `${state.levelTime.toFixed(1)}s`]
    ]);
    dom.overScore.textContent = String(state.score);
    if (dom.overBest) {
      dom.overBest.hidden = best <= 0;
      dom.overBest.textContent = isNew ? `New best score: ${best}` : `Best score: ${best}`;
    }
  } else if (scene === SCENES.WIN) {
    const { best, isNew } = saveBestScore(state.score);
    dom.winScore.textContent = String(state.score);
    fillStats(dom.winStats, [
      ['Movements', `${LEVELS.length} / ${LEVELS.length}`],
      ['Total Moves', String(state.totalMoves)],
      ['Total Time', `${state.totalTime.toFixed(1)}s`]
    ]);
    if (dom.winBest) {
      dom.winBest.hidden = best <= 0;
      dom.winBest.textContent = isNew ? `★ New best score: ${best}` : `Best score: ${best}`;
    }
  }
}

const hudCache = {};
let lastDisplayedScore = 0;
function triggerAnim(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
function setText(el, key, value) {
  if (hudCache[key] !== value) { hudCache[key] = value; el.textContent = value; }
}

function onHud(state) {
  if (!state.water) return;
  setText(dom.hudLevel, 'level', `${state.level.id} / ${LEVELS.length}`);
  const dotsKey = `${state.levelIndex}:${state.scene}`;
  if (hudCache.dots !== dotsKey && dom.hudLevelDots) {
    hudCache.dots = dotsKey;
    dom.hudLevelDots.innerHTML = '';
    for (let i = 0; i < LEVELS.length; i++) {
      const dot = document.createElement('span');
      const done = state.scene === SCENES.WIN || i < state.levelIndex || (state.scene === SCENES.LEVEL_DONE && i === state.levelIndex);
      const current = !done && i === state.levelIndex;
      dot.className = `level-dot${done ? ' done' : current ? ' current' : ''}`;
      dom.hudLevelDots.append(dot);
    }
  }
  setText(dom.hudName, 'name', state.level.name);
  const bCount = balancedCount(state.sums, state.targets);
  setText(dom.hudBalanced, 'balanced', `${bCount} / ${state.columns}`);
  dom.hudBalanced.classList.toggle('ok', state.columns > 0 && bCount === state.columns);
  setText(dom.hudMoves, 'moves', String(state.moves));
  if (state.score > lastDisplayedScore && dom.hudScorePop) {
    dom.hudScorePop.textContent = `+${state.score - lastDisplayedScore}`;
    triggerAnim(dom.hudScorePop, 'active');
    triggerAnim(dom.hudScore, 'bump');
  }
  lastDisplayedScore = state.score;
  setText(dom.hudScore, 'score', String(state.score));
  setText(dom.hudTimer, 'timer', `${Math.max(0, state.timeLeft).toFixed(1)}s`);
  dom.hudTimer.classList.toggle('warn', state.timeLeft <= 10);
  if (dom.hudTimerBar) {
    const tPct = state.level.timeLimit > 0 ? Math.max(0, Math.min(100, (state.timeLeft / state.level.timeLimit) * 100)) : 0;
    dom.hudTimerBar.style.width = `${tPct.toFixed(1)}%`;
    dom.hudTimerBar.classList.toggle('warn', state.timeLeft <= 10);
  }
  const w = state.water;
  setText(dom.hudWater, 'water', w.dryCount > 0 ? `${Math.ceil(w.timer)}s${w.finalPhase ? ' ×2' : ''}` : 'flooded');
  dom.hudWater.classList.toggle('warn', w.dryCount > 0 && w.timer <= 3);
  if (dom.hudWaterBar) {
    const span = w.rises === 0 ? state.level.water.firstRise : w.interval;
    const pct = w.dryCount > 0 && span > 0 ? Math.max(0, Math.min(100, (w.timer / span) * 100)) : 0;
    dom.hudWaterBar.style.width = `${pct.toFixed(1)}%`;
    dom.hudWaterBar.classList.toggle('warn', w.dryCount > 0 && w.timer <= 3);
    dom.hudWaterBar.classList.toggle('racing', w.dryCount > 0 && w.finalPhase);
  }
  const hearts = `${state.health}/${state.maxHealth}`;
  if (hudCache.hearts !== hearts) {
    hudCache.hearts = hearts;
    dom.hudHealth.innerHTML = '';
    for (let i = 0; i < state.maxHealth; i++) {
      const span = document.createElement('span');
      span.className = i < state.health ? 'heart' : 'heart empty';
      span.textContent = '♥';
      dom.hudHealth.append(span);
    }
    dom.hudHealth.setAttribute('aria-label', `Health ${state.health} of ${state.maxHealth}`);
  }
  if (state.scene === SCENES.LEVEL_DONE) {
    const held = state.autoAdvancePaused;
    setText(dom.doneAuto, 'auto', held ? 'Auto-advance held.' : `Continuing automatically in ${Math.max(0, Math.ceil(state.levelDoneTimer))}s…`);
    if (dom.btnHoldAuto) setText(dom.btnHoldAuto, 'holdBtn', held ? 'Resume Timer' : 'Hold Timer');
  }
}

const audio = createAudio();
function syncSoundBtn() {
  if (!dom.btnSound) return;
  const muted = audio.isMuted();
  dom.btnSound.textContent = muted ? '✕' : '♪';
  dom.btnSound.classList.toggle('muted', muted);
  dom.btnSound.setAttribute('aria-pressed', String(muted));
  dom.btnSound.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
}
syncSoundBtn();
if (dom.btnSound) dom.btnSound.addEventListener('click', () => { audio.toggleMute(); syncSoundBtn(); });

let helpResumes = false;
function openHelp() {
  if (!dom.screenHelp || !dom.screenHelp.hidden) return;
  helpResumes = game.state.scene === SCENES.PLAYING;
  if (helpResumes) game.pauseIfPlaying();
  dom.screenHelp.hidden = false;
  if (dom.btnHelpClose) requestAnimationFrame(() => dom.btnHelpClose.focus({ preventScroll: true }));
}
function closeHelp() {
  if (!dom.screenHelp || dom.screenHelp.hidden) return;
  dom.screenHelp.hidden = true;
  if (helpResumes && game.state.scene === SCENES.PAUSED) game.handle({ type: 'resume' });
  helpResumes = false;
}
if (dom.btnHelp) dom.btnHelp.addEventListener('click', openHelp);
if (dom.btnHelpClose) dom.btnHelpClose.addEventListener('click', closeHelp);
if (dom.screenHelp) dom.screenHelp.addEventListener('click', (e) => { if (e.target === dom.screenHelp) closeHelp(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && dom.screenHelp && !dom.screenHelp.hidden) {
    e.stopImmediatePropagation();
    closeHelp();
  }
}, true);

function haptic(events) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  for (const ev of events) {
    if (ev.type === 'slip') { try { navigator.vibrate(45); } catch {} return; }
    if (ev.type === 'lock') { try { navigator.vibrate(25); } catch {} return; }
    if (ev.type === 'colBalanced') { try { navigator.vibrate(15); } catch {} return; }
    if (ev.type === 'move') { try { navigator.vibrate(8); } catch {} return; }
  }
}

function announceEvents(events) {
  for (const ev of events) {
    if (ev.type === 'colBalanced') announce(`Column ${ev.col + 1} balanced.`);
    else if (ev.type === 'lock') announce(`Rod ${ev.rod + 1} locked by rising water.`);
    else if (ev.type === 'slip') announce(`Mainspring coil slipped on rod ${ev.rod + 1}. One heart lost.`);
    else if (ev.type === 'riseSoon') announce('Water rising soon.');
    else if (ev.type === 'finalPhase') announce('Water speed doubled!');
    else if (ev.type === 'ledgerWarn') announce('Ten seconds remaining.');
    else if (ev.type === 'levelComplete') announce('Level complete.');
    else if (ev.type === 'victory') announce('Victory! All six movements balanced.');
    else if (ev.type === 'lose') announce('Game over.');
  }
}

const game = new Game({
  renderer,
  hooks: {
    onScene,
    onHud,
    onEvents: (events) => {
      audio.playEvents(events);
      haptic(events);
      announceEvents(events);
    }
  },
  raf: window.requestAnimationFrame.bind(window)
});

createInput({ root: document.body, canvas: dom.canvas, win: window }, (action) => {
  if (action.type === 'point') {
    const cell = renderer.cellAt(game.state, action.x, action.y);
    if (cell) game.handle({ type: 'cell', rod: cell.rod, col: cell.col });
    return;
  }
  game.handle(action);
});

dom.canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || game.state.scene !== SCENES.PLAYING) {
    renderer.setHover(null);
    return;
  }
  const rect = dom.canvas.getBoundingClientRect();
  const cell = renderer.cellAt(game.state, e.clientX - rect.left, e.clientY - rect.top);
  renderer.setHover(cell);
  if (!cell) {
    dom.canvas.style.cursor = 'default';
  } else if (cell.rod !== null && game.state.beads[cell.rod]?.locked) {
    dom.canvas.style.cursor = 'not-allowed';
  } else {
    dom.canvas.style.cursor = 'pointer';
  }
});
dom.canvas.addEventListener('pointerleave', () => renderer.setHover(null));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.pauseIfPlaying();
});

game.start();

// Exposed only for automated browser tests; not used by the game itself.
if (new URLSearchParams(location.search).has('test')) window.__horology = game;
