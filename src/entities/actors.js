import * as THREE from 'three';
import { camera, scene } from '../core/scene.js';
import { iceBlocks, makeIceBlock, anchorBlock, stapleBlock } from './iceBlocks.js';
import { heightAt } from '../world/terrain.js';
import { createRandom, hashSeed } from '../utils/random.js';
import { resetDucks, updateDucks } from './ducks.js';
import { disposeIcePool, makeIcePool } from '../world/icePools.js';
import { FISH_COLORS, makeFishSprite } from './fish.js';
import { updatePenguinSounds } from '../audio/sounds.js';
import { penguinName } from './penguinNames.js';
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
export const activeActors = [];
const activeCells = new Map();
const colonySnapshots = new Map();
const colonySites = new Map();
const HAUL_SPEED = 2.6;
const PUSH_BLOCK_SPEED = 2.4;
const PILE_TARGET = 4;
const CALVE_SECONDS = 9;
const PILE_DISTANCE = 34;
const BLOCK_SIZE = 5.2;
const BASE_REACH = 2.5;
const FISH_PILE_CAPACITY = 16;
const PLAY_SPOT_INTERVAL = 120;
const PLAY_CLEARANCE = 17;
let worldSeedHash = 1779033703;

function makeBlueprint(name, coordinates) {
  const unique = [...new Map(coordinates.map(cell => [cell.join(':'), cell])).values()];
  const nodes = [{ x: unique[0][0], y: unique[0][1], z: unique[0][2], parent: -1 }];
  const remaining = unique.slice(1);
  while (remaining.length) {
    const index = remaining.findIndex(([x, y, z]) => nodes.some(node => Math.abs(node.x - x) + Math.abs(node.y - y) + Math.abs(node.z - z) === 1));
    if (index < 0) throw new Error(`Disconnected penguin build blueprint: ${name}`);
    const [x, y, z] = remaining.splice(index, 1)[0];
    const parent = nodes.findIndex(node => Math.abs(node.x - x) + Math.abs(node.y - y) + Math.abs(node.z - z) === 1);
    nodes.push({ x, y, z, parent });
  }
  return { name, nodes };
}

const BUILD_BLUEPRINTS = [
  makeBlueprint('tower', [[0, 0, 0], [0, 1, 0], [0, 2, 0]]),
  makeBlueprint('pavilion', [
    ...[-1, 1].flatMap(x => [-1, 1].flatMap(z => [[x, 0, z], [x, 1, z]])),
    ...[-1, 0, 1].flatMap(x => [-1, 0, 1].filter(z => Math.abs(x) === 1 || Math.abs(z) === 1).map(z => [x, 2, z]))
  ]),
  makeBlueprint('L wall', [
    ...[0, 1, 2, 3].flatMap(x => [[x, 0, 0], [x, 1, 0]]),
    [0, 0, 1], [0, 0, 2]
  ]),
  makeBlueprint('arch', [
    ...[-1, 1].flatMap(x => [[x, 0, 0], [x, 1, 0]]),
    [-1, 2, 0], [0, 2, 0], [1, 2, 0]
  ]),
  makeBlueprint('stair', [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 0, 0], [1, 1, 0], [2, 0, 0]]),
  makeBlueprint('zigzag', [
    [0, 0, 0], [1, 0, 0], [1, 0, 1], [2, 0, 1], [2, 0, 2], [3, 0, 2],
    [0, 1, 0], [2, 1, 1], [3, 1, 2]
  ]),
  makeBlueprint('H hall', [
    ...[-1, 1].flatMap(x => [[x, 0, 0], [x, 1, 0], [x, 2, 0]]),
    [0, 1, 0]
  ]),
  makeBlueprint('ring fort', [
    ...[-1, 0, 1].flatMap(x => [-1, 0, 1].filter(z => Math.abs(x) === 1 || Math.abs(z) === 1).map(z => [x, 0, z])),
    [-1, 1, -1], [0, 1, -1], [1, 1, -1]
  ]),
  makeBlueprint('T wall', [
    ...[-2, -1, 0, 1, 2].map(x => [x, 0, 0]),
    [-1, 1, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [0, 0, 2]
  ])
];

