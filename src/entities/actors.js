import * as THREE from 'three';
import { scene } from '../core/scene.js';
import { heightAt } from '../world/terrain.js';

const actors = [];

function makeEmojiSprite(emoji) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.font = '96px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(emoji, 64, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(7.5, 7.5, 1);
  return sprite;
}

export function addActors(random) {
  for (let i = 0; i < 8; i++) {
    const x = (random() - 0.5) * 150;
    const z = (random() - 0.5) * 150;
    const mesh = makeEmojiSprite(random() > 0.3 ? '🐧' : '🦆');
    mesh.position.set(x, heightAt(x, z) + 5.2, z);
    mesh.userData.actorType = random() > 0.3 ? 'penguin' : 'duck';
    scene.add(mesh);
    actors.push({ mesh, phase: random() * Math.PI * 2, speed: 0.8 + random() * 0.7 });
  }
}

export function clearActors() {
  actors.splice(0).forEach(actor => {
    scene.remove(actor.mesh);
    actor.mesh.material.map.dispose();
    actor.mesh.material.dispose();
  });
}

export function updateActors(elapsedTime) {
  actors.forEach(actor => {
    const position = actor.mesh.position;
    position.y = heightAt(position.x, position.z) + 5.2 + Math.sin(elapsedTime * 2 + actor.phase) * 0.35;
  });
}
