import * as THREE from 'three';

export const FISH_COLORS = ['#ff3fa4', '#63ff36', '#ff805b'];

const FISH_WIDTH = 20;
const FISH_HEIGHT = 7;
const fishPixels = new Uint8Array(FISH_WIDTH * FISH_HEIGHT * 4);
const fishRows = [[11, 15], [8, 17], [4, 19], [2, 20], [4, 19], [8, 17], [11, 15]];
const tailRows = [[0, 2], [0, 3], [1, 5], [2, 5], [1, 5], [0, 3], [0, 2]];

function setPixel(x, y, color) {
  const offset = (y * FISH_WIDTH + x) * 4;
  fishPixels.set([...color, 255], offset);
}

for (let y = 0; y < fishRows.length; y++) {
  const [start, end] = fishRows[y];
  for (let x = start; x < end; x++) setPixel(x, y, [255, 255, 255]);
  const [tailStart, tailEnd] = tailRows[y];
  for (let x = tailStart; x < tailEnd; x++) setPixel(x, y, [255, 255, 255]);
}

for (const [x, y] of [[11, 1], [12, 1], [13, 1], [9, 5], [10, 5], [11, 5]]) {
  setPixel(x, y, [185, 225, 255]);
}
setPixel(16, 3, [28, 36, 48]);

const fishTexture = new THREE.DataTexture(fishPixels, FISH_WIDTH, FISH_HEIGHT, THREE.RGBAFormat);
fishTexture.magFilter = THREE.NearestFilter;
fishTexture.minFilter = THREE.NearestFilter;
fishTexture.generateMipmaps = false;
fishTexture.colorSpace = THREE.SRGBColorSpace;
fishTexture.needsUpdate = true;

export function makeFishSprite(colorIndex = 0) {
  const material = new THREE.SpriteMaterial({
    map: fishTexture,
    color: FISH_COLORS[colorIndex % FISH_COLORS.length],
    transparent: true,
    alphaTest: 0.08,
    depthWrite: false,
    toneMapped: false
  });
  return new THREE.Sprite(material);
}