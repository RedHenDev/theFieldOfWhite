import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { scene } from '../core/scene.js';
import { physics } from '../core/physics.js';
import { heightAt } from '../world/terrain.js';
import { playIceCollision } from '../audio/sounds.js';

export const iceBlocks = [];

export const DRAG_MAX_SPEED = 22;
const HALF_SIZE = 2.6;
const UP_AXIS = new CANNON.Vec3(0, 1, 0);
const STAPLE_GAP = 0.02;
const POP_MS = 600;
const IMPACT_SPEED = 1.5;
const BLOCK_MASS = 5;
const RELEASE_DISTANCE = 8;
const RELEASE_MS = 450;
const COLLAPSE_INTERVAL_MS = 600;
const blockByBody = new WeakMap();
const pendingCollisions = [];
const collapsingTowers = [];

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

  const bodyYaw = random() * Math.PI * 2;
  const body = new CANNON.Body({
    mass: 5,
    shape: new CANNON.Box(new CANNON.Vec3(HALF_SIZE, HALF_SIZE, HALF_SIZE)),
    position: new CANNON.Vec3(x, heightAt(x, z) + 3.1, z),
    linearDamping: 0.82,
    angularDamping: 0.94
  });
  body.angularFactor.set(0, 0, 0);
  body.quaternion.setFromAxisAngle(UP_AXIS, bodyYaw);
  physics.addBody(body);
  const block = { mesh, body, dragging: false, dragTarget: null, dragOffset: null, userDragging: false, buildOwner: null, frozenUntil: performance.now() + 800, bodyYaw, stacked: false, parent: null, children: [], offset: null, popFrom: null, popStart: null, placedSlot: null };
  blockByBody.set(body, block);
  body.addEventListener('collide', event => {
    const struck = blockByBody.get(event.body);
    if (struck) {
      const velocity = event.body.velocity;
      const speed = Math.hypot(body.velocity.x - velocity.x, body.velocity.y - velocity.y, body.velocity.z - velocity.z);
      if (speed >= 0.8) playIceCollision(body.position.x, body.position.z, speed);
    }
    if (struck && body.velocity.length() >= IMPACT_SPEED) pendingCollisions.push([block, struck]);
  });
  return block;
}

export function addIceBlocks(random) {
  for (let i = 0; i < 18; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 18 + random() * 78;
    iceBlocks.push(makeIceBlock(Math.cos(angle) * radius, Math.sin(angle) * radius, random));
  }
  for (let i = 0; i < 3; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 30 + random() * 70;
    buildStartingTower(Math.cos(angle) * radius, Math.sin(angle) * radius, 2 + Math.floor(random() * 3), random);
  }
}

// Pre-built stacks that the player can topple.
function buildStartingTower(x, z, count, random) {
  const base = makeIceBlock(x, z, random);
  base.placedSlot = 'starting';
  anchorBlock(base);
  iceBlocks.push(base);
  for (let i = 1; i < count; i++) {
    const block = makeIceBlock(x, z, random);
    iceBlocks.push(block);
    stapleBlock(block, base, (random() - 0.5) * 0.8, (random() - 0.5) * 0.8, false);
  }
}

// Fixes a block's orientation so tower members keep their yaw and are not reset.
export function anchorBlock(block, yaw = block.bodyYaw) {
  block.bodyYaw = yaw;
  block.body.quaternion.setFromAxisAngle(UP_AXIS, block.bodyYaw);
  block.stacked = true;
}

// Returns the highest block in the column that starts at `block`.
function topOf(block) {
  let top = block;
  while (top.children.length) top = top.children[top.children.length - 1];
  return top;
}

function setPhysicsEnabled(block, enabled) {
  const body = block.body;
  body.type = enabled ? CANNON.Body.DYNAMIC : CANNON.Body.KINEMATIC;
  body.mass = enabled ? BLOCK_MASS : 0;
  body.collisionResponse = enabled;
  body.updateMassProperties();
  body.velocity.set(0, 0, 0);
  body.angularVelocity.set(0, 0, 0);
  if (enabled) body.wakeUp();
}