function showcaseIndex(cellX, cellZ) {
  if (Math.abs(cellX) > 1 || Math.abs(cellZ) > 1) return -1;
  return (cellZ + 1) * 3 + cellX + 1;
}

function makeBuildSlots(originX, originZ, yaw, blueprintIndex) {
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const slots = [];
  for (const node of BUILD_BLUEPRINTS[blueprintIndex].nodes) {
    const offset = new THREE.Vector3(node.x * BLOCK_SIZE, 0, node.z * BLOCK_SIZE).applyQuaternion(rotation);
    slots.push({
      x: originX + offset.x,
      z: originZ + offset.z,
      y: heightAt(originX, originZ) + BLOCK_SIZE / 2 + node.y * BLOCK_SIZE,
      grid: node,
      parent: node.parent < 0 ? null : slots[node.parent],
      claimedBy: null,
      block: null
    });
  }
  return slots;
}

function makePenguinSprite() {
  const texture = penguinTexture.clone();
  texture.repeat.set(0.25, 1);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  const fish = makeFishSprite();
  fish.scale.set(0.84, 0.32, 1);
  fish.position.set(0.3, -0.2, 0.03);
  fish.visible = false;
  sprite.add(fish);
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
  if (showcaseIndex(cellX, cellZ) >= 0) {
    const colonySize = 9 + Math.floor(random() * 5);
    const colonyX = cellCenterX + (random() - 0.5) * ACTOR_CELL_SIZE * 0.3;
    const colonyZ = cellCenterZ + (random() - 0.5) * ACTOR_CELL_SIZE * 0.3;
    const layoutRoll = random();
    const layout = layoutRoll > 0.66 ? 'ring' : layoutRoll > 0.33 ? 'line' : 'arc';

    for (let i = 0; i < colonySize; i++) {
      const angle = (i / colonySize) * Math.PI * 2;
      const radius = 7 + random() * 8;
      const offsetX = layout === 'line' ? (i - colonySize / 2) * 4.5 : Math.cos(angle) * radius;
      const offsetZ = layout === 'line' ? (random() - 0.5) * 5 : Math.sin(angle) * radius;
      states.push(makeActorState(colonyX + offsetX, colonyZ + offsetZ, i, random, 'colony', layout, colonySize, colonyX, colonyZ));
    }
  } else if (colonyChance < 0.06) {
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

  for (const state of states) state.name = penguinName(worldSeedHash, cellX, cellZ, state.index);
  return states;
}

function makeActorState(x, z, index, random, colonyType, layout, colonySize = 1, colonyX = x, colonyZ = z) {
  const isBaby = colonyType === 'colony' && random() < 0.28;
  const roles = colonyType === 'solo'
    ? ['wanderer', 'resting', 'scout']
    : ['worker', 'worker', 'scout', 'resting'];
  const role = isBaby ? 'baby' : roles[Math.floor(random() * roles.length)];
  const size = isBaby ? 0.42 + random() * 0.22 : colonyType === 'colony' ? 0.96 + random() * 0.34 : 0.7 + random() * 0.5;
  return {
    key: null,
    colonyType,
    layout,
    colonySize,
    colonyX,
    colonyZ,
    isBaby,
    role,
    x,
    z,
    homeX: x,
    homeZ: z,
    targetX: x,
    targetZ: z,
    heading: random() * Math.PI * 2,
    phase: random() * Math.PI * 2,
    speed: isBaby ? 1.2 + random() * 0.6 : 0.35 + random() * 0.65,
    size,
    nextFish: 2 + random() * 8,
    fishStage: null,
    carryingFish: false,
    activity: role === 'resting' ? 'resting' : 'wandering',
    activityUntil: 0,
    nextDecision: 1 + random() * 5,
    ringPhase: random() * Math.PI * 2,
    nextAdultPlay: 8 + random() * 10,
    invitedAdult: null,
    playmate: null,
    playingUntil: 0,
    slideVelocityX: 0,
    slideVelocityZ: 0,
    slopeGradientX: 0,
    slopeGradientZ: 0,
    nextSlopeCheck: 0,
    carry: null,
    slot: null,
    haulStage: null,
    mesh: null,
    index
  };
}

function makeFishPile(x, z, random) {
  const group = new THREE.Group();
  for (let index = 0; index < FISH_PILE_CAPACITY; index++) {
    const fish = makeFishSprite(Math.floor(random() * FISH_COLORS.length));
    fish.scale.set(5.6, 2.1, 1);
    fish.position.set((index % 4 - 1.5) * 1.5, Math.floor(index / 4) * 0.55, (index % 2 - 0.5) * 0.9);
    fish.material.rotation = (random() - 0.5) * 0.45;
    fish.visible = false;
    group.add(fish);
  }
  group.position.set(x, heightAt(x, z) + 0.5, z);
  scene.add(group);
  return group;
}

function makeShowcaseStructure(originX, originZ, blueprintIndex, random) {
  const blueprint = BUILD_BLUEPRINTS[blueprintIndex];
  const yaw = random() * Math.PI * 2;
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const blocks = [];

  for (const node of blueprint.nodes) {
    const offset = new THREE.Vector3(node.x * BLOCK_SIZE, 0, node.z * BLOCK_SIZE).applyQuaternion(rotation);
    const block = makeIceBlock(originX + offset.x, originZ + offset.z, random);
    iceBlocks.push(block);
    if (node.parent < 0) {
      anchorBlock(block, yaw);
    } else {
      const parentNode = blueprint.nodes[node.parent];
      stapleBlock(
        block,
        blocks[node.parent],
        (node.x - parentNode.x) * BLOCK_SIZE,
        (node.z - parentNode.z) * BLOCK_SIZE,
        false,
        (node.y - parentNode.y) * BLOCK_SIZE,
        false
      );
    }
    block.placedSlot = 'showcase';
    blocks.push(block);
  }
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
  const poolX = colonyState.colonyX - Math.cos(angle) * 24;
  const poolZ = colonyState.colonyZ - Math.sin(angle) * 24;
  const fishX = colonyState.colonyX - Math.cos(angle) * 7;
  const fishZ = colonyState.colonyZ - Math.sin(angle) * 7;
  const displayIndex = showcaseIndex(cellX, cellZ);
  const blueprintIndex = displayIndex >= 0 ? displayIndex : Math.floor(random() * BUILD_BLUEPRINTS.length);
  const buildYaw = random() * Math.PI * 2;
  const buildDirection = angle + Math.PI / 2;
  const fishColors = Array.from({ length: 3 + Math.floor(random() * 3) }, () => Math.floor(random() * FISH_COLORS.length));
  const site = {
    key,
    pileX,
    pileZ,
    blueprintIndex,
    buildYaw,
    buildOriginX: colonyState.colonyX,
    buildOriginZ: colonyState.colonyZ,
    buildDirectionX: Math.cos(buildDirection),
    buildDirectionZ: Math.sin(buildDirection),
    buildGeneration: 0,
    buildSlots: makeBuildSlots(colonyState.colonyX, colonyState.colonyZ, buildYaw, blueprintIndex),
    completedAt: null,
    mesh: makeIcePool(pileX + Math.cos(angle) * 10, pileZ + Math.sin(angle) * 10, 9, random, true),
    pool: makeIcePool(poolX, poolZ, 7, random),
    poolX, poolZ, fishX, fishZ,
    fishPile: makeFishPile(fishX, fishZ, random),
    fishCount: fishColors.length,
    fishColors,
    fishTimer: 40 + random() * 20,
    calveTimer: CALVE_SECONDS
  };
  colonySites.set(key, site);
  if (displayIndex >= 0) {
    const sampleX = colonyState.colonyX - site.buildDirectionX * 36;
    const sampleZ = colonyState.colonyZ - site.buildDirectionZ * 36;
    makeShowcaseStructure(sampleX, sampleZ, displayIndex, random);
  }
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
    state.mesh.scale.set(7.5 * state.size, 7.5 * state.size, 1);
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
    disposeIcePool(site.mesh);
    disposeIcePool(site.pool);
    scene.remove(site.fishPile);
    site.fishPile.children.forEach(fish => fish.material.dispose());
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
  state.chasingDuck = null;
  state.fishStage = null;
  state.carryingFish = false;
  state.nextFish = elapsedTime + 20;
  const dx = state.x - duck.x;
  const dz = state.z - duck.z;
  const distance = Math.hypot(dx, dz) || 1;
  state.targetX = state.x + dx / distance * 15;
  state.targetZ = state.z + dz / distance * 15;
  state.activity = 'fleeing';
  state.duckDisturbedUntil = elapsedTime + 4;
  state.nextDecision = state.duckDisturbedUntil;
}

function distanceToRoute(x, z, fromX, fromZ, toX, toZ) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const lengthSquared = dx * dx + dz * dz;
  const progress = lengthSquared ? THREE.MathUtils.clamp(((x - fromX) * dx + (z - fromZ) * dz) / lengthSquared, 0, 1) : 0;
  return Math.hypot(x - (fromX + progress * dx), z - (fromZ + progress * dz));
}

