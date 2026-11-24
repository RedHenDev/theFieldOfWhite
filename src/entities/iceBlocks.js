import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { scene } from '../core/scene.js';
import { physics } from '../core/physics.js';
import { xmur3 } from '../utils/random.js';
import { heightAt } from '../world/terrain.js';

export const iceBlocks = [];

export const DRAG_MAX_SPEED = 22;
const HALF_SIZE = 2.6;
const MAX_ICE_BLOCKS = 45;
const SPAWN_INTERVAL_SECONDS = 8;

let spawnRandom = xmur3('');
let lastSpawnTime = 0;

export function makeIceBlock(x, z, random) {
  const geometry = new THREE.BoxGeometry(5.2, 5.2, 5.2);
  const material = new THREE.MeshPhysicalMaterial({
    color: '#a8d9ea',
    roughness: 0.12,
    metalness: 0.05,
    transmission: 0.32,
    thickness: 2.8,
    ior: 1.31,
    transparent: true,
    opacity: 0.78,
    emissive: '#58aeca',
    emissiveIntensity: 0.28,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, heightAt(x, z) + 3.1, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({
    mass: 5,
    shape: new CANNON.Box(new CANNON.Vec3(HALF_SIZE, HALF_SIZE, HALF_SIZE)),
    position: new CANNON.Vec3(x, heightAt(x, z) + 3.1, z),
    linearDamping: 0.82,
    angularDamping: 0.94
  });
  physics.addBody(body);
  return { mesh, body, dragging: false, dragTarget: null, dragOffset: null, frozenUntil: performance.now() + 800, bodyYaw: random() * Math.PI * 2 };
}

export function addIceBlocks(random) {
  for (let i = 0; i < 18; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 18 + random() * 78;
    iceBlocks.push(makeIceBlock(Math.cos(angle) * radius, Math.sin(angle) * radius, random));
  }
}

export function clearIceBlocks() {
  iceBlocks.splice(0).forEach(block => {
    scene.remove(block.mesh);
    block.mesh.geometry.dispose();
    block.mesh.material.dispose();
    physics.removeBody(block.body);
  });
}

export function resetGlacierSpawner(seed, elapsedTime) {
  spawnRandom = xmur3(seed);
  lastSpawnTime = elapsedTime;
}

// The glacier slowly calves new blocks while the game runs.
export function spawnGlacierBlockIfDue(elapsedTime) {
  if (elapsedTime - lastSpawnTime <= SPAWN_INTERVAL_SECONDS || iceBlocks.length >= MAX_ICE_BLOCKS) return;
  const x = -58 + spawnRandom() * 12;
  const z = 48 + (spawnRandom() - 0.5) * 18;
  iceBlocks.push(makeIceBlock(x, z, spawnRandom));
  lastSpawnTime = elapsedTime;
}

// Pins a block to the terrain surface and applies drag steering or slope slide.
function syncIceToTerrain(block) {
  const position = block.body.position;
  const surface = heightAt(position.x, position.z);
  if (position.y < surface + HALF_SIZE) {
    position.y = surface + HALF_SIZE;
    if (block.dragging && block.dragTarget) {
      const targetDeltaX = block.dragTarget.x - position.x;
      const targetDeltaZ = block.dragTarget.z - position.z;
      const distance = Math.hypot(targetDeltaX, targetDeltaZ);

      if (distance > 0.02) {
        const desiredSpeed = Math.min(DRAG_MAX_SPEED, distance * 8);
        const desiredVelocityX = targetDeltaX / distance * desiredSpeed;
        const desiredVelocityZ = targetDeltaZ / distance * desiredSpeed;
        block.body.velocity.x = THREE.MathUtils.lerp(block.body.velocity.x, desiredVelocityX, 0.38);
        block.body.velocity.z = THREE.MathUtils.lerp(block.body.velocity.z, desiredVelocityZ, 0.38);
        block.body.applyForce(new CANNON.Vec3(targetDeltaX * 18, 0, targetDeltaZ * 18), block.body.position);
      } else {
        block.body.velocity.x *= 0.72;
        block.body.velocity.z *= 0.72;
      }

      block.body.velocity.x = THREE.MathUtils.clamp(block.body.velocity.x, -DRAG_MAX_SPEED, DRAG_MAX_SPEED);
      block.body.velocity.z = THREE.MathUtils.clamp(block.body.velocity.z, -DRAG_MAX_SPEED, DRAG_MAX_SPEED);
    } else {
      block.body.velocity.x *= 0.94;
      block.body.velocity.z *= 0.94;
      block.body.velocity.x = THREE.MathUtils.clamp(block.body.velocity.x, -5, 5);
      block.body.velocity.z = THREE.MathUtils.clamp(block.body.velocity.z, -5, 5);
    }
    block.body.velocity.y = Math.max(0, block.body.velocity.y);
    block.body.angularVelocity.set(0, 0, 0);

    const epsilon = 1;
    const gradientX = (heightAt(position.x + epsilon, position.z) - heightAt(position.x - epsilon, position.z)) / (epsilon * 2);
    const gradientZ = (heightAt(position.x, position.z + epsilon) - heightAt(position.x, position.z - epsilon)) / (epsilon * 2);
    if (!block.dragging && performance.now() > block.frozenUntil) {
      block.body.applyForce(new CANNON.Vec3(-gradientX * 7, 0, -gradientZ * 7), block.body.position);
    }
  }

  block.body.quaternion.set(0, 0, 0, 1);

  const epsilon = 1.5;
  const gradientX = (heightAt(position.x + epsilon, position.z) - heightAt(position.x - epsilon, position.z)) / (epsilon * 2);
  const gradientZ = (heightAt(position.x, position.z + epsilon) - heightAt(position.x, position.z - epsilon)) / (epsilon * 2);
  const targetSlopeX = THREE.MathUtils.clamp(-gradientZ * 0.12, -0.12, 0.12);
  const targetSlopeZ = THREE.MathUtils.clamp(gradientX * 0.12, -0.12, 0.12);

  if (!block.visualRotation) {
    block.visualRotation = new THREE.Euler();
  }
  block.visualRotation.x = THREE.MathUtils.lerp(block.visualRotation.x, targetSlopeX, 0.035);
  block.visualRotation.z = THREE.MathUtils.lerp(block.visualRotation.z, targetSlopeZ, 0.035);

  block.mesh.position.set(position.x, position.y, position.z);
  block.mesh.quaternion.setFromEuler(new THREE.Euler(
    block.visualRotation.x,
    block.bodyYaw || 0,
    block.visualRotation.z,
    'XYZ'
  ));
}

export function updateIceBlocks() {
  iceBlocks.forEach(syncIceToTerrain);
}
