import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolateTerrainCell } from '../src/world/noise.js';

test('terrain surface interpolation follows both rendered triangles', () => {
  assert.equal(interpolateTerrainCell(0, 10, 20, 40, 0.25, 0.25), 7.5);
  assert.equal(interpolateTerrainCell(0, 10, 20, 40, 0.75, 0.75), 27.5);
  assert.equal(interpolateTerrainCell(0, 10, 20, 40, 0.5, 0.5), 15);
});