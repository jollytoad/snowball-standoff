import * as THREE from 'three';
import { IS_TOUCH } from './touch.js';

// All gameplay tuning lives here.
export const RULES = {
  duration: 90,        // match length in seconds
  gravity: 42,
  moveSpeed: 9.5,
  crouchSpeed: 0.55,   // move speed multiplier while crouched
  gatherRate: 2.5,     // snow per second while crouch-walking
  maxSnow: 12,         // player inventory cap
  coverSnowmanSnow: 6, // pushed snow needed for a snowman
  snowmanHP: 5,
  stunTime: 0.7,       // knocked down after a hit
  invulnTime: 1.25,    // grace period after a hit
  chargeTime: 0.9,     // seconds of hold for a full-power throw
  maxCovers: 4,        // structures per player
  ballRadius: 0.3,
  // Throw velocity: vx = throwSpeed + charge * throwSpeedCharge
  // (times facing), vy = throwArc + charge * throwArcCharge. The
  // trajectory preview mirrors these exactly.
  throwSpeed: 10, throwSpeedCharge: 15,
  throwArc: 5.5, throwArcCharge: 7,
  powerTime: 8,        // power-up effect length in seconds
  freezeTime: 2,       // freeze holds for less: it is total lock
  rinkTime: 12,        // the ice rink stays frozen a long while
  presentLife: 2,      // seconds a landed present waits before vanishing
};

// Soft fake contact shadows, drawn on the back wall. A projected
// shadow map cannot land naturally on a vertical floor, so side-view
// games pin a soft ellipse under each object instead. It also makes a
// handy landing indicator for flying snowballs.
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(5, 8, 25, 1)');
  g.addColorStop(0.5, 'rgba(5, 8, 25, 0.5)');
  g.addColorStop(1, 'rgba(5, 8, 25, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

function makeBlob(w, h, opacity) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map: blobTexture(),
      transparent: true,
      depthWrite: false,
      opacity,
    })
  );
  m.position.z = -1.42;
  return m;
}

// Shared geometry/material for the loose snowball you push while
// crouch-walking.
const pushBallGeo = new THREE.SphereGeometry(1, 14, 12);
const pushBallMat = new THREE.MeshStandardMaterial({
  color: 0xf3f7ff, roughness: 0.85, emissive: 0x9fb8e8, emissiveIntensity: 0.25,
});

export class Player {
  constructor(scene, index, x, face) {
    this.scene = scene;
    this.index = index;
    this.snow = 0;
    this.stun = 0;
    this.invuln = 0;
    this.charging = false;
    this.charge = 0;
    this.swing = 0;
    this.walkT = 0;
    this.crouched = false;
    this.crouchV = 0;
    this.pushSnow = 0;
    this.pushX = x;
    this.pushBall = null;
    this.effect = null;   // 'triple' | 'shield' | 'freeze' | null
    this.effectT = 0;
    this.frozen = false;  // set by main: the opponent froze you
    // Touch screens are small: players render and collide at 2x so
    // the actors stay readable on a phone.
    this.deviceScale = IS_TOUCH ? 2 : 1;
    this.build();
    scene.add(this.group);
    this.blob = makeBlob(1.9, 0.62, 0.55);
    scene.add(this.blob);
    this.reset(x, face);
  }

  reset(x, face) {
    this.x = x; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.face = face;
    this.hitDir = face;
    this.snow = 0;
    this.stun = 0; this.invuln = 0;
    this.charging = false; this.charge = 0;
    this.swing = 0; this.walkT = 0;
    this.crouched = false; this.crouchV = 0;
    this.pushSnow = 0; this.pushX = x;
    this.effect = null; this.effectT = 0;
    this.frozen = false;
    this.removePushBall();
    this.group.visible = true;
    this.visual.rotation.z = 0;
    this.animate(0.016);
  }

