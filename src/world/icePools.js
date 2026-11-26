import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { heightAt } from './terrain.js';

export function makeIcePool(x, z, radius, random, egg = false) {
  const group = new THREE.Group();
  const waterVertices = [];
  const rimVertices = [];
  const crackVertices = [];
  const segments = 24;
  const edges = Array.from({ length: segments }, (_, index) => {
    const angle = index * Math.PI * 2 / segments;
    const distance = radius * (0.85 + random() * 0.3);
    return [x + Math.cos(angle) * distance, z + Math.sin(angle) * distance];
  });
  const vertex = (array, px, pz, lift) => array.push(px, heightAt(px, pz) + lift, pz);
  for (let index = 0; index < segments; index++) {
    const [ax, az] = edges[index];
    const [bx, bz] = edges[(index + 1) % segments];
    const outerA = [x + (ax - x) * 1.22, z + (az - z) * 1.22];
    const outerB = [x + (bx - x) * 1.22, z + (bz - z) * 1.22];
    vertex(waterVertices, x, z, 0.28);
    vertex(waterVertices, bx, bz, 0.28);
    vertex(waterVertices, ax, az, 0.28);
    vertex(rimVertices, ax, az, 0.32);
    vertex(rimVertices, bx, bz, 0.32);
    vertex(rimVertices, outerA[0], outerA[1], 0.32);
    vertex(rimVertices, bx, bz, 0.32);
    vertex(rimVertices, outerB[0], outerB[1], 0.32);
    vertex(rimVertices, outerA[0], outerA[1], 0.32);
    vertex(crackVertices, ax, az, 0.4);
    vertex(crackVertices, outerA[0], outerA[1], 0.4);
  }
  const makeSurface = (vertices, material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, material));
  };
  makeSurface(waterVertices, new THREE.MeshStandardMaterial({ color: '#18b7c8', emissive: '#098a99', emissiveIntensity: 0.8, roughness: 0.18, metalness: 0.18, side: THREE.DoubleSide }));
  makeSurface(rimVertices, new THREE.MeshStandardMaterial({ color: '#b5ebef', roughness: 0.35, flatShading: true, side: THREE.DoubleSide }));
  const cracks = new THREE.BufferGeometry();
  cracks.setAttribute('position', new THREE.Float32BufferAttribute(crackVertices, 3));
  group.add(new THREE.LineSegments(cracks, new THREE.LineBasicMaterial({ color: '#75c3cf' })));
  if (egg) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 0.8, 2), new THREE.MeshPhysicalMaterial({ color: '#a2e8ef', emissive: '#3eabb7', emissiveIntensity: 0.25, roughness: 0.12, transmission: 0.65, thickness: 4, transparent: true, opacity: 0.75 }));
    mesh.scale.set(1, 1.4, 1);
    mesh.position.set(x, heightAt(x, z) + radius * 0.65, z);
    mesh.castShadow = true;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

export function disposeIcePool(group) {
  scene.remove(group);
  group.traverse(object => {
    if (!object.isMesh && !object.isLineSegments) return;
    object.geometry.dispose();
    object.material.dispose();
  });
}