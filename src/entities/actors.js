import * as THREE from 'three';
import { camera, scene } from '../core/scene.js';
import { iceBlocks, makeIceBlock, anchorBlock } from './iceBlocks.js';
import { heightAt } from '../world/terrain.js';
import { createRandom, hashSeed } from '../utils/random.js';
import { resetDucks, updateDucks } from './ducks.js';
import penguinWalkUrl from '../assets/penguin_walk.png';

const ACTOR_CELL_SIZE = 192;
const STREAM_RADIUS = 3;
const STREAM_UNLOAD_RADIUS = 5;
const SPRITE_POOL_LIMIT = 300;

const actorPool = [];
const penguinTexture = new THREE.TextureLoader().load(penguinWalkUrl, texture => {
  for (const { mesh, active } of actorPool) {
    mesh.material.map.image = texture.image;
    mesh.material.map.needsUpdate = true;
    mesh.visible = active;
  }
});
penguinTexture.colorSpace = THREE.SRGBColorSpace;
penguinTexture.magFilter = THREE.NearestFilter;
penguinTexture.minFilter = THREE.NearestFilter;
const activeActors = [];
const activeCells = new Map();
const colonySnapshots = new Map();
const colonySites = new Map();
const HAUL_SPEED = 2.6;
const PUSH_BLOCK_SPEED = 2.4;
const PILE_TARGET = 4;
const CALVE_SECONDS = 9;
const PILE_DISTANCE = 34;
const BLOCK_SIZE = 5.2;
const CENTRAL_TOWER_MAX = 7;
const SATELLITE_TOWER_MAX = 3;
const SATELLITE_COUNT = 5;
const SATELLITE_RADIUS = 11;
const FOUNDATION_HEIGHT = 2;
const BASE_REACH = 2.5;
const TOWER_TOLERANCE = 6;
let worldSeedHash = 1779033703;

function makePenguinSprite() {
  const texture = penguinTexture.clone();
  texture.repeat.set(0.25, 1);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(7.5, 7.5, 1);
  sprite.visible = false;
  scene.add(sprite);
  return sprite;
}

function acquirePenguinSprite() {
  const mesh = actorPool.find(item => !item.active)?.mesh;
  if (mesh) {
    const pooled = actorPool.find(item => item.mesh === mesh);
    pooled.active = true;
    mesh.visible = Boolean(penguinTexture.image);
    return mesh;
  }
  if (actorPool.length >= SPRITE_POOL_LIMIT) return null;
  const newMesh = makePenguinSprite();
  newMesh.visible = Boolean(penguinTexture.image);
  actorPool.push({ mesh: newMesh, active: true });
  return newMesh;
}

function releasePenguinSprite(mesh) {
  mesh.visible = false;
  const pooled = actorPool.find(item => item.mesh === mesh);
  if (pooled) pooled.active = false;
}

function cellKey(cellX, cellZ) {
  return `${cellX}:${cellZ}`;
}

function cellRandom(cellX, cellZ, salt = 0) {
  const hash = worldSeedHash ^ Math.imul(cellX, 374761393) ^ Math.imul(cellZ, 668265263) ^ salt;
  return createRandom(hash);
}

