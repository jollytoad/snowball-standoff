import * as THREE from 'three';
import { initScene, createSnowfall } from './scene.js';
import { buildArena } from './arena.js';
import { Player, Snowball, Cover, Pile, Particles, RULES } from './entities.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';

const canvas = document.getElementById('game');
const { renderer, scene, camera, composer } = initScene(canvas);

const ui = {
  hud: document.getElementById('hud'),
  timer: document.getElementById('timer'),
  msg: document.getElementById('msg'),
  score: [document.getElementById('score1'), document.getElementById('score2')],
  tags: [document.getElementById('tag1'), document.getElementById('tag2')],
  menu: document.getElementById('menu'),
  end: document.getElementById('end'),
  winner: document.getElementById('winner'),
  finalscore: document.getElementById('finalscore'),
};

for (const tag of ui.tags) {
  const d = tag.querySelector('.dots');
  for (let i = 0; i < RULES.maxSnow; i++) d.appendChild(document.createElement('i'));
}

const snowfall = createSnowfall();
scene.add(snowfall.group);

const particles = new Particles(scene);
const audio = new AudioEngine();
const arena = buildArena(scene, scene.userData.halfW);
const piles = arena.pileXs.map(x => new Pile(scene, x));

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
};

let balls = [];
const covers = [];
const act = [
  { pickDown: false, pickT0: 0, throwDown: false, throwT0: 0 },
  { pickDown: false, pickT0: 0, throwDown: false, throwT0: 0 },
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
  piles.forEach(p => p.reset());
  input.reset();
  S.scores = [0, 0];
  S.timer = RULES.duration;
  S.lastCeil = -1;

  const half = playHalf();
  players[0].reset(-half * 0.72, 1);
  players[1].reset(half * 0.72, -1);
  for (const a of act) { a.pickDown = false; a.throwDown = false; }

  ui.menu.classList.add('hidden');
  ui.end.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.tags.forEach(t => t.classList.remove('hidden'));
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
  ui.msg.textContent = '';
  ui.winner.textContent = winner === 0 ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!';
  ui.winner.style.color = winner === 0 ? '#ff6b64' : '#5aff8f';
  ui.finalscore.textContent = `${S.scores[0]} - ${S.scores[1]}`;
  ui.end.classList.remove('hidden');
  ui.hud.classList.add('hidden');
  ui.tags.forEach(t => t.classList.add('hidden'));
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

  S.shake = Math.max(0, S.shake - dt * 2.2);
  const sh = S.shake * S.shake * 0.6;
  camera.position.x = (Math.random() * 2 - 1) * sh;
  camera.position.y = 9 + (Math.random() * 2 - 1) * sh;

  if (S.mode === 'menu' || S.mode === 'end') {
    if (S.mode === 'end') S.endLock -= dt;
    for (const p of players) p.update(dt, 0, bounds());
    updateTags();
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
    updateTags();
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

  // Player input and actions.
  for (let i = 0; i < 2; i++) {
    const p = players[i];
    const st = act[i];
    const axis = input.axis(i);

    // Pickup key: a quick tap gathers from a pile or builds cover.
    if (input.consumePickPress(i)) {
      st.pickDown = true;
      st.pickT0 = S.time;
    }
    if (st.pickDown && !input.pickHeld(i)) {
      st.pickDown = false;
      if (S.time - st.pickT0 < RULES.tapTime) tapAction(p);
    }

    // Throw key: hold to charge, release to throw.
    if (input.consumeActPress(i)) {
      st.throwDown = true;
      st.throwT0 = S.time;
      p.charging = p.stun <= 0 && p.snow >= 1;
      p.charge = 0;
    }
    if (st.throwDown && !input.actHeld(i)) {
      st.throwDown = false;
      if (p.charging) {
        throwBall(p, Math.min(1, (S.time - st.throwT0) / RULES.chargeTime));
      }
      p.charging = false;
      p.charge = 0;
    }
    p.update(dt, axis, b);
  }
  for (const c of covers) c.update(dt);
  for (const pile of piles) pile.update(dt);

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
    if (ball.y < RULES.ballRadius && ball.vy < 0) { splat(ball); dead = true; }
    if (Math.abs(ball.x) > half + 1.5 || ball.age > 5) dead = true;

    if (!dead) for (const c of covers) {
      if (Math.abs(ball.x - c.x) < c.w / 2 + RULES.ballRadius &&
          ball.y < c.h + RULES.ballRadius && ball.y > -0.2) {
        hitCover(c, ball);
        dead = true;
        break;
      }
    }

    if (!dead) for (let j = 0; j < 2; j++) {
      const p = players[j];
      if (p === ball.owner && ball.age < 0.35) continue;
      if (p.invuln > 0) continue;
      const cx = Math.max(p.x - 0.55, Math.min(ball.x, p.x + 0.55));
      const cy = Math.max(0, Math.min(ball.y, 1.95));
      if ((ball.x - cx) ** 2 + (ball.y - cy) ** 2 < 0.52) {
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
        ui.msg.textContent = 'OVERTIME!';
        ui.timer.textContent = 'OT';
        audio.beep(3);
      } else {
        endMatch(S.scores[0] > S.scores[1] ? 0 : 1);
      }
    }
  }

  updateHUD();
  updateTags();
}

