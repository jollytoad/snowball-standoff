import * as THREE from 'three';
import { initScene, createSnowfall } from './scene.js';
import { buildArena } from './arena.js';
import { Player, Snowball, Cover, Present, Particles, PRESENT_SCALE, RULES } from './entities.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Santa } from './santa.js';

const canvas = document.getElementById('game');
const { renderer, scene, camera, composer, glitch } = initScene(canvas);

const ui = {
  hud: document.getElementById('hud'),
  timer: document.getElementById('timer'),
  msg: document.getElementById('msg'),
  score: [document.getElementById('score1'), document.getElementById('score2')],
  snow: [document.getElementById('snow1'), document.getElementById('snow2')],
  menu: document.getElementById('menu'),
  end: document.getElementById('end'),
  winner: document.getElementById('winner'),
  finalscore: document.getElementById('finalscore'),
};

for (const s of ui.snow) {
  for (let i = 0; i < RULES.maxSnow; i++) s.appendChild(document.createElement('i'));
}

const snowfall = createSnowfall();
scene.add(snowfall.group);

const particles = new Particles(scene);
const audio = new AudioEngine();
const arena = buildArena(scene, scene.userData.halfW);
// Re-spread scenery whenever the window (and so the camera width) changes.
window.addEventListener('resize', () => arena.resize(scene.userData.halfW));
const santa = new Santa(scene, audio);

const presents = [];
// Santa drops only once a match is actually running.
santa.onDrop = (x, y) => {
  if (S.mode !== 'play') return;
  const half = playHalf();
  let px = Math.max(-half + 0.5, Math.min(half - 0.5, x));
  // Nudge away from presents already on the ground.
  for (const pr of presents) {
    if (Math.abs(pr.x - px) < 1.1 * PRESENT_SCALE) px += (px > pr.x ? 1.1 : -1.1) * PRESENT_SCALE;
  }
  presents.push(new Present(scene, Math.max(-half + 0.5, Math.min(half - 0.5, px)), y));
  audio.popDrop();
};

const players = [
  new Player(scene, 0, 0, 1),
  new Player(scene, 1, 0, -1),
];

const S = {
  mode: 'menu',          // menu | countdown | play | overtime | end
  timer: RULES.duration,
  cd: 0,
  scores: [0, 0],
  endLock: 0,
  lastCeil: -1,
  lastLabel: '',
  shake: 0,
  time: 0,
  rink: 0,        // seconds left of slippery-floor power
};

let balls = [];
const covers = [];
const act = [
  { throwDown: false, throwT0: 0 },
  { throwDown: false, throwT0: 0 },
];

function playHalf() {
  return scene.userData.halfW - 1.2;
}

const input = new Input((code) => {
  audio.init();
  if (code === 'KeyM') { audio.toggle(); return; }
  if (S.mode === 'menu') startMatch();
  else if (S.mode === 'end' && S.endLock <= 0) startMatch();
});

// ---------- match flow ----------

function startMatch() {
  arena.randomizeDecor();
  for (const c of [...covers]) c.dispose(scene);
  covers.length = 0;
  for (const b of balls) { scene.remove(b.mesh); scene.remove(b.blob); }
  balls = [];
  clearPresents();
  S.rink = 0;
  input.reset();
  S.scores = [0, 0];
  S.timer = RULES.duration;
  S.lastCeil = -1;

  const half = playHalf();
  players[0].reset(-half * 0.72, 1);
  players[1].reset(half * 0.72, -1);
  for (const a of act) { a.throwDown = false; }

  ui.menu.classList.add('hidden');
  ui.end.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.score[0].textContent = '0';
  ui.score[1].textContent = '0';
  ui.timer.textContent = fmt(RULES.duration);
  ui.timer.classList.remove('low');
  ui.msg.textContent = '';

  S.mode = 'countdown';
  S.cd = 3.7;
  S.lastLabel = '';
}

function endMatch(winner) {
  S.mode = 'end';
  S.endLock = 0.8;
  audio.stopMusic();
  audio.win();
  clearPresents();
  S.rink = 0;
  arena.setRink(false);
  for (const p of players) { p.effect = null; p.effectT = 0; p.frozen = false; }
  ui.msg.textContent = '';
  ui.winner.textContent = winner === 0 ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!';
  ui.winner.style.color = winner === 0 ? '#ff6b64' : '#5aff8f';
  ui.finalscore.textContent = `${S.scores[0]} - ${S.scores[1]}`;
  ui.end.classList.remove('hidden');
  ui.hud.classList.add('hidden');
}

// ---------- main loop ----------

const clock = new THREE.Clock();

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  S.time += dt;
  step(dt);
  composer.render();
}