function generateCell(cellX, cellZ) {
  const random = cellRandom(cellX, cellZ);
  const states = [];
  const cellCenterX = cellX * ACTOR_CELL_SIZE;
  const cellCenterZ = cellZ * ACTOR_CELL_SIZE;

  const colonyChance = random();
  if (colonyChance < 0.06) {
    const colonySize = 18 + Math.floor(random() * 16);
    const colonyX = cellCenterX + (random() - 0.5) * ACTOR_CELL_SIZE * 0.58;
    const colonyZ = cellCenterZ + (random() - 0.5) * ACTOR_CELL_SIZE * 0.58;
    const layoutRoll = random();
    const layout = layoutRoll > 0.66 ? 'ring' : layoutRoll > 0.33 ? 'line' : 'arc';

    for (let i = 0; i < colonySize; i++) {
      const angle = (i / colonySize) * Math.PI * 2;
      let offsetX;
      let offsetZ;
      if (layout === 'ring') {
        const radius = 7 + random() * 8;
        offsetX = Math.cos(angle) * radius;
        offsetZ = Math.sin(angle) * radius;
      } else if (layout === 'line') {
        offsetX = (i - colonySize / 2) * 4.5;
        offsetZ = (random() - 0.5) * 5;
      } else {
        offsetX = Math.cos(angle * 0.5) * 11;
        offsetZ = Math.sin(angle * 0.5) * 11;
      }

      const x = colonyX + offsetX;
      const z = colonyZ + offsetZ;
      states.push(makeActorState(x, z, i, random, 'colony', layout, colonySize, colonyX, colonyZ));
    }
  } else if (colonyChance < 0.14) {
    const colonySize = 7 + Math.floor(random() * 9);
    const colonyX = cellCenterX + (random() - 0.5) * ACTOR_CELL_SIZE * 0.58;
    const colonyZ = cellCenterZ + (random() - 0.5) * ACTOR_CELL_SIZE * 0.58;
    const layout = random() > 0.5 ? 'line' : 'arc';
    for (let i = 0; i < colonySize; i++) {
      const angle = (i / colonySize) * Math.PI * 2;
      const offsetX = layout === 'line' ? (i - colonySize / 2) * 4.5 : Math.cos(angle * 0.5) * 11;
      const offsetZ = layout === 'line' ? (random() - 0.5) * 5 : Math.sin(angle * 0.5) * 11;
      states.push(makeActorState(colonyX + offsetX, colonyZ + offsetZ, i, random, 'colony', layout, colonySize, colonyX, colonyZ));
    }
  } else if (colonyChance < 0.23) {
    const colonySize = 3 + Math.floor(random() * 5);
    const colonyX = cellCenterX + (random() - 0.5) * ACTOR_CELL_SIZE * 0.58;
    const colonyZ = cellCenterZ + (random() - 0.5) * ACTOR_CELL_SIZE * 0.58;
    for (let i = 0; i < colonySize; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 4 + random() * 7;
      states.push(makeActorState(colonyX + Math.cos(angle) * radius, colonyZ + Math.sin(angle) * radius, i, random, 'colony', 'gathering', colonySize, colonyX, colonyZ));
    }
  } else if (colonyChance < 0.31) {
    const soloCount = random() > 0.72 ? 2 : 1;
    for (let i = 0; i < soloCount; i++) {
      const x = cellCenterX + (random() - 0.5) * ACTOR_CELL_SIZE * 0.8;
      const z = cellCenterZ + (random() - 0.5) * ACTOR_CELL_SIZE * 0.8;
      states.push(makeActorState(x, z, i, random, 'solo', 'wander', 1, x, z));
    }
  }

  return states;
}

function makeActorState(x, z, index, random, colonyType, layout, colonySize = 1, colonyX = x, colonyZ = z) {
  const roles = colonyType === 'solo'
    ? ['wanderer', 'resting', 'scout']
    : ['worker', 'worker', 'scout', 'resting'];
  const role = roles[Math.floor(random() * roles.length)];
  return {
    key: null,
    colonyType,
    layout,
    colonySize,
    colonyX,
    colonyZ,
    role,
    x,
    z,
    homeX: x,
    homeZ: z,
    targetX: x,
    targetZ: z,
    heading: random() * Math.PI * 2,
    phase: random() * Math.PI * 2,
    speed: 0.35 + random() * 0.65,
    activity: role === 'resting' ? 'resting' : 'wandering',
    activityUntil: 0,
    nextDecision: 1 + random() * 5,
    carry: null,
    slot: null,
    haulStage: null,
    mesh: null,
    index
  };
}

function makeColonyTowers(colonyX, colonyZ, random) {
  const towers = [makeTower(colonyX, colonyZ, true, CENTRAL_TOWER_MAX)];
  const offset = random() * Math.PI * 2;
  for (let i = 0; i < SATELLITE_COUNT; i++) {
    const angle = offset + (i / SATELLITE_COUNT) * Math.PI * 2;
    towers.push(makeTower(
      colonyX + Math.cos(angle) * SATELLITE_RADIUS,
      colonyZ + Math.sin(angle) * SATELLITE_RADIUS,
      false,
      SATELLITE_TOWER_MAX
    ));
  }
  return towers;
}

