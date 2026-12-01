// Two players on one keyboard.
// P1: A / D move, S pick / build, W throw.
// P2: arrow keys move, Down pick / build, Up throw.
const KEYMAPS = [
  { left: 'KeyA', right: 'KeyD', pick: 'KeyS', act: 'KeyW' },
  { left: 'ArrowLeft', right: 'ArrowRight', pick: 'ArrowDown', act: 'ArrowUp' },
];

const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

// Resolve the key's identity. Prefer the physical code; some input
// pipelines deliver events with an empty code, so fall back to the
// key name ('s' -> 'KeyS', 'ArrowUp' -> 'ArrowUp').
function keyId(e) {
  if (e.code) return e.code;
  const k = e.key;
  if (!k) return '';
  if (k.startsWith('Arrow') || k === 'Enter' || k === 'Space') return k;
  if (k.length === 1) {
    const c = k.toUpperCase();
    if (c >= 'A' && c <= 'Z') return 'Key' + c;
  }
  return k;
}

export class Input {
  constructor(onAnyKey) {
    this.players = KEYMAPS.map(m => ({
      left: m.left, right: m.right, pick: m.pick, act: m.act,
      l: false, r: false,
      pickHeld: false, pickPressed: false,
      a: false, aPressed: false,
    }));

    window.addEventListener('keydown', (e) => {
      const code = keyId(e);
      if (PREVENT.has(code)) e.preventDefault();
      if (e.repeat) return;
      onAnyKey(code);
      const pl = this.players.find(p =>
        p.left === code || p.right === code || p.pick === code || p.act === code);
      if (!pl) return;
      if (code === pl.left) pl.l = true;
      else if (code === pl.right) pl.r = true;
      else if (code === pl.pick) { pl.pickHeld = true; pl.pickPressed = true; }
      else if (code === pl.act) { pl.a = true; pl.aPressed = true; }
    });

    window.addEventListener('keyup', (e) => {
      const code = keyId(e);
      const pl = this.players.find(p =>
        p.left === code || p.right === code || p.pick === code || p.act === code);
      if (!pl) return;
      if (code === pl.left) pl.l = false;
      else if (code === pl.right) pl.r = false;
      else if (code === pl.pick) pl.pickHeld = false;
      else if (code === pl.act) pl.a = false;
    });

    window.addEventListener('blur', () => this.reset());
  }

  axis(i) {
    const p = this.players[i];
    return (p.r ? 1 : 0) - (p.l ? 1 : 0);
  }

  pickHeld(i) {
    return this.players[i].pickHeld;
  }

  consumePickPress(i) {
    const p = this.players[i];
    if (p.pickPressed) { p.pickPressed = false; return true; }
    return false;
  }

  actHeld(i) {
    return this.players[i].a;
  }

  consumeActPress(i) {
    const p = this.players[i];
    if (p.aPressed) { p.aPressed = false; return true; }
    return false;
  }

  reset() {
    for (const p of this.players) {
      p.l = false; p.r = false;
      p.pickHeld = false; p.pickPressed = false;
      p.a = false; p.aPressed = false;
    }
  }
}
