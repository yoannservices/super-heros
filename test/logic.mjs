// Tests sans navigateur : plan de la ville et collisions 3D (toile, grappin, murs). Lancer : node test/logic.mjs
import assert from 'node:assert/strict';
import { blocks, roads, district, onIsland, inPark, ISLAND, PARK, BRIDGE, SIDE, FOOT, NX } from '../src/world/layout.js';
import { Collide } from '../src/world/collide.js';

// plan
const B = blocks();
assert.ok(B.length > 200, 'assez d’îlots');
assert.ok(B.every((b) => onIsland(b.cx, b.cz)), 'îlots sur l’île');
assert.equal(district(0, (PARK.z0 + PARK.z1) / 2), 'park');
const R = roads(); assert.ok(R.avenues.length >= 8 && R.streets.length >= 25, 'avenues et rues');
assert.ok(R.avenues.every((x) => x >= ISLAND.x0 && x <= ISLAND.x1));
// rues élargies (2026-12-14) : même grille, aucun îlot sur la rampe du pont, emprises dans l'îlot et sans chevauchement
assert.equal(new Set(B.map((b) => b.cx)).size, NX, 'colonnes d’îlots fixées');
assert.ok(B.every((b) => !(b.cx + b.w / 2 > 530 && Math.abs(b.cz - BRIDGE.z) < b.d / 2 + BRIDGE.w / 2)), 'aucun îlot sur la rampe du pont');
const inside = (r, b) => r.x0 >= b.cx - b.w / 2 - 1e-6 && r.x1 <= b.cx + b.w / 2 + 1e-6 && r.z0 >= b.cz - b.d / 2 - 1e-6 && r.z1 <= b.cz + b.d / 2 + 1e-6;
const over = (a, c) => a.x0 < c.x1 && c.x0 < a.x1 && a.z0 < c.z1 && c.z0 < a.z1;
const rect = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const b0 = B[0], hw = b0.w / 2, hd = b0.d / 2, { TW, TD, LW, LD } = FOOT;
const tall = [-1, 1].map((sx) => rect(b0.cx + sx * (hw - TW / 2 - SIDE), b0.cz, TW, TD));
const low = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => rect(b0.cx + sx * (hw - LW / 2 - SIDE), b0.cz + sz * (hd - LD / 2 - SIDE / 2), LW, LD)));
for (const g of [tall, low]) { assert.ok(g.every((r) => inside(r, b0)), 'emprise dans l’îlot'); for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) assert.ok(!over(g[i], g[j]), 'emprises sans chevauchement'); }
assert.ok(96 <= b0.w && b0.w - 4 > 0, 'monuments dans l’îlot');
// parc : rues intérieures interdites aux voitures, rues du pourtour permises
assert.ok(inPark(6, -500) && inPark(0, -414), 'rues intérieures du parc');
assert.ok(!inPark(-258, -500) && !inPark(270, -500) && !inPark(0, -774) && !inPark(0, -270), 'rues du pourtour du parc');

// collisions : une tour de 40 x 40 x 100 au centre
const C = new Collide(); C.addC(0, 0, 0, 40, 100, 40);
const v = (x, y, z) => ({ x, y, z });
// rayon horizontal vers la façade -x
let h = C.ray(v(-60, 10, 0), v(1, 0, 0), 100);
assert.ok(h && Math.abs(h.x + 20) < 1e-6 && h.nx === -1, 'rayon : façade touchée avec la bonne normale');
// rayon vers le bas : toit puis sol
h = C.ray(v(0, 150, 0), v(0, -1, 0), 200); assert.ok(Math.abs(h.y - 100) < 1e-6 && h.ny === 1, 'toit');
h = C.ray(v(50, 20, 50), v(0, -1, 0), 50); assert.ok(h && h.b === null && Math.abs(h.y) < 1e-6, 'sol');
// sol sous un point : toit si on est au-dessus, rue sinon
assert.equal(C.ground(0, 0, 101), 100); assert.equal(C.ground(0, 0, 50), 0); assert.equal(C.ground(30, 30, 200), 0);
// poussée hors du mur
const p = v(-20.2, 5, 0); const w = C.push(p, 0.5, 1.8); assert.ok(w && w.x === -1 && Math.abs(p.x + 20.5) < 1e-6, 'sortie du mur');
// ancre automatique : devant, au-dessus, à portée
const a = C.anchor(v(-40, 10, 0), v(-25, 36, 0), v(1, 0, 0), 70, 7);
assert.ok(a && a.y >= 17 && a.x <= -20 + 1e-6, 'ancre sur la façade devant et au-dessus');
assert.equal(C.anchor(v(-40, 10, 0), v(-60, 36, 0), v(-1, 0, 0), 70, 7), null, 'pas d’ancre derrière');

console.log('logic.mjs : tous les tests passent');
