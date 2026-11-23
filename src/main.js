import './style.css';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const app = document.querySelector('#app');

app.innerHTML = `
  <div class="launch-screen" id="launchScreen">
    <form class="seed-dialog" id="seedForm">
      <h1>The Field of White</h1>
      <p>Name a world and step into the snow.</p>
      <div class="seed-row">
        <input class="seed-input" id="seedInput" aria-label="Nine emoji seed" maxlength="27" autocomplete="off" />
        <button class="shuffle" id="shuffleSeed" type="button" title="Random seed" aria-label="Random seed">↻</button>
      </div>
      <button class="launch-button" type="submit">Launch world</button>
    </form>
  </div>
  <div class="hud" id="hud"><div class="seed-badge" id="seedBadge"></div></div>
  <div class="help" id="help">Drag empty snow to look around · Drag an ice block to push it · Scroll to zoom</div>
`;

const EMOJIS = ['❄️','🐧','🦆','🧊','⛸️','🏔️','🧤','🌨️','🌙','⭐','🦊','🐻','🦭','🧭','☃️','⛄','🎿','🛷','🌲','🏕️','🌌','🔭','🧊','❄️','🗻','☀️','🌙','🌟','🥶','🦭','🐋','🪨','🎐','🧘','⚓','🧶','🎲','🪁','🫧','🪶','🧪','🧭','🏔️','🌊','🪨','🧤','🧣','🎿','🛷','⛷️','🥾','🌨️','🌬️','🌧️','☁️','🌥️','🌤️','⛅','🌦️','🌕','🌖','🌗','🌘','🌑','🪐','🪶','❄️','⛄','🧊','🧿','🔮','💎','🌟','✨','🪄','🧭','🗺️','🏹','🪓','🪨','⛏️','🎣','🪢','🧵','🧶','🧸','🪆','🧩','🎲','🧮','🧷','🪡','🧺','🪣','🧯','🧰','🧪','🧫','🧬','🔬','🕯️','💡','🪔','🏮','🕰️','⏳','⌛','📡','🛰️','🚀','🛸','🛶','⛵','🚤','🛳️','⚓','🧭','🏔️','🗻','⛰️','🏕️','🏞️','🌄','🌅','🌌','🎑','🌠','🌈','🌊','💧','🫧','🧊','❄️','☃️','⛄','🧤','🧣','🥶','🦭','🐧','🐋','🦆','🦢','🐻','❄️','🌨️','🌬️','🌫️','☁️','🌥️','🌤️','☀️','🌙','🌟','⭐','🌠','✨','🎇','🎆','🧿','💎','🔮','🪩','🪄','🎐','🪁','🧭','🗺️','🧩','🎲','🪨','🏔️','🗻','⛰️','🏕️','🏞️','🌄','🌅','🌌','🌠','🌈','🌊','💧','🫧','🧊'];

function xmur3(str) {
  let hash = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    hash = Math.imul(hash ^ str.charCodeAt(i), 3432918353);
    hash = hash << 13 | hash >>> 19;
  }
  return () => {
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489917);
    return (hash >>> 0) / 4294967296;
  };
}

function randomEmojiSeed() {
  const values = new Uint32Array(9);
  crypto.getRandomValues(values);
  return Array.from(values, value => EMOJIS[value % EMOJIS.length]).join('');
}

const seedInput = document.querySelector('#seedInput');
seedInput.value = randomEmojiSeed();
seedInput.addEventListener('focus', () => seedInput.select());
document.querySelector('#shuffleSeed').addEventListener('click', () => {
  seedInput.value = randomEmojiSeed();
  seedInput.focus();
  seedInput.select();
});

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dce9ef');
scene.fog = new THREE.FogExp2('#dce9ef', 0.0025);

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 1000);
camera.position.set(82, 72, 112);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = true;
controls.enableZoom = true;
controls.enableRotate = true;
controls.minDistance = 45;
controls.maxDistance = 220;
controls.maxPolarAngle = Math.PI * 0.47;
controls.target.set(0, 6, 0);
controls.update();

scene.add(new THREE.HemisphereLight('#eff8ff', '#7d9296', 2.2));
const sun = new THREE.DirectionalLight('#fff7d8', 3.1);
sun.position.set(-90, 140, 55);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -130;
sun.shadow.camera.right = 130;
sun.shadow.camera.top = 130;
sun.shadow.camera.bottom = -130;
sun.shadow.camera.far = 300;
scene.add(sun);

const physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
physics.allowSleep = true;
physics.defaultContactMaterial.friction = 0.22;

let terrain;
let terrainHeight;
let terrainSize = 230;
let terrainSegments = 150;
let worldSeed = '';
const iceBlocks = [];
const actors = [];

function seededNoise(random, x, z) {
  const lattice = Math.sin(x * 127.1 + z * 311.7 + random() * 0.0001) * 43758.5453;
  return lattice - Math.floor(lattice);
}

