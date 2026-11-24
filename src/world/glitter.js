import * as THREE from 'three';
import { camera, controls, renderer, scene } from '../core/scene.js';
import { createRandom } from '../utils/random.js';
import { TERRAIN_SIZE, getSeedHash, heightAt } from './terrain.js';

let glitterParticles = null;

const cameraMotion = { previousTarget: null, lastCameraPosition: null, level: 0 };

function createGlitterParticles() {
  const positions = [];
  const phases = [];
  const random = createRandom(getSeedHash() ^ 0x70f3f21f);

  for (let i = 0; i < 8200; i++) {
    const x = (random() - 0.5) * TERRAIN_SIZE * 7;
    const z = (random() - 0.5) * TERRAIN_SIZE * 7;
    positions.push(x, heightAt(x, z) + 0.32, z);
    phases.push(random() * Math.PI * 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() }
    },
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vSpark;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float pulse = sin(uTime * 5.2 + aPhase);
        float twinPulse = sin(uTime * 8.7 + aPhase * 1.7);
        vSpark = smoothstep(0.62, 0.96, pulse) + smoothstep(0.88, 1.0, twinPulse) * 0.55;
        gl_PointSize = (4.2 + vSpark * 10.5) * uPixelRatio * (80.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uMotion;
      varying float vSpark;
      void main() {
        vec2 offset = gl_PointCoord - 0.5;
        float distanceToCenter = length(offset);
        float core = smoothstep(0.20, 0.02, distanceToCenter);
        float rays = smoothstep(0.48, 0.0, abs(offset.x)) * smoothstep(0.08, 0.0, abs(offset.y));
        rays += smoothstep(0.48, 0.0, abs(offset.y)) * smoothstep(0.08, 0.0, abs(offset.x));
        float alpha = (core + rays * 2.15) * vSpark * uMotion;
        gl_FragColor = vec4(0.92, 1.0, 1.0, alpha * 2.8);
      }
    `
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  return points;
}

// The field is built once, from the first seed, and survives world rebuilds.
export function ensureGlitterParticles() {
  if (!glitterParticles) glitterParticles = createGlitterParticles();
}

// Sparkles only show while the camera is moving.
export function updateGlitter(elapsedTime) {
  const target = controls.target;
  if (!cameraMotion.previousTarget) cameraMotion.previousTarget = target.clone();
  let motion = target.distanceTo(cameraMotion.previousTarget);
  cameraMotion.previousTarget.copy(target);

  if (!cameraMotion.lastCameraPosition) cameraMotion.lastCameraPosition = camera.position.clone();
  motion = Math.max(motion, camera.position.distanceTo(cameraMotion.lastCameraPosition));
  cameraMotion.lastCameraPosition.copy(camera.position);

  cameraMotion.level = THREE.MathUtils.lerp(cameraMotion.level, Math.min(motion * 18, 1), 0.16);

  if (glitterParticles) {
    glitterParticles.material.uniforms.uTime.value = elapsedTime;
    glitterParticles.material.uniforms.uMotion.value = cameraMotion.level;
  }
}
