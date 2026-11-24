import * as THREE from 'three';
import { controls, renderer, scene, camera, updateSun } from './core/scene.js';
import { physics } from './core/physics.js';
import { updateActors } from './entities/actors.js';
import { spawnGlacierBlockIfDue, updateIceBlocks } from './entities/iceBlocks.js';
import { panWithKeyboard } from './input/cameraControls.js';
import { updateGlitter } from './world/glitter.js';
import { rebuildTerrainIfFar } from './world/terrain.js';

export const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.033);
  physics.step(1 / 60, delta, 3);

  spawnGlacierBlockIfDue(clock.elapsedTime);
  updateIceBlocks();

  rebuildTerrainIfFar(controls.target.x, controls.target.z);
  panWithKeyboard(delta);

  updateSun();
  updateGlitter(clock.elapsedTime);
  updateActors(clock.elapsedTime);

  renderer.render(scene, camera);
}

export function startAnimation() {
  animate();
}
