// Headless tests for Horology Abacus. Run with:  node tests/headless-test.mjs
// Drives the real Game class with simulated frames and scripted "players".

import { Game, SCENES } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { computeTargets, isSolvable, createBeads } from '../src/beads.js';

const DT = 1 / 60;
let failures = 0;
const results = [];
function check(name, cond, info = '') {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
  if (!cond) failures++;
}

function makeGame(seed = 12345) {
  const scenes = [];
  const game = new Game({ seed, hooks: { onScene: (s) => scenes.push(s) } });
  return { game, scenes };
}

// A careful bot: fixes the lowest unsolved dry rod first, dodges coils unless the
// drowning rod needs the time, and uses the level's intended solution.
// mode 'keys': one arrow/W/S press per action. mode 'mouse': one click per action.
function makeBot(mode = 'keys', gap = 0.25) {
  return function botStep(game) {
    const s = game.state;
    const sol = s.level.solution;
    const dry = s.water.dryCount;
    const threatened = (rod, col) => s.coils.list.some((c) => c.rod === rod && c.col === col);
    const moveToward = (r, col) => {
      if (mode === 'mouse') return { type: 'cell', rod: r, col };
      if (s.selected !== r) return { type: s.selected < r ? 'down' : 'up' };
      return { type: col > s.beads[r].col ? 'right' : 'left' };
    };

    // Urgency: the drowning rod is wrong and there is barely time to fix it.
    const low = dry - 1;
    if (low >= 0 && s.beads[low].col !== sol[low]) {
      const actions = mode === 'mouse' ? 1 : Math.abs(s.beads[low].col - sol[low]) + Math.abs(s.selected - low);
      if (s.water.timer < (actions + 2) * gap + 0.4 && !threatened(low, sol[low])) return moveToward(low, sol[low]);
    }
    // Dodge: a bead sitting on a warned cell.
    for (const c of s.coils.list) {
      const b = s.beads[c.rod];
      if (!b.locked && b.col === c.col) {
        const options = [c.col - 1, c.col + 1].filter((x) => x >= 0 && x < s.columns && !threatened(c.rod, x));
        const target = options.sort((a, z) => Math.abs(a - sol[c.rod]) - Math.abs(z - sol[c.rod]))[0];
        if (target === undefined) continue;
        if (mode === 'mouse') return { type: 'cell', rod: c.rod, col: target };
        return moveToward(c.rod, target);
      }
    }
    // Fix the lowest dry rod not in place.
    for (let r = dry - 1; r >= 0; r--) {
      const b = s.beads[r];
      if (b.col === sol[r]) continue;
      const dest = mode === 'mouse' ? sol[r] : b.col + Math.sign(sol[r] - b.col);
      if (threatened(r, dest)) continue;
      return moveToward(r, sol[r]);
    }
    return null;
  };
}
const botStep = makeBot('keys', 0.25);

function playLevel(game, { actionGap = 0.25, maxTime = 200, bot = null } = {}) {
  bot = bot || makeBot('keys', actionGap);
  let t = 0, acc = 0;
  const startIndex = game.state.levelIndex;
  while (game.state.scene === SCENES.PLAYING && game.state.levelIndex === startIndex && t < maxTime) {
    acc += DT;
    if (acc >= actionGap) {
      acc = 0;
      const a = bot(game);
      if (a) game.handle(a);
    }
    game.tick(DT);
    t += DT;
  }
  return t;
}

// ---- 1. Level data sanity ---------------------------------------------
check('exactly 6 levels', LEVELS.length === 6);
for (const L of LEVELS) {
  const targets = computeTargets(L);
  const beads = createBeads(L);
  const startSums = new Array(L.columns).fill(0);
  L.start.forEach((c, i) => { startSums[c] += L.values[i]; });
  check(`L${L.id} data shapes`, L.values.length === L.solution.length && L.values.length === L.start.length &&
    L.solution.every((c) => c >= 0 && c < L.columns) && L.start.every((c) => c >= 0 && c < L.columns));
  check(`L${L.id} solvable from start`, isSolvable(beads, targets));
  check(`L${L.id} not pre-solved`, startSums.some((s, i) => s !== targets[i]));
  check(`L${L.id} every column has a target`, targets.every((t) => t > 0), `targets ${targets.join(',')}`);
}
const ids = LEVELS.map((l) => `${l.columns}x${l.values.length}`);
check('unique layouts per level', new Set(ids).size === 6, ids.join(' '));
check('unique themes per level', new Set(LEVELS.map((l) => l.theme)).size === 6);
check('unique movement themes per level', new Set(LEVELS.map((l) => l.movement)).size === 6);

