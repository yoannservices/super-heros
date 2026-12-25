/* Corps humain procédural articulé (1,85 m) : bassin, buste, tête, bras et jambes en deux segments, mains, pieds.
   Formes par tour (LatheGeometry) pour des muscles lisses ; chaque héros peint les zones (mat(zone)) et ajoute ses pièces.
   Poses par angles cibles amortis : course, saut, vol, balancement, ramper, planer, coups. */
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadGLB } from '../../../../assets/glb.js';
import { damp } from '../core/util.js';

/* Corps humain articulé (2026-12-24) : assets/models/corps-humain.glb (CC0, MakeHuman, fabriqué par outils/corps-glb.py),
   posé sur les articulations du jeu. Une articulation à zéro = membre droit vers le bas, coude et genou qui plient autour de x.
   Zones de tenue : head (cagoule), face (bas du visage), yeux, neck, torso, hips, shoulder, arm, fore, hand, thigh, shin, foot. */
const PI = Math.PI, TAU = PI * 2, sst = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const v3 = (a) => new THREE.Vector3(...a), KEY = (x, y, z) => `${Math.round(x * 2e4)},${Math.round(y * 2e4)},${Math.round(z * 2e4)}`;
const SRC = await (async () => {
  const s = await loadGLB(new URL('../../assets/models/corps-humain.glb', document.baseURI).href); const L = []; s.traverse((m) => { if (m.isSkinnedMesh) L.push(m); }); const o = L[0], g = L[0].geometry, at = g.attributes, zones = [{}, {}];
  for (const m of L) zones[m.geometry.userData.leger][m.geometry.userData.zone] = m.geometry.index.array;
  return { ...o.userData, zones, P: at.position.array, uv: at.uv, col: at.color, si: at.skinIndex, sw: at.skinWeight, id: at._vid.array, M: g.morphAttributes.position.map((a) => a.array), nv: at.position.count };
})();
const MI = Object.fromEntries(SRC.targetNames.map((n, i) => [n, i]));
function normals(P) { // normales par point d'origine : ni couture de texture, ni bord de zone visible
  const { id, zones, nv } = SRC, N = new Float32Array(nv * 3), W = new Float32Array((id.reduce((a, b) => Math.max(a, b), 0) + 1) * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const z in zones[0]) { const I = zones[0][z]; for (let i = 0; i < I.length; i += 3) { a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3).sub(a); c.fromArray(P, I[i + 2] * 3).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const w = id[I[i + k]] * 3; W[w] += b.x; W[w + 1] += b.y; W[w + 2] += b.z; } } }
  for (let i = 0; i < nv; i++) { const w = id[i] * 3, L = Math.hypot(W[w], W[w + 1], W[w + 2]) || 1; N[i * 3] = W[w] / L; N[i * 3 + 1] = W[w + 1] / L; N[i * 3 + 2] = W[w + 2] / L; }
  return N;
}
const frame = (y, x) => { const Y = y.clone().normalize(), Z = new THREE.Vector3().crossVectors(x, Y).normalize(), X = new THREE.Vector3().crossVectors(Y, Z); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };
const SHAPES = new Map();
// une forme de corps (mince / fort / colosse, lissages) : points, normales, poings, repère de repos de chaque os
// tête tendue (masque, casque) : les replis du visage (paupières, narines, lèvres) sont à plat sur l'enveloppe ; normales et texture refaites depuis la direction, sinon ils marquent
function tendre(P, N, joints) {
  const uv = new Float32Array(SRC.uv.array), C = v3(joints.fort.head).add(new THREE.Vector3(0, 0.002, 0.017)), H = v3(joints.fort.head), d = new THREE.Vector3(), n = new THREE.Vector3(), NA = 96, NP = 48, G = new Float32Array(NA * NP), at = (t, e) => { const a = (t / PI / 2 + 0.5) * NA, b = Math.min(NP - 1.001, Math.max(0, (e / PI + 0.5) * NP - 0.5)), i = Math.floor(a - 0.5), j = Math.floor(b), x = a - 0.5 - i, y = b - j, g = (u, v) => G[v * NA + ((u % NA) + NA) % NA]; return (g(i, j) * (1 - x) + g(i + 1, j) * x) * (1 - y) + (g(i, j + 1) * (1 - x) + g(i + 1, j + 1) * x) * y; };
  const L = [...new Set(TETE.flatMap((z) => [...SRC.zones[0][z]]))], S0 = L.map((i) => { d.fromArray(P, i * 3).sub(C); return [i, Math.atan2(d.x, d.z), Math.asin(d.y / d.length()), d.length()]; });
  const cnt = new Float32Array(NA * NP); for (const [, t, e, l] of S0) { const c = Math.min(NP - 1, Math.floor((e / PI + 0.5) * NP)) * NA + Math.floor((t / PI / 2 + 0.5) * NA) % NA; G[c] = Math.max(G[c], l); cnt[c] = 1; }
  for (let k = 0; k < 60; k++) { const q = G.slice(); for (let j = 0; j < NP; j++) for (let i = 0; i < NA; i++) { const c = j * NA + i; if (cnt[c] && k > 1) continue; let a = 0, w = 0; for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) { const v = Math.min(NP - 1, Math.max(0, j + y)) * NA + (i + x + NA) % NA; if (q[v]) { a += q[v]; w++; } } if (w) G[c] = a / w; } }
  const pt = (t, e) => { const r = at(t, e), c = Math.cos(e); return new THREE.Vector3(Math.sin(t) * c * r, Math.sin(e) * r, Math.cos(t) * c * r); };
  for (const [i, t, e] of S0) { const h = 0.07; if (P[i * 3 + 2] > C.z && P[i * 3 + 1] > H.y - 0.05) n.crossVectors(pt(t + h, e).sub(pt(t - h, e)), pt(t, e + h).sub(pt(t, e - h))).normalize().toArray(N, i * 3); d.fromArray(P, i * 3).sub(H); d.y -= 0.05; let u = 0.25 + Math.atan2(d.x, d.z) / PI / 2; u += Math.round(uv[i * 2] - u); uv[i * 2] = u; uv[i * 2 + 1] = 0.5 + Math.asin(d.y / d.length()) / PI; }
  return new THREE.BufferAttribute(uv, 2);
}
function shape(o) {
  const k = JSON.stringify([o.mince, o.colosse, o.masque, o.heaume, o.corps, o.lite]); if (SHAPES.has(k)) return SHAPES.get(k);
  const { P: B, M, nv, joints } = SRC, P = new Float32Array(B), add = (n, w) => { if (w) { const a = M[MI[n]]; for (let i = 0; i < nv * 3; i++) P[i] += a[i] * w; } };
  add('mince', o.mince); add('colosse', o.colosse); if (o.masque) { add('oreilles', 1); add(o.heaume ? 'heaume' : 'visage', o.masque); } if (o.corps) add('corps', 1);
  if (o.lite) add('poing', 1); const N = normals(P), f = M[MI.poing], tendu = o.masque >= 1 ? tendre(P, N, joints) : null, Q = new Float32Array(P); for (let i = 0; i < nv * 3; i++) Q[i] += f[i]; const NQ = normals(Q), fist = [];
  for (const s of [-1, 1]) { const dp = new Float32Array(nv * 3), dn = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) if (P[i * 3] * s > 0 && Math.abs(P[i * 3]) > 0.4) for (let j = i * 3; j < i * 3 + 3; j++) { dp[j] = f[j]; dn[j] = NQ[j] - N[j]; } fist.push([dp, dn]); }
  const j = {}; for (const n in joints.fort) j[n] = v3(joints.fort[n]).multiplyScalar(1 - (o.mince || 0) - (o.colosse || 0)).addScaledVector(v3(joints.mince[n]), o.mince || 0).addScaledVector(v3(joints.colosse[n]), o.colosse || 0);
  const I = new THREE.Quaternion(), R = { hips: [v3([0, 0.95, 0]), I], spine: [v3([0, 1.05, 0]), I], chest: [v3([0, 1.05, 0]), I], neck: [j.neck, I], head: [j.head, I] };
  for (const s of ['L', 'R']) {
    const d = (a, b) => j[a + s].clone().sub(j[b + s]), up = d('arm', 'fore'), lo = d('fore', 'hand'), ax = new THREE.Vector3().crossVectors(up, lo).normalize().negate(); // axe du coude : -x plie vers l'avant
    const pal = new THREE.Vector3().crossVectors(d('index', 'hand'), d('petit', 'hand')).normalize().multiplyScalar(s === 'L' ? -1 : 1), hy = d('hand', 'majeur'); // dos de la main
    const qf = frame(lo, ax), hx = new THREE.Vector3().crossVectors(hy, pal).normalize(), qh = frame(hy, hx), rel = qf.clone().invert().multiply(qh), roll = 2 * Math.atan2(rel.y, rel.w);
    R['delt' + s] = [j['arm' + s], I]; R['arm' + s] = [j['arm' + s], frame(up, ax)]; R['fore' + s] = [j['fore' + s], qf]; R['twist' + s] = [j['fore' + s], qf.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(Math.sin(roll), Math.cos(roll)) / 2))]; R['hand' + s] = [j['hand' + s], qh]; R['roll' + s] = Math.atan2(Math.sin(roll), Math.cos(roll));
    const th = d('thigh', 'shin'), sh = d('shin', 'foot'), X = new THREE.Vector3(1, 0, 0); R['glut' + s] = [j['thigh' + s], I]; R['thigh' + s] = [j['thigh' + s], frame(th, X)]; R['shin' + s] = [j['shin' + s], frame(sh, X)]; R['foot' + s] = [j['foot' + s], I];
  }
  const T = { P, N, uv: tendu || SRC.uv, fist, j, R, inv: SRC.bones.map((b) => new THREE.Matrix4().compose(R[b][0], R[b][1], new THREE.Vector3(1, 1, 1)).invert()) }; SHAPES.set(k, T); return T;
}
// géométrie dessinée : zones groupées par matière (un appel de dessin par matière)
function skinGeo(T, zones, lite) {
  const g = new THREE.BufferGeometry(); T.at ??= { position: new THREE.BufferAttribute(T.P, 3), normal: new THREE.BufferAttribute(T.N, 3), f: T.fist.map(([p, n]) => [new THREE.BufferAttribute(p, 3), new THREE.BufferAttribute(n, 3)]) };
  g.setAttribute('position', T.at.position); g.setAttribute('normal', T.at.normal); g.setAttribute('uv', T.uv); g.setAttribute('color', SRC.col); g.setAttribute('skinIndex', SRC.si); g.setAttribute('skinWeight', SRC.sw);
  if (!lite) g.morphTargetsRelative = true; if (!lite) g.morphAttributes.position = T.at.f.map((f) => f[0]); if (!lite) g.morphAttributes.normal = T.at.f.map((f) => f[1]);
  const Z = SRC.zones[lite ? 1 : 0], by = new Map(); for (const z in zones) if (zones[z]) { if (!by.has(zones[z])) by.set(zones[z], []); by.get(zones[z]).push(Z[z]); }
  let n = 0; for (const L of by.values()) for (const a of L) n += a.length; const I = new Uint16Array(n), mats = []; n = 0;
  for (const [m, L] of by) { const s = n; for (const a of L) { I.set(a, n); n += a.length; } g.addGroup(s, n - s, mats.length); mats.push(m); }
  g.setIndex(new THREE.BufferAttribute(I, 1)); return { g, mats };
}

