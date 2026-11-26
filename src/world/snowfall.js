import * as THREE from 'three';
import { controls, renderer, scene } from '../core/scene.js';
import { createRandom } from '../utils/random.js';
import { heightAt } from './terrain.js';

const PARTICLE_COUNT = 2400*3;
const SLOT_SECONDS = 600;
const MIN_DURATION = 30;
const MAX_DURATION = 120;
const FIELD_RADIUS = 135;
const FIELD_HEIGHT = 115;
const FIELD_STEP = 90;

let snow = null;
let scheduledSlot = -1;
let snowRegionX = NaN;
let snowRegionZ = NaN;
let snowStartsAt = 0;
let snowEndsAt = 0;

function createSnowfall() {
  const positions = [];
  const phases = [];
  const speeds = [];
  const sizes = [];
  const random = createRandom(0x5eeda11);

  for (let index = 0; index < PARTICLE_COUNT; index++) {
    positions.push((random() * 2 - 1) * FIELD_RADIUS, 0, (random() * 2 - 1) * FIELD_RADIUS);
    phases.push(random() * FIELD_HEIGHT);
    speeds.push(6 + random() * 5);
    sizes.push(2.8 + random() * 4.2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uFieldHeight: { value: FIELD_HEIGHT }
    },
    vertexShader: `
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aSize;
      uniform float uTime;
      uniform float uIntensity;
      uniform float uPixelRatio;
      uniform float uFieldHeight;
      varying float vAlpha;
      void main() {
        vec3 flake = position;
        flake.y = uFieldHeight - mod(uTime * aSpeed + aPhase, uFieldHeight);
        flake.x += sin(uTime * 0.55 + aPhase) * 2.6;
        flake.z += cos(uTime * 0.42 + aPhase * 1.3) * 2.0;
        vec4 mvPosition = modelViewMatrix * vec4(flake, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (105.0 / max(1.0, -mvPosition.z)), 1.0, 10.0 * uPixelRatio);
        gl_Position = projectionMatrix * mvPosition;
        vAlpha = uIntensity * (0.6 + aSize * 0.055);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 point = gl_PointCoord - 0.5;
        float radius = length(vec2(point.x, point.y * 1.25));
        float softness = 1.0 - smoothstep(0.18, 0.5, radius);
        gl_FragColor = vec4(0.68, 0.84, 0.99, softness * vAlpha);
      }
    `
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  return points;
}

function scheduleSlot(slot) {
  const random = createRandom(0x51f15e + Math.imul(slot + 1, 0x9e3779b9));
  const duration = MIN_DURATION + random() * (MAX_DURATION - MIN_DURATION);
  const startOffset = random() * (SLOT_SECONDS - duration);
  snowStartsAt = slot * SLOT_SECONDS + startOffset;
  snowEndsAt = snowStartsAt + duration;
  scheduledSlot = slot;
}

export function updateSnowfall(elapsedTime) {
  if (!snow) snow = createSnowfall();

  const slot = Math.floor(elapsedTime / SLOT_SECONDS);
  if (slot !== scheduledSlot) scheduleSlot(slot);

  const fadeIn = Math.min(1, (elapsedTime - snowStartsAt) / 4);
  const fadeOut = Math.min(1, (snowEndsAt - elapsedTime) / 5);
  const intensity = elapsedTime >= snowStartsAt && elapsedTime < snowEndsAt
    ? Math.max(0, Math.min(fadeIn, fadeOut))
    : 0;

  const target = controls.target;
  const regionX = Math.floor(target.x / FIELD_STEP);
  const regionZ = Math.floor(target.z / FIELD_STEP);
  if (regionX !== snowRegionX || regionZ !== snowRegionZ) {
    snowRegionX = regionX;
    snowRegionZ = regionZ;
    const centerX = (regionX + 0.5) * FIELD_STEP;
    const centerZ = (regionZ + 0.5) * FIELD_STEP;
    snow.position.set(centerX, heightAt(centerX, centerZ), centerZ);
  }
  snow.material.uniforms.uTime.value = elapsedTime;
  snow.material.uniforms.uIntensity.value = intensity;
}