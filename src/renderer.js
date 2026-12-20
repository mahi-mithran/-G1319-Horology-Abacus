// All canvas drawing: gears, rods, levers, beads, coils, water, particles, shake.
// Reads game state; never changes game rules.

const NUM_FONT = "Georgia, 'Times New Roman', serif";
const UI_FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";
const MENU_PALETTE = {
  bgTop: '#1c1a12', bgBottom: '#070604', gear: '#4a3d1c', brass: '#c9a24a',
  accent: '#ffd27a', bead: '#f0d08a', water: 'rgba(60,140,190,0.4)', waterEdge: '#9ad7f0'
};

export function computeLayout(w, h, columns, rods) {
  const pad = Math.max(10, Math.min(22, w * 0.025));
  const header = Math.max(58, Math.min(92, h * 0.15));
  const lever = Math.max(34, Math.min(72, w * 0.08));
  const board = {
    x: pad + lever,
    y: pad + header,
    w: Math.max(50, w - pad * 2 - lever),
    h: Math.max(50, h - pad * 2 - header)
  };
  return {
    w, h, pad, header, lever, board, columns, rods,
    cellW: board.w / columns,
    rowH: board.h / rods
  };
}

// Maps a canvas point to a cell. rod === null means the ledger header of that column.
export function cellAt(state, w, h, x, y) {
  if (!state.columns || !state.rods) return null;
  const L = computeLayout(w, h, state.columns, state.rods);
  const b = L.board;
  if (x < b.x || x > b.x + b.w) return null;
  const col = Math.min(state.columns - 1, Math.floor((x - b.x) / L.cellW));
  if (y >= b.y && y <= b.y + b.h) {
    return { rod: Math.min(state.rods - 1, Math.floor((y - b.y) / L.rowH)), col };
  }
  if (y >= b.y - L.header && y < b.y) return { rod: null, col };
  return null;
}

function gearAngle(movement, t, dir, ratio) {
  const s = dir / ratio;
  switch (movement) {
    case 'tick': { const k = Math.floor(t * 2); const f = Math.min(1, (t * 2 - k) * 6); return s * (k + f) * 0.26; }
    case 'swing': return s * Math.sin(t * 2.2) * 1.1;
    case 'counter': return s * t * 1.1 * (dir > 0 ? 1 : 1.6);
    case 'escapement': { const k = Math.floor(t * 5); const f = Math.min(1, (t * 5 - k) * 4); return s * (k + f) * 0.12 + Math.sin(t * 31) * 0.01; }
    case 'grand': { const k = Math.floor(t); const f = Math.min(1, (t - k) * 3); return s * ((k + f) * 0.35 + t * 0.15); }
    default: return s * t * 0.45;
  }
}