function step(dt) {
  snowfall.update(dt, S.time);
  particles.update(dt);
  arena.animate(S.time, dt);
  santa.update(dt);
  glitch.update(dt);

  S.shake = Math.max(0, S.shake - dt * 2.2);
  const sh = S.shake * S.shake * 0.6;
  camera.position.x = (Math.random() * 2 - 1) * sh;
  camera.position.y = 9 + (Math.random() * 2 - 1) * sh;

  // Previews only exist during play; simulate() re-shows them.
  hideTraj();

  if (S.mode === 'menu' || S.mode === 'end') {
    if (S.mode === 'end') S.endLock -= dt;
    for (const p of players) p.update(dt, 0, bounds());
    return;
  }

  if (S.mode === 'countdown') {
    S.cd -= dt;
    const label = S.cd > 0.7 ? String(Math.ceil(S.cd - 0.7)) : 'GO!';
    if (label !== S.lastLabel) {
      S.lastLabel = label;
      ui.msg.textContent = label;
      if (label === 'GO!') { audio.go(); audio.startMusic(); }
      else audio.beep(Number(label));
    }
    if (S.cd <= 0) { S.mode = 'play'; ui.msg.textContent = ''; }
    for (const p of players) p.update(dt, 0, bounds());
    return;
  }

  simulate(dt);
}

function bounds() {
  const half = playHalf();
  return { min: -half, max: half };
}

// ---------- play simulation ----------

function simulate(dt) {
  const half = playHalf();
  const b = bounds();

  // Presents fall, settle and wait a short while to be caught.
  for (let i = presents.length - 1; i >= 0; i--) {
    const pr = presents[i];
    pr.update(dt);
    if (pr.dead) {
      // Nobody wanted it: it sinks away in a puff of snow.
      particles.burst(pr.x, 0.4, 0xffffff, 5, 2);
      pr.dispose();
      presents.splice(i, 1);
      continue;
    }
    if (pr.rest) {
      for (let j = 0; j < 2; j++) {
        const p = players[j];
        if (Math.abs(p.x - pr.x) < p.hitHalf() + 0.25 + (PRESENT_SCALE - 1) * 0.4
            && p.y < 1.5 && p.stun <= 0) {
          catchPresent(p, pr);
          presents.splice(i, 1);
          break;
        }
      }
    }
  }

  // Ice rink: a world power that makes the floor slippery for both.
  const slip = S.rink > 0;
  if (slip) {
    S.rink -= dt;
    if (Math.random() < dt * 5) {
      particles.burst((Math.random() * 2 - 1) * half, 0.15, 0xbfe8ff, 1, 1);
    }
  }
  arena.setRink(slip);

  // Player input and actions.
  for (let i = 0; i < 2; i++) {
    const p = players[i];
    const st = act[i];
    // Frozen: the opponent's freeze power-up locks you down. Presses
    // are still consumed so they do not queue up for after the thaw.
    const frozen = isFrozen(p);
    p.frozen = frozen;
    const axis = frozen ? 0 : input.axis(i);

    // Pick key: crouch. You stay crouched until you press throw.
    if (input.consumePickPress(i)) {
      if (!frozen && !p.crouched && p.stun <= 0) {
        p.crouched = true;
        audio.crouch();
      }
    }

    // Throw key: stand up while crouched, otherwise charge and throw.
    if (input.consumeActPress(i)) {
      st.throwDown = true;
      st.throwT0 = S.time;
      if (!frozen) {
        if (p.crouched) {
          finalizePush(p);
        } else {
          p.charging = p.stun <= 0 && p.snow >= 1;
          if (!p.charging && p.stun <= 0) audio.empty();
          p.charge = 0;
        }
      }
    }
    if (st.throwDown && !input.actHeld(i)) {
      st.throwDown = false;
      if (p.charging && !frozen) {
        throwBall(p, Math.min(1, (S.time - st.throwT0) / RULES.chargeTime));
      }
      p.charging = false;
      p.charge = 0;
    }
    p.update(dt, axis, b, slip);

    // Crouch-walking pushes snow: it fills your pockets and grows a
    // loose snowball ahead of you.
    if (p.crouched && p.stun <= 0 && axis !== 0 && p.y === 0) {
      p.pushSnow += RULES.gatherRate * dt;
      p.pushX = p.x + p.face * 1.1 * p.size;
      p.updatePushBall();
      if (Math.random() < dt * 7) {
        particles.burst(p.x - p.face * 0.5, 0.35, 0xffffff, 1, 1.6);
      }
    }
  }
  for (const c of covers) c.update(dt);

  // Throw previews: trace the arc each charging player will send.
  // The preview matches the middle ball of a triple spread.
  for (let i = 0; i < 2; i++) {
    const p = players[i];
    if (p.charging && p.snow >= 1 && p.stun <= 0) {
      showTraj(i, p);
    }
  }

  // Snowballs.
  for (let bi = balls.length - 1; bi >= 0; bi--) {
    const ball = balls[bi];
    ball.age += dt;
    ball.vy -= RULES.gravity * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.mesh.position.set(ball.x, ball.y, 0);
    ball.mesh.rotation.z -= dt * 6 * Math.sign(ball.vx || 1);
    ball.updateShadow();

    let dead = false;
    if (ball.y < RULES.ballRadius * ball.s && ball.vy < 0) { splat(ball); dead = true; }
    if (Math.abs(ball.x) > half + 1.5 || ball.age > 5) dead = true;

    if (!dead) for (const c of covers) {
      if (Math.abs(ball.x - c.x) < c.w / 2 + RULES.ballRadius * ball.s &&
          ball.y < c.h + RULES.ballRadius * ball.s && ball.y > -0.2) {
        hitCover(c, ball);
        dead = true;
        break;
      }
    }

    if (!dead) for (let j = 0; j < 2; j++) {
      const p = players[j];
      if (p === ball.owner && ball.age < 0.35) continue;
      if (p.invuln > 0) continue;
      const cx = Math.max(p.x - p.hitHalf(), Math.min(ball.x, p.x + p.hitHalf()));
      const cy = Math.max(0, Math.min(ball.y, p.hitTop()));
      const hitR = RULES.ballRadius * ball.s + 0.42;
      if ((ball.x - cx) ** 2 + (ball.y - cy) ** 2 < hitR * hitR) {
        hitPlayer(ball, p);
        dead = true;
        break;
      }
    }

    if (dead) {
      scene.remove(ball.mesh);
      scene.remove(ball.blob);
      balls.splice(bi, 1);
    }
  }

  // Timer.
  if (S.mode === 'play') {
    S.timer -= dt;
    const c = Math.ceil(Math.max(0, S.timer));
    if (c !== S.lastCeil) {
      S.lastCeil = c;
      if (c <= 5 && c > 0) audio.tick();
    }
    ui.timer.classList.toggle('low', S.timer <= 10.05);
    if (S.timer <= 0) {
      if (S.scores[0] === S.scores[1]) {
        S.mode = 'overtime';
        ui.msg.textContent = 'SUDDEN DEATH!';
        ui.timer.textContent = 'SD';
        audio.beep(3);
        // Sudden death stays pure: no presents, no active powers.
        clearPresents();
        S.rink = 0;
        arena.setRink(false);
        for (const p of players) { p.effect = null; p.effectT = 0; p.frozen = false; }
      } else {
        endMatch(S.scores[0] > S.scores[1] ? 0 : 1);
      }
    }
  }

  updateHUD();
}

