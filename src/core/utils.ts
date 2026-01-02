export function clamp(x: number, a: number, b: number) {
  return Math.min(b, Math.max(a, x));
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function invLerp(a: number, b: number, v: number) {
  return (v - a) / (b - a);
}

export function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp(invLerp(edge0, edge1, x), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(t: number) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function hashToUnit(i: number) {
  // Deterministic 32-bit integer hash -> [0,1)
  let x = i | 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return ((x >>> 0) & 0xffffffff) / 0x100000000;
}

export function randRange(seed: number, min: number, max: number) {
  return lerp(min, max, hashToUnit(seed));
}


