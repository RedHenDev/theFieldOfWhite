import { iceBlocks, makeIceBlock } from '../entities/iceBlocks.js';
import { disposeIcePool, findPoolPosition, makeIcePool } from './icePools.js';

let glacier = null;

export function addGlacier(random) {
  if (glacier) disposeIcePool(glacier);
  const location = findPoolPosition(-72, 48, 16);
  glacier = makeIcePool(location.x, location.z, 16, random, true);

  for (let i = 0; i < 7; i++) {
    iceBlocks.push(makeIceBlock(location.x + 17 + random() * 16, location.z + 14 - random() * 28, random));
  }
}