function choosePlaySpot(site, babies, adults, elapsedTime) {
  const leader = babies[0];
  const previous = site.playSpot;
  const cycle = previous ? previous.cycle + 1 : 0;
  const random = createRandom(worldSeedHash ^ hashSeed(site.key) ^ Math.imul(cycle + 1, 0x9e3779b9));
  let best = null;
  let bestClearance = PLAY_CLEARANCE;
  for (let attempt = 0; attempt < 48; attempt++) {
    const angle = random() * Math.PI * 2;
    const distance = 42 + random() * 18;
    const x = leader.colonyX + Math.cos(angle) * distance;
    const z = leader.colonyZ + Math.sin(angle) * distance;
    if (previous && Math.hypot(x - previous.x, z - previous.z) < 25) continue;
    let clearance = Math.min(
      Math.hypot(x - leader.colonyX, z - leader.colonyZ) - 12,
      Math.hypot(x - site.poolX, z - site.poolZ) - 7,
      Math.hypot(x - site.pileX, z - site.pileZ) - 10,
      distanceToRoute(x, z, site.poolX, site.poolZ, site.fishX, site.fishZ),
      distanceToRoute(x, z, site.pileX, site.pileZ, site.buildOriginX, site.buildOriginZ)
    );
    for (const slot of site.buildSlots) clearance = Math.min(clearance, Math.hypot(x - slot.x, z - slot.z) - BLOCK_SIZE);
    for (const adult of adults) {
      if (adult.playmate?.isBaby && adult.playingUntil > elapsedTime) continue;
      clearance = Math.min(clearance, Math.hypot(x - adult.x, z - adult.z) - 4);
    }
    if (clearance > bestClearance) {
      bestClearance = clearance;
      best = { x, z, cycle, nextChange: elapsedTime + PLAY_SPOT_INTERVAL };
    }
  }
  return best;
}

