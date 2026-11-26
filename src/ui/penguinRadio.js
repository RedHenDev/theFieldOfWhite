import { createElement, RadioReceiver, Volume2 } from 'lucide';
import theShame from '../assets/the_shame.m4a?url';
import theSun from '../assets/the_sun.m4a?url';
import trumanPeyote from '../assets/truman_peyote.mp3?url';
import weThirst from '../assets/we_thirst.mp3?url';

const tracks = [
  { url: theShame, gain: 1, type: 'audio/mp4; codecs="mp4a.40.2"' },
  { url: theSun, gain: 1, type: 'audio/mp4; codecs="mp4a.40.2"' },
  { url: trumanPeyote, gain: 0.6, type: 'audio/mpeg' },
  { url: weThirst, gain: 0.6, type: 'audio/mpeg' }
];

export function mountPenguinRadio(app) {
  const radio = document.createElement('div');
  radio.className = 'penguin-radio';
  radio.hidden = true;
  radio.setAttribute('role', 'group');
  radio.setAttribute('aria-label', 'Penguin radio');

  const volumeControl = document.createElement('div');
  volumeControl.className = 'penguin-radio-volume';
  volumeControl.hidden = true;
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
  button.append(createElement(RadioReceiver, { 'aria-hidden': 'true' }));
  radio.append(volumeControl, button);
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
    volumeControl.hidden = !enabled;
  }

  function play() {
    const request = ++playbackRequest;
    audio.play().catch(() => {
      if (!enabled || request !== playbackRequest) return;
      enabled = false;
      updateControls(true);
    });
  }

  button.addEventListener('click', () => {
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
  });

  volume.addEventListener('input', updateVolume);
  audio.addEventListener('ended', () => {
    if (!enabled) return;
    trackIndex = (trackIndex + 1) % playableTracks.length;
    audio.src = playableTracks[trackIndex].url;
    updateVolume();
    play();
  });

  if (playableTracks.length) audio.src = playableTracks[trackIndex].url;
  updateVolume();
  updateControls();
  return radio;
}