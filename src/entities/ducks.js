import * as THREE from 'three';
import { camera, scene } from '../core/scene.js';
import { heightAt } from '../world/terrain.js';
import { createRandom, hashSeed } from '../utils/random.js';
import { iceBlocks, tossLooseBlock } from './iceBlocks.js';
import { FISH_COLORS, makeFishSprite } from './fish.js';
import { updateDuckSound } from '../audio/sounds.js';
import duckWalkUrl from '../assets/ducky.png';
import { completeExploration, getExplorationState } from '../world/explorationWorld.js';
import { COLONY_VISIT_RADIUS, ColonyVisits, allDucksOutside, avoidColony, colonyDistance } from './colonyVisits.js';
import { findRelocationCandidate } from './duckNavigation.js';

const GROUP_SIZES = [2, 2, 2, 6, 2, 6, 6];
const DUCK_SPEED = 5;
const DUCK_DASH_SPEED = 10.5;
const DUCK_BURST_SPEED = 13.5;
const DUCK_SPACING = 5;
const SUSPEND_DISTANCE = 650;
const RESUME_DISTANCE = 500;
const BLOCK_CONTACT_DISTANCE = 6.5;
const FISH_RAID_THRESHOLD = 4;
const PURSUIT_RADIUS = 70;
const ESCAPE_DISTANCE = 75;
const COLONY_VISIT_SECONDS = 24;
const COLONY_RETURN_DELAY = 20;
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
let colonyVisits = new ColonyVisits();
let nextNearbyArrival = 0;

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
    duck.returnedHome = false;
    duck.homeArrival = null;
    duck.mesh.material.opacity = 1;
    duck.mesh.visible = false;
    duck.stolenFishSprites?.forEach(fish => { fish.visible = false; });
  }
  random = createRandom(hashSeed(seed) ^ 0xD0C5);
  colonyVisits = new ColonyVisits();
  nextNearbyArrival = 0;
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
    colonyKey: null,
    colonyVisitStarted: null,
    colonyAssignedAt: null,
    colonyDeparting: false,
    lastColonyKey: null,
    nextColonyAt: 0,
    nextDashAt: 3 + random() * 5,
    dashUntil: 0
  }));
}

function outsideView(x, z) {
  projected.set(x, heightAt(x, z) + 4, z).project(camera);
  return projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1.25 || Math.abs(projected.y) > 1.25;
}

function spawnGroup(group, cameraX, cameraZ, sites = []) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const angle = random() * Math.PI * 2;
    const distance = 100 + random() * 160;
    const x = cameraX + Math.cos(angle) * distance;
    const z = cameraZ + Math.sin(angle) * distance;
    const heading = Math.atan2(cameraX - x, cameraZ - z);
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);
    if (!group.ducks.every((duck, index) => outsideView(x - dirX * index * DUCK_SPACING, z - dirZ * index * DUCK_SPACING))) continue;
    if (group.ducks.some((duck, index) => sites.some(site => colonyDistance(site, x - dirX * index * DUCK_SPACING, z - dirZ * index * DUCK_SPACING) < COLONY_VISIT_RADIUS))) continue;
    group.ducks.forEach((duck, index) => {
      duck.x = x - dirX * index * DUCK_SPACING;
      duck.z = z - dirZ * index * DUCK_SPACING;
      duck.heading = heading;
    });
    group.initialized = true;
    group.active = true;
    return true;
  }
  return false;
}

function canVisitColony(group, site, elapsedTime) {
  const owner = colonyVisits.owner(site.key);
  if (owner && owner !== group) return false;
  if (group.colonyKey && group.colonyKey !== site.key) return false;
  return group.colonyKey === site.key || group.lastColonyKey !== site.key || elapsedTime >= group.nextColonyAt;
}

function claimColony(group, site, elapsedTime) {
  if (!canVisitColony(group, site, elapsedTime) || !colonyVisits.claim(group, site.key)) return false;
  if (group.colonyAssignedAt === null) group.colonyAssignedAt = elapsedTime;
  return true;
}

