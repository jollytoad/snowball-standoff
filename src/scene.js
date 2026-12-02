import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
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

  return { renderer, scene, camera, composer };
}

// Three layers of falling snow: far haze, mid flakes, and a few big
// near flakes drifting in front of the action.
export function createSnowfall() {
  const group = new THREE.Group();
  const tex = flakeTexture();
  const defs = [
    { n: 420, size: 2,   speed: 0.9, op: 0.45, z: -7 },
    { n: 280, size: 3.5, speed: 1.8, op: 0.75, z: -3.5 },
    { n: 140, size: 6,   speed: 3.1, op: 0.9,  z: 1.5 },
  ];
  const layers = [];
  for (const d of defs) {
    const pos = new Float32Array(d.n * 3);
    const ph = new Float32Array(d.n);
    const spd = new Float32Array(d.n);
    for (let i = 0; i < d.n; i++) {
      pos[i * 3]     = (Math.random() * 2 - 1) * 22;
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
            a[i * 3] = (Math.random() * 2 - 1) * 22;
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
