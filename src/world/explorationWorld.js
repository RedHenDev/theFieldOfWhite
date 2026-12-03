import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { heightAt } from './terrain.js';
import { ACTIVE_SEED_KEY, loadExploration, regionAt, regionName, revealLocation, saveExploration, secretLocation } from './exploration.js';
import { TEMPLE_BLUEPRINT } from '../entities/blueprints.js';
import { anchorBlock, iceBlocks, makeIceBlock, stapleBlock } from '../entities/iceBlocks.js';
import { playRegionDiscovery } from '../audio/sounds.js';
import { clearRegionGlow, showRegionGlow, updateRegionGlow } from './regionGlow.js';

let state = null;
let landmark = null;
let portal = null;
let toastTimer = 0;

function showDiscovery(text) {
  let toast = document.querySelector('.exploration-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'exploration-toast';
    toast.setAttribute('role', 'status');
    document.querySelector('#app').append(toast);
  }
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4500);
}

function createLandmark(seed) {
  const location = secretLocation(seed);
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#b7e5df', roughness: 0.65, emissive: '#3d9189', emissiveIntensity: 0.18 });
  const crystal = new THREE.MeshStandardMaterial({ color: '#a5eee1', emissive: '#5bd7c5', emissiveIntensity: 0.7, roughness: 0.25 });
  const pillarGeometry = new THREE.BoxGeometry(4, 12, 4);
  for (const [x, z] of [[-12, -9], [12, -9], [-12, 9], [12, 9]]) {
    const pillar = new THREE.Mesh(pillarGeometry, stone);
    pillar.position.set(x, 6, z);
    group.add(pillar);
  }
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(4, 0), crystal);
  beacon.position.y = 11;
  group.add(beacon);
  group.position.set(location.x, heightAt(location.x, location.z), location.z);
  scene.add(group);
  return group;
}

function restoreTemple(temple) {
  const yaw = temple.yaw ?? 0;
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const blocks = [];
  for (const node of TEMPLE_BLUEPRINT.nodes) {
    const offset = new THREE.Vector3(node.x * 5.2, 0, node.z * 5.2).applyQuaternion(rotation);
    const block = makeIceBlock(temple.x + offset.x, temple.z + offset.z, () => 0);
    iceBlocks.push(block);
    if (node.parent < 0) anchorBlock(block, yaw);
    else {
      const parent = TEMPLE_BLUEPRINT.nodes[node.parent];
      stapleBlock(block, blocks[node.parent], (node.x - parent.x) * 5.2, (node.z - parent.z) * 5.2, false, (node.y - parent.y) * 5.2, false);
    }
    block.placedSlot = 'temple';
    blocks.push(block);
  }
}

function removePortal() {
  if (!portal) return;
  scene.remove(portal);
  portal.traverse(object => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  portal = null;
}

function createPortal(temple) {
  removePortal();
  portal = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.45, 12, 48), new THREE.MeshBasicMaterial({ color: '#b7fff0' }));
  const light = new THREE.Mesh(new THREE.CircleGeometry(6.6, 48), new THREE.MeshBasicMaterial({ color: '#6be6ce', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  portal.add(ring, light);
  portal.position.set(temple.x, heightAt(temple.x, temple.z) + 10, temple.z);
  portal.rotation.y = temple.yaw ?? 0;
  scene.add(portal);
}

export function startExploration(seed, x, z) {
  removePortal();
  clearRegionGlow();
  if (landmark) {
    scene.remove(landmark);
    const geometries = new Set();
    const materials = new Set();
    landmark.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
  }
  state = loadExploration(seed);
  try { sessionStorage.setItem(ACTIVE_SEED_KEY, seed); } catch {}
  landmark = createLandmark(seed);
  if (state.temple) restoreTemple(state.temple);
  if (state.temple && !state.completed) createPortal(state.temple);
  const result = revealLocation(state, x, z);
  saveExploration(state);
  if (result.newRegion) {
    playRegionDiscovery();
    showRegionGlow(x, z);
  }
}

export function updateExploration(x, z) {
  if (!state) return;
  updateRegionGlow();
  if (portal) portal.scale.setScalar(1 + Math.sin(performance.now() * 0.003) * 0.04);
  const result = revealLocation(state, x, z);
  if (!result.changed) return;
  saveExploration(state);
  if (result.newRegion) {
    playRegionDiscovery();
    showRegionGlow(x, z);
  }
  if (result.foundSecret) showDiscovery('A forgotten place. A blueprint has been found.');
  else if (result.newRegion) {
    const region = regionAt(x, z, state.seed);
    const key = `${region.x}:${region.z}`;
    showDiscovery(`New region: ${state.names[key] || regionName(state.seed, region.x, region.z)}`);
  }
}

export function getExplorationState() { return state; }

export function saveCurrentExploration() {
  if (state) saveExploration(state);
}

export function recordTemple(x, z, yaw = 0) {
  if (!state?.secretFound || state.temple) return false;
  state.temple = { x, z, yaw };
  createPortal(state.temple);
  saveExploration(state);
  showDiscovery('The temple is complete. The ducks are coming.');
  return true;
}

export function completeExploration() {
  if (!state || state.completed) return;
  state.completed = true;
  removePortal();
  saveExploration(state);
  showDiscovery('The ducks have found their way home.');
}

window.addEventListener('storage', event => {
  if (state && event.key === `fieldOfWhite.exploration.v1:${state.seed}`) state = loadExploration(state.seed);
});