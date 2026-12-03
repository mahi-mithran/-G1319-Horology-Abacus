// Mainspring coils: spawn on a dry cell, flash a warning, then slip any bead still on it.

export function createCoils(level) {
  const cfg = level.coils;
  return {
    cfg,
    list: [],
    spawnTimer: cfg ? cfg.firstDelay : Infinity,
    nextId: 1
  };
}

// Grace time a player gets, after a coil resolves, to slide a bead back before its rod drowns.
const LOCK_GRACE = 2.5;

function pickCell(coils, beads, rodRange, columns, rng) {
  if (rodRange <= 0) return null;
  const taken = new Set(coils.list.map((c) => `${c.rod}:${c.col}`));
  for (let attempt = 0; attempt < 12; attempt++) {
    const rod = Math.floor(rng() * rodRange);
    // Most coils threaten a bead directly; some land on empty cells as a feint.
    const col = rng() < 0.7 ? beads[rod].col : Math.floor(rng() * columns);
    const key = `${rod}:${col}`;
    if (!taken.has(key)) return { rod, col };
  }
  return null;
}

// Returns events: {type:'coilSpawn', rod, col}, {type:'slip', rod, from, to, damage},
// {type:'coilMiss', rod, col}, {type:'coilFizzle', rod, col}.
// timeToRise: seconds until the water drowns the lowest dry rod. Coils never spawn on
// that rod if their warning would end too close to the lock, so a dodge is always fair.
export function updateCoils(coils, beads, dryCount, columns, rng, dt, timeToRise = Infinity) {
  const events = [];
  const cfg = coils.cfg;
  if (!cfg) return events;

  // Coils on rods that went under water fizzle out.
  coils.list = coils.list.filter((c) => {
    if (c.rod >= dryCount) { events.push({ type: 'coilFizzle', rod: c.rod, col: c.col }); return false; }
    return true;
  });

  for (const c of coils.list) c.t -= dt;

  const survivors = [];
  for (const c of coils.list) {
    if (c.t > 0) { survivors.push(c); continue; }
    const bead = beads[c.rod];
    if (!bead.locked && bead.col === c.col) {
      let dir = rng() < 0.5 ? -1 : 1;
      let to = c.col + dir * cfg.slip;
      if (to < 0 || to >= columns) { dir = -dir; to = c.col + dir * cfg.slip; }
      to = Math.max(0, Math.min(columns - 1, to));
      bead.col = to;
      events.push({ type: 'slip', rod: c.rod, from: c.col, to, damage: 1 });
    } else {
      events.push({ type: 'coilMiss', rod: c.rod, col: c.col });
    }
  }
  coils.list = survivors;

  if (dryCount > 0) {
    coils.spawnTimer -= dt;
    if (coils.spawnTimer <= 0) {
      coils.spawnTimer = cfg.period;
      if (coils.list.length < cfg.max) {
        const rodRange = timeToRise < cfg.warn + LOCK_GRACE ? dryCount - 1 : dryCount;
        const cell = pickCell(coils, beads, rodRange, columns, rng);
        if (cell) {
          coils.list.push({ id: coils.nextId++, rod: cell.rod, col: cell.col, t: cfg.warn, warn: cfg.warn });
          events.push({ type: 'coilSpawn', rod: cell.rod, col: cell.col });
        }
      }
    }
  }
  return events;
}