function makeGlacierMesh(x, z) {
  const geometry = new THREE.IcosahedronGeometry(6, 1);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) positions.setY(i, positions.getY(i) * 1.45);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: '#86b6c4', roughness: 0.3, metalness: 0.05, flatShading: true
  }));
  mesh.position.set(x, heightAt(x, z) + 4, z);
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}

function calveBlock(site, random) {
  const angle = random() * Math.PI * 2;
  const radius = random() * 4;
  const block = makeIceBlock(site.pileX + Math.cos(angle) * radius, site.pileZ + Math.sin(angle) * radius, random);
  block.site = site;
  block.placedSlot = null;
  iceBlocks.push(block);
}

function ensureColonySite(key, states) {
  if (colonySites.has(key)) return;
  const colonyState = states.find(state => state.colonyType === 'colony');
  if (!colonyState) return;

  const [cellX, cellZ] = key.split(':').map(Number);
  const random = cellRandom(cellX, cellZ, 0xC0100);
  const angle = random() * Math.PI * 2;
  const pileX = colonyState.colonyX + Math.cos(angle) * PILE_DISTANCE;
  const pileZ = colonyState.colonyZ + Math.sin(angle) * PILE_DISTANCE;
  const site = {
    key,
    pileX,
    pileZ,
    towers: makeColonyTowers(colonyState.colonyX, colonyState.colonyZ, random),
    mesh: makeGlacierMesh(pileX + Math.cos(angle) * 10, pileZ + Math.sin(angle) * 10),
    calveTimer: CALVE_SECONDS
  };
  colonySites.set(key, site);
  for (let i = 0; i < 3; i++) calveBlock(site, random);
}

function loadCell(cellX, cellZ) {
  const key = cellKey(cellX, cellZ);
  if (activeCells.has(key)) return;

  const snapshot = colonySnapshots.get(key) || generateCell(cellX, cellZ);
  colonySnapshots.set(key, snapshot);
  ensureColonySite(key, snapshot);
  const loaded = snapshot.map(state => ({ ...state, key, mesh: null }));

  for (const state of loaded) {
    const mesh = acquirePenguinSprite();
    if (!mesh) break;
    state.mesh = mesh;
    state.mesh.position.set(state.x, heightAt(state.x, state.z) + 5.2, state.z);
    state.mesh.userData.actorType = 'penguin';
    activeActors.push(state);
  }
  activeCells.set(key, true);
}

function unloadCell(cellX, cellZ) {
  const key = cellKey(cellX, cellZ);
  if (!activeCells.has(key)) return;

  const states = [];
  for (let i = activeActors.length - 1; i >= 0; i--) {
    const state = activeActors[i];
    if (state.key !== key) continue;
    releaseHaul(state);
    states.push({ ...state, mesh: null, key: null });
    releasePenguinSprite(state.mesh);
    activeActors.splice(i, 1);
  }
  colonySnapshots.set(key, states);
  activeCells.delete(key);
}

export function configureActorWorld(seed) {
  clearActors();
  worldSeedHash = hashSeed(seed);
  colonySnapshots.clear();
  resetDucks(seed);
}

export function clearActors() {
  activeActors.splice(0).forEach(state => {
    if (state.mesh) releasePenguinSprite(state.mesh);
  });
  for (const site of colonySites.values()) {
    scene.remove(site.mesh);
    site.mesh.geometry.dispose();
    site.mesh.material.dispose();
  }
  colonySites.clear();
  activeCells.clear();
}

function releaseHaul(state) {
  const block = state.carry;
  if (block) {
    if (block.buildOwner === state) {
      block.buildOwner = null;
      block.dragging = false;
      block.dragTarget = null;
    }
    block.dragSpeed = null;
  }
  if (state.slot?.claimedBy === state) state.slot.claimedBy = null;
  state.carry = null;
  state.slot = null;
  state.haulStage = null;
}

