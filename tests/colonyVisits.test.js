import test from 'node:test';
import assert from 'node:assert/strict';
import { COLONY_VISIT_RADIUS, ColonyVisits, allDucksOutside, avoidColony, colonyDistance } from '../src/entities/colonyVisits.js';

test('only one gang can reserve a colony until it releases it', () => {
  const visits = new ColonyVisits();
  const first = { ducks: [] };
  const second = { ducks: [] };
  assert.equal(visits.claim(first, 'colony'), true);
  assert.equal(visits.claim(second, 'colony'), false);
  assert.equal(visits.claim(first, 'other'), false);
  assert.equal(visits.owner('colony'), first);
  visits.release(first);
  assert.equal(visits.claim(second, 'colony'), true);
  assert.equal(visits.owner('colony'), second);
});

test('a visit is not clear until every gang member leaves', () => {
  const site = { fishX: 100, fishZ: -50 };
  const group = { ducks: [{ x: 100 + COLONY_VISIT_RADIUS + 20, z: -50 }, { x: 100, z: -50 }] };
  assert.equal(allDucksOutside(group, site), false);
  group.ducks[1].x = 100 + COLONY_VISIT_RADIUS + 9;
  assert.equal(allDucksOutside(group, site, 8), true);
});

test('gang members steer around occupied colonies and can leave them', () => {
  const site = { fishX: 0, fishZ: 0 };
  const around = avoidColony(site, -91, 0, -89, 0);
  assert.ok(colonyDistance(site, around.x, around.z) >= COLONY_VISIT_RADIUS);
  assert.notDeepEqual(around, { x: -91, z: 0 });
  const away = avoidColony(site, -20, 0, -19, 0);
  assert.ok(colonyDistance(site, away.x, away.z) > 20);
  assert.deepEqual(avoidColony(site, -20, 0, -21, 0), { x: -21, z: 0 });
});