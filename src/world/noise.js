import * as THREE from 'three';

export function hashGrid(seedHash, x, z) {
  let hash = seedHash ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

export function smoothNoise(seedHash, x, z, scale) {
  const px = x / scale;
  const pz = z / scale;
  const ix = Math.floor(px);
  const iz = Math.floor(pz);
  const fx = px - ix;
  const fz = pz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hashGrid(seedHash, ix, iz);
  const b = hashGrid(seedHash, ix + 1, iz);
  const c = hashGrid(seedHash, ix, iz + 1);
  const d = hashGrid(seedHash, ix + 1, iz + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, sx), THREE.MathUtils.lerp(c, d, sx), sz);
}

export function fbm(seed, x, z, baseScale, octaves = 5) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let normalization = 0;
  for (let octave = 0; octave < octaves; octave++) {
    value += (smoothNoise(seed ^ (octave * 0x9e3779b1), x * frequency, z * frequency, baseScale) - 0.5) * amplitude;
    normalization += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value / normalization;
}

export function ridgeNoise(seed, x, z, scale) {
  const noise = smoothNoise(seed, x, z, scale);
  return 1 - Math.abs(noise * 2 - 1);
}
