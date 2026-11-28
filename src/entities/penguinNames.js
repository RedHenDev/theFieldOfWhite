import { createRandom, hashSeed } from '../utils/random.js';

const FIRST_NAMES = [
  'Edward', 'Brin', 'Mabel', 'Percy', 'Pip', 'Winnie', 'Bertie', 'Doris',
  'Alfie', 'Tilda', 'Nell', 'Rupert', 'Cecil', 'Minnie', 'Otto', 'Dot',
  'Edith', 'Wilfred', 'Poppy', 'Basil', 'Milo', 'Agnes', 'Felix', 'Posy',
  'Archie', 'Bea', 'Hugo', 'Clover', 'Monty', 'Fergus', 'Elsie', 'Muriel'
];

const LAST_NAMES = [
  'Smartly', 'Winkles', 'Wobble', 'Tiddly', 'Frostwick', 'Puddles', 'Snibbs', 'Pumble',
  'Noodle', 'Flipperton', 'Bumbles', 'Snowberry', 'Twizzle', 'Pipkin', 'Waddles', 'Muddle',
  'Crumpet', 'Pebble', 'Tumble', 'Fizzle', 'Dabble', 'Puffles', 'Quibble', 'Bramble',
  'Whiffle', 'Nibbles', 'Plumpton', 'Sprinkles', 'Dimple', 'Fiddlesticks', 'Wiggles', 'Thimble'
];

export function penguinName(seedHash, cellX, cellZ, index) {
  const random = createRandom(hashSeed(`${seedHash}:${cellX}:${cellZ}:${index}:penguin-name`));
  return `${FIRST_NAMES[Math.floor(random() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(random() * LAST_NAMES.length)]}`;
}