import assert from 'node:assert/strict';
import { travelAngles } from '../src/heroes/movement.js';

assert.deepEqual(travelAngles({ x: 1, y: 0, z: 0 }), { yaw: Math.PI / 2, pitch: 0 }, 'corps face à droite');
assert.deepEqual(travelAngles({ x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 }), { yaw: 0, pitch: Math.PI / 4 }, 'corps suit une montée');
assert.equal(travelAngles({ x: 0, y: 0, z: 0 }), null, 'pas de direction à l’arrêt');
console.log('movement.mjs : tous les tests passent');