  build() {
    const c = this.index === 0
      ? { coat: 0xd8433c, trim: 0xf4f4f4, pants: 0x343a55 }
      : { coat: 0x2fa860, trim: 0xf2c14e, pants: 0x4b3f6e };
    const skin = 0xf2c9a0;

    this.group = new THREE.Group();
    this.visual = new THREE.Group();
    this.group.add(this.visual);

    const mat = (color, extra = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

    // Legs (pivot at the hip so they can swing).
    const legGeo = new THREE.BoxGeometry(0.2, 0.52, 0.24);
    this.legL = new THREE.Group();
    this.legR = new THREE.Group();
    const legLMesh = new THREE.Mesh(legGeo, mat(c.pants));
    const legRMesh = new THREE.Mesh(legGeo, mat(c.pants));
    legLMesh.position.y = -0.26;
    legRMesh.position.y = -0.26;
    this.legL.add(legLMesh);
    this.legR.add(legRMesh);
    this.legL.position.set(-0.17, 0.52, 0);
    this.legR.position.set(0.17, 0.52, 0);

    // Body + head.
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.8, 0.5), mat(c.coat));
    body.position.y = 0.9;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.1, 0.52), mat(0x22263a));
    belt.position.y = 0.62;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), mat(skin));
    head.position.y = 1.5;
    const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
    const eyeMat = mat(0x1a1a24);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.11, 1.56, 0.28);
    eyeR.position.set(0.11, 1.56, 0.28);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), mat(0xe0a380));
    nose.position.set(0, 1.47, 0.32);

    // Hat.
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.07, 14), mat(c.trim));
    brim.position.y = 1.83;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 12), mat(c.coat));
    hat.position.y = 2.16;
    const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), mat(0xffffff));
    pompom.position.set(0.05, 2.44, 0);

    // Scarf.
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.56), mat(c.trim));
    scarf.position.y = 1.24;

    // Arms (pivot at the shoulder). The right arm throws.
    const armGeo = new THREE.BoxGeometry(0.16, 0.5, 0.16);
    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    const armLMesh = new THREE.Mesh(armGeo, mat(c.coat));
    const armRMesh = new THREE.Mesh(armGeo, mat(c.coat));
    armLMesh.position.y = -0.25;
    armRMesh.position.y = -0.25;
    const mittGeo = new THREE.SphereGeometry(0.1, 8, 8);
    const mittL = new THREE.Mesh(mittGeo, mat(c.trim));
    const mittR = new THREE.Mesh(mittGeo, mat(c.trim));
    mittL.position.y = -0.52;
    mittR.position.y = -0.52;
    this.armL.add(armLMesh, mittL);
    this.armR.add(armRMesh, mittR);
    this.armL.position.set(-0.5, 1.22, 0);
    this.armR.position.set(0.5, 1.22, 0);

    // Snowball shown in hand while charging.
    this.handBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      mat(0xffffff, { emissive: 0xbfd8ff, emissiveIntensity: 0.6, roughness: 0.5 })
    );
    this.handBall.position.y = -0.72;
    this.handBall.visible = false;
    this.armR.add(this.handBall);

    this.visual.add(this.legL, this.legR, body, belt, head, eyeL, eyeR, nose, brim, hat, pompom, scarf, this.armL, this.armR);

    // Power-up visuals. One shell serves shield and freeze with a
    // material swap; crystals and orbiting balls read at retro scale.
    const shellGeo = new THREE.SphereGeometry(0.95, 16, 12);
    this.shell = new THREE.Mesh(shellGeo, new THREE.MeshStandardMaterial({
      color: 0xffd75e, emissive: 0xffd75e, emissiveIntensity: 0.7,
      transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.4,
    }));
    this.shell.position.y = 1.0;
    this.shell.visible = false;
    this.crystals = new THREE.Group();
    const crystalGeo = new THREE.OctahedronGeometry(0.13);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xbfe8ff, emissive: 0x9fd8ff, emissiveIntensity: 0.9, roughness: 0.3,
    });
    for (const [cx, cy, cz] of [[-0.32, 1.5, 0.1], [0.32, 1.52, 0.1], [0, 1.95, 0]]) {
      const cr = new THREE.Mesh(crystalGeo, crystalMat);
      cr.position.set(cx, cy, cz);
      cr.scale.set(0.7, 1.3, 0.7);
      this.crystals.add(cr);
    }
    this.crystals.visible = false;
    this.orbs = new THREE.Group();
    const orbGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xbfd8ff, emissiveIntensity: 0.8, roughness: 0.4,
    });
    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.85, 0, Math.sin((i / 3) * Math.PI * 2) * 0.85);
      this.orbs.add(orb);
    }
    this.orbs.position.y = 1.1;
    this.orbs.visible = false;
    this.group.add(this.shell, this.crystals, this.orbs);
  }

  update(dt, axis, bounds, slip = false) {
    this.stun = Math.max(0, this.stun - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.effectT > 0) {
      this.effectT -= dt;
      if (this.effectT <= 0) { this.effectT = 0; this.effect = null; }
    }
    if (this.charging) this.charge = Math.min(1, this.charge + dt / RULES.chargeTime);

    if (this.stun <= 0) {
      // Crouch-walking is slow: you are pushing snow. On the ice
      // rink everything slides: slow to start, slow to stop.
      const grip = slip ? 1.4 : 12;
      const target = axis * RULES.moveSpeed * (this.crouched ? RULES.crouchSpeed : 1);
      this.vx += (target - this.vx) * Math.min(1, dt * grip);
      if (axis !== 0) this.face = axis > 0 ? 1 : -1;
    } else {
      this.vx *= Math.max(0, 1 - dt * (slip ? 0.5 : 1.5));
    }

    this.vy -= RULES.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y <= 0) { this.y = 0; this.vy = 0; }
    if (this.x < bounds.min) { this.x = bounds.min; this.vx = Math.max(0, this.vx); }
    if (this.x > bounds.max) { this.x = bounds.max; this.vx = Math.min(0, this.vx); }

    this.walkT += Math.abs(this.vx) * dt;
    this.swing = Math.max(0, this.swing - dt * 5);
    this.animate(dt);
  }

  animate(dt) {
    const g = this.group;
    g.position.set(this.x, this.y, 0);
    // Positive Y rotation turns the front toward +x (right).
    g.rotation.y = this.face * 0.55;

    // Crouch squash toward the feet. The whole body carries the
    // device scale (2x on touch screens); the hand ball compensates
    // so snowballs stay one size everywhere.
    this.crouchV += ((this.crouched ? 1 : 0) - this.crouchV) * Math.min(1, dt * 12);
    this.size = this.deviceScale;
    this.visual.scale.set(this.deviceScale, this.deviceScale * (1 - 0.4 * this.crouchV), this.deviceScale);

    // Fall away from the ball that hit you.
    const targetTilt = this.stun > 0 ? -this.hitDir * 1.2 : 0;
    this.visual.rotation.z += (targetTilt - this.visual.rotation.z) * Math.min(1, dt * 10);

    const moving = Math.abs(this.vx) > 0.5 && this.y === 0;
    const sw = moving ? Math.sin(this.walkT * 10) : 0;
    this.visual.position.y = moving ? Math.abs(Math.sin(this.walkT * 10)) * 0.07 : 0;
    this.legL.rotation.x = sw * 0.5;
    this.legR.rotation.x = -sw * 0.5;

    let arm;
    if (this.charging) arm = 0.4 + 2.0 * this.charge;
    else if (this.swing > 0) arm = 2.4 - (1 - this.swing) * 3.2;
    else arm = 0.35 + sw * 0.5;
    // The throwing arm is always the arm on the side you face.
    this.armR.position.x = 0.5 * this.face;
    this.armL.position.x = -0.5 * this.face;
    this.armR.rotation.x += (arm - this.armR.rotation.x) * Math.min(1, dt * 18);
    this.armL.rotation.x = 0.35 - sw * 0.5;

    this.handBall.visible = this.charging;
    this.handBall.scale.setScalar(0.5 + this.charge * 0.7);

    // Contact shadow shrinks and fades with height above the ground.
    const airK = Math.max(0.35, 1 - this.y / 5);
    this.blob.position.set(this.x, 0.04, -1.42);
    this.blob.scale.setScalar(airK * this.deviceScale);
    this.blob.material.opacity = 0.55 * airK;

    g.visible = !(this.invuln > 0 && Math.floor(this.invuln * 16) % 2 === 0);

    // Power-up dressing. These sit on the group (not the scaled
    // visual), so they carry the device scale themselves.
    const ds = this.deviceScale;
    const shieldOn = this.effect === 'shield';
    const iceOn = this.frozen;
    this.shell.visible = shieldOn || iceOn;
    if (this.shell.visible) {
      const pulse = 1 + Math.sin(this.walkT * 6 + this.index * 2) * 0.04;
      this.shell.scale.setScalar(pulse * ds);
      this.shell.position.y = 1.0 * ds;
      this.shell.material.color.setHex(shieldOn ? 0xffd75e : 0x9fd8ff);
      this.shell.material.emissive.setHex(shieldOn ? 0xffd75e : 0x9fd8ff);
      this.shell.material.opacity = shieldOn ? 0.2 : 0.34;
    }
    this.crystals.visible = iceOn;
    this.crystals.scale.setScalar(ds);
    this.orbs.visible = this.effect === 'triple';
    if (this.orbs.visible) {
      this.orbs.rotation.y += dt * 3.2;
      this.orbs.scale.setScalar(ds);
      this.orbs.position.y = 1.1 * ds;
    }
  }

  // Crouching ducks the hitbox down, but a low throw still connects.
  hitTop() {
    return (1.95 - 0.5 * this.crouchV) * this.deviceScale;
  }

  // Half-width of the hitbox at the ground plane.
  hitHalf() {
    return 0.55 * this.deviceScale;
  }

  removePushBall() {
    if (this.pushBall) {
      this.scene.remove(this.pushBall);
      this.pushBall = null;
    }
  }

  // The loose snowball pushed along while crouch-walking. It grows
  // with the gathered snow and settles into cover when you stand.
  updatePushBall() {
    if (!this.pushBall) {
      this.pushBall = new THREE.Mesh(pushBallGeo, pushBallMat);
      this.scene.add(this.pushBall);
    }
    const r = 0.18 + Math.min(this.pushSnow, 9) * 0.048;
    this.pushBall.scale.setScalar(r * this.deviceScale);
    this.pushBall.position.set(this.pushX, r * 0.7 * this.deviceScale, 0);
  }

  applyHit(dir) {
    this.vx = dir * 9;
    this.vy = 7.5;
    this.hitDir = dir;
    this.stun = RULES.stunTime;
    this.invuln = RULES.invulnTime;
    this.charging = false;
    this.charge = 0;
  }
}

