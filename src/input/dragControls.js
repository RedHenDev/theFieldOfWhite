import * as THREE from 'three';
import { camera, renderer } from '../core/scene.js';
import { iceBlocks, touchBlock } from '../entities/iceBlocks.js';

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const pushDirection = new THREE.Vector3();
const pushTarget = new THREE.Vector3();
const hitNormal = new THREE.Vector3();
const localHit = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const enteredEdgeNormal = new THREE.Vector3();
let pushedBlock = null;
let latchedPushTarget = null;

function updatePointer(event) {
  pointer.x = (event.clientX / innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / innerHeight) * 2 + 1;
}

export function initDragControls() {
  const canvas = renderer.domElement;

  canvas.addEventListener('contextmenu', event => event.preventDefault());

  canvas.addEventListener('pointermove', event => {
    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(iceBlocks.map(block => block.mesh));
    const hoveredBlock = hits.length
      ? iceBlocks.find(block => block.mesh === hits[0].object)
      : null;

    if (pushedBlock && pushedBlock !== hoveredBlock) {
      pushedBlock.dragging = false;
      pushedBlock.dragTarget = null;
      pushedBlock.userDragging = false;
      pushedBlock = null;
      latchedPushTarget = null;
    }

    if (hoveredBlock && !hoveredBlock.userDragging) touchBlock(hoveredBlock);

    pushedBlock = hoveredBlock;
    if (!pushedBlock) return;

    pushedBlock.buildOwner = null;
    pushedBlock.userDragging = true;

    if (latchedPushTarget) {
      pushedBlock.dragging = true;
      pushedBlock.dragTarget = latchedPushTarget.clone();
      pushedBlock.body.wakeUp();
      return;
    }

    const hit = hits.find(entry => entry.object === pushedBlock.mesh);
    if (!hit) return;

    hitNormal.copy(hit.face.normal);
    hitNormal.applyQuaternion(pushedBlock.mesh.quaternion);
    hitNormal.normalize();

    pushDirection.set(0, 0, 0);
    if (Math.abs(hitNormal.y) > 0.55) {
      localHit.copy(hit.point).sub(pushedBlock.mesh.position);
      pushedBlock.mesh.worldToLocal(localHit);

      toCamera.copy(camera.position).sub(pushedBlock.mesh.position);
      toCamera.y = 0;
      toCamera.normalize();

      const visibleSideNormals = [
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(-1, 0, 0),
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, -1)
      ].filter(normal => {
        normal.applyQuaternion(pushedBlock.mesh.quaternion);
        return normal.dot(toCamera) > 0.15;
      });

      if (visibleSideNormals.length <= 1) {
        pushDirection.copy(toCamera);
      } else {
        const distanceToPositiveX = 2.6 - localHit.x;
        const distanceToNegativeX = 2.6 + localHit.x;
        const distanceToPositiveZ = 2.6 - localHit.z;
        const distanceToNegativeZ = 2.6 + localHit.z;
        const nearestEdgeDistance = Math.min(
          distanceToPositiveX,
          distanceToNegativeX,
          distanceToPositiveZ,
          distanceToNegativeZ
        );

        enteredEdgeNormal.set(0, 0, 0);
        if (nearestEdgeDistance === distanceToPositiveX) enteredEdgeNormal.x = 1;
        else if (nearestEdgeDistance === distanceToNegativeX) enteredEdgeNormal.x = -1;
        else if (nearestEdgeDistance === distanceToPositiveZ) enteredEdgeNormal.z = 1;
        else enteredEdgeNormal.z = -1;

        enteredEdgeNormal.applyQuaternion(pushedBlock.mesh.quaternion);
        enteredEdgeNormal.y = 0;
        enteredEdgeNormal.normalize();

        pushDirection.copy(enteredEdgeNormal).multiplyScalar(-1);
        pushDirection.addScaledVector(toCamera, 0.75);
      }
    } else {
      pushDirection.copy(hitNormal).multiplyScalar(-1);
    }

    pushDirection.y = 0;
    pushDirection.normalize();
    pushTarget.copy(pushedBlock.mesh.position).addScaledVector(pushDirection, 16);
    latchedPushTarget = pushTarget.clone();

    pushedBlock.dragging = true;
    pushedBlock.userDragging = true;
    pushedBlock.dragTarget = latchedPushTarget.clone();
    pushedBlock.buildOwner = null;
    pushedBlock.body.wakeUp();
  });

  canvas.addEventListener('pointerleave', () => {
    if (pushedBlock) {
      pushedBlock.dragging = false;
      pushedBlock.dragTarget = null;
      pushedBlock.userDragging = false;
      pushedBlock = null;
      latchedPushTarget = null;
    }
  });
}