function disruptPenguin(state, duck, elapsedTime) {
  releaseHaul(state);
  const dx = state.x - duck.x;
  const dz = state.z - duck.z;
  const distance = Math.hypot(dx, dz) || 1;
  state.targetX = state.x + dx / distance * 15;
  state.targetZ = state.z + dz / distance * 15;
  state.activity = 'fleeing';
  state.duckDisturbedUntil = elapsedTime + 4;
  state.nextDecision = state.duckDisturbedUntil;
}

// A block that popped onto its tower joins it; any other pop is left to the physics.
function finishHaul(state) {
  const block = state.carry;
  const tower = state.slot;
  if (Math.hypot(block.mesh.position.x - tower.x, block.mesh.position.z - tower.z) < TOWER_TOLERANCE) {
    block.placedSlot = tower;
    tower.stack.push(block);
  }
  releaseHaul(state);
  state.nextDecision = 0;
}

function nearestFreePileBlock(site, x, z) {
  let best = null;
  let bestDistance = Infinity;
  for (const block of iceBlocks) {
    if (block.site !== site || block.placedSlot || block.parent || block.children.length || block.buildOwner || block.userDragging) continue;
    const distance = Math.hypot(block.mesh.position.x - x, block.mesh.position.z - z);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = block;
    }
  }
  return best;
}

function countPileBlocks(site) {
  let count = 0;
  for (const block of iceBlocks) {
    if (block.site === site && !block.placedSlot && !block.parent && !block.children.length) count++;
  }
  return count;
}

function makeTower(x, z, isCentral, max) {
  return { x, z, isCentral, max, stack: [], claimedBy: null };
}

// Foundations come first, then the central tower takes priority over satellites.
function pickHaulTarget(site) {
  const open = site.towers.filter(item => !item.claimedBy && item.stack.length < item.max);
  const central = open.find(item => item.isCentral) ?? null;
  const satellites = open.filter(item => !item.isCentral).sort((a, b) => a.stack.length - b.stack.length);
  if (central && central.stack.length < FOUNDATION_HEIGHT) return central;
  if (satellites[0] && satellites[0].stack.length < FOUNDATION_HEIGHT) return satellites[0];
  return central ?? satellites[0] ?? null;
}

// Drops blocks that a user has toppled off a tower.
function updateSites(delta) {
  for (const site of colonySites.values()) {
    for (const tower of site.towers) {
      tower.stack = tower.stack.filter(block => block.placedSlot === tower);
    }
    if (!activeCells.has(site.key)) continue;
    site.calveTimer -= delta;
    if (site.calveTimer > 0) continue;
    site.calveTimer = CALVE_SECONDS;
    if (countPileBlocks(site) < PILE_TARGET) calveBlock(site, Math.random);
  }
}

function updateHaul(state, elapsedTime) {
  const site = colonySites.get(state.key);
  if (state.carry?.parent) finishHaul(state);
  if (state.carry && (state.carry.userDragging || state.carry.buildOwner !== state)) releaseHaul(state);

  if (!state.carry) {
    if (elapsedTime < state.nextDecision) return;
    state.nextDecision = elapsedTime + 2 + Math.random() * 3;
    const slot = pickHaulTarget(site);
    const block = slot ? nearestFreePileBlock(site, state.x, state.z) : null;
    if (!slot || !block) {
      state.activity = 'gathering';
      state.targetX = state.homeX + (Math.random() - 0.5) * 12;
      state.targetZ = state.homeZ + (Math.random() - 0.5) * 12;
      return;
    }
    block.buildOwner = state;
    slot.claimedBy = state;
    state.carry = block;
    state.slot = slot;
    state.haulStage = 'fetch';
  }

  const block = state.carry;
  const slot = state.slot;
  const blockX = block.mesh.position.x;
  const blockZ = block.mesh.position.z;
  state.activity = 'hauling';

  if (state.haulStage === 'fetch') {
    state.targetX = blockX;
    state.targetZ = blockZ;
    if (Math.hypot(blockX - state.x, blockZ - state.z) < 6) state.haulStage = 'push';
    return;
  }

  const slotDeltaX = slot.x - blockX;
  const slotDeltaZ = slot.z - blockZ;
  const slotDistance = Math.hypot(slotDeltaX, slotDeltaZ);
  if (slotDistance < BASE_REACH) {
    if (slot.stack.length === 0) {
      block.placedSlot = slot;
      slot.stack.push(block);
      anchorBlock(block);
    }
    releaseHaul(state);
    state.nextDecision = 0;
    return;
  }

  const dirX = slotDeltaX / slotDistance;
  const dirZ = slotDeltaZ / slotDistance;
  state.targetX = blockX - dirX * 5.5;
  state.targetZ = blockZ - dirZ * 5.5;
  const pushing = Math.hypot(state.targetX - state.x, state.targetZ - state.z) < 2.5;
  block.dragging = pushing;
  block.dragTarget = pushing ? new THREE.Vector3(slot.x, block.mesh.position.y, slot.z) : null;
  block.dragSpeed = pushing ? PUSH_BLOCK_SPEED : null;
  if (pushing) block.body.wakeUp();
}

