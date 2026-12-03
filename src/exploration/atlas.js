import { ArrowLeft, Crosshair, Maximize2, Minus, Plus, createElement } from 'lucide';
import { ACTIVE_SEED_KEY, MAP_CELL_SIZE, journalEntry, loadExploration, regionAt, regionName, regionPolygon, regionSite, saveExploration, secretLocation } from '../world/exploration.js';
import { hashSeed } from '../utils/random.js';
import { terrainHeight } from '../world/noise.js';
import './atlas.css';

const seed = sessionStorage.getItem(ACTIVE_SEED_KEY) || '';
let state = loadExploration(seed);
let selected = state.regions.at(-1) || null;
let scale = 32;
let centerX = 0;
let centerZ = 0;
let drag = null;
let fitted = false;
let needsFit = false;
const canvas = document.querySelector('#map');
const context = canvas.getContext('2d');
const regionList = document.querySelector('#regionList');
const nameInput = document.querySelector('#regionName');
const renameStatus = document.querySelector('#renameStatus');
const journal = document.querySelector('#journal');
const clueLegend = document.querySelector('#clueLegend');
const hash = hashSeed(seed);
const terrainTiles = new Map();
const regionShapes = new Map();
const TILE_DETAIL = 4;

document.querySelector('.back-link').prepend(createElement(ArrowLeft, { 'aria-hidden': 'true' }));
for (const [selector, icon] of [['#zoomOut', Minus], ['#zoomIn', Plus], ['#fitMap', Maximize2], ['#locate', Crosshair]]) {
  document.querySelector(selector).append(createElement(icon, { 'aria-hidden': 'true' }));
}
document.querySelector('#worldSeed').textContent = seed || 'No world selected';

function displayName(key) {
  const [x, z] = key.split(':').map(Number);
  return state.names[key] || regionName(seed, x, z);
}

function dimensions() { return { width: canvas.clientWidth, height: canvas.clientHeight }; }
function toScreen(x, z) {
  const { width, height } = dimensions();
  return { x: width / 2 + (x - centerX) * scale, y: height / 2 + (z - centerZ) * scale };
}

function showClue() { return state.history.length >= 12 || state.secretFound; }

function terrainTile(x, z) {
  const key = `${x}:${z}`;
  if (terrainTiles.has(key)) return terrainTiles.get(key);
  const heights = Array.from({ length: TILE_DETAIL + 1 }, (_, row) =>
    Array.from({ length: TILE_DETAIL + 1 }, (_, column) => terrainHeight(hash,
      (x + column / TILE_DETAIL) * MAP_CELL_SIZE,
      (z + row / TILE_DETAIL) * MAP_CELL_SIZE)));
  const contours = [];
  for (let row = 0; row < TILE_DETAIL; row++) {
    for (let column = 0; column < TILE_DETAIL; column++) {
      const corners = [
        [column, row, heights[row][column]],
        [column + 1, row, heights[row][column + 1]],
        [column + 1, row + 1, heights[row + 1][column + 1]],
        [column, row + 1, heights[row + 1][column]]
      ];
      const low = Math.min(...corners.map(corner => corner[2]));
      const high = Math.max(...corners.map(corner => corner[2]));
      for (let level = Math.ceil(low / 2) * 2; level < high; level += 2) {
        const points = [];
        for (let edge = 0; edge < 4; edge++) {
          const first = corners[edge];
          const second = corners[(edge + 1) % 4];
          if ((first[2] < level) === (second[2] < level)) continue;
          const fraction = (level - first[2]) / (second[2] - first[2]);
          points.push([(first[0] + (second[0] - first[0]) * fraction) / TILE_DETAIL, (first[1] + (second[1] - first[1]) * fraction) / TILE_DETAIL]);
        }
        for (let index = 0; index + 1 < points.length; index += 2) contours.push({ first: points[index], second: points[index + 1], major: level % 10 === 0 });
      }
    }
  }
  const tile = { heights, contours };
  terrainTiles.set(key, tile);
  return tile;
}

function shapeFor(key) {
  if (!regionShapes.has(key)) {
    const [x, z] = key.split(':').map(Number);
    regionShapes.set(key, regionPolygon(seed, x, z));
  }
  return regionShapes.get(key);
}

function fit() {
  const cells = Object.keys(state.cells).map(key => key.split(':').map(Number)).filter(cell => cell.every(Number.isFinite));
  if (!cells.length) cells.push([0, 0]);
  if (showClue()) {
    const secret = secretLocation(seed);
    cells.push([Math.floor(secret.x / MAP_CELL_SIZE), Math.floor(secret.z / MAP_CELL_SIZE)]);
  }
  if (state.temple) cells.push([Math.floor(state.temple.x / MAP_CELL_SIZE), Math.floor(state.temple.z / MAP_CELL_SIZE)]);
  const minX = Math.min(...cells.map(cell => cell[0])) - 0.5;
  const maxX = Math.max(...cells.map(cell => cell[0])) + 1.5;
  const minZ = Math.min(...cells.map(cell => cell[1])) - 0.5;
  const maxZ = Math.max(...cells.map(cell => cell[1])) + 1.5;
  const { width, height } = dimensions();
  centerX = (minX + maxX) / 2;
  centerZ = (minZ + maxZ) / 2;
  scale = Math.max(2, Math.min(96, (width - 40) / (maxX - minX), (height - 40) / (maxZ - minZ)));
  draw();
}