// ---- 2. Full flow: start -> 6 levels -> victory -----------------------
{
  const { game, scenes } = makeGame(777);
  check('starts on menu', game.state.scene === SCENES.MENU);
  game.handle({ type: 'start' });
  check('start -> playing L1', game.state.scene === SCENES.PLAYING && game.state.levelIndex === 0);
  const times = [];
  for (let i = 0; i < 6; i++) {
    const t = playLevel(game);
    times.push(`L${i + 1}:${t.toFixed(1)}s hp${game.state.health} left${game.state.timeLeft.toFixed(1)}s`);
    if (i < 5) {
      check(`L${i + 1} completes -> levelDone`, game.state.scene === SCENES.LEVEL_DONE, game.state.loseDetail);
      if (i % 2 === 0) game.handle({ type: 'continue' });
      else { for (let k = 0; k < 6 * 60; k++) game.tick(DT); } // auto-advance path
      check(`advances to L${i + 2}`, game.state.scene === SCENES.PLAYING && game.state.levelIndex === i + 1);
    }
  }
  check('reaches victory screen', game.state.scene === SCENES.WIN, times.join(' | '));
  check('score > 0 at victory', game.state.score > 0, `score ${game.state.score}`);
  check('scene sequence included all scene types used', ['menu', 'playing', 'levelDone', 'win'].every((x) => scenes.includes(x)));
}

// ---- 3. Winnability across seeds and slower reaction ------------------
for (const [mode, gap] of [['keys', 0.25], ['keys', 0.35], ['keys', 0.45], ['mouse', 0.6], ['mouse', 0.9]]) {
  let wins = 0; const N = 40; const fails = [];
  for (let seed = 1; seed <= N; seed++) {
    const { game } = makeGame(seed * 101);
    game.handle({ type: 'start' });
    for (let i = 0; i < 6; i++) {
      playLevel(game, { actionGap: gap, bot: makeBot(mode, gap) });
      if (game.state.scene === SCENES.LEVEL_DONE) game.handle({ type: 'continue' });
      else break;
    }
    if (game.state.scene === SCENES.WIN) wins++;
    else fails.push(`seed${seed * 101}@L${game.state.levelIndex + 1}:${game.state.loseReason}`);
  }
  check(`full 6-level run won, ${mode} @ 1 action/${gap}s (${N} seeds)`, wins === N,
    `${wins}/${N} won${fails.length ? ' ; fails ' + fails.slice(0, 4).join(' ') : ''}`);
}

// ---- 4. Game over by timeout ------------------------------------------
{
  // L4: water only drowns 5 of 6 rods before the 56 s ledger. Keep every rod correct
  // except the top one, so the level stays solvable but never balances.
  const { game } = makeGame(4);
  game.handle({ type: 'start' });
  game.loadLevel(3);
  const sol = game.state.level.solution;
  const lazy = (g) => {
    const s = g.state;
    for (const c of s.coils.list) {
      const b = s.beads[c.rod];
      if (b.locked || b.col !== c.col) continue;
      const opts = [c.col - 1, c.col + 1, c.col - 2, c.col + 2].filter((x) => x >= 0 && x < s.columns &&
        !(c.rod === 0 && x === sol[0]) && !s.coils.list.some((o) => o.rod === c.rod && o.col === x));
      if (opts.length) return { type: 'cell', rod: c.rod, col: opts[0] };
    }
    for (let r = s.water.dryCount - 1; r >= 1; r--) {
      if (s.beads[r].col !== sol[r] && !s.coils.list.some((o) => o.rod === r && o.col === sol[r])) return { type: 'cell', rod: r, col: sol[r] };
    }
    if (s.beads[0].col === sol[0]) return { type: 'cell', rod: 0, col: (sol[0] + 1) % s.columns };
    return null;
  };
  playLevel(game, { bot: lazy, actionGap: 0.2 });
  check('timeout -> game over (ledger)', game.state.scene === SCENES.OVER && game.state.loseReason === 'ledger' &&
    game.state.timeLeft === 0, `reason=${game.state.loseReason} timeLeft=${game.state.timeLeft} detail=${game.state.loseDetail}`);
}

