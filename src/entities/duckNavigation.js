export const NEARBY_DUCK_DISTANCE = 350;
export const DUCK_RELOCATION_DISTANCE = 500;

export function findRelocationCandidate(groups, cameraX, cameraZ, outsideView) {
  const distance = duck => Math.hypot(duck.x - cameraX, duck.z - cameraZ);
  if (groups.some(group => group.active && group.ducks.some(duck => distance(duck) < NEARBY_DUCK_DISTANCE))) return null;
  const eligible = group => group.initialized
    && group.ducks.every(duck => distance(duck) > DUCK_RELOCATION_DISTANCE && outsideView(duck.x, duck.z));
  return groups.find(group => !group.active && eligible(group)) ?? groups.find(eligible) ?? null;
}