// Places a stapled block at its offset above its parent, easing in while popping.
function poseStapled(block) {
  const parentBody = block.parent.body;
  const target = parentBody.position.vadd(parentBody.quaternion.vmult(block.offset));
  let x = target.x;
  let y = target.y;
  let z = target.z;
  if (block.popStart) {
    const t = Math.min(1, (performance.now() - block.popStart) / POP_MS);
    const eased = 1 - (1 - t) * (1 - t);
    x = block.popFrom.x + (target.x - block.popFrom.x) * eased;
    y = block.popFrom.y + (target.y - block.popFrom.y) * eased;
    z = block.popFrom.z + (target.z - block.popFrom.z) * eased;
  }
  block.body.position.set(x, y, z);
  const q = parentBody.quaternion;
  block.body.quaternion.set(q.x, q.y, q.z, q.w);
  block.body.velocity.set(0, 0, 0);
  block.body.angularVelocity.set(0, 0, 0);
}

// Kinematically fixes a block on top of the column under `parent`, with an optional pop.
export function stapleBlock(block, parent, offsetX, offsetZ, pop = true, offsetY = HALF_SIZE * 2, attachToTop = true) {
  const top = attachToTop ? topOf(parent) : parent;
  block.parent = top;
  top.children.push(block);
  block.offset = new CANNON.Vec3(offsetX, offsetY + STAPLE_GAP, offsetZ);
  block.dragging = false;
  block.dragTarget = null;
  block.dragSpeed = null;
  block.buildOwner = null;
  block.stacked = true;
  block.popFrom = block.body.position.clone();
  block.popStart = pop ? performance.now() : null;
  setPhysicsEnabled(block, false);
  poseStapled(block);
}

// Hands physics back to a touched block and everything stapled on it.
export function touchBlock(block, direction) {
  if (block.collapsing || block.releasing || performance.now() < (block.releaseLockUntil ?? 0)) return false;
  if (block.parent) {
    block.parent.children = block.parent.children.filter(child => child !== block);
    block.parent = null;
    releaseChildren(block, direction);
    return false;
  }
  clearPlacement(block);
  return true;
}

function clearPlacement(block) {
  block.placedSlot = null;
  for (const child of block.children) clearPlacement(child);
}

function releaseChildren(block, direction, fling = 0) {
  for (const child of block.children) releaseChildren(child, direction, fling);
  block.children = [];
  block.parent = null;
  block.popStart = null;
  block.placedSlot = null;
  block.stacked = false;
  block.releasing = { start: performance.now(), from: block.body.position.clone(), x: direction.x, z: direction.z };
  block.releaseLockUntil = performance.now() + 3000;
  block.frozenUntil = block.releaseLockUntil;
  block.releaseVelocity = fling > 0
    ? new CANNON.Vec3(direction.x * fling, 2 + fling * 0.2, direction.z * fling)
    : null;
  block.spinUntil = fling > 0 ? performance.now() + 1400 : 0;
  setPhysicsEnabled(block, false);
}

export function tossLooseBlock(block, direction, speed = 6) {
  if (block.releasing || block.collapsing || performance.now() < (block.duckTossedUntil ?? 0)) return false;
  const length = Math.hypot(direction.x, direction.z) || 1;
  const x = direction.x / length;
  const z = direction.z / length;
  const now = performance.now();
  if (block.parent) {
    block.parent.children = block.parent.children.filter(child => child !== block);
    block.parent = null;
  }
  if (block.children.length) toppleTower(block, { x, z }, 0, true);
  clearPlacement(block);
  block.dragging = false;
  block.dragTarget = null;
  block.userDragging = false;
  block.buildOwner = null;
  block.stacked = false;
  block.popStart = null;
  block.duckTossedUntil = now + 1100;
  block.frozenUntil = now + 600;
  block.spinUntil = 0;
  setPhysicsEnabled(block, true);
  block.body.angularFactor.set(0, 0, 0);
  block.body.position.y = heightAt(block.body.position.x, block.body.position.z) + HALF_SIZE;
  block.body.velocity.set(x * speed, 0, z * speed);
  block.body.angularVelocity.set(0, 0, 0);
  return true;
}