export class Snowball {
  constructor(scene, owner) {
    this.owner = owner;
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.age = 0;
    // Balls scale with the players on touch screens so relative
    // sizes (ball vs body vs snowman) stay true to the desktop game.
    this.s = IS_TOUCH ? 2 : 1;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(RULES.ballRadius, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfd8ff, emissiveIntensity: 0.7, roughness: 0.5 })
    );
    this.mesh.scale.setScalar(this.s);
    scene.add(this.mesh);
    this.blob = makeBlob(1.0, 0.36, 0.45);
    scene.add(this.blob);
  }

  // Shadow sits on the ground below the ball, shrinking as it climbs.
  updateShadow() {
    const k = Math.max(0.25, 1 - this.y / 5);
    this.blob.position.set(this.x, 0.06, -1.42);
    this.blob.scale.setScalar(k * this.s);
    this.blob.material.opacity = 0.45 * k;
  }
}

export const PRESENT_SCALE = IS_TOUCH ? 3 : 1;

export class Cover {
  constructor(scene, x, owner) {
    this.x = x;
    this.owner = owner;
    this.hp = RULES.snowmanHP;
    this.flash = 0;
    this.mats = [];
    this.deviceScale = IS_TOUCH ? 2 : 1;
    this.group = new THREE.Group();
    this.group.position.set(x, 0, 0);
    this.group.scale.setScalar(this.deviceScale);
    this.buildSnowman();
    this.blob = makeBlob(2.2, 0.6, 0.5);
    this.blob.scale.setScalar(this.deviceScale);
    this.blob.position.set(x, 0.05, -1.42);
    scene.add(this.group);
    scene.add(this.blob);
  }

