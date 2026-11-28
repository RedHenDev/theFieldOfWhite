import * as THREE from 'three';
import { camera, renderer } from '../core/scene.js';
import { activeActors } from '../entities/actors.js';

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const projected = new THREE.Vector3();
const cameraPosition = new THREE.Vector3();
let selected = null;
let pointerStart = null;
let frame;
let label;

export function initPenguinSelection(app) {
  frame = document.createElement('div');
  frame.className = 'penguin-selection';
  frame.hidden = true;
  label = document.createElement('span');
  label.className = 'penguin-name';
  frame.append(label);
  app.append(frame);

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  });
  canvas.addEventListener('pointermove', event => {
    if (pointerStart?.id === event.pointerId && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 5) {
      pointerStart.moved = true;
    }
  });
  canvas.addEventListener('pointercancel', () => { pointerStart = null; });
  canvas.addEventListener('pointerup', event => {
    if (!pointerStart || pointerStart.id !== event.pointerId) return;
    const isClick = !pointerStart.moved && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) <= 5;
    pointerStart = null;
    if (!isClick) return;

    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(activeActors.filter(actor => actor.mesh.visible).map(actor => actor.mesh), false);
    selected = hits.length ? activeActors.find(actor => actor.mesh === hits[0].object) : null;
    if (selected) label.textContent = selected.name;
  });
}

export function updatePenguinSelection() {
  if (!selected || !activeActors.includes(selected)) {
    selected = null;
    frame.hidden = true;
    return;
  }
  const mesh = selected.mesh;
  if (!mesh.visible) {
    frame.hidden = true;
    return;
  }

  camera.updateMatrixWorld();
  cameraPosition.copy(mesh.position).applyMatrix4(camera.matrixWorldInverse);
  projected.copy(mesh.position).project(camera);
  if (cameraPosition.z >= 0 || projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1.1 || Math.abs(projected.y) > 1.1) {
    frame.hidden = true;
    return;
  }

  const bounds = renderer.domElement.getBoundingClientRect();
  const height = camera.projectionMatrix.elements[5] * mesh.scale.y / -cameraPosition.z * bounds.height / 2;
  const width = height * mesh.scale.x / mesh.scale.y;
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
  frame.style.left = `${bounds.left + (projected.x + 1) * bounds.width / 2}px`;
  frame.style.top = `${bounds.top + (1 - projected.y) * bounds.height / 2}px`;
  frame.hidden = false;
  const centerX = bounds.left + (projected.x + 1) * bounds.width / 2;
  const halfLabelWidth = label.offsetWidth / 2;
  const labelCenterX = THREE.MathUtils.clamp(centerX, halfLabelWidth + 4, innerWidth - halfLabelWidth - 4);
  label.style.left = `calc(50% + ${labelCenterX - centerX}px)`;
  const nearTop = bounds.top + (1 - projected.y) * bounds.height / 2 - height / 2 < label.offsetHeight + 8;
  label.style.bottom = nearTop ? 'auto' : 'calc(100% + 4px)';
  label.style.top = nearTop ? 'calc(100% + 4px)' : 'auto';
}