function departColony(group, site) {
  const leader = group.ducks[0];
  const dx = leader.x - site.fishX;
  const dz = leader.z - site.fishZ;
  const distance = Math.hypot(dx, dz);
  const directionX = distance > 0.01 ? dx / distance : Math.sin(leader.heading);
  const directionZ = distance > 0.01 ? dz / distance : Math.cos(leader.heading);
  group.colonyDeparting = true;
  group.targetX = site.fishX + directionX * (COLONY_VISIT_RADIUS + 80);
  group.targetZ = site.fishZ + directionZ * (COLONY_VISIT_RADIUS + 80);
}

function chooseTarget(group, penguins, cameraX, cameraZ, sites, elapsedTime) {
  const leader = group.ducks[0];
  let fishTarget = null;
  let best = Infinity;
  for (const site of sites) {
    if (elapsedTime < group.nextDisruption || site.fishCount < FISH_RAID_THRESHOLD || !canVisitColony(group, site, elapsedTime)) continue;
    if (Math.hypot(site.fishX - cameraX, site.fishZ - cameraZ) > 260) continue;
    const distance = Math.hypot(site.fishX - leader.x, site.fishZ - leader.z);
    if (distance < best) {
      best = distance;
      fishTarget = site;
    }
  }
  if (fishTarget && best < 170 && claimColony(group, fishTarget, elapsedTime)) {
    group.targetX = fishTarget.fishX;
    group.targetZ = fishTarget.fishZ;
    return;
  }

  let nearestPenguin = null;
  let penguinSite = null;
  best = Infinity;
  for (const penguin of penguins) {
    if (penguin.fishStage === 'diving') continue;
    if (Math.hypot(penguin.x - cameraX, penguin.z - cameraZ) > 260) continue;
    const site = sites.find(candidate => candidate.key === penguin.key)
      ?? sites.find(candidate => colonyDistance(candidate, penguin.x, penguin.z) < COLONY_VISIT_RADIUS);
    if ((site && !canVisitColony(group, site, elapsedTime)) || (group.colonyKey && site?.key !== group.colonyKey)) continue;
    const distance = Math.hypot(penguin.x - leader.x, penguin.z - leader.z);
    const score = distance - (penguin.carry ? 35 : 0) - (penguin.isBaby ? 0 : 12);
    if (score < best) {
      best = score;
      nearestPenguin = penguin;
      penguinSite = site;
    }
  }

  if (nearestPenguin && (!penguinSite || claimColony(group, penguinSite, elapsedTime))) {
    const dx = nearestPenguin.x - leader.x;
    const dz = nearestPenguin.z - leader.z;
    const distance = Math.hypot(dx, dz) || 1;
    const passDistance = 32;
    const sideOffset = (random() - 0.5) * 8;
    group.targetX = nearestPenguin.x + dx / distance * passDistance - dz / distance * sideOffset;
    group.targetZ = nearestPenguin.z + dz / distance * passDistance + dx / distance * sideOffset;
    return;
  }

  const assignedSite = sites.find(site => site.key === group.colonyKey);
  if (assignedSite) {
    group.targetX = assignedSite.fishX;
    group.targetZ = assignedSite.fishZ;
    return;
  }

  const angle = random() * Math.PI * 2;
  const distance = 20 + random() * 35;
  group.targetX = cameraX + Math.cos(angle) * distance;
  group.targetZ = cameraZ + Math.sin(angle) * distance;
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

function avoidOccupiedColonies(group, duck, startX, startZ, sites, elapsedTime) {
  for (const site of sites) {
    if (colonyDistance(site, duck.x, duck.z) >= COLONY_VISIT_RADIUS) continue;
    const owner = colonyVisits.owner(site.key);
    if (owner === group || (!owner && !group.colonyDeparting && claimColony(group, site, elapsedTime))) {
      if (group.colonyVisitStarted === null) group.colonyVisitStarted = elapsedTime;
      continue;
    }
    const position = avoidColony(site, startX, startZ, duck.x, duck.z, duck.heading);
    duck.x = position.x;
    duck.z = position.z;
    if (Math.hypot(duck.x - startX, duck.z - startZ) > 0.001) duck.heading = Math.atan2(duck.x - startX, duck.z - startZ);
  }
}

function insideOtherColony(group, duck, sites) {
  return sites.some(site => {
    const owner = colonyVisits.owner(site.key);
    return owner && owner !== group && colonyDistance(site, duck.x, duck.z) < COLONY_VISIT_RADIUS;
  });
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
  if (Math.hypot(escapeX, escapeZ) < 0.01) {
    escapeX = Math.sin(leader.heading);
    escapeZ = Math.cos(leader.heading);
  }
  const escapeLength = Math.hypot(escapeX, escapeZ) || 1;
  group.targetX = leader.x + escapeX / escapeLength * 100;
  group.targetZ = leader.z + escapeZ / escapeLength * 100;
  const targetDistance = colonyDistance(site, group.targetX, group.targetZ);
  if (targetDistance < COLONY_VISIT_RADIUS + 40) {
    group.targetX = site.fishX + escapeX / escapeLength * (COLONY_VISIT_RADIUS + 80);
    group.targetZ = site.fishZ + escapeZ / escapeLength * (COLONY_VISIT_RADIUS + 80);
  }
  group.colonyDeparting = true;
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
  const exploration = getExplorationState();
  if (exploration?.temple) {
    if (exploration.completed) {
      for (const group of groups) for (const duck of group.ducks) { duck.active = false; duck.mesh.visible = false; }
      return;
    }
    for (const group of groups) {
      if (group.raidStage) finishRaid(group, elapsedTime);
      if (!group.initialized) spawnGroup(group, cameraX, cameraZ);
      if (!group.initialized) continue;
      group.active = true;
      for (const duck of group.ducks) {
        if (duck.returnedHome) continue;
        if (Math.hypot(duck.x - exploration.temple.x, duck.z - exploration.temple.z) <= 6) {
          if (duck.homeArrival === null || duck.homeArrival === undefined) duck.homeArrival = elapsedTime;
          const progress = Math.min(1, (elapsedTime - duck.homeArrival) / 1.2);
          if (progress >= 1) {
            duck.returnedHome = true;
            duck.active = false;
            duck.mesh.visible = false;
          } else {
            drawDuck(duck, false, elapsedTime);
            duck.mesh.material.opacity = 1 - progress;
          }
          continue;
        }
        drawDuck(duck, moveDuck(duck, exploration.temple.x, exploration.temple.z, delta, DUCK_BURST_SPEED), elapsedTime);
      }
    }
    if (groups.length && groups.every(group => group.ducks.every(duck => duck.returnedHome))) completeExploration();
    return;
  }
  let nearestDuck = null;
  let nearestDuckDistance = Infinity;
  for (const group of groups) {
    if (!group.initialized) spawnGroup(group, cameraX, cameraZ, sites);
    if (!group.initialized) continue;
    const leader = group.ducks[0];
    const cameraDistance = Math.hypot(leader.x - cameraX, leader.z - cameraZ);
    if (group.active && cameraDistance > SUSPEND_DISTANCE && group.ducks.every(duck => outsideView(duck.x, duck.z))) {
      group.active = false;
      for (const duck of group.ducks) {
        duck.active = false;
        duck.mesh.visible = false;
      }
      colonyVisits.release(group);
    }
    if (!group.active && cameraDistance < RESUME_DISTANCE && group.ducks.every(duck => outsideView(duck.x, duck.z))) group.active = true;
    if (group.colonyKey && !sites.some(site => site.key === group.colonyKey)) colonyVisits.release(group);
  }

  if (elapsedTime >= nextNearbyArrival) {
    const candidate = findRelocationCandidate(groups, cameraX, cameraZ, outsideView);
    if (candidate) {
      if (spawnGroup(candidate, cameraX, cameraZ, sites)) {
        if (candidate.raidStage) finishRaid(candidate, elapsedTime);
        colonyVisits.release(candidate);
        candidate.lastColonyKey = null;
        candidate.nextColonyAt = 0;
        candidate.nextDecision = elapsedTime;
        candidate.nextDisruption = elapsedTime + 1;
        nextNearbyArrival = elapsedTime + 20;
      } else {
        nextNearbyArrival = elapsedTime + 2;
      }
    }
  }

  for (const site of sites) {
    if (colonyVisits.owner(site.key)) continue;
    const nearby = groups.filter(group => group.active && (!group.colonyKey || group.colonyKey === site.key) && group.ducks.some(duck => colonyDistance(site, duck.x, duck.z) < COLONY_VISIT_RADIUS));
    nearby.sort((first, second) => Math.min(...first.ducks.map(duck => colonyDistance(site, duck.x, duck.z))) - Math.min(...second.ducks.map(duck => colonyDistance(site, duck.x, duck.z))));
    if (nearby.length && colonyVisits.claim(nearby[0], site.key)) {
      nearby[0].colonyAssignedAt = elapsedTime;
      nearby[0].colonyVisitStarted = elapsedTime;
    }
  }

  for (const group of groups) {
    if (!group.initialized || !group.active) continue;
    const leader = group.ducks[0];
    const cameraDistance = Math.hypot(leader.x - cameraX, leader.z - cameraZ);
    const site = sites.find(candidate => candidate.key === group.colonyKey);
    if (site && group.colonyDeparting && !group.raidStage && allDucksOutside(group, site, 8)) {
      group.lastColonyKey = site.key;
      group.nextColonyAt = elapsedTime + COLONY_RETURN_DELAY;
      colonyVisits.release(group);
      group.nextDecision = elapsedTime;
    } else if (site && !group.colonyDeparting && group.colonyVisitStarted !== null && elapsedTime - group.colonyVisitStarted >= COLONY_VISIT_SECONDS) {
      departColony(group, site);
    } else if (site && group.colonyVisitStarted === null && elapsedTime - group.colonyAssignedAt >= 120) {
      group.lastColonyKey = site.key;
      group.nextColonyAt = elapsedTime + COLONY_RETURN_DELAY;
      colonyVisits.release(group);
      group.nextDecision = elapsedTime;
    }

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
    if (group.raidStage !== 'escape' && !group.colonyDeparting && (elapsedTime >= group.nextDecision || targetDistance < 14)) {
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
      const startX = duck.x;
      const startZ = duck.z;
      const moving = moveDuck(duck, targetX, targetZ, delta, speed);
      avoidOccupiedColonies(group, duck, startX, startZ, sites, elapsedTime);
      drawDuck(duck, moving, elapsedTime);
      if (insideOtherColony(group, duck, sites)) continue;
      for (const block of iceBlocks) {
        if (block.releasing || block.collapsing) continue;
        const dx = block.body.position.x - duck.x;
        const dz = block.body.position.z - duck.z;
        const distance = Math.hypot(dx, dz);
        if (distance > BLOCK_CONTACT_DISTANCE || block.body.position.y > heightAt(block.body.position.x, block.body.position.z) + 4.6) continue;
        const direction = distance > 0.01 ? { x: dx / distance, z: dz / distance } : { x: Math.sin(duck.heading), z: Math.cos(duck.heading) };
        tossLooseBlock(block, direction, 26);
      }
    }

    if (elapsedTime < group.nextDisruption) continue;
    const fishSite = group.raidStage === 'escape' || group.colonyDeparting ? null : sites.find(site => site.fishCount >= FISH_RAID_THRESHOLD && canVisitColony(group, site, elapsedTime) && Math.hypot(leader.x - site.fishX, leader.z - site.fishZ) < 6);
    if (fishSite) {
      if (claimColony(group, fishSite, elapsedTime)) startRaid(group, fishSite, elapsedTime, penguins);
      continue;
    }
    for (const penguin of penguins) {
      if (penguin.fishStage === 'diving') continue;
      const duck = group.ducks.find(item => !insideOtherColony(group, item, sites) && Math.hypot(item.x - penguin.x, item.z - penguin.z) < 7);
      if (!duck) continue;
      disruptPenguin(penguin, duck, elapsedTime);
      group.nextDisruption = elapsedTime + 3;
      break;
    }
  }
  if (nearestDuck) updateDuckSound(elapsedTime, nearestDuck.x, nearestDuck.z);
}