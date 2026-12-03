import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { terrainSurfaceAt } from './terrain.js';

export function findPoolPosition(x, z, radius, obstacles = [], bounds = null) {
  let best = { x, z, score: Infinity };
  for (const distance of [0, 8, 16, 24, 32]) {
    const attempts = distance === 0 ? 1 : 12;
    for (let index = 0; index < attempts; index++) {
      const angle = index * Math.PI * 2 / attempts;
      const pointX = x + Math.cos(angle) * distance;
      const pointZ = z + Math.sin(angle) * distance;
      if (obstacles.some(obstacle => Math.hypot(pointX - obstacle.x, pointZ - obstacle.z) < obstacle.clearance)) continue;
      if (bounds && Math.hypot(pointX - bounds.x, pointZ - bounds.z) > bounds.radius) continue;
      const heights = [terrainSurfaceAt(pointX, pointZ)];
      for (let sample = 0; sample < 8; sample++) {
        const sampleAngle = sample * Math.PI / 4;
        heights.push(terrainSurfaceAt(pointX + Math.cos(sampleAngle) * radius, pointZ + Math.sin(sampleAngle) * radius));
      }
      const score = Math.max(...heights) - Math.min(...heights) + distance * 0.008;
      if (score < best.score) best = { x: pointX, z: pointZ, score };
    }
  }
  return { x: best.x, z: best.z };
}

export function makeIcePool(x, z, radius, random, egg = false) {
  const group = new THREE.Group();
  group.name = 'ice-pool';
  const waterVertices = [];
  const rimVertices = [];
  const crackVertices = [];
  const segments = 48;
  const edges = Array.from({ length: segments }, (_, index) => {
    const angle = index * Math.PI * 2 / segments;
    const distance = radius * (0.85 + random() * 0.3);
    return [x + Math.cos(angle) * distance, z + Math.sin(angle) * distance];
  });
  const outerEdges = edges.map(([edgeX, edgeZ]) => [x + (edgeX - x) * 1.28, z + (edgeZ - z) * 1.28]);
  const waterHeight = (pointX, pointZ) => Math.max(
    terrainSurfaceAt(pointX, pointZ),
    terrainSurfaceAt(pointX - 1.5, pointZ - 1.5),
    terrainSurfaceAt(pointX - 1.5, pointZ + 1.5),
    terrainSurfaceAt(pointX + 1.5, pointZ - 1.5),
    terrainSurfaceAt(pointX + 1.5, pointZ + 1.5)
  ) + 0.45;
  const waterLevel = waterHeight(x, z);
  group.userData.waterLevel = waterLevel;
  const rimHeights = edges.map(([edgeX, edgeZ], index) => Math.max(waterHeight(edgeX, edgeZ), waterHeight(...outerEdges[index])) + 0.7 + random() * 0.35);
  const vertex = (array, px, py, pz) => array.push(px, py, pz);
  const quad = (array, first, second, third, fourth) => {
    vertex(array, ...first);
    vertex(array, ...second);
    vertex(array, ...third);
    vertex(array, ...second);
    vertex(array, ...fourth);
    vertex(array, ...third);
  };
  const ringCount = Math.ceil(radius / 1.5);
  const rings = Array.from({ length: ringCount }, (_, ring) => edges.map(([edgeX, edgeZ]) => {
    const fraction = (ring + 1) / ringCount;
    const pointX = x + (edgeX - x) * fraction;
    const pointZ = z + (edgeZ - z) * fraction;
    return [pointX, waterHeight(pointX, pointZ), pointZ];
  }));
  for (let index = 0; index < segments; index++) {
    const next = (index + 1) % segments;
    const [ax, az] = edges[index];
    const [bx, bz] = edges[next];
    const [outerAX, outerAZ] = outerEdges[index];
    const [outerBX, outerBZ] = outerEdges[next];
    const rimA = rimHeights[index];
    const rimB = rimHeights[next];
    vertex(waterVertices, x, waterLevel, z);
    vertex(waterVertices, ...rings[0][next]);
    vertex(waterVertices, ...rings[0][index]);
    for (let ring = 1; ring < ringCount; ring++) {
      quad(waterVertices, rings[ring - 1][index], rings[ring - 1][next], rings[ring][index], rings[ring][next]);
    }
    const waterA = rings[ringCount - 1][index][1];
    const waterB = rings[ringCount - 1][next][1];
    quad(waterVertices, [ax, waterA, az], [bx, waterB, bz], [ax, terrainSurfaceAt(ax, az) - 1, az], [bx, terrainSurfaceAt(bx, bz) - 1, bz]);
    quad(rimVertices, [ax, rimA, az], [bx, rimB, bz], [outerAX, rimA, outerAZ], [outerBX, rimB, outerBZ]);
    quad(rimVertices, [outerAX, rimA, outerAZ], [outerBX, rimB, outerBZ], [outerAX, terrainSurfaceAt(outerAX, outerAZ) - 1, outerAZ], [outerBX, terrainSurfaceAt(outerBX, outerBZ) - 1, outerBZ]);
    quad(rimVertices, [ax, rimA, az], [bx, rimB, bz], [ax, waterA - 1.5, az], [bx, waterB - 1.5, bz]);
    vertex(crackVertices, ax, rimA + 0.04, az);
    vertex(crackVertices, outerAX, rimA + 0.04, outerAZ);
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
    mesh.position.set(x, waterLevel + radius * 0.65, z);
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