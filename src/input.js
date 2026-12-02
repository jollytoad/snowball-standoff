// Two players on one keyboard.
// P1: A / D move, S crouch, W throw.
// P2: J / L move, K crouch, I throw.
const KEYMAPS = [
  { left: 'KeyA', right: 'KeyD', pick: 'KeyS', act: 'KeyW' },
  { left: 'KeyJ', right: 'KeyL', pick: 'KeyK', act: 'KeyI' },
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
      // Touch pad state, merged below with the keyboard state.
      tL: false, tR: false,
      tPickPressed: false,
      tAct: false, tActPressed: false,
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
    this.initTouch(onAnyKey);
  }

  // Touch pads: a diamond of four buttons per player, wired to the
  // same per-player state as the keyboard so the game code cannot
  // tell the difference. Crouch is held (release stands up), throw
  // is held to charge (release throws).
  initTouch(onAnyKey) {
    const coarse = window.matchMedia
      && matchMedia('(pointer: coarse)').matches;
    if (coarse) document.body.classList.add('touch');

    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      onAnyKey('TouchStart');
      if (document.body.classList.contains('touch')) return;
      document.body.classList.add('touch');
      // Fullscreen and landscape lock: best effort, browser support
      // varies (iOS does neither, Android grants both on gesture).
      const el = document.documentElement;
      try {
        const fs = el.requestFullscreen?.();
        fs?.catch?.(() => {});
        screen.orientation?.lock?.('landscape')?.catch?.(() => {});
      } catch {}
    });

    for (const btn of document.querySelectorAll('.tbtn')) {
      const pad = btn.closest('.pad');
      if (!pad) continue;
      const pi = pad.classList.contains('p1pad') ? 0 : 1;
      const kind = btn.dataset.k;
      const p = this.players[pi];
      const press = () => {
        if (kind === 'left') p.tL = true;
        else if (kind === 'right') p.tR = true;
        else if (kind === 'pick') p.tPickPressed = true;
        else if (kind === 'act') { p.tAct = true; p.tActPressed = true; }
        btn.classList.add('on');
        onAnyKey('Touch');
      };
      const release = () => {
        if (kind === 'left') p.tL = false;
        else if (kind === 'right') p.tR = false;
        else if (kind === 'act') p.tAct = false;
        btn.classList.remove('on');
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        // Capture so a finger that slides off the button still
        // releases exactly where it pressed.
        try { btn.setPointerCapture(e.pointerId); } catch {}
        press();
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    }
  }

  axis(i) {
    const p = this.players[i];
    return ((p.r || p.tR) ? 1 : 0) - ((p.l || p.tL) ? 1 : 0);
  }

  pickHeld(i) {
    const p = this.players[i];
    return p.pickHeld;
  }

  consumePickPress(i) {
    const p = this.players[i];
    if (p.pickPressed) { p.pickPressed = false; return true; }
    if (p.tPickPressed) { p.tPickPressed = false; return true; }
    return false;
  }

  actHeld(i) {
    const p = this.players[i];
    return p.a || p.tAct;
  }

  consumeActPress(i) {
    const p = this.players[i];
    if (p.aPressed) { p.aPressed = false; return true; }
    if (p.tActPressed) { p.tActPressed = false; return true; }
    return false;
  }

  reset() {
    for (const p of this.players) {
      p.l = false; p.r = false;
      p.pickHeld = false; p.pickPressed = false;
      p.a = false; p.aPressed = false;
      p.tL = false; p.tR = false;
      p.tPickPressed = false;
      p.tAct = false; p.tActPressed = false;
    }
  }
}
