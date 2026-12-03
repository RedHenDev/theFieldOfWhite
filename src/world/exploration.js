import { createRandom, hashSeed } from '../utils/random.js';
import { hashGrid } from './noise.js';

export const MAP_CELL_SIZE = 128;
export const REGION_CELLS = 4;
export const REGION_SIZE = 1200;
export const REGION_VERSION = 2;
export const SECRET_RADIUS = 110;
const STORAGE_PREFIX = 'fieldOfWhite.exploration.v1:';
export const ACTIVE_SEED_KEY = 'fieldOfWhite.activeSeed';
const FIRST_NAMES = ['Whispering', 'Silver', 'Wandering', 'Bright', 'Quiet', 'Crystal', 'Drifting', 'Hidden', 'Moonlit', 'Frosted', 'Shimmering', 'Faraway', 'Glittering', 'Misty', 'Dancing', 'Starlit'];
const LAST_NAMES = ['Flats', 'Hollows', 'Reach', 'Fields', 'Ridges', 'Drifts', 'Shore', 'Basin', 'Heights', 'Pass', 'Vale', 'Expanse', 'Shelter', 'Crossing', 'Floe', 'Lookout'];

export const STORY_FRAGMENTS = [
  'Beneath a ridge lies a feather flecked with a green unlike anything in this frozen world. The ducks fall unusually quiet when it is found.',
  'A duck has been heard describing a pond with warm mud and tall reeds. The others listened as though remembering a place far away.',
  'The ducks once built a strange temple beside that pond. They will say little about it, except that it was finished on a very bright day.',
  'When the last stone was laid, a sudden light carried the ducks from their pond into the snow. None of them knows why.',
  'The ducks knock down penguin buildings because they fear another completed structure could send their neighbours away too. Their warning system could use some work.',
  'The fish raids began out of hunger. The ducks are ashamed of stealing, although a few admit that the criminal thrill is rather enjoyable.',
  'Old marks in the ice point toward a forgotten place. The ducks believe a plan for their temple may be hidden there.',
  'Perhaps the temple was not a curse after all, but a door. If the penguins build it again, the ducks might finally find their way home.'
];

export const FIELD_NOTES = [
  'A penguin spent the morning aligning two blocks. A duck spent the afternoon explaining why the blocks were no longer aligned.',
  'The colony has appointed a lookout. The lookout has requested a second lookout, preferably one who can also carry fish.',
  'Fresh footprints cross the snow in two directions. One set appears considerably more pleased with itself than the other.',
  'A penguin has discovered that staring sternly at a duck does not recover a stolen fish. Further staring is planned.',
  'Several builders held a meeting beside a fallen wall. The minutes consist mainly of indignant waddling.',
  'A duck approached the fish pile with remarkable confidence and left with remarkable speed.',
  'The penguins have begun counting their blocks twice. The second count is frequently smaller.',
  'One colony attempted to post a guard by the fish. The guard was excellent until lunchtime.',
  'A duck inspected a carefully built tower. The penguins insist that this was not an invitation.',
  'A penguin tried rebuilding the same wall in a new location. The ducks admired the initiative and found it anyway.',
  'There are signs of a hurried chase here, followed by the unmistakable tracks of a penguin catching its breath.',
  'The builders have developed a system of polite warnings. The ducks appear to consider it a game of tag.',
  'A duck was seen carrying a fish almost as large as itself. The fish pile committee has lodged a formal objection.',
  'Two penguins are guarding a pile of blocks. Each is certain the other agreed to watch the fish.',
  'A colony has started building before breakfast. Apparently this leaves more time to rebuild after lunch.',
  'A duck passed through without disturbing a thing. The penguins remain suspicious of this unprecedented behaviour.',
  'The snow records an ambitious building project, a duck-sized interruption and a very long penguin pause.',
  'A penguin has started arranging blocks in a circle. The ducks are watching. The penguin is watching the ducks.',
  'The colony elected a spokesperson to address the newcomers. Negotiations ended when somebody mentioned fish.',
  'A small penguin recovered one block from a snowdrift and returned it to the pile with unmistakable determination.',
  'A duck made a spirited exit from the colony. Three penguins followed, maintaining that it was not a chase.',
  'The builders have tried putting the fish farther from the blocks. The ducks consider this an excellent walking tour.',
  'One penguin has proposed building a wall around the wall. The other penguins are discussing the block budget.',
  'There is a neat line of blocks here and a less neat line of penguins wondering how long it will stay that way.'
];