/* o : mince / colosse (0 à 1), scale, masque (0 à 1 : oreilles effacées, visage lissé sous un tissu), corps (torse lissé sous un costume),
   lite (ennemis), pieds (true : pieds nus ; sinon bottes modelées), yeux (true : trous de la cagoule laissés à la peau) */
export function makeBody(mat, o = {}) {
  const S = o.scale || 1, L = !!o.lite, T = shape({ mince: o.mince || 0, colosse: o.colosse || 0, masque: o.masque || 0, heaume: o.heaume || 0, corps: o.corps !== false, lite: L }), root = new THREE.Group(), r = { root, T, opt: o, S };
  const J = (name, parent, bone, pn) => { const g = new THREE.Bone(); g.name = name; if (bone) { const [p, q] = T.R[bone], [pp, pq] = pn ? T.R[pn] : [new THREE.Vector3(), new THREE.Quaternion()]; g.position.copy(p).sub(pp).applyQuaternion(pq.clone().invert()); void q; } parent.add(g); r[name] = g; return g; };
  r.body = new THREE.Group(); r.body.name = 'body'; r.body.position.y = 0.95 * S; r.body.scale.setScalar(S); root.add(r.body); // pivot du corps au bassin (vol couché)
  J('hips', r.body); J('spine', r.hips, 'spine', 'hips'); J('chest', r.spine); J('neck', r.chest, 'neck', 'chest'); J('head', r.neck, 'head', 'neck');
  for (const s of ['L', 'R']) {
    const sh = J('shoulder' + s, r.chest, 'arm' + s, 'chest'); r['sh' + s] = sh; J('delt' + s, sh); J('arm' + s, sh); J('fore' + s, r['arm' + s], 'fore' + s, 'arm' + s); J('twist' + s, r['fore' + s]); J('hand' + s, r['fore' + s], 'hand' + s, 'fore' + s);
    const th = J('thigh' + s, r.hips, 'thigh' + s, 'hips'); J('glut' + s, r.hips); r['glut' + s].position.copy(th.position); J('shin' + s, th, 'shin' + s, 'thigh' + s); J('foot' + s, r['shin' + s], 'foot' + s, 'shin' + s);
  }
  r.chest.userData.rig = r;
  // matières : une copie par zone n'est pas nécessaire ; la couleur de sommet porte les creux des muscles
  const Zn = {}, M = (z, f) => mat(z) || (f && mat(f)) || mat('suit') || mat('torso'), cp = new Map(), use = (m) => { if (!m || m.vertexColors) return m; if (!cp.has(m)) { const c = m.clone(); c.vertexColors = true; c.userData = { ...m.userData, src: m.uuid }; cp.set(m, c); } return cp.get(m); };
  for (const z of ['head', 'neck', 'torso', 'hips', 'shoulder', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot']) Zn[z] = use(M(z));
  Zn.face = use(mat('jaw')) || Zn.head; Zn.yeux = use(mat('yeux')) || (o.yeux ? Zn.face : Zn.head); if (!o.pieds) Zn.foot = null; r.zones = Zn;
  const { g, mats } = skinGeo(T, Zn, L), b = SRC.bones.map((n) => r[n]);
  r.skin = new THREE.SkinnedMesh(g, mats); r.skin.castShadow = r.skin.receiveShadow = true; r.skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.5); r.skin.position.y = 0; r.body.add(r.skin); r.skin.bind(new THREE.Skeleton(b, T.inv), new THREE.Matrix4());
  r.eye = (s) => T.j['eye' + (s < 0 ? 'L' : 'R')].clone().sub(T.j.head); // centre de l'œil dans le repère de la tête
  if (!o.pieds) for (const s of ['L', 'R']) boot(r, s, M('foot'), L);
  r.head.userData.top = 1.85 - T.j.head.y; return r;
}

/* ---- accessoires posés sur le corps ---- */
const BI = Object.fromEntries(SRC.bones.map((b, i) => [b, i]));
/* coque d'une ou plusieurs zones, rigide, dans le repère de l'os : d(p, n) = distance à la peau en mètres (null : triangle retiré).
   Sert aux plaques, cheveux, casques, gants. p = point dans le repère de l'os. */
export function coque(r, bone, zones, d, { side = 0, lite = false, fin = 0, dans = null, base = -0.004 } = {}) { // dans(p, n) >= 0.5 : partie gardée, coupée net, avec une tranche
  const T = r.T, inv = T.inv[BI[bone]], nm = new THREE.Matrix3().getNormalMatrix(inv), Z = SRC.zones[lite ? 1 : 0], map = new Map(), P = [], N = [], U = [], C = [], I = [], f = typeof d === 'function' ? d : () => d;
  const V = (p, n, u, v, c, i) => { const w = dans ? dans(p, n) : 1, k = f(p, n, i, w); return { p, n, u, v, c, k, w, q: -1 }; };
  const vert = (i) => { let o = map.get(i); if (!o) { o = V(new THREE.Vector3().fromArray(T.P, i * 3).applyMatrix4(inv), new THREE.Vector3().fromArray(T.N, i * 3).applyMatrix3(nm).normalize(), T.uv.getX(i), T.uv.getY(i), SRC.col.getX(i), i); o.id = i; map.set(i, o); } return o; };
  const out = (o) => { if (o.q < 0) { o.q = P.length / 3; P.push(o.p.x + o.n.x * o.k, o.p.y + o.n.y * o.k, o.p.z + o.n.z * o.k); N.push(o.n.x, o.n.y, o.n.z); U.push(o.u, o.v); C.push(o.c, o.c, o.c); } return o.q; }; let nid = 1e6;
  const mid = (a, b) => { const k = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id; let o = map.get(k); if (!o) { o = V(a.p.clone().lerp(b.p, 0.5), a.n.clone().lerp(b.n, 0.5).normalize(), (a.u + b.u) / 2, (a.v + b.v) / 2, (a.c + b.c) / 2, a.i0 ?? a.id); o.id = nid++; o.i0 = a.i0 ?? a.id; map.set(k, o); } return o; };
  const bord = (a, b) => { const k = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id; let o = map.get(k); if (o) return o; if (a.w < 0.5) [a, b] = [b, a]; let t0 = 0, t1 = 1; const p = new THREE.Vector3(), n = new THREE.Vector3(); for (let i = 0; i < 9; i++) { const t = (t0 + t1) / 2; p.lerpVectors(a.p, b.p, t); n.lerpVectors(a.n, b.n, t).normalize(); if (dans(p, n) >= 0.5) t0 = t; else t1 = t; } const L = (x, y) => x + (y - x) * t0; o = V(p, n, L(a.u, b.u), L(a.v, b.v), L(a.c, b.c), a.i0 ?? a.id); o.k = f(p, n, 0, 0.5); o.id = nid++; o.i0 = a.i0 ?? a.id; map.set(k, o); return o; };
  const coupe = (T3) => { // garde le morceau dedans et ferme la tranche
    const Q = [], X = []; T3.forEach((a, i) => { const b = T3[(i + 1) % 3]; if (a.w >= 0.5) Q.push(a); if ((a.w >= 0.5) !== (b.w >= 0.5)) { const e = bord(a, b); Q.push(e); X[a.w >= 0.5 ? 0 : 1] = e; } });
    for (let i = 2; i < Q.length; i++) I.push(out(Q[0]), out(Q[i - 1]), out(Q[i])); if (!X[0] || !X[1]) return;
    const [x, y] = X, m = y.p.clone().sub(x.p).cross(x.n).normalize(), q = P.length / 3; for (const [o, h] of [[x, x.k], [x, base], [y, base], [y, y.k]]) { P.push(o.p.x + o.n.x * h, o.p.y + o.n.y * h, o.p.z + o.n.z * h); N.push(m.x, m.y, m.z); U.push(o.u, o.v); C.push(1, 1, 1); } I.push(q, q + 1, q + 2, q, q + 2, q + 3);
  };
  const tri = (a, b, c, l) => { // l coupes en quatre, seulement là où l'épaisseur varie (bord)
    if (l && (Math.abs(a.k - b.k) > 1e-4 || Math.abs(b.k - c.k) > 1e-4 || (a.k === null) !== (b.k === null) || (a.k === null) !== (c.k === null))) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); tri(a, x, z, l - 1); tri(x, b, y, l - 1); tri(z, y, c, l - 1); tri(x, y, z, l - 1); return; }
    if (dans) { const n = (a.w >= 0.5) + (b.w >= 0.5) + (c.w >= 0.5); if (n && n < 3) coupe([a, b, c]); if (n < 3) return; }
    if (a.k !== null && b.k !== null && c.k !== null) I.push(out(a), out(b), out(c));
  };
  for (const z of zones) { const A = Z[z]; for (let i = 0; i < A.length; i += 3) { if (side && T.P[A[i] * 3] * side < 0) continue; tri(vert(A[i]), vert(A[i + 1]), vert(A[i + 2]), fin); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return weld(g);
}
function weld(g) { // normales lisses à travers les coutures de texture
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, M = new Map(), K = []; for (let i = 0; i < p.count; i++) { const q = KEY(p.getX(i), p.getY(i), p.getZ(i)); K.push(q); const o = M.get(q) || [0, 0, 0]; o[0] += n.getX(i); o[1] += n.getY(i); o[2] += n.getZ(i); M.set(q, o); }
  for (let i = 0; i < p.count; i++) { const o = M.get(K[i]), L = Math.hypot(...o) || 1; n.setXYZ(i, o[0] / L, o[1] / L, o[2] / L); } return g;
}
// triangles des zones d'un os, dans son repère (gardés en mémoire) ; rayon : distance à la peau la plus extérieure
function tris(r, bone, zones) {
  const T = r.T, k = bone + zones, C = (T.tri ??= {}); if (C[k]) return C[k]; const inv = T.inv[BI[bone]], out = [], p = new THREE.Vector3(), s = /L$/.test(bone) ? -1 : /R$/.test(bone) ? 1 : 0;
  for (const z of zones) { const A = SRC.zones[0][z]; for (let i = 0; i < A.length; i += 3) { if (s && T.P[A[i] * 3] * s < 0) continue; for (let q = 0; q < 3; q++) { p.fromArray(T.P, A[i + q] * 3).applyMatrix4(inv); out.push(p.x, p.y, p.z); } } }
  return (C[k] = new Float32Array(out));
}
const ray = new THREE.Ray(), tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), hit = new THREE.Vector3();
export function touche(r, bone, zones, o, d) { // dernier point touché par la demi-droite o + t d (la peau extérieure), ou null
  const A = tris(r, bone, zones); ray.origin.copy(o); ray.direction.copy(d).normalize(); let best = -1, L = null;
  if (!d.x && !d.y) { const G = (r.T.gz ??= {}), k = bone + zones, c = 0.01; if (!G[k]) { const M = (G[k] = new Map()); for (let i = 0; i < A.length; i += 9) { const x0 = Math.floor(Math.min(A[i], A[i + 3], A[i + 6]) / c), x1 = Math.floor(Math.max(A[i], A[i + 3], A[i + 6]) / c), y0 = Math.floor(Math.min(A[i + 1], A[i + 4], A[i + 7]) / c), y1 = Math.floor(Math.max(A[i + 1], A[i + 4], A[i + 7]) / c); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const q = x * 4096 + y; if (!M.has(q)) M.set(q, []); M.get(q).push(i); } } } L = G[k].get(Math.floor(o.x / c) * 4096 + Math.floor(o.y / c)); if (!L) return null; }
  for (let j = 0, n = L ? L.length : A.length / 9; j < n; j++) { const i = L ? L[j] : j * 9; tA.fromArray(A, i); tB.fromArray(A, i + 3); tC.fromArray(A, i + 6); if (ray.intersectTriangle(tA, tB, tC, false, hit)) best = Math.max(best, hit.distanceTo(ray.origin)); }
  return best < 0 ? null : ray.origin.clone().addScaledVector(ray.direction, best);
}
/* anneau qui épouse le corps (ceinture, revers, bracelet) : profil = [[y, distance à la peau]…] dans le repère de l'os, fermé par ses bords */
export function anneau(r, bone, zones, m, prof, { seg = 36, c = [0, 0], pente = 0 } = {}) {
  const P = [], U = [], I = [], w = seg + 1, o = new THREE.Vector3(), d = new THREE.Vector3(), y0 = Math.min(...prof.map((q) => q[0])), y1 = Math.max(...prof.map((q) => q[0])), rad = [[], []];
  for (let k = 0; k < 2; k++) for (let i = 0; i < seg; i++) { const a = i / seg * TAU, y = (k ? y1 : y0) + pente * Math.cos(a); const h = touche(r, bone, zones, o.set(c[0], y, c[1]), d.set(Math.sin(a), 0, Math.cos(a))); rad[k].push(h ? Math.hypot(h.x - c[0], h.z - c[1]) : 0.05); }
  prof.forEach(([y, e], j) => { const k = y1 > y0 ? (y - y0) / (y1 - y0) : 0; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, q = i % seg, R = rad[0][q] * (1 - k) + rad[1][q] * k + e; P.push(c[0] + Math.sin(a) * R, y + pente * Math.cos(a), c[1] + Math.cos(a) * R); U.push(i / seg, k); if (j && i) { const v = j * w + i, u = v - w; I.push(u - 1, u, v, u - 1, v, v - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); weld(g);
  const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; r[bone].add(x); return x;
}
export const bande = (y, h, e) => [[y - h / 2, -0.003], [y - h / 2, e * 0.75], [y - h * 0.36, e], [y + h * 0.36, e], [y + h / 2, e * 0.75], [y + h / 2, -0.003]]; // profil d'une sangle : bas, face, haut
/* pose un objet sur la peau : au point (x, y) vu de face (dos si back), tourné comme la surface ; d = distance */
export function pose3(r, bone, zones, obj, x, y, d = 0, { back = false, tilt = 1 } = {}) {
  const s = back ? -1 : 1, at = (a, b) => touche(r, bone, zones, new THREE.Vector3(a, b, 0), new THREE.Vector3(0, 0, s)), p = at(x, y); if (!p) { r[bone].add(obj); return obj; }
  const E = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => at(x + a * 0.022, y + b * 0.022) || p), n = E[0].clone().sub(E[1]).cross(E[2].clone().sub(E[3])).normalize().multiplyScalar(s); p.z = Math.max(p.z * s, (E[0].z + E[1].z) / 2 * s, (E[2].z + E[3].z) / 2 * s) * s; // plan moyen : une pièce posée ne penche pas dans un creux
  if (n.z * s < 0) n.negate(); n.lerp(new THREE.Vector3(0, 0, s), 1 - tilt).normalize();
  obj.position.copy(p).addScaledVector(n, d); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); if (back) obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), PI)); r[bone].add(obj); return obj;
}
/* épouse la poitrine : chaque point (x, y, z) d'un relief fin est replaqué sur la peau, z devenant la distance (emblèmes) */
export function plaque(r, geo, x0, y0, d = 0.001, { back = false, bone = 'chest', zones = ['torso'], lisse = null } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo; for (let it = 0; it < 5; it++) { const n = split(g, 0.014); if (n === g) break; g = n; }
  const p = g.attributes.position, s = back ? -1 : 1, C = new Map(), o = new THREE.Vector3(), D = new THREE.Vector3(0, 0, s);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) * s + x0, y = p.getY(i) + y0, k = KEY(x, y, 0); if (lisse) { p.setXYZ(i, x, y, lisse(x, y) + (p.getZ(i) + d) * s); continue; } if (!C.has(k)) { const h = touche(r, bone, zones, o.set(x, y, 0), D); C.set(k, h ? h.z : 0.12 * s); } p.setXYZ(i, x, y, C.get(k) + (p.getZ(i) + d) * s); }
  return toCreasedNormals(g, 0.6);
}
// surface du second degré ajustée sur la peau autour de (x0, y0), relevée pour ne rien laisser dépasser : z(x, y)
export function bombe(r, x0, y0, rx, ry, { bone = 'chest', zones = ['torso'], back = false, haut = 0.7 } = {}) {
  const s = back ? -1 : 1, D = new THREE.Vector3(0, 0, s), M = Array.from({ length: 6 }, () => new Array(7).fill(0)), H = [], B = (x, y) => { const u = (x - x0) / rx, v = (y - y0) / ry; return [1, u, v, u * u, u * v, v * v]; };
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const x = x0 + i / 5 * rx, y = y0 + j / 5 * ry, h = touche(r, bone, zones, new THREE.Vector3(x, y, 0), D); if (!h) continue; const b = B(x, y); H.push([b, h.z]); for (let a = 0; a < 6; a++) { for (let c = 0; c < 6; c++) M[a][c] += b[a] * b[c]; M[a][6] += b[a] * h.z; } }
  for (let a = 0; a < 6; a++) { M[a][a] += 1e-9; for (let q = 0; q < 6; q++) if (q !== a) { const k = M[q][a] / M[a][a]; for (let c = a; c < 7; c++) M[q][c] -= k * M[a][c]; } } const K = M.map((l, a) => l[6] / l[a]), z = (b) => b.reduce((t, v, a) => t + v * K[a], 0);
  let up = 0; for (const [b, h] of H) up = Math.max(up, (h - z(b)) * s); return (x, y) => z(B(x, y)) + up * haut * s;
}
export function colle(r, geo, m, x, y, d = 0.001, o = {}) { const k = new THREE.Mesh(plaque(r, geo, x, y, d, o), m); k.castShadow = true; r[o.bone || 'chest'].add(k); return k; }
// pose un objet autour d'un os (ceinture, avant-bras) : angle a (0 = devant), hauteur y, distance d à la peau
export function autour(r, bone, zones, obj, a, y, d = 0) { const D = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), p = touche(r, bone, zones, new THREE.Vector3(0, y, 0), D); obj.position.copy(p || new THREE.Vector3(0, y, 0)).addScaledVector(D, d); obj.rotation.y = a; r[bone].add(obj); return obj; }
// pièce rigide moulée sur le corps, bord net : k(p) = 1 dedans, 0 dehors (passe alors sous la peau) ; e = épaisseur
export function moule(r, bone, zones, m, k, e = 0.01, o = {}) { const x = new THREE.Mesh(coque(r, bone, zones, (p, n, i, w) => e * (0.5 + 0.5 * sst(0.5, 1, w)), { fin: 2, dans: k, ...o }), m); x.castShadow = x.receiveShadow = true; r[bone].add(x); return x; }
export function bloc(w, h, d, a = 0.3) { // petit volume à coins et arêtes arrondis, centré
  const q = Math.min(w, h) * a, b = Math.min(d * 0.35, q * 0.6), x = w / 2 - b, y = h / 2 - b, s = new THREE.Shape(), c = Math.min(q, x, y); s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.quadraticCurveTo(x, -y, x, -y + c); s.lineTo(x, y - c); s.quadraticCurveTo(x, y, x - c, y); s.lineTo(-x + c, y); s.quadraticCurveTo(-x, y, -x, y - c); s.lineTo(-x, -y + c); s.quadraticCurveTo(-x, -y, -x + c, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -d / 2 + b); return g;
}
function split(g, max) { // coupe les grands triangles en quatre (pour suivre une surface courbe)
  const P = g.attributes.position, U = g.attributes.uv, a = [], u = [], G = []; let cut = false, start = 0;
  const groups = g.groups.length ? g.groups : [{ start: 0, count: P.count, materialIndex: 0 }], rd = (i) => [P.getX(i), P.getY(i), P.getZ(i), U ? U.getX(i) : 0, U ? U.getY(i) : 0], mid = (p, q) => p.map((v, i) => (v + q[i]) / 2), L = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), put = (...t) => { for (const q of t) { a.push(q[0], q[1], q[2]); u.push(q[3], q[4]); } };
  for (const gr of groups) { for (let i = gr.start; i < gr.start + gr.count; i += 3) { const p = rd(i), q = rd(i + 1), s = rd(i + 2); if (Math.max(L(p, q), L(q, s), L(s, p)) > max) { cut = true; const x = mid(p, q), y = mid(q, s), z = mid(s, p); put(p, x, z, x, q, y, z, y, s, x, y, z); } else put(p, q, s); } G.push([start, a.length / 3 - start, gr.materialIndex]); start = a.length / 3; }
  if (!cut) return g; const n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); n.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); if (g.groups.length) for (const q of G) n.addGroup(...q); return n;
}
// tube de sections : rows = hauteurs, pt(t, angle) -> [x, y, z]
function loft(seg, rows, pt, uv) {
  const P = [], U = [], I = [], w = seg + 1; rows.forEach((t, j) => { for (let i = 0; i <= seg; i++) { P.push(...pt(t, i === seg ? 0 : i / seg * TAU)); U.push(...uv(t, i / seg)); if (j && i) { const c = j * w + i, d = c - w; I.push(d - 1, c - 1, c, d - 1, c, d); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3)); g.setIndex(I); return weld(g);
}
function curve(K, t, c = 1) { // courbe lissée par les points [t, valeur, valeur2…]
  if (t <= K[0][0]) return K[0][c]; const n = K.length - 1; if (t >= K[n][0]) return K[n][c]; let i = 0; while (t > K[i + 1][0]) i++;
  const p = K[i], q = K[i + 1], h = q[0] - p[0], k = (t - p[0]) / h, tan = (j) => { const a = K[Math.max(0, j - 1)], b = K[Math.min(n, j + 1)]; return (b[c] - a[c]) / (b[0] - a[0]); }, k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * p[c] + (k3 - 2 * k2 + k) * h * tan(i) + (3 * k2 - 2 * k3) * q[c] + (k3 - k2) * h * tan(i + 1);
}
/* botte : tige qui prolonge le tibia, cou-de-pied, bout arrondi, semelle débordante avec talon. Origine = cheville. */
const BOOTS = new Map(), SOLE_M = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.85 });
function boot(r, side, m, lite) {
  const h = r.T.j['foot' + side].y, key = `${h.toFixed(4)}${lite}`;
  if (!BOOTS.has(key)) {
    const seg = lite ? 10 : 24, B = -h + 0.012; // dessous de la tige
    // sections : [avancée, centre z, centre y, demi-largeur, demi-hauteur, inclinaison] de la tige au bout du pied
    const K = [[0, -0.012, 0.062, 0.045, 0.053, 0], [0.12, -0.012, 0.03, 0.043, 0.053, 0.05], [0.25, -0.006, 0.0, 0.043, 0.063, 0.32], [0.38, 0.018, -0.02, 0.042, 0.066, 0.75], [0.52, 0.055, -0.034, 0.044, 0.05, 1.15], [0.68, 0.1, -0.043, 0.049, 0.033, 1.42], [0.83, 0.142, -0.046, 0.05, 0.025, 1.5], [0.94, 0.176, -0.049, 0.038, 0.019, 1.55], [1, 0.192, -0.052, 0.004, 0.004, 1.57]];
    const up = loft(seg, Array.from({ length: lite ? 9 : 27 }, (_, i) => i / (lite ? 8 : 26)), (t, a) => { const c = (k) => curve(K, t, k), q = c(5), w = Math.sin(a) * c(3), v = -Math.cos(a) * c(4); let y = c(2) - v * Math.sin(q), z = c(1) - v * Math.cos(q); y = Math.max(y, B); return [w, y, z]; }, (t, u) => [u, 1 - t]);
    const heel = loft(seg, [0, 0.35, 0.7, 1], (t, a) => { const k = Math.sin(Math.min(1, t * 1.2 + 0.25) * PI / 2); return [Math.sin(a) * 0.036 * k, B + (1 - t) * 0.05, -0.036 - Math.cos(a) * (Math.cos(a) > 0 ? 0.045 : 0.03) * k]; }, (t, u) => [u, t]);
    const sh = new THREE.Shape(), W = [[-0.085, 0.012], [-0.078, 0.028], [-0.05, 0.036], [0, 0.034], [0.05, 0.039], [0.1, 0.049], [0.14, 0.05], [0.175, 0.037], [0.197, 0.012]]; sh.moveTo(0, -0.088); sh.splineThru(W.map(([z, w]) => new THREE.Vector2(w, z))); sh.splineThru([new THREE.Vector2(0, 0.201), ...W.slice().reverse().map(([z, w]) => new THREE.Vector2(-w, z)), new THREE.Vector2(0, -0.088)]);
    const so = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: lite ? 1 : 2, curveSegments: lite ? 2 : 5 }); so.rotateX(PI / 2); so.scale(1, 1, 1); so.translate(0, B + 0.002, 0);
    BOOTS.set(key, { up, heel, so });
  }
  const b = BOOTS.get(key), A = (g, q) => { const x = new THREE.Mesh(g, q); x.castShadow = x.receiveShadow = true; r['foot' + side].add(x); return x; }; r['boot' + side] = [A(b.up, m), A(b.heel, m), A(b.so, SOLE_M)];
}
export function figer(r) {
  const ids = []; for (const z in r.zones) if (r.zones[z]) ids.push(...SRC.zones[1][z]); const { P } = r.T, si = SRC.si.array, sw = SRC.sw.array, sk = r.skin.skeleton, tmp = new Float32Array(P.length), uniq = [...new Set(ids)];
  return { n: ids.length * 3, ecrire(out) { sk.update(); const B = sk.boneMatrices; for (const i of uniq) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = 0, b = 0, c = 0; for (let k = 0; k < 4; k++) { const w = sw[i * 4 + k]; if (!w) continue; const e = si[i * 4 + k] * 16; a += w * (B[e] * x + B[e + 4] * y + B[e + 8] * z + B[e + 12]); b += w * (B[e + 1] * x + B[e + 5] * y + B[e + 9] * z + B[e + 13]); c += w * (B[e + 2] * x + B[e + 6] * y + B[e + 10] * z + B[e + 14]); } tmp[i * 3] = a; tmp[i * 3 + 1] = b; tmp[i * 3 + 2] = c; }
    for (let q = 0; q < ids.length; q++) { const i = ids[q] * 3; out[q * 3] = tmp[i]; out[q * 3 + 1] = tmp[i + 1]; out[q * 3 + 2] = tmp[i + 2]; } } };
}
const qd = new THREE.Quaternion(), dn = new THREE.Vector3(0, -1, 0), vd = new THREE.Vector3(), vr = new THREE.Vector3();
// os d'appoint : épaule et fesse suivent la moitié du mouvement, l'avant-bras se tord avec la main (plus de pli en « papillote »)
function helpers(r) {
  for (const s of ['L', 'R']) {
    for (const [h, b] of [['delt', 'arm'], ['glut', 'thigh']]) { vd.copy(dn).applyQuaternion(r[b + s].quaternion); vr.copy(dn).applyQuaternion(r.T.R[b + s][1]); qd.setFromUnitVectors(vr, vd); r[h + s].quaternion.identity().slerp(qd, 0.5); }
    r['twist' + s].rotation.y = r['hand' + s].rotation.y / 2;
  }
}

