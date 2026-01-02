import * as THREE from 'three';
import { createGalaxyScene } from '../scenes/galaxy';
import { createBigBangScene } from '../scenes/bigbang';
import { createDnaScene } from '../scenes/dna';
import { createEvolutionScene } from '../scenes/evolution';

export type SceneUpdate = (t: number, frame: number, duration: number) => void;

export type SceneBundle = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: SceneUpdate;
  dispose?: () => void;
};

export type SceneSlug = 'galaxy' | 'bigbang' | 'dna' | 'evolution';

export function createSceneBySlug(slug: SceneSlug, width: number, height: number): SceneBundle {
  switch (slug) {
    case 'galaxy':
      return createGalaxyScene(width, height);
    case 'bigbang':
      return createBigBangScene(width, height);
    case 'dna':
      return createDnaScene(width, height);
    case 'evolution':
      return createEvolutionScene(width, height);
    default: {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const _exhaustive: never = slug;
      return createGalaxyScene(width, height);
    }
  }
}