export function journalEntry(seed, index) {
  if ((index + 1) % 3 === 0) {
    const revelation = STORY_FRAGMENTS[Math.floor(index / 3)];
    if (revelation) return revelation;
  }
  return FIELD_NOTES[((hashSeed(seed) >>> 0) + index * 7) % FIELD_NOTES.length];
}

export function regionSite(seed, x, z) {
  const hash = hashSeed(seed);
  return {
    x: (x + 0.1 + hashGrid(hash ^ 0x61746c61, x, z) * 0.8) * REGION_SIZE,
    z: (z + 0.1 + hashGrid(hash ^ 0x72656769, x, z) * 0.8) * REGION_SIZE
  };
}

export function regionAt(x, z, seed = '') {
  const gridX = Math.floor(x / REGION_SIZE);
  const gridZ = Math.floor(z / REGION_SIZE);
  let closest = null;
  let best = Infinity;
  for (let regionZ = gridZ - 2; regionZ <= gridZ + 2; regionZ++) {
    for (let regionX = gridX - 2; regionX <= gridX + 2; regionX++) {
      const site = regionSite(seed, regionX, regionZ);
      const distance = (site.x - x) ** 2 + (site.z - z) ** 2;
      if (distance < best) { best = distance; closest = { x: regionX, z: regionZ }; }
    }
  }
  return closest;
}

export function regionPolygon(seed, x, z) {
  const site = regionSite(seed, x, z);
  const radius = REGION_SIZE * 3;
  let polygon = [[-radius, -radius], [radius, -radius], [radius, radius], [-radius, radius]];
  for (let otherZ = z - 2; otherZ <= z + 2; otherZ++) {
    for (let otherX = x - 2; otherX <= x + 2; otherX++) {
      if (otherX === x && otherZ === z) continue;
      const other = regionSite(seed, otherX, otherZ);
      const dx = other.x - site.x;
      const dz = other.z - site.z;
      const limit = (dx * dx + dz * dz) / 2;
      const clipped = [];
      for (let index = 0; index < polygon.length; index++) {
        const start = polygon[index];
        const end = polygon[(index + 1) % polygon.length];
        const startDistance = start[0] * dx + start[1] * dz - limit;
        const endDistance = end[0] * dx + end[1] * dz - limit;
        if (startDistance <= 0) clipped.push(start);
        if ((startDistance < 0 && endDistance > 0) || (startDistance > 0 && endDistance < 0)) {
          const fraction = startDistance / (startDistance - endDistance);
          clipped.push([start[0] + (end[0] - start[0]) * fraction, start[1] + (end[1] - start[1]) * fraction]);
        }
      }
      polygon = clipped;
    }
  }
  return polygon.map(([localX, localZ]) => [site.x + localX, site.z + localZ]);
}

function migrateRegions(seed, stored) {
  const regions = [];
  const names = {};
  const history = [];
  const cells = Object.keys(stored.cells || {});
  for (const oldKey of stored.regions || []) {
    const [oldX, oldZ] = oldKey.split(':').map(Number);
    if (!Number.isFinite(oldX) || !Number.isFinite(oldZ)) continue;
    const cell = cells.find(key => {
      const [x, z] = key.split(':').map(Number);
      return Math.floor(x / REGION_CELLS) === oldX && Math.floor(z / REGION_CELLS) === oldZ;
    });
    const [cellX, cellZ] = cell ? cell.split(':').map(Number) : [oldX * REGION_CELLS + REGION_CELLS / 2, oldZ * REGION_CELLS + REGION_CELLS / 2];
    const region = regionAt((cellX + 0.5) * MAP_CELL_SIZE, (cellZ + 0.5) * MAP_CELL_SIZE, seed);
    const key = `${region.x}:${region.z}`;
    if (!regions.includes(key)) regions.push(key);
    if (stored.names?.[oldKey] && !names[key]) names[key] = stored.names[oldKey];
    history.push({ region: key, name: stored.names?.[oldKey] || regionName(seed, oldX, oldZ) });
  }
  return { regions, names, history };
}

