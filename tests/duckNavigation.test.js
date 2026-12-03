import test from 'node:test';
import assert from 'node:assert/strict';
import { findRelocationCandidate } from '../src/entities/duckNavigation.js';

test('a distant off-screen gang can relocate when none is nearby', () => {
  const distant = { initialized: true, active: false, ducks: [{ x: 900, z: 0 }, { x: 910, z: 0 }] };
  assert.equal(findRelocationCandidate([distant], 0, 0, () => true), distant);
  assert.equal(findRelocationCandidate([distant], 0, 0, () => false), null);
});

test('nearby gangs prevent relocation and visible members are never relocated', () => {
  const distant = { initialized: true, active: true, ducks: [{ x: 900, z: 0 }, { x: 910, z: 0 }] };
  const nearby = { initialized: true, active: true, ducks: [{ x: 200, z: 0 }] };
  assert.equal(findRelocationCandidate([distant, nearby], 0, 0, () => true), null);
  assert.equal(findRelocationCandidate([distant], 0, 0, x => x !== 910), null);
});

test('uninitialized gangs use normal spawning instead of relocation', () => {
  const group = { initialized: false, active: false, ducks: [{ x: 900, z: 0 }] };
  assert.equal(findRelocationCandidate([group], 0, 0, () => true), null);
});