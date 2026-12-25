/* Modèles de la voiture et de la moto de Batman : carrosserie par sections courbes (fuseau), ailes balayées autour des roues,
   suspensions, pneus et jantes tournés, tuyère, habitacle. Tout ce qui ne bouge pas est fusionné par matière.
   Dessin original : silhouette basse à nez long, deux nacelles latérales, dérives arrière. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas } from '../core/util.js';
import { bloc as blocFin, paintTex, sst } from '../heroes/body.js';

const PI = Math.PI, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const nu = (g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; };
// petite pièce à arêtes cassées, légère ; les grandes (sièges) gardent le bloc arrondi fin
export function bloc(w, h, d, a = 0.3) { if (Math.min(w, h) > 0.2) return blocFin(w, h, d, a); const b = Math.min(d, w, h) * 0.18, x = w / 2 - b, y = h / 2 - b, s = new THREE.Shape([[-x, -y], [x, -y], [x, y], [-x, y]].map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1 }); g.translate(0, 0, -d / 2 + b); return g; }
export class Lot { // pièces fixes, une seule géométrie par matière
  constructor() { this.m = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const g = nu(geo); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this; }
  dans(group) { for (const [mat, L] of this.m) { const k = new THREE.Mesh(mergeGeometries(L), mat); k.castShadow = !mat.transparent; k.receiveShadow = true; group.add(k); } return group; }
}
export const tube = (pts, r, n = 24, c = 8, ferme = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => v3(...p)), ferme), n, r, c, ferme);
export const tour = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
// profil 2D lissé (z, y) extrudé sur la largeur, arêtes rondes
export function aile2(pts, w, b = 0.015) { const s = new THREE.Shape(), q = pts.map(([a, c]) => new THREE.Vector2(a, c)), n = q.length, near = (i, t) => q[i % n].clone().lerp(q[(i + 1) % n], t); s.moveTo(...near(0, 0.15).toArray()); for (let i = 0; i < n; i++) { s.lineTo(...near(i, 0.85).toArray()); const e = near(i + 1, 0.15), c = q[(i + 1) % n]; s.quadraticCurveTo(c.x, c.y, e.x, e.y); } const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(w - 2 * b) / 2); g.rotateY(-PI / 2); return g; }

/* fuseau : sections superellipse le long de z. Ligne = [z, demi-largeur, bas, ceinture, haut, carrure]. trou(x, y, z) retire des facettes. */
class Fuseau {
  constructor(T) { this.T = T.slice().sort((a, b) => a[0] - b[0]); }
  sec(z) { const T = this.T, n = T.length; if (z <= T[0][0]) return T[0]; if (z >= T[n - 1][0]) return T[n - 1]; let i = 0; while (T[i + 1][0] < z) i++; const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(n - 1, i + 2)], h = c[0] - b[0], t = (z - b[0]) / h; return b.map((_, k) => { if (!k) return z; const m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * h, m1 = (d[k] - b[k]) / (d[0] - b[0] || 1) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1; }); }
  pt(z, a) { const [, W, y0, yb, y1, n] = this.sec(z), c = Math.cos(a), s = Math.sin(a), e = 2 / n, up = s >= 0; return v3(W * Math.sign(c) * Math.abs(c) ** e, yb + (up ? (y1 - yb) * Math.abs(s) ** e : -(yb - y0) * Math.abs(s) ** 0.45), z); }
  haut(x, z) { const [, W, , yb, y1, n] = this.sec(z); return yb + (y1 - yb) * Math.max(0, 1 - Math.abs(x / W) ** n) ** (1 / n); }
  geo(nz = 90, na = 56, trou = null, ox = 0) {
    const T = this.T, z0 = T[0][0], z1 = T[T.length - 1][0], P = [], U = [], I = []; for (let i = 0; i <= nz; i++) { const z = z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos(i / nz * PI)) * 0.4 + (z1 - z0) * i / nz * 0.6; for (let j = 0; j <= na; j++) { const p = this.pt(z, -PI / 2 + j / na * PI * 2); P.push(p.x + ox, p.y, p.z); U.push(z / 2.4, j / na * 2); } }
    for (const [i, z] of [[0, z0], [nz, z1]]) { const [, , , yb] = this.sec(z), c = P.length / 3; P.push(ox, yb, z); U.push(z / 2.4, 0); for (let j = 0; j < na; j++) { const a = i * (na + 1) + j; I.push(...(i ? [c, a, a + 1] : [c, a + 1, a])); } }
    for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; if (trou) { const x = (P[a * 3] + P[b * 3 + 3]) / 2 - ox, y = (P[a * 3 + 1] + P[b * 3 + 4]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 5]) / 2; if (trou(x, y, z)) continue; } I.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i <= nz; i++) { const a = i * (na + 1), b = a + na, m = v3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, m.x, m.y, m.z); N.setXYZ(b, m.x, m.y, m.z); } return g;
  }
}
// aile : coque mince balayée autour de la roue, de l'avant (a0) à l'arrière (a1), relevée au bout
function garde(R, W, a0, a1, fuite = 0.12, bombe = 0.05) {
  const nz = 44, nc = 26, P = [], U = [], I = []; for (let i = 0; i <= nz; i++) { const t = i / nz, a = a0 + (a1 - a0) * t, bout = Math.min(1, Math.min(t, 1 - t) * 9), r = R * 1.13 + fuite * sst(0.55, 1, t) + 0.03, w = (W / 2 + 0.05) * (0.8 + 0.2 * Math.sqrt(bout)); for (let j = 0; j <= nc; j++) { const b = j / nc * PI * 2, c = Math.cos(b), s = Math.sin(b), x = w * Math.sign(c) * Math.abs(c) ** 0.7, q = r + bombe * (1 - (x / w) ** 2) + 0.024 * Math.sign(s) * Math.abs(s) ** 0.7 * (0.35 + 0.65 * bout); P.push(x, Math.sin(a) * q, Math.cos(a) * q); U.push(t * 1.2, j / nc); } }
  for (let i = 0; i < nz; i++) for (let j = 0; j < nc; j++) { const a = i * (nc + 1) + j, b = a + nc + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const i of [0, nz]) { const o = i * (nc + 1), c = P.length / 3; let x = 0, y = 0, z = 0; for (let j = 0; j < nc; j++) { x += P[(o + j) * 3] / nc; y += P[(o + j) * 3 + 1] / nc; z += P[(o + j) * 3 + 2] / nc; } P.push(x, y, z); U.push(0, 0); for (let j = 0; j < nc; j++) I.push(...(i ? [c, o + j + 1, o + j] : [c, o + j, o + j + 1])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/* ---------- matières ---------- */
let TX = null;
const textures = () => (TX ??= {
  tole: paintTex(1024, 512, (g, W, H, bump) => { // laque sombre, joints de panneaux, vis affleurantes
    if (!bump) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); } let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; const ligne = (p) => { g.strokeStyle = bump ? '#303030' : 'rgba(0,0,0,.75)'; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.stroke(); };
    for (const y of [0.18, 0.5, 0.82]) { ligne([[0, y], [0.22, y], [0.26, y + 0.05], [0.6, y + 0.05], [0.64, y], [1, y]]); } for (const x of [0.12, 0.45, 0.78]) { ligne([[x, 0], [x + 0.02, 0.18]]); ligne([[x + 0.05, 0.23], [x + 0.03, 0.5]]); ligne([[x, 0.55], [x + 0.03, 0.82]]); ligne([[x + 0.02, 0.87], [x, 1]]); }
    for (let i = 0; i < 90; i++) { const x = (Math.floor(R() * 24) + 0.5) / 24 * W, y = [0.16, 0.2, 0.48, 0.57, 0.8, 0.89][Math.floor(R() * 6)] * H; g.fillStyle = bump ? '#505050' : 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
  }),
  carbone: paintTex(128, 128, (g, W, H, bump) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const a = (x + y) % 4 < 2, G = g.createLinearGradient(x * 16, y * 16, x * 16 + (a ? 16 : 0), y * 16 + (a ? 0 : 16)), c = bump ? ['#606060', '#b0b0b0', '#606060'] : ['#5a5a5e', '#8c8c92', '#5a5a5e']; c.forEach((k, i) => G.addColorStop(i / 2, k)); g.fillStyle = G; g.fillRect(x * 16, y * 16, 16, 16); } }, [7, 7]),
  gomme: paintTex(512, 256, (g, W, H, bump) => { // u = tour, v = largeur du pneu : rainures droites, pavés en flèche, flancs marqués
    if (!bump) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); } g.strokeStyle = bump ? '#202020' : 'rgba(0,0,0,.55)'; g.lineWidth = 6; for (const y of [0.41, 0.5, 0.59]) { g.beginPath(); g.moveTo(0, y * H); g.lineTo(W, y * H); g.stroke(); } g.lineWidth = 4; for (let i = 0; i < 16; i++) { const x = i * W / 16; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x, H * (0.5 + k * 0.02)); g.lineTo(x + 22, H * (0.5 + k * 0.16)); g.stroke(); } } g.lineWidth = 2; for (const y of [0.1, 0.13, 0.27, 0.73, 0.87, 0.9]) { g.beginPath(); g.moveTo(0, y * H); g.lineTo(W, y * H); g.stroke(); }
  }, [4, 1]),
});
function matieres() {
  const X = textures(), std = (o) => new THREE.MeshStandardMaterial(o), phy = (o) => new THREE.MeshPhysicalMaterial(o), lum = (c, e, i) => { const m = std({ color: c, emissive: e, emissiveIntensity: i }); m.userData.noLod = true; return m; };
  const M = {
    P: phy({ color: 0x20222a, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, map: X.tole.map, bumpMap: X.tole.bump, bumpScale: 2 }), A: phy({ color: 0x53565e, metalness: 0.5, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.2, map: X.carbone.map, bumpMap: X.carbone.bump, bumpScale: 0.6 }),
    D: std({ color: 0x0b0c0e, roughness: 0.65, metalness: 0.2 }), acier: phy({ color: 0x8b9098, metalness: 1, roughness: 0.28 }), titane: phy({ color: 0x5d5b62, metalness: 1, roughness: 0.36, iridescence: 0.22, iridescenceIOR: 1.35 }), rub: std({ color: 0x18181a, roughness: 0.9, map: X.gomme.map, bumpMap: X.gomme.bump, bumpScale: 6 }), jante: phy({ color: 0x3b3e45, metalness: 0.95, roughness: 0.25, clearcoat: 0.8 }),
    cuir: std({ color: 0x1b1b1e, roughness: 0.6 }), rouge: phy({ color: 0xa81c20, roughness: 0.35, clearcoat: 0.8 }), verre: phy({ color: 0x0a0e14, metalness: 0.2, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.5, depthWrite: false }), phare: lum(0xffffff, 0xdfefff, 2.5), feu: lum(0x400000, 0xff2020, 2), bleu: lum(0x103040, 0x40b8ff, 1.6), ambre: lum(0x402000, 0xff9a30, 1.4),
  };
  for (const k of ['P', 'A', 'jante', 'acier', 'titane']) M[k].userData.noLod = true; // en Bas, une peinture noire sans reflets devient une silhouette
  return M;
}
function roue(M, R, W, n) { // axe x ; pneu, jante creuse à doubles branches, disque percé, étrier
  const g = new THREE.Group(), L = new Lot(), h = W / 2, rx = (q) => q.rotateZ(PI / 2);
  L.add(M.rub, rx(tour([[R * 0.7, -h * 0.86], [R * 0.76, -h * 0.97], [R * 0.86, -h], [R * 0.94, -h * 0.94], [R * 0.985, -h * 0.76], [R, -h * 0.4], [R, 0], [R, h * 0.4], [R * 0.985, h * 0.76], [R * 0.94, h * 0.94], [R * 0.86, h], [R * 0.76, h * 0.97], [R * 0.7, h * 0.86]], 64)));
  L.add(M.jante, rx(tour([[R * 0.66, -h * 0.8], [R * 0.72, -h * 0.9], [R * 0.735, -h * 0.84], [R * 0.7, -h * 0.76], [R * 0.6, -h * 0.4], [R * 0.6, h * 0.4], [R * 0.7, h * 0.76], [R * 0.735, h * 0.84], [R * 0.72, h * 0.9], [R * 0.66, h * 0.8]], 56)));
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) for (const k of [-1, 1]) { const a = i / n * PI * 2, q = tube([[s * h * 0.6, R * 0.12, k * R * 0.03], [s * h * 0.72, R * 0.34, k * R * 0.05], [s * h * 0.7, R * 0.55, k * R * 0.11], [s * h * 0.78, R * 0.69, k * R * 0.13]], R * 0.03, 10, 7); L.add(M.jante, q, 0, 0, 0, a); }
    L.add(M.jante, rx(tour([[0, 0.05], [R * 0.05, 0.05], [R * 0.09, 0.02], [R * 0.19, 0], [R * 0.2, -0.05]].map(([r, y]) => [r, s * (y + h * 0.66)]), 24))); L.add(M.rouge, rx(new THREE.CylinderGeometry(R * 0.055, R * 0.055, 0.03, 6)), s * (h * 0.66 + 0.06));
  }
  L.add(M.acier, rx(tour([[R * 0.24, -0.015], [R * 0.52, -0.015], [R * 0.52, 0.015], [R * 0.24, 0.015], [R * 0.24, -0.015]], 40)), h * 0.2); L.add(M.rouge, bloc(0.09, R * 0.34, R * 0.2), h * 0.2, R * 0.42, 0);
  for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, r = R * (i % 2 ? 0.44 : 0.36); L.add(M.D, rx(new THREE.CylinderGeometry(R * 0.012, R * 0.012, 0.034, 8)), h * 0.2, Math.cos(a) * r, Math.sin(a) * r); }
  return L.dans(g);
}
const ecran = (w, h) => { const c = canvas(256, 128), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, t, m: new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2 })) }; };
const flammeM = () => { // postcombustion : bords fondus, cœur blanc, anneaux de choc
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); m.userData.noLod = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vF, vL;').replace('#include <project_vertex>', '#include <project_vertex>\nvL = uv.y; vF = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF, vL;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat q = 1. - vL; diffuseColor.a *= pow(vF, 1.7) * pow(q, 1.4) * (.72 + .28 * sin(vL * 34.)); diffuseColor.rgb = mix(vec3(.16, .42, 1.), vec3(1., .97, .92), q * q * q * vF);');
  };
  return m;
};
const flammeG = (R, l) => new THREE.LatheGeometry([[0.8, 0], [1, 0.1], [0.94, 0.25], [0.74, 0.45], [0.5, 0.65], [0.26, 0.85], [0.02, 1]].map(([r, y]) => new THREE.Vector2(r * R, y * l - l / 2)), 32).rotateX(-PI / 2);

/* ---------- voiture ---------- */
export function batmobile() {
  const g = new THREE.Group(), M = matieres(), L = new Lot();
  const F = new Fuseau([[-2.86, 0.56, 0.5, 0.66, 0.86, 3], [-2.6, 0.7, 0.4, 0.64, 1.0, 3], [-1.9, 0.86, 0.32, 0.6, 1.05, 2.9], [-1.1, 0.9, 0.3, 0.6, 1.02, 2.9], [-0.2, 0.86, 0.29, 0.6, 1.0, 3], [0.5, 0.82, 0.28, 0.56, 0.95, 2.9], [1.3, 0.8, 0.27, 0.5, 0.82, 2.7], [2.1, 0.74, 0.26, 0.42, 0.67, 2.6], [2.6, 0.6, 0.27, 0.38, 0.55, 2.5], [2.88, 0.4, 0.3, 0.37, 0.46, 2.3], [2.96, 0.2, 0.33, 0.37, 0.41, 2]]);
  const ouv = (x, z) => Math.abs(x / 0.44) ** 2.6 + Math.abs((z + 0.12) / 0.7) ** 2.6; L.add(M.P, F.geo(120, 72, (x, y, z) => y > 0.7 && ouv(x, z) < 1));
  // cuve de l'habitacle et jonc autour de l'ouverture
  const bord = Array.from({ length: 48 }, (_, i) => { const a = i / 48 * PI * 2, c = Math.cos(a), s = Math.sin(a), x = 0.445 * Math.sign(c) * Math.abs(c) ** 0.77, z = -0.12 + 0.71 * Math.sign(s) * Math.abs(s) ** 0.77; return [x, F.haut(x, z) + 0.004, z]; });
  L.add(M.A, tube(bord, 0.026, 96, 8, true)); const cuve = new THREE.SphereGeometry(1, 32, 14, 0, PI * 2, PI / 2, PI / 2); cuve.scale(0.46, 0.62, 0.73); const cuveM = M.D.clone(); cuveM.side = THREE.BackSide; L.add(cuveM, cuve, 0, 0.97, -0.12);
  const gA = garde(0.5, 0.42, 0.12, PI * 0.93, 0.05), gB = garde(0.66, 0.6, 0.1, PI * 1.02, 0.16, 0.07);
  const N = new Fuseau([[-0.98, 0.1, 0.42, 0.58, 0.74, 2.6], [-0.85, 0.19, 0.34, 0.56, 0.82, 2.8], [-0.3, 0.25, 0.29, 0.54, 0.83, 3], [0.4, 0.23, 0.28, 0.52, 0.77, 3], [1.0, 0.17, 0.31, 0.5, 0.69, 2.8], [1.08, 0.15, 0.33, 0.5, 0.67, 2.8]]), nG = N.geo(46, 40);
  for (const s of [-1, 1]) {
    L.add(M.P, gB.clone(), s * 1.2, 0.66, -1.75);
    // nacelle latérale : prise d'air, ailettes de sortie, seuil en carbone
    L.add(M.A, nG.clone(), s * 0.99); const pr = new THREE.TorusGeometry(0.13, 0.022, 10, 32); pr.scale(1, 1.25, 1); L.add(M.P, pr, s * 0.99, 0.5, 1.07); const pn = new THREE.CircleGeometry(0.13, 28); pn.scale(1, 1.25, 1); L.add(M.D, pn, s * 0.99, 0.5, 1.085);
    for (let i = 0; i < 4; i++) L.add(M.acier, bloc(0.23, 0.012, 0.03), s * 0.99, 0.4 + i * 0.065, 1.09, 0.35); for (let i = 0; i < 5; i++) L.add(M.D, bloc(0.03, 0.2, 0.05), s * 1.232, 0.58, -0.62 + i * 0.1, 0, 0, s * -0.12);
    L.add(M.A, aile2([[-1.0, 0.2], [1.2, 0.2], [1.3, 0.26], [-1.05, 0.28]], 0.3), s * 0.98); L.add(M.bleu, bloc(0.012, 0.012, 1.1), s * 1.235, 0.32, 0.1);
    // suspensions : doubles triangles, combiné ressort
    for (const [z, x, y, R] of [[1.85, 1.02, 0.5, 0.5], [-1.75, 0.98, 0.66, 0.66]]) { for (const [dy, k] of [[0.13, 0.9], [-0.15, 1]]) for (const dz of [-0.24, 0.24]) L.add(M.acier, tube([[s * 0.6, y + dy * 0.7, z + dz], [s * x, y + dy * k, z]], 0.019, 4, 8)); const a = v3(s * 0.66, y + R * 0.62, z), b = v3(s * x, y - 0.06, z), c = a.clone().sub(b), h = c.length(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), c.normalize())), m = a.clone().lerp(b, 0.5); L.add(M.acier, new THREE.CylinderGeometry(0.018, 0.018, h, 10), m.x, m.y, m.z, q.x, q.y, q.z); const res = []; for (let i = 0; i <= 70; i++) { const t = i / 70; res.push([Math.cos(t * PI * 14) * 0.045, (t - 0.5) * h * 0.72, Math.sin(t * PI * 14) * 0.045]); } L.add(M.rouge, tube(res, 0.009, 140, 6), m.x, m.y, m.z, q.x, q.y, q.z); }
    for (const dz of [-0.16, 0.16]) L.add(M.acier, tube([[s * 0.7, 1.0, -1.75 + dz], [s * 0.86, 1.3, -1.75 + dz * 0.8], [s * 1.0, 1.42, -1.75 + dz * 0.6]], 0.018, 10, 8)); // attaches de l'aile arrière
    // projecteurs : trois modules sous verre, signature lumineuse
    L.add(M.D, bloc(0.36, 0.085, 0.08), s * 0.36, 0.5, 2.66, -0.35, s * 0.42); for (let i = 0; i < 3; i++) { const x = s * (0.25 + i * 0.11), z = 2.735 - i * 0.052; L.add(M.phare, new THREE.SphereGeometry(0.03, 14, 10), x, 0.497, z); L.add(M.acier, new THREE.TorusGeometry(0.036, 0.007, 8, 20), x, 0.499, z + 0.012, -0.35, s * 0.42); } L.add(M.phare, tube([[s * 0.16, 0.455, 2.86], [s * 0.36, 0.462, 2.78], [s * 0.55, 0.49, 2.62], [s * 0.64, 0.545, 2.42]], 0.0085, 20, 6));
    // dérives arrière : arêtes courbes, feu vertical dans l'épaisseur
    L.add(M.P, aile2([[-1.55, 1.0], [-2.62, 1.6], [-3.05, 1.58], [-2.86, 0.98]], 0.07, 0.03), s * 0.68, 0, 0, 0, 0, s * -0.1); L.add(M.feu, bloc(0.03, 0.42, 0.03), s * 0.735, 1.27, -2.965, 0.32, 0, s * -0.1);
    L.add(M.feu, tube([[s * 0.52, 0.84, -2.86], [s * 0.64, 0.74, -2.76], [s * 0.67, 0.6, -2.74]], 0.018, 14, 8));
    // canons sous le nez : tube, frein de bouche, carénage
    L.add(M.D, tour([[0, 0.42], [0.034, 0.42], [0.05, 0.4], [0.05, 0.28], [0.036, 0.26], [0.036, -0.3], [0.06, -0.4]], 20).rotateX(PI / 2), s * 0.3, 0.3, 2.62); L.add(M.A, aile2([[2.0, 0.24], [2.62, 0.26], [2.5, 0.36], [2.0, 0.4]], 0.13), s * 0.3);
    // rétroviseurs caméra, trappe, évents du capot
    L.add(M.acier, tube([[s * 0.72, 0.86, 0.62], [s * 0.86, 0.97, 0.58], [s * 0.96, 0.99, 0.55]], 0.011, 8, 6)); L.add(M.P, new THREE.CapsuleGeometry(0.032, 0.09, 6, 14).rotateX(PI / 2), s * 0.97, 0.99, 0.55); L.add(M.bleu, new THREE.CircleGeometry(0.018, 14), s * 0.97, 0.99, 0.47, 0, PI);
    for (let i = 0; i < 5; i++) { const z = 1.05 + i * 0.13, x = s * 0.36; L.add(M.D, bloc(0.26, 0.012, 0.07), x, F.haut(x, z) + 0.006, z, 0.3, 0, s * -0.1); }
  }
  // lame avant et diffuseur en carbone, prise d'air du nez
  const lame = new THREE.Shape(); lame.moveTo(-0.95, 0); lame.quadraticCurveTo(-0.7, 0.42, -0.2, 0.5); lame.lineTo(0.2, 0.5); lame.quadraticCurveTo(0.7, 0.42, 0.95, 0); lame.lineTo(0.7, -0.25); lame.lineTo(-0.7, -0.25); lame.closePath(); L.add(M.A, new THREE.ExtrudeGeometry(lame, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 16 }), 0, 0.235, 2.5, PI / 2); L.add(M.D, bloc(0.42, 0.075, 0.12), 0, 0.345, 2.86); for (let i = 0; i < 7; i++) L.add(M.acier, bloc(0.008, 0.07, 0.03), -0.18 + i * 0.06, 0.345, 2.92);
  L.add(M.A, bloc(1.3, 0.05, 0.7), 0, 0.3, -2.62, -0.22); for (let i = 0; i < 6; i++) L.add(M.A, aile2([[-3.0, 0.32], [-2.3, 0.24], [-2.3, 0.34], [-2.96, 0.5]], 0.022, 0.008), -0.5 + i * 0.2);
  // capot moteur : arête centrale, persiennes
  for (let i = 0; i < 7; i++) { const z = -1.32 - i * 0.14; L.add(M.D, bloc(0.74, 0.022, 0.1), 0, F.haut(0, z) + 0.012, z, -0.38); } L.add(M.A, tube([[0, 1.045, -1.0], [0, 1.09, -1.5], [0, 1.09, -2.1], [0, 1.02, -2.55]], 0.03, 24, 10));
  // tuyère : carénage, volets, aubes
  const T = [0, 0.8, -2.84]; L.add(M.titane, tour([[0.2, 0.04], [0.29, 0.02], [0.315, -0.1], [0.305, -0.24], [0.285, -0.28], [0.27, -0.28], [0.28, -0.1], [0.2, 0.04]].map(([r, y]) => [r, -y]), 48).rotateX(-PI / 2), ...T);
  for (let i = 0; i < 20; i++) L.add(i % 2 ? M.titane : M.jante, bloc(0.094, 0.22, 0.014).rotateX(PI / 2).rotateX(-0.2).translate(0, i % 2 ? 0.262 : 0.255, 0), T[0], T[1], T[2] - 0.34, 0, 0, i / 20 * PI * 2);
  for (let i = 0; i < 14; i++) L.add(M.D, bloc(0.05, 0.2, 0.012).rotateY(0.6).translate(0, 0.155, 0), T[0], T[1], T[2] - 0.14, 0, 0, i / 14 * PI * 2); L.add(M.acier, tour([[0, 0.2], [0.05, 0.14], [0.085, 0.02], [0.09, -0.05]], 24).rotateX(-PI / 2), T[0], T[1], T[2] - 0.16);
  const coreM = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff7020, emissiveIntensity: 1.5 }); coreM.userData.noLod = true; L.add(coreM, new THREE.CircleGeometry(0.27, 28), T[0], T[1], T[2] - 0.08, 0, PI);
  const flame = new THREE.Mesh(flammeG(0.27, 2.6), flammeM()); flame.position.set(0, 0.8, -4.4); g.add(flame);
  // habitacle : baquet, harnais, planche, consoles éclairées
  L.add(M.cuir, bloc(0.44, 0.5, 0.11, 0.5), 0, 0.37, -0.3, PI / 2 - 0.1); L.add(M.cuir, bloc(0.42, 0.66, 0.1, 0.5), 0, 0.82, -0.62, -0.28); L.add(M.cuir, bloc(0.24, 0.16, 0.08, 0.5), 0, 1.14, -0.74, -0.2); for (const s of [-1, 1]) { L.add(M.cuir, new THREE.CapsuleGeometry(0.045, 0.42, 6, 14), s * 0.215, 0.82, -0.56, -0.28); L.add(M.cuir, new THREE.CapsuleGeometry(0.042, 0.32, 6, 14).rotateX(PI / 2), s * 0.215, 0.42, -0.28); L.add(M.rouge, tube([[s * 0.075, 1.08, -0.67], [s * 0.085, 0.95, -0.56], [s * 0.07, 0.72, -0.5], [s * 0.05, 0.6, -0.42]], 0.012, 16, 6)); L.add(M.A, bloc(0.12, 0.05, 0.62), s * 0.345, 0.8, -0.05, 0.05, 0, s * 0.2); for (let i = 0; i < 6; i++) L.add(i % 3 ? M.bleu : M.ambre, bloc(0.022, 0.01, 0.022), s * (0.325 + (i % 2) * 0.035), 0.83, -0.2 + i * 0.055); }
  L.add(M.D, bloc(0.6, 0.26, 0.05), 0, 0.965, 0.455, 0.45); L.add(M.A, tube([[-0.31, 0.93, 0.43], [-0.27, 1.06, 0.47], [0, 1.1, 0.49], [0.27, 1.06, 0.47], [0.31, 0.93, 0.43]], 0.016, 36, 8)); L.add(M.acier, new THREE.CylinderGeometry(0.016, 0.022, 0.3, 12), 0, 0.84, 0.22, PI / 2 + 0.5); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) L.add(i === 1 ? M.ambre : M.bleu, bloc(0.018, 0.018, 0.012), s * 0.275, 0.885 + i * 0.045, 0.4 + i * 0.021, 0.45);
  const wheelS = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 12, 36), M.cuir); wheelS.position.set(0, 0.91, 0.1); wheelS.rotation.x = 0.5; const vol = new Lot(); for (const a of [0, PI, -PI / 2]) vol.add(M.A, bloc(0.12, 0.022, 0.012).translate(0.065, 0, 0), 0, 0, 0, 0, 0, a); vol.add(M.D, bloc(0.07, 0.05, 0.025), 0, 0, -0.004); for (const s of [-1, 1]) vol.add(M.bleu, bloc(0.012, 0.012, 0.01), s * 0.022, 0.008, -0.018); vol.dans(wheelS); g.add(wheelS);
  const dash = ecran(0.46, 0.21); dash.m.position.set(0, 0.978, 0.43); dash.m.rotation.set(0.45, PI, 0); g.add(dash.m);
  // verrière : goutte d'eau, joint et deux arceaux ; charnière à l'arrière, elle se lève par l'avant
  const hatch = new THREE.Group(), H = new Lot(); hatch.position.set(0, 1.0, -1.4); g.add(hatch); const cp = (u, a) => { const z = -0.05 + u * 2.2, w = 0.54 * Math.sin(PI * u ** 0.86) ** 0.55, h = 0.4 * Math.sin(PI * u ** 0.92) ** 0.75; return v3(Math.cos(a) * w, Math.sin(a) ** 0.9 * h - 0.03, z); };
  { const P = [], U = [], I = [], n = 40, m = 24; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const p = cp(0.001 + i / n * 0.998, j / m * PI); P.push(p.x, p.y, p.z); U.push(i / n, j / m); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); q.computeVertexNormals(); H.add(M.verre, q); }
  for (const u of [0.3, 0.86]) H.add(M.A, tube(Array.from({ length: 15 }, (_, j) => cp(u, 0.001 + j / 14 * (PI - 0.002)).toArray()), 0.013, 30, 8)); H.add(M.A, tube([...Array.from({ length: 16 }, (_, i) => cp(0.01 + i / 15 * 0.98, 0).toArray()), ...Array.from({ length: 16 }, (_, i) => cp(0.99 - i / 15 * 0.98, PI).toArray())], 0.018, 90, 8, true)); H.dans(hatch);
  L.dans(g); const wheels = [];
  for (const [x, z, R, W] of [[-1.15, 1.85, 0.5, 0.42], [1.15, 1.85, 0.5, 0.42], [-1.2, -1.75, 0.66, 0.6], [1.2, -1.75, 0.66, 0.6]]) { const w = roue(M, R, W, 7), piv = new THREE.Group(); piv.position.set(x, R, z); piv.add(w); if (z > 0) { const q = -Math.sign(x), A = new Lot().add(M.P, gA.clone()); for (const dz of [-0.2, 0.2]) A.add(M.acier, tube([[q * 0.22, 0.02, 0], [q * 0.27, 0.3, dz * 0.7], [q * 0.24, 0.55, dz]], 0.016, 10, 8)); A.dans(piv); } // l'aile avant tourne avec la roue
    g.add(piv); wheels.push({ piv, w, R, front: z > 0 }); }
  return { g, wheels, flame, dash: { c: dash.c, t: dash.t }, wheelS, hatch };
}

