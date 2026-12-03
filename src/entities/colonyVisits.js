export const COLONY_VISIT_RADIUS = 90;

export class ColonyVisits {
  constructor() {
    this.owners = new Map();
  }

  owner(key) {
    return this.owners.get(key) ?? null;
  }

  claim(group, key) {
    const owner = this.owner(key);
    if ((owner && owner !== group) || (group.colonyKey && group.colonyKey !== key)) return false;
    this.owners.set(key, group);
    group.colonyKey = key;
    return true;
  }

  release(group) {
    if (group.colonyKey && this.owner(group.colonyKey) === group) this.owners.delete(group.colonyKey);
    group.colonyKey = null;
    group.colonyVisitStarted = null;
    group.colonyAssignedAt = null;
    group.colonyDeparting = false;
  }
}

export function colonyDistance(site, x, z) {
  return Math.hypot(x - site.fishX, z - site.fishZ);
}

export function allDucksOutside(group, site, margin = 0) {
  return group.ducks.every(duck => colonyDistance(site, duck.x, duck.z) >= COLONY_VISIT_RADIUS + margin);
}

export function avoidColony(site, startX, startZ, nextX, nextZ, heading = 0) {
  const startDistance = colonyDistance(site, startX, startZ);
  const nextDistance = colonyDistance(site, nextX, nextZ);
  if (nextDistance >= COLONY_VISIT_RADIUS || (startDistance < COLONY_VISIT_RADIUS && nextDistance > startDistance)) {
    return { x: nextX, z: nextZ };
  }
  const step = Math.hypot(nextX - startX, nextZ - startZ);
  if (!step) return { x: startX, z: startZ };
  const normalX = startDistance > 0.01 ? (startX - site.fishX) / startDistance : Math.sin(heading);
  const normalZ = startDistance > 0.01 ? (startZ - site.fishZ) / startDistance : Math.cos(heading);
  if (startDistance < COLONY_VISIT_RADIUS) {
    return { x: startX + normalX * step, z: startZ + normalZ * step };
  }
  const tangentX = -normalZ;
  const tangentZ = normalX;
  const direction = tangentX * (nextX - startX) + tangentZ * (nextZ - startZ) >= 0 ? 1 : -1;
  return { x: startX + tangentX * step * direction, z: startZ + tangentZ * step * direction };
}