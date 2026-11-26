import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { hashSeed } from '../utils/random.js';
import { fbm, hashGrid, ridgeNoise, smoothNoise } from './noise.js';
import { createSnowTexture } from './snowTexture.js';

export const TERRAIN_SIZE = 256;
const TERRAIN_SEGMENTS = 48;
const CHUNK_RADIUS = 3;

const BLOOM_PALETTES = [
  [54, 178, 196],
  [72, 112, 220],
  [88, 210, 180],
  [123, 82, 190],
  [236, 116, 184]
];

const snowTexture = createSnowTexture();
const terrainChunks = new Map();
const chunkCenter = new THREE.Vector2(Infinity, Infinity);
const scratchCenter = new THREE.Vector2();
let seedHash = 1779033703;

export function setTerrainSeed(seed) {
  seedHash = hashSeed(seed);
}

export function getSeedHash() {
  return seedHash;
}

export function heightAt(x, z) {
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

export function terrainHeightUpperBound(x, z) {
  const chunkX = Math.floor((x + TERRAIN_SIZE / 2) / TERRAIN_SIZE);
  const chunkZ = Math.floor((z + TERRAIN_SIZE / 2) / TERRAIN_SIZE);
  const mesh = terrainChunks.get(`${chunkX}:${chunkZ}`);
  if (!mesh) return heightAt(x, z);

  const spacing = TERRAIN_SIZE / TERRAIN_SEGMENTS;
  const column = THREE.MathUtils.clamp(Math.floor((x - chunkX * TERRAIN_SIZE + TERRAIN_SIZE / 2) / spacing), 0, TERRAIN_SEGMENTS - 1);
  const row = THREE.MathUtils.clamp(Math.floor((z - chunkZ * TERRAIN_SIZE + TERRAIN_SIZE / 2) / spacing), 0, TERRAIN_SEGMENTS - 1);
  const positions = mesh.geometry.attributes.position;
  const index = row * (TERRAIN_SEGMENTS + 1) + column;
  return Math.max(
    positions.getY(index),
    positions.getY(index + 1),
    positions.getY(index + TERRAIN_SEGMENTS + 1),
    positions.getY(index + TERRAIN_SEGMENTS + 2)
  );
}

// Per-vertex tint that blooms coloured pools into the snow.
function bloomColorAt(worldX, worldZ) {
  const broadField = fbm(seedHash ^ 0x51d7ca8b, worldX + 520, worldZ - 310, 230, 4);
  const poolField = smoothNoise(seedHash ^ 0x7c31d4cb, worldX - 180, worldZ + 430, 145);
  const detailField = smoothNoise(seedHash ^ 0x5b7abf19, worldX + 90, worldZ - 760, 54);
  const poolMask = THREE.MathUtils.smoothstep(poolField + broadField * 0.45 + detailField * 0.12, 0.57, 0.70);

  if (poolMask <= 0.01) return [1, 1, 1];

  const paletteIndex = Math.floor(hashGrid(seedHash ^ 0x3ac52f1a, Math.floor(worldX / 190), Math.floor(worldZ / 190)) * 5);
  const selected = BLOOM_PALETTES[Math.min(4, paletteIndex)];
  return selected.map(channel => 1 + (channel / 255 - 0.55) * poolMask * 0.55);
}

function createTerrainChunk(chunkX, chunkZ) {
  const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  for (let i = 0; i < positions.count; i++) {
    const worldX = chunkX * TERRAIN_SIZE + positions.getX(i);
    const worldZ = chunkZ * TERRAIN_SIZE + positions.getZ(i);
    positions.setY(i, heightAt(worldX, worldZ));

    const bloom = bloomColorAt(worldX, worldZ);
    colors[i * 3] = bloom[0];
    colors[i * 3 + 1] = bloom[1];
    colors[i * 3 + 2] = bloom[2];
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: '#edf4f5',
    map: snowTexture,
    bumpMap: snowTexture,
    bumpScale: 0.28,
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.12
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(chunkX * TERRAIN_SIZE, 0, chunkZ * TERRAIN_SIZE);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
  terrainChunks.set(`${chunkX}:${chunkZ}`, mesh);
}

function updateTerrainChunks() {
  const centerX = Math.round(chunkCenter.x / TERRAIN_SIZE);
  const centerZ = Math.round(chunkCenter.y / TERRAIN_SIZE);

  for (const [key, chunk] of terrainChunks) {
    const [x, z] = key.split(':').map(Number);
    if (Math.abs(x - centerX) > CHUNK_RADIUS || Math.abs(z - centerZ) > CHUNK_RADIUS) {
      scene.remove(chunk);
      chunk.geometry.dispose();
      terrainChunks.delete(key);
    }
  }

  for (let z = centerZ - CHUNK_RADIUS; z <= centerZ + CHUNK_RADIUS; z++) {
    for (let x = centerX - CHUNK_RADIUS; x <= centerX + CHUNK_RADIUS; x++) {
      if (!terrainChunks.has(`${x}:${z}`)) createTerrainChunk(x, z);
    }
  }
}

export function clearTerrain() {
  for (const chunk of terrainChunks.values()) {
    scene.remove(chunk);
    chunk.geometry.dispose();
    chunk.material.dispose();
  }
  terrainChunks.clear();
}

export function rebuildTerrainAround(x, z) {
  chunkCenter.set(x, z);
  updateTerrainChunks();
}

// Streams in new chunks once the view has drifted far from the last rebuild.
export function rebuildTerrainIfFar(x, z) {
  if (chunkCenter.distanceTo(scratchCenter.set(x, z)) > TERRAIN_SIZE * 0.75) {
    rebuildTerrainAround(x, z);
  }
}