function smoothNoise(random, x, z, scale) {
  const px = x / scale;
  const pz = z / scale;
  const ix = Math.floor(px);
  const iz = Math.floor(pz);
  const fx = px - ix;
  const fz = pz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = seededNoise(random, ix, iz);
  const b = seededNoise(random, ix + 1, iz);
  const c = seededNoise(random, ix, iz + 1);
  const d = seededNoise(random, ix + 1, iz + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, sx), THREE.MathUtils.lerp(c, d, sx), sz);
}

function createWorld(seed) {
  worldSeed = seed;
  if (terrain) {
    scene.remove(terrain);
    terrain.geometry.dispose();
    terrain.material.dispose();
  }
  iceBlocks.splice(0).forEach(block => {
    scene.remove(block.mesh);
    block.mesh.geometry.dispose();
    block.mesh.material.dispose();
    physics.removeBody(block.body);
  });
  actors.splice(0).forEach(actor => {
    scene.remove(actor.mesh);
    actor.mesh.material.map.dispose();
    actor.mesh.material.dispose();
  });

  const random = xmur3(seed);
  const geometry = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegments, terrainSegments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const broad = (smoothNoise(random, x, z, 58) - 0.5) * 13;
    const detail = (smoothNoise(random, x + 31, z - 17, 18) - 0.5) * 5;
    const ridge = Math.pow(Math.abs(Math.sin(x * 0.035 + z * 0.022)), 2) * 7;
    const glacierDip = -8 * Math.exp(-((x + 72) ** 2 + (z - 48) ** 2) / 1100);
    const edgeFalloff = Math.pow(Math.max(Math.abs(x), Math.abs(z)) / (terrainSize / 2), 7) * 18;
    positions.setY(i, broad + detail + ridge + glacierDip - edgeFalloff);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  terrainHeight = (x, z) => {
    let closest = 0;
    let distance = Infinity;
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 8) {
      const dx = pos.getX(i) - x;
      const dz = pos.getZ(i) - z;
      const next = dx * dx + dz * dz;
      if (next < distance) { distance = next; closest = i; }
    }
    const xIndex = Math.max(0, Math.min(terrainSegments, Math.round((x + terrainSize / 2) / (terrainSize / terrainSegments))));
    const zIndex = Math.max(0, Math.min(terrainSegments, Math.round((z + terrainSize / 2) / (terrainSize / terrainSegments))));
    const index = zIndex * (terrainSegments + 1) + xIndex;
    return pos.getY(index);
  };

  const material = new THREE.MeshStandardMaterial({
    color: '#edf4f5', roughness: 0.88, metalness: 0,
    vertexColors: false
  });
  terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  terrain.userData.worldObject = true;
  scene.add(terrain);

  addGlacier(random);
  addPits(random);
  addActors(random);
  addIceBlocks(random);
}

function addGlacier(random) {
  const geometry = new THREE.IcosahedronGeometry(12, 1);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, positions.getY(i) * 1.45);
  }
  geometry.computeVertexNormals();
  const glacier = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: '#86b6c4', roughness: 0.3, metalness: 0.05, flatShading: true
  }));
  glacier.position.set(-72, terrainHeight(-72, 48) + 5, 48);
  glacier.scale.set(1.5, 1, 1);
  glacier.castShadow = true;
  scene.add(glacier);

  for (let i = 0; i < 7; i++) {
    const block = makeIceBlock(-55 + random() * 16, 62 - random() * 28, random);
    iceBlocks.push(block);
  }
}

function addPits(random) {
  for (let i = 0; i < 4; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 45 + random() * 42;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const pit = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 7.5, 3.5, 24),
      new THREE.MeshStandardMaterial({ color: '#406776', roughness: 0.72 })
    );
    pit.position.set(x, terrainHeight(x, z) - 1.2, z);
    pit.receiveShadow = true;
    scene.add(pit);
  }
}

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

function addActors(random) {
  for (let i = 0; i < 8; i++) {
    const x = (random() - 0.5) * 150;
    const z = (random() - 0.5) * 150;
    const mesh = makeEmojiSprite(random() > 0.3 ? '🐧' : '🦆');
    mesh.position.set(x, terrainHeight(x, z) + 5.2, z);
    mesh.userData.actorType = random() > 0.3 ? 'penguin' : 'duck';
    scene.add(mesh);
    actors.push({ mesh, phase: random() * Math.PI * 2, speed: 0.8 + random() * 0.7 });
  }
}