// ---- 5. Game over by losing all health --------------------------------
{
  // L6 with a "reckless" bot that slides beads onto warned coil cells.
  const { game } = makeGame(99);
  game.handle({ type: 'start' });
  game.loadLevel(5);
  // Keeps the lower rods correct (so the ledger stays solvable) but walks into every coil.
  const reckless = (g) => {
    const c = g.state.coils.list.find((k) => !g.state.beads[k.rod].locked && g.state.beads[k.rod].col !== k.col);
    if (c) return { type: 'cell', rod: c.rod, col: c.col };
    const s = g.state; const sol = s.level.solution;
    if (s.coils.list.some((k) => s.beads[k.rod].col === k.col)) return null; // wait for the slip
    for (let r = s.water.dryCount - 1; r >= 1; r--) if (s.beads[r].col !== sol[r]) return { type: 'cell', rod: r, col: sol[r] };
    if (s.beads[0].col === sol[0]) return { type: 'cell', rod: 0, col: (sol[0] + 1) % s.columns };
    return null;
  };
  let hits = 0;
  const before = game.state.health;
  playLevel(game, { bot: reckless, actionGap: 0.15 });
  hits = before - game.state.health;
  check('health loss -> game over (mainspring)', game.state.scene === SCENES.OVER && game.state.loseReason === 'mainspring',
    `reason=${game.state.loseReason} healthLost=${hits}`);
}

// ---- 6. Ledger lock: a drowned rod frozen in an impossible spot ------
{
  const { game } = makeGame(5);
  game.handle({ type: 'start' });
  // L1 bottom rod (value 2) belongs in column 0; leave it in column 2 where target is 1.
  game.handle({ type: 'cell', rod: 3, col: 2 });
  for (let k = 0; k < 21 * 60 && game.state.scene === SCENES.PLAYING; k++) game.tick(DT);
  check('impossible lock -> game over (ledger) immediately on lock', game.state.scene === SCENES.OVER &&
    game.state.loseReason === 'ledger' && game.state.levelTime > 19.9 && game.state.levelTime < 20.2,
  `t=${game.state.levelTime.toFixed(2)}`);
}

// ---- 7. Pause freezes timer, water and coils ---------------------------
{
  const { game } = makeGame(3);
  game.handle({ type: 'start' });
  game.loadLevel(4); // has coils
  for (let k = 0; k < 5 * 60; k++) game.tick(DT);
  const s = game.state;
  const snap = () => JSON.stringify({ t: s.timeLeft, w: s.water.timer, d: s.water.dryCount,     c: s.coils.list.map((c) => c.t), sp: s.coils.spawnTimer, lt: s.levelTime });
  check('coils active before pause', s.coils.list.length > 0 || s.coils.spawnTimer < s.level.coils.firstDelay);
  game.handle({ type: 'pause' });
  check('Esc/pause -> paused', s.scene === SCENES.PAUSED);
  const a = snap();
  for (let k = 0; k < 30 * 60; k++) game.tick(DT);
  const b = snap();
  check('timer/water/coils frozen for 30s of paused frames', a === b);
  game.handle({ type: 'left' });
  check('moves ignored while paused', snap() === b);
  game.handle({ type: 'pause' });
  check('pause again -> resume', s.scene === SCENES.PLAYING);
  game.tick(DT);
  check('timer runs after resume', s.timeLeft < JSON.parse(b).t);
}

// ---- 8. Restart and return to menu ------------------------------------
{
  const { game } = makeGame(8);
  game.handle({ type: 'start' });
  playLevel(game);
  game.handle({ type: 'continue' });
  playLevel(game);
  game.handle({ type: 'continue' });
  for (let k = 0; k < 15 * 60; k++) game.tick(DT); // let L3 run: water/coils move
  const s = game.state;
  const scoreBefore = s.score;
  game.handle({ type: 'restart' });
  check('restart -> L1 playing', s.scene === SCENES.PLAYING && s.levelIndex === 0, `idx ${s.levelIndex}`);
  check('restart resets score', s.score === 0, `was ${scoreBefore}`);
  check('restart resets health/timer/water', s.health === s.maxHealth && s.timeLeft === LEVELS[0].timeLimit &&
    s.water.dryCount === LEVELS[0].values.length && s.water.rises === 0);
  check('restart: no duplicated beads/coils', s.beads.length === LEVELS[0].values.length && s.coils.list.length === 0 &&
    s.beads.every((b, i) => b.col === LEVELS[0].start[i] && !b.locked));
  game.handle({ type: 'menu' });
  check('menu action -> menu scene', s.scene === SCENES.MENU);
  for (let k = 0; k < 60; k++) game.tick(DT);
  check('menu: nothing simulated', s.beads.length === 0 && s.water === null);
  game.handle({ type: 'start' });
  check('start again from menu -> fresh L1', s.scene === SCENES.PLAYING && s.levelIndex === 0 && s.score === 0);
}