export function updateActors(elapsedTime, delta, cameraX, cameraZ) {
  const centerX = Math.floor(cameraX / ACTOR_CELL_SIZE);
  const centerZ = Math.floor(cameraZ / ACTOR_CELL_SIZE);

  for (let z = centerZ - STREAM_RADIUS; z <= centerZ + STREAM_RADIUS; z++) {
    for (let x = centerX - STREAM_RADIUS; x <= centerX + STREAM_RADIUS; x++) loadCell(x, z);
  }

  for (const key of Array.from(activeCells.keys())) {
    const [x, z] = key.split(':').map(Number);
    if (Math.abs(x - centerX) > STREAM_UNLOAD_RADIUS || Math.abs(z - centerZ) > STREAM_UNLOAD_RADIUS) {
      unloadCell(x, z);
    }
  }

  updateSites(delta);

  for (const state of activeActors) {
    if (!state.mesh) continue;

    if (elapsedTime < state.duckDisturbedUntil) {
      state.activity = 'fleeing';
    } else if (state.role === 'worker' && colonySites.has(state.key)) {
      updateHaul(state, elapsedTime);
    } else if (elapsedTime >= state.nextDecision) {
      state.nextDecision = elapsedTime + 3 + state.phase % 6;
      if (state.role === 'scout' || state.role === 'wanderer') {
        state.activity = 'wandering';
        state.targetX = state.homeX + (Math.random() - 0.5) * 28;
        state.targetZ = state.homeZ + (Math.random() - 0.5) * 28;
      } else {
        state.activity = 'resting';
        state.targetX = state.homeX;
        state.targetZ = state.homeZ;
      }
    }

    const deltaX = state.targetX - state.x;
    const deltaZ = state.targetZ - state.z;
    const distance = Math.hypot(deltaX, deltaZ);
    const moving = distance > 0.05 && state.activity !== 'resting';
    if (moving) {
      const speed = state.carry ? HAUL_SPEED : state.speed;
      const movement = speed * delta;
      state.x += (deltaX / distance) * Math.min(movement, distance);
      state.z += (deltaZ / distance) * Math.min(movement, distance);
      state.heading = Math.atan2(deltaX, deltaZ);
    }

    const cameraRight = camera.matrixWorld.elements;
    const facingRight = Math.sin(state.heading) * cameraRight[0] + Math.cos(state.heading) * cameraRight[2] >= 0;
    const frame = moving ? Math.floor(elapsedTime * 6 + state.phase) % 4 : 0;
    const texture = state.mesh.material.map;
    texture.repeat.x = facingRight ? 0.25 : -0.25;
    texture.offset.x = (frame + (facingRight ? 0 : 1)) * 0.25;

    state.mesh.position.x = state.x;
    state.mesh.position.z = state.z;
    state.mesh.position.y = heightAt(state.x, state.z) + 5.2 + (state.activity === 'resting' ? 0 : Math.sin(elapsedTime * 2 + state.phase) * 0.35);
  }
  updateDucks(elapsedTime, delta, cameraX, cameraZ, activeActors, disruptPenguin);
}

