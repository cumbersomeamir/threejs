import * as THREE from 'three';
import { easeInOutCubic, hashToUnit, lerp, smoothstep } from '../core/utils';
import type { SceneBundle } from '../core/createScene';

export function createDnaScene(width: number, height: number): SceneBundle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02020a);

  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 1000);
  camera.position.set(0, 1.0, 12);
  camera.lookAt(0, 0.8, 0);

  // Soft background gradient via big plane
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 256;
  bgCanvas.height = 256;
  const bgCtx = bgCanvas.getContext('2d');
  if (!bgCtx) throw new Error('2d context missing');
  const bgTex = new THREE.CanvasTexture(bgCanvas);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  const bgPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 22),
    new THREE.MeshBasicMaterial({ map: bgTex })
  );
  bgPlane.position.set(0, 0, -40);
  scene.add(bgPlane);

  const paintBG = (p: number) => {
    const g = bgCtx.createLinearGradient(0, 0, 0, bgCanvas.height);
    const top = new THREE.Color('#0b1230').lerp(new THREE.Color('#071f2a'), p);
    const bottom = new THREE.Color('#02020a').lerp(new THREE.Color('#07112a'), p);
    g.addColorStop(0, `#${top.getHexString()}`);
    g.addColorStop(1, `#${bottom.getHexString()}`);
    bgCtx.fillStyle = g;
    bgCtx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
    bgTex.needsUpdate = true;
  };

  // DNA helix parameters
  const turns = 7;
  const samples = 320;
  const helixRadius = 1.4;
  const helixHeight = 9.5;

  const makeHelixPoints = (phase: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < samples; i++) {
      const u = i / (samples - 1);
      const a = u * turns * Math.PI * 2 + phase;
      const y = lerp(-helixHeight / 2, helixHeight / 2, u);
      pts.push(new THREE.Vector3(Math.cos(a) * helixRadius, y, Math.sin(a) * helixRadius));
    }
    return pts;
  };

  const baseA = makeHelixPoints(0);
  const baseB = makeHelixPoints(Math.PI);
  const geoA = new THREE.BufferGeometry().setFromPoints(baseA);
  const geoB = new THREE.BufferGeometry().setFromPoints(baseB);
  const lineA = new THREE.Line(
    geoA,
    new THREE.LineBasicMaterial({ color: 0x6fe7ff, transparent: true, opacity: 0.95 })
  );
  const lineB = new THREE.Line(
    geoB,
    new THREE.LineBasicMaterial({ color: 0xff8ad1, transparent: true, opacity: 0.95 })
  );
  scene.add(lineA, lineB);

  // Nucleotides: instanced spheres that snap onto each strand
  const nucleotideCount = 120;
  const sphereGeo = new THREE.SphereGeometry(0.12, 10, 8);
  const nucMatA = new THREE.MeshBasicMaterial({ vertexColors: true });
  const nucMatB = new THREE.MeshBasicMaterial({ vertexColors: true });
  const nucA = new THREE.InstancedMesh(sphereGeo, nucMatA, nucleotideCount);
  const nucB = new THREE.InstancedMesh(sphereGeo, nucMatB, nucleotideCount);
  nucA.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nucB.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nucA.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nucleotideCount * 3), 3);
  nucB.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(nucleotideCount * 3), 3);
  scene.add(nucA, nucB);

  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);

  const colorPalette = [
    new THREE.Color('#ffd166'),
    new THREE.Color('#06d6a0'),
    new THREE.Color('#118ab2'),
    new THREE.Color('#ef476f'),
  ];

  for (let i = 0; i < nucleotideCount; i++) {
    const cA = colorPalette[i % colorPalette.length];
    const cB = colorPalette[(i + 2) % colorPalette.length];
    nucA.instanceColor!.setXYZ(i, cA.r, cA.g, cA.b);
    nucB.instanceColor!.setXYZ(i, cB.r, cB.g, cB.b);
  }
  nucA.instanceColor!.needsUpdate = true;
  nucB.instanceColor!.needsUpdate = true;

  const update = (t: number, _frame: number, duration: number) => {
    const p = easeInOutCubic(Math.min(1, t / Math.max(0.001, duration)));
    paintBG(smoothstep(0.0, 1.0, p));

    // Overall rotation
    const rot = t * 0.55;
    lineA.rotation.y = rot;
    lineB.rotation.y = rot;

    // Unzip fork moves along helix (bottom -> top)
    const forkU = smoothstep(0.15, 0.75, p);
    const forkY = lerp(-helixHeight / 2, helixHeight / 2, forkU);

    // Strands separate behind the fork (y < forkY)
    const sepMax = lerp(0.05, 2.2, smoothstep(0.25, 0.95, p));
    const posA = geoA.attributes.position as THREE.BufferAttribute;
    const posB = geoB.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < samples; i++) {
      const y = baseA[i].y;
      const behind = smoothstep(forkY + 0.5, forkY - 0.5, y);
      const sep = sepMax * behind;
      // Separate in XZ direction outward from centerline
      const ax = baseA[i].x;
      const az = baseA[i].z;
      const bx = baseB[i].x;
      const bz = baseB[i].z;
      const aLen = Math.max(1e-6, Math.hypot(ax, az));
      const bLen = Math.max(1e-6, Math.hypot(bx, bz));
      const aDx = ax / aLen;
      const aDz = az / aLen;
      const bDx = bx / bLen;
      const bDz = bz / bLen;
      posA.setXYZ(i, ax + aDx * sep, y, az + aDz * sep);
      posB.setXYZ(i, bx + bDx * sep, y, bz + bDz * sep);
    }
    posA.needsUpdate = true;
    posB.needsUpdate = true;

    // Nucleotides appear and snap onto each strand shortly after fork passes
    const forkYWorld = forkY;
    const endDrift = smoothstep(0.75, 1.0, p);

    for (let i = 0; i < nucleotideCount; i++) {
      const u = (i + 1) / (nucleotideCount + 2);
      const idx = Math.floor(u * (samples - 1));
      const y = baseA[idx].y;

      const active = smoothstep(forkYWorld - 0.2, forkYWorld - 2.0, y);
      const appear = smoothstep(0.0, 1.0, active);

      // Approach offset from center, then snap to strand
      const wobble = (hashToUnit(i * 13 + 5) - 0.5) * 0.2;
      const approach = lerp(2.8, 0.0, appear);
      const drift = lerp(0.0, 1.2, endDrift);

      // Strand A nucleotide
      tmpPos.set(
        posA.getX(idx) + approach + wobble + drift,
        y,
        posA.getZ(idx) + wobble
      );
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      nucA.setMatrixAt(i, tmpMat);

      // Strand B nucleotide
      tmpPos.set(
        posB.getX(idx) - approach - wobble - drift,
        y,
        posB.getZ(idx) - wobble
      );
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      nucB.setMatrixAt(i, tmpMat);
    }
    nucA.instanceMatrix.needsUpdate = true;
    nucB.instanceMatrix.needsUpdate = true;

    // End with two helices drifting apart
    const drift = lerp(0.0, 1.8, endDrift);
    lineA.position.x = drift;
    lineB.position.x = -drift;
    nucA.position.x = drift;
    nucB.position.x = -drift;

    camera.position.z = lerp(12, 10.5, smoothstep(0.0, 0.6, p));
    camera.position.y = 1.0;
    camera.lookAt(0, 0.6, 0);
  };

  const dispose = () => {
    bgTex.dispose();
    sphereGeo.dispose();
  };

  return { scene, camera, update, dispose };
}


