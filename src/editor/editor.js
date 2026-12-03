import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ArrowLeft, ChevronLeft, ChevronRight, FilePlus2, Trash2, Eraser, createElement } from 'lucide';
import './editor.css';
import {
  BUILT_IN_BLUEPRINTS, TEMPLE_BLUEPRINT, GRID_RADIUS, LAYERS, MAX_BLOCKS, MAX_NAME_LENGTH,
  connectedKeys, createBlueprintId, loadCustomBlueprints, saveCustomBlueprints, validateCells
} from '../entities/blueprints.js';
import { ACTIVE_SEED_KEY, loadExploration } from '../world/exploration.js';

const key = (x, y, z) => `${x},${y},${z}`;
const SPAN = GRID_RADIUS * 2 + 1;

const cells = new Map();
let layer = 0;
let editingId = null;
let message = '';
let collection = 'built-in';
let savedDraft = '';

const layersEl = document.querySelector('#layers');
const gridEl = document.querySelector('#grid');
const previewEl = document.querySelector('#preview');
const statusEl = document.querySelector('#status');
const savedEl = document.querySelector('#saved');
const nameInput = document.querySelector('#nameInput');
nameInput.maxLength = MAX_NAME_LENGTH;
document.querySelector('.back-link').prepend(createElement(ArrowLeft, { 'aria-hidden': 'true' }));
document.querySelector('#newButton').prepend(createElement(FilePlus2, { 'aria-hidden': 'true' }));
document.querySelector('#clearButton').append(createElement(Eraser, { 'aria-hidden': 'true' }));
document.querySelector('#portfolioPrevious').append(createElement(ChevronLeft, { 'aria-hidden': 'true' }));
document.querySelector('#portfolioNext').append(createElement(ChevronRight, { 'aria-hidden': 'true' }));

function draftSignature() {
  return JSON.stringify([nameInput.value, [...cells.keys()].sort()]);
}

function canReplaceDraft() {
  return draftSignature() === savedDraft || confirm('Discard your unsaved changes?');
}

savedDraft = draftSignature();

const layerButtons = Array.from({ length: LAYERS }, (_, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.addEventListener('click', () => {
    layer = index;
    render();
  });
  layersEl.append(button);
  return button;
});

const cellButtons = [];
for (let z = -GRID_RADIUS; z <= GRID_RADIUS; z++) {
  for (let x = -GRID_RADIUS; x <= GRID_RADIUS; x++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cell';
    button.dataset.x = x;
    button.dataset.z = z;
    button.setAttribute('aria-label', `Column ${x}, row ${z}`);
    gridEl.append(button);
    cellButtons.push(button);
  }
}
gridEl.style.gridTemplateColumns = `repeat(${SPAN}, 1fr)`;

gridEl.addEventListener('click', event => {
  const button = event.target.closest('.cell');
  if (!button) return;
  const x = Number(button.dataset.x);
  const z = Number(button.dataset.z);
  const id = key(x, layer, z);
  if (cells.has(id)) {
    cells.delete(id);
    message = '';
  } else if (cells.size >= MAX_BLOCKS) {
    message = `Limit reached: ${MAX_BLOCKS} blocks.`;
  } else {
    cells.set(id, [x, layer, z]);
    message = '';
  }
  render();
});

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor('#d9e7ed');
previewEl.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(3, 9, 12);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.5, 0);
controls.enableDamping = true;
controls.update();

scene.add(new THREE.HemisphereLight('#eff8ff', '#9daeb1', 2.4));
const sun = new THREE.DirectionalLight('#fff4d6', 2.4);
sun.position.set(-6, 12, 8);
scene.add(sun);
scene.add(new THREE.GridHelper(SPAN, SPAN, '#6f8f9d', '#a9bfc8'));

const blockGeometry = new THREE.BoxGeometry(0.94, 0.94, 0.94);
const blockMaterial = new THREE.MeshStandardMaterial({ color: '#8ecbe0', transparent: true, opacity: 0.82, roughness: 0.2 });
const looseMaterial = new THREE.MeshStandardMaterial({ color: '#d9534f', transparent: true, opacity: 0.82, roughness: 0.2 });
const blocks = new THREE.Group();
scene.add(blocks);

