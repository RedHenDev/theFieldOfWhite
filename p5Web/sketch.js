import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const app = document.querySelector('#app');

app.innerHTML = `
  <div class="launch-screen" id="launchScreen">
    <form class="seed-dialog" id="seedForm">
      <h1>FloeForm: Penguin vs Duck</h1>
      <p>type 9 emojis or letters and step into the snow.</p>
      <div class="seed-row">
        <input class="seed-input" id="seedInput" aria-label="Nine emoji seed" maxlength="27" autocomplete="off" />
        <button class="shuffle" id="shuffleSeed" type="button" title="Random seed" aria-label="Random seed">↻</button>
      </div>
      <button class="launch-button" type="submit">Launch world</button>
    </form>
  </div>
  <div class="hud" id="hud"><div class="seed-badge" id="seedBadge"></div></div>
  <div class="help" id="help">WASD or left-drag to pan · Right-drag to rotate · Drag an ice block to push it · Scroll to zoom</div>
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
scene.background = new THREE.Color('#d9e7ed');
scene.fog = new THREE.FogExp2('#d9e7ed', 0.00135);

function createSnowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const context = canvas.getContext('2d');

  context.fillStyle = '#edf4f5';
  context.fillRect(0, 0, 2048, 2048);

  let seed = 0x5f3759df;
  const random = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed);
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < 900; i++) {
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

  for (let i = 0; i < 300; i++) {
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
  for (let i = 0; i < 240; i++) {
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

const snowTexture = createSnowTexture();


function createGlitterParticles() {
  const positions = [];
  const phases = [];
  let seed = seedHash ^ 0x70f3f21f;
  const random = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed);
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < 700; i++) {
    const x = (random() - 0.5) * terrainSize * 7;
    const z = (random() - 0.5) * terrainSize * 7;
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

let glitterParticles = null;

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
controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
controls.touches.ONE = THREE.TOUCH.PAN;
controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
controls.minDistance = 45;
controls.maxDistance = 220;
controls.maxPolarAngle = Math.PI * 0.47;
controls.target.set(0, 6, 0);
controls.update();

let targetTerrainOffset = 6;
controls.addEventListener('change', () => {
  if (!terrainHeight) return;
  const groundHeight = terrainHeight(controls.target.x, controls.target.z);
  const desiredTargetY = groundHeight + targetTerrainOffset;
  const correction = desiredTargetY - controls.target.y;
  if (Math.abs(correction) > 0.001) {
    controls.target.y += correction;
    camera.position.y += correction;
  }
});

const keyboardState = new Set();
window.addEventListener('keydown', event => {
  if (event.target instanceof HTMLInputElement) return;
  const key = event.key.toLowerCase();
  if (key === 'shift') keyboardState.add('shift');
  if ('wsad'.includes(key)) {
    keyboardState.add(key);
    event.preventDefault();
  }
});
window.addEventListener('keyup', event => keyboardState.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keyboardState.clear());

scene.add(new THREE.HemisphereLight('#eff8ff', '#9daeb1', 2.35));
const sun = new THREE.DirectionalLight('#fff4d6', 3.4);
sun.position.set(-120, 170, 85);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -260;
sun.shadow.camera.right = 260;
sun.shadow.camera.top = 260;
sun.shadow.camera.bottom = -260;
sun.shadow.camera.far = 520;
scene.add(sun);

const physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
physics.allowSleep = true;
physics.defaultContactMaterial.friction = 0.22;

let terrainHeight;
let terrainSize = 256;
let terrainSegments = 24;
let worldSeed = '';
let seedHash = 1779033703;
const terrainChunks = new Map();
let chunkUpdatePosition = new THREE.Vector2(Infinity, Infinity);
const iceBlocks = [];
const actors = [];

function hashGrid(seedHash, x, z) {
  let hash = seedHash ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(seedHash, x, z, scale) {
  const px = x / scale;
  const pz = z / scale;
  const ix = Math.floor(px);
  const iz = Math.floor(pz);
  const fx = px - ix;
  const fz = pz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hashGrid(seedHash, ix, iz);
  const b = hashGrid(seedHash, ix + 1, iz);
  const c = hashGrid(seedHash, ix, iz + 1);
  const d = hashGrid(seedHash, ix + 1, iz + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, sx), THREE.MathUtils.lerp(c, d, sx), sz);
}

function fbm(seed, x, z, baseScale, octaves = 5) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let normalization = 0;
  for (let octave = 0; octave < octaves; octave++) {
    value += (smoothNoise(seed ^ (octave * 0x9e3779b1), x * frequency, z * frequency, baseScale) - 0.5) * amplitude;
    normalization += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value / normalization;
}

function ridgeNoise(seed, x, z, scale) {
  const noise = smoothNoise(seed, x, z, scale);
  return 1 - Math.abs(noise * 2 - 1);
}

function heightAt(x, z) {
  const continental = fbm(seedHash, x, z, 220, 5);
  const rolling = fbm(seedHash ^ 0x68bc21eb, x + 71, z - 38, 72, 4);
  const mountainMask = THREE.MathUtils.smoothstep(
    smoothNoise(seedHash ^ 0x1b873593, x - 260, z + 180, 420) +
      fbm(seedHash ^ 0xa24baedc, x, z, 180, 3) * 0.24,
    0.43,
    0.62
  );
  const ridge = ridgeNoise(seedHash ^ 0x48a7f2d1, x + 120, z - 90, 150);
  const peaks = THREE.MathUtils.smoothstep(ridge, 0.48, 0.82);
  const mountainDetail = fbm(seedHash ^ 0x85ebca6b, x - 31, z + 19, 38, 4);
  const valleys = fbm(seedHash ^ 0x27d4eb2f, x + 220, z + 310, 110, 3);
  const plateau = THREE.MathUtils.smoothstep(
    smoothNoise(seedHash ^ 0x177a4ad5, x + 500, z - 400, 280),
    0.52,
    0.68
  );

  const base = continental * 11 + rolling * 5;
  const mountains = mountainMask * (18 + peaks * peaks * 32 + mountainDetail * 9);
  const plateauFields = plateau * 8;
  const valleyCut = THREE.MathUtils.smoothstep(Math.abs(valleys), 0.02, 0.16) * -5;
  const localGlacier = -7 * Math.exp(-((x + 72) ** 2 + (z - 48) ** 2) / 1400);

  return base + mountains + plateauFields + valleyCut + localGlacier;
}

function createTerrainChunk(chunkX, chunkZ) {
  const size = terrainSize;
  const segments = terrainSegments;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  for (let i = 0; i < positions.count; i++) {
    const localX = positions.getX(i);
    const localZ = positions.getZ(i);
    const worldX = chunkX * size + localX;
    const worldZ = chunkZ * size + localZ;
    positions.setY(i, heightAt(worldX, worldZ));

    const broadField = fbm(seedHash ^ 0x51d7ca8b, worldX + 520, worldZ - 310, 230, 4);
    const poolField = smoothNoise(seedHash ^ 0x7c31d4cb, worldX - 180, worldZ + 430, 145);
    const detailField = smoothNoise(seedHash ^ 0x5b7abf19, worldX + 90, worldZ - 760, 54);
    const poolMask = THREE.MathUtils.smoothstep(poolField + broadField * 0.45 + detailField * 0.12, 0.57, 0.70);

    let bloom = [1, 1, 1];
    if (poolMask > 0.01) {
      const paletteIndex = Math.floor(hashGrid(seedHash ^ 0x3ac52f1a, Math.floor(worldX / 190), Math.floor(worldZ / 190)) * 5);
      const palettes = [
        [54, 178, 196],
        [72, 112, 220],
        [88, 210, 180],
        [123, 82, 190],
        [236, 116, 184]
      ];
      const selected = palettes[Math.min(4, paletteIndex)];
      bloom = selected.map(channel => 1 + (channel / 255 - 0.55) * poolMask * 0.55);
    }

    colors[i * 3] = bloom[0];
    colors[i * 3 + 1] = bloom[1];
    colors[i * 3 + 2] = bloom[2];
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: '#edf4f5',
    map: snowTexture,
    bumpMap: snowTexture,
    bumpScale: 0.28,
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.12
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(chunkX * size, 0, chunkZ * size);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
  terrainChunks.set(`${chunkX}:${chunkZ}`, mesh);
}

function updateTerrainChunks() {
  const centerX = Math.round(chunkUpdatePosition.x / terrainSize);
  const centerZ = Math.round(chunkUpdatePosition.y / terrainSize);
  const radius = 3;

  for (const [key, chunk] of terrainChunks) {
    const [x, z] = key.split(':').map(Number);
    if (Math.abs(x - centerX) > radius || Math.abs(z - centerZ) > radius) {
      scene.remove(chunk);
      chunk.geometry.dispose();
      terrainChunks.delete(key);
    }
  }

  let z = centerZ - radius;

  const createNextRow = () => {
    if (z > centerZ + radius) return;

    let x = centerX - radius;
    const createNextChunk = () => {
      if (x > centerX + radius) {
        z += 1;
        createNextRow();
        return;
      }

      const key = `${x}:${z}`;
      if (!terrainChunks.has(key)) createTerrainChunk(x, z);
      x += 1;
      queueMicrotask(createNextChunk);
    };

    createNextChunk();
  };

  createNextRow();
}

function createWorld(seed) {
  worldSeed = seed;
  for (const chunk of terrainChunks.values()) {
    scene.remove(chunk);
    chunk.geometry.dispose();
    chunk.material.dispose();
  }
  terrainChunks.clear();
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
  seedHash = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    seedHash = Math.imul(seedHash ^ seed.charCodeAt(i), 3432918353);
  }

  terrainHeight = heightAt;
  chunkUpdatePosition.set(controls.target.x, controls.target.z);
  updateTerrainChunks();

  if (!glitterParticles) glitterParticles = createGlitterParticles();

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
  const material = new THREE.MeshPhysicalMaterial({
    color: '#a8d9ea',
    roughness: 0.12,
    metalness: 0.05,
    transmission: 0.32,
    thickness: 2.8,
    ior: 1.31,
    transparent: true,
    opacity: 0.78,
    emissive: '#58aeca',
    emissiveIntensity: 0.28,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12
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
    linearDamping: 0.82,
    angularDamping: 0.94
  });
  physics.addBody(body);
  return { mesh, body, dragging: false, dragTarget: null, dragOffset: null, frozenUntil: performance.now() + 800, bodyYaw: random() * Math.PI * 2 };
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

renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());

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
  draggedBlock.dragOffset = draggedBlock.mesh.position.clone().sub(dragPoint);
  draggedBlock.dragTarget = dragPoint.clone().add(draggedBlock.dragOffset);
  lastDragPoint = dragPoint.clone();
  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointermove', event => {
  if (!draggedBlock) return;
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) return;
  const delta = dragPoint.clone().sub(lastDragPoint);
  draggedBlock.dragTarget.copy(dragPoint).add(draggedBlock.dragOffset);
  draggedBlock.body.wakeUp();
  const impulseScale = 22;
  draggedBlock.body.applyImpulse(new CANNON.Vec3(delta.x * impulseScale, 0, delta.z * impulseScale), draggedBlock.body.position);
  draggedBlock.body.velocity.x = THREE.MathUtils.clamp(draggedBlock.body.velocity.x, -22, 22);
  draggedBlock.body.velocity.z = THREE.MathUtils.clamp(draggedBlock.body.velocity.z, -22, 22);
  draggedBlock.body.angularVelocity.set(0, 0, 0);
  draggedBlock.bodyYaw -= delta.x * 0.012 + delta.z * 0.004;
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
    if (block.dragging && block.dragTarget) {
      const targetDeltaX = block.dragTarget.x - position.x;
      const targetDeltaZ = block.dragTarget.z - position.z;
      const distance = Math.hypot(targetDeltaX, targetDeltaZ);

      if (distance > 0.02) {
        const desiredSpeed = Math.min(22, distance * 8);
        const desiredVelocityX = targetDeltaX / distance * desiredSpeed;
        const desiredVelocityZ = targetDeltaZ / distance * desiredSpeed;
        block.body.velocity.x = THREE.MathUtils.lerp(block.body.velocity.x, desiredVelocityX, 0.38);
        block.body.velocity.z = THREE.MathUtils.lerp(block.body.velocity.z, desiredVelocityZ, 0.38);
        block.body.applyForce(new CANNON.Vec3(targetDeltaX * 18, 0, targetDeltaZ * 18), block.body.position);
      } else {
        block.body.velocity.x *= 0.72;
        block.body.velocity.z *= 0.72;
      }

      block.body.velocity.x = THREE.MathUtils.clamp(block.body.velocity.x, -22, 22);
      block.body.velocity.z = THREE.MathUtils.clamp(block.body.velocity.z, -22, 22);
    } else {
      block.body.velocity.x *= 0.94;
      block.body.velocity.z *= 0.94;
      block.body.velocity.x = THREE.MathUtils.clamp(block.body.velocity.x, -5, 5);
      block.body.velocity.z = THREE.MathUtils.clamp(block.body.velocity.z, -5, 5);
    }
    block.body.velocity.y = Math.max(0, block.body.velocity.y);
    block.body.angularVelocity.set(0, 0, 0);

    const epsilon = 1;
    const gradientX = (terrainHeight(position.x + epsilon, position.z) - terrainHeight(position.x - epsilon, position.z)) / (epsilon * 2);
    const gradientZ = (terrainHeight(position.x, position.z + epsilon) - terrainHeight(position.x, position.z - epsilon)) / (epsilon * 2);
    if (!block.dragging && performance.now() > block.frozenUntil) {
      block.body.applyForce(new CANNON.Vec3(-gradientX * 7, 0, -gradientZ * 7), block.body.position);
    }
  }

  block.body.quaternion.set(0, 0, 0, 1);

  const epsilon = 1.5;
  const gradientX = (terrainHeight(position.x + epsilon, position.z) - terrainHeight(position.x - epsilon, position.z)) / (epsilon * 2);
  const gradientZ = (terrainHeight(position.x, position.z + epsilon) - terrainHeight(position.x, position.z - epsilon)) / (epsilon * 2);
  const targetSlopeX = THREE.MathUtils.clamp(-gradientZ * 0.12, -0.12, 0.12);
  const targetSlopeZ = THREE.MathUtils.clamp(gradientX * 0.12, -0.12, 0.12);

  if (!block.visualRotation) {
    block.visualRotation = new THREE.Euler();
  }
  block.visualRotation.x = THREE.MathUtils.lerp(block.visualRotation.x, targetSlopeX, 0.035);
  block.visualRotation.z = THREE.MathUtils.lerp(block.visualRotation.z, targetSlopeZ, 0.035);

  block.mesh.position.set(position.x, position.y, position.z);
  block.mesh.quaternion.setFromEuler(new THREE.Euler(
    block.visualRotation.x,
    block.bodyYaw || 0,
    block.visualRotation.z,
    'XYZ'
 ));
}

const clock = new THREE.Clock();
let lastGlacierSpawn = 0;
let spawnRandom = xmur3(seedInput.value);

function animate() {
  window.__floeAnimationFrame = requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.033);
  physics.step(1 / 60, delta, 3);

  if (clock.elapsedTime - lastGlacierSpawn > 8 && iceBlocks.length < 45) {
    const x = -58 + spawnRandom() * 12;
    const z = 48 + (spawnRandom() - 0.5) * 18;
    iceBlocks.push(makeIceBlock(x, z, spawnRandom));
    lastGlacierSpawn = clock.elapsedTime;
  }

  iceBlocks.forEach(syncIceToTerrain);

  const chunkWorldX = controls.target.x;
  const chunkWorldZ = controls.target.z;
  const chunkDistance = chunkUpdatePosition.distanceTo(new THREE.Vector2(chunkWorldX, chunkWorldZ));
  if (chunkDistance > terrainSize * 0.75) {
    chunkUpdatePosition.set(chunkWorldX, chunkWorldZ);
    updateTerrainChunks();
  }

  if (keyboardState.size && terrainHeight) {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const movement = new THREE.Vector3();

    if (keyboardState.has('w')) movement.add(forward);
    if (keyboardState.has('s')) movement.sub(forward);
    if (keyboardState.has('d')) movement.add(right);
    if (keyboardState.has('a')) movement.sub(right);

    if (movement.lengthSq() > 0) {
      movement.normalize().multiplyScalar((keyboardState.has('shift') ? 95 : 48) * delta);
      controls.target.add(movement);
      camera.position.add(movement);
      controls.target.y = terrainHeight(controls.target.x, controls.target.z) + targetTerrainOffset;
      controls.update();
    }
  }

  sun.position.set(controls.target.x - 120, 170, controls.target.z + 85);
  sun.target.position.copy(controls.target);
  scene.add(sun.target);

  let cameraMotion = 0;
  const movementTarget = controls.target.clone();
  if (!animate.previousTarget) animate.previousTarget = movementTarget.clone();
  cameraMotion = movementTarget.distanceTo(animate.previousTarget);
  animate.previousTarget.copy(movementTarget);
  if (!animate.lastCameraPosition) animate.lastCameraPosition = camera.position.clone();
  cameraMotion = Math.max(cameraMotion, camera.position.distanceTo(animate.lastCameraPosition));
  animate.lastCameraPosition.copy(camera.position);
  animate.motionLevel = THREE.MathUtils.lerp(animate.motionLevel || 0, Math.min(cameraMotion * 18, 1), 0.16);

  if (glitterParticles) {
    glitterParticles.material.uniforms.uTime.value = clock.elapsedTime;
    glitterParticles.material.uniforms.uMotion.value = animate.motionLevel;
  }

  const elapsed = clock.elapsedTime;
  actors.forEach(actor => {
    const position = actor.mesh.position;
    position.y = terrainHeight(position.x, position.z) + 5.2 + Math.sin(elapsed * 2 + actor.phase) * 0.35;
  });

  renderer.render(scene, camera);
}
if (window.__floeAnimationFrame) {
  cancelAnimationFrame(window.__floeAnimationFrame);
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
