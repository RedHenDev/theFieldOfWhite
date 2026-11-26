import * as THREE from 'three';
import { camera, scene } from '../core/scene.js';
import { heightAt } from '../world/terrain.js';
import { createRandom, hashSeed } from '../utils/random.js';
import { iceBlocks, toppleTower, tossLooseBlock } from './iceBlocks.js';
import { FISH_COLORS, makeFishSprite } from './fish.js';
import { updateDuckSound } from '../audio/sounds.js';
import duckWalkUrl from '../assets/ducky.png';

const GROUP_SIZES = [2, 2, 2, 6, 2, 6, 6];
const DUCK_SPEED = 5;
const DUCK_DASH_SPEED = 10.5;
const DUCK_BURST_SPEED = 13.5;
const DUCK_SPACING = 5;
const SUSPEND_DISTANCE = 650;
const RESUME_DISTANCE = 500;
const TOWER_CONTACT_DISTANCE = 5;
const FISH_RAID_THRESHOLD = 4;
const PURSUIT_RADIUS = 70;
const ESCAPE_DISTANCE = 75;
const pool = [];
const projected = new THREE.Vector3();
const duckTexture = new THREE.TextureLoader().load(duckWalkUrl, texture => {
  for (const duck of pool) {
    duck.mesh.material.map.image = texture.image;
    duck.mesh.material.map.needsUpdate = true;
    duck.mesh.visible = duck.active;
  }
});
duckTexture.colorSpace = THREE.SRGBColorSpace;
duckTexture.magFilter = THREE.NearestFilter;
duckTexture.minFilter = THREE.NearestFilter;

let groups = [];
let random = Math.random;

function acquireDuck() {
  const duck = pool.find(item => !item.assigned);
  if (duck) {
    duck.assigned = true;
    return duck;
  }
  const texture = duckTexture.clone();
  texture.repeat.set(1 / 6, 1 / 4);
  texture.offset.y = 0.5;
  const mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  mesh.scale.set(7.5, 7.5, 1);
  mesh.visible = false;
  mesh.userData.actorType = 'duck';
  const stolenFishSprites = Array.from({ length: 5 }, (_, index) => {
    const fish = makeFishSprite(index % FISH_COLORS.length);
    fish.scale.set(0.7, 0.28, 1);
    fish.position.set(-0.2 + index * 0.1, -0.36 - (index % 2) * 0.08, 0.04);
    fish.visible = false;
    mesh.add(fish);
    return fish;
  });
  scene.add(mesh);
  const created = { mesh, assigned: true, active: false, x: 0, z: 0, heading: 0, stolenFishSprites };
  pool.push(created);
  return created;
}

export function resetDucks(seed) {
  for (const duck of pool) {
    duck.assigned = false;
    duck.active = false;
    duck.mesh.visible = false;
    duck.stolenFishSprites?.forEach(fish => { fish.visible = false; });
  }
  random = createRandom(hashSeed(seed) ^ 0xD0C5);
  groups = GROUP_SIZES.map(size => ({
    ducks: Array.from({ length: size }, acquireDuck),
    initialized: false,
    active: false,
    nextDecision: 0,
    nextDisruption: 0,
    targetX: 0,
    targetZ: 0,
    raidStage: null,
    raidColors: [],
    pursuers: [],
    nextBlockToss: 1 + random() * 2,
    nextDashAt: 3 + random() * 5,
    dashUntil: 0
  }));
}

function outsideView(x, z) {
  projected.set(x, heightAt(x, z) + 4, z).project(camera);
  return projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1.25 || Math.abs(projected.y) > 1.25;
}

function spawnGroup(group, cameraX, cameraZ) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const angle = random() * Math.PI * 2;
    const distance = 100 + random() * 160;
    const x = cameraX + Math.cos(angle) * distance;
    const z = cameraZ + Math.sin(angle) * distance;
    const heading = Math.atan2(cameraX - x, cameraZ - z);
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);
    if (!group.ducks.every((duck, index) => outsideView(x - dirX * index * DUCK_SPACING, z - dirZ * index * DUCK_SPACING))) continue;
    group.ducks.forEach((duck, index) => {
      duck.x = x - dirX * index * DUCK_SPACING;
      duck.z = z - dirZ * index * DUCK_SPACING;
      duck.heading = heading;
    });
    group.initialized = true;
    group.active = true;
    return;
  }
}

