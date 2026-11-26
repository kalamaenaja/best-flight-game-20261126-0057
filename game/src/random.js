// Deterministic randomness: a small mulberry32 generator plus a value-noise
// field built on it, so the same seed always grows the same valley, the same
// trees and the same ring course — a screenshot seed is a real game state.
export function createRandom(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 2D value-noise field: smooth hills from a seeded integer hash. */
export function createNoise(random) {
  const perm = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) base[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  for (let i = 0; i < 512; i += 1) perm[i] = base[i & 255];

  function fade(t) {
    return t * t * (3 - 2 * t);
  }
  function lattice(ix, iz) {
    return perm[(perm[ix & 255] + iz) & 255] / 255;
  }
  function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const a = lattice(ix, iz);
    const b = lattice(ix + 1, iz);
    const c = lattice(ix, iz + 1);
    const d = lattice(ix + 1, iz + 1);
    const u = fade(fx);
    const v = fade(fz);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  /** Fractal noise: three octaves, returned in 0..1. */
  return function fbm(x, z) {
    return (
      noise(x, z) * 0.55 +
      noise(x * 2.13 + 7.7, z * 2.13 + 3.1) * 0.3 +
      noise(x * 4.31 + 13.7, z * 4.31 + 9.4) * 0.15
    );
  };
}