export function toppleTower(block, direction, fling = 0, slideBase = false) {
  if (block.parent || !block.children.length || block.collapsing) return;
  const blocks = [];
  function collect(current) {
    for (const child of current.children) collect(child);
    blocks.push(current);
    current.collapsing = true;
    current.dragging = false;
    current.dragTarget = null;
    current.userDragging = false;
    current.buildOwner = null;
  }
  collect(block);
  if (slideBase) {
    blocks.pop();
    block.collapsing = false;
  }
  collapsingTowers.push({ blocks, direction, fling, nextRelease: performance.now(), index: 0 });
}

function updateCollapsingTowers() {
  const now = performance.now();
  for (let index = collapsingTowers.length - 1; index >= 0; index--) {
    const collapse = collapsingTowers[index];
    if (now < collapse.nextRelease) continue;
    const block = collapse.blocks[collapse.index];
    if (block.parent) block.parent.children = block.parent.children.filter(child => child !== block);
    const side = collapse.index % 2 === 0 ? 1 : -1;
    const direction = new THREE.Vector3(collapse.direction.x - collapse.direction.z * side * 0.6, 0, collapse.direction.z + collapse.direction.x * side * 0.6).normalize();
    block.collapsing = false;
    releaseChildren(block, direction, collapse.fling);
    collapse.index++;
    collapse.nextRelease = now + COLLAPSE_INTERVAL_MS;
    if (collapse.index === collapse.blocks.length) collapsingTowers.splice(index, 1);
  }
}

export function clearIceBlocks() {
  pendingCollisions.length = 0;
  collapsingTowers.length = 0;
  iceBlocks.splice(0).forEach(block => {
    scene.remove(block.mesh);
    block.mesh.geometry.dispose();
    block.mesh.material.dispose();
    physics.removeBody(block.body);
  });
}

// Pins a block to the terrain surface and applies drag steering or slope slide.
function syncIceToTerrain(block) {
  const position = block.body.position;
  const surface = heightAt(position.x, position.z);
  if (performance.now() < (block.duckTossedUntil ?? 0)) {
    position.y = surface + HALF_SIZE;
    block.body.velocity.y = 0;
    block.body.angularVelocity.set(0, 0, 0);
    if (!block.visualRotation) block.visualRotation = new THREE.Euler();
    applyMesh(block);
    return;
  }
  if (position.y < surface + HALF_SIZE) {
    position.y = surface + HALF_SIZE;
    if (block.dragging && block.dragTarget) {
      const targetDeltaX = block.dragTarget.x - position.x;
      const targetDeltaZ = block.dragTarget.z - position.z;
      const distance = Math.hypot(targetDeltaX, targetDeltaZ);

      const maxSpeed = block.dragSpeed ?? DRAG_MAX_SPEED;
      if (distance > 0.02) {
        const desiredSpeed = Math.min(maxSpeed, distance * 8);
        const desiredVelocityX = targetDeltaX / distance * desiredSpeed;
        const desiredVelocityZ = targetDeltaZ / distance * desiredSpeed;
        block.body.velocity.x = THREE.MathUtils.lerp(block.body.velocity.x, desiredVelocityX, 0.38);
        block.body.velocity.z = THREE.MathUtils.lerp(block.body.velocity.z, desiredVelocityZ, 0.38);
        const forceScale = block.dragForce ?? 1;
        block.body.applyForce(new CANNON.Vec3(targetDeltaX * 18 * forceScale, 0, targetDeltaZ * 18 * forceScale), block.body.position);
      } else {
        block.body.velocity.x *= 0.72;
        block.body.velocity.z *= 0.72;
      }

      block.body.velocity.x = THREE.MathUtils.clamp(block.body.velocity.x, -maxSpeed, maxSpeed);
      block.body.velocity.z = THREE.MathUtils.clamp(block.body.velocity.z, -maxSpeed, maxSpeed);
    } else {
      block.body.velocity.x *= 0.94;
      block.body.velocity.z *= 0.94;
      block.body.velocity.x = THREE.MathUtils.clamp(block.body.velocity.x, -5, 5);
      block.body.velocity.z = THREE.MathUtils.clamp(block.body.velocity.z, -5, 5);
    }
    block.body.velocity.y = Math.max(0, block.body.velocity.y);
    if (!block.stacked && performance.now() > (block.spinUntil ?? 0)) block.body.angularVelocity.set(0, 0, 0);

    const epsilon = 1;
    const gradientX = (heightAt(position.x + epsilon, position.z) - heightAt(position.x - epsilon, position.z)) / (epsilon * 2);
    const gradientZ = (heightAt(position.x, position.z + epsilon) - heightAt(position.x, position.z - epsilon)) / (epsilon * 2);
    if (!block.dragging && !block.placedSlot && performance.now() > block.frozenUntil) {
      block.body.applyForce(new CANNON.Vec3(-gradientX * 7, 0, -gradientZ * 7), block.body.position);
    }
  }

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

  applyMesh(block);
}