function makeIceBlock(x, z, random) {
  const geometry = new THREE.BoxGeometry(5.2, 5.2, 5.2);
  const material = new THREE.MeshStandardMaterial({
    color: random ? '#d5edf2' : '#d5edf2',
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.92
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, terrainHeight(x, z) + 3.1, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const body = new CANNON.Body({
    mass: 5,
    shape: new CANNON.Box(new CANNON.Vec3(2.6, 2.6, 2.6)),
    position: new CANNON.Vec3(x, terrainHeight(x, z) + 3.1, z),
    linearDamping: 0.45,
    angularDamping: 0.55
  });
  physics.addBody(body);
  return { mesh, body, dragging: false, frozenUntil: performance.now() + 800 };
}

function addIceBlocks(random) {
  for (let i = 0; i < 18; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 18 + random() * 78;
    iceBlocks.push(makeIceBlock(Math.cos(angle) * radius, Math.sin(angle) * radius, random));
  }
}

createWorld(seedInput.value);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
let draggedBlock = null;
let lastDragPoint = null;

function updatePointer(event) {
  pointer.x = (event.clientX / innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / innerHeight) * 2 + 1;
}

renderer.domElement.addEventListener('pointerdown', event => {
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(iceBlocks.map(block => block.mesh));
  if (!hits.length) return;
  draggedBlock = iceBlocks.find(block => block.mesh === hits[0].object);
  if (!draggedBlock) return;
  draggedBlock.dragging = true;
  controls.enabled = false;
  dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), draggedBlock.mesh.position);
  raycaster.ray.intersectPlane(dragPlane, dragPoint);
  lastDragPoint = dragPoint.clone();
  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointermove', event => {
  if (!draggedBlock) return;
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) return;
  const delta = dragPoint.clone().sub(lastDragPoint);
  draggedBlock.body.wakeUp();
  draggedBlock.body.applyImpulse(new CANNON.Vec3(delta.x * 22, 0, delta.z * 22), draggedBlock.body.position);
  draggedBlock.body.angularVelocity.y += delta.x * 0.18 - delta.z * 0.12;
  lastDragPoint.copy(dragPoint);
});

renderer.domElement.addEventListener('pointerup', event => {
  if (draggedBlock) {
    draggedBlock.dragging = false;
    draggedBlock = null;
  }
  controls.enabled = true;
  if (renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
});

function syncIceToTerrain(block) {
  const position = block.body.position;
  const surface = terrainHeight(position.x, position.z);
  const halfHeight = 2.6;
  if (position.y < surface + halfHeight) {
    position.y = surface + halfHeight;
    block.body.velocity.y = Math.max(0, block.body.velocity.y);

    const epsilon = 1;
    const gradientX = (terrainHeight(position.x + epsilon, position.z) - terrainHeight(position.x - epsilon, position.z)) / (epsilon * 2);
    const gradientZ = (terrainHeight(position.x, position.z + epsilon) - terrainHeight(position.x, position.z - epsilon)) / (epsilon * 2);
    if (!block.dragging && performance.now() > block.frozenUntil) {
      block.body.applyForce(new CANNON.Vec3(-gradientX * 38, 0, -gradientZ * 38), block.body.position);
    }
  }

  const distanceSquared = position.x * position.x + position.z * position.z;
  if (distanceSquared > 130 * 130) {
    position.x = THREE.MathUtils.clamp(position.x, -110, 110);
    position.z = THREE.MathUtils.clamp(position.z, -110, 110);
  }

  block.mesh.position.set(position.x, position.y, position.z);
  block.mesh.quaternion.set(block.body.quaternion.x, block.body.quaternion.y, block.body.quaternion.z, block.body.quaternion.w);
}

const clock = new THREE.Clock();
let lastGlacierSpawn = 0;
let spawnRandom = xmur3(seedInput.value);

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.033);
  physics.step(1 / 60, delta, 3);

  if (clock.elapsedTime - lastGlacierSpawn > 8 && iceBlocks.length < 45) {
    const x = -58 + spawnRandom() * 12;
    const z = 48 + (spawnRandom() - 0.5) * 18;
    iceBlocks.push(makeIceBlock(x, z, spawnRandom));
    lastGlacierSpawn = clock.elapsedTime;
  }

  iceBlocks.forEach(syncIceToTerrain);

  const elapsed = clock.elapsedTime;
  actors.forEach(actor => {
    const position = actor.mesh.position;
    position.y = terrainHeight(position.x, position.z) + 5.2 + Math.sin(elapsed * 2 + actor.phase) * 0.35;
  });

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

document.querySelector('#seedForm').addEventListener('submit', event => {
  event.preventDefault();
  const seed = seedInput.value.trim() || randomEmojiSeed();
  seedInput.value = seed;
  createWorld(seed);
  spawnRandom = xmur3(seed);
  lastGlacierSpawn = clock.elapsedTime;
  document.querySelector('#launchScreen').classList.add('hidden');
  document.querySelector('#hud').classList.add('visible');
  document.querySelector('#help').classList.add('visible');
  document.querySelector('#seedBadge').textContent = seed;
});
