import * as THREE from 'three';
import { IS_TOUCH } from './touch.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Visible world height is 20 units. Ground surface sits at y = 0,
// the camera window spans y = -1 .. 19.
export const WORLD_H = 20;
export const CAM_Y = 9;

// Pixel-art look: the scene renders at roughly this internal width
// and the canvas is upscaled with nearest-neighbor (see #game CSS).
const TARGET_W = 320;

// Integer downscale factor that lands nearest the target width.
function pixelScale(w) {
  return Math.max(1, Math.round(w / TARGET_W));
}

export function initScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1030);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.set(0, CAM_Y, 30);
  camera.lookAt(0, CAM_Y, 0);

  const hemi = new THREE.HemisphereLight(0x93b8ff, 0x2c3350, 1.15);
  // Key light comes from the moon, upper left, with a cool tint so the
  // warm lamp and tree lights read as the cozy accents.
  const sun = new THREE.DirectionalLight(0xcfdcff, 2.0);
  sun.position.set(-10, 18, 14);
  sun.target.position.set(0, 0, 0);
  scene.add(hemi, sun, sun.target);

  const rw = Math.ceil(window.innerWidth / pixelScale(window.innerWidth));
  const rh = Math.ceil(window.innerHeight / pixelScale(window.innerHeight));

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Screen-space ambient occlusion: ray-traced-style contact darkening
  // where surfaces meet (characters against the wall, tree tiers...).
  const gtao = new GTAOPass(scene, camera, rw, rh);
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1, thickness: 1, scale: 1, samples: 16, distanceFallOff: 1 });
  gtao.blendIntensity = 0.7;
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(rw, rh), 0.5, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Vintage fuzz: a faint constant grain plus a slow hum bar all the
  // time, and every few seconds a short random burst where bands of
  // the picture slide sideways with chroma split and static - an old
  // tube losing the signal for a beat. Runs at the low internal
  // resolution, so the noise is chunky like the rest of the pixels.
  const fuzzPass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      time: { value: 0 },
      burst: { value: 0 },
      seed: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float time;
      uniform float burst;
      uniform float seed;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 uv = vUv;

        // Horizontal bands a few rows tall; during a burst some of
        // them slide sideways like a bad signal.
        float band = floor(uv.y * 40.0);
        float torn = step(1.0 - burst * 0.55, hash(vec2(band, seed)));
        float shift = (hash(vec2(band, seed + 7.0)) - 0.5) * 0.2 * burst * torn;
        uv.x = fract(uv.x + shift);

        // Chroma split inside the torn bands.
        float split = 0.007 * burst * torn;
        vec3 col;
        col.r = texture2D(tDiffuse, uv + vec2(split, 0.0)).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - vec2(split, 0.0)).b;

        // Static in the torn bands only - no constant grain.
        float stat = hash(gl_FragCoord.xy * 1.37 + vec2(seed * 91.0, time * 61.0));
        col = mix(col, vec3(stat * 0.9 + 0.05), burst * torn * 0.6);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  composer.addPass(fuzzPass);

  // Burst scheduler: quiet for a random stretch, then a short spike
  // that decays. Exposed as glitch.update(dt) for the main loop.
  // Note: the pass clones its uniforms, so drive fuzzPass.uniforms.
  const fuzz = {
    t: 0, next: 3 + Math.random() * 6, dur: 0, dur0: 1, seed: 0,
    update(dt) {
      fuzz.t += dt;
      const u = fuzzPass.uniforms;
      if (fuzz.dur > 0) {
        fuzz.dur -= dt;
        u.burst.value = Math.max(0, fuzz.dur / fuzz.dur0);
      } else {
        u.burst.value = 0;
        fuzz.next -= dt;
        if (fuzz.next <= 0) {
          fuzz.dur0 = 0.12 + Math.random() * 0.25;
          fuzz.dur = fuzz.dur0;
          fuzz.seed = Math.random() * 100;
          fuzz.next = 5 + Math.random() * 9;
        }
      }
      u.time.value = fuzz.t;
      u.seed.value = fuzz.seed;
    },
  };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const s = pixelScale(w);
    const iw = Math.ceil(w / s), ih = Math.ceil(h / s);
    // updateStyle = false: the canvas stays stretched by CSS, so the
    // low-res frame is upscaled with hard pixels.
    renderer.setSize(iw, ih, false);
    composer.setSize(iw, ih);
    const aspect = w / h;
    const halfH = WORLD_H / 2;
    const halfW = halfH * aspect;
    camera.left = -halfW;
    camera.right = halfW;
    // Ortho top/bottom are in view space (relative to the camera),
    // so the window is symmetric around the camera's own height.
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.updateProjectionMatrix();
    scene.userData.halfW = halfW;
  }
  window.addEventListener('resize', resize);
  resize();

  return { renderer, scene, camera, composer, glitch: fuzz };
}

// Three layers of falling snow: far haze, mid flakes, and a few big
// near flakes drifting in front of the action. On touch screens the
// flakes are a touch smaller and sparser - on a small display they
// otherwise bury the actors.
export function createSnowfall() {
  const group = new THREE.Group();
  const tex = flakeTexture();
  const K = IS_TOUCH ? 0.7 : 1;
  const RANGE = IS_TOUCH ? 27 : 22;  // snow spans past the play edges
  const defs = [
    { n: Math.round(420 * K), size: 2 * K,   speed: 0.9, op: 0.45, z: -7 },
    { n: Math.round(280 * K), size: 3.5 * K, speed: 1.8, op: 0.75, z: -3.5 },
    { n: Math.round(140 * K), size: 6 * K,   speed: 3.1, op: 0.9,  z: 1.5 },
  ];
  const layers = [];
  for (const d of defs) {
    const pos = new Float32Array(d.n * 3);
    const ph = new Float32Array(d.n);
    const spd = new Float32Array(d.n);
    for (let i = 0; i < d.n; i++) {
      pos[i * 3]     = (Math.random() * 2 - 1) * RANGE;
      pos[i * 3 + 1] = -1 + Math.random() * 21;
      pos[i * 3 + 2] = d.z + (Math.random() - 0.5) * 2;
      ph[i] = Math.random() * Math.PI * 2;
      spd[i] = d.speed * (0.7 + Math.random() * 0.6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: tex, color: 0xeaf2ff, size: d.size, sizeAttenuation: false,
      transparent: true, opacity: d.op, depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    layers.push({ geo, pos, ph, spd, n: d.n });
  }
  return {
    group,
    update(dt, t) {
      for (const L of layers) {
        const a = L.geo.attributes.position.array;
        for (let i = 0; i < L.n; i++) {
          a[i * 3 + 1] -= L.spd[i] * dt;
          a[i * 3] += Math.sin(t * 0.8 + L.ph[i]) * dt * 0.6;
          if (a[i * 3 + 1] < -1.5) {
            a[i * 3 + 1] = 20;
            a[i * 3] = (Math.random() * 2 - 1) * RANGE;
          }
        }
        L.geo.attributes.position.needsUpdate = true;
      }
    },
  };
}

function flakeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
