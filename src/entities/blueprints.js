// Shared by the world and the blueprint editor; cells are [x, y, z] grid coordinates, y = 0 on the ground.
export const GRID_RADIUS = 4;
export const LAYERS = 6;
export const MAX_BLOCKS = 40;
export const MAX_NAME_LENGTH = 32;
const STORAGE_KEY = 'fieldOfWhite.blueprints.v1';

const cellKey = ([x, y, z]) => `${x},${y},${z}`;
const touching = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) === 1;
const BUILD_LORE = {
  tower: 'A lookout for spotting wandering stars before they settle in the snow.',
  pavilion: 'A gathering place where penguins invite the northern lights to dance.',
  'L wall': 'It keeps the wind off lunch. This is its entire, very practical purpose.',
  arch: 'A lucky doorway said to make every journey home a little shorter.',
  stair: 'A staircase for reaching wishes caught just above the ice.',
  zigzag: 'A winding charm that confuses bad weather on its way to the colony.',
  'H hall': 'A meeting place whose ice beams carry whispers to distant friends.',
  'ring fort': 'A circle of ice where the colony keeps its dreams safe overnight.',
  'T wall': 'A frostward that catches stray snowflakes and turns them into luck.'
};

export function makeBlueprint(name, coordinates) {
  const unique = [...new Map(coordinates.map(cell => [cell.join(':'), cell])).values()];
  const rootIndex = unique.reduce((best, cell, index) => cell[1] < unique[best][1] ? index : best, 0);
  const [root] = unique.splice(rootIndex, 1);
  const nodes = [{ x: root[0], y: root[1], z: root[2], parent: -1 }];
  const remaining = unique;
  while (remaining.length) {
    const index = remaining.findIndex(([x, y, z]) => nodes.some(node => Math.abs(node.x - x) + Math.abs(node.y - y) + Math.abs(node.z - z) === 1));
    if (index < 0) throw new Error(`Disconnected penguin build blueprint: ${name}`);
    const [x, y, z] = remaining.splice(index, 1)[0];
    const parent = nodes.findIndex(node => Math.abs(node.x - x) + Math.abs(node.y - y) + Math.abs(node.z - z) === 1);
    nodes.push({ x, y, z, parent });
  }
  return { name, nodes };
}

export const BUILT_IN_BLUEPRINTS = [
  makeBlueprint('tower', [[0, 0, 0], [0, 1, 0], [0, 2, 0]]),
  makeBlueprint('pavilion', [
    ...[-1, 1].flatMap(x => [-1, 1].flatMap(z => [[x, 0, z], [x, 1, z]])),
    ...[-1, 0, 1].flatMap(x => [-1, 0, 1].filter(z => Math.abs(x) === 1 || Math.abs(z) === 1).map(z => [x, 2, z]))
  ]),
  makeBlueprint('L wall', [
    ...[0, 1, 2, 3].flatMap(x => [[x, 0, 0], [x, 1, 0]]),
    [0, 0, 1], [0, 0, 2]
  ]),
  makeBlueprint('arch', [
    ...[-1, 1].flatMap(x => [[x, 0, 0], [x, 1, 0]]),
    [-1, 2, 0], [0, 2, 0], [1, 2, 0]
  ]),
  makeBlueprint('stair', [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 0, 0], [1, 1, 0], [2, 0, 0]]),
  makeBlueprint('zigzag', [
    [0, 0, 0], [1, 0, 0], [1, 0, 1], [2, 0, 1], [2, 0, 2], [3, 0, 2],
    [0, 1, 0], [2, 1, 1], [3, 1, 2]
  ]),
  makeBlueprint('H hall', [
    ...[-1, 1].flatMap(x => [[x, 0, 0], [x, 1, 0], [x, 2, 0]]),
    [0, 1, 0]
  ]),
  makeBlueprint('ring fort', [
    ...[-1, 0, 1].flatMap(x => [-1, 0, 1].filter(z => Math.abs(x) === 1 || Math.abs(z) === 1).map(z => [x, 0, z])),
    [-1, 1, -1], [0, 1, -1], [1, 1, -1]
  ]),
  makeBlueprint('T wall', [
    ...[-2, -1, 0, 1, 2].map(x => [x, 0, 0]),
    [-1, 1, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [0, 0, 2]
  ])
].map(blueprint => ({ ...blueprint, lore: BUILD_LORE[blueprint.name] }));

