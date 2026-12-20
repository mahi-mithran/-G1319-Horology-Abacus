// Keyboard, mouse, touch and on-screen buttons. Only reports actions; never changes game state.

const KEY_ACTIONS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'next',
  Escape: 'pause', KeyP: 'pause',
  KeyR: 'retry',
  Enter: 'confirm'
};

// root: element containing [data-action] buttons; canvas: the play surface.
// onAction({type, ...}) is called for every input.
// Returns a dispose function (not needed during normal play; listeners are attached once).
export function createInput({ root, canvas, win }, onAction) {
  const onKey = (e) => {
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) onAction({ type: 'col', col: Number(digit[1]) - 1 });
      return;
    }
    const action = KEY_ACTIONS[e.code];
    if (!action) return;
    const target = e.target;
    // Let Enter/Space activate a focused overlay button natively instead of double-firing.
    if ((e.code === 'Enter' || e.code === 'Space') && target && target.tagName === 'BUTTON') return;
    e.preventDefault();
    if (e.repeat && (action === 'pause' || action === 'confirm' || action === 'next' || action === 'retry')) return;
    onAction({ type: action });
  };

  const onPointer = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    onAction({ type: 'point', x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const onButton = (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || !root.contains(btn)) return;
    e.preventDefault();
    onAction({ type: btn.dataset.action });
  };

  // Touch pad buttons react on pointerdown for responsiveness; others on click.
  const onPadDown = (e) => {
    const btn = e.target.closest('[data-pad]');
    if (!btn) return;
    e.preventDefault();
    onAction({ type: btn.dataset.pad });
  };

  win.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', onPointer);
  root.addEventListener('click', onButton);
  root.addEventListener('pointerdown', onPadDown);

  return function dispose() {
    win.removeEventListener('keydown', onKey);
    canvas.removeEventListener('pointerdown', onPointer);
    root.removeEventListener('click', onButton);
    root.removeEventListener('pointerdown', onPadDown);
  };
}
