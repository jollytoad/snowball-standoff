import * as THREE from 'three';
import { IS_TOUCH } from './touch.js';

// Santa's sleigh makes a pass across the sky every 10-15 seconds, a
// random direction each time. Real geometry in front of the sky
// backdrop (z ~ -8), so the AO pass has nothing to seam on and the
// bloom catches the lights. While flying he drops 1-3 presents along
// his path via the onDrop callback (main.js gates it by game mode).

const CROSS_SPEED = 9.5;   // world units per second
const GAP_MIN = 10;        // seconds between passes
const GAP_MAX = 15;
const FIRST_GAP = 4;       // first pass comes soon so it gets seen
const DEER_SPACING = 1.15;

export class Santa {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.group = new THREE.Group();
    this.deer = [];
    this.state = 'idle';
    this.timer = FIRST_GAP;
    this.dir = 1;
    this.y = 12.5;
    this.t = 0;
    this.group.visible = false;
    this.build();
    scene.add(this.group);
  }

  mat(color, emissive = 0) {
    return new THREE.MeshStandardMaterial({
      color, roughness: 0.85, emissive, emissiveIntensity: emissive ? 1.4 : 0,
    });
  }

  build() {
    const g = this.group;

    // ---- reindeer team, lead farthest forward (+x), Rudolph first ----
    for (let i = 0; i < 3; i++) {
      const deer = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), this.mat(0x8a5a34));
      body.scale.set(1.6, 0.85, 0.75);
      body.position.y = 0.72;
      const neck = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this.mat(0x8a5a34));
      neck.position.set(0.3, 0.95, 0);
      neck.rotation.z = -0.5;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), this.mat(0x8a5a34));
      head.scale.set(1.25, 0.9, 0.85);
      head.position.set(0.44, 1.08, 0);
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), this.mat(0x9a6a44));
      snout.scale.set(1.3, 0.8, 0.8);
      snout.position.set(0.58, 1.03, 0);
      const noseMat = this.mat(i === 0 ? 0xff2a20 : 0x2a2a34, i === 0 ? 0xff2a20 : 0);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), noseMat);
      nose.position.set(0.66, 1.02, 0);
      const antlerMat = this.mat(0xc9a878);
      for (const s of [-1, 1]) {
        const a1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), antlerMat);
        a1.position.set(0.36, 1.3, s * 0.12);
        a1.rotation.z = -0.35;
        const a2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), antlerMat);
        a2.position.set(0.45, 1.38, s * 0.12);
        a2.rotation.z = 0.6;
        deer.add(a1, a2);
      }
      const legGeo = new THREE.BoxGeometry(0.07, 0.5, 0.07);
      const legMat = this.mat(0x7a4c2c);
      for (const [lx, lz] of [[-0.3, 0.14], [-0.3, -0.14], [0.3, 0.14], [0.3, -0.14]]) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, 0.26, lz);
        deer.add(leg);
      }
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), this.mat(0xf3f7ff));
      tail.position.set(-0.5, 0.78, 0);
      deer.add(body, neck, head, snout, nose, tail);
      deer.position.x = 2.2 + (2 - i) * DEER_SPACING;
      deer.userData.baseY = 0;
      this.deer.push(deer);
      g.add(deer);
    }

    // ---- reins from the sleigh to each deer ----
    const reinMat = this.mat(0x6a4526);
    const reinGeo = new THREE.CylinderGeometry(0.015, 0.015, DEER_SPACING, 6);
    reinGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const rein = new THREE.Mesh(reinGeo, reinMat);
      rein.position.set(1.0 + (2 - i) * DEER_SPACING, 0.95, 0);
      g.add(rein);
    }

    // ---- sleigh ----
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.72), this.mat(0xd8433c));
    hull.position.y = 0.62;
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.72, 14, 1, false, 0, Math.PI), this.mat(0xd8433c));
    back.rotation.z = Math.PI / 2;
    back.rotation.y = Math.PI / 2;
    back.position.set(-0.75, 0.87, 0);
    const trimMat = this.mat(0xf3f7ff);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.78), trimMat);
    rail.position.y = 0.9;
    const runnerMat = this.mat(0xd4af37);
    const runner = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.1), runnerMat);
    runner.position.set(0, 0.28, 0.2);
    const runner2 = runner.clone();
    runner2.position.z = -0.2;
    const curlGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.1, 10, 1, false, 0, Math.PI);
    for (const rz of [0.2, -0.2]) {
      const curl = new THREE.Mesh(curlGeo, runnerMat);
      curl.rotation.x = Math.PI / 2;
      curl.rotation.y = Math.PI / 2;
      curl.position.set(0.85, 0.37, rz);
      g.add(curl);
    }
    g.add(hull, back, rail, runner, runner2);

    // ---- gift in the sleigh ----
    const gift = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.3), this.mat(0x2fae5a));
    gift.position.set(0.35, 1.0, 0);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.07), this.mat(0xd8433c));
    ribbon.position.copy(gift.position);
    g.add(gift, ribbon);

    // ---- santa ----
    const suit = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.26, 0.5, 12), this.mat(0xd8433c));
    suit.position.set(-0.15, 0.95, 0);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.07, 12), this.mat(0x22263a));
    belt.position.set(-0.15, 0.86, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), this.mat(0xf0c49a));
    head.position.set(-0.12, 1.32, 0);
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), trimMat);
    beard.scale.set(0.9, 0.75, 0.7);
    beard.position.set(-0.05, 1.24, 0);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 12), this.mat(0xd8433c));
    hat.position.set(-0.1, 1.52, 0);
    hat.rotation.z = 0.25;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 12), trimMat);
    brim.position.set(-0.12, 1.4, 0);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), trimMat);
    pom.position.set(-0.03, 1.63, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.08), this.mat(0xd8433c));
    arm.position.set(0.1, 1.05, 0);
    arm.rotation.z = -0.4;
    g.add(suit, belt, head, beard, hat, brim, pom, arm);

    // ---- toy sack behind him ----
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), this.mat(0x8a6a3c));
    sack.scale.set(1.1, 1.05, 0.9);
    sack.position.set(-0.62, 1.02, 0);
    g.add(sack);

    // Scale the whole rig to sky size (1.5x again on touch screens,
    // where everything reads small) and park it off-screen.
    g.scale.setScalar(1.35 * (IS_TOUCH ? 1.5 : 1));
    g.position.set(0, this.y, -8);
  }

  update(dt) {
    this.t += dt;
    if (this.state === 'idle') {
      this.timer -= dt;
      if (this.timer <= 0) this.launch();
      return;
    }
    // Flying: cross the screen, bob and gallop on the way.
    const halfW = this.scene.userData.halfW;
    const margin = halfW * 1.15 + 4;
    this.group.position.x += this.dir * CROSS_SPEED * dt;
    this.group.position.y = this.y + Math.sin(this.t * 2.1) * 0.35;
    this.group.rotation.z = Math.sin(this.t * 2.1 + 0.8) * 0.04;
    for (let i = 0; i < this.deer.length; i++) {
      const deer = this.deer[i];
      deer.position.y = Math.sin(this.t * 9 - i * 0.85) * 0.09;
    }
    // Presents slip out of the sack at the scheduled moments.
    this.flightT += dt;
    while (this.drops.length && this.flightT >= this.drops[0]) {
      this.drops.shift();
      if (this.onDrop) this.onDrop(this.group.position.x, this.group.position.y);
    }
    if (Math.abs(this.group.position.x) > margin) {
      this.group.visible = false;
      this.state = 'idle';
      this.timer = GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN);
    }
  }

  launch() {
    const halfW = this.scene.userData.halfW;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.y = 11.5 + Math.random() * 2.5;
    this.t = Math.random() * 100;
    this.group.position.set(-this.dir * (halfW * 1.15 + 3.5), this.y, -8);
    this.group.rotation.set(0, this.dir === 1 ? 0 : Math.PI, 0);
    this.group.visible = true;
    this.state = 'flying';
    // 1-3 presents, dropped at random moments during the crossing.
    const margin = halfW * 1.15 + 4;
    this.flightT = 0;
    this.flightDur = (2 * margin) / CROSS_SPEED;
    const n = 1 + Math.floor(Math.random() * 3);
    this.drops = [];
    for (let i = 0; i < n; i++) {
      this.drops.push(this.flightDur * (0.18 + Math.random() * 0.64));
    }
    this.drops.sort((a, b) => a - b);
    this.audio.jingle();
  }
}
