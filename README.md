# Horology Abacus

A clockwork physics puzzle for the browser, written in HTML5, CSS3 and vanilla JavaScript (ES modules). It uses no frameworks or libraries and loads no external assets: every gear, rod, bead, coil and wave is drawn on a canvas.

## Concept

You are inside a pocketwatch. Each brass **rod** carries one numbered **bead**. Sliding a bead into a column adds its value to that column's sum. Balance the abacus by making every column's sum match the **ledger** number above it.

- **Rising water:** every 10 seconds the water drowns the lever of the lowest dry rod and locks that bead where it sits. Fix the lower rods first.
- **Ledger timer:** if it reaches zero before every column balances, the ledger locks and you lose. You also lose straight away if a lock freezes a bead somewhere that makes balance impossible.
- **Mainspring coils** (level 3 onwards): a cell flashes red with a spinning spiral and a countdown ring. If a bead is still on that cell when the ring runs out, the coil slips the bead into a neighbouring column (two columns away on levels 5–6) and you lose one mainspring heart. Lose all three and the mainspring snaps.

## How to run

ES modules do not load from `file://`, so serve the folder over HTTP:

```bash
cd horology-abacus
python -m http.server 8000      # or: python3 -m http.server 8000
```

Then open <http://localhost:8000>. VS Code's **Live Server** extension also works: right-click `index.html` and choose "Open with Live Server". Any static server will do.

## Controls

| Action | Keyboard | Mouse / touch |
| --- | --- | --- |
| Choose rod | `W` / `S` or `↑` / `↓` | Click or tap any cell on that rod |
| Slide bead | `A` / `D` or `←` / `→` | Click or tap the destination cell (one move, any distance) |
| Next dry rod | `Space` | **Next** on the touch pad |
| Pause / resume | `Esc` (or `P`) | ❚❚ button |
| Confirm (start, continue, resume) | `Enter` | Buttons |

Clicking a ledger plaque slides the currently selected bead into that column. On touch devices a brass control pad appears under the board. Every button shows a visible focus ring for keyboard navigation. The game pauses itself when the tab is hidden.

## Levels

| # | Name | Layout | Time | Water | Coils | Theme / movement |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Apprentice Escapement (Tutorial) | 3 cols × 4 rods | 75 s | first rise at 20 s, then every 10 s | none | brass-teal, steady |
| 2 | Plum Ratchet (Easy+) | 4 × 5 | 70 s | first at 12 s | none | plum, ticking |
| 3 | Copper Mainspring (Medium) | 4 × 6 | 66 s | every 10 s | 1 at a time, 3.0 s warning, slips 1 column | copper-red, swinging balance |
| 4 | Midnight Pallets (Medium+) | 5 × 6 | 56 s | every 10 s (top rod never drowns; the ledger runs out first) | 2, 2.6 s warning | midnight-silver, counter-rotating |
| 5 | Emerald Tourbillon (Hard) | 6 × 7 | 62 s | every 10 s | 2, faster cycle, slips **2** columns | emerald, escapement jitter |
| 6 | The Gilded Grand Complication (Final) | 7 × 8 | 66 s | every 10 s, then **×2 speed** (every 5 s) after the fifth rise | 3, slips 2 columns | gold, grand complication |

Every level is defined in `src/levels.js` as plain data: values, a reference solution (the column targets are derived from it, so each level is solvable by construction), the start positions, the timings, the coil settings and the colour palette. To add a level, append an object there; no other file needs to change.

**Fairness rule:** a coil never spawns on the rod that is about to drown if its warning would end within 2.5 s of the lock. That way, dodging a coil always leaves you time to slide the bead back.

## Scoring

When you complete a level you earn 500 + 150 × level number, plus 10 points per second left on the ledger, plus 200 points per remaining heart. **Retry Level** restores your score to what it was when the level started. **Restart Game** resets everything.

## Project structure

```
horology-abacus/
├── index.html          markup, every screen/overlay, loads src/main.js as a module
├── styles/main.css     styling, per-level themes, responsive layout, prefers-reduced-motion
├── src/
│   ├── main.js         entry: finds the DOM, creates Game, wires HUD/overlays, attaches listeners once
│   ├── game.js         state, scene machine (menu/playing/paused/levelDone/over/win), the one rAF loop
│   ├── levels.js       the 6 levels as pure data
│   ├── input.js        keyboard, mouse, touch and buttons; only reports actions
│   ├── renderer.js     all canvas drawing, particles, shake, floating text; reads state only
│   ├── beads.js        bead values, sliding, column sums, balance and solvability checks
│   ├── water.js        timed rise, rod locking, final double-speed phase
│   └── coils.js        coil spawning, warning phase, slip effect, damage
├── tests/headless-test.mjs   optional automated tests (Node 18+)
├── LICENSE             MIT
└── README.md
```

`game.js` owns the state. Every other module receives the state (or part of it) as arguments. The single `requestAnimationFrame` loop starts once in `game.start()`, which ignores any later call. Restarts and level changes only replace data and never start another loop. Delta time is capped at 50 ms.

The page sets one window global, `window.__horology`, and only when the URL has `?test`. It exists for browser automation and the game never reads it.

## Tests

Run the headless suite with:

```bash
node tests/headless-test.mjs
```

It covers the level data (shapes, solvable, not pre-solved, unique layouts, themes and movements), a full start-to-victory run, winnability, game over by timeout, game over by lost health, game over by an impossible lock, pause freezing the timer, water and coils, restart and menu resets, retry, the single rAF loop with capped delta, bead clamping, and the water timing on level 6 (locks at 10, 20, 30, 40, 50, 55, 60 and 65 s).

Winnability is checked with scripted players that fix the lowest rod first and dodge coils. Over 40 random coil seeds, every full six-level run was won in all five settings: keyboard at one keypress per 0.25 s, 0.35 s and 0.45 s, and mouse at one click per 0.6 s and 0.9 s.
