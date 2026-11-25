import { iceBlocks, makeIceBlock } from '../entities/iceBlocks.js';
import { disposeIcePool, makeIcePool } from './icePools.js';

let glacier = null;

export function addGlacier(random) {
  if (glacier) disposeIcePool(glacier);
  glacier = makeIcePool(-72, 48, 16, random, true);

  for (let i = 0; i < 7; i++) {
    iceBlocks.push(makeIceBlock(-55 + random() * 16, 62 - random() * 28, random));
  }
}
