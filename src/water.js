// Rising water: every interval it drowns the lowest dry rod's lever and locks that bead.

export function createWater(level, rodCount) {
  const cfg = level.water;
  return {
    baseInterval: cfg.interval,
    interval: cfg.interval,
    timer: cfg.firstRise,
    finalAfterRises: cfg.finalAfterRises,
    finalPhase: false,
    rises: 0,
    dryCount: rodCount    // rods 0 .. dryCount-1 are above water
  };
}

// Advances the water. Returns a list of events: {type:'lock', rod} and {type:'finalPhase'}.
export function updateWater(water, beads, dt) {
  const events = [];
  if (water.dryCount <= 0) return events;

  water.timer -= dt;
  while (water.timer <= 0 && water.dryCount > 0) {
    const rod = water.dryCount - 1;
    water.dryCount -= 1;
    water.rises += 1;
    beads[rod].locked = true;
    events.push({ type: 'lock', rod });

    if (!water.finalPhase && water.finalAfterRises !== null && water.rises >= water.finalAfterRises) {
      water.finalPhase = true;
      water.interval = water.baseInterval / 2;
      events.push({ type: 'finalPhase' });
    }
    water.timer += water.interval;
  }
  return events;
}

export function isRodDry(water, rod) {
  return rod < water.dryCount;
}

// Seconds until the next rise, or Infinity when everything is submerged.
export function timeToRise(water) {
  return water.dryCount > 0 ? Math.max(0, water.timer) : Infinity;
}