// ---------- actions ----------

function tapAction(p) {
  const pile = piles.find(q => Math.abs(q.x - p.x) < 0.95);
  if (pile && pile.level >= 1 && p.snow < RULES.maxSnow) {
    const got = pile.take(RULES.gatherAmount);
    p.snow = Math.min(RULES.maxSnow, p.snow + got);
    audio.gather();
    particles.burst(p.x, 1.2, 0xffffff, 6, 2.5);
    return;
  }
  tryBuild(p);
}

function tryBuild(p) {
  const half = playHalf();
  const spotX = p.x + p.face * 1.8;
  if (p.snow < RULES.buildCost) { audio.empty(); return; }
  if (Math.abs(spotX) > half - 0.5) { audio.empty(); return; }
  if (piles.some(q => Math.abs(q.x - spotX) < 1.6)) { audio.empty(); return; }

  const existing = covers.find(c => c.owner === p.index && Math.abs(c.x - spotX) < 1.2);
  if (existing) {
    if (existing.type === 'wall') {
      p.snow -= RULES.buildCost;
      existing.upgrade();
      audio.build();
      particles.burst(spotX, 1, 0xffffff, 12, 3);
    } else {
      audio.empty();
    }
    return;
  }

  if (covers.filter(c => c.owner === p.index).length >= RULES.maxCovers) { audio.empty(); return; }
  p.snow -= RULES.buildCost;
  covers.push(new Cover(scene, spotX, 'wall', p.index));
  audio.build();
  particles.burst(spotX, 0.8, 0xffffff, 12, 3);
}

function throwBall(p, charge) {
  if (p.snow < 1) { audio.empty(); return; }
  p.snow--;
  p.swing = 1;
  const ball = new Snowball(scene, p);
  ball.x = p.x + p.face * 0.65;
  ball.y = p.y + 1.2;
  ball.vx = p.face * (10 + 15 * charge);
  ball.vy = 5.5 + 7 * charge;
  ball.mesh.position.set(ball.x, ball.y, 0);
  balls.push(ball);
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
  let nearest = null;
  for (const q of piles) {
    if (!nearest || Math.abs(q.x - c.x) < Math.abs(nearest.x - c.x)) nearest = q;
  }
  if (nearest) nearest.add(3);
}

function hitPlayer(ball, p) {
  S.scores[ball.owner.index]++;
  const el = ui.score[ball.owner.index];
  el.textContent = S.scores[ball.owner.index];
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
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
    const tag = ui.tags[i];
    const dots = tag.querySelectorAll('.dots i');
    dots.forEach((d, di) => d.classList.toggle('on', di < p.snow));
    tag.querySelector('.charge').style.width = `${p.charge * 100}%`;
  }
}

const proj = new THREE.Vector3();

function updateTags() {
  for (let i = 0; i < 2; i++) {
    const p = players[i];
    proj.set(p.x, p.y + 2.7, 0).project(camera);
    const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    ui.tags[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}

// Kick things off with the players idling behind the menu.
players[0].reset(-playHalf() * 0.72, 1);
players[1].reset(playHalf() * 0.72, -1);
frame();