function resizePreview() {
  const { clientWidth, clientHeight } = previewEl;
  if (!clientWidth || !clientHeight) return;
  renderer.setSize(clientWidth, clientHeight);
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resizePreview).observe(previewEl);

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

function render() {
  const list = [...cells.values()];
  const connected = connectedKeys(list);
  const { error } = validateCells(list);

  layerButtons.forEach((button, index) => {
    const count = list.filter(cell => cell[1] === index).length;
    button.textContent = index === 0 ? `Ground (${count})` : `${index} (${count})`;
    button.setAttribute('aria-pressed', String(index === layer));
  });

  for (const button of cellButtons) {
    const x = Number(button.dataset.x);
    const z = Number(button.dataset.z);
    const id = key(x, layer, z);
    const filled = cells.has(id);
    button.classList.toggle('on', filled && connected.has(id));
    button.classList.toggle('loose', filled && !connected.has(id));
    button.classList.toggle('support', !filled && layer > 0 && cells.has(key(x, layer - 1, z)));
    button.setAttribute('aria-pressed', String(filled));
  }

  blocks.clear();
  for (const [x, y, z] of list) {
    const mesh = new THREE.Mesh(blockGeometry, connected.has(key(x, y, z)) ? blockMaterial : looseMaterial);
    mesh.position.set(x, y + 0.5, z);
    blocks.add(mesh);
  }

  const summary = `${list.length}/${MAX_BLOCKS} blocks.${list.length && error ? ` ${error}` : ''}`;
  statusEl.textContent = message ? `${message} ${summary}` : summary;
}

function drawThumbnail(coordinates) {
  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 120;
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  const projected = coordinates.map(([x, y, z]) => ({ x: (x - z) * 10, y: (x + z) * 5 - y * 10, depth: x + z + y * 0.01 }));
  const minX = Math.min(...projected.map(point => point.x - 10));
  const maxX = Math.max(...projected.map(point => point.x + 10));
  const minY = Math.min(...projected.map(point => point.y - 5));
  const maxY = Math.max(...projected.map(point => point.y + 15));
  const scale = Math.min(1.5, 150 / (maxX - minX), 96 / (maxY - minY));
  context.translate(90 - (minX + maxX) * scale / 2, 60 - (minY + maxY) * scale / 2);
  context.scale(scale, scale);
  for (const point of projected.sort((first, second) => first.depth - second.depth)) {
    for (const [color, points] of [
      ['#b5e5e3', [[0, -5], [10, 0], [0, 5], [-10, 0]]],
      ['#75bac1', [[-10, 0], [0, 5], [0, 15], [-10, 10]]],
      ['#95d4d7', [[10, 0], [0, 5], [0, 15], [10, 10]]]
    ]) {
      context.beginPath();
      points.forEach(([x, y], index) => index ? context.lineTo(point.x + x, point.y + y) : context.moveTo(point.x + x, point.y + y));
      context.closePath();
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = '#6eafb2';
      context.lineWidth = 0.5;
      context.stroke();
    }
  }
  return canvas;
}