// angles cibles des articulations (radians) : x = tangage (avant/arrière), z = écart
const J = ['spine', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];
function base() { const o = {}; for (const j of J) o[j] = [0, 0, 0]; o.armL[2] = -0.08; o.armR[2] = 0.08; o.handL[1] = -1.0; o.handR[1] = 1.0; o.lift = 0; o.bodyX = 0; o.bodyZ = 0; return o; }

/* pose(r, s, dt) ; s = { mode, speed, phase, lean, air, punch, aimL, aimR, look } — modes :
   idle, run, sprint (Flash), air, fly (horizontal), hover, swing, crawl, glide, land, sit (véhicule), carry */
export function pose(r, s, dt) {
  const p = base(), ph = s.phase || 0, sp = Math.min(1, (s.speed || 0) / 7), sin = Math.sin, cos = Math.cos;
  switch (s.mode) {
    case 'run': case 'sprint': {
      const k = s.mode === 'sprint' ? 1.25 : 0.4 + sp * 0.75;
      p.thighL[0] = -sin(ph) * 0.9 * k; p.thighR[0] = sin(ph) * 0.9 * k;
      p.shinL[0] = Math.max(0, cos(ph)) * 1.3 * k + 0.1; p.shinR[0] = Math.max(0, -cos(ph)) * 1.3 * k + 0.1;
      p.armL[0] = sin(ph) * 0.8 * k; p.armR[0] = -sin(ph) * 0.8 * k; p.foreL[0] = -0.6 - k * 0.6; p.foreR[0] = -0.6 - k * 0.6;
      p.spine[0] = 0.08 + k * 0.18 + (s.mode === 'sprint' ? 0.35 : 0); p.chest[1] = sin(ph) * 0.12 * k; p.head[0] = -p.spine[0] * 0.7;
      p.lift = Math.abs(sin(ph)) * 0.05 * k;
      if (s.mode === 'sprint') { p.armL[0] = sin(ph) * 1.3; p.armR[0] = -sin(ph) * 1.3; p.foreL[0] = p.foreR[0] = -1.4; }
      break;
    }
    case 'air': {
      const up = s.vy > 0;
      p.thighL[0] = up ? -0.9 : -0.3; p.thighR[0] = up ? 0.2 : -0.6; p.shinL[0] = up ? 1.4 : 0.6; p.shinR[0] = up ? 0.4 : 0.9;
      p.armL[0] = -0.4; p.armR[0] = 0.5; p.armL[2] = -0.6; p.armR[2] = 0.6; p.foreL[0] = p.foreR[0] = -0.6; p.spine[0] = 0.1;
      const T = s.turn || 0, aR = s.accR || 0; // virage en l'air : roulis, tête et buste dans le virage, bras qui équilibrent
      p.bodyZ = -T * 0.4; p.head[1] = T * 0.4; p.chest[1] = T * 0.2; p.armL[2] -= Math.max(0, aR) * 0.6; p.armR[2] += Math.max(0, -aR) * 0.6; p.thighL[2] = -aR * 0.3; p.thighR[2] = -aR * 0.3;
      break;
    }
    /* Modes de vol : le corps réagit au mouvement (s.turn virage, s.accF/accR/accY accélérations, en g environ) :
       roulis dans les virages, tête qui regarde dans le virage, buste qui pivote, jambes qui traînent vers l'extérieur
       et battent avec le vent, bras qui équilibrent au freinage. */
    case 'fly': { // corps à l'horizontale, bras le long du corps (réacteurs), jambes jointes
      const T = s.turn || 0, brake = Math.max(0, -(s.accF || 0)), push = Math.max(0, s.accF || 0), fk = s.flyK ?? 1, w = Math.min(1, (s.speed3 || 0) / 40), tt = s.time || 0;
      const path = Math.atan2(s.vy || 0, Math.max(1, s.speed || 0)); // pente de la trajectoire : debout en montée, tête en bas en piqué
      p.bodyX = fk < 0 ? 1.35 * fk : Math.min(2.8, Math.max(0, (1.35 - path * 0.9) * fk - brake * 0.6)); p.bodyZ = -T * 0.55; // fk < 0 : plongeon de Spider-Man
      p.armL[0] = 0.15 + push * 0.3 - brake * 1.3; p.armR[0] = 0.15 + push * 0.3 - brake * 1.3; p.armL[2] = -0.25 - brake * 0.6 + T * 0.15; p.armR[2] = 0.25 + brake * 0.6 + T * 0.15; p.handL[0] = p.handR[0] = 0.9;
      p.foreL[0] = p.foreR[0] = -brake * 0.8;
      p.thighL[0] = 0.05 - brake * 0.9 + sin(tt * 9) * 0.05 * w; p.thighR[0] = 0.05 - brake * 0.9 - sin(tt * 9 + 1) * 0.05 * w;
      p.shinL[0] = 0.15 + brake * 0.9 + Math.abs(sin(tt * 7)) * 0.08 * w; p.shinR[0] = 0.15 + brake * 0.9 + Math.abs(sin(tt * 7 + 2)) * 0.08 * w;
      p.thighL[2] = 0.03 - T * 0.3; p.thighR[2] = -0.03 - T * 0.3;
      p.head[0] = (fk < 0 ? -1.1 * fk : -p.bodyX * 0.8) + brake * 0.5; p.head[1] = T * 0.45; p.chest[1] = T * 0.2; p.spine[2] = T * 0.15;
      if (s.superman) { p.armR[0] = -2.9; p.armR[2] = 0.15 + T * 0.3; p.armL[0] = 0.1 - brake; p.foreR[0] = 0; }
      break;
    }
    case 'hover': { // jambes qui pendent avec de l'inertie, buste incliné vers l'accélération (comme un hélicoptère)
      const aF = s.accF || 0, aR = s.accR || 0, T = s.turn || 0, tt = s.time || 0, v = Math.min(1, (s.speed || 0) / 15);
      p.bodyX = aF * 0.35 + v * 0.25; p.bodyZ = aR * 0.3 - T * 0.2;
      p.armL[2] = -0.35 - Math.max(0, -aR) * 0.5; p.armR[2] = 0.35 + Math.max(0, aR) * 0.5; p.armL[0] = 0.1 + aF * 0.4; p.armR[0] = 0.1 + aF * 0.4; p.handL[0] = p.handR[0] = 1.1; p.foreL[0] = p.foreR[0] = -0.3;
      p.thighL[0] = -0.1 + sin(tt * 1.6) * 0.06 + aF * 0.7 + v * 0.3; p.thighR[0] = 0.05 + sin(tt * 1.6 + 1.3) * 0.05 + aF * 0.7 + v * 0.3;
      p.thighL[2] = 0.05 + aR * 0.5; p.thighR[2] = -0.05 + aR * 0.5; p.shinL[0] = 0.3 + v * 0.3; p.shinR[0] = 0.2 + v * 0.35;
      p.head[1] = T * 0.4; p.chest[1] = T * 0.15; p.lift = sin(tt * 2.2) * 0.04;
      break;
    }
    case 'swing': { // bras droit tendu vers la toile ; le buste s'avance avec la vitesse (swingLean), jambes qui traînent, tête qui regarde devant
      const k = s.swingK || 0, T = s.turn || 0, aF = s.accF || 0, aR = s.accR || 0, L = s.swingLean ?? 0.3;
      p.bodyX = L * 1.2;
      p.armR[0] = -2.7; p.armR[2] = 0.25; p.foreR[0] = -0.1; p.armL[0] = -0.3 - k * 0.6 + aF * 0.5 + L * 0.5; p.armL[2] = -0.7 - Math.abs(T) * 0.5; p.foreL[0] = -1.1 + Math.abs(aR) * 0.5 + L * 0.6;
      p.thighL[0] = -0.9 - k * 0.5 + aF * 0.5 + L * 0.9; p.thighR[0] = -0.3 + k * 0.4 + aF * 0.6 + L * 0.5; p.shinL[0] = 1.6 - k * 0.4 - L * 0.9; p.shinR[0] = 0.8 + k * 0.5 - L * 0.3;
      p.thighL[2] = 0.1 - aR * 0.4; p.thighR[2] = -0.1 - aR * 0.4;
      p.spine[0] = -0.1 + k * 0.2 + L * 0.2; p.chest[1] = T * 0.35; p.head[1] = T * 0.5; p.head[0] = -L * 0.7 - k * 0.1;
      break;
    }
    case 'flip': { // figure : en boule (salto) ou étiré (vrille)
      if (s.tuck) { p.thighL[0] = p.thighR[0] = -2.0; p.shinL[0] = p.shinR[0] = 2.2; p.spine[0] = 0.7; p.armL[0] = p.armR[0] = -1.0; p.foreL[0] = p.foreR[0] = -1.5; p.head[0] = 0.4; }
      else { p.armL[0] = p.armR[0] = -2.9; p.armL[2] = -0.2; p.armR[2] = 0.2; p.thighL[0] = 0.1; p.thighR[0] = -0.1; p.shinL[0] = 0.1; p.shinR[0] = 0.3; p.spine[0] = -0.15; }
      break;
    }
    case 'crawl': { // à quatre pattes contre le mur (le corps est tourné par le contrôleur)
      const a = sin(ph), b = cos(ph);
      p.armL[0] = -2.2 + a * 0.5; p.armR[0] = -2.2 - a * 0.5; p.armL[2] = -0.7; p.armR[2] = 0.7; p.foreL[0] = -0.9; p.foreR[0] = -0.9;
      p.thighL[0] = -1.2 - b * 0.4; p.thighR[0] = -1.2 + b * 0.4; p.thighL[2] = 0.5; p.thighR[2] = -0.5; p.shinL[0] = 1.9; p.shinR[0] = 1.9;
      p.head[0] = -0.9; p.spine[0] = 0.2;
      break;
    }
    case 'glide': { // ailes : roulis dans les virages, bras intérieur replié, bras ramenés en piqué, jambes qui battent
      const T = s.turn || 0, dive = Math.min(1, Math.max(0, -(s.vy || 0) - 6) / 20), tt = s.time || 0, w = Math.min(1, (s.speed3 || 0) / 25);
      p.bodyX = 1.1 + dive * 0.25; p.bodyZ = -T * 0.6;
      p.armL[2] = -1.35 + Math.max(0, T) * 0.35 + dive * 0.7; p.armR[2] = 1.35 - Math.max(0, -T) * 0.35 - dive * 0.7; p.armL[0] = 0.15 + dive * 0.5; p.armR[0] = 0.15 + dive * 0.5;
      p.head[0] = -0.9; p.head[1] = T * 0.4; p.chest[1] = T * 0.15;
      p.thighL[0] = 0.1 + sin(tt * 8) * 0.05 * w; p.thighR[0] = 0.1 - sin(tt * 8 + 0.7) * 0.05 * w; p.thighL[2] = -T * 0.25; p.thighR[2] = -T * 0.25; p.shinL[0] = p.shinR[0] = 0.2;
      break;
    }
    case 'fall': { // chute rapide : bras écartés qui battent, jambes qui pédalent, buste penché face au vent
      const a = sin(ph), b = cos(ph * 1.3);
      p.armL[2] = -1.5 + a * 0.35; p.armR[2] = 1.5 - b * 0.35; p.armL[0] = -0.6 + b * 0.4; p.armR[0] = -0.6 + a * 0.4; p.foreL[0] = -0.5 + a * 0.3; p.foreR[0] = -0.5 - b * 0.3;
      p.thighL[0] = -0.5 + a * 0.45; p.thighR[0] = -0.5 - a * 0.45; p.shinL[0] = 0.9 - a * 0.4; p.shinR[0] = 0.9 + a * 0.4; p.thighL[2] = 0.25; p.thighR[2] = -0.25;
      p.bodyX = 0.55; p.head[0] = -0.6; p.spine[0] = -0.2;
      break;
    }
    case 'roll': { // roulade : en boule
      p.thighL[0] = p.thighR[0] = -2.2; p.shinL[0] = p.shinR[0] = 2.3; p.spine[0] = 0.9; p.head[0] = 0.5;
      p.armL[0] = p.armR[0] = -1.2; p.foreL[0] = p.foreR[0] = -1.6; p.armL[2] = -0.3; p.armR[2] = 0.3; p.lift = -0.25;
      break;
    }
    case 'land': {
      p.thighL[0] = -1.4; p.shinL[0] = 2.2; p.thighR[0] = 0.4; p.shinR[0] = 1.9; p.spine[0] = 0.6; p.armR[0] = 0.2; p.armR[2] = 0.3; p.armL[0] = -0.2; p.armL[2] = -0.9; p.foreL[0] = -0.4; p.lift = -0.45; p.head[0] = -0.4;
      break;
    }
    case 'lotus': { // lévitation immobile (Strange) : jambes croisées, mains ouvertes à hauteur du ventre
      const tt = s.time || 0;
      p.thighL[0] = p.thighR[0] = -1.45; p.thighL[2] = 0.75; p.thighR[2] = -0.75; p.shinL[0] = p.shinR[0] = 2.3; p.footL[2] = -0.4; p.footR[2] = 0.4;
      p.armL[0] = p.armR[0] = -0.45; p.armL[2] = -0.35; p.armR[2] = 0.35; p.foreL[0] = p.foreR[0] = -1.3; p.handL[0] = p.handR[0] = 0.4;
      p.spine[0] = -0.05 + Math.sin(tt * 1.2) * 0.02; p.head[0] = 0.05; p.lift = Math.sin(tt * 1.6) * 0.05;
      break;
    }
    case 'sit': {
      p.thighL[0] = p.thighR[0] = -1.4; p.shinL[0] = p.shinR[0] = 1.3; p.armL[0] = p.armR[0] = -0.9; p.foreL[0] = p.foreR[0] = -0.5; p.lift = -0.42;
      break;
    }
    default: { // repos : respiration
      const b = sin(ph * 0.35) * 0.02; p.chest[0] = -b; p.armL[2] = -0.14 - b; p.armR[2] = 0.14 + b; p.foreL[0] = p.foreR[0] = -0.15; p.thighL[2] = 0.04; p.thighR[2] = -0.04;
    }
  }
  if (s.lean) { p.spine[2] = -s.lean * 0.5; p.head[2] = s.lean * 0.3; }
  // décalages propres à un héros (posture voûtée de Hulk, garde de Cap...) : { articulation: [x, y, z] }, lift en plus
  if (s.adj) for (const j in s.adj) { const a = s.adj[j]; if (j === 'lift') p.lift += a; else if (p[j]) { p[j][0] += a[0] || 0; p[j][1] += a[1] || 0; p[j][2] += a[2] || 0; } }
  // gestes par-dessus la pose : coups, visée d'une main (rayons, toile)
  const arm = (side, g) => { if (!g) return; const A = p['arm' + side], F = p['fore' + side]; A[0] = A[0] * (1 - g) + -1.55 * g; A[2] = A[2] * (1 - g) + (side === 'L' ? 0.1 : -0.1) * g; F[0] *= 1 - g; p['hand' + side][0] = p['hand' + side][0] * (1 - g) + -1.2 * g * (s.palm ? 1 : 0); p['hand' + side][1] *= 1 - g; };
  arm('R', s.aimR); arm('L', s.aimL);
  if (s.punch) { const side = s.punchSide || 'R', g = Math.sin(Math.min(1, s.punch) * Math.PI); arm(side, g); p.chest[1] += (side === 'R' ? -1 : 1) * g * 0.45; }
  if (s.kick) { const g = Math.sin(Math.min(1, s.kick) * Math.PI); p.thighR[0] = -1.5 * g; p.shinR[0] = 0.2; p.spine[0] -= 0.3 * g; }
  const k = s.snap ? 60 : (s.mode === 'sprint' || s.mode === 'roll' ? 30 : 14);
  for (const j of J) {
    const o = r[j]; if (!o) continue;
    const t = p[j]; o.rotation.x = damp(o.rotation.x, t[0], k, dt); o.rotation.y = damp(o.rotation.y, t[1], k, dt); o.rotation.z = damp(o.rotation.z, t[2], k, dt);
  }
  r.hips.position.y = damp(r.hips.position.y, p.lift, k, dt);
  r.body.rotation.x = damp(r.body.rotation.x, p.bodyX, 8, dt);
  r.body.rotation.z = damp(r.body.rotation.z, s.bodyRoll ?? p.bodyZ, 6, dt);
  // mains : poing pendant les coups, la course, la prise ; sinon doigts au repos
  const grip = (s.punch || s.fist || s.mode === 'run' && sp > 0.4 || s.mode === 'sprint' || s.mode === 'sit' || s.mode === 'roll' || s.superman && s.mode === 'fly') && !s.palm ? 1 : 0, mi = r.skin?.morphTargetInfluences;
  if (mi) { const repos = s.palm || s.mode === 'crawl' ? 0 : 0.22; mi[0] = damp(mi[0], Math.max(grip, s.gripL || 0, repos), 18, dt); mi[1] = damp(mi[1], Math.max(grip, s.gripR || 0, s.mode === 'swing' ? 1 : 0, repos), 18, dt); }
  if (s.look !== undefined && r.neck) r.neck.rotation.x = damp(r.neck.rotation.x, s.look * 0.5, 10, dt);
  if (r.T) helpers(r);
}