function chooseTarget(group, penguins, cameraX, cameraZ, sites, elapsedTime) {
  const leader = group.ducks[0];
  let fishTarget = null;
  let best = Infinity;
  for (const site of sites) {
    if (elapsedTime < group.nextDisruption || site.fishCount < FISH_RAID_THRESHOLD) continue;
    const distance = Math.hypot(site.fishX - leader.x, site.fishZ - leader.z);
    if (distance < best) {
      best = distance;
      fishTarget = site;
    }
  }
  if (fishTarget && best < 170) {
    group.targetX = fishTarget.fishX;
    group.targetZ = fishTarget.fishZ;
    return;
  }

  let nearestPenguin = null;
  best = Infinity;
  for (const penguin of penguins) {
    if (penguin.fishStage === 'diving') continue;
    const distance = Math.hypot(penguin.x - leader.x, penguin.z - leader.z);
    const score = distance - (penguin.carry ? 35 : 0) - (penguin.isBaby ? 0 : 12);
    if (score < best) {
      best = score;
      nearestPenguin = penguin;
    }
  }

  if (nearestPenguin) {
    const dx = nearestPenguin.x - leader.x;
    const dz = nearestPenguin.z - leader.z;
    const distance = Math.hypot(dx, dz) || 1;
    const passDistance = 32;
    const sideOffset = (random() - 0.5) * 8;
    group.targetX = nearestPenguin.x + dx / distance * passDistance - dz / distance * sideOffset;
    group.targetZ = nearestPenguin.z + dz / distance * passDistance + dx / distance * sideOffset;
    return;
  }

  const angle = random() * Math.PI * 2;
  const distance = 90 + random() * 70;
  group.targetX = leader.x + Math.cos(angle) * distance;
  group.targetZ = leader.z + Math.sin(angle) * distance;
}

function moveDuck(duck, targetX, targetZ, delta, speed) {
  const dx = targetX - duck.x;
  const dz = targetZ - duck.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.1) return false;
  const step = Math.min(distance, speed * delta);
  duck.x += dx / distance * step;
  duck.z += dz / distance * step;
  duck.heading = Math.atan2(dx, dz);
  return true;
}

function drawDuck(duck, moving, elapsedTime) {
  const cameraRight = camera.matrixWorld.elements;
  const facingRight = Math.sin(duck.heading) * cameraRight[0] + Math.cos(duck.heading) * cameraRight[2] >= 0;
  const frame = moving ? Math.floor(elapsedTime * 8) % 6 : 0;
  const texture = duck.mesh.material.map;
  texture.repeat.x = (facingRight ? 1 : -1) / 6;
  texture.offset.x = (frame + (facingRight ? 0 : 1)) / 6;
  duck.mesh.position.set(duck.x, heightAt(duck.x, duck.z) + 4, duck.z);
  duck.active = true;
  duck.mesh.visible = Boolean(duckTexture.image);
}

function tossNearbyBlock(group, elapsedTime) {
  if (elapsedTime < group.nextBlockToss) return;
  group.nextBlockToss = elapsedTime + 1.2 + random() * 1.3;

  const duck = group.ducks[0];
  let nearestBlock = null;
  let nearestDistance = 8;
  for (const block of iceBlocks) {
    if (block.parent || block.children.length || block.placedSlot || block.buildOwner || block.userDragging || block.releasing || block.collapsing) continue;
    if (performance.now() < (block.duckTossedUntil ?? 0)) continue;
    const dx = block.body.position.x - duck.x;
    const dz = block.body.position.z - duck.z;
    const distance = Math.hypot(dx, dz);
    if (distance < nearestDistance) {
      nearestBlock = block;
      nearestDistance = distance;
    }
  }
  if (!nearestBlock) return;

  const dx = nearestBlock.body.position.x - duck.x;
  const dz = nearestBlock.body.position.z - duck.z;
  const distance = Math.hypot(dx, dz) || 1;
  tossLooseBlock(nearestBlock, { x: dx / distance, z: dz / distance }, 26);
}

function finishRaid(group, elapsedTime) {
  const leader = group.ducks[0];
  leader.stolenFishSprites.forEach(fish => { fish.visible = false; });
  for (const penguin of group.pursuers) {
    if (penguin.chasingDuck === leader) {
      penguin.chasingDuck = null;
      penguin.chaseUntil = 0;
      penguin.nextDecision = elapsedTime;
    }
  }
  group.raidStage = null;
  group.raidColors = [];
  group.pursuers = [];
  group.nextDecision = elapsedTime;
}

function startRaid(group, site, elapsedTime, penguins) {
  const leader = group.ducks[0];
  const stolenCount = Math.min(site.fishCount, 3 + Math.floor(random() * 3));
  group.raidColors = site.fishColors.splice(-stolenCount, stolenCount);
  site.fishCount = site.fishColors.length;
  group.raidStage = 'escape';
  group.raidOrigin = { x: leader.x, z: leader.z };
  group.raidEndsAt = elapsedTime + 18;

  let nearest = null;
  let nearestDistance = Infinity;
  for (const penguin of penguins) {
    const distance = Math.hypot(penguin.x - leader.x, penguin.z - leader.z);
    if (distance < nearestDistance) {
      nearest = penguin;
      nearestDistance = distance;
    }
  }
  let escapeX = leader.x - site.fishX;
  let escapeZ = leader.z - site.fishZ;
  if (nearest) {
    escapeX = leader.x - nearest.x;
    escapeZ = leader.z - nearest.z;
  }
  const escapeLength = Math.hypot(escapeX, escapeZ) || 1;
  group.targetX = leader.x + escapeX / escapeLength * 100;
  group.targetZ = leader.z + escapeZ / escapeLength * 100;
  group.nextDisruption = group.raidEndsAt;

  const pursuers = penguins
    .filter(penguin => !penguin.isBaby && !penguin.fishStage && !penguin.carryingFish && Math.hypot(penguin.x - site.fishX, penguin.z - site.fishZ) < PURSUIT_RADIUS)
    .sort((a, b) => Math.hypot(a.x - site.fishX, a.z - site.fishZ) - Math.hypot(b.x - site.fishX, b.z - site.fishZ))
    .slice(0, 3);
  group.pursuers = pursuers;
  for (const penguin of pursuers) {
    penguin.chasingDuck = leader;
    penguin.chaseUntil = group.raidEndsAt;
  }

  leader.stolenFishSprites.forEach((fish, index) => {
    if (index < group.raidColors.length) fish.material.color.set(FISH_COLORS[group.raidColors[index]]);
    fish.visible = index < group.raidColors.length;
  });
}

