import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_NOTES, STORY_FRAGMENTS, journalEntry, loadExploration, regionAt, regionName, regionPolygon, regionSite, revealLocation, saveExploration, secretLocation } from '../src/world/exploration.js';
import { BUILT_IN_BLUEPRINTS, TEMPLE_BLUEPRINT, isTempleBlueprint, makeBlueprint, validateCells } from '../src/entities/blueprints.js';

const values = new Map();
globalThis.localStorage = {
  getItem(key) { return values.get(key) ?? null; },
  setItem(key, value) { values.set(key, value); }
};

test('regions and secrets are deterministic for each seed', () => {
  const seed = '🐧🧊🦆';
  assert.equal(regionName(seed, -2, 4), regionName(seed, -2, 4));
  assert.deepEqual(secretLocation(seed), secretLocation(seed));
  const site = regionSite(seed, -2, -3);
  assert.deepEqual(regionAt(site.x, site.z, seed), { x: -2, z: -3 });
  const polygon = regionPolygon(seed, -2, -3);
  assert.ok(polygon.length >= 3);
  assert.ok(polygon.some((point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    return Math.abs(point[0] - next[0]) > 1 && Math.abs(point[1] - next[1]) > 1;
  }));
});

test('region polygons partition the world without overlapping', () => {
  const seed = 'partition';
  const polygons = new Map();
  function contains(polygon, x, z) {
    let inside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
      const [x1, z1] = polygon[index];
      const [x2, z2] = polygon[previous];
      if ((z1 > z) !== (z2 > z) && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) inside = !inside;
    }
    return inside;
  }
  for (let z = -2500; z <= 2500; z += 257) {
    for (let x = -2500; x <= 2500; x += 263) {
      const owner = regionAt(x, z, seed);
      let matches = 0;
      for (let regionZ = owner.z - 1; regionZ <= owner.z + 1; regionZ++) {
        for (let regionX = owner.x - 1; regionX <= owner.x + 1; regionX++) {
          const key = `${regionX}:${regionZ}`;
          if (!polygons.has(key)) polygons.set(key, regionPolygon(seed, regionX, regionZ));
          if (contains(polygons.get(key), x, z)) matches++;
        }
      }
      assert.equal(matches, 1, `point ${x}, ${z} must belong to exactly one region`);
      assert.ok(contains(polygons.get(`${owner.x}:${owner.z}`), x, z));
    }
  }
});

test('regions are substantially larger than the former 512-unit squares', () => {
  const seed = 'sparse';
  const regions = new Set();
  for (let x = 0; x <= 5000; x += 128) {
    const region = regionAt(x, 100, seed);
    regions.add(`${region.x}:${region.z}`);
  }
  assert.ok(regions.size <= 8);
});

test('visits, discoveries, names and completion persist per seed', () => {
  const state = loadExploration('world-one');
  assert.equal(revealLocation(state, 0, 0).newRegion, true);
  assert.equal(Object.keys(state.cells).length, 9);
  assert.equal(revealLocation(state, 1, 1).changed, false);
  const next = regionSite(state.seed, 4, 0);
  assert.equal(revealLocation(state, next.x, next.z).newRegion, true);
  const secret = secretLocation(state.seed);
  assert.equal(revealLocation(state, secret.x, secret.z).foundSecret, true);
  const firstRegion = state.regions[0];
  state.names[firstRegion] = 'Penguin Point';
  state.temple = { x: 120, z: -80, yaw: 0.5 };
  state.completed = true;
  assert.equal(saveExploration(state), true);
  const restored = loadExploration('world-one');
  assert.equal(restored.names[firstRegion], 'Penguin Point');
  assert.deepEqual(restored.temple, state.temple);
  assert.equal(restored.secretFound, true);
  assert.equal(restored.completed, true);
  assert.deepEqual(loadExploration('another-world').regions, []);
});

test('a secret found in a new region reports both discoveries only once', () => {
  const state = loadExploration('J3L');
  revealLocation(state, 0, 0);
  const secret = secretLocation(state.seed);
  const first = revealLocation(state, secret.x, secret.z);
  const revisit = revealLocation(state, secret.x, secret.z);
  assert.equal(first.newRegion, true);
  assert.equal(first.foundSecret, true);
  assert.equal(revisit.newRegion, false);
  assert.equal(revisit.foundSecret, false);
});

test('legacy discoveries and renamed journal entries survive region migration', () => {
  values.set('fieldOfWhite.exploration.v1:legacy', JSON.stringify({
    cells: { '0:0': true, '4:0': true },
    regions: ['0:0', '1:0'],
    names: { '0:0': 'First place', '1:0': 'Second place' },
    secretFound: true,
    completed: true
  }));
  const restored = loadExploration('legacy');
  assert.deepEqual(restored.history.map(entry => entry.name), ['First place', 'Second place']);
  assert.equal(restored.secretFound, true);
  assert.equal(restored.completed, true);
  assert.deepEqual(Object.keys(restored.cells), ['0:0', '4:0']);
});

test('story reveals are separated by two observational field notes', () => {
  for (let index = 0; index < STORY_FRAGMENTS.length * 3; index++) {
    if ((index + 1) % 3 === 0) assert.equal(journalEntry('seed', index), STORY_FRAGMENTS[Math.floor(index / 3)]);
    else assert.ok(FIELD_NOTES.includes(journalEntry('seed', index)));
  }
});

test('temple design is valid and recognized by its layout', () => {
  const cells = TEMPLE_BLUEPRINT.nodes.map(node => [node.x, node.y, node.z]);
  assert.equal(cells.length, 26);
  assert.equal(validateCells(cells).error, undefined);
  assert.equal(isTempleBlueprint(makeBlueprint('saved copy', cells)), true);
  assert.equal(isTempleBlueprint(makeBlueprint('moved copy', cells.map(([x, y, z]) => [x + 1, y, z]))), true);
  assert.equal(isTempleBlueprint(makeBlueprint('other', [[0, 0, 0]])), false);
});

test('every built-in blueprint has its own lore', () => {
  const lore = BUILT_IN_BLUEPRINTS.map(blueprint => blueprint.lore);
  assert.ok(lore.every(note => typeof note === 'string' && note.length > 0));
  assert.equal(new Set(lore).size, BUILT_IN_BLUEPRINTS.length);
  assert.ok(TEMPLE_BLUEPRINT.lore);
});

test('unavailable storage does not crash the world', () => {
  const original = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('unavailable'); }, setItem() { throw new Error('unavailable'); } };
  const state = loadExploration('private');
  assert.deepEqual(state.regions, []);
  assert.equal(saveExploration(state), false);
  globalThis.localStorage = original;
});