export function regionName(seed, x, z) {
  const random = createRandom(hashSeed(`${seed}:${x}:${z}`));
  const symbols = typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(seed)].map(item => item.segment)
    : Array.from(seed);
  const symbol = symbols[Math.floor(random() * symbols.length)] ?? '';
  return `${symbol} ${FIRST_NAMES[Math.floor(random() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(random() * LAST_NAMES.length)]}`;
}

export function secretLocation(seed) {
  const random = createRandom(hashSeed(`${seed}:secret`));
  const regionX = (random() < 0.5 ? -1 : 1) * (2 + Math.floor(random() * 2));
  const regionZ = (random() < 0.5 ? -1 : 1) * (2 + Math.floor(random() * 2));
  const size = MAP_CELL_SIZE * REGION_CELLS;
  return { x: (regionX + 0.5) * size, z: (regionZ + 0.5) * size };
}

export function loadExploration(seed) {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_PREFIX + seed) ?? '{}');
    const migration = stored.regionVersion === REGION_VERSION ? null : migrateRegions(seed, stored);
    return {
      seed,
      regionVersion: REGION_VERSION,
      cells: stored.cells && typeof stored.cells === 'object' && !Array.isArray(stored.cells) ? stored.cells : {},
      regions: migration ? migration.regions : Array.isArray(stored.regions) ? stored.regions : [],
      names: migration ? migration.names : stored.names && typeof stored.names === 'object' && !Array.isArray(stored.names) ? stored.names : {},
      history: migration ? migration.history : Array.isArray(stored.history) ? stored.history : (stored.regions || []).map(region => ({ region })),
      position: stored.position && Number.isFinite(stored.position.x) && Number.isFinite(stored.position.z) ? stored.position : { x: 0, z: 0 },
      secretFound: stored.secretFound === true,
      completed: stored.completed === true,
      temple: stored.temple && Number.isFinite(stored.temple.x) && Number.isFinite(stored.temple.z) ? stored.temple : null
    };
  } catch {
    return { seed, regionVersion: REGION_VERSION, cells: {}, regions: [], names: {}, history: [], position: { x: 0, z: 0 }, secretFound: false, completed: false, temple: null };
  }
}

export function saveExploration(state) {
  try {
    localStorage.setItem(STORAGE_PREFIX + state.seed, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function revealLocation(state, x, z) {
  const cellX = Math.floor(x / MAP_CELL_SIZE);
  const cellZ = Math.floor(z / MAP_CELL_SIZE);
  const region = regionAt(x, z, state.seed);
  const regionKey = `${region.x}:${region.z}`;
  let newCell = false;
  for (let offsetZ = -1; offsetZ <= 1; offsetZ++) {
    for (let offsetX = -1; offsetX <= 1; offsetX++) {
      const cellKey = `${cellX + offsetX}:${cellZ + offsetZ}`;
      if (!state.cells[cellKey]) newCell = true;
      state.cells[cellKey] = true;
    }
  }
  const newRegion = !state.regions.includes(regionKey);
  const secret = secretLocation(state.seed);
  const foundSecret = !state.secretFound && Math.hypot(x - secret.x, z - secret.z) <= SECRET_RADIUS;
  if (newRegion) {
    state.regions.push(regionKey);
    (state.history ??= []).push({ region: regionKey });
  }
  if (foundSecret) state.secretFound = true;
  state.position = { x, z };
  return { changed: newCell || newRegion || foundSecret, newRegion, foundSecret };
}