export function updateDucks(elapsedTime, delta, cameraX, cameraZ, penguins, disruptPenguin, sites) {
  camera.updateMatrixWorld();
  let nearestDuck = null;
  let nearestDuckDistance = Infinity;
  for (const group of groups) {
    if (!group.initialized) spawnGroup(group, cameraX, cameraZ);
    if (!group.initialized) continue;
    const leader = group.ducks[0];
    const cameraDistance = Math.hypot(leader.x - cameraX, leader.z - cameraZ);
    if (group.active && cameraDistance > SUSPEND_DISTANCE && group.ducks.every(duck => outsideView(duck.x, duck.z))) {
      group.active = false;
      for (const duck of group.ducks) {
        duck.active = false;
        duck.mesh.visible = false;
      }
    }
    if (!group.active && cameraDistance < RESUME_DISTANCE && group.ducks.every(duck => outsideView(duck.x, duck.z))) group.active = true;
    if (!group.active) continue;

    if (cameraDistance < nearestDuckDistance) {
      nearestDuck = leader;
      nearestDuckDistance = cameraDistance;
    }

    if (group.raidStage === 'escape') {
      const escaped = Math.hypot(leader.x - group.raidOrigin.x, leader.z - group.raidOrigin.z) >= ESCAPE_DISTANCE;
      if (escaped || elapsedTime >= group.raidEndsAt) finishRaid(group, elapsedTime);
    }

    if (group.raidStage !== 'escape' && elapsedTime >= group.nextDashAt) {
      group.dashUntil = elapsedTime + 0.8 + random() * 1.4;
      group.nextDashAt = group.dashUntil + 1.5 + random() * 3;
    }

    const targetDistance = Math.hypot(group.targetX - leader.x, group.targetZ - leader.z);
    if (group.raidStage !== 'escape' && (elapsedTime >= group.nextDecision || targetDistance < 14)) {
      chooseTarget(group, penguins, cameraX, cameraZ, sites, elapsedTime);
      group.nextDecision = elapsedTime + 5 + random() * 2;
    }
    for (let index = 0; index < group.ducks.length; index++) {
      const duck = group.ducks[index];
      const previous = group.ducks[index - 1];
      const targetX = previous ? previous.x - Math.sin(previous.heading) * DUCK_SPACING : group.targetX;
      const targetZ = previous ? previous.z - Math.cos(previous.heading) * DUCK_SPACING : group.targetZ;
      const speed = group.raidStage === 'escape'
        ? DUCK_BURST_SPEED
        : elapsedTime < group.dashUntil ? DUCK_DASH_SPEED : DUCK_SPEED;
      drawDuck(duck, moveDuck(duck, targetX, targetZ, delta, speed), elapsedTime);
      for (const block of iceBlocks) {
        if (block.parent || !block.children.length || block.collapsing) continue;
        const dx = block.body.position.x - duck.x;
        const dz = block.body.position.z - duck.z;
        const distance = Math.hypot(dx, dz);
        if (distance > TOWER_CONTACT_DISTANCE) continue;
        const direction = distance > 0.01 ? { x: dx / distance, z: dz / distance } : { x: Math.sin(duck.heading), z: Math.cos(duck.heading) };
        toppleTower(block, direction, 8.5);
      }
    }

    tossNearbyBlock(group, elapsedTime);

    if (elapsedTime < group.nextDisruption) continue;
    const fishSite = group.raidStage === 'escape' ? null : sites.find(site => site.fishCount >= FISH_RAID_THRESHOLD && Math.hypot(leader.x - site.fishX, leader.z - site.fishZ) < 6);
    if (fishSite) {
      startRaid(group, fishSite, elapsedTime, penguins);
      continue;
    }
    for (const penguin of penguins) {
      if (penguin.fishStage === 'diving') continue;
      const duck = group.ducks.find(item => Math.hypot(item.x - penguin.x, item.z - penguin.z) < 7);
      if (!duck) continue;
      disruptPenguin(penguin, duck, elapsedTime);
      group.nextDisruption = elapsedTime + 3;
      break;
    }
  }
  if (nearestDuck) updateDuckSound(elapsedTime, nearestDuck.x, nearestDuck.z);
}