function renderSaved() {
  const seed = sessionStorage.getItem(ACTIVE_SEED_KEY);
  const discovered = Boolean(seed && loadExploration(seed).secretFound);
  document.querySelector('[data-collection="discovered"]').hidden = !discovered;
  if (!discovered && collection === 'discovered') collection = 'built-in';
  const designs = collection === 'saved' ? loadCustomBlueprints() : collection === 'discovered' ? [TEMPLE_BLUEPRINT] : BUILT_IN_BLUEPRINTS;
  document.querySelectorAll('[data-collection]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.collection === collection)));
  savedEl.replaceChildren();
  if (!designs.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'No saved blueprints yet.';
    savedEl.append(empty);
    return;
  }
  for (const blueprint of designs) {
    const coordinates = blueprint.cells ?? blueprint.nodes.map(node => [node.x, node.y, node.z]);
    const item = document.createElement('li');
    item.classList.toggle('editing', Boolean(blueprint.id) && blueprint.id === editingId);
    const label = document.createElement('span');
    label.className = 'design-name';
    label.textContent = blueprint.name;
    const count = document.createElement('span');
    count.className = 'design-count';
    count.textContent = `${coordinates.length} blocks`;
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'design-load';
    load.classList.toggle('has-lore', Boolean(blueprint.lore));
    load.setAttribute('aria-label', `Load ${blueprint.name}`);
    load.append(drawThumbnail(coordinates), label, count);
    if (blueprint.lore) {
      const lore = document.createElement('span');
      lore.className = 'design-lore';
      lore.id = `design-lore-${collection}-${designs.indexOf(blueprint)}`;
      lore.textContent = blueprint.lore;
      load.setAttribute('aria-describedby', lore.id);
      load.append(lore);
    }
    load.addEventListener('click', () => {
      if (!canReplaceDraft()) return;
      cells.clear();
      for (const cell of coordinates) cells.set(key(...cell), cell);
      editingId = blueprint.id ?? null;
      nameInput.value = blueprint.id ? blueprint.name : `My ${blueprint.name}`;
      layer = 0;
      message = '';
      savedDraft = draftSignature();
      render();
      savedEl.querySelectorAll('li').forEach(card => card.classList.toggle('editing', card === item));
    });
    item.append(load);
    if (blueprint.id) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'design-delete';
      remove.title = 'Delete blueprint';
      remove.setAttribute('aria-label', `Delete ${blueprint.name}`);
      remove.append(createElement(Trash2, { 'aria-hidden': 'true' }));
      remove.addEventListener('click', () => {
        if (!confirm(`Delete "${blueprint.name}"?`)) return;
        if (!saveCustomBlueprints(loadCustomBlueprints().filter(entry => entry.id !== blueprint.id))) {
          message = 'Could not delete: browser storage is unavailable.';
          render();
          return;
        }
        if (editingId === blueprint.id) editingId = null;
        message = '';
        render();
        renderSaved();
      });
      item.append(remove);
    }
    savedEl.append(item);
  }
}

document.querySelectorAll('[data-collection]').forEach(button => button.addEventListener('click', () => {
  collection = button.dataset.collection;
  renderSaved();
}));
document.querySelector('#portfolioPrevious').addEventListener('click', () => savedEl.scrollBy({ left: -savedEl.clientWidth * 0.8, behavior: 'smooth' }));
document.querySelector('#portfolioNext').addEventListener('click', () => savedEl.scrollBy({ left: savedEl.clientWidth * 0.8, behavior: 'smooth' }));

document.querySelector('#saveForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = nameInput.value.trim().slice(0, MAX_NAME_LENGTH);
  const { cells: valid, error } = validateCells([...cells.values()]);
  if (!name) {
    message = 'Give the blueprint a name.';
  } else if (error) {
    message = error;
  } else {
    const saved = loadCustomBlueprints();
    const entry = { id: createBlueprintId(), name, cells: valid };
    // A fresh id on every save lets colonies that already built the old version build the new one.
    const index = saved.findIndex(item => item.id === editingId || item.name.toLowerCase() === name.toLowerCase());
    if (index >= 0) saved[index] = entry;
    else saved.push(entry);
    if (saveCustomBlueprints(saved)) {
      editingId = entry.id;
      savedDraft = draftSignature();
      collection = 'saved';
      message = 'Saved.';
    } else {
      message = 'Could not save: browser storage is unavailable.';
    }
  }
  render();
  renderSaved();
});

document.querySelector('#newButton').addEventListener('click', () => {
  if (!canReplaceDraft()) return;
  cells.clear();
  editingId = null;
  nameInput.value = '';
  layer = 0;
  message = '';
  savedDraft = draftSignature();
  render();
  renderSaved();
});

document.querySelector('#clearButton').addEventListener('click', () => {
  cells.clear();
  message = '';
  render();
});

window.addEventListener('storage', renderSaved);

// Inside the world's overlay, "back" closes the overlay instead of navigating the frame.
if (window.parent !== window) {
  const requestClose = () => parent.postMessage({ type: 'close-blueprint-editor' }, location.origin);
  document.querySelector('.back-link').addEventListener('click', event => {
    event.preventDefault();
    requestClose();
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') requestClose();
  });
}

resizePreview();
render();
renderSaved();
animate();
