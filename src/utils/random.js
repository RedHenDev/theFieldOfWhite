const EMOJIS = ['❄️','🐧','🦆','🧊','⛸️','🏔️','🧤','🌨️','🌙','⭐','🦊','🐻','🦭','🧭','☃️','⛄','🎿','🛷','🌲','🏕️','🌌','🔭','🧊','❄️','🗻','☀️','🌙','🌟','🥶','🦭','🐋','🪨','🎐','🧘','⚓','🧶','🎲','🪁','🫧','🪶','🧪','🧭','🏔️','🌊','🪨','🧤','🧣','🎿','🛷','⛷️','🥾','🌨️','🌬️','🌧️','☁️','🌥️','🌤️','⛅','🌦️','🌕','🌖','🌗','🌘','🌑','🪐','🪶','❄️','⛄','🧊','🧿','🔮','💎','🌟','✨','🪄','🧭','🗺️','🏹','🪓','🪨','⛏️','🎣','🪢','🧵','🧶','🧸','🪆','🧩','🎲','🧮','🧷','🪡','🧺','🪣','🧯','🧰','🧪','🧫','🧬','🔬','🕯️','💡','🪔','🏮','🕰️','⏳','⌛','📡','🛰️','🚀','🛸','🛶','⛵','🚤','🛳️','⚓','🧭','🏔️','🗻','⛰️','🏕️','🏞️','🌄','🌅','🌌','🎑','🌠','🌈','🌊','💧','🫧','🧊','❄️','☃️','⛄','🧤','🧣','🥶','🦭','🐧','🐋','🦆','🦢','🐻','❄️','🌨️','🌬️','🌫️','☁️','🌥️','🌤️','☀️','🌙','🌟','⭐','🌠','✨','🎇','🎆','🧿','💎','🔮','🪩','🪄','🎐','🪁','🧭','🗺️','🧩','🎲','🪨','🏔️','🗻','⛰️','🏕️','🏞️','🌄','🌅','🌌','🌠','🌈','🌊','💧','🫧','🧊'];

// String seed -> stream of floats in [0, 1).
export function xmur3(str) {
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

// Integer seed -> stream of floats in [0, 1).
export function createRandom(seed) {
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    seed ^= seed + Math.imul(seed ^ (seed >>> 7), 61 | seed);
    return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(seed) {
  let hash = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 3432918353);
  }
  return hash;
}

export function randomEmojiSeed() {
  const values = new Uint32Array(9);
  crypto.getRandomValues(values);
  return Array.from(values, value => EMOJIS[value % EMOJIS.length]).join('');
}