function updateBabyPlay(state, elapsedTime, babies, site) {
  state.activity = 'playing';
  const leader = babies[0] ?? state;
  const ringIndex = Math.max(0, babies.indexOf(state));
  const ringRadius = 3.5 + (1 - Math.cos((elapsedTime + leader.ringPhase) * Math.PI / 10)) * 2.75;
  const angle = ringIndex / Math.max(1, babies.length) * Math.PI * 2 + elapsedTime * 0.08;
  state.targetX = site.playSpot.x + Math.cos(angle) * ringRadius;
  state.targetZ = site.playSpot.z + Math.sin(angle) * ringRadius;

  if (state.invitedAdult && elapsedTime >= state.invitedAdult.playingUntil) {
    if (state.invitedAdult.playmate === state) state.invitedAdult.playmate = null;
    state.invitedAdult = null;
  }
  if (ringIndex === 0 && elapsedTime >= state.nextAdultPlay) {
    state.nextAdultPlay = elapsedTime + 14 + Math.random() * 20;
    if (Math.random() < 0.16) {
      const adults = activeActors.filter(actor => !actor.isBaby && actor.key === state.key && !actor.fishStage && !actor.chasingDuck && !actor.playmate);
      const adult = adults.find(actor => Math.hypot(actor.x - site.playSpot.x, actor.z - site.playSpot.z) < 24);
      if (adult) {
        state.invitedAdult = adult;
        adult.playmate = state;
        adult.playingUntil = elapsedTime + 3.5;
      }
    }
  }
}

