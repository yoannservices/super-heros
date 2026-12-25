/* Mobilier de rue et façades des immeubles bas : feux de carrefour (orange clignotant : les voitures passent sans s'arrêter),
   bancs, poubelles, escaliers de secours. Décor seul, sans collision, comme les lampadaires. */
import * as THREE from 'three';
import { scatter } from './scatter.js';
import { AV, ST, ISLAND, roads, inPark } from './layout.js';

const box = (w, h, d, x, y, z, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);

// un étage d'escalier de secours : face +z, accroché au mur en z = 0, 6,4 m de large (2 travées), h = hauteur d'étage
export function fireEscape(PROPS, h = 3.6) {
  const o = [box(5.4, 0.07, 1.15, 0, 0, 0.6)], W = 2.7, L = Math.hypot(3.4, h);
  for (const y of [0.5, 0.98]) o.push(box(5.4, 0.045, 0.045, 0, y, 1.16), box(0.045, 0.045, 1.15, -W, y, 0.6), box(0.045, 0.045, 1.15, W, y, 0.6));
  for (let i = 0; i <= 6; i++) o.push(box(0.035, 1, 0.035, -W + i * 0.9, 0.5, 1.16));
  for (const z of [0.42, 0.92]) o.push(box(L, 0.13, 0.04, 0.2, h / 2, z, Math.atan2(h, 3.4)));
  for (let i = 1; i < 9; i++) o.push(box(0.24, 0.03, 0.5, -1.5 + i * 0.378, i * h / 9, 0.67));
  for (const x of [-2.2, 2.2]) o.push(new THREE.BoxGeometry(0.06, 1.3, 0.06).rotateX(0.8).translate(x, -0.45, 0.5));
  return PROPS.join(o);
}
export function buildFurniture(root, PROPS, walk, escapes, dark, rand) {
  const iron = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.6, metalness: 0.6 });
  scatter(root, fireEscape(PROPS), iron, escapes, { far: 150, cast: true });
  // feux : mât, potence au-dessus de l'avenue, boîtier à trois lentilles à visières
  const heads = [[5.6, 5.5], [2.6, 5.35]], sg = [PROPS.lampPole(6, 0.12), PROPS.lampArm(5.95, 5.8, 1.1, 0.07)], lens = [], off = [];
  for (const [x, y] of heads) { sg.push(PROPS.soft(0.34, 1.05, 0.26, 0.04).translate(x, y - 0.3, 0)); for (const f of [-1, 1]) for (let i = 0; i < 3; i++) { (i === 1 ? lens : off).push(new THREE.CircleGeometry(0.115, 12).rotateY(f > 0 ? 0 : Math.PI).translate(x, y + 0.03 - i * 0.33, f * 0.137)); } }
  const pts = [], rd = roads(), a = AV / 2 + 1, s = ST / 2 + 1, isl = (x, z) => x > ISLAND.x0 + 2 && x < ISLAND.x1 - 2 && z > ISLAND.z0 + 2 && z < ISLAND.z1 - 2 && !inPark(x, z, 1);
  for (const x of rd.avenues) for (const z of rd.streets) { if (isl(x - a, z - s)) pts.push({ x: x - a, y: 0.16, z: z - s }); if (isl(x + a, z + s)) pts.push({ x: x + a, y: 0.16, z: z + s, ry: Math.PI }); }
  const amber = new THREE.MeshBasicMaterial({ color: 0xffa21a }), glass = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.2 }); amber.userData.noLod = true;
  scatter(root, PROPS.join(sg), dark, pts, { far: 260, cast: true }); scatter(root, PROPS.join(lens), amber, pts, { far: 420, recv: false }); scatter(root, PROPS.join(off), glass, pts, { far: 110, recv: false });
  // bancs dos à la façade, poubelles aux angles
  const bench = [], bin = [];
  for (const b of walk) {
    if (b.zone === 'docks') continue;
    for (const f of [-1, 1]) { const z = b.cz + f * (b.d / 2 - 1.5); if (rand() < 0.7) bench.push({ x: b.cx + (rand() - 0.5) * 60, y: 0.16, z, ry: f > 0 ? 0 : Math.PI }); bin.push({ x: b.cx + f * (b.w / 2 - 3.6), y: 0.16, z: b.cz + f * (b.d / 2 - 1.1) }); }
  }
  scatter(root, PROPS.bench(1.8, 0.85, 0.6), new THREE.MeshStandardMaterial({ color: 0x5b4030, roughness: 0.75 }), bench, { far: 110, cast: true });
  scatter(root, PROPS.join([new THREE.CylinderGeometry(0.32, 0.26, 0.85, 12, 1, true).translate(0, 0.45, 0), new THREE.TorusGeometry(0.33, 0.035, 5, 14).rotateX(Math.PI / 2).translate(0, 0.88, 0), new THREE.CylinderGeometry(0.29, 0.29, 0.04, 12).translate(0, 0.78, 0)]), new THREE.MeshStandardMaterial({ color: 0x24402f, roughness: 0.55, metalness: 0.4, side: THREE.DoubleSide }), bin, { far: 110, cast: true });
  return { blink: (t, n) => { const on = (t * 0.9) % 1 < 0.55; amber.color.setRGB(on ? 1 : 0.16, on ? 0.5 + 0.1 * n : 0.08, on ? 0.04 : 0.01); } };
}
