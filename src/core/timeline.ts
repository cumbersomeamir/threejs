import { clamp } from './utils';

export type Timeline = {
  fps: number;
  duration: number;
  totalFrames: number;
};

export function createTimeline(fps: number, duration: number): Timeline {
  const totalFrames = Math.max(1, Math.floor(duration * fps));
  return { fps, duration, totalFrames };
}

export function tNorm(t: number, duration: number) {
  return clamp(duration <= 0 ? 0 : t / duration, 0, 1);
}


