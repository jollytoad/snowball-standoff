import * as THREE from 'three';

// Builds the static set: snowy ground, back-lot houses, the big
// Christmas tree, street lamps, sky dressing. Returns the snow pile
// positions and a per-frame animate hook for the twinkly bits.
export function buildArena(scene, halfW) {
  const g = new THREE.Group();

  // The visible floor: a snowbank wall facing the camera, so the side
  // view has a proper ground surface that can catch shadows.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xe2ebf8, roughness: 0.95 })
  );
  ground.position.set(0, -0.68, -1.5);
  ground.receiveShadow = true;
  g.add(ground);
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(110, 0.16, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 })
  );
  crest.position.set(0, 0.42, -1.45);
  crest.receiveShadow = true;
  g.add(crest);

  // Snow drifts poking up behind the snowbank.
  const driftMat = new THREE.MeshStandardMaterial({ color: 0xf0f5ff, roughness: 0.9 });
  for (let i = 0; i < 7; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), driftMat);
    d.position.set((Math.random() * 2 - 1) * halfW * 1.1, -0.1, -2.2 - Math.random() * 1.6);
    d.scale.set(1.5 + Math.random() * 1.5, 0.5 + Math.random() * 0.4, 1.2);
    d.receiveShadow = true;
    g.add(d);
  }

  // Lit-up houses along the back edge.
  const windows = [];
  function house(x, z, w, h, d) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: 0x232b4d, roughness: 0.9 })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.45, 4),
      new THREE.MeshStandardMaterial({ color: 0x39456e, roughness: 0.9 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = d / w;
    roof.position.y = h + h * 0.22;
    roof.castShadow = true;
    grp.add(body, roof);
    const nWin = w > 2.2 ? 2 : 1;
    for (let i = 0; i < nWin; i++) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb763, emissiveIntensity: 1.6 })
      );
      win.position.set(nWin === 1 ? 0 : (i === 0 ? -w * 0.22 : w * 0.22), h * 0.55, d / 2 + 0.02);
      grp.add(win);
      windows.push(win);
    }
    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x11162c })
    );
    door.position.set(0, 0.4, d / 2 + 0.02);
    grp.add(door);
    grp.position.set(x, 0, z);
    g.add(grp);
  }
  house(-halfW * 0.85, -7.5, 2.6, 2.2, 2.0);
  house(-halfW * 0.62, -9.0, 2.2, 1.8, 1.8);
  house(-halfW * 0.38, -8.0, 2.4, 2.0, 1.9);
  house( halfW * 0.38, -8.2, 2.4, 1.9, 1.9);
  house( halfW * 0.62, -9.2, 2.2, 2.1, 1.8);
  house( halfW * 0.85, -7.6, 2.6, 2.3, 2.0);

  // Dark tree-line silhouettes behind the houses.
  for (let i = 0; i < 12; i++) {
    const x = (Math.random() * 2 - 1) * halfW * 1.05;
    if (Math.abs(x) < 2.5) continue;
    const t = new THREE.Mesh(
      new THREE.ConeGeometry(0.9 + Math.random() * 0.7, 2.4 + Math.random() * 1.6, 7),
      new THREE.MeshStandardMaterial({ color: 0x143326, roughness: 1 })
    );
    t.position.set(x, 1.2, -10 - Math.random() * 2);
    g.add(t);
  }

  // The big Christmas tree, dead center behind the fight.
  const bulbs = [];
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.35, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1 })
  );
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  tree.add(trunk);
  const tiers = [ { r: 2.1, y: 2.0 }, { r: 1.6, y: 3.4 }, { r: 1.1, y: 4.7 } ];
  for (const t of tiers) {
    const c = new THREE.Mesh(
      new THREE.ConeGeometry(t.r, 2.0, 9),
      new THREE.MeshStandardMaterial({ color: 0x1e6b3a, roughness: 0.85 })
    );
    c.position.y = t.y;
    c.castShadow = true;
    tree.add(c);
  }
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42),
    new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffd75e, emissiveIntensity: 2.4 })
  );
  star.position.y = 5.9;
  tree.add(star);
  const bulbColors = [0xff5555, 0xffd75e, 0x66ff99, 0x66ccff, 0xff9a5a];
  let bi = 0;
  for (const t of tiers) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + bi;
      const r = t.r * 0.75;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: bulbColors[bi % 5], emissiveIntensity: 1.8 })
      );
      bulb.position.set(Math.cos(a) * r, t.y + 0.5, Math.sin(a) * r * 0.6);
      tree.add(bulb);
      bulbs.push(bulb);
      bi++;
    }
  }
  tree.position.set(0, 0, -6.5);
  g.add(tree);

  const lightA = new THREE.PointLight(0xff6a6a, 25, 18, 2);
  lightA.position.set(-2.5, 3, -4.5);
  const lightB = new THREE.PointLight(0x6aff9a, 25, 18, 2);
  lightB.position.set(2.5, 3.5, -4.5);
  g.add(lightA, lightB);

  // Moon and stars.
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 32),
    new THREE.MeshBasicMaterial({ color: 0xdce8ff })
  );
  moon.position.set(-halfW * 0.6, 14.6, -11);
  g.add(moon);

  const starPos = [];
  for (let i = 0; i < 140; i++) {
    starPos.push((Math.random() * 2 - 1) * halfW * 1.15, 10.5 + Math.random() * 8.5, -11);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  g.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xaabaff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.8,
  })));

  // Street lamps with warm glow.
  function lamp(x) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a3352 })
    );
    pole.position.set(x, 1.3, -2.5);
    pole.castShadow = true;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff2c9, emissive: 0xffd27a, emissiveIntensity: 2.2 })
    );
    bulb.position.set(x, 2.75, -2.5);
    const pl = new THREE.PointLight(0xffc26a, 16, 10, 2);
    pl.position.set(x, 2.7, -2.2);
    g.add(pole, bulb, pl);
  }
  lamp(-halfW * 0.5);
  lamp( halfW * 0.5);

  scene.add(g);

  return {
    pileXs: [-1, -0.52, 0, 0.52, 1].map(f => f * (halfW - 2.4)),
    animate(t, dt) {
      star.rotation.y += dt * 0.8;
      star.scale.setScalar(1 + Math.sin(t * 2.4) * 0.12);
      bulbs.forEach((b, i) => {
        b.material.emissiveIntensity = 1.2 + Math.max(0, Math.sin(t * 3 + i * 1.7)) * 1.4;
      });
      if (Math.random() < dt * 0.6) {
        const w = windows[(Math.random() * windows.length) | 0];
        w.material.emissiveIntensity = 1.2 + Math.random() * 0.9;
      }
    },
  };
}
