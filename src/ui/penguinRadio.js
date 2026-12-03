import { createElement, Music2, Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide';
import theShame from '../assets/the_shame.m4a?url';
import theSun from '../assets/the_sun.m4a?url';
import trumanPeyote from '../assets/truman_peyote.mp3?url';
import weThirst from '../assets/we_thirst.mp3?url';
import penguinIdle from '../assets/penguin_idle.png';

const tracks = [
  { title: 'The Shame', url: theShame, gain: 1, type: 'audio/mp4; codecs="mp4a.40.2"' },
  { title: 'The Sun', url: theSun, gain: 1, type: 'audio/mp4; codecs="mp4a.40.2"' },
  { title: 'Truman Peyote', url: trumanPeyote, gain: 0.6, type: 'audio/mpeg' },
  { title: 'We Thirst', url: weThirst, gain: 0.6, type: 'audio/mpeg' }
];

export function mountPenguinRadio(app) {
  const radio = document.createElement('div');
  radio.className = 'penguin-radio';
  radio.hidden = true;
  radio.setAttribute('role', 'group');
  radio.setAttribute('aria-label', 'Penguin radio');

  const controls = document.createElement('div');
  controls.className = 'penguin-radio-controls';

  const trackName = document.createElement('span');
  trackName.className = 'penguin-radio-track';

  function makeControl(icon, label) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'penguin-radio-control';
    control.title = label;
    control.setAttribute('aria-label', label);
    control.append(createElement(icon, { 'aria-hidden': 'true' }));
    return control;
  }

  const previous = makeControl(SkipBack, 'Previous track');
  const playback = makeControl(Play, 'Play radio');
  const next = makeControl(SkipForward, 'Next track');
  const volumeControl = document.createElement('div');
  volumeControl.className = 'penguin-radio-volume';
  volumeControl.append(createElement(Volume2, { 'aria-hidden': 'true' }));

  const volume = document.createElement('input');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.value = '35';
  volume.setAttribute('aria-label', 'Penguin radio volume');
  volumeControl.append(volume);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'penguin-radio-toggle';
  const penguin = document.createElement('img');
  penguin.src = penguinIdle;
  penguin.alt = '';
  const note = createElement(Music2, { 'aria-hidden': 'true', class: 'penguin-radio-note' });
  button.append(penguin, note);
  controls.append(trackName, previous, playback, next, volumeControl);
  radio.append(controls, button);
  app.append(radio);

  const audio = new Audio();
  audio.preload = 'none';
  const playableTracks = tracks.filter(track => audio.canPlayType(track.type));
  let trackIndex = 0;
  let enabled = false;
  let playbackRequest = 0;

  function updateVolume() {
    audio.volume = Number(volume.value) / 100 * (playableTracks[trackIndex]?.gain ?? 1);
  }

  function updateControls(failed = false) {
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Turn penguin radio off' : 'Turn penguin radio on');
    button.title = failed ? 'Penguin radio could not start' : enabled ? 'Turn penguin radio off' : 'Turn penguin radio on';
    playback.replaceChildren(createElement(enabled ? Pause : Play, { 'aria-hidden': 'true' }));
    playback.setAttribute('aria-label', enabled ? 'Pause radio' : 'Play radio');
    playback.title = enabled ? 'Pause radio' : 'Play radio';
    trackName.textContent = playableTracks[trackIndex]?.title ?? 'No playable tracks';
    trackName.title = trackName.textContent;
    previous.disabled = !playableTracks.length;
    next.disabled = !playableTracks.length;
    playback.disabled = !playableTracks.length;
  }

  function play() {
    const request = ++playbackRequest;
    audio.play().catch(() => {
      if (!enabled || request !== playbackRequest) return;
      enabled = false;
      updateControls(true);
    });
  }

  function togglePlayback() {
    enabled = !enabled;
    updateControls();
    if (enabled) {
      if (!playableTracks.length) {
        enabled = false;
        updateControls(true);
        return;
      }
      updateVolume();
      play();
    } else {
      playbackRequest++;
      audio.pause();
    }
  }

  function selectTrack(index) {
    if (!playableTracks.length) return;
    trackIndex = (index + playableTracks.length) % playableTracks.length;
    playbackRequest++;
    audio.src = playableTracks[trackIndex].url;
    updateVolume();
    updateControls();
    if (enabled) play();
  }

  button.addEventListener('click', togglePlayback);
  button.addEventListener('click', () => {
    if (window.matchMedia?.('(hover: none)').matches) radio.classList.toggle('expanded');
  });
  radio.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && radio.contains(document.activeElement)) document.activeElement.blur();
  });
  document.addEventListener('pointerdown', event => {
    if (!radio.contains(event.target)) radio.classList.remove('expanded');
  });
  playback.addEventListener('click', togglePlayback);
  previous.addEventListener('click', () => {
    if (audio.currentTime > 3) audio.currentTime = 0;
    else selectTrack(trackIndex - 1);
  });
  next.addEventListener('click', () => selectTrack(trackIndex + 1));

  volume.addEventListener('input', updateVolume);
  audio.addEventListener('ended', () => {
    if (!enabled) return;
    selectTrack(trackIndex + 1);
  });

  if (playableTracks.length) audio.src = playableTracks[trackIndex].url;
  updateVolume();
  updateControls();
  return radio;
}