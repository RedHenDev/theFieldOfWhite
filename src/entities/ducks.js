import * as THREE from 'three';
import { camera, scene } from '../core/scene.js';
import { heightAt } from '../world/terrain.js';
import { createRandom, hashSeed } from '../utils/random.js';
import duckWalkUrl from '../assets/ducky.png';

const GROUP_SIZES = [1, 1, 1, 4, 3, 3];
const DUCK_SPEED = 5;
const DUCK_SPACING = 5;
const SUSPEND_DISTANCE = 650;
const RESUME_DISTANCE = 500;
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
  scene.add(mesh);
  const created = { mesh, assigned: true, active: false, x: 0, z: 0, heading: 0 };
  pool.push(created);
  return created;
}

export function resetDucks(seed) {
  for (const duck of pool) {
    duck.assigned = false;
    duck.active = false;
    duck.mesh.visible = false;
  }
  random = createRandom(hashSeed(seed) ^ 0xD0C5);
  groups = GROUP_SIZES.map(size => ({
    ducks: Array.from({ length: size }, acquireDuck),
    initialized: false,
    active: false,
    nextDecision: 0,
    nextDisruption: 0,
    targetX: 0,
    targetZ: 0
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

function chooseTarget(group, penguins, cameraX, cameraZ) {
  const leader = group.ducks[0];
  let nearest = null;
  let best = Infinity;
  for (const penguin of penguins) {
    const distance = Math.hypot(penguin.x - leader.x, penguin.z - leader.z);
    const score = distance - (penguin.carry ? 35 : 0);
    if (score < best) {
      best = score;
      nearest = penguin;
    }
  }
  if (nearest) {
    group.targetX = nearest.x;
    group.targetZ = nearest.z;
  } else {
    group.targetX = cameraX + (random() - 0.5) * 80;
    group.targetZ = cameraZ + (random() - 0.5) * 80;
  }
}

function moveDuck(duck, targetX, targetZ, delta) {
  const dx = targetX - duck.x;
  const dz = targetZ - duck.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.1) return false;
  const step = Math.min(distance, DUCK_SPEED * delta);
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

export function updateDucks(elapsedTime, delta, cameraX, cameraZ, penguins, disruptPenguin) {
  camera.updateMatrixWorld();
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

    if (elapsedTime >= group.nextDecision) {
      chooseTarget(group, penguins, cameraX, cameraZ);
      group.nextDecision = elapsedTime + 2;
    }
    for (let index = 0; index < group.ducks.length; index++) {
      const duck = group.ducks[index];
      const previous = group.ducks[index - 1];
      const targetX = previous ? previous.x - Math.sin(previous.heading) * DUCK_SPACING : group.targetX;
      const targetZ = previous ? previous.z - Math.cos(previous.heading) * DUCK_SPACING : group.targetZ;
      drawDuck(duck, moveDuck(duck, targetX, targetZ, delta), elapsedTime);
    }

    if (elapsedTime < group.nextDisruption) continue;
    for (const penguin of penguins) {
      const duck = group.ducks.find(item => Math.hypot(item.x - penguin.x, item.z - penguin.z) < 7);
      if (!duck) continue;
      disruptPenguin(penguin, duck, elapsedTime);
      group.nextDisruption = elapsedTime + 3;
      break;
    }
  }
}