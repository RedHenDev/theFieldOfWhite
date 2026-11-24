import * as THREE from 'three';
import { createRandom } from '../utils/random.js';

export function createSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const context = canvas.getContext('2d');

  context.fillStyle = '#edf4f5';
  context.fillRect(0, 0, 2048, 2048);

  const random = createRandom(0x5f3759df);

  for (let i = 0; i < 220000; i++) {
    const x = random() * 2048;
    const y = random() * 2048;
    const tone = random();
    if (tone > 0.985) {
      context.fillStyle = random() > 0.5
        ? 'rgba(116,153,168,.44)'
        : 'rgba(139,148,152,.42)';
      context.fillRect(x, y, 1 + random() * 2.5, 1 + random() * 2.5);
    } else {
      context.fillStyle = tone > 0.93
        ? 'rgba(132,170,185,.38)'
        : random() > 0.5
          ? 'rgba(161,170,173,.30)'
          : 'rgba(112,151,168,.34)';
      context.fillRect(x, y, 0.7 + random() * 1.8, 0.7 + random() * 1.8);
    }
  }

  for (let i = 0; i < 18000; i++) {
    const x = random() * 2048;
    const y = random() * 2048;
    const size = 4 + random() * 8;
    const palette = random();
    context.fillStyle = palette > 0.5
      ? 'rgba(128,138,142,.38)'
      : 'rgba(112,151,168,.36)';
    context.fillRect(x, y, size, size * (0.35 + random() * 0.45));
  }

  context.globalCompositeOperation = 'screen';
  for (let i = 0; i < 1800; i++) {
    const x = random() * 2048;
    const y = random() * 2048;
    const radius = 1 + random() * 4;
    const glint = context.createRadialGradient(x, y, 0, x, y, radius);
    glint.addColorStop(0, 'rgba(255,255,255,.95)');
    glint.addColorStop(0.35, 'rgba(202,229,239,.62)');
    glint.addColorStop(1, 'rgba(202,229,239,0)');
    context.fillStyle = glint;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.globalCompositeOperation = 'source-over';

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.anisotropy = 16;
  texture.needsUpdate = true;
  return texture;
}
