/* Passants : le corps articulé des héros en version légère, habillé. La marche et la course sont figées en 6 images chacune ;
   la carte graphique passe de l'une à l'autre, donc une seule matière et 12 appels de dessin au plus par silhouette.
   Tenue, peau et cheveux sont des couleurs par passant. Au-delà de PRES : silhouette de loin, mêmes couleurs. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBody, pose, pose3, coque, anneau, bande, TETE, OEIL } from '../heroes/body.js';

const PAS = 6, PRES = 42, LOIN = 130, TAU = Math.PI * 2;
const PEAU = 0, HAUT = 1, BAS = 2, CUIR = 3, POIL = 4, BLANC = 5, IRIS = 6, BRAS = 7; // zones de couleur
const HAUTS = [0x2b3444, 0x7a2f2c, 0x3c4a35, 0xb08a4a, 0x24262b, 0x8a8f98, 0x35557a, 0xd8d2c4, 0x5a3d55, 0x9a5a34, 0x1f4a4a, 0xc7ccd2], BASC = [0x26324a, 0x1c1e24, 0x5a5348, 0x3a4660, 0x77705f, 0x2f2a28], PEAUX = [0xe2b494, 0xc98f6a, 0x9a6544, 0x6b4530, 0xd9a482], POILS = [0x17120f, 0x2c1d14, 0x54361f, 0x8a6236, 0x7c7a78, 0x0e0e12], CHEM = [0xe6e6e2, 0x1a1c20, 0xb7c3d0, 0x7d2b2b];

function matiere() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 pos2; attribute vec4 rep; attribute vec4 iHaut, iBas, iPeau, iPoil; attribute vec3 iChem; varying vec4 vRep; varying vec3 vTon, vChem; varying float vStyle;`)
      .replace('#include <begin_vertex>', `vec3 transformed = mix(position, pos2, iHaut.w);
      float z = rep.x; vRep = rep; vStyle = iBas.w; vChem = iChem;
      vTon = z < .5 ? iPeau.rgb : z < 1.5 ? iHaut.rgb : z < 2.5 ? iBas.rgb : z < 3.5 ? vec3(.028, .025, .025) : z < 4.5 ? iPoil.rgb : z < 5.5 ? vec3(.8) : z < 6.5 ? vec3(.03, .025, .02) : (iPeau.w > .5 ? iPeau.rgb : iHaut.rgb);`);
    // blouson ouvert (1), rayures (2), fermeture (3) ; plis et bouche dessinés d'après la position au repos
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRep; varying vec3 vTon, vChem; varying float vStyle;')
      .replace('#include <color_fragment>', `vec3 ton = vTon; float ax = abs(vRep.z), h = vRep.w;
      if (vRep.x > .5 && vRep.x < 1.5) {
        if (vStyle > .5 && vStyle < 1.5) { float b = .035 + max(0., h - 1.05) * .16; ton = mix(vChem, ton, smoothstep(b - .003, b + .003, ax)); ton *= 1. - .5 * smoothstep(.012, 0., abs(ax - b)); }
        else if (vStyle > 1.5 && vStyle < 2.5) ton = mix(ton, vChem, step(.5, fract(h * 14.)));
        else if (vStyle > 2.5) ton *= 1. - .6 * smoothstep(.006, .002, ax);
        ton *= .93 + .07 * sin(h * 90. + sin(vRep.z * 30.) * 2.);
      } else if (vRep.x > 1.5 && vRep.x < 2.5) ton *= .92 + .08 * sin(h * 60. + vRep.z * 25.);
      diffuseColor.rgb *= ton * vRep.y;`);
  };
  return m;
}

// corps habillé, prêt à être figé : k = 0 (cheveux courts) ou 1 (plus mince, cheveux longs)
function habille(k) {
  const M = {}; for (const [n, z] of Object.entries({ peau: PEAU, haut: HAUT, bas: BAS, cuir: CUIR, poil: POIL, blanc: BLANC, iris: IRIS, bras: BRAS })) { M[n] = new THREE.MeshBasicMaterial(); M[n].userData.z = z; }
  const zone = { torso: M.haut, shoulder: M.haut, arm: M.haut, fore: M.bras, hand: M.peau, hips: M.bas, thigh: M.bas, shin: M.bas, foot: M.cuir, head: M.peau, neck: M.peau, jaw: M.peau, yeux: M.peau };
  const r = makeBody((z) => zone[z], { lite: true, mince: k ? 1 : 0.35 }), pose1 = (g, m, b) => { const x = new THREE.Mesh(g, m); r[b].add(x); return x; };
  for (const s of [-1, 1]) {
    const e = r.eye(s), g = new THREE.SphereGeometry(OEIL * 0.985, 10, 7); pose1(g, M.blanc, 'head').position.copy(e); pose1(new THREE.SphereGeometry(OEIL * 0.55, 8, 5), M.iris, 'head').position.set(e.x, e.y, e.z + OEIL * 0.5);
    pose3(r, 'head', TETE, new THREE.Mesh(new THREE.CapsuleGeometry(0.0034, 0.027, 2, 6).rotateZ(Math.PI / 2 - s * 0.1).scale(1, 1, 0.6), M.poil), e.x + s * 0.003, e.y + 0.021, 0.0005);
  }
  anneau(r, 'chest', ['torso', 'neck'], M.haut, [[0.47, -0.004], [0.475, 0.012], [0.505, 0.016], [0.525, 0.014], [0.52, -0.004]], { seg: 20 });
  for (const s of ['L', 'R']) anneau(r, 'arm' + s, ['arm'], M.haut, bande(-0.225, 0.04, 0.017), { seg: 14 });
  // cheveux : racine plus basse derrière ; longs : une masse qui descend sur la nuque
  const g = coque(r, 'head', ['head', 'neck'], (p) => { const a = Math.abs(Math.atan2(p.x, p.z)), lim = a < 1.1 ? 0.1 - a * 0.035 : a < 1.7 ? 0.05 : k ? -0.05 : 0.0, h = p.y - lim; return h < -0.02 ? null : -0.004 + Math.min(1, Math.max(0, h / 0.03)) * (k ? 0.026 : 0.017); }, { lite: true, fin: 1 }); pose1(g, M.poil, 'head');
  if (k) pose1(new THREE.SphereGeometry(0.1, 14, 10).scale(0.92, 1.35, 0.55), M.poil, 'head').position.set(0, -0.02, -0.062);
  return r;
}

// fige le corps : une géométrie par image, qui partage index et zones, et pointe vers l'image suivante
function fige(r) {
  const parts = [], v = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix3(), idx = [], rep = []; let n = 0;
  r.root.updateMatrixWorld(true); r.root.traverse((o) => { if (o.isMesh) parts.push(o); });
  const plan = parts.map((o) => {
    const g = o.geometry, ms = [].concat(o.material), ids = new Map(), L = [], I = g.index, groups = g.groups.length ? g.groups : [{ start: 0, count: I ? I.count : g.attributes.position.count, materialIndex: 0 }];
    for (const gr of groups) { const z0 = ms[gr.materialIndex]?.userData.z ?? CUIR, fin = Math.min(gr.start + gr.count, I ? I.count : Infinity); for (let i = gr.start, z = z0; i < fin; i++) { const at = (j) => (I ? I.getX(j) : j), a = at(i); if (o.isSkinnedMesh && z0 === HAUT && (i - gr.start) % 3 === 0) z = Math.min(...[0, 1, 2].map((j) => g.attributes.position.getY(at(i + j)))) < 0.98 ? BAS : HAUT; const key = a * 8 + z; if (!ids.has(key)) { ids.set(key, n++); L.push([a, z]); } idx.push(ids.get(key)); } }
    const col = g.attributes.color; for (const [a, z] of L) { v.fromBufferAttribute(g.attributes.position, a); if (o.isSkinnedMesh) o.applyBoneTransform(a, v); v.applyMatrix4(o.matrixWorld); rep.push(z, col ? col.getX(a) : 1, Math.abs(v.x) + (v.z > 0 ? 0 : 9), v.y); } return { o, g, L };
  });
  const image = () => {
    r.root.updateMatrixWorld(true); r.skin.skeleton.update(); const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let c = 0, bas = 9;
    for (const { o, g, L } of plan) { nm.getNormalMatrix(o.matrixWorld); for (const [a, z] of L) {
      v.fromBufferAttribute(g.attributes.position, a); q.fromBufferAttribute(g.attributes.normal, a);
      if (o.isSkinnedMesh) { const y = v.y; v.addScaledVector(q, z === HAUT ? 0.011 + 0.017 * Math.min(1, Math.max(0, (1.14 - y) / 0.14)) : z === BAS ? 0.011 - 0.007 * Math.min(1, Math.max(0, (y - 0.86) / 0.1)) : z === BRAS ? 0.004 : 0); // plus ample que la peau ; bas du blouson évasé par-dessus le pantalon
        q.multiplyScalar(0.01).add(v); o.applyBoneTransform(a, v); o.applyBoneTransform(a, q); q.sub(v); }
      v.applyMatrix4(o.matrixWorld); q.applyMatrix3(nm).normalize(); v.toArray(P, c); q.toArray(N, c); bas = Math.min(bas, v.y); c += 3;
    } }
    for (let i = 1; i < P.length; i += 3) P[i] -= bas; return [new THREE.BufferAttribute(P, 3), new THREE.BufferAttribute(N, 3)];
  };
  const I = new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1), R = new THREE.Float32BufferAttribute(rep, 4);
  const cycle = (vite) => {
    const A = Array.from({ length: PAS }, (_, i) => { pose(r, { mode: 'run', speed: vite ? 5 : 1.4, phase: i / PAS * TAU }, 50); if (!vite) { r.foreL.rotation.x = r.foreR.rotation.x = -0.28; r.spine.rotation.x = 0.03; r.head.rotation.x = 0; } return image(); });
    return A.map(([p, m], i) => { const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', p); g.setAttribute('normal', m); g.setAttribute('pos2', A[(i + 1) % PAS][0]); g.setAttribute('rep', R); return g; });
  };
  return [...cycle(false), ...cycle(true)];
}

// silhouette de loin : zones d'après la hauteur de chaque triangle
function lointain(kit) {
  const g = mergeGeometries(kit.parts.map((p) => { const q = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; })), p = g.attributes.position, rep = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, x = Math.abs(p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, av = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) > 0, z = y < 0.1 ? CUIR : y > 1.66 || (y > 1.52 && !av) ? POIL : y > 1.46 ? PEAU : x > 0.33 && y > 0.55 && y < 0.95 ? PEAU : y < 0.92 ? BAS : HAUT; for (let k = 0; k < 3; k++) rep.set([z, 1, Math.abs(p.getX(i + k)) + (av ? 0 : 9), p.getY(i + k)], (i + k) * 4); }
  g.setAttribute('pos2', p); g.setAttribute('rep', new THREE.BufferAttribute(rep, 4)); return g;
}

const dm = new THREE.Object3D(), C = new THREE.Color(), lin = (h) => C.setHex(h).toArray(), ici = (L, r) => L[Math.floor(r() * L.length)];
export class Passants {
  constructor(scene, n, kit) {
    this.n = n; this.mat = matiere(); this.scene = scene; this.lots = [];
    this.formes = [0, 1].map((k) => fige(habille(k)).map((g) => this.lot(g, true))); this.loin = kit && this.lot(lointain(kit), false);
  }
  lot(g, ombre) {
    const A = { iHaut: 4, iBas: 4, iPeau: 4, iPoil: 4, iChem: 3 }; for (const k in A) g.setAttribute(k, (A[k] = new THREE.InstancedBufferAttribute(new Float32Array(this.n * A[k]), A[k]).setUsage(THREE.DynamicDrawUsage)));
    const m = new THREE.InstancedMesh(g, this.mat, this.n); m.frustumCulled = false; m.castShadow = ombre; m.receiveShadow = true; m.count = 0; m.userData.noLod = true; this.scene.add(m); const l = { m, A, c: 0 }; this.lots.push(l); return l;
  }
  look(r) { return { k: r() < 0.5 ? 0 : 1, haut: lin(ici(HAUTS, r)), bas: lin(ici(BASC, r)), peau: lin(ici(PEAUX, r)), poil: lin(ici(POILS, r)), chem: lin(ici(CHEM, r)), style: Math.floor(r() * 4), court: r() < 0.3 ? 1 : 0, taille: 0.92 + r() * 0.12, ph: r() * TAU }; }
  begin() { for (const l of this.lots) l.c = 0; }
  add(q, cam, dt) {
    const d = q.pos.distanceTo(cam.position); if (d > LOIN) return; const o = q.look, vite = q.state === 'flee', t = ((o.ph += q.lie ? 0 : dt * (vite ? 12 : q.sp * 4.3)) / TAU % 1) * PAS, i = Math.floor(t), l = d < PRES ? this.formes[o.k][(vite ? PAS : 0) + i] : this.loin; if (!l) return;
    const c = l.c++, A = l.A; dm.position.copy(q.pos); if (q.lie) dm.position.y += 0.12; dm.rotation.set(q.lie ? -Math.PI / 2 : 0, q.yaw, 0, 'YXZ'); dm.scale.setScalar(o.taille); dm.updateMatrix(); l.m.setMatrixAt(c, dm.matrix);
    A.iHaut.setXYZW(c, ...o.haut, t - i); A.iBas.setXYZW(c, ...o.bas, o.style); A.iPeau.setXYZW(c, ...o.peau, o.court); A.iPoil.setXYZW(c, ...o.poil, 0); A.iChem.setXYZ(c, ...o.chem);
  }
  end() { for (const { m, A, c } of this.lots) { m.count = c; m.visible = c > 0; if (!c) continue; for (const a of [m.instanceMatrix, ...Object.values(A)]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; } } }
}