// ---------- actions ----------

function isFrozen(p) {
  const opp = players[1 - p.index];
  return opp.effect === 'freeze' && opp.effectT > 0;
}

function clearPresents() {
  for (const pr of presents) pr.dispose();
  presents.length = 0;
}

// Random contents, decided at pickup. A new power-up replaces the
// old. Two rare one-shot specials: coal empties your snow, gold
// tops it up - each lands about one present in ten.
const RARE_ODDS = 0.1;

function catchPresent(p, pr) {
  const powers = ['triple', 'shield', 'freeze', 'rink'];
  const roll = Math.random();
  const type = roll < RARE_ODDS
    ? 'coal'
    : roll < RARE_ODDS * 2
      ? 'gold'
      : powers[(Math.random() * powers.length) | 0];
  audio.pickup();
  if (type === 'coal') {
    p.snow = 0;
    p.pushSnow = 0;
    p.removePushBall();
    audio.coal();
    popIcon(pr.x, pr.y + 0.8 * PRESENT_SCALE, type);
    particles.burst(pr.x, 0.6, 0x3a3a44, 8, 3);
  } else if (type === 'gold') {
    p.snow = RULES.maxSnow;
    audio.gold();
    popIcon(pr.x, pr.y + 0.8 * PRESENT_SCALE, type);
    particles.burst(pr.x, 0.6, 0xffd75e, 10, 3);
  } else if (type === 'rink') {
    // World power: the floor turns to ice for everyone.
    S.rink = RULES.rinkTime;
    audio.rink();
    popIcon(pr.x, pr.y + 0.8 * PRESENT_SCALE, type);
    particles.burst(pr.x, 0.6, 0xbfe8ff, 10, 3);
  } else {
    p.effect = type;
    p.effectT = type === 'freeze' ? RULES.freezeTime : RULES.powerTime;
    if (type === 'freeze') audio.freezeSfx();
    popIcon(pr.x, pr.y + 0.8 * PRESENT_SCALE, type);
  }
  particles.burst(pr.x, 0.6, 0xffffff, 8, 3);
  pr.dispose();
}

