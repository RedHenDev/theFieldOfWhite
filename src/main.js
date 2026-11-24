import './style.css';
import { renderer } from './core/scene.js';
import { resetGlacierSpawner } from './entities/iceBlocks.js';
import { initCameraControls } from './input/cameraControls.js';
import { initDragControls } from './input/dragControls.js';
import { clock, startAnimation } from './loop.js';
import { mountLaunchScreen } from './ui/launchScreen.js';
import { createWorld } from './world/world.js';

const app = document.querySelector('#app');

const initialSeed = mountLaunchScreen(app, seed => {
  createWorld(seed);
  resetGlacierSpawner(seed, clock.elapsedTime);
});

// Must follow mountLaunchScreen, which overwrites the app's innerHTML.
app.prepend(renderer.domElement);

initCameraControls();
initDragControls();

createWorld(initialSeed);
resetGlacierSpawner(initialSeed, 0);
startAnimation();
