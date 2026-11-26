import * as THREE from 'three';
import { controls, renderer, scene, camera, updateSun } from './core/scene.js';
import { physics } from './core/physics.js';
import { updateActors } from './entities/actors.js';
import { updateIceBlocks } from './entities/iceBlocks.js';
import { panWithKeyboard } from './input/cameraControls.js';
import { updateGlitter } from './world/glitter.js';
import { updateSnowfall } from './world/snowfall.js';
import { rebuildTerrainIfFar } from './world/terrain.js';

export const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.033);
  physics.step(1 / 60, delta, 3);

  updateIceBlocks();

  rebuildTerrainIfFar(controls.target.x, controls.target.z);
  panWithKeyboard(delta);

  updateSun();
  updateGlitter(clock.elapsedTime);
  updateSnowfall(clock.elapsedTime);
  updateActors(clock.elapsedTime, delta, controls.target.x, controls.target.z);

  renderer.render(scene, camera);
}

export function startAnimation() {
  animate();
}
