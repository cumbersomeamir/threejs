import * as THREE from 'three';
import { easeInOutCubic, hashToUnit, lerp, smoothstep } from '../core/utils';
import type { SceneBundle } from '../core/createScene';

type Preset = Float32Array;

function generateSilhouettePreset(pose: number, pointCount: number): Preset {
  const out = new Float32Array(pointCount * 3);

  // pose: 0 crouched -> 1 hunched -> 2 upright -> 3 modern -> 4 future
  const height = lerp(1.35, 2.05, pose / 4);
  const lean = lerp(0.55, -0.05, pose / 4); // forward lean early, upright later
  const headSize = lerp(0.24, 0.19, pose / 4);
  const shoulderW = lerp(0.55, 0.62, smoothstep(0, 1, pose / 4));
  const hipW = lerp(0.52, 0.46, pose / 4);
  const legH = lerp(0.55, 0.68, pose / 4);

  for (let i = 0; i < pointCount; i++) {
    // Deterministic sampling within silhouette volume
    const r1 = hashToUnit(i * 17 + pose * 997 + 1);
    const r2 = hashToUnit(i * 17 + pose * 997 + 2);
    const r3 = hashToUnit(i * 17 + pose * 997 + 3);

    // Bias y towards torso/head
    const yN = Math.pow(r1, 0.65);
    const y = yN * height;

    // Width profile across y (simple human-ish silhouette)
    const headY0 = height * 0.82;
    const head = smoothstep(headY0, height, y);
    const shoulder = smoothstep(height * 0.62, height * 0.76, y) * (1 - head);
    const torso = smoothstep(height * 0.26, height * 0.62, y);
    const hips = smoothstep(height * 0.12, height * 0.28, y);
    const legs = 1 - smoothstep(height * 0.0, height * legH, y);

    const w =
      head * headSize +
      shoulder * shoulderW +
      torso * lerp(0.42, 0.38, pose / 4) +
      hips * hipW +
      legs * lerp(0.30, 0.26, pose / 4);

    // Pose shaping: early crouched compresses y and adds knee bend
    const crouch = smoothstep(0.9, 0.0, pose / 4);
    const yC = lerp(y * 0.78, y, 1 - crouch);

    // forward lean strongest near upper body
    const leanAmt = lean * smoothstep(height * 0.15, height, yC);

    // slight spine curve
    const curve = (Math.sin(yC * 2.2) * 0.05 + Math.sin(yC * 5.1) * 0.015) * (1 - pose / 4);

    // x inside width; z thickness
    const x = (r2 - 0.5) * 2 * w + leanAmt + curve;
    const z = (r3 - 0.5) * 2 * lerp(0.12, 0.09, pose / 4);

    // crouch: bring lower body forward a bit
    const knee = crouch * smoothstep(height * 0.05, height * 0.35, yC);
    const x2 = x + knee * 0.22;

    // future: abstract extension / subtle elongation and taper
    const future = smoothstep(0.75, 1.0, pose / 4);
    const yF = lerp(yC, yC * 1.06, future);
    const xF = lerp(x2, x2 * (0.92 + 0.10 * Math.sin(yC * 3.0)), future);

    out[i * 3 + 0] = xF;
    out[i * 3 + 1] = yF;
    out[i * 3 + 2] = z;
  }

  return out;
}

export function createEvolutionScene(width: number, height: number): SceneBundle {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 1000);
  camera.position.set(0, 1.1, 10.5);
  camera.lookAt(0, 1.1, 0);

  // Horizon gradient
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 256;
  bgCanvas.height = 256;
  const bgCtx = bgCanvas.getContext('2d');
  if (!bgCtx) throw new Error('2d context missing');
  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 22),
    new THREE.MeshBasicMaterial({ map: bgTex })
  );
  bg.position.set(0, 0, -40);
  scene.add(bg);

  const paintBG = (p: number) => {
    const g = bgCtx.createLinearGradient(0, 0, 0, bgCanvas.height);
    const top = new THREE.Color('#0d1020').lerp(new THREE.Color('#071a2a'), p);
    const mid = new THREE.Color('#2a2530').lerp(new THREE.Color('#1a2a3a'), p);
    const bottom = new THREE.Color('#050508').lerp(new THREE.Color('#04040a'), p);
    g.addColorStop(0, `#${top.getHexString()}`);
    g.addColorStop(0.62, `#${mid.getHexString()}`);
    g.addColorStop(1, `#${bottom.getHexString()}`);
    bgCtx.fillStyle = g;
    bgCtx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
    bgTex.needsUpdate = true;
  };

  // Ground plane
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(50, 50),
    new THREE.MeshBasicMaterial({ color: 0x07070b })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  // 5 silhouettes point clouds morphing over time
  const pointCount = 1100;
  const presets: Preset[] = [];
  for (let i = 0; i < 5; i++) presets.push(generateSilhouettePreset(i, pointCount));

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(pointCount * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const colors = new Float32Array(pointCount * 3);
  for (let i = 0; i < pointCount; i++) {
    const c = lerp(0.75, 1.0, hashToUnit(i * 9 + 1));
    colors[i * 3 + 0] = c;
    colors[i * 3 + 1] = c;
    colors[i * 3 + 2] = c;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      vertexColors: true,
      size: 2.0,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
    })
  );
  pts.position.set(0, 0, 0);
  scene.add(pts);

  const update = (t: number, _frame: number, duration: number) => {
    const p = easeInOutCubic(Math.min(1, t / Math.max(0.001, duration)));
    paintBG(smoothstep(0.0, 1.0, p));

    // Segment morph across 5 presets
    const segF = p * 4;
    const seg = Math.min(3, Math.floor(segF));
    const local = segF - seg;
    const m = easeInOutCubic(local);

    const a = presets[seg];
    const b = presets[seg + 1];
    for (let i = 0; i < pointCount * 3; i++) pos[i] = lerp(a[i], b[i], m);
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Subtle parallax and drift
    const par = Math.sin(t * 0.35) * 0.35;
    camera.position.x = par;
    camera.position.z = lerp(10.5, 9.6, smoothstep(0.0, 1.0, p));
    camera.lookAt(0, 1.05, 0);

    // Slight forward walk illusion by translating points slowly
    pts.position.x = lerp(-1.2, 1.2, p);
  };

  const dispose = () => {
    bgTex.dispose();
    geo.dispose();
  };

  return { scene, camera, update, dispose };
}


