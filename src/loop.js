import * as THREE from 'three';
import { controls, renderer, scene, camera, updateSun } from './core/scene.js';
import { physics } from './core/physics.js';
import { updateActors } from './entities/actors.js';
import { updateIceBlocks } from './entities/iceBlocks.js';
import { panWithKeyboard, syncCameraToTerrain } from './input/cameraControls.js';
import { updateGlitter } from './world/glitter.js';
import { updateSnowfall } from './world/snowfall.js';
import { rebuildTerrainIfFar } from './world/terrain.js';
import { updatePenguinSelection } from './ui/penguinSelection.js';
import { updateExploration } from './world/explorationWorld.js';

export const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.033);
  physics.step(1 / 60, delta, 3);

  updateIceBlocks();

  rebuildTerrainIfFar(controls.target.x, controls.target.z);
  panWithKeyboard(delta);
  controls.update();
  syncCameraToTerrain(delta);
  updateExploration(controls.target.x, controls.target.z);

  updateSun();
  updateGlitter(clock.elapsedTime);
  updateSnowfall(clock.elapsedTime);
  updateActors(clock.elapsedTime, delta, controls.target.x, controls.target.z);
  updatePenguinSelection();

  renderer.render(scene, camera);
}

export function startAnimation() {
  animate();
}
