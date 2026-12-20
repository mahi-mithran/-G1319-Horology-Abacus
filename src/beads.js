// Bead values, sliding, column sums and the balance check.

const SLIDE_SPEED = 14; // columns per second for the visual slide

export function computeTargets(level) {
  const targets = new Array(level.columns).fill(0);
  level.solution.forEach((col, rod) => { targets[col] += level.values[rod]; });
  return targets;
}

export function createBeads(level) {
  return level.values.map((value, rod) => {
    const col = clampCol(level.start[rod], level.columns);
    return { rod, value, col, pos: col, locked: false };
  });
}

export function clampCol(col, columns) {
  return Math.max(0, Math.min(columns - 1, Math.round(col)));
}

// Returns true if the bead actually moved.
export function slideTo(bead, col, columns) {
  if (bead.locked) return false;
  const next = clampCol(col, columns);
  if (next === bead.col) return false;
  bead.col = next;
  return true;
}

export function slideBy(bead, delta, columns) {
  return slideTo(bead, bead.col + delta, columns);
}

export function updateBeads(beads, dt) {
  for (const b of beads) {
    const diff = b.col - b.pos;
    const step = SLIDE_SPEED * dt;
    b.pos = Math.abs(diff) <= step ? b.col : b.pos + Math.sign(diff) * step;
  }
}

export function allSettled(beads) {
  return beads.every((b) => b.pos === b.col);
}

export function columnSums(beads, columns) {
  const sums = new Array(columns).fill(0);
  for (const b of beads) sums[b.col] += b.value;
  return sums;
}

export function isBalanced(beads, targets) {
  const sums = columnSums(beads, targets.length);
  return sums.every((s, i) => s === targets[i]);
}

export function balancedCount(sums, targets) {
  let count = 0;
  for (let i = 0; i < targets.length; i++) {
    if (sums[i] === targets[i]) count++;
  }
  return count;
}

// Can the unlocked beads still be arranged so every column hits its target?
// Small backtracking search; levels are at most 8 rods x 7 columns.
export function isSolvable(beads, targets) {
  const need = targets.slice();
  const free = [];
  for (const b of beads) {
    if (b.locked) need[b.col] -= b.value;
    else free.push(b.value);
  }
  if (need.some((n) => n < 0)) return false;
  const remaining = free.reduce((a, v) => a + v, 0);
  if (need.reduce((a, v) => a + v, 0) !== remaining) return false;
  free.sort((a, b) => b - a);
  const search = (i) => {
    if (i === free.length) return need.every((n) => n === 0);
    const v = free[i];
    for (let c = 0; c < need.length; c++) {
      if (need[c] >= v) {
        need[c] -= v;
        if (search(i + 1)) { need[c] += v; return true; }
        need[c] += v;
      }
    }
    return false;
  };
  return search(0);
}