// matériaux courants
export const mats = {
  suit: (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: o.r ?? 0.55, metalness: o.m ?? 0.05, clearcoat: o.cc ?? 0.2, clearcoatRoughness: 0.5, map: o.map || null, bumpMap: o.bump || null, bumpScale: o.bumpScale ?? 1.5, sheen: o.sheen ?? 0.15, sheenColor: new THREE.Color(o.sheenColor ?? c).multiplyScalar(0.5) }),
  metal: (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: o.r ?? 0.28, metalness: 0.95, clearcoat: o.cc ?? 0.8, clearcoatRoughness: 0.15, map: o.map || null, bumpMap: o.bump || null, bumpScale: o.bumpScale ?? 1.5 }),
  glow: (c, i = 3) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.3 }); m.userData.noLod = true; return m; },
  skin: (c = 0xd6a684) => { const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xff9a80).multiplyScalar(0.35) }); m.userData.skin = true; return m; },
  cloth: (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.85, side: o.side ?? THREE.FrontSide }),
};

/* Textures dessinées (2026-12-14) : une paire couleur + relief (bumpMap) tirée du même dessin. draw(g, W, H, bump) peint
   la couleur (bump = false) puis le relief en gris (bump = true : clair = en relief). UV des membres (LatheGeometry) :
   u = tour du membre (u = 0 devant ; buste retourné : u = 0,5 devant), v = le long du membre. */
