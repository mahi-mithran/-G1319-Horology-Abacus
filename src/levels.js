// All six levels as pure data. Adding a level only touches this file.
//
// Rods are listed top (index 0) to bottom (last index). Water rises from the
// bottom, so the last rod is the first one to be drowned and locked.
// `solution` is one valid placement per rod; column targets are derived from it,
// so every level is solvable by construction. `start` is where beads begin.

export const LEVELS = [
  {
    id: 1,
    name: 'Apprentice Escapement',
    difficulty: 'Tutorial',
    blurb: 'Slide each bead so every column matches its ledger. Water drowns the lowest lever first — fix the bottom rods early.',
    theme: 'brass-teal',
    movement: 'steady',
    columns: 3,
    values: [3, 1, 4, 2],
    solution: [0, 2, 1, 0],
    start: [2, 0, 0, 1],
    timeLimit: 75,
    water: { firstRise: 20, interval: 10, finalAfterRises: null },
    coils: null,
    palette: {
      bgTop: '#0d2a2c', bgBottom: '#05110f', gear: '#2f5e57', brass: '#c9a24a',
      accent: '#4fd1c5', bead: '#e8c36a', water: 'rgba(56, 178, 172, 0.42)', waterEdge: '#7ee8df'
    }
  },
  {
    id: 2,
    name: 'Plum Ratchet',
    difficulty: 'Easy+',
    blurb: 'Four columns, five rods, a little less time. The ratchet ticks; the water does not wait.',
    theme: 'plum',
    movement: 'tick',
    columns: 4,
    values: [5, 2, 3, 1, 4],
    solution: [1, 3, 0, 2, 1],
    start: [0, 0, 3, 3, 2],
    timeLimit: 70,
    water: { firstRise: 12, interval: 10, finalAfterRises: null },
    coils: null,
    palette: {
      bgTop: '#2a1230', bgBottom: '#0e0512', gear: '#5a3466', brass: '#d0a35c',
      accent: '#d58cf0', bead: '#f0c27a', water: 'rgba(120, 90, 200, 0.42)', waterEdge: '#b9a4ff'
    }
  },
  {
    id: 3,
    name: 'Copper Mainspring',
    difficulty: 'Medium',
    blurb: 'A mainspring coil appears. When a cell flashes red, slide the bead off it before the coil slips.',
    theme: 'copper-red',
    movement: 'swing',
    columns: 4,
    values: [4, 6, 1, 3, 2, 5],
    solution: [2, 0, 3, 1, 2, 0],
    start: [0, 2, 1, 3, 0, 3],
    timeLimit: 66,
    water: { firstRise: 10, interval: 10, finalAfterRises: null },
    coils: { max: 1, period: 8, warn: 3.0, slip: 1, firstDelay: 6 },
    palette: {
      bgTop: '#30140c', bgBottom: '#120604', gear: '#6b3322', brass: '#d98b4a',
      accent: '#ff7a59', bead: '#f3b27a', water: 'rgba(70, 150, 190, 0.42)', waterEdge: '#9ad7f0'
    }
  },
  {
    id: 4,
    name: 'Midnight Pallets',
    difficulty: 'Medium+',
    blurb: 'Five columns, six rods, two coils and a tighter ledger. The top rod never drowns — but the clock runs out first.',
    theme: 'midnight-silver',
    movement: 'counter',
    columns: 5,
    values: [7, 3, 5, 2, 6, 4],
    solution: [4, 1, 0, 3, 2, 0],
    start: [0, 4, 2, 1, 4, 3],
    timeLimit: 56,
    water: { firstRise: 10, interval: 10, finalAfterRises: null },
    coils: { max: 2, period: 6, warn: 2.6, slip: 1, firstDelay: 4 },
    palette: {
      bgTop: '#111a2e', bgBottom: '#04070f', gear: '#2c3b5c', brass: '#c3ccd9',
      accent: '#8fb8ff', bead: '#dfe6f0', water: 'rgba(60, 120, 220, 0.40)', waterEdge: '#9cc3ff'
    }
  },
  {
    id: 5,
    name: 'Emerald Tourbillon',
    difficulty: 'Hard',
    blurb: 'Six columns, seven rods. Coils cycle faster and fling beads two columns away. Plan your order before the water decides it.',
    theme: 'emerald',
    movement: 'escapement',
    columns: 6,
    values: [8, 3, 6, 1, 5, 2, 7],
    solution: [5, 0, 3, 2, 1, 4, 0],
    start: [0, 3, 5, 4, 4, 1, 3],
    timeLimit: 62,
    water: { firstRise: 10, interval: 10, finalAfterRises: null },
    coils: { max: 2, period: 4.5, warn: 2.3, slip: 2, firstDelay: 3 },
    palette: {
      bgTop: '#0b2618', bgBottom: '#030d07', gear: '#1f5236', brass: '#d4b45c',
      accent: '#5ee08f', bead: '#efd27c', water: 'rgba(40, 160, 150, 0.42)', waterEdge: '#86f0d6'
    }
  },
  {
    id: 6,
    name: 'The Gilded Grand Complication',
    difficulty: 'Final',
    blurb: 'Every mechanism at once. After five rises the escapement races: the water doubles its speed for the final phase.',
    theme: 'gold',
    movement: 'grand',
    columns: 7,
    values: [9, 4, 7, 2, 6, 3, 8, 5],
    solution: [3, 6, 0, 5, 1, 4, 2, 0],
    start: [6, 0, 4, 1, 5, 2, 6, 3],
    timeLimit: 66,
    water: { firstRise: 10, interval: 10, finalAfterRises: 5 },
    coils: { max: 3, period: 4, warn: 2.3, slip: 2, firstDelay: 3 },
    palette: {
      bgTop: '#2b2108', bgBottom: '#0f0b02', gear: '#5e4914', brass: '#f0c548',
      accent: '#ffd866', bead: '#fff0b8', water: 'rgba(70, 140, 200, 0.42)', waterEdge: '#a8d8ff'
    }
  }
];

export const LEVEL_COUNT = LEVELS.length;