const ICONS = {
  triple: `<svg viewBox="0 0 40 24"><g fill="#fff"><circle cx="8" cy="17" r="5"/><circle cx="20" cy="9" r="6"/><circle cx="32" cy="17" r="5"/></g></svg>`,
  shield: `<svg viewBox="0 0 24 28"><path fill="#ffd75e" stroke="#fff" stroke-width="1.5" d="M12 1.5 L22 5.5 V13 C22 21 17 25.5 12 27 C7 25.5 2 21 2 13 V5.5 Z"/></svg>`,
  freeze: `<svg viewBox="0 0 24 28"><g stroke="#bfe8ff" stroke-width="2" stroke-linecap="round"><line x1="12" y1="2" x2="12" y2="26"/><line x1="3" y1="7" x2="21" y2="21"/><line x1="21" y1="7" x2="3" y2="21"/></g></svg>`,
  coal: `<svg viewBox="0 0 24 28"><path fill="#26262e" stroke="#565664" stroke-width="1.5" d="M5 16 L4 10 L9 5 L16 4 L20 9 L19 15 L15 20 L9 20 Z"/><path stroke="#6a6a7a" stroke-width="1.2" d="M8 10 L12 13 M14 8 L13 14"/></svg>`,
  gold: `<svg viewBox="0 0 24 28"><path fill="#ffd75e" stroke="#a8842a" stroke-width="1.5" d="M3 19 L6 10 H18 L21 19 Z"/><path stroke="#fff2c0" stroke-width="1.2" d="M7 12 L8.5 17"/><circle cx="12" cy="5" r="1.6" fill="#fff2c0"/><circle cx="16.5" cy="6.5" r="1.2" fill="#fff2c0"/></svg>`,
  rink: `<svg viewBox="0 0 24 28"><rect x="2" y="12" width="20" height="10" rx="3" fill="#bfe8ff" stroke="#fff" stroke-width="1.5"/><path stroke="#fff" stroke-width="1.5" d="M6 15 L10 19 M12 15 L16 19"/><path stroke="#bfe8ff" stroke-width="2" stroke-linecap="round" d="M8 8 L14 4"/></svg>`,
};