export const TEMPLE_BLUEPRINT = { ...makeBlueprint("Solomon's Temple", [
  ...[-3, -2, -1, 0, 1, 2, 3].flatMap(x => [[x, 0, -1], [x, 0, 1]]),
  [-3, 0, 0], [-1, 0, 0],
  ...[-3, -1, 1, 3].flatMap(x => [[x, 1, -1], [x, 1, 1]]),
  [3, 2, -1], [3, 2, 1]
]), lore: 'A mysterious doorway whose magic may lead the ducks back home.' };

function normalizedCells(nodes) {
  const minX = Math.min(...nodes.map(node => node.x));
  const minZ = Math.min(...nodes.map(node => node.z));
  return nodes.map(node => `${node.x - minX}:${node.y}:${node.z - minZ}`).sort().join('|');
}

export function isTempleBlueprint(blueprint) {
  return blueprint?.nodes?.length === TEMPLE_BLUEPRINT.nodes.length && normalizedCells(blueprint.nodes) === normalizedCells(TEMPLE_BLUEPRINT.nodes);
}

// Cells reachable face-to-face from the root block (the lowest cell, first in list order).
export function connectedKeys(cells) {
  if (!cells.length) return new Set();
  const root = cells.reduce((best, cell) => cell[1] < best[1] ? cell : best);
  const reached = new Set([cellKey(root)]);
  const queue = [root];
  while (queue.length) {
    const cell = queue.pop();
    for (const next of cells) {
      if (reached.has(cellKey(next)) || !touching(cell, next)) continue;
      reached.add(cellKey(next));
      queue.push(next);
    }
  }
  return reached;
}

// Returns { cells } with duplicates removed, or { error } describing why penguins could not build it.
export function validateCells(raw) {
  if (!Array.isArray(raw)) return { error: 'Invalid blueprint.' };
  const cells = [];
  const seen = new Set();
  for (const cell of raw) {
    if (!Array.isArray(cell) || cell.length !== 3 || !cell.every(Number.isInteger)) return { error: 'Invalid blueprint.' };
    const [x, y, z] = cell;
    if (Math.abs(x) > GRID_RADIUS || Math.abs(z) > GRID_RADIUS || y < 0 || y >= LAYERS) return { error: 'Blueprint is outside the grid.' };
    if (seen.has(cellKey(cell))) continue;
    seen.add(cellKey(cell));
    cells.push([x, y, z]);
  }
  if (!cells.length) return { error: 'Add at least one block.' };
  if (cells.length > MAX_BLOCKS) return { error: `Use at most ${MAX_BLOCKS} blocks.` };
  if (!cells.some(cell => cell[1] === 0)) return { error: 'Place at least one block on the ground layer.' };
  if (connectedKeys(cells).size !== cells.length) return { error: 'Every block must touch another block face to face.' };
  return { cells };
}

export function createBlueprintId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Saved blueprints that pass validation, each with `nodes` ready for colonies to build.
export function loadCustomBlueprints() {
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(stored)) return [];
  return stored.flatMap(entry => {
    const name = typeof entry?.name === 'string' ? entry.name.trim().slice(0, MAX_NAME_LENGTH) : '';
    const { cells } = validateCells(entry?.cells);
    if (!name || !cells || typeof entry.id !== 'string') return [];
    return [{ id: entry.id, name, cells, nodes: makeBlueprint(name, cells).nodes }];
  });
}

// Returns false when the browser refuses the write (private mode, quota).
export function saveCustomBlueprints(blueprints) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(blueprints.map(({ id, name, cells }) => ({ id, name, cells }))));
    return true;
  } catch {
    return false;
  }
}