function applyMesh(block) {
  const position = block.body.position;
  let popScale = 1;
  let bounce = 0;
  if (block.popStart) {
    const t = (performance.now() - block.popStart) / 600;
    if (t >= 1) {
      block.popStart = null;
    } else {
      popScale = 1 + 0.07 * Math.sin(Math.PI * t);
      bounce = 0.45 * Math.sin(Math.PI * 2 * t) * (1 - t);
    }
  }
  block.mesh.scale.setScalar(popScale);
  block.mesh.position.set(position.x, position.y + bounce, position.z);
  if (block.stacked) {
    const q = block.body.quaternion;
    block.mesh.quaternion.set(q.x, q.y, q.z, q.w);
  } else {
    block.mesh.quaternion.setFromEuler(new THREE.Euler(
      block.visualRotation.x,
      block.bodyYaw || 0,
      block.visualRotation.z,
      'XYZ'
    ));
  }
}

// Stapling happens here, after the physics step, so no body is moved mid-step.
function processCollisions() {
  for (const [mover, struck] of pendingCollisions) {
    if (mover.collapsing || struck.collapsing) continue;
    if (performance.now() < (mover.duckTossedUntil ?? 0) || performance.now() < (struck.duckTossedUntil ?? 0)) continue;
    if (mover.parent || mover.children.length || mover.placedSlot || mover.userDragging || mover.buildOwner) continue;
    if (struck.releasing || struck.userDragging || performance.now() < (struck.releaseLockUntil ?? 0)) continue;
    if (performance.now() < mover.frozenUntil) continue;
    stapleBlock(mover, struck, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, true);
  }
  pendingCollisions.length = 0;
}

function propagate(block) {
  for (const child of block.children) {
    poseStapled(child);
    applyMesh(child);
    propagate(child);
  }
}

export function updateIceBlocks() {
  updateCollapsingTowers();
  processCollisions();
  for (const block of iceBlocks) {
    if (block.releasing) {
      const release = block.releasing;
      const progress = Math.min(1, (performance.now() - release.start) / RELEASE_MS);
      block.body.position.set(release.from.x + release.x * RELEASE_DISTANCE * progress, release.from.y, release.from.z + release.z * RELEASE_DISTANCE * progress);
      if (progress === 1) {
        block.releasing = null;
        setPhysicsEnabled(block, true);
        if (block.releaseVelocity) {
          block.body.velocity.copy(block.releaseVelocity);
          block.body.angularFactor.set(1, 1, 1);
          block.body.angularVelocity.set(block.releaseVelocity.z * 0.35, 3.5, -block.releaseVelocity.x * 0.35);
          block.releaseVelocity = null;
        }
      }
      if (!block.visualRotation) block.visualRotation = new THREE.Euler();
      applyMesh(block);
      continue;
    }
    if (!block.parent) syncIceToTerrain(block);
  }
  for (const block of iceBlocks) {
    if (!block.parent) propagate(block);
  }
}
