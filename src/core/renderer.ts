import * as THREE from 'three';

export type RendererBundle = {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
};

export function createRenderer(
  mountEl: HTMLElement,
  width: number,
  height: number
): RendererBundle {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true, // required for deterministic frame capture
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 1);

  const canvas = renderer.domElement;
  mountEl.innerHTML = '';
  mountEl.appendChild(canvas);

  return { renderer, canvas };
}


