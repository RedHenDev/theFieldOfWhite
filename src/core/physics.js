import * as CANNON from 'cannon-es';

export const physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
physics.allowSleep = true;
physics.defaultContactMaterial.friction = 0.22;
