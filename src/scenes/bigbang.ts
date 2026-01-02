import * as THREE from 'three';
import { easeInOutCubic, hashToUnit, lerp, smoothstep } from '../core/utils';
import type { SceneBundle } from '../core/createScene';

function makeGradientTexture(top: THREE.Color, bottom: THREE.Color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context missing');
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, `#${top.getHexString()}`);
  g.addColorStop(1, `#${bottom.getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return { tex, canvas, ctx };
}

export function createBigBangScene(width: number, height: number): SceneBundle {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 1500);
  camera.position.set(0, 0.6, 10.5);
  camera.lookAt(0, 0, 0);

  // Background gradient plane
  const topHot = new THREE.Color('#ff9b2f');
  const bottomHot = new THREE.Color('#3a0018');
  const topCool = new THREE.Color('#0b1a45');
  const bottomCool = new THREE.Color('#000008');
  const grad = makeGradientTexture(topHot, bottomHot);
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 22),
    new THREE.MeshBasicMaterial({ map: grad.tex })
  );
  bg.position.set(0, 0, -40);
  scene.add(bg);

  // Singularity
  const singularity = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  scene.add(singularity);

  // Expanding particle shell
  const shellCount = 1600;
  const shellGeo = new THREE.BufferGeometry();
  const shellPos = new Float32Array(shellCount * 3);
  const shellCol = new Float32Array(shellCount * 3);
  const dirs = new Float32Array(shellCount * 3);
  for (let i = 0; i < shellCount; i++) {
    const u = hashToUnit(i * 5 + 1);
    const v = hashToUnit(i * 5 + 2);
    const w = hashToUnit(i * 5 + 3);
    const theta = u * Math.PI * 2;
    const phi = Math.acos(lerp(-1, 1, v));
    const x = Math.sin(phi) * Math.cos(theta);
    const y = Math.cos(phi);
    const z = Math.sin(phi) * Math.sin(theta);
    dirs[i * 3 + 0] = x;
    dirs[i * 3 + 1] = y;
    dirs[i * 3 + 2] = z;
    const c = lerp(0.7, 1.0, w);
    shellCol[i * 3 + 0] = 1.0;
    shellCol[i * 3 + 1] = c;
    shellCol[i * 3 + 2] = lerp(0.2, 1.0, w);
  }
  shellGeo.setAttribute('position', new THREE.BufferAttribute(shellPos, 3));
  shellGeo.setAttribute('color', new THREE.BufferAttribute(shellCol, 3));
  const shell = new THREE.Points(
    shellGeo,
    new THREE.PointsMaterial({
      size: 1.8,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    })
  );
  scene.add(shell);

  // Shockwave rings (wireframe circles scaling)
  const rings: THREE.LineLoop[] = [];
  const ringMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 4; i++) {
    const r = 1;
    const seg = 96;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const ring = new THREE.LineLoop(geo, ringMat.clone());
    ring.rotation.x = (i * Math.PI) / 5 + 0.5;
    ring.rotation.y = (i * Math.PI) / 6;
    rings.push(ring);
    scene.add(ring);
  }

  // End-state starfield
  const starCount = 1400;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = hashToUnit(i * 3 + 10);
    const v = hashToUnit(i * 3 + 11);
    const w = hashToUnit(i * 3 + 12);
    const r = lerp(70, 260, u);
    const theta = v * Math.PI * 2;
    const phi = Math.acos(lerp(-1, 1, w));
    starPos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starGeo, starsMat);
  scene.add(stars);

  const update = (t: number, _frame: number, duration: number) => {
    const p = easeInOutCubic(Math.min(1, t / Math.max(0.001, duration)));

    // Background gradient shifts from hot to cool
    const coolP = smoothstep(0.15, 0.85, p);
    const top = topHot.clone().lerp(topCool, coolP);
    const bottom = bottomHot.clone().lerp(bottomCool, coolP);
    const g2 = grad.ctx.createLinearGradient(0, 0, 0, grad.canvas.height);
    g2.addColorStop(0, `#${top.getHexString()}`);
    g2.addColorStop(1, `#${bottom.getHexString()}`);
    grad.ctx.fillStyle = g2;
    grad.ctx.fillRect(0, 0, grad.canvas.width, grad.canvas.height);
    grad.tex.needsUpdate = true;

    // Singularity -> rapid expansion
    const exp = smoothstep(0.05, 0.25, p);
    singularity.scale.setScalar(lerp(1, 0.2, exp));
    (singularity.material as THREE.MeshBasicMaterial).color.setHex(exp < 0.5 ? 0xffffff : 0xfff2cc);

    // Particle shell expansion
    const maxR = lerp(2, 70, smoothstep(0.08, 0.45, p));
    for (let i = 0; i < shellCount; i++) {
      const d0 = lerp(0.05, 1.0, hashToUnit(i * 7 + 2));
      const r = maxR * d0;
      shellPos[i * 3 + 0] = dirs[i * 3 + 0] * r;
      shellPos[i * 3 + 1] = dirs[i * 3 + 1] * r;
      shellPos[i * 3 + 2] = dirs[i * 3 + 2] * r;
    }
    (shellGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (shell.material as THREE.PointsMaterial).opacity = lerp(0.95, 0.0, smoothstep(0.55, 1.0, p));

    // Shockwave rings
    for (let i = 0; i < rings.length; i++) {
      const ringP = smoothstep(0.06 + i * 0.06, 0.42 + i * 0.08, p);
      const s = lerp(0.05, 32, ringP);
      rings[i].scale.setScalar(s);
      (rings[i].material as THREE.LineBasicMaterial).opacity = lerp(0.75, 0, smoothstep(0.35, 0.6, ringP));
    }

    // End with large-scale starfield
    const starFade = smoothstep(0.55, 0.95, p);
    starsMat.opacity = starFade;

    camera.position.z = lerp(10.5, 14.0, smoothstep(0.25, 1.0, p));
    camera.position.y = 0.6 + Math.sin(t * 0.2) * 0.05;
    camera.lookAt(0, 0, 0);
  };

  const dispose = () => {
    grad.tex.dispose();
  };

  return { scene, camera, update, dispose };
}