  get w() { return 1.25 * this.deviceScale; }
  get h() { return 2.05 * this.deviceScale; }

  mat(color) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    this.mats.push(m);
    return m;
  }

  buildSnowman() {
    const base = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), this.mat(0xf3f7ff));
    base.position.y = 0.5;
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), this.mat(0xf3f7ff));
    mid.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), this.mat(0xf3f7ff));
    head.position.y = 1.58;
    const btnGeo = new THREE.SphereGeometry(0.045, 8, 8);
    const btnMat = this.mat(0x2a2a34);
    const b1 = new THREE.Mesh(btnGeo, btnMat);
    const b2 = new THREE.Mesh(btnGeo, btnMat);
    b1.position.set(0, 1.18, 0.4);
    b2.position.set(0, 1.0, 0.4);
    const eyeGeo = new THREE.SphereGeometry(0.04, 8, 8);
    const e1 = new THREE.Mesh(eyeGeo, btnMat);
    const e2 = new THREE.Mesh(eyeGeo, btnMat);
    e1.position.set(-0.09, 1.64, 0.27);
    e2.position.set(0.09, 1.64, 0.27);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 8), this.mat(0xe8833a));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.58, 0.36);
    const armGeo = new THREE.BoxGeometry(0.55, 0.05, 0.05);
    const armMat = this.mat(0x6a4526);
    const a1 = new THREE.Mesh(armGeo, armMat);
    const a2 = new THREE.Mesh(armGeo, armMat);
    a1.position.set(-0.48, 1.28, 0); a1.rotation.z = 0.55;
    a2.position.set(0.48, 1.28, 0); a2.rotation.z = -0.55;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), this.mat(0x22263a));
    brim.position.y = 1.8;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 12), this.mat(0x22263a));
    top.position.y = 1.96;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.06, 12), this.mat(0xd8433c));
    band.position.y = 1.87;
    this.group.add(base, mid, head, b1, b2, e1, e2, nose, a1, a2, brim, top, band);
  }

  update(dt) {
    if (this.flash <= 0) return;
    this.flash = Math.max(0, this.flash - dt * 5);
    const f = this.flash;
    for (const m of this.mats) m.emissive.setRGB(f * 0.9, f * 0.3, f * 0.3);
  }

  dispose(scene) {
    scene.remove(this.group);
    scene.remove(this.blob);
  }
}

