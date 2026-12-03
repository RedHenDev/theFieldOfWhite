import { controls } from '../core/scene.js';
import { configureActorWorld } from '../entities/actors.js';
import { addIceBlocks, clearIceBlocks } from '../entities/iceBlocks.js';
import { syncCameraToTerrain } from '../input/cameraControls.js';
import { xmur3 } from '../utils/random.js';
import { addGlacier } from './features.js';
import { ensureGlitterParticles } from './glitter.js';
import { clearTerrain, rebuildTerrainAround, setTerrainSeed } from './terrain.js';
import { startExploration } from './explorationWorld.js';

// Tears down the current world and generates a fresh one from `seed`.
export function createWorld(seed, trackExploration = true) {
  clearTerrain();
  clearIceBlocks();
  configureActorWorld(seed);

  const random = xmur3(seed);
  setTerrainSeed(seed);
  rebuildTerrainAround(controls.target.x, controls.target.z);
  if (trackExploration) startExploration(seed, controls.target.x, controls.target.z);
  syncCameraToTerrain();

  ensureGlitterParticles();

  addGlacier(random);
  addIceBlocks(random);
}
