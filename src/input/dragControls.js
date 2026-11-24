import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { camera, controls, renderer } from '../core/scene.js';
import { DRAG_MAX_SPEED, iceBlocks } from '../entities/iceBlocks.js';

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
let draggedBlock = null;
let lastDragPoint = null;

function updatePointer(event) {
  pointer.x = (event.clientX / innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / innerHeight) * 2 + 1;
}

export function initDragControls() {
  const canvas = renderer.domElement;

  canvas.addEventListener('contextmenu', event => event.preventDefault());

  canvas.addEventListener('pointerdown', event => {
    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(iceBlocks.map(block => block.mesh));
    if (!hits.length) return;
    draggedBlock = iceBlocks.find(block => block.mesh === hits[0].object);
    if (!draggedBlock) return;
    draggedBlock.dragging = true;
    controls.enabled = false;
    dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), draggedBlock.mesh.position);
    raycaster.ray.intersectPlane(dragPlane, dragPoint);
    draggedBlock.dragOffset = draggedBlock.mesh.position.clone().sub(dragPoint);
    draggedBlock.dragTarget = dragPoint.clone().add(draggedBlock.dragOffset);
    lastDragPoint = dragPoint.clone();
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', event => {
    if (!draggedBlock) return;
    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) return;
    const delta = dragPoint.clone().sub(lastDragPoint);
    draggedBlock.dragTarget.copy(dragPoint).add(draggedBlock.dragOffset);
    draggedBlock.body.wakeUp();
    const impulseScale = 22;
    draggedBlock.body.applyImpulse(new CANNON.Vec3(delta.x * impulseScale, 0, delta.z * impulseScale), draggedBlock.body.position);
    draggedBlock.body.velocity.x = THREE.MathUtils.clamp(draggedBlock.body.velocity.x, -DRAG_MAX_SPEED, DRAG_MAX_SPEED);
    draggedBlock.body.velocity.z = THREE.MathUtils.clamp(draggedBlock.body.velocity.z, -DRAG_MAX_SPEED, DRAG_MAX_SPEED);
    draggedBlock.body.angularVelocity.set(0, 0, 0);
    draggedBlock.bodyYaw -= delta.x * 0.012 + delta.z * 0.004;
    lastDragPoint.copy(dragPoint);
  });

  canvas.addEventListener('pointerup', event => {
    if (draggedBlock) {
      draggedBlock.dragging = false;
      draggedBlock = null;
    }
    controls.enabled = true;
    if (canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
  });
}