// ---- 9. Retry level keeps prior score -----------------------------------
{
  const { game } = makeGame(9);
  game.handle({ type: 'start' });
  playLevel(game);
  const scoreAfterL1 = game.state.score;
  game.handle({ type: 'continue' });
  for (let k = 0; k < 200 * 60 && game.state.scene === SCENES.PLAYING; k++) game.tick(DT); // idle until lose
  check('idle on L2 -> game over', game.state.scene === SCENES.OVER);
  game.handle({ type: 'retry' });
  check('retry -> same level, score restored', game.state.levelIndex === 1 && game.state.score === scoreAfterL1 &&
    game.state.scene === SCENES.PLAYING);
}

// ---- 10. Single rAF loop across restarts and transitions --------------
{
  const queue = [];
  const raf = (cb) => { queue.push(cb); return queue.length; };
  const game = new Game({ seed: 1, raf });
  game.start(); game.start(); game.start();
  check('start() three times -> one pending frame', queue.length === 1);
  let maxPending = 0, ts = 0;
  for (let frame = 0; frame < 2000; frame++) {
    const cbs = queue.splice(0);
    maxPending = Math.max(maxPending, cbs.length);
    ts += 16.7;
    cbs.forEach((cb) => cb(ts));
    if (frame === 10) game.handle({ type: 'start' });
    if (frame === 300) game.handle({ type: 'restart' });
    if (frame === 600) game.handle({ type: 'menu' });
    if (frame === 650) game.handle({ type: 'start' });
    if (frame === 900) game.handle({ type: 'pause' });
    if (frame === 950) game.handle({ type: 'pause' });
    if (frame === 1200) game.loadLevel(5);
    if (frame === 1500) game.handle({ type: 'restart' });
  }
  check('never more than one rAF callback per frame', maxPending === 1, `max ${maxPending}`);
  // Capped delta: a 10 s gap between frames advances at most 0.05 s.
  const before = game.state.timeLeft;
  const cbs = queue.splice(0); cbs.forEach((cb) => cb(ts + 10000));
  check('delta time capped at 50 ms', Math.abs(before - game.state.timeLeft) <= 0.0501, `${(before - game.state.timeLeft).toFixed(4)}`);
}

// ---- 11. Beads cannot leave the rod area ------------------------------
{
  const { game } = makeGame(11);
  game.handle({ type: 'start' });
  for (let k = 0; k < 20; k++) game.handle({ type: 'left' });
  const b = game.state.beads[game.state.selected];
  check('bead clamps at column 0', b.col === 0);
  for (let k = 0; k < 20; k++) game.handle({ type: 'right' });
  check('bead clamps at last column', b.col === game.state.columns - 1);
  game.handle({ type: 'cell', rod: 0, col: 99 });
  check('cell click out of range clamps', game.state.beads[0].col === game.state.columns - 1);
  game.handle({ type: 'cell', rod: 99, col: 0 });
  check('invalid rod ignored', game.state.beads.length === LEVELS[0].values.length);
}

// ---- 12. Water: every 10 s locks the lowest dry rod -------------------
{
  const { game } = makeGame(12);
  game.handle({ type: 'start' });
  game.loadLevel(5);
  const s = game.state;
  // Pre-place every bead correctly except the top one so nothing makes the level unsolvable.
  s.level.solution.forEach((c, r) => { if (r > 0) { s.beads[r].col = c; s.beads[r].pos = c; } });
  s.beads[0].col = (s.level.solution[0] + 1) % s.columns; s.beads[0].pos = s.beads[0].col;
  s.coils.cfg = null; // isolate the water rule
  const lockTimes = [];
  let last = s.water.dryCount;
  for (let k = 0; k < 70 * 60 && s.scene === SCENES.PLAYING; k++) {
    game.tick(DT);
    if (s.water.dryCount !== last) { lockTimes.push(s.levelTime.toFixed(1)); last = s.water.dryCount; }
  }
  check('L6 water locks at 10..50 s then double speed (55,60,65)',
    lockTimes.slice(0, 7).join(',') === '10.0,20.0,30.0,40.0,50.0,55.0,60.0', lockTimes.join(','));
  check('locks lowest rods first', s.beads.slice(1).every((b) => b.locked));
}

console.log(results.join('\n'));
console.log(`\n${results.length - failures}/${results.length} checks passed`);
process.exit(failures ? 1 : 0);