// The won power-up briefly jumps out of the box for both to see.
function popIcon(x, y, type) {
  proj.set(x, y, 0).project(camera);
  const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
  const el = document.createElement('div');
  el.className = 'pop';
  el.innerHTML = ICONS[type];
  el.style.left = `${sx.toFixed(1)}px`;
  el.style.top = `${sy.toFixed(1)}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

// Standing up from a crouch: pocket the pushed snow, then settle the
// loose ball into a snowman (6+) where it lies. Cover is skipped if
// the spot is taken or the cap is reached - all or nothing.
function finalizePush(p) {
  p.crouched = false;
  const amt = Math.floor(p.pushSnow);
  if (amt > 0) {
    p.snow = Math.min(RULES.maxSnow, p.snow + amt);
    audio.gather();
  }
  const half = playHalf();
  const okSpot = amt >= RULES.coverSnowmanSnow &&
    Math.abs(p.pushX) < half - 0.625 * p.size &&
    !covers.some(c => Math.abs(c.x - p.pushX) < c.w * 0.8) &&
    covers.filter(c => c.owner === p.index).length < RULES.maxCovers;
  if (okSpot) {
    covers.push(new Cover(scene, p.pushX, p.index));
    audio.build();
    particles.burst(p.pushX, 0.9, 0xffffff, 10, 3);
  } else if (amt > 0) {
    particles.burst(p.pushX, 0.6, 0xffffff, 5, 2);
  }
  p.pushSnow = 0;
  p.removePushBall();
}

function throwBall(p, charge) {
  if (p.snow < 1) { audio.empty(); return; }
  p.snow--;
  p.swing = 1;
  const spread = p.effect === 'triple' && p.effectT > 0;
  const n = spread ? 3 : 1;
  for (let k = 0; k < n; k++) {
    const ball = new Snowball(scene, p);
    ball.x = p.x + p.face * 0.65 * p.size;
    ball.y = p.y + 1.2 * p.size;
    ball.vx = p.face * (RULES.throwSpeed + RULES.throwSpeedCharge * charge) * (spread ? [1, 0.92, 1.08][k] : 1);
    ball.vy = RULES.throwArc + RULES.throwArcCharge * charge + (spread ? [0, 2.4, -2.4][k] : 0);
    ball.mesh.position.set(ball.x, ball.y, 0);
    balls.push(ball);
  }
  audio.throwSfx(charge);
}

function hitCover(c, ball) {
  c.hp--;
  c.flash = 1;
  audio.coverHit();
  particles.burst(ball.x, ball.y, 0xffffff, 6, 3);
  if (c.hp <= 0) destroyCover(c);
}

function destroyCover(c) {
  const i = covers.indexOf(c);
  if (i >= 0) covers.splice(i, 1);
  c.dispose(scene);
  particles.burst(c.x, 0.8, 0xffffff, 18, 4);
  audio.crumble();
}

function hitPlayer(ball, p) {
  // Shield: the hit does nothing - no score, no knockback, no stun.
  if (p.effect === 'shield' && p.effectT > 0) {
    audio.clink();
    particles.burst(ball.x, ball.y, 0xffd75e, 6, 2.5);
    return;
  }
  // A hit thaws a frozen player: score first, then end the freeze.
  S.scores[ball.owner.index]++;
  const el = ui.score[ball.owner.index];
  el.textContent = S.scores[ball.owner.index];
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  if (isFrozen(p)) {
    const opp = players[1 - p.index];
    opp.effect = null;
    opp.effectT = 0;
    audio.thaw();
  }
  if (p.crouched) finalizePush(p);
  const dir = Math.sign(p.x - ball.x) || Math.sign(ball.vx) || 1;
  p.applyHit(dir);
  audio.hit();
  particles.burst(p.x, 1.2, p.index === 0 ? 0xff6b64 : 0x5aff8f, 10, 4);
  S.shake = 1;
  if (S.mode === 'overtime') endMatch(ball.owner.index);
}

function splat(ball) {
  particles.burst(ball.x, 0.2, 0xffffff, 5, 2);
}

// ---------- throw preview ----------

// Trajectory dots live in HUD space (projected from world space) so
// they stay crisp and readable - small in-scene markers drown in the
// ambient occlusion and falling snow. Same physics as throwBall.
const TDOTS = 16;

function makeTrajDots() {
  const dots = [];
  for (let i = 0; i < TDOTS; i++) {
    const d = document.createElement('div');
    d.className = 'tdot';
    d.style.display = 'none';
    document.body.appendChild(d);
    dots.push(d);
  }
  return dots;
}

const traj = [makeTrajDots(), makeTrajDots()];

function showTraj(i, p) {
  const dots = traj[i];
  const vx = p.face * (RULES.throwSpeed + RULES.throwSpeedCharge * p.charge);
  let px = p.x + p.face * 0.65, py = p.y + 1.2;
  let vy = RULES.throwArc + RULES.throwArcCharge * p.charge;
  const dt = 0.09;
  // Full charge: the trail blinks - release now.
  const blink = p.charge >= 0.995 && Math.floor(S.time * 8) % 2 === 0 ? 0.35 : 1;
  for (let k = 0; k < TDOTS; k++) {
    vy -= RULES.gravity * dt;
    px += vx * dt;
    py += vy * dt;
    const d = dots[k];
    if (py < RULES.ballRadius) { d.style.display = 'none'; continue; }
    proj.set(px, py, 0).project(camera);
    d.style.display = 'block';
    d.style.transform =
      `translate(${((proj.x * 0.5 + 0.5) * innerWidth - 6).toFixed(1)}px,` +
      ` ${((-proj.y * 0.5 + 0.5) * innerHeight - 6).toFixed(1)}px)`;
    d.style.opacity = ((0.9 - k * 0.035) * blink).toFixed(2);
  }
}

function hideTraj() {
  for (const dots of traj) {
    for (const d of dots) {
      if (d.style.display !== 'none') d.style.display = 'none';
    }
  }
}

// ---------- HUD ----------

function fmt(s) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function updateHUD() {
  if (S.mode === 'play') {
    const c = Math.ceil(Math.max(0, S.timer));
    const txt = fmt(c);
    if (ui.timer.textContent !== txt) ui.timer.textContent = txt;
  }
  for (let i = 0; i < 2; i++) {
    const p = players[i];
    const dots = ui.snow[i].querySelectorAll('i');
    dots.forEach((d, di) => d.classList.toggle('on', di < p.snow));
  }
}

const proj = new THREE.Vector3();

players[0].reset(-playHalf() * 0.72, 1);
players[1].reset(playHalf() * 0.72, -1);
frame();