function draw() {
  const { width, height } = dimensions();
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.fillStyle = '#dceae6';
  context.fillRect(0, 0, width, height);
  for (const key of Object.keys(state.cells)) {
    const [x, z] = key.split(':').map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const point = toScreen(x, z);
    if (point.x + scale < 0 || point.y + scale < 0 || point.x > width || point.y > height) continue;
    const tile = terrainTile(x, z);
    const part = scale / TILE_DETAIL;
    for (let row = 0; row < TILE_DETAIL; row++) {
      for (let column = 0; column < TILE_DETAIL; column++) {
        const elevation = tile.heights[row][column];
        const slope = tile.heights[row][column + 1] - tile.heights[row + 1][column];
        const shade = Math.max(0, Math.min(1, (elevation + 10) / 35));
        const light = Math.max(-8, Math.min(8, slope * 1.4));
        const red = Math.round(213 + shade * 33 + light);
        const green = Math.round(229 + shade * 21 + light);
        const blue = Math.round(224 + shade * 21 + light);
        context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
        context.fillRect(point.x + column * part, point.y + row * part, part + 0.5, part + 0.5);
      }
    }
    if (scale >= 4) {
      for (const contour of tile.contours) {
        context.strokeStyle = contour.major ? 'rgba(77, 132, 122, .56)' : 'rgba(97, 150, 137, .32)';
        context.lineWidth = contour.major ? 1 : 0.65;
        context.beginPath();
        context.moveTo(point.x + contour.first[0] * scale, point.y + contour.first[1] * scale);
        context.lineTo(point.x + contour.second[0] * scale, point.y + contour.second[1] * scale);
        context.stroke();
      }
    }
  }
  const labels = [];
  const orderedRegions = [...state.regions].sort((first, second) => Number(second === selected) - Number(first === selected));
  for (const key of orderedRegions) {
    const [x, z] = key.split(':').map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const polygon = shapeFor(key);
    if (!polygon.length) continue;
    context.strokeStyle = key === selected ? '#df8874' : '#72aaa0';
    context.lineWidth = key === selected ? 2 : 1;
    context.setLineDash([6, 4]);
    context.beginPath();
    polygon.forEach(([worldX, worldZ], index) => {
      const point = toScreen(worldX / MAP_CELL_SIZE, worldZ / MAP_CELL_SIZE);
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.closePath();
    context.stroke();
    context.setLineDash([]);
    if (scale >= 8) {
      const site = regionSite(seed, x, z);
      const point = toScreen(site.x / MAP_CELL_SIZE, site.z / MAP_CELL_SIZE);
      if (point.x >= 0 && point.x < width - 10 && point.y >= 10 && point.y < height) {
        context.fillStyle = '#285a57';
        context.font = '600 11px Avenir Next, sans-serif';
        const label = displayName(key);
        const labelWidth = Math.min(context.measureText(label).width, 140, width - point.x - 8);
        const box = { left: point.x + 6, right: point.x + 6 + labelWidth, top: point.y - 7, bottom: point.y + 6 };
        if (!labels.some(other => box.left < other.right + 5 && box.right + 5 > other.left && box.top < other.bottom + 5 && box.bottom + 5 > other.top)) {
          context.fillText(label, box.left, point.y + 4, labelWidth);
          labels.push(box);
        }
      }
    }
  }
  if (showClue()) {
    const secret = secretLocation(seed);
    const point = toScreen(secret.x / MAP_CELL_SIZE, secret.z / MAP_CELL_SIZE);
    context.fillStyle = '#cb7968';
    context.beginPath();
    context.arc(point.x, point.y, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#fff';
    context.textAlign = 'center';
    context.font = 'bold 12px sans-serif';
    context.fillText(state.secretFound ? '*' : '?', point.x, point.y + 4);
    context.textAlign = 'start';
  }
  if (state.temple) {
    const point = toScreen(state.temple.x / MAP_CELL_SIZE, state.temple.z / MAP_CELL_SIZE);
    context.fillStyle = '#b57636';
    context.fillRect(point.x - 6, point.y - 6, 12, 12);
    context.fillStyle = '#fff';
    context.font = 'bold 10px sans-serif';
    context.textAlign = 'center';
    context.fillText('T', point.x, point.y + 4);
    context.textAlign = 'start';
  }
  const location = toScreen(state.position.x / MAP_CELL_SIZE, state.position.z / MAP_CELL_SIZE);
  context.fillStyle = '#246c68';
  context.strokeStyle = '#fff';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(location.x, location.y, 5, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  const maxDistance = 110 * MAP_CELL_SIZE / scale;
  const distances = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
  const distance = distances.filter(value => value <= maxDistance).at(-1) || distances[0];
  const length = distance / MAP_CELL_SIZE * scale;
  context.strokeStyle = '#547e76';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(16, height - 19);
  context.lineTo(16 + length, height - 19);
  context.moveTo(16, height - 22);
  context.lineTo(16, height - 16);
  context.moveTo(16 + length, height - 22);
  context.lineTo(16 + length, height - 16);
  context.stroke();
  context.fillStyle = '#547e76';
  context.font = '600 10px Avenir Next, sans-serif';
  context.fillText(`${distance} units`, 16, height - 26);
}

function render() {
  if (selected && !state.regions.includes(selected)) selected = null;
  if (!selected) selected = state.regions.at(-1) || null;
  regionList.replaceChildren();
  for (const key of state.regions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = displayName(key);
    button.setAttribute('aria-pressed', String(key === selected));
    button.addEventListener('click', () => {
      selected = key;
      const [x, z] = key.split(':').map(Number);
      const site = regionSite(seed, x, z);
      centerX = site.x / MAP_CELL_SIZE;
      centerZ = site.z / MAP_CELL_SIZE;
      renameStatus.textContent = '';
      render();
    });
    regionList.append(button);
  }
  document.querySelector('#regionCount').textContent = `${state.regions.length} discovered`;
  nameInput.disabled = !selected;
  nameInput.value = selected ? displayName(selected) : '';
  journal.replaceChildren();
  state.history.forEach((visit, index) => {
    const entry = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = visit.name || displayName(visit.region);
    const text = document.createElement('p');
    text.textContent = journalEntry(seed, index);
    entry.append(title, text);
    journal.append(entry);
  });
  document.querySelector('#discovery').hidden = !state.secretFound;
  document.querySelector('#ending').hidden = !state.completed;
  clueLegend.hidden = !showClue();
  document.querySelector('#templeLegend').hidden = !state.temple;
  draw();
}

document.querySelector('#renameForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!selected || !name) { renameStatus.textContent = 'Enter a region name.'; return; }
  state.names[selected] = name;
  for (const visit of state.history) if (visit.region === selected && visit.name) visit.name = name;
  if (!saveExploration(state)) { renameStatus.textContent = 'Could not save this name.'; return; }
  renameStatus.textContent = 'Name saved.';
  render();
});

document.querySelector('#zoomOut').addEventListener('click', () => { scale = Math.max(2, scale / 1.4); draw(); });
document.querySelector('#zoomIn').addEventListener('click', () => { scale = Math.min(160, scale * 1.4); draw(); });
document.querySelector('#fitMap').addEventListener('click', fit);
document.querySelector('#locate').addEventListener('click', () => { centerX = state.position.x / MAP_CELL_SIZE; centerZ = state.position.z / MAP_CELL_SIZE; draw(); });
canvas.addEventListener('pointerdown', event => { drag = { x: event.clientX, y: event.clientY, centerX, centerZ, moved: false }; canvas.setPointerCapture(event.pointerId); });
canvas.addEventListener('pointermove', event => {
  if (!drag) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) > 4) drag.moved = true;
  centerX = drag.centerX - dx / scale;
  centerZ = drag.centerZ - dy / scale;
  draw();
});
canvas.addEventListener('pointerup', event => {
  if (!drag) return;
  if (!drag.moved) {
    const bounds = canvas.getBoundingClientRect();
    const x = centerX + (event.clientX - bounds.left - bounds.width / 2) / scale;
    const z = centerZ + (event.clientY - bounds.top - bounds.height / 2) / scale;
    const region = regionAt(x * MAP_CELL_SIZE, z * MAP_CELL_SIZE, seed);
    const key = `${region.x}:${region.z}`;
    if (state.regions.includes(key)) { selected = key; renameStatus.textContent = ''; render(); }
  }
  drag = null;
});
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('keydown', event => {
  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (!directions[event.key]) return;
  event.preventDefault();
  centerX += directions[event.key][0] * 2;
  centerZ += directions[event.key][1] * 2;
  draw();
});
new ResizeObserver(() => {
  if ((!fitted || needsFit) && canvas.clientWidth) { fitted = true; needsFit = false; fit(); }
  else draw();
}).observe(canvas);
window.addEventListener('storage', event => {
  if (event.key === `fieldOfWhite.exploration.v1:${seed}`) {
    const previous = state;
    state = loadExploration(seed);
    render();
    if (Object.keys(state.cells).length !== Object.keys(previous.cells).length || state.secretFound !== previous.secretFound || Boolean(state.temple) !== Boolean(previous.temple)) {
      if (canvas.clientWidth) fit();
      else needsFit = true;
    }
  }
});
if (window.parent !== window) {
  const close = () => parent.postMessage({ type: 'close-exploration' }, location.origin);
  document.querySelector('.back-link').addEventListener('click', event => { event.preventDefault(); close(); });
  window.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
}
render();