import * as THREE from 'three';
import { createSceneBySlug, type SceneSlug } from './core/createScene';
import { createRenderer } from './core/renderer';

declare global {
  interface Window {
    __setFrame?: (f: number) => void;
  }
}

function parseNum(v: string | null, fallback: number) {
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseScene(v: string | null): SceneSlug {
  if (v === 'galaxy' || v === 'bigbang' || v === 'dna' || v === 'evolution') return v;
  return 'galaxy';
}

const params = new URLSearchParams(location.search);
const sceneSlug = parseScene(params.get('scene'));
const fps = parseNum(params.get('fps'), 30);
const seconds = parseNum(params.get('seconds'), 10);
const width = parseNum(params.get('width'), 1920);
const height = parseNum(params.get('height'), 1080);
const autoplay = params.get('autoplay') !== '0';

const mount = document.getElementById('app');
if (!mount) throw new Error('#app missing');

const { renderer } = createRenderer(mount, width, height);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const bundle = createSceneBySlug(sceneSlug, width, height);

function renderFrame(frame: number) {
  const t = frame / fps;
  bundle.update(t, frame, seconds);
  renderer.render(bundle.scene, bundle.camera);
}

let currentFrame = 0;
window.__setFrame = (f: number) => {
  currentFrame = f | 0;
  renderFrame(currentFrame);
};

// Initial frame
renderFrame(0);

// Lightweight preview loop (not used by Puppeteer render)
if (autoplay) {
  let last = performance.now();
  let acc = 0;
  const stepMs = 1000 / fps;
  const loop = (now: number) => {
    const dt = Math.min(250, now - last);
    last = now;
    acc += dt;
    while (acc >= stepMs) {
      currentFrame++;
      acc -= stepMs;
    }
    renderFrame(currentFrame);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}


