import * as THREE from 'three';
import { IS_TOUCH } from './touch.js';

// Builds the static set: snowy ground, back-lot houses, the big
// Christmas tree, street lamps, sky dressing. Returns the decoration
// randomizer and a per-frame animate hook.

// Touch screens show a smaller slice of the world: scale the
// background scenery up so it stays readable. Moon and sky are
// already large and stay as they are.
const BG = IS_TOUCH ? 1.5 : 1;

export function buildArena(scene, halfW) {
  const g = new THREE.Group();
  // The camera width follows the window aspect and can change after
  // load (phones often load portrait, then rotate). Scenery keeps its
  // offset as a fraction of the half-width so resize() can re-spread
  // it across the new field of play.
  let halfWNow = halfW;

  // The visible floor: a snowbank wall facing the camera, so the side
  // view has a proper ground surface that can catch shadows.
  const groundMat = new THREE.MeshStandardMaterial({ color: 0xe2ebf8, roughness: 0.95 });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 2.2),
    groundMat
  );
  ground.position.set(0, -0.68, -1.5);
  ground.receiveShadow = true;
  g.add(ground);
  const crestMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 });
  const crest = new THREE.Mesh(
    new THREE.BoxGeometry(110, 0.16, 0.3),
    crestMat
  );
  crest.position.set(0, 0.42, -1.45);
  crest.receiveShadow = true;
  g.add(crest);

  // Ice rink power: the floor freezes over into a shinier blue sheet.
  function setRink(on) {
    groundMat.color.setHex(on ? 0xbcdcf8 : 0xe2ebf8);
    crestMat.color.setHex(on ? 0xe0f2ff : 0xf4f8ff);
    groundMat.roughness = on ? 0.35 : 0.95;
    crestMat.roughness = on ? 0.35 : 0.9;
  }

  // Snow drifts poking up behind the snowbank.
  const driftMat = new THREE.MeshStandardMaterial({ color: 0xf0f5ff, roughness: 0.9 });
  const drifts = [];
  for (let i = 0; i < 7; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), driftMat);
    d.position.set((Math.random() * 2 - 1) * halfW * 1.1, -0.1, -2.2 - Math.random() * 1.6);
    d.scale.set(
      (1.5 + Math.random() * 1.5) * BG,
      (0.5 + Math.random() * 0.4) * BG,
      1.2 * BG
    );
    d.receiveShadow = true;
    g.add(d);
    drifts.push({ mesh: d, fx: d.position.x / halfW });
  }

  // Lit-up houses along the back edge.
  const windows = [];
  const houseDefs = [];
  const houseGrps = [];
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
    grp.scale.setScalar(BG); // grows in place: baked light pools stay put
    g.add(grp);
    houseGrps.push(grp);
    houseDefs.push({ x, z, w, h, d, fx: x / halfW });
  }
  house(-halfW * 0.85, -7.5, 2.6, 2.2, 2.0);
  house(-halfW * 0.62, -9.0, 2.2, 1.8, 1.8);
  house(-halfW * 0.38, -8.0, 2.4, 2.0, 1.9);
  house( halfW * 0.38, -8.2, 2.4, 1.9, 1.9);
  house( halfW * 0.62, -9.2, 2.2, 2.1, 1.8);
  house( halfW * 0.85, -7.6, 2.6, 2.3, 2.0);

  // Bake soft light pools into the snowbank texture: warm glows under
  // the lamps and windows, a cool tree glow, and a broad moonlight
  // brightening from the left. Static, so it costs nothing per frame.
  function bakeWallTexture() {
    const W = 2048, H = 128;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d5dced';
    ctx.fillRect(0, 0, W, H);
    const lg = ctx.createLinearGradient(0, 0, W * 0.6, 0);
    lg.addColorStop(0, 'rgba(215,228,255,0.30)');
    lg.addColorStop(1, 'rgba(215,228,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W, H);
    // Pools are circular in canvas space, which maps to wide, flat
    // ellipses on the long wall.
    const toX = x => (x / 110 + 0.5) * W;
    const pool = (x, r, rgb, a) => {
      const g2 = ctx.createRadialGradient(toX(x), H * 0.2, 0, toX(x), H * 0.2, (r / 110) * W);
      g2.addColorStop(0, `rgba(${rgb},${a})`);
      g2.addColorStop(0.5, `rgba(${rgb},${a * 0.4})`);
      g2.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, W, H);
    };
    pool(0, 7, '190,240,200', 0.28);
    pool(0, 3.5, '255,214,140', 0.22);
    for (const hd of houseDefs) pool(hd.x, 2.6, '255,196,120', 0.16);
    pool(-halfWNow * 0.5, 9, '255,185,105', 0.3);
    pool(halfWNow * 0.5, 9, '255,185,105', 0.3);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  ground.material.map = bakeWallTexture();
  ground.material.needsUpdate = true;

  // Dark tree-line silhouettes behind the houses.
  const treeline = [];
  for (let i = 0; i < 12; i++) {
    const x = (Math.random() * 2 - 1) * halfW * 1.05;
    if (Math.abs(x) < 2.5) continue;
    const t = new THREE.Mesh(
      new THREE.ConeGeometry(0.9 + Math.random() * 0.7, 2.4 + Math.random() * 1.6, 7),
      new THREE.MeshStandardMaterial({ color: 0x143326, roughness: 1 })
    );
    t.position.set(x, 1.2, -10 - Math.random() * 2);
    g.add(t);
    treeline.push({ mesh: t, fx: x / halfW });
  }

  // The big Christmas tree, dead center behind the fight.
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

  // Decorations: bulbs, baubles, tinsel bands, presents, plus strings
  // of lights under the house eaves. Placement and colors are
  // re-randomized for every match (see randomizeDecor).
  const lights = [];
  const baubles = [];
  const tinsel = [];
  const gifts = [];
  const lightColors = [0xff5555, 0xffd75e, 0x66ff99, 0x66ccff, 0xff9a5a, 0xffffff, 0xff6b9d];
  const giftColors = [0xd8433c, 0x2fa860, 0xf2c14e, 0x4a7bd8, 0x9a5ad8];

  // A random spot on the camera-facing surface of a tier.
  function tierSpot(t) {
    const y = t.y - 0.9 + Math.random() * 1.75;
    const rad = t.r * Math.max(0, t.y + 1 - y) / 2;
    const x = (Math.random() * 2 - 1) * rad * 0.92;
    const z = Math.sqrt(Math.max(0.02, rad * rad - x * x)) * 0.95 + 0.05;
    return { x, y, z };
  }

  for (let i = 0; i < 26; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09 + Math.random() * 0.03, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff5555, emissiveIntensity: 1.8 })
    );
    tree.add(bulb);
    lights.push({ mesh: bulb, kind: 'tree' });
  }
  for (let i = 0; i < 10; i++) {
    const bauble = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xff5555, roughness: 0.3, metalness: 0.25, emissive: 0xff5555, emissiveIntensity: 0.45 })
    );
    tree.add(bauble);
    baubles.push(bauble);
  }
  // Tinsel band around the base of each tier.
  for (const t of tiers) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(t.r * 0.96, 0.05, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xffd75e, emissive: 0xffd75e, emissiveIntensity: 0.4, roughness: 0.5 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = t.y - 0.8;
    tree.add(ring);
    tinsel.push(ring);
  }
  // Presents under the tree, sized to peek over the snowbank.
  for (let i = 0; i < 5; i++) {
    const gift = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.8, 1),
      new THREE.MeshStandardMaterial({ color: 0xd8433c, roughness: 0.7 })
    );
    const bandA = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.84, 1.04),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 })
    );
    const bandB = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.84, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 })
    );
    gift.add(box, bandA, bandB);
    tree.add(gift);
    gifts.push(gift);
  }
  // A string of lights along each house's eave. The bulbs are
  // children of their house, so they ride the background scale.
  for (let hi = 0; hi < houseDefs.length; hi++) {
    const hd = houseDefs[hi];
    for (let i = 0; i < 4; i++) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd75e, emissiveIntensity: 1.6 })
      );
      bulb.position.set(
        -hd.w / 2 + (i + 0.5) * hd.w / 4,
        hd.h + 0.06,
        hd.d / 2 + 0.08
      );
      houseGrps[hi].add(bulb);
      lights.push({ mesh: bulb, kind: 'house' });
    }
  }
  tree.position.set(0, 0, -6.5);
  tree.scale.setScalar(BG);
  g.add(tree);

  // Reshuffle every decoration. Called once here and again at the
  // start of each match.
  function randomizeDecor() {
    for (const d of lights) {
      if (d.kind === 'tree') {
        const s = tierSpot(tiers[(Math.random() * tiers.length) | 0]);
        d.mesh.position.set(s.x, s.y, s.z);
      }
      d.mesh.material.emissive.setHex(lightColors[(Math.random() * lightColors.length) | 0]);
      d.mesh.userData.phase = Math.random() * Math.PI * 2;
    }
    for (const b of baubles) {
      const s = tierSpot(tiers[(Math.random() * tiers.length) | 0]);
      b.position.set(s.x, s.y, s.z);
      const c = lightColors[(Math.random() * lightColors.length) | 0];
      b.material.color.setHex(c);
      b.material.emissive.setHex(c);
    }
    for (const ring of tinsel) {
      const c = Math.random() < 0.5 ? 0xffd75e : 0xff6b64;
      ring.material.color.setHex(c);
      ring.material.emissive.setHex(c);
    }
    for (const gift of gifts) {
      const s = 0.55 + Math.random() * 0.4;
      const side = Math.random() < 0.5 ? -1 : 1;
      gift.position.set(side * (0.6 + Math.random() * 1.5), s * 0.4, -6.9 + Math.random() * 0.7);
      gift.scale.set(s * (0.8 + Math.random() * 0.4), s, s * (0.8 + Math.random() * 0.4));
      gift.rotation.y = Math.random() * Math.PI;
      gift.children[0].material.color.setHex(giftColors[(Math.random() * giftColors.length) | 0]);
    }
  }
  randomizeDecor();

  const lightA = new THREE.PointLight(0xff6a6a, 25, 18, 2);
  lightA.position.set(-2.5, 3, -4.5);
  const lightB = new THREE.PointLight(0x6aff9a, 25, 18, 2);
  lightB.position.set(2.5, 3.5, -4.5);
  g.add(lightA, lightB);

  // Moon and stars.
  // One big sky backdrop carries the night gradient, the cratered
  // moon and its haze, baked into a texture - no overlay quads, so
  // the ambient occlusion pass has no seams to chew on.
  const moonX = -halfW * 0.6, moonY = 14.6;
  function bakeSkyTexture() {
    const W = 2000, H = 800; // plane is 60 x 24 world units
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#080c22');
    sky.addColorStop(0.75, '#0d1330');
    sky.addColorStop(1, '#141b3c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // Moon position on the plane (centered at (0, 9), spans y -3..21).
    const cx = W * ((moonX + 30) / 60);
    const cy = H * (1 - (moonY + 3) / 24);
    const px = world => (world / 60) * W;
    const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, px(5));
    haze.addColorStop(0, 'rgba(205,220,255,0.34)');
    haze.addColorStop(0.45, 'rgba(190,205,255,0.13)');
    haze.addColorStop(1, 'rgba(190,205,255,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, W, H);
    // Cratered disc: limb-shaded, with maria and lit crater rims.
    const mr = px(1.54);
    const g = ctx.createRadialGradient(cx, cy, mr * 0.5, cx, cy, mr);
    g.addColorStop(0, '#f6f8ff');
    g.addColorStop(0.75, '#e3eafb');
    g.addColorStop(0.96, '#d3ddf2');
    g.addColorStop(1, 'rgba(211,221,242,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#8fa3c8';
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * mr * 0.55;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, mr * (0.13 + Math.random() * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * mr * 0.72;
      const cr = mr * (0.03 + Math.random() * 0.07);
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      ctx.fillStyle = 'rgba(138,152,188,0.35)';
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - cr * 0.25, y - cr * 0.3, cr * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: bakeSkyTexture() }, time: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D map;
      uniform float time;
      varying vec2 vUv;

      // One hanging aurora curtain: a slow waving crest with light
      // falling below it, broken into vertical streaks.
      float curtain(vec2 uv, float seed, float speed, float freq, float amp, float crestY, float drop) {
        float w1 = sin(uv.x * freq + seed + time * speed);
        float w2 = sin(uv.x * freq * 2.3 - time * speed * 0.6 + seed * 3.1);
        float crest = crestY + (w1 + w2 * 0.4) * amp;
        float d = crest - uv.y;
        float i = smoothstep(0.0, drop, d) * (1.0 - smoothstep(drop * 1.2, drop * 1.9, d));
        float streak = 0.85 + 0.15 * sin(uv.x * 60.0 + seed * 17.0 + d * 6.0);
        return max(0.0, i) * streak;
      }

      void main() {
        vec3 col = texture2D(map, vUv).rgb;
        // Keep the aurora off the moon's face.
        float moonMask = smoothstep(0.10, 0.17, length((vUv - vec2(${((moonX + 30) / 60).toFixed(4)}, ${((moonY + 3) / 24).toFixed(4)})) * vec2(2.2, 1.0)));
        float a1 = curtain(vUv, 1.7, 0.22, 5.0, 0.045, 0.84, 0.06);
        float a2 = curtain(vUv, 4.2, 0.15, 3.4, 0.065, 0.74, 0.05);
        float a3 = curtain(vUv, 8.9, 0.28, 8.0, 0.035, 0.90, 0.04);
        col += vec3(0.30, 1.00, 0.55) * a1 * 0.13 * moonMask;
        col += vec3(0.30, 0.85, 0.75) * a2 * 0.10 * moonMask;
        col += vec3(0.62, 0.45, 1.00) * a3 * 0.07 * moonMask;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 24),
    skyMat
  );
  sky.position.set(0, 9, -12);
  g.add(sky);

  const starPos = [];
  for (let i = 0; i < 140; i++) {
    const sx = (Math.random() * 2 - 1) * halfW * 1.15;
    const sy = 10.5 + Math.random() * 8.5;
    // Keep stars off the moon's face.
    if (Math.hypot(sx - moonX, sy - moonY) < 2.4) continue;
    starPos.push(sx, sy, -11);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starPts = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xaabaff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.8,
  }));
  g.add(starPts);

  // Street lamps with warm glow.
  const lampGrps = [];
  function lamp(x) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, -2.5);
    grp.scale.setScalar(BG);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a3352 })
    );
    pole.position.y = 1.3;
    pole.castShadow = true;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff2c9, emissive: 0xffd27a, emissiveIntensity: 2.2 })
    );
    bulb.position.y = 2.75;
    const pl = new THREE.PointLight(0xffc26a, 16, 10, 2);
    pl.position.set(0, 2.7, 0.3);
    grp.add(pole, bulb, pl);
    g.add(grp);
    lampGrps.push({ grp, fx: x / halfW });
  }
  lamp(-halfW * 0.5);
  lamp( halfW * 0.5);

  scene.add(g);

  // Re-spread every halfW-relative decoration and rebake the light
  // pools after the camera's width changes (phone rotation).
  function resize(newHalfW) {
    halfWNow = newHalfW;
    for (const hd of houseDefs) hd.x = hd.fx * newHalfW;
    for (let i = 0; i < houseGrps.length; i++) {
      houseGrps[i].position.x = houseDefs[i].fx * newHalfW;
    }
    for (const d of drifts) d.mesh.position.x = d.fx * newHalfW;
    for (const t of treeline) t.mesh.position.x = t.fx * newHalfW;
    for (const l of lampGrps) l.grp.position.x = l.fx * newHalfW;
    // Stars: re-scatter across the new width, still avoiding the moon.
    const a = starGeo.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) {
      let sx;
      do {
        sx = (Math.random() * 2 - 1) * newHalfW * 1.15;
      } while (Math.hypot(sx - moonX, a[i + 1] - moonY) < 2.4);
      a[i] = sx;
    }
    starGeo.attributes.position.needsUpdate = true;
    ground.material.map = bakeWallTexture();
    ground.material.needsUpdate = true;
  }

  return {
    randomizeDecor,
    resize,
    setRink,
    animate(t, dt) {
      skyMat.uniforms.time.value = t;
      star.rotation.y += dt * 0.8;
      star.scale.setScalar(1 + Math.sin(t * 2.4) * 0.12);
      for (const d of lights) {
        d.mesh.material.emissiveIntensity = 1.3 + Math.max(0, Math.sin(t * 3 + d.mesh.userData.phase)) * 1.3;
      }
      if (Math.random() < dt * 0.6) {
        const w = windows[(Math.random() * windows.length) | 0];
        w.material.emissiveIntensity = 1.2 + Math.random() * 0.9;
      }
    },
  };
}
