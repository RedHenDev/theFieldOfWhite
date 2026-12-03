import { camera, controls } from '../core/scene.js';

let context = null;
let master = null;
let noiseBuffer = null;
let lastIce = -Infinity;
let lastPush = -Infinity;
let nextPenguin = 0;
let nextDuck = 0;

export function initSound() {
  const unlock = () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0.22;
        master.connect(context.destination);
        noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.3), context.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      context = null;
    }
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

function outputAt(x, z, maxDistance, nearDistance = 0) {
  if (!context || context.state !== 'running') return null;
  const dx = x - controls.target.x;
  const dz = z - controls.target.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= maxDistance) return null;
  const gain = context.createGain();
  gain.gain.value = nearDistance
    ? Math.pow(1 - Math.max(0, distance - nearDistance) / (maxDistance - nearDistance), 1.15)
    : Math.pow(1 - distance / maxDistance, 1.5);
  if (context.createStereoPanner) {
    const panner = context.createStereoPanner();
    const cameraRight = camera.matrixWorld.elements;
    panner.pan.value = Math.max(-1, Math.min(1, (dx * cameraRight[0] + dz * cameraRight[2]) / 75));
    gain.connect(panner);
    panner.connect(master);
  } else {
    gain.connect(master);
  }
  return gain;
}

function tone(output, type, startFrequency, endFrequency, duration, volume, delay = 0) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(startFrequency, start);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope);
  envelope.connect(output);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

function noise(output, cutoff, duration, volume) {
  const start = context.currentTime;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  source.buffer = noiseBuffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  envelope.gain.setValueAtTime(volume, start);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(output);
  source.start(start);
  source.stop(start + duration);
}

function animalCall(output, type, pitch, duration, volume, delay = 0) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const filter = context.createBiquadFilter();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(pitch, start);
  oscillator.frequency.setValueAtTime(pitch * 0.85, start + duration * 0.35);
  oscillator.frequency.setValueAtTime(pitch * 0.72, start + duration * 0.7);
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(pitch * 2.8, start);
  filter.frequency.linearRampToValueAtTime(pitch * 1.8, start + duration);
  filter.Q.value = 0.8;
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.linearRampToValueAtTime(volume, start + 0.025);
  envelope.gain.setValueAtTime(volume * 0.8, start + duration * 0.55);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(filter);
  filter.connect(envelope);
  envelope.connect(output);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

export function playIceCollision(x, z, speed) {
  if (!context || context.currentTime - lastIce < 0.15) return;
  const output = outputAt(x, z, 180);
  if (!output) return;
  lastIce = context.currentTime;
  const volume = Math.min(0.18, 0.07 + speed * 0.008);
  const pitch = 1100 + Math.random() * 320;
  tone(output, 'sine', pitch, pitch * 0.97, 0.22, volume);
  tone(output, 'sine', pitch * 1.72, pitch * 1.68, 0.15, volume * 0.45, 0.015);
}

export function playBlockPush(x, z) {
  if (!context || context.currentTime - lastPush < 0.25) return;
  const output = outputAt(x, z, 160);
  if (!output) return;
  lastPush = context.currentTime;
  tone(output, 'sine', 115, 55, 0.18, 0.22);
  noise(output, 320, 0.12, 0.12);
}

export function playRegionDiscovery() {
  if (!context || context.state !== 'running' || !master) return;
  const notes = [659.25, 830.61, 987.77, 1318.51];
  notes.forEach((frequency, index) => {
    tone(master, 'sine', frequency, frequency * 0.998, 0.38, 0.16, index * 0.1);
    tone(master, 'sine', frequency * 2, frequency * 1.99, 0.22, 0.035, index * 0.1);
  });
}

export function updatePenguinSounds(elapsedTime, penguins) {
  if (!context || context.state !== 'running' || elapsedTime < nextPenguin) return;
  nextPenguin = elapsedTime + 2;
  let nearest = null;
  let bestDistance = 150;
  for (const penguin of penguins) {
    if (penguin.colonyType !== 'colony' || penguin.fishStage === 'diving') continue;
    const distance = Math.hypot(penguin.x - controls.target.x, penguin.z - controls.target.z);
    if (distance < bestDistance) {
      nearest = penguin;
      bestDistance = distance;
    }
  }
  if (!nearest) return;
  const output = outputAt(nearest.x, nearest.z, 180, 45);
  if (!output) return;
  nextPenguin = elapsedTime + 5 + Math.random() * 7;
  const pitch = nearest.isBaby ? 420 : 310;
  animalCall(output, 'sawtooth', pitch, 0.38, 0.4);
  animalCall(output, 'triangle', pitch * 0.98, 0.31, 0.18, 0.02);
  noise(output, 800, 0.16, 0.06);
}

export function updateDuckSound(elapsedTime, x, z) {
  if (!context || context.state !== 'running' || elapsedTime < nextDuck) return;
  const output = outputAt(x, z, 210, 45);
  if (!output) return;
  nextDuck = elapsedTime + 4 + Math.random() * 6;
  const pitch = 430 + Math.random() * 65;
  animalCall(output, 'square', pitch, 0.2, 0.3);
  animalCall(output, 'square', pitch * 0.9, 0.18, 0.26, 0.26);
}