/* ---------- moto ---------- */
export function batmoto() {
  const g = new THREE.Group(), M = matieres(), L = new Lot(), bulle = new Lot();
  // carénage de tête, réservoir, coque de selle : trois fuseaux qui s'emboîtent
  L.add(M.P, new Fuseau([[0.42, 0.13, 0.66, 0.84, 1.0, 2.4], [0.7, 0.22, 0.62, 0.84, 1.07, 2.6], [1.05, 0.25, 0.6, 0.82, 1.08, 2.8], [1.35, 0.21, 0.58, 0.75, 0.95, 2.6], [1.56, 0.11, 0.6, 0.7, 0.8, 2.2], [1.62, 0.04, 0.65, 0.7, 0.74, 2]]).geo(56, 44));
  L.add(M.P, new Fuseau([[-0.32, 0.1, 0.72, 0.82, 0.92, 2.4], [-0.1, 0.17, 0.66, 0.84, 1.0, 2.5], [0.25, 0.22, 0.62, 0.86, 1.05, 2.6], [0.5, 0.17, 0.66, 0.86, 1.02, 2.4], [0.62, 0.08, 0.76, 0.86, 0.96, 2.2]]).geo(48, 44));
  L.add(M.P, garde(0.52, 0.42, PI * 0.3, PI * 0.86, 0.1, 0.05), 0, 0.52, -1.0); L.add(M.A, garde(0.545, 0.2, PI * 0.36, PI * 0.8, 0.09, 0.05), 0, 0.52, -1.0);
  L.add(M.cuir, new Fuseau([[-0.86, 0.1, 0.9, 0.95, 0.985, 2.4], [-0.6, 0.15, 0.86, 0.92, 0.97, 2.7], [-0.25, 0.13, 0.85, 0.92, 0.97, 2.7], [-0.08, 0.07, 0.88, 0.94, 0.98, 2.4]]).geo(30, 32));
  // cadre treillis, moteur en V à ailettes, radiateur
  for (const s of [-1, 1]) { L.add(M.acier, tube([[s * 0.09, 0.95, 0.62], [s * 0.19, 0.72, 0.3], [s * 0.17, 0.55, -0.15], [s * 0.12, 0.52, -0.5]], 0.022, 26, 10)); L.add(M.acier, tube([[s * 0.09, 0.86, 0.66], [s * 0.18, 0.5, 0.42], [s * 0.16, 0.34, 0.05], [s * 0.13, 0.4, -0.42]], 0.018, 26, 10)); L.add(M.acier, tube([[s * 0.19, 0.72, 0.3], [s * 0.18, 0.5, 0.42]], 0.014, 4, 8)); L.add(M.acier, tube([[s * 0.17, 0.55, -0.15], [s * 0.15, 0.78, -0.45], [s * 0.12, 0.98, -0.68]], 0.016, 12, 8)); }
  L.add(M.jante, new THREE.CylinderGeometry(0.17, 0.17, 0.3, 32).rotateZ(PI / 2), 0, 0.42, -0.02); L.add(M.jante, new THREE.CylinderGeometry(0.12, 0.12, 0.34, 28).rotateZ(PI / 2), 0, 0.44, -0.24); for (const s of [-1, 1]) { L.add(M.A, tour([[0, 0.02], [0.1, 0.018], [0.13, 0], [0.13, -0.02]], 28).rotateZ(-s * PI / 2), s * 0.155, 0.42, -0.02); L.add(M.rouge, new THREE.TorusGeometry(0.1, 0.005, 6, 32).rotateY(PI / 2), s * 0.17, 0.42, -0.02); }
  for (const a of [0.55, -0.45]) for (let i = 0; i < 8; i++) L.add(i < 7 ? M.acier : M.D, bloc(0.21 - (i === 7 ? 0.03 : 0), 0.012 + (i === 7 ? 0.05 : 0), 0.18, 0.5).translate(0, 0.17 + i * 0.027, 0), 0, 0.44, 0, a); L.add(M.D, bloc(0.3, 0.26, 0.04), 0, 0.58, 0.5, -0.2); for (let i = 0; i < 9; i++) L.add(M.acier, bloc(0.28, 0.005, 0.01), 0, 0.48 + i * 0.026, 0.525 - i * 0.005);
  // échappements : collecteurs, silencieux en titane, flamme au centre
  for (const s of [-1, 1]) { L.add(M.titane, tube([[s * 0.08, 0.52, 0.2], [s * 0.16, 0.34, 0.24], [s * 0.18, 0.27, 0], [s * 0.21, 0.36, -0.5], [s * 0.2, 0.56, -0.85]], 0.026, 40, 10)); L.add(M.titane, tour([[0.026, 0.36], [0.055, 0.3], [0.062, 0.1], [0.062, -0.24], [0.05, -0.34], [0.038, -0.34], [0.038, -0.2], [0, -0.2]], 28).rotateX(PI / 2), s * 0.2, 0.68, -1.14, 0.14); }
  L.add(M.A, tour([[0.07, 0.16], [0.1, 0.1], [0.1, -0.1], [0.08, -0.16], [0.07, -0.16], [0.08, -0.05], [0, -0.03]], 28).rotateX(PI / 2), 0, 0.66, -1.66); for (const s of [-1, 1]) L.add(M.acier, tube([[s * 0.09, 0.68, -1.62], [s * 0.2, 0.62, -1.5], [s * 0.25, 0.54, -1.12]], 0.013, 12, 8));
  // fourche inversée, bras oscillant, garde-boue moulés
  for (const s of [-1, 1]) { L.add(M.acier, tube([[s * 0.24, 0.5, 1.0], [s * 0.22, 0.75, 0.9]], 0.022, 4, 12)); L.add(M.titane, tube([[s * 0.225, 0.7, 0.92], [s * 0.2, 1.0, 0.78]], 0.031, 4, 14)); L.add(M.A, bloc(0.045, 0.14, 0.09), s * 0.24, 0.5, 1.0, 0.3); L.add(M.A, aile2([[-1.1, 0.47], [-0.35, 0.4], [-0.28, 0.5], [-0.5, 0.55], [-1.1, 0.57]], 0.055, 0.016), s * 0.255); L.add(M.acier, rx2(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6)), s * 0.285, 0.52, -1.0); }
  L.add(M.acier, bloc(0.46, 0.05, 0.08), 0, 0.99, 0.78, 0.3);
  L.add(M.acier, new THREE.CylinderGeometry(0.022, 0.022, 0.36, 12), 0, 0.68, -0.48, 0.5); { const r = []; for (let i = 0; i <= 60; i++) { const t = i / 60; r.push([Math.cos(t * PI * 12) * 0.045, (t - 0.5) * 0.26, Math.sin(t * PI * 12) * 0.045]); } L.add(M.rouge, tube(r, 0.009, 120, 6), 0, 0.68, -0.48, 0.5); }
  // guidon, leviers, rétroviseurs caméra
  for (const s of [-1, 1]) { L.add(M.D, tube([[s * 0.16, 1.0, 0.78], [s * 0.3, 1.02, 0.74], [s * 0.4, 1.0, 0.66]], 0.014, 14, 8)); L.add(M.cuir, tour([[0.012, 0.07], [0.024, 0.065], [0.02, 0.03], [0.021, -0.05], [0.026, -0.065], [0.012, -0.07]], 16).rotateZ(PI / 2).rotateY(s * 0.5), s * 0.44, 0.985, 0.63); L.add(M.acier, tube([[s * 0.34, 1.0, 0.74], [s * 0.42, 1.0, 0.74], [s * 0.49, 0.99, 0.69]], 0.006, 10, 6)); L.add(M.ambre, bloc(0.02, 0.014, 0.05), s * 0.2, 0.76, 1.2); L.add(M.A, aile2([[0.55, 0.42], [1.0, 0.72], [0.9, 0.82], [0.4, 0.7]], 0.02, 0.008), s * 0.235); L.add(M.acier, tube([[s * 0.12, 0.4, -0.28], [s * 0.26, 0.38, -0.32]], 0.013, 4, 8)); L.add(M.D, bloc(0.09, 0.02, 0.04), s * 0.29, 0.38, -0.32); }
  L.add(M.D, bloc(0.25, 0.07, 0.06), 0, 0.735, 1.555, -0.3); for (const s of [-1, 1]) L.add(M.phare, bloc(0.1, 0.022, 0.03), s * 0.062, 0.738, 1.59, -0.2, s * 0.3, s * 0.12); L.add(M.feu, tube([[-0.13, 0.96, -1.6], [0, 0.985, -1.645], [0.13, 0.96, -1.6]], 0.012, 12, 8));
  { const P = [], U = [], I = []; for (let i = 0; i <= 16; i++) for (let j = 0; j <= 18; j++) { const t = i / 16, a = (j / 18 - 0.5) * PI * 0.9; P.push(Math.sin(a) * (0.17 - t * 0.03), 1.03 + t * 0.24 - Math.abs(Math.sin(a)) * 0.08, 1.24 - t * 0.4 - (1 - Math.cos(a)) * 0.2); U.push(j / 18, t); } for (let i = 0; i < 16; i++) for (let j = 0; j < 18; j++) { const a = i * 19 + j, b = a + 19; I.push(a, a + 1, b, b, a + 1, b + 1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex(I); q.computeVertexNormals(); M.verre.side = THREE.DoubleSide; M.verre.opacity = 0.32; bulle.add(M.verre, q); }
  L.dans(g); bulle.dans(g);
  const flame = new THREE.Mesh(flammeG(0.13, 1.2), flammeM()); flame.position.set(0, 0.65, -1.95); g.add(flame);
  const dash = ecran(0.26, 0.13); dash.m.position.set(0, 1.12, 0.66); dash.m.rotation.set(0.75, PI, 0); g.add(dash.m); const cad = new Lot().add(M.D, bloc(0.3, 0.17, 0.025).translate(0, 0, 0.016), 0, 1.12, 0.66, 0.75); cad.dans(g);
  const wheels = []; for (const [z, R, W] of [[1.0, 0.5, 0.36], [-1.0, 0.52, 0.42]]) { const w = roue(M, R, W, 5), piv = new THREE.Group(); piv.position.set(0, R, z); piv.add(w); g.add(piv); wheels.push({ piv, w, R, front: z > 0 }); }
  return { g, wheels, flame, dash: { c: dash.c, t: dash.t } };
}
function rx2(g) { return g.rotateZ(PI / 2); }