// A gift box Santa drops. Its color is random and carries no clue
// about the power-up inside - contents are decided at pickup. It
// falls, bounces, then bobs with a glow until a player walks over it.
const presentColors = [0xd8433c, 0x2fae5a, 0x4166d8, 0xe8a13a, 0x9a4dd8];

export class Present {
  constructor(scene, x, y) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.vy = 0;
    this.rest = false;
    this.life = 0;      // counts up while resting; dead at presentLife
    this.dead = false;
    this.t = Math.random() * 10;
    // Touch screens get a big obvious gift to walk into.
    this.baseScale = PRESENT_SCALE;
    const color = presentColors[(Math.random() * presentColors.length) | 0];
    this.group = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      color, roughness: 0.7, emissive: color, emissiveIntensity: 0.3,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f4, roughness: 0.6, emissive: 0x8a8a96, emissiveIntensity: 0.25,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.5), boxMat);
    box.position.y = 0.2;
    const ribV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.52), ribbonMat);
    ribV.position.y = 0.2;
    const ribH = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.42, 0.12), ribbonMat);
    ribH.position.y = 0.2;
    const bowGeo = new THREE.SphereGeometry(0.07, 8, 8);
    const bowL = new THREE.Mesh(bowGeo, ribbonMat);
    bowL.position.set(-0.06, 0.43, 0);
    const bowR = new THREE.Mesh(bowGeo, ribbonMat);
    bowR.position.set(0.06, 0.43, 0);
    this.group.add(box, ribV, ribH, bowL, bowR);
    this.group.position.set(x, y, 0);
    this.group.scale.setScalar(this.baseScale);
    scene.add(this.group);
    this.blob = makeBlob(1.1 * this.baseScale, 0.35, 0.45);
    scene.add(this.blob);
  }

  update(dt) {
    this.t += dt;
    if (!this.rest) {
      this.vy -= RULES.gravity * dt;
      this.y += this.vy * dt;
      this.group.rotation.z += dt * 4;
      if (this.y <= 0) {
        this.y = 0;
        if (Math.abs(this.vy) > 6) {
          this.vy = -this.vy * 0.35;
        } else {
          this.vy = 0;
          this.rest = true;
          this.group.rotation.z = 0;
        }
      }
      this.group.position.y = this.y;
    } else {
      this.life += dt;
      if (this.life >= RULES.presentLife) {
        this.dead = true;
        this.group.visible = false;
        return;
      }
      this.group.position.y = 0.05 + Math.abs(Math.sin(this.t * 3)) * 0.07 * this.baseScale;
      this.group.scale.setScalar(this.baseScale * (1 + Math.sin(this.t * 5) * 0.05));
      // Blink warning over the last stretch, like the post-hit grace.
      const left = RULES.presentLife - this.life;
      this.group.visible = left > 0.8 || Math.floor(this.t * 10) % 2 === 0;
    }
    const airK = Math.max(0.3, 1 - this.y / 6);
    this.blob.position.set(this.x, 0.03, -1.42);
    this.blob.scale.setScalar(airK * this.baseScale);
    this.blob.material.opacity = 0.45 * airK;
  }

  dispose() {
    this.scene.remove(this.group);
    this.scene.remove(this.blob);
  }
}

