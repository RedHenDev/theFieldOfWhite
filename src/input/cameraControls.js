import * as THREE from 'three';
import { camera, controls } from '../core/scene.js';
import { heightAt } from '../world/terrain.js';

const TARGET_TERRAIN_OFFSET = 6;
const PAN_KEYS = ['w', 'a', 's', 'd'];
const ARROW_ALIASES = { arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' };
const keyboardState = new Set();

function normalizeKey(event) {
  const key = event.key.toLowerCase();
  return ARROW_ALIASES[key] ?? key;
}

export function initCameraControls() {
  // Keeps the orbit target hovering a fixed height above the ground.
  controls.addEventListener('change', () => {
    const desiredTargetY = heightAt(controls.target.x, controls.target.z) + TARGET_TERRAIN_OFFSET;
    const correction = desiredTargetY - controls.target.y;
    if (Math.abs(correction) > 0.001) {
      controls.target.y += correction;
      camera.position.y += correction;
    }
  });

  window.addEventListener('keydown', event => {
    if (event.target instanceof HTMLInputElement) return;
    const key = normalizeKey(event);
    if (key === 'shift') keyboardState.add('shift');
    if (PAN_KEYS.includes(key)) {
      keyboardState.add(key);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', event => keyboardState.delete(normalizeKey(event)));
  window.addEventListener('blur', () => keyboardState.clear());
}

export function panWithKeyboard(delta) {
  if (!keyboardState.size) return;

  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
  const movement = new THREE.Vector3();

  if (keyboardState.has('w')) movement.add(forward);
  if (keyboardState.has('s')) movement.sub(forward);
  if (keyboardState.has('d')) movement.add(right);
  if (keyboardState.has('a')) movement.sub(right);

  if (movement.lengthSq() > 0) {
    movement.normalize().multiplyScalar((keyboardState.has('shift') ? 95 : 48) * delta);
    controls.target.add(movement);
    camera.position.add(movement);
    controls.target.y = heightAt(controls.target.x, controls.target.z) + TARGET_TERRAIN_OFFSET;
    controls.update();
  }
}