// A block that popped onto its tower joins it; any other pop is left to the physics.
function finishHaul(state) {
  const block = state.carry;
  const slot = state.slot;
  if (slot && block.placedSlot === slot) slot.block = block;
  releaseHaul(state);
  state.nextDecision = 0;
}

function nearestFreePileBlock(site, x, z) {
  let best = null;
  let bestDistance = Infinity;
  for (const block of iceBlocks) {
    if (block.site !== site || block.placedSlot || block.parent || block.children.length || block.buildOwner || block.userDragging || block.collapsing || block.releasing || performance.now() < (block.releaseLockUntil ?? 0)) continue;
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

function pickHaulTarget(site) {
  return site.buildSlots.find(slot => !slot.block && !slot.claimedBy && (!slot.parent || (slot.parent.block && !slot.parent.block.collapsing))) ?? null;
}

function updateSites(delta) {
  for (const site of colonySites.values()) {
    for (const slot of site.buildSlots) {
      if (slot.block && slot.block.placedSlot !== slot) slot.block = null;
    }
    if (!activeCells.has(site.key)) continue;
    if (site.buildSlots.every(slot => slot.block && slot.block.placedSlot === slot)) {
      if (site.completedAt === null) site.completedAt = performance.now();
      if (performance.now() - site.completedAt >= 6000) {
        site.blueprintIndex = (site.blueprintIndex + 1) % BUILD_BLUEPRINTS.length;
        site.buildGeneration++;
        site.buildOriginX += site.buildDirectionX * 30;
        site.buildOriginZ += site.buildDirectionZ * 30;
        site.buildSlots = makeBuildSlots(site.buildOriginX, site.buildOriginZ, site.buildYaw, site.blueprintIndex);
        site.completedAt = null;
      }
    } else {
      site.completedAt = null;
    }
    site.fishPile.children.forEach((fish, index) => {
      fish.visible = index < site.fishCount;
      if (fish.visible) fish.material.color.set(FISH_COLORS[site.fishColors[index]]);
    });
    site.fishTimer -= delta;
    if (site.fishTimer <= 0) {
      if (site.fishColors.length) site.fishColors.shift();
      site.fishCount = site.fishColors.length;
      site.fishTimer = 40 + Math.random() * 20;
    }
    site.calveTimer -= delta;
    if (site.calveTimer > 0) continue;
    site.calveTimer = CALVE_SECONDS;
    if (countPileBlocks(site) < PILE_TARGET) calveBlock(site, Math.random);
  }
}

function updateFishing(state, site, elapsedTime) {
  if (!state.isBaby && !state.fishStage && site.fishCount < FISH_PILE_CAPACITY && state.index % 2 === 0 && elapsedTime >= state.nextFish) {
    releaseHaul(state);
    state.fishStage = 'outbound';
    state.carryingFish = false;
    state.fishColor = null;
  }
  if (!state.fishStage) return false;
  state.activity = 'fishing';
  if (state.fishStage === 'outbound') {
    state.targetX = site.poolX;
    state.targetZ = site.poolZ;
    if (Math.hypot(state.x - site.poolX, state.z - site.poolZ) < 1) {
      state.fishStage = 'diving';
      state.diveStarted = elapsedTime;
      state.diveUntil = elapsedTime + 2.6;
      const cameraRight = camera.matrixWorld.elements;
      const facingRight = Math.sin(state.heading) * cameraRight[0] + Math.cos(state.heading) * cameraRight[2] >= 0;
      state.diveRotationDirection = facingRight ? -1 : 1;
    }
  } else if (state.fishStage === 'diving') {
    if (elapsedTime >= state.diveUntil) {
      state.fishStage = 'emerging';
      state.emergeStarted = elapsedTime;
      state.emergeUntil = elapsedTime + 0.9;
      state.carryingFish = true;
      state.fishColor = Math.floor(Math.random() * FISH_COLORS.length);
    }
  } else if (state.fishStage === 'emerging') {
    if (elapsedTime >= state.emergeUntil) state.fishStage = 'returning';
  } else if (state.fishStage === 'returning') {
    state.targetX = site.fishX;
    state.targetZ = site.fishZ;
    if (Math.hypot(state.x - site.fishX, state.z - site.fishZ) < 2) {
      if (site.fishColors.length < FISH_PILE_CAPACITY) site.fishColors.push(state.fishColor);
      site.fishCount = site.fishColors.length;
      state.carryingFish = false;
      state.fishColor = null;
      state.fishStage = null;
      state.nextFish = elapsedTime + 8 + Math.random() * 12;
    }
  }
  return true;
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

  if (slot.parent && (!slot.parent.block || slot.parent.block.collapsing)) {
    releaseHaul(state);
    state.nextDecision = 0;
    return;
  }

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
    if (slot.parent) {
      const parentNode = slot.parent.grid;
      stapleBlock(
        block,
        slot.parent.block,
        (slot.grid.x - parentNode.x) * BLOCK_SIZE,
        (slot.grid.z - parentNode.z) * BLOCK_SIZE,
        true,
        (slot.grid.y - parentNode.y) * BLOCK_SIZE,
        false
      );
    } else {
      anchorBlock(block, site.buildYaw);
    }
    block.placedSlot = slot;
    slot.block = block;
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

  const babiesByColony = new Map();
  const adults = [];
  for (const state of activeActors) {
    if (!state.isBaby) {
      adults.push(state);
      continue;
    }
    if (!babiesByColony.has(state.key)) babiesByColony.set(state.key, []);
    babiesByColony.get(state.key).push(state);
  }
  for (const [key, babies] of babiesByColony) {
    const site = colonySites.get(key);
    if (!site) continue;
    const spot = site.playSpot;
    const constructionNearby = spot && site.buildSlots.some(slot => Math.hypot(spot.x - slot.x, spot.z - slot.z) < PLAY_CLEARANCE + BLOCK_SIZE);
    if ((!spot && elapsedTime >= (site.nextPlaySpotAttempt ?? 0)) || (spot && (elapsedTime >= spot.nextChange || constructionNearby))) {
      site.playSpot = choosePlaySpot(site, babies, adults, elapsedTime) ?? (constructionNearby ? null : spot);
      site.nextPlaySpotAttempt = elapsedTime + 5;
      if (site.playSpot && site.playSpot === spot) site.playSpot.nextChange = elapsedTime + 2;
    }
  }

  for (const state of activeActors) {
    if (!state.mesh) continue;

    const chasingDuck = state.chasingDuck && elapsedTime < state.chaseUntil ? state.chasingDuck : null;
    if (state.chasingDuck && !chasingDuck) state.chasingDuck = null;
    const playmate = !state.isBaby && state.playingUntil > elapsedTime && state.playmate?.isBaby ? state.playmate : null;
    const fishing = !state.isBaby && !playmate && !chasingDuck && !(elapsedTime < state.duckDisturbedUntil) && colonySites.has(state.key) && updateFishing(state, colonySites.get(state.key), elapsedTime);
    if (elapsedTime < state.duckDisturbedUntil) {
      state.activity = 'fleeing';
    } else if (chasingDuck) {
      releaseHaul(state);
      state.activity = 'chasing';
      state.targetX = chasingDuck.x;
      state.targetZ = chasingDuck.z;
    } else if (playmate) {
      releaseHaul(state);
      state.activity = 'playing';
      const angle = elapsedTime * 1.4 + state.phase + Math.PI;
      state.targetX = playmate.x + Math.cos(angle) * 3.2;
      state.targetZ = playmate.z + Math.sin(angle) * 3.2;
    } else if (state.isBaby) {
      const site = colonySites.get(state.key);
      if (site?.playSpot) updateBabyPlay(state, elapsedTime, babiesByColony.get(state.key) ?? [], site);
      else {
        state.activity = 'resting';
        state.targetX = state.x;
        state.targetZ = state.z;
      }
    } else if (!fishing && state.role === 'worker' && colonySites.has(state.key)) {
      updateHaul(state, elapsedTime);
    } else if (!fishing && elapsedTime >= state.nextDecision) {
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
    const inWaterAnimation = state.fishStage === 'diving' || state.fishStage === 'emerging';
    const moving = distance > 0.05 && state.activity !== 'resting' && !inWaterAnimation;
    if (moving) {
      const speed = chasingDuck ? 3.4 : state.carry ? HAUL_SPEED : state.fishStage ? 2 : state.speed;
      const movement = speed * delta;
      state.x += (deltaX / distance) * Math.min(movement, distance);
      state.z += (deltaZ / distance) * Math.min(movement, distance);
      state.heading = Math.atan2(deltaX, deltaZ);
    }

    if (elapsedTime >= state.nextSlopeCheck) {
      const sampleDistance = 2;
      state.slopeGradientX = (heightAt(state.x + sampleDistance, state.z) - heightAt(state.x - sampleDistance, state.z)) / (sampleDistance * 2);
      state.slopeGradientZ = (heightAt(state.x, state.z + sampleDistance) - heightAt(state.x, state.z - sampleDistance)) / (sampleDistance * 2);
      state.nextSlopeCheck = elapsedTime + 0.2;
    }
    const slopeStrength = Math.hypot(state.slopeGradientX, state.slopeGradientZ);
    if (slopeStrength > 0.08) {
      state.slideVelocityX -= state.slopeGradientX * 4.5 * delta;
      state.slideVelocityZ -= state.slopeGradientZ * 4.5 * delta;
      const slideSpeed = Math.hypot(state.slideVelocityX, state.slideVelocityZ);
      const slideLimit = Math.min(2.2, (slopeStrength - 0.08) * 14);
      if (slideSpeed > slideLimit && slideSpeed > 0) {
        state.slideVelocityX *= slideLimit / slideSpeed;
        state.slideVelocityZ *= slideLimit / slideSpeed;
      }
    } else {
      state.slideVelocityX *= Math.exp(-3 * delta);
      state.slideVelocityZ *= Math.exp(-3 * delta);
    }
    state.x += state.slideVelocityX * delta;
    state.z += state.slideVelocityZ * delta;

    if (!state.isBaby && !playmate) {
      for (const [key] of babiesByColony) {
        const spot = colonySites.get(key)?.playSpot;
        if (!spot) continue;
        const dx = state.x - spot.x;
        const dz = state.z - spot.z;
        const distanceSquared = dx * dx + dz * dz;
        if (distanceSquared >= PLAY_CLEARANCE * PLAY_CLEARANCE) continue;
        const distance = Math.sqrt(distanceSquared);
        const directionX = distance > 0.01 ? dx / distance : 1;
        const directionZ = distance > 0.01 ? dz / distance : 0;
        state.x = spot.x + directionX * PLAY_CLEARANCE;
        state.z = spot.z + directionZ * PLAY_CLEARANCE;
      }
    }

    const cameraRight = camera.matrixWorld.elements;
    const facingRight = Math.sin(state.heading) * cameraRight[0] + Math.cos(state.heading) * cameraRight[2] >= 0;
    const frame = moving ? Math.floor(elapsedTime * 6 + state.phase) % 4 : 0;
    const texture = state.mesh.material.map;
    texture.repeat.x = facingRight ? 0.25 : -0.25;
    texture.offset.x = (frame + (facingRight ? 0 : 1)) * 0.25;

    state.mesh.position.x = state.x;
    state.mesh.position.z = state.z;
    let diveOffset = 0;
    let diveRotation = 0;
    let visible = Boolean(penguinTexture.image);
    if (state.fishStage === 'diving') {
      const progress = THREE.MathUtils.clamp((elapsedTime - state.diveStarted) / 0.9, 0, 1);
      const hopProgress = THREE.MathUtils.clamp(progress / 0.25, 0, 1);
      const sinkProgress = THREE.MathUtils.clamp((progress - 0.18) / 0.7, 0, 1);
      const turnProgress = THREE.MathUtils.clamp((progress - 0.08) / 0.55, 0, 1);
      const easedSink = sinkProgress * sinkProgress * (3 - 2 * sinkProgress);
      const easedTurn = turnProgress * turnProgress * (3 - 2 * turnProgress);
      const hop = Math.sin(hopProgress * Math.PI) * 0.9 * state.size;
      diveOffset = hop - 4.6 * state.size * easedSink;
      diveRotation = state.diveRotationDirection * Math.PI / 2 * easedTurn;
      if (progress > 0.82) visible = false;
    } else if (state.fishStage === 'emerging') {
      const progress = THREE.MathUtils.clamp((elapsedTime - state.emergeStarted) / 0.9, 0, 1);
      const rise = 1 - Math.pow(1 - progress, 3);
      const hop = 0.48 * state.size * Math.pow(Math.sin(Math.PI * progress), 2);
      const shake = Math.sin(progress * Math.PI * 8) * 0.12 * Math.sin(Math.PI * progress);
      diveOffset = -4.6 * state.size * (1 - rise) + hop;
      diveRotation = shake;
    }
    const playWiggle = state.activity === 'playing' ? Math.sin(elapsedTime * 7 + state.phase) * 0.12 : 0;
    const playHop = state.activity === 'playing' ? Math.abs(Math.sin(elapsedTime * 5 + state.phase)) * 0.45 : 0;
    state.mesh.material.rotation = diveRotation + playWiggle;
    state.mesh.position.y = heightAt(state.x, state.z) + 5.2 * state.size + diveOffset + playHop + (state.activity === 'resting' ? 0 : Math.sin(elapsedTime * 2 + state.phase) * 0.35);
    state.mesh.visible = visible;
    const carriedFish = state.mesh.children[0];
    carriedFish.visible = state.carryingFish && state.fishStage !== 'diving';
    if (state.fishColor !== null && state.fishColor !== undefined) carriedFish.material.color.set(FISH_COLORS[state.fishColor]);
  }
  updatePenguinSounds(elapsedTime, activeActors);
  updateDucks(elapsedTime, delta, cameraX, cameraZ, activeActors, disruptPenguin, [...colonySites.values()].filter(site => activeCells.has(site.key)));
}

