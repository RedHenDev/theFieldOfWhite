import { randomEmojiSeed } from '../utils/random.js';
import { mountPenguinRadio } from './penguinRadio.js';

// Renders the launch dialog, HUD and help into `app`; returns the pre-filled seed.
export function mountLaunchScreen(app, onLaunch) {
  app.innerHTML = `
  <div class="launch-screen" id="launchScreen">
    <form class="seed-dialog" id="seedForm">
      <h1>SnowFloe: Penguin vs Duck</h1>
      <p>choose 3 emojis (or 3 letters/numbers) to SEED snowscape</p>
      <div class="seed-row">
        <input class="seed-input" id="seedInput" aria-label="Three emoji seed" maxlength="9" autocomplete="off" />
        <button class="shuffle" id="shuffleSeed" type="button" title="Random seed" aria-label="Random seed">↻</button>
      </div>
      <button class="launch-button" type="submit">Launch world</button>
    </form>
  </div>
  <div class="hud" id="hud"><div class="seed-badge" id="seedBadge"></div></div>
  <div class="help" id="help">WASD or left-drag to pan · Right-drag to rotate · Move the mouse over an ice block to push it · Scroll to zoom</div>
`;

  const radio = mountPenguinRadio(app);

  const seedInput = app.querySelector('#seedInput');
  seedInput.value = randomEmojiSeed();
  seedInput.addEventListener('focus', () => seedInput.select());

  app.querySelector('#shuffleSeed').addEventListener('click', () => {
    seedInput.value = randomEmojiSeed();
    seedInput.focus();
    seedInput.select();
  });

  app.querySelector('#seedForm').addEventListener('submit', event => {
    event.preventDefault();
    const seed = seedInput.value.trim() || randomEmojiSeed();
    seedInput.value = seed;
    onLaunch(seed);
    app.querySelector('#launchScreen').classList.add('hidden');
    app.querySelector('#hud').classList.add('visible');
    app.querySelector('#help').classList.add('visible');
    app.querySelector('#seedBadge').textContent = seed;
    radio.hidden = false;
  });

  return seedInput.value;
}
