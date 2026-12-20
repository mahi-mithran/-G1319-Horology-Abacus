// Zero-dependency Web Audio clockwork sound effects with persistent mute toggle.

const MUTE_KEY = 'horology-abacus-muted';

export function createAudio() {
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch {}

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gain = 0.08, delay = 0, freqEnd = null) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function playEvent(ev) {
    switch (ev.type) {
      case 'move': tone(620, 0.055, 'triangle', 0.055, 0, 420); break;
      case 'select': tone(380, 0.03, 'sine', 0.03); break;
      case 'bump':
      case 'denied': tone(140, 0.08, 'square', 0.035, 0, 95); break;
      case 'colBalanced': tone(523, 0.14, 'triangle', 0.07); tone(784, 0.2, 'sine', 0.06, 0.06); break;
      case 'lock': tone(240, 0.22, 'sine', 0.08, 0, 110); break;
      case 'coilMiss': tone(660, 0.09, 'sine', 0.045, 0, 880); break;
      case 'slip': tone(260, 0.24, 'sawtooth', 0.08, 0, 80); break;
      case 'levelComplete':
        tone(523, 0.18, 'triangle', 0.08, 0);
        tone(659, 0.18, 'triangle', 0.08, 0.09);
        tone(784, 0.32, 'triangle', 0.09, 0.18);
        break;
      case 'victory':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.09, i * 0.11));
        break;
      case 'lose':
        tone(300, 0.26, 'sawtooth', 0.07, 0, 140);
        tone(180, 0.35, 'triangle', 0.07, 0.16, 90);
        break;
      default: break;
    }
  }

  return {
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
      if (!muted) tone(540, 0.08, 'sine', 0.05);
      return muted;
    },
    playEvents(events) {
      if (muted || !events || events.length === 0) return;
      for (const ev of events) playEvent(ev);
    }
  };
}
