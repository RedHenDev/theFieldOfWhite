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

export function interpolateTerrainCell(first, right, below, diagonal, fractionX, fractionZ) {
  return fractionX + fractionZ <= 1
    ? first + (right - first) * fractionX + (below - first) * fractionZ
    : diagonal + (below - diagonal) * (1 - fractionX) + (right - diagonal) * (1 - fractionZ);
}

export function terrainHeight(seedHash, x, z) {
  const continental = fbm(seedHash, x, z, 220, 5);
  const rolling = fbm(seedHash ^ 0x68bc21eb, x + 71, z - 38, 72, 4);
  const mountainMask = THREE.MathUtils.smoothstep(
    smoothNoise(seedHash ^ 0x1b873593, x - 260, z + 180, 420) +
      fbm(seedHash ^ 0xa24baedc, x, z, 180, 3) * 0.24,
    0.43,
    0.62
  );
  const ridge = ridgeNoise(seedHash ^ 0x48a7f2d1, x + 120, z - 90, 150);
  const peaks = THREE.MathUtils.smoothstep(ridge, 0.48, 0.82);
  const mountainDetail = fbm(seedHash ^ 0x85ebca6b, x - 31, z + 19, 38, 4);
  const valleys = fbm(seedHash ^ 0x27d4eb2f, x + 220, z + 310, 110, 3);
  const plateau = THREE.MathUtils.smoothstep(
    smoothNoise(seedHash ^ 0x177a4ad5, x + 500, z - 400, 280),
    0.52,
    0.68
  );

  const base = continental * 11 + rolling * 5;
  const mountains = mountainMask * (18 + peaks * peaks * 32 + mountainDetail * 9);
  const plateauFields = plateau * 8;
  const valleyCut = THREE.MathUtils.smoothstep(Math.abs(valleys), 0.02, 0.16) * -5;
  const localGlacier = -7 * Math.exp(-((x + 72) ** 2 + (z - 48) ** 2) / 1400);

  return base + mountains + plateauFields + valleyCut + localGlacier;
}