export function paintTex(W, H, draw, rep = [1, 1]) {
  const mk = (bump) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    if (bump) { g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); }
    draw(g, W, H, bump);
    const t = new THREE.CanvasTexture(c); if (!bump) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = 4; t.userData.noLod = true; return t;
  };
  return { map: mk(false), bump: mk(true) };
}
// petit motif de tissu technique (losanges en relief) : costumes de Superman et Batman
export function weaveTex(base, line, n = 24, rep = [1, 1]) {
  return paintTex(256, 256, (g, W, H, bump) => {
    if (!bump) { g.fillStyle = base; g.fillRect(0, 0, W, H); }
    g.strokeStyle = bump ? '#b0b0b0' : line; g.lineWidth = bump ? 2 : 1.2; const s = W / n;
    for (let i = -n; i <= n * 2; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s + H, H); g.moveTo(i * s, 0); g.lineTo(i * s - H, H); g.stroke(); }
  }, rep);
}
/* visage d'une tête nue : yeux (globe, iris), sourcils plaqués sur l'arcade, lèvres et teint peints à leur vraie place.
   Visage générique, sans ressemblance recherchée. Renvoie { yeux, sourcils }. o : barbe (0 à 1, ombre de barbe), iris, masque (pas de sourcils) */
const eyeT = {};
export function eyeTex(iris) { // devant du globe : u = 0,25
  if (eyeT[iris]) return eyeT[iris]; const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#e9e2da'; g.fillRect(0, 0, 512, 256);
  g.translate(128, 128); const w = g.createRadialGradient(0, 0, 40, 0, 0, 100); w.addColorStop(0, 'rgba(255,255,255,0)'); w.addColorStop(1, 'rgba(170,90,80,.35)'); g.fillStyle = w; g.fillRect(-128, -128, 256, 256);
  g.fillStyle = '#14100e'; g.beginPath(); g.arc(0, 0, 41, 0, 7); g.fill(); g.fillStyle = iris; g.beginPath(); g.arc(0, 0, 37, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.22)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(Math.cos(a) * 16, Math.sin(a) * 16); g.lineTo(Math.cos(a) * 36, Math.sin(a) * 36); g.stroke(); }
  g.fillStyle = '#030304'; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.noLod = true; return (eyeT[iris] = t);
}
export const TETE = ['head', 'face', 'yeux'], OEIL = SRC.oeil;
export function face(r, skin, brow = 0x241a14, { barbe = 0, iris = '#5b7d92', masque = false, frown = 0, fond = '#fff', levre = 'rgba(176,84,74,0.5)' } = {}) {
  const out = { yeux: [], sourcils: [] }, eyeM = new THREE.MeshPhysicalMaterial({ map: eyeTex(iris), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }), R = SRC.oeil * 0.985, eg = new THREE.SphereGeometry(R, 28, 20);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eg, eyeM); e.position.copy(r.eye(s)); r.head.add(e); out.yeux.push(e); }
  if (!masque) for (const s of [-1, 1]) {
    const sh = new THREE.Shape(), E = r.eye(s), up = [[-0.017, 0.0165], [-0.006, 0.0215], [0.008, 0.0235], [0.024, 0.017]], lo = [[0.012, 0.0195], [0, 0.0175], [-0.011, 0.0125], [-0.018, 0.0115]], k = ([x, y]) => new THREE.Vector2(x * s, y + frown * x * 0.35 - frown * 0.004);
    sh.moveTo(...k(up[0]).toArray()); sh.splineThru(up.slice(1).map(k)); sh.splineThru(lo.map(k)); sh.closePath();
    const g = plaque(r, new THREE.ShapeGeometry(sh, 8), E.x, E.y, 0.0012, { bone: 'head', zones: TETE }), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: brow, roughness: 0.9, side: THREE.DoubleSide })); r.head.add(m); out.sourcils.push(m);
  }
  teint(r, skin, barbe, brow, fond, levre); return out;
}
// lèvres, joues, ombre de barbe : peints dans la carte de la tête (u = 0,25 devant)
function teint(r, skin, barbe, col, fond, levre) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), O = new THREE.Vector3(), D = new THREE.Vector3(0, 0, 1);
  const px = (x, y) => { const h = touche(r, 'head', TETE, O.set(x, y, 0), D), z = h ? h.z : 0.08, q = new THREE.Vector3(x, y - 0.05, z); return [(0.25 + Math.atan2(x, z) / TAU) * W, (0.5 - Math.asin(q.y / q.length()) / PI) * H]; };
  g.fillStyle = fond; g.fillRect(0, 0, W, H); const spot = (x, y, R, color) => { const [a, b] = px(x, y), k = g.createRadialGradient(a, b, 0, a, b, R); k.addColorStop(0, color); k.addColorStop(1, color.replace(/[\d.]+\)$/, '0)')); g.fillStyle = k; g.fillRect(a - R, b - R, R * 2, R * 2); };
  const my = r.eye(1).y - 0.0745; r.head.userData.bouche = my;
  for (const s of [-1, 1]) { spot(s * 0.042, my + 0.032, 46, 'rgba(225,120,100,0.28)'); spot(r.eye(s).x, r.eye(s).y - 0.012, 26, 'rgba(120,70,70,0.22)'); } spot(0, my + 0.034, 24, 'rgba(225,120,100,0.3)');
  if (barbe) { let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, k = new THREE.Color(col); g.fillStyle = `rgba(${k.r * 160 | 0},${k.g * 160 | 0},${k.b * 160 | 0},${0.5 * barbe})`; for (let i = 0; i < 9000; i++) { const a = (rnd() - 0.5) * 3.4, y = my + 0.03 - rnd() * 0.09, front = Math.abs(a) < 0.55; if (front && y > my - 0.012 && y < my + 0.008 && Math.abs(a) < 0.35 || y > my + (front ? 0.019 : -0.005 + (Math.abs(a) - 0.55) * 0.045)) continue; const v = (0.5 - Math.asin((y - 0.05) / 0.115) / PI) * H; g.fillRect((0.25 + a / TAU) * W, v, 1.1, 1.6); } }
  // lèvres : contour en deux courbes, ligne de la bouche
  const P = (L) => L.map(([x, y]) => px(x, my + y)), line = (L, k) => { L.forEach((q, i) => (i || !k ? g.lineTo(...q) : g.moveTo(...q))); };
  g.fillStyle = levre; g.filter = 'blur(1.2px)'; g.beginPath(); line(P([[-0.0255, 0], [-0.014, 0.0055], [-0.004, 0.0085], [0, 0.007], [0.004, 0.0085], [0.014, 0.0055], [0.0255, 0]]), true); line(P([[0.015, -0.0068], [0.005, -0.0095], [-0.005, -0.0095], [-0.015, -0.0068]]), false); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(80,30,28,.75)'; g.lineWidth = 1.6; g.beginPath(); line(P([[-0.025, 0], [-0.01, 0.0008], [0, 0], [0.01, 0.0008], [0.025, 0]]), true); g.stroke(); g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.noLod = true;
  const m = skin.clone(); m.userData = { ...skin.userData }; m.map = t; m.vertexColors = true; r.faceSkin = m; sepTete(r, skin, m); return m;
}
// la tête (ou le bas du visage) reçoit sa propre matière, le reste de la peau garde la sienne
function sepTete(r, skin, m) { const Z = r.zones; for (const z of TETE) if (Z[z]?.userData.src === skin.uuid) Z[z] = m; const { g, mats } = skinGeo(r.T, Z, !!r.opt.lite); r.skin.geometry = g; r.skin.material = mats; }

