import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { iceBlocks, makeIceBlock } from '../entities/iceBlocks.js';
import { heightAt } from './terrain.js';

export function addGlacier(random) {
  const geometry = new THREE.IcosahedronGeometry(12, 1);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, positions.getY(i) * 1.45);
  }
  geometry.computeVertexNormals();
  const glacier = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: '#86b6c4', roughness: 0.3, metalness: 0.05, flatShading: true
  }));
  glacier.position.set(-72, heightAt(-72, 48) + 5, 48);
  glacier.scale.set(1.5, 1, 1);
  glacier.castShadow = true;
  scene.add(glacier);

  for (let i = 0; i < 7; i++) {
    iceBlocks.push(makeIceBlock(-55 + random() * 16, 62 - random() * 28, random));
  }
}

export function addPits(random) {
  for (let i = 0; i < 4; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 45 + random() * 42;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const pit = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 7.5, 3.5, 24),
      new THREE.MeshStandardMaterial({ color: '#406776', roughness: 0.72 })
    );
    pit.position.set(x, heightAt(x, z) - 1.2, z);
    pit.receiveShadow = true;
    scene.add(pit);
  }
}