function drawGear(ctx, x, y, r, teeth, angle, fill, stroke) {
  const inner = r * 0.84;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / teeth * 0.18;
    const a2 = a0 + (Math.PI * 2) / teeth * 0.45;
    const a3 = a0 + (Math.PI * 2) / teeth * 0.63;
    ctx.lineTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
    ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
    ctx.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
    ctx.lineTo(Math.cos(a3) * inner, Math.sin(a3) * inner);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.strokeStyle = stroke;
  ctx.stroke();
  // spokes cut-outs
  ctx.globalCompositeOperation = 'destination-out';
  const spokes = 5;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, inner * 0.72, a + 0.18, a + (Math.PI * 2) / spokes - 0.18);
    ctx.arc(0, 0, inner * 0.32, a + (Math.PI * 2) / spokes - 0.35, a + 0.35, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = stroke;
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = reducedMotion;
    this.particles = [];
    this.texts = [];
    this.bubbles = [];
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#fff';
    this.w = 0;
    this.h = 0;
    this.layout = null;
    this.celebrate = 0;
    this.waterLine = null; // animated waterline in rod units (visual only)
    this.hoverCell = null;
  }

  setHover(cell) {
    this.hoverCell = cell;
  }

  size() {
    const c = this.canvas;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const w = Math.max(1, Math.floor(c.clientWidth));
    const h = Math.max(1, Math.floor(c.clientHeight));
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
  }

  cellAt(state, x, y) {
    return cellAt(state, this.w, this.h, x, y);
  }

  // ---- effects ----------------------------------------------------------
  center(rod, col) {
    const L = this.layout;
    return { x: L.board.x + (col + 0.5) * L.cellW, y: L.board.y + (rod + 0.5) * L.rowH };
  }

  burst(x, y, n, color, speed = 160, size = 3, gravity = 260) {
    const count = this.reducedMotion ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
        life: 0.6 + Math.random() * 0.6, max: 1.2, color, size: size * (0.6 + Math.random() * 0.8), g: gravity
      });
    }
  }

  float(x, y, text, color, big = false) {
    this.texts.push({ x, y, text, color, life: big ? 2.2 : 1.3, max: big ? 2.2 : 1.3, big });
  }

  addShake(m) {
    if (!this.reducedMotion) this.shake = Math.max(this.shake, m);
  }

  consume(state) {
    const L = this.layout;
    for (const ev of state.events) {
      switch (ev.type) {
        case 'levelStart':
          this.particles.length = 0; this.texts.length = 0; this.celebrate = 0; this.waterLine = null;
          break;
        case 'move': {
          const p = this.center(ev.rod, ev.col);
          this.burst(p.x, p.y, 6, state.level.palette.accent, 70, 2, 0);
          break;
        }
        case 'colBalanced': {
          const x = L.board.x + (ev.col + 0.5) * L.cellW;
          const y = L.board.y - L.header * 0.45;
          this.burst(x, y, 14, '#7dffb0', 120, 2.5, 120);
          this.float(x, L.board.y + 8, 'Balanced', '#9dffc2');
          break;
        }
        case 'lock': {
          const y = L.board.y + (ev.rod + 0.5) * L.rowH;
          for (let c = 0; c < state.columns; c++) {
            const x = L.board.x + (c + 0.5) * L.cellW;
            this.burst(x, y, 5, state.level.palette.waterEdge, 90, 3, -60);
          }
          this.float(L.board.x + L.board.w / 2, y - L.rowH * 0.4, 'Lever drowned — rod locked', state.level.palette.waterEdge);
          this.addShake(5);
          break;
        }
        case 'slip': {
          const p = this.center(ev.rod, ev.from);
          this.burst(p.x, p.y, 26, '#ff6b4a', 230, 3);
          this.float(p.x, p.y - 20, 'Slipped!  −1 ♥', '#ff8a70');
          this.addShake(12);
          this.flash = 0.35; this.flashColor = '#ff3b1f';
          break;
        }
        case 'coilMiss': {
          const p = this.center(ev.rod, ev.col);
          this.burst(p.x, p.y, 8, '#ffcf66', 90, 2, 0);
          this.float(p.x, p.y - 16, 'Dodged', '#ffd98a');
          break;
        }
        case 'coilSpawn': {
          const p = this.center(ev.rod, ev.col);
          this.burst(p.x, p.y, 6, '#ff9a6b', 60, 2, 0);
          break;
        }
        case 'riseSoon':
          this.float(L.board.x + L.board.w / 2, L.board.y + state.water.dryCount * L.rowH - 10, 'Water rising…', state.level.palette.waterEdge);
          break;
        case 'finalPhase':
          this.float(L.board.x + L.board.w / 2, L.board.y + L.board.h * 0.35, 'Escapement racing — water ×2!', '#ffe27a', true);
          this.addShake(10);
          this.flash = 0.4; this.flashColor = '#ffd84a';
          break;
        case 'ledgerWarn':
          this.float(L.board.x + L.board.w / 2, L.board.y - L.header * 0.2, '10 seconds until the ledger locks', '#ffb36b');
          break;
        case 'denied': {
          const p = this.center(ev.rod, ev.col);
          this.float(p.x, p.y - 18, 'Locked', '#9ab');
          break;
        }
        case 'bump':
          this.addShake(2);
          break;
        case 'levelComplete':
          for (let i = 0; i < 5; i++) {
            this.burst(L.board.x + Math.random() * L.board.w, L.board.y + Math.random() * L.board.h * 0.6, 22,
              ['#ffd866', '#7dffb0', '#8fd3ff', '#ff9ad5'][i % 4], 220, 3);
          }
          this.flash = 0.3; this.flashColor = '#fff3b0';
          break;
        case 'victory':
          this.celebrate = 9;
          this.flash = 0.5; this.flashColor = '#fff3b0';
          break;
        case 'lose':
          this.addShake(16);
          this.flash = 0.45; this.flashColor = ev.reason === 'mainspring' ? '#ff2a10' : '#6aa8ff';
          break;
        default: break;
      }
    }
  }

  stepEffects(dt, state) {
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt);
    for (const p of this.particles) {
      p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
    for (const t of this.texts) { t.life -= dt; t.y -= dt * (t.big ? 14 : 30); }
    this.texts = this.texts.filter((t) => t.life > 0);

    if (this.celebrate > 0 && state.scene === 'win') {
      this.celebrate -= dt;
      if (Math.random() < dt * (this.reducedMotion ? 1.5 : 5)) {
        const colors = ['#ffd866', '#7dffb0', '#8fd3ff', '#ff9ad5', '#fff'];
        this.burst(this.w * (0.15 + Math.random() * 0.7), this.h * (0.15 + Math.random() * 0.45), 34,
          colors[Math.floor(Math.random() * colors.length)], 260, 3, 140);
      }
    }
  }

  // ---- drawing ----------------------------------------------------------
  render(state, dt) {
    this.size();
    const ctx = this.ctx;
    const inLevel = state.beads.length > 0 && state.water;
    const pal = inLevel ? state.level.palette : MENU_PALETTE;
    this.layout = computeLayout(this.w, this.h, state.columns || 3, state.rods || 4);
    if (inLevel) this.consume(state);
    this.stepEffects(dt, state);

    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    this.drawBackground(ctx, state, pal, inLevel ? state.level.movement : 'steady');
    if (inLevel) {
      this.drawFrame(ctx, state, pal);
      this.drawLedger(ctx, state, pal);
      this.drawRods(ctx, state, pal);
      this.drawHover(ctx, state, pal);
      this.drawLevers(ctx, state, pal);
      this.drawCoils(ctx, state);
      this.drawBeads(ctx, state, pal);
      this.drawWater(ctx, state, pal, dt);
    }
    this.drawParticles(ctx);
    ctx.restore();

    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(0.35, this.flash * 0.7);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
    }
  }

  drawBackground(ctx, state, pal, movement) {
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, pal.bgTop);
    g.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, this.w + 40, this.h + 40);

    const t = state.clock;
    const m = Math.min(this.w, this.h);
    const gears = [
      [0.08, 0.18, 0.22, 18, 1], [0.27, 0.06, 0.12, 12, -1], [0.9, 0.2, 0.26, 22, -1],
      [0.75, 0.05, 0.11, 11, 1], [0.12, 0.85, 0.2, 16, -1], [0.88, 0.88, 0.24, 20, 1],
      [0.5, 0.97, 0.15, 14, 1]
    ];
    ctx.globalAlpha = 0.55;
    for (const [gx, gy, gr, teeth, dir] of gears) {
      const r = gr * m;
      drawGear(ctx, gx * this.w, gy * this.h, r, teeth, gearAngle(movement, t, dir, r / 60), pal.gear, pal.brass + '55');
    }
    ctx.globalAlpha = 1;
    // vignette
    const v = ctx.createRadialGradient(this.w / 2, this.h / 2, m * 0.25, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v;
    ctx.fillRect(-20, -20, this.w + 40, this.h + 40);
  }

  drawFrame(ctx, state, pal) {
    const L = this.layout;
    const b = L.board;
    const x = b.x - L.lever - 4, y = b.y - L.header, w = b.w + L.lever + 8, h = b.h + L.header + 6;
    const coilUrgent = state.scene === 'playing' && state.coils && state.coils.list.some((c) => c.t < 1.0);
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fill();
    ctx.save();
    if (coilUrgent) {
      const pulse = this.reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(state.clock * 20);
      ctx.strokeStyle = `rgba(255, 86, 52, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = '#ff3b1f';
      ctx.shadowBlur = this.reducedMotion ? 6 : 16 * pulse;
    } else {
      ctx.lineWidth = 3;
      ctx.strokeStyle = pal.brass;
    }
    ctx.stroke();
    ctx.restore();
    // screws
    ctx.fillStyle = pal.brass;
    for (const [sx, sy] of [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx - 3, sy); ctx.lineTo(sx + 3, sy); ctx.stroke();
    }
    // column guides
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let c = 1; c < L.columns; c++) {
      const cx = b.x + c * L.cellW;
      ctx.beginPath(); ctx.moveTo(cx, b.y - L.header + 8); ctx.lineTo(cx, b.y + b.h); ctx.stroke();
    }
  }

  drawLedger(ctx, state, pal) {
    const L = this.layout;
    const b = L.board;
    const fs = Math.max(14, Math.min(30, L.cellW * 0.32, L.header * 0.34));
    for (let c = 0; c < state.columns; c++) {
      const cx = b.x + (c + 0.5) * L.cellW;
      const pw = Math.min(L.cellW * 0.82, 96);
      const ph = L.header * 0.62;
      const py = b.y - L.header + 8;
      const sum = state.sums[c];
      const target = state.targets[c];
      const ok = sum === target;
      roundRect(ctx, cx - pw / 2, py, pw, ph, 8);
      const g = ctx.createLinearGradient(0, py, 0, py + ph);
      g.addColorStop(0, ok ? '#2f6b45' : '#3a2f1a');
      g.addColorStop(1, ok ? '#173d27' : '#1d170c');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = ok ? 2.5 : 1.5;
      ctx.strokeStyle = ok ? '#7dffb0' : pal.brass;
      ctx.stroke();
      ctx.fillStyle = ok ? '#c8ffd9' : '#fff1cf';
      ctx.font = `bold ${fs}px ${NUM_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(target), cx, py + ph * 0.42);
      ctx.font = `${Math.max(10, fs * 0.43)}px ${UI_FONT}`;
      const diff = sum - target;
      const color = ok ? '#9dffc2' : diff > 0 ? '#ff8a70' : '#ffcf66';
      ctx.fillStyle = color;
      ctx.fillText(ok ? `✓ ${sum}` : `${sum} (${diff > 0 ? '+' : '−'}${Math.abs(diff)})`, cx, py + ph * 0.82);
    }
    ctx.save();
    ctx.translate(b.x - L.lever / 2 - 2, b.y - L.header / 2 + 4);
    ctx.fillStyle = pal.brass;
    ctx.font = `bold ${Math.max(9, L.lever * 0.2)}px ${UI_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('LEDGER', 0, 0);
    ctx.restore();
  }

  drawRods(ctx, state, pal) {
    const L = this.layout;
    const b = L.board;
    const t = state.clock;
    for (let r = 0; r < state.rods; r++) {
      const y = b.y + (r + 0.5) * L.rowH;
      const selected = r === state.selected && !state.beads[r].locked;
      if (selected) {
        const pulse = 0.18 + Math.sin(t * 5) * 0.06;
        ctx.fillStyle = `rgba(255, 230, 150, ${pulse})`;
        roundRect(ctx, b.x + 2, y - L.rowH * 0.46, b.w - 4, L.rowH * 0.92, 10);
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const thick = Math.max(3, L.rowH * 0.09);
      const g = ctx.createLinearGradient(0, y - thick, 0, y + thick);
      g.addColorStop(0, '#fff6d8');
      g.addColorStop(0.45, pal.brass);
      g.addColorStop(1, '#3b2b10');
      ctx.fillStyle = g;
      ctx.fillRect(b.x + 6, y - thick / 2, b.w - 12, thick);
      // escapement pallets: a notch at every column centre
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      for (let c = 0; c < state.columns; c++) {
        const cx = b.x + (c + 0.5) * L.cellW;
        ctx.beginPath();
        ctx.moveTo(cx - thick, y + thick / 2 + 1);
        ctx.lineTo(cx, y + thick * 1.6);
        ctx.lineTo(cx + thick, y + thick / 2 + 1);
        ctx.fill();
      }
    }
  }

  drawHover(ctx, state, pal) {
    if (!this.hoverCell || state.scene !== 'playing') return;
    const L = this.layout;
    const b = L.board;
    const { rod, col } = this.hoverCell;
    const targetRod = rod === null ? state.selected : rod;
    if (targetRod < 0 || targetRod >= state.rods) return;
    if (state.beads[targetRod].locked) return;
    const cx = b.x + (col + 0.5) * L.cellW;
    const cy = b.y + (targetRod + 0.5) * L.rowH;
    const r = Math.max(9, Math.min(L.cellW, L.rowH) * 0.34);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 232, 160, 0.1)';
    roundRect(ctx, b.x + col * L.cellW + 4, b.y + targetRod * L.rowH + 4, L.cellW - 8, L.rowH - 8, 8);
    ctx.fill();
    if (state.beads[targetRod].col !== col) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.04, r * 0.96, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLevers(ctx, state, pal) {
    const L = this.layout;
    const b = L.board;
    const t = state.clock;
    for (let r = 0; r < state.rods; r++) {
      const y = b.y + (r + 0.5) * L.rowH;
      const px = b.x - L.lever * 0.55;
      const drowned = state.beads[r].locked;
      const danger = !drowned && r === state.water.dryCount - 1 && state.water.timer < 3;
      const ang = drowned ? 0.75 : -0.55 + (danger ? Math.sin(t * 22) * 0.12 : Math.sin(t * 1.5 + r) * 0.04);
      const len = Math.min(L.lever * 0.48, L.rowH * 0.42);
      ctx.save();
      ctx.translate(px, y);
      ctx.rotate(ang);
      ctx.strokeStyle = drowned ? '#5b7a8c' : danger ? '#ff8a5c' : pal.brass;
      ctx.lineWidth = Math.max(3, len * 0.18);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
      ctx.fillStyle = drowned ? '#8aa' : r === state.selected ? pal.accent : '#f6e3b0';
      ctx.beginPath(); ctx.arc(len, 0, Math.max(3, len * 0.2), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#20180a';
      ctx.beginPath(); ctx.arc(px, y, Math.max(3, len * 0.16), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.brass; ctx.lineWidth = 1.5; ctx.stroke();
      if (!drowned && r === state.water.dryCount - 1) {
        const dx = b.x - L.lever * 0.84;
        const bob = this.reducedMotion ? 0 : Math.sin(t * 4) * 1.5;
        const dr = Math.max(4, Math.min(7, L.rowH * 0.11));
        ctx.save();
        ctx.fillStyle = danger ? '#ff8a5c' : pal.waterEdge;
        ctx.beginPath();
        ctx.moveTo(dx, y - dr * 1.3 + bob);
        ctx.quadraticCurveTo(dx + dr, y + dr * 0.2 + bob, dx, y + dr + bob);
        ctx.quadraticCurveTo(dx - dr, y + dr * 0.2 + bob, dx, y - dr * 1.3 + bob);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  drawCoils(ctx, state) {
    const L = this.layout;
    const t = state.clock;
    for (const c of state.coils.list) {
      const p = this.center(c.rod, c.col);
      const r = Math.min(L.cellW, L.rowH) * 0.46;
      const urgent = c.t < 0.9;
      const on = urgent ? Math.sin(t * 30) > 0 : Math.sin(t * 10) > -0.3;
      ctx.fillStyle = on ? 'rgba(255, 60, 30, 0.28)' : 'rgba(255, 60, 30, 0.1)';
      roundRect(ctx, p.x - L.cellW * 0.46, p.y - L.rowH * 0.44, L.cellW * 0.92, L.rowH * 0.88, 8);
      ctx.fill();
      // spiral mainspring
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(-t * (urgent ? 9 : 3));
      ctx.strokeStyle = urgent ? '#ffd0b0' : '#ff8a5c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 7; a += 0.2) {
        const rr = (a / (Math.PI * 7)) * r;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.stroke();
      ctx.restore();
      // countdown arc
      const frac = Math.max(0, c.t / c.warn);
      ctx.strokeStyle = '#ff4020';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }
  }

  drawBeads(ctx, state, pal) {
    const L = this.layout;
    const b = L.board;
    const radius = Math.max(9, Math.min(L.cellW, L.rowH) * 0.34);
    for (const bead of state.beads) {
      const x = b.x + (bead.pos + 0.5) * L.cellW;
      const y = b.y + (bead.rod + 0.5) * L.rowH;
      const selected = bead.rod === state.selected && !bead.locked;
      const delta = bead.col - bead.pos;
      if (!this.reducedMotion && Math.abs(delta) > 0.03) {
        const tailLen = Math.min(0.65, Math.abs(delta)) * L.cellW;
        const tailX = x - Math.sign(delta) * tailLen;
        const tg = ctx.createLinearGradient(tailX, y, x, y);
        tg.addColorStop(0, 'rgba(255, 224, 140, 0)');
        tg.addColorStop(1, pal.accent + '66');
        ctx.save();
        ctx.strokeStyle = tg;
        ctx.lineWidth = radius * 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.shadowColor = selected ? pal.accent : 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = selected ? 18 : 8;
      const g = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
      if (bead.locked) {
        g.addColorStop(0, '#d6e6ee'); g.addColorStop(1, '#4d6878');
      } else {
        g.addColorStop(0, '#fffaf0'); g.addColorStop(0.5, pal.bead); g.addColorStop(1, '#5e4410');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.08, radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.strokeStyle = selected ? pal.accent : 'rgba(40,25,5,0.8)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.08, radius, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = bead.locked ? '#16242c' : '#2a1a04';
      ctx.font = `bold ${Math.round(radius * 0.95)}px ${NUM_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(bead.value), x, y + 1);
      if (selected && state.scene === 'playing') {
        const nudge = this.reducedMotion ? 0 : Math.sin(state.clock * 6) * 2;
        ctx.save();
        ctx.fillStyle = pal.accent;
        ctx.globalAlpha = 0.85;
        ctx.font = `bold ${Math.max(10, Math.round(radius * 0.55))}px ${UI_FONT}`;
        if (bead.col > 0) ctx.fillText('‹', x - radius * 1.45 - nudge, y + 1);
        if (bead.col < state.columns - 1) ctx.fillText('›', x + radius * 1.45 + nudge, y + 1);
        ctx.restore();
      }
      if (bead.locked) {
        // padlock badge
        const lx = x + radius * 0.8, ly = y - radius * 0.8, s = Math.max(5, radius * 0.32);
        ctx.fillStyle = '#e8f4ff';
        ctx.fillRect(lx - s, ly - s * 0.2, s * 2, s * 1.5);
        ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(lx, ly - s * 0.2, s * 0.7, Math.PI, 0); ctx.stroke();
      }
    }
  }

  drawWater(ctx, state, pal, dt) {
    const L = this.layout;
    const b = L.board;
    const w = state.water;
    if (this.waterLine === null) this.waterLine = state.rods;
    this.waterLine += (w.dryCount - this.waterLine) * Math.min(1, dt * 3);
    const top = b.y + this.waterLine * L.rowH;
    const bottom = b.y + b.h + 6;
    if (top >= bottom - 1) return;
    const t = state.clock;
    const amp = this.reducedMotion ? 1.5 : 4;
    const left = b.x - L.lever - 2;
    const right = b.x + b.w + 2;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    for (let x = left; x <= right; x += 6) {
      ctx.lineTo(x, top + Math.sin(x * 0.04 + t * 2.4) * amp + Math.sin(x * 0.011 - t * 1.3) * amp * 0.6);
    }
    ctx.lineTo(right, bottom);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, pal.water);
    g.addColorStop(1, 'rgba(10, 30, 60, 0.75)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = pal.waterEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // bubbles
    if (!this.reducedMotion && Math.random() < dt * 8) {
      this.bubbles.push({ x: left + Math.random() * (right - left), y: bottom - 4, r: 1.5 + Math.random() * 3, v: 25 + Math.random() * 35 });
    }
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.55)';
    ctx.lineWidth = 1;
    for (const bb of this.bubbles) {
      bb.y -= bb.v * dt;
      bb.x += Math.sin(t * 3 + bb.y * 0.05) * 0.3;
      ctx.beginPath(); ctx.arc(bb.x, bb.y, bb.r, 0, Math.PI * 2); ctx.stroke();
    }
    this.bubbles = this.bubbles.filter((bb) => bb.y > top + 4);

    // next-rise warning band
    if (w.dryCount > 0 && w.timer < 3) {
      const ry = b.y + (w.dryCount - 1) * L.rowH;
      ctx.fillStyle = `rgba(120, 200, 255, ${0.08 + 0.08 * Math.sin(t * 12)})`;
      ctx.fillRect(b.x, ry, b.w, L.rowH);
    }
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.6));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, t.life / (t.max * 0.5)));
      ctx.font = `bold ${t.big ? 26 : 15}px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
