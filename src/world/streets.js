/* Rues : enrobé (tuile de 16 m), marquages, traces de pneus, plaques et passages piétons (décalcomanies d'une seule texture),
   trottoirs aux angles arrondis avec bordure de granit, eau. Tout est à l'échelle du mètre. */
import * as THREE from 'three';
import { canvas, tileNoise, pixels, rng } from '../core/util.js';
import { ISLAND, AV, ST, LANE_AV, roads, inPark } from './layout.js';

const R = rng(99), tex = (c, srgb = true, an = 8) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; return t; };
const wiggle = (g, x, y, a, n, st) => { g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; i++) { a += (R() - 0.5) * 1.1; x += Math.cos(a) * st; y += Math.sin(a) * st; g.lineTo(x, y); } g.stroke(); };

export function asphaltMaterial() {
  const n = tileNoise(1024, 3, 7, 4), c = pixels(1024, 1024, (x, y, i) => { const v = 50 + (n[i] - 0.5) * 34 + (R() - 0.5) * 30; return [v, v, v * 1.03]; }), g = c.getContext('2d');
  for (let i = 0; i < 7; i++) { const x = R() * 850, y = R() * 850, w = 60 + R() * 160, h = 60 + R() * 200; g.fillStyle = `rgba(16,16,18,${0.18 + R() * 0.2})`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(10,10,12,.6)'; g.lineWidth = 4; g.strokeRect(x, y, w, h); } // reprises
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(8,8,9,.75)'; for (let i = 0; i < 22; i++) wiggle(g, R() * 1024, R() * 1024, R() * 6, 14 + R() * 30, 9);
  g.lineWidth = 5; g.strokeStyle = 'rgba(14,14,16,.7)'; for (let i = 0; i < 5; i++) wiggle(g, R() * 1024, R() * 1024, R() * 6, 20, 16); // joints de bitume
  const p = tileNoise(512, 41, 5, 3), rough = pixels(512, 512, (x, y, i) => { const k = Math.min(1, Math.max(0, (p[i] - 0.58) * 9)); return [255, 240 - k * 165, 0]; }); // creux où l'eau reste
  const m = new THREE.MeshStandardMaterial({ map: tex(c), roughnessMap: tex(rough, false), roughness: 1 }); m.roughnessMap.repeat.set(0.37, 0.37); return m;
}
export function waveNormal() { // relief de l'eau, sans couture
  const N = 256, a = tileNoise(N, 5, 6, 5), at = (x, y) => a[((y + N) % N) * N + (x + N) % N];
  const t = tex(pixels(N, N, (x, y) => [128 + (at(x - 1, y) - at(x + 1, y)) * 900, 128 + (at(x, y - 1) - at(x, y + 1)) * 900, 255]), false); return t;
}
function decals() { // colonnes répétées en hauteur (8 m) : blanc, jaune, pneus, zébra ; à droite : plaque et reprise
  const c = canvas(512, 512), g = c.getContext('2d'), w = tileNoise(512, 61, 6, 8);
  g.fillStyle = '#d6d5cf'; g.fillRect(0, 0, 96, 512); g.fillStyle = '#c99a2c'; g.fillRect(96, 0, 64, 512);
  for (let i = 0; i < 8; i++) { g.fillStyle = '#d0cfc9'; g.fillRect(288, i * 64, 64, 36); }
  const im = g.getImageData(0, 0, 352, 512), d = im.data; // peinture usée
  for (let y = 0; y < 512; y++) for (let x = 0; x < 352; x++) { const k = (y * 352 + x) * 4 + 3; if (d[k]) d[k] = 235 * Math.min(1, Math.max(0.12, (0.72 - w[y * 512 + x]) * 5)) * (0.8 + R() * 0.2); }
  g.putImageData(im, 0, 0);
  const gr = g.createLinearGradient(160, 0, 288, 0); [[0, 0], [0.18, 0.42], [0.34, 0.05], [0.5, 0.22], [0.66, 0.05], [0.82, 0.42], [1, 0]].forEach(([s, al]) => gr.addColorStop(s, `rgba(10,10,11,${al})`)); g.fillStyle = gr; g.fillRect(160, 0, 128, 512);
  g.save(); g.translate(432, 80); g.fillStyle = '#26262a'; g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill(); g.strokeStyle = '#5c5c60'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.stroke(); g.fillStyle = '#4a4a4e'; for (let y = -48; y <= 48; y += 16) for (let x = -48; x <= 48; x += 16) if (x * x + y * y < 2700) g.fillRect(x - 5, y - 5, 10, 10); g.restore();
  const b = g.createRadialGradient(432, 336, 10, 432, 336, 78); b.addColorStop(0, 'rgba(8,8,10,.62)'); b.addColorStop(0.6, 'rgba(10,10,12,.3)'); b.addColorStop(1, 'rgba(10,10,12,0)'); g.fillStyle = b; g.fillRect(352, 170, 160, 340); // tache d'huile
  const t = tex(c); return t;
}
export function buildStreets(root, walk) {
  const asphalt = asphaltMaterial(), mesh = (P, U, I, mat, C) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m); return m; };
  const { x0, x1, z0, z1 } = ISLAND, k = 16; mesh([x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1], [x0 / k, z0 / k, x1 / k, z0 / k, x1 / k, z1 / k, x0 / k, z1 / k], [0, 2, 1, 0, 3, 2], asphalt);

  /* marquages, par carrés de 300 m */
  const cells = new Map(), COL = { w: [0.01, 0.17], y: [0.2, 0.3], t: [0.3125, 0.5625], z: [0.565, 0.685] };
  const quad = (ax, az, bx, bz, w, uA, uB, vA, vB) => { // bande de a vers b, largeur w
    const key = Math.floor(ax / 300) + ',' + Math.floor(az / 300); let m = cells.get(key); if (!m) cells.set(key, m = { P: [], U: [], I: [] });
    const L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2, i = m.P.length / 3, y = 0.012;
    m.P.push(ax - nx, y, az - nz, ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz); m.U.push(uA, vA, uB, vA, uB, vB, uA, vB); m.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const band = (c, ax, az, bx, bz, w, v0 = R()) => quad(ax, az, bx, bz, w, COL[c][0], COL[c][1], v0, v0 + Math.hypot(bx - ax, bz - az) / (c === 'z' ? 9.6 : 8));
  const spot = (x, z, r, oil) => quad(x - r, z, x + r, z, r * 2, 0.6875, 1, oil ? 0.03 : 0.6875, oil ? 0.66 : 1);
  const rd = roads(), A = AV / 2, S = ST / 2, lw = (LANE_AV[0] + LANE_AV[1]) / 2;
  for (const x of rd.avenues) for (let i = 0; i <= rd.streets.length; i++) {
    const a = i ? rd.streets[i - 1] + S : z0, b = i < rd.streets.length ? rd.streets[i] - S : z1; if (b - a < 12 || inPark(x, (a + b) / 2, -2)) continue;
    const p = a + 5.2, q = b - 5.2;
    for (const s of [-1, 1]) {
      band('y', x + s * 0.2, p, x + s * 0.2, q, 0.13); band('w', x + s * 10.7, p, x + s * 10.7, q, 0.12);
      for (let z = p + 1; z < q - 3; z += 9) band('w', x + s * lw, z, x + s * lw, z + 3, 0.13);
      for (const l of LANE_AV) band('t', x + s * l, a - S, x + s * l, b + S, 3);
      band('w', x + s * 0.4, s > 0 ? p - 0.3 : q + 0.3, x + s * 10.7, s > 0 ? p - 0.3 : q + 0.3, 0.45); // ligne d'arrêt
    }
    band('z', x - A + 0.4, a + 2.6, x + A - 0.4, a + 2.6, 3); band('z', x - A + 0.4, b - 2.6, x + A - 0.4, b - 2.6, 3);
    if (R() < 0.8) spot(x + (R() < 0.5 ? -1 : 1) * lw, a + 8 + R() * (b - a - 16), 0.42); for (let n = 0; n < 3; n++) spot(x + (R() < 0.5 ? -1 : 1) * (R() < 0.5 ? 12.8 : LANE_AV[0]), a + 6 + R() * (b - a - 12), 0.6 + R() * 1.1, true);
  }
  for (const z of rd.streets) for (let i = 0; i <= rd.avenues.length; i++) {
    const a = i ? rd.avenues[i - 1] + A : x0, b = i < rd.avenues.length ? rd.avenues[i] - A : x1; if (b - a < 12 || inPark((a + b) / 2, z, -2)) continue;
    const p = a + 5.2, q = b - 5.2;
    for (const s of [-1, 1]) { band('y', p, z + s * 0.17, q, z + s * 0.17, 0.12); band('t', a, z + s * 4.5, b, z + s * 4.5, 3); band('w', p, z + s * 7.2, q, z + s * 7.2, 0.1); band('w', s < 0 ? p - 0.3 : q + 0.3, z + s * 0.4, s < 0 ? p - 0.3 : q + 0.3, z + s * 7.2, 0.45); }
    band('z', a + 2.6, z - S + 0.4, a + 2.6, z + S - 0.4, 3); band('z', b - 2.6, z - S + 0.4, b - 2.6, z + S - 0.4, 3);
    for (let n = 0; n < 2; n++) spot(a + 8 + R() * (b - a - 16), z + (R() < 0.5 ? -1 : 1) * (R() < 0.5 ? 8.4 : 4.5), 0.5 + R(), true); if (R() < 0.6) spot(a + 10 + R() * (b - a - 20), z + 2.2, 0.42);
  }
  const paint = new THREE.MeshStandardMaterial({ map: decals(), transparent: true, depthWrite: false, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  for (const m of cells.values()) { const q = mesh(m.P, m.U, m.I, paint); q.geometry.attributes.normal.array.forEach((v, i, a) => { a[i] = i % 3 === 1 ? 1 : 0; }); q.renderOrder = 1; }
  paint.side = THREE.DoubleSide;

  /* trottoirs : dalles de 1,5 m, bordure de granit, angles arrondis */
  const sn = tileNoise(1024, 71, 6, 5), sc = pixels(1024, 1024, (x, y, i) => { const v = 132 + (sn[i] - 0.5) * 40 + (R() - 0.5) * 22; return [v, v * 0.985, v * 0.95]; }), sg = sc.getContext('2d');
  for (let i = 0; i < 16; i++) { sg.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,250,240'},${R() * 0.1})`; sg.fillRect((i % 4) * 256, (i >> 2) * 256, 256, 256); }
  for (let i = 0; i < 90; i++) { sg.fillStyle = `rgba(30,28,26,${0.2 + R() * 0.3})`; sg.beginPath(); sg.arc(R() * 1024, R() * 1024, 2 + R() * 4, 0, 7); sg.fill(); } // chewing-gums
  sg.strokeStyle = 'rgba(20,18,16,.5)'; sg.lineWidth = 1.4; for (let i = 0; i < 8; i++) wiggle(sg, R() * 1024, R() * 1024, R() * 6, 18, 10);
  sg.fillStyle = 'rgba(28,26,24,.75)'; for (let i = 0; i < 1024; i += 256) { sg.fillRect(i, 0, 4, 1024); sg.fillRect(0, i, 1024, 4); }
  const side = new THREE.MeshStandardMaterial({ map: tex(sc), roughness: 0.88, vertexColors: true }), P = [], U = [], C = [], I = [], H = 0.16, v = (x, y, z, u, w, c) => { P.push(x, y, z); U.push(u, w); C.push(c, c, c); return P.length / 3 - 1; };
  for (const b of walk) {
    const ring = (o) => { const pts = [], hw = b.w / 2 - o, hd = b.d / 2 - o, r = 3 - o; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i / 4) * Math.PI / 2; pts.push([b.cx + sx * (hw - r) + Math.cos(a) * r, b.cz + sz * (hd - r) + Math.sin(a) * r]); } return pts; };
    const out = ring(0), inn = ring(0.32), n = out.length, c0 = v(b.cx, H, b.cz, b.cx / 6, b.cz / 6, 1); let L = 0;
    const a = inn.map(([x, z]) => v(x, H, z, x / 6, z / 6, 1)); for (let i = 0; i < n; i++) I.push(c0, a[(i + 1) % n], a[i]);
    for (let i = 0; i < n; i++) { // bordure : dessus clair, face verticale plus sombre
      const p = out[i], q = out[(i + 1) % n], p2 = inn[i], q2 = inn[(i + 1) % n], d = Math.hypot(q[0] - p[0], q[1] - p[1]) / 6, u = L; L += d;
      const t = [v(p[0], H, p[1], u, 0.03, 1.2), v(q[0], H, q[1], u + d, 0.03, 1.2), v(q2[0], H, q2[1], u + d, 0.08, 1.2), v(p2[0], H, p2[1], u, 0.08, 1.2)]; I.push(t[0], t[2], t[1], t[0], t[3], t[2]);
      const f = [v(p[0], 0, p[1], u, 0.1, 0.6), v(q[0], 0, q[1], u + d, 0.1, 0.6), v(q[0], H, q[1], u + d, 0.13, 1), v(p[0], H, p[1], u, 0.13, 1)]; I.push(f[0], f[2], f[1], f[0], f[3], f[2]);
    }
  }
  mesh(P, U, I, side, C);
  return { asphalt, side, paint, setNight(n) { asphalt.roughness = 1 - n * 0.3; } }; // la nuit, chaussée humide : les creux reflètent la ville
}