/* cheveux : coque de la tête qui dépasse là où pousse la chevelure et passe sous la peau ailleurs (racine nette, sans découpe).
   ligne = hauteur de la racine selon l'angle (0 devant, pi derrière) ; vol(p, a) = épaisseur en mètres */
let hairT = null; const EAR = SRC.M[MI.oreilles];
const LIGNE = [[0, 0.1], [0.25, 0.104], [0.55, 0.108], [0.9, 0.09], [1.12, 0.06], [1.28, 0.02], [1.5, 0.02], [1.62, 0.062], [1.95, 0.05], [2.2, 0.0], [2.6, -0.03], [PI, -0.036]];
function poil(color, rough) {
  hairT ??= paintTex(256, 256, (g, W, H, bump) => { g.fillStyle = bump ? '#606060' : '#b8b8b8'; g.fillRect(0, 0, W, H); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 1300; i++) { const v = 90 + rnd() * 165 | 0, x = rnd() * W, y = rnd() * H, l = 50 + rnd() * 130; g.strokeStyle = `rgba(${v},${v},${v},${bump ? 0.6 : 0.35})`; g.lineWidth = 0.7 + rnd() * 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 12, y + l / 2, x + (rnd() - 0.5) * 9, y + l); g.stroke(); } }, [5, 2]);
  const c = new THREE.Color(color); return new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(1.25), map: hairT.map, bumpMap: hairT.bump, bumpScale: 4, roughness: rough, sheen: 0.6, sheenRoughness: 0.35, sheenColor: c.clone().multiplyScalar(1.8), side: THREE.DoubleSide });
}
export function hair(r, color, vol = () => 0.014, { ligne = LIGNE, zones = ['head', 'neck'], rough = 0.46, meche = 0.0035 } = {}) {
  const g = coque(r, 'head', zones, (p, n, i) => { const a = Math.atan2(p.x, p.z), q = Math.abs(a), h = p.y - curve(ligne, q) + (0.0035 * Math.sin(a * 23 + 1) + 0.0025 * Math.sin(a * 47)) * sst(1.5, 0.9, q), or = Math.hypot(EAR[i * 3], EAR[i * 3 + 1], EAR[i * 3 + 2]); return h < -0.05 ? null : -0.006 + sst(-0.004, 0.006, h) * (1 - (r.opt.masque ? 0 : sst(0.0008, 0.004, or))) * (0.0075 + sst(0, 0.06, h) * (vol(p, q) - 0.001) + meche * sst(0, 0.03, h) * (Math.sin(a * 19 + p.y * 70) * 0.6 + Math.sin(a * 37 - p.y * 110 + 2) * 0.4)); }, { fin: 1 });
  g.deleteAttribute('color'); const h = new THREE.Mesh(g, poil(color, rough)); h.castShadow = true; r.head.add(h); return h;
}
// barbe, moustache, bouc : k(x, y, a) = densité (0 à 1), y compté depuis la bouche ; e = épaisseur
export function barbe(r, color, k, e = 0.008) {
  const my = r.head.userData.bouche ?? -0.034, g = coque(r, 'head', ['face', 'head'], (p) => { const a = Math.atan2(p.x, p.z), q = p.y > my + 0.12 ? 0 : k(p.x, p.y - my, Math.abs(a)); return q <= 0.01 ? (p.y > my + 0.1 || Math.abs(a) > 2 ? null : -0.004) : -0.004 + q * (e + 0.004 + 0.0012 * Math.sin(a * 60 + p.y * 300)); });
  g.deleteAttribute('color'); const h = new THREE.Mesh(g, poil(color, 0.6)); r.head.add(h); return h;
}
export function poils(r, color, pts, y, e = 0.003) { // contour [x, y] côté droit, fermé par symétrie
  const sh = new THREE.Shape(), L = pts.map(([a, b]) => new THREE.Vector2(a, b)), M = L.slice().reverse().filter((v) => v.x > 1e-4).map((v) => new THREE.Vector2(-v.x, v.y)); sh.moveTo(L[0].x, L[0].y); sh.splineThru([...L.slice(1), ...M, L[0].clone()]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: e * 0.4, bevelEnabled: true, bevelThickness: e * 0.6, bevelSize: 0.0025, bevelOffset: -0.0025, bevelSegments: 3, curveSegments: 6 }), uv = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, q.getX(i) * 3, q.getY(i) * 6);
  return colle(r, g, poil(color, 0.6), 0, (r.head.userData.bouche ?? -0.034) + y, -0.0005, { bone: 'head', zones: TETE });
}
// mèches de devant, coiffées vers l'arrière : n mèches, largeur l, élan b vers l'avant, sens = décalage vers un côté
export function toupet(r, m, { n = 13, l = 0.052, b = 0.012, y = 0.103, h = 0.052, sens = 0.012, R = 0.0095 } = {}) {
  return Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * 2 - 1, q = Math.sin(i * 7.7) * 0.5 + 0.5, x = t * l, z = 0.108 - 0.036 * t * t; return meche(r, m, [x, y - 0.004 * q + 0.004 * t * t, z - 0.006], [x * 1.12 + sens * (0.6 + q * 0.8), y + h - 0.014 * t * t + 0.006 * q, z - 0.055 - 0.014 * q], R * (0.8 + 0.4 * q), b * (0.8 + 0.5 * q)); });
}
// mèche longue effilée : de la racine p0 à la pointe p1 (repère de la tête), courbée de b vers l'extérieur
export function meche(r, m, p0, p1, R = 0.016, b = 0.02) {
  const A = new THREE.Vector3(...p0), Z = new THREE.Vector3(...p1), out = new THREE.Vector3(A.x, 0, A.z).normalize(), sd = new THREE.Vector3(out.z, 0, -out.x);
  const g = loft(8, [0, 0.15, 0.35, 0.55, 0.75, 0.9, 1], (t, a) => { const c = A.clone().lerp(Z, t).addScaledVector(out, Math.sin(t * PI) * b), w = R * (0.75 + 0.5 * Math.sin(Math.min(1, t * 1.6) * PI / 2)) * (1 - t ** 2.2 * 0.95); c.addScaledVector(sd, Math.sin(a) * w * 1.3).addScaledVector(out, -Math.cos(a) * w * 0.7); return [c.x, c.y, c.z]; }, (t, u) => [u * 0.2, 1 - t]);
  g.deleteAttribute('color'); const h = new THREE.Mesh(g, m); h.castShadow = true; r.head.add(h); return h;
}
export { sst };
