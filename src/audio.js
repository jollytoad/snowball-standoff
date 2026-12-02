// Chiptune engine: Web Audio only, no files. A small square-wave lead,
// triangle bass and noise hats play an original jingle-style loop.

const STEP = 0.14;

// [midi note, length in steps]. 64 steps total, four bars of sixteen.
const MELODY = [
  [67, 2], [71, 2], [74, 2], [71, 2], [67, 2], [71, 2], [74, 4],
  [76, 2], [74, 2], [71, 2], [67, 2], [69, 2], [71, 2], [69, 4],
  [67, 2], [71, 2], [74, 2], [71, 2], [79, 2], [76, 2], [74, 4],
  [78, 2], [79, 2], [74, 2], [71, 2], [67, 8],
];

// Bass root per bar-quarter: G C G D progressions.
const BASS = [43, 43, 50, 43, 48, 48, 43, 43, 43, 43, 50, 43, 50, 50, 43, 43];

function midi(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function expand(seq) {
  const map = {};
  let s = 0;
  for (const [n, d] of seq) {
    if (n > 0) map[s] = { f: midi(n), d: d * STEP * 0.85 };
    s += d;
  }
  return map;
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicMuted = false;
    this.timer = null;
    this.step = 0;
    this.nextT = 0;
    this.melMap = expand(MELODY);
  }

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggle() {
    this.toggleMusic();
  }

  // M only silences the music loop. Sound effects always play.
  toggleMusic() {
    this.musicMuted = !this.musicMuted;
  }

  tone({ f0 = 440, f1 = null, dur = 0.15, type = 'square', vol = 0.15, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  noise({ dur = 0.1, vol = 0.1, freq = 2000, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  // ---- music ----

  startMusic() {
    this.init();
    if (!this.ctx || this.timer) return;
    this.step = 0;
    this.nextT = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.pump(), 60);
  }

  stopMusic() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  pump() {
    if (!this.ctx) return;
    while (this.nextT < this.ctx.currentTime + 0.3) {
      this.playStep(this.step, this.nextT);
      this.step = (this.step + 1) % 64;
      this.nextT += STEP;
    }
  }

  playStep(i, t) {
    if (this.musicMuted) return;
    const when = Math.max(0, t - this.ctx.currentTime);
    const note = this.melMap[i];
    if (note) {
      this.tone({ f0: note.f, dur: note.d, type: 'square', vol: 0.055, when });
    }
    if (i % 4 === 0) {
      this.tone({ f0: midi(BASS[(i / 4) | 0]), dur: STEP * 3.2, type: 'triangle', vol: 0.09, when });
    }
    if (i % 2 === 0) {
      this.noise({ dur: 0.03, vol: 0.02, freq: 6000, when });
    }
  }

  // ---- sound effects ----

  gather() {
    this.tone({ f0: 520, f1: 780, dur: 0.08, vol: 0.12 });
    this.tone({ f0: 780, f1: 1040, dur: 0.09, vol: 0.12, when: 0.06 });
  }

  throwSfx(power) {
    this.noise({ dur: 0.16, vol: 0.1 + power * 0.08, freq: 900 + power * 1600 });
    this.tone({ f0: 300 + power * 150, f1: 120, dur: 0.12, type: 'square', vol: 0.05 });
  }

  hit() {
    this.tone({ f0: 320, f1: 70, dur: 0.18, vol: 0.2 });
    this.noise({ dur: 0.12, vol: 0.14, freq: 1200 });
  }

  coverHit() {
    this.tone({ f0: 220, f1: 140, dur: 0.1, type: 'triangle', vol: 0.14 });
    this.noise({ dur: 0.07, vol: 0.08, freq: 700 });
  }

  crumble() {
    this.noise({ dur: 0.3, vol: 0.16, freq: 500 });
    this.tone({ f0: 180, f1: 60, dur: 0.25, type: 'triangle', vol: 0.15 });
  }

  build() {
    this.tone({ f0: 90, f1: 60, dur: 0.12, type: 'triangle', vol: 0.22 });
    [440, 550, 660].forEach((f, i) => {
      this.tone({ f0: f, dur: 0.08, vol: 0.09, when: 0.05 + i * 0.05 });
    });
  }

  crouch() {
    this.noise({ dur: 0.12, vol: 0.06, freq: 480 });
  }

  empty() {
    this.tone({ f0: 200, f1: 150, dur: 0.08, vol: 0.08 });
  }

  beep(n) {
    this.tone({ f0: 440, dur: 0.12, vol: 0.12 });
  }

  go() {
    this.tone({ f0: 840, dur: 0.35, vol: 0.15 });
    this.tone({ f0: 630, dur: 0.35, vol: 0.1, when: 0.02 });
  }

  tick() {
    this.tone({ f0: 1200, dur: 0.05, vol: 0.07 });
  }

  win() {
    [79, 83, 86, 91].forEach((n, i) => {
      this.tone({ f0: midi(n), dur: 0.16, vol: 0.13, when: i * 0.13 });
    });
    this.tone({ f0: midi(91), dur: 0.5, vol: 0.12, when: 0.55 });
  }

  // Sleigh-bell shake plus the opening bars of the song, as Santa
  // sweeps in over the sky.
  jingle() {
    this.noise({ dur: 0.9, vol: 0.045, freq: 5200, when: 0 });
    this.noise({ dur: 0.7, vol: 0.035, freq: 5200, when: 0.9 });
    const q = 0.11;
    // B B B / B B B / B D G A B ("jingle bells, jingle bells, ...")
    const run = [[71, q], [71, q], [71, q * 2], [71, q], [71, q], [71, q * 2], [71, q], [74, q], [79, q], [81, q], [83, q * 3]];
    let t = 0.05;
    for (const [n, d] of run) {
      this.tone({ f0: midi(n), dur: d * 0.9, type: 'square', vol: 0.055, when: t });
      this.tone({ f0: midi(n) * 2.001, dur: d * 0.7, type: 'triangle', vol: 0.03, when: t });
      t += d;
    }
  }

  // ---- power-up sounds ----

  // A present tumbles out of the sack.
  popDrop() {
    this.tone({ f0: 660, f1: 440, dur: 0.12, type: 'triangle', vol: 0.09 });
  }

  // Caught: bright rising chime.
  pickup() {
    [76, 83, 88].forEach((n, i) => {
      this.tone({ f0: midi(n), dur: 0.1, type: 'square', vol: 0.1, when: i * 0.06 });
    });
    this.tone({ f0: midi(88), dur: 0.25, type: 'triangle', vol: 0.09, when: 0.18 });
  }

  // A snowball bounces off a shield.
  clink() {
    this.tone({ f0: 1400, f1: 900, dur: 0.09, type: 'triangle', vol: 0.14 });
    this.noise({ dur: 0.06, vol: 0.06, freq: 4200 });
  }

  // Frozen solid.
  freezeSfx() {
    this.tone({ f0: 900, f1: 180, dur: 0.4, type: 'triangle', vol: 0.12 });
    this.noise({ dur: 0.35, vol: 0.1, freq: 2400 });
  }

  // The ice cracks and the player moves again.
  thaw() {
    this.noise({ dur: 0.2, vol: 0.12, freq: 1200 });
    this.tone({ f0: 300, f1: 700, dur: 0.15, type: 'triangle', vol: 0.1, when: 0.05 });
  }

  // Coal: a dull crunch and a sad descending drone.
  coal() {
    this.noise({ dur: 0.25, vol: 0.14, freq: 300 });
    this.tone({ f0: 220, f1: 110, dur: 0.5, type: 'square', vol: 0.09, when: 0.08 });
    this.tone({ f0: 165, f1: 82, dur: 0.6, type: 'triangle', vol: 0.09, when: 0.2 });
  }

  // Gold: a bright shimmering run, the exact opposite of coal.
  gold() {
    [79, 83, 86, 91].forEach((n, i) => {
      this.tone({ f0: midi(n) * 2, dur: 0.09, type: 'triangle', vol: 0.09, when: i * 0.07 });
    });
    this.tone({ f0: midi(91) * 2, dur: 0.35, type: 'square', vol: 0.06, when: 0.3 });
    this.noise({ dur: 0.5, vol: 0.04, freq: 5200, when: 0.05 });
  }

  // Ice rink: a glassy descending gliss and a squeaky shimmer.
  rink() {
    this.tone({ f0: 1400, f1: 500, dur: 0.3, type: 'sine', vol: 0.1 });
    this.tone({ f0: 700, f1: 250, dur: 0.3, type: 'triangle', vol: 0.08, when: 0.12 });
    this.noise({ dur: 0.4, vol: 0.06, freq: 6400, when: 0.05 });
  }
}