// Simple pooled burst particles for hits, splats and building.
export class Particles {
  constructor(scene, max = 140) {
    this.items = [];
    this.cursor = 0;
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      m.visible = false;
      scene.add(m);
      this.items.push({ m, vx: 0, vy: 0, life: 0, max: 1 });
    }
  }

  burst(x, y, color, n, power) {
    for (let k = 0; k < n; k++) {
      const it = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.items.length;
      it.m.visible = true;
      it.m.material.color.setHex(color);
      it.m.material.opacity = 1;
      const a = Math.random() * Math.PI * 2;
      const sp = power * (0.4 + Math.random() * 0.8);
      it.vx = Math.cos(a) * sp;
      it.vy = Math.abs(Math.sin(a)) * sp * 0.9 + power * 0.3;
      it.life = it.max = 0.35 + Math.random() * 0.4;
      it.m.position.set(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.3, 0.2);
      it.m.scale.setScalar(0.6 + Math.random() * 0.8);
    }
  }

  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.m.visible = false; continue; }
      it.vy -= 14 * dt;
      it.m.position.x += it.vx * dt;
      it.m.position.y += it.vy * dt;
      if (it.m.position.y < 0.05) {
        it.m.position.y = 0.05;
        it.vy = Math.abs(it.vy) * 0.3;
        it.vx *= 0.7;
      }
      it.m.material.opacity = it.life / it.max;
      it.m.rotation.z += dt * 8;
    }
  }
}
