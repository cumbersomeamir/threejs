import * as THREE from 'three';
import { easeInOutCubic, hashToUnit, lerp, randRange, smoothstep } from '../core/utils';
import type { SceneBundle } from '../core/createScene';

export function createGalaxyScene(width: number, height: number): SceneBundle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000005);

  const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000);
  camera.position.set(0, 1.2, 18);
  camera.lookAt(0, 0, 0);

  // Starfield (static)
  const starCount = 1400;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = hashToUnit(i * 3 + 1);
    const v = hashToUnit(i * 3 + 2);
    const w = hashToUnit(i * 3 + 3);
    const r = lerp(80, 260, u);
    const theta = v * Math.PI * 2;
    const phi = Math.acos(lerp(-1, 1, w));
    starPos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: true })
  );
  scene.add(stars);

  // Dust spiral (<= 2000 points)
  const dustCount = 2000;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const dustSeedR = new Float32Array(dustCount);
  const dustSeedTheta = new Float32Array(dustCount);
  const dustArm = new Uint8Array(dustCount);
  const arms = 3;

  for (let i = 0; i < dustCount; i++) {
    dustArm[i] = (i % arms) as unknown as number;
    const r0 = randRange(i * 11 + 7, 6, 44);
    const th0 = randRange(i * 11 + 9, 0, Math.PI * 2);
    dustSeedR[i] = r0;
    dustSeedTheta[i] = th0;

    // Warm dust colors near core
    const warm = smoothstep(40, 0, r0);
    const r = lerp(0.65, 1.0, warm);
    const g = lerp(0.70, 0.95, warm);
    const b = lerp(0.85, 1.0, warm);
    dustCol[i * 3 + 0] = r;
    dustCol[i * 3 + 1] = g;
    dustCol[i * 3 + 2] = b;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.PointsMaterial({
    vertexColors: true,
    size: 1.7,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.9,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  // Core
  const coreGeo = new THREE.SphereGeometry(0.6, 24, 16);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const core = new THREE.Mesh(coreGeo, coreMat);
  scene.add(core);

  const update = (t: number, _frame: number, duration: number) => {
    const p = easeInOutCubic(Math.min(1, t / Math.max(0.001, duration)));
    const rot = t * 0.35;

    // Camera slow push-in
    camera.position.z = lerp(18, 11.5, p);
    camera.position.y = lerp(1.2, 0.8, p);
    camera.lookAt(0, 0, 0);

    // Dust spirals into 2-3 arms (log spiral)
    // r(theta) = a * exp(b * theta)
    const a = 0.8;
    const b = 0.22;
    const armSep = (Math.PI * 2) / arms;
    for (let i = 0; i < dustCount; i++) {
      const armIdx = dustArm[i] % arms;
      const r0 = dustSeedR[i];
      // Pull radius inward over time (formation)
      const r = lerp(r0, r0 * 0.35 + 1.2, p);
      const theta = dustSeedTheta[i] + rot + armIdx * armSep + b * Math.log(r + a) * 4.0;
      const y = (hashToUnit(i * 19 + 5) - 0.5) * lerp(4.5, 1.1, p);
      dustPos[i * 3 + 0] = r * Math.cos(theta);
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = r * Math.sin(theta);
    }
    (dustGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Core brightens
    const coreGlow = lerp(0.2, 1.0, smoothstep(0.2, 1.0, p));
    core.scale.setScalar(lerp(0.65, 1.15, p));
    (core.material as THREE.MeshBasicMaterial).color.setScalar(coreGlow);

    // Subtle rotation
    dust.rotation.y = t * 0.15;
    core.rotation.y = t * 0.2;
    core.rotation.x = t * 0.07;
  };

  return { scene, camera, update };
}


