import * as THREE from 'three';
import { renderer, scene } from '../core/scene.js';
import { heightAt } from './terrain.js';

const PARTICLE_COUNT = 96;
const DURATION = 3;
const COLORS = ['#ffd65a', '#ff84c8', '#b6ff45', '#69f9ef'].map(color => new THREE.Color(color));
let particles = null;
let startedAt = 0;

function createParticles() {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const phases = new Float32Array(PARTICLE_COUNT);
  for (let index = 0; index < PARTICLE_COUNT; index++) {
    const color = COLORS[index % COLORS.length];
    colors.set([color.r, color.g, color.b], index * 3);
    phases[index] = index * 2.399963;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uProgress: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() }
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uProgress;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 point = position;
        point.x += sin(aPhase + uProgress * 3.0) * uProgress * 3.0;
        point.z += cos(aPhase + uProgress * 3.0) * uProgress * 3.0;
        point.y += uProgress * (9.0 + mod(aPhase, 5.0));
        vec4 mvPosition = modelViewMatrix * vec4(point, 1.0);
        float twinkle = 0.65 + 0.35 * sin(aPhase * 3.0 + uProgress * 18.0);
        vAlpha = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.6, 1.0, uProgress)) * twinkle;
        vColor = aColor;
        gl_PointSize = clamp(18.0 * uPixelRatio * (100.0 / -mvPosition.z), 3.0, 56.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 point = abs(gl_PointCoord - 0.5);
        float distanceFromCenter = length(point);
        float core = smoothstep(0.18, 0.0, distanceFromCenter);
        float halo = smoothstep(0.5, 0.0, distanceFromCenter) * 0.35;
        float rays = smoothstep(0.08, 0.0, point.x) * smoothstep(0.48, 0.0, point.y);
        rays += smoothstep(0.08, 0.0, point.y) * smoothstep(0.48, 0.0, point.x);
        gl_FragColor = vec4(vColor, (core + halo + rays * 0.55) * vAlpha);
      }
    `
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'region-discovery-glow';
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);
  return points;
}

export function showRegionGlow(x, z) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (!particles) particles = createParticles();
  const positions = particles.geometry.attributes.position;
  for (let index = 0; index < PARTICLE_COUNT; index++) {
    const angle = index * 2.399963;
    const radius = 8 + Math.sqrt(index / PARTICLE_COUNT) * 34;
    const pointX = x + Math.cos(angle) * radius;
    const pointZ = z + Math.sin(angle) * radius;
    positions.setXYZ(index, pointX, heightAt(pointX, pointZ) + 3 + (index % 7) * 2, pointZ);
  }
  positions.needsUpdate = true;
  particles.material.uniforms.uProgress.value = 0;
  particles.visible = true;
  startedAt = performance.now();
}

export function updateRegionGlow() {
  if (!particles?.visible) return;
  const progress = (performance.now() - startedAt) / (DURATION * 1000);
  particles.material.uniforms.uProgress.value = Math.min(progress, 1);
  if (progress >= 1) particles.visible = false;
}

export function clearRegionGlow() {
  if (particles) particles.visible = false;
}