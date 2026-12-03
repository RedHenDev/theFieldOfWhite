import './style.css';
import { renderer } from './core/scene.js';
import { initCameraControls } from './input/cameraControls.js';
import { initDragControls } from './input/dragControls.js';
import { startAnimation } from './loop.js';
import { mountLaunchScreen } from './ui/launchScreen.js';
import { createWorld } from './world/world.js';
import { initSound } from './audio/sounds.js';
import { initPenguinSelection } from './ui/penguinSelection.js';

const app = document.querySelector('#app');

initSound();

const initialSeed = mountLaunchScreen(app, seed => {
  createWorld(seed);
});

// Must follow mountLaunchScreen, 
// which overwrites the app's innerHTML.
app.prepend(renderer.domElement);

initCameraControls();
initDragControls();
initPenguinSelection(app);

createWorld(initialSeed, false);
startAnimation();
