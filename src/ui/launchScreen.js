import { Blocks, Shuffle, createElement } from 'lucide';
import { randomEmojiSeed } from '../utils/random.js';
import { mountBlueprintEditor } from './blueprintEditor.js';
import { mountPenguinRadio } from './penguinRadio.js';
import penguinIdle from '../assets/penguin_idle.png';
import duckSprite from '../assets/ducky.png';

// Renders the launch dialog, HUD and help into `app`; returns the pre-filled seed.
export function mountLaunchScreen(app, onLaunch) {
  app.innerHTML = `
  <div class="launch-screen" id="launchScreen">
    <form class="seed-dialog" id="seedForm">
      <div class="launch-mascot"><img src="${penguinIdle}" alt="" /><span>THE FIELD OF WHITE</span><span class="launch-duck" aria-hidden="true" style="background-image: url('${duckSprite}')"></span></div>
      <h1>SnowFloe<span>Penguin vs Duck</span></h1>
      <label class="seed-label" for="seedInput">Your world seed <span>3 emojis, letters or numbers</span></label>
      <div class="seed-row">
        <input class="seed-input" id="seedInput" aria-label="Three emoji seed" maxlength="9" autocomplete="off" />
        <button class="shuffle" id="shuffleSeed" type="button" title="Random seed" aria-label="Random seed"></button>
      </div>
      <button class="launch-button" type="submit">Let's go <span aria-hidden="true">&rarr;</span></button>
    </form>
  </div>
  <div class="hud" id="hud"><div class="seed-badge" id="seedBadge"></div></div>
  <div class="help" id="help">WASD or left-drag to pan · Right-drag to rotate · Move the mouse over an ice block to push it · Scroll to zoom</div>
`;

  const radio = mountPenguinRadio(app);
  const openEditor = mountBlueprintEditor(app);

  // Colonies read saved blueprints when they start a build, so saving mid-game takes effect.
  const editorButton = document.createElement('button');
  editorButton.type = 'button';
  editorButton.className = 'hud-button';
  editorButton.title = 'Blueprint editor';
  editorButton.setAttribute('aria-label', 'Open blueprint editor');
  editorButton.append(createElement(Blocks, { 'aria-hidden': 'true' }));
  editorButton.addEventListener('click', openEditor);
  app.querySelector('#hud').append(editorButton);

  const seedInput = app.querySelector('#seedInput');
  app.querySelector('#shuffleSeed').append(createElement(Shuffle, { 'aria-hidden': 'true' }));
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
