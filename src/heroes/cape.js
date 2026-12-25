/* Cape simulée : grille de points accrochée aux épaules (chaîne par colonne, gravité, traînée de la vitesse),
   ouverte en ailes pendant le vol plané (Batman), flottante en vol (Superman), cape de lévitation (Doctor Strange).
   Le maillage affiché est plus fin que la simulation : courbes lisses, plis verticaux, puis contact avec le dos et les jambes. */
import * as THREE from 'three';
import { V } from '../core/util.js';
import { touche } from './body.js';

const t1 = V(), t2 = V(), t3 = V(), t4 = V(), m4 = new THREE.Matrix4(), FC = 41, FR = 27;
// poids de Catmull-Rom : n points lisses sur k points simulés
const lisse = (n, k) => Array.from({ length: n }, (_, i) => { const x = i / (n - 1) * (k - 1), j = Math.min(k - 2, Math.floor(x)), t = x - j, a = t * t, b = a * t, c = (q) => Math.min(k - 1, Math.max(0, j + q)); return [[c(-1), (-b + 2 * a - t) / 2], [c(0), (3 * b - 5 * a + 2) / 2], [c(1), (-3 * b + 4 * a + t) / 2], [c(2), (b - a) / 2]]; });
const NX = 17, NY = 19, X0 = -0.28, Y0 = -0.32, PAS = 0.035, PASY = 0.05; // relevé du dos (repère du buste)
const dosDe = (r) => (r.T.dos ??= Float32Array.from({ length: NX * NY }, (_, i) => { const p = touche(r, 'chest', ['torso', 'hips', 'shoulder', 'neck'], new THREE.Vector3(X0 + (i % NX) * PAS, Y0 + Math.floor(i / NX) * PASY, 0), new THREE.Vector3(0, 0, -1)); return p ? p.z : 0.05; }));
export class Cape {
  constructor(G, color, { w = 0.9, h = 1.25, cols = 7, rows = 9, width = 0.36, rough = 0.7, alpha = null, bump = null } = {}) {
    this.G = G; this.CW = cols; this.CH = rows; this.len = h; this.width = width;
    const geo = new THREE.PlaneGeometry(w, h, FC - 1, FR - 1); this.wc = lisse(FC, cols); this.wr = lisse(FR, rows);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide, alphaMap: alpha, alphaTest: alpha ? 0.5 : 0, bumpMap: bump, bumpScale: 1 })); // alpha : bord découpé (festons de Batman)
    this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; G.scene.add(this.mesh);
    this.P = []; this.V = []; for (let i = 0; i < cols * rows; i++) { this.P.push(V()); this.V.push(V()); }
    this.init = false;
  }
  show(on) { this.mesh.visible = on; if (on) this.init = false; }
  // chest = articulation du buste ; mode : 'normal' | 'wings' | 'fly'
  update(dt, chest, vel, yaw, mode = 'normal') {
    if (!this.mesh.visible) return;
    const { CW, CH, P } = this, Vv = this.V, seg = this.len / (CH - 1), wings = mode === 'wings', fly = mode === 'fly';
    chest.updateWorldMatrix(true, false); // parents compris : sinon le haut de la cape garde la position de l'image d'avant (8 m de retard à 250 m/s)
    const rig = chest.userData.rig, D = dosDe(rig), dos = (x, y) => { const a = Math.min(NX - 1.001, Math.max(0, (x - X0) / PAS)), b = Math.min(NY - 1.001, Math.max(0, (y - Y0) / PASY)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * NX + i; return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + NX] * (1 - u) + D[k + NX + 1] * u) * v; };
    const side = t2.set(Math.cos(yaw), 0, -Math.sin(yaw)), back = t3.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    for (let c = 0; c < CW; c++) {
      const u = c / (CW - 1) - 0.5;
      const tx = u * this.width, ty = 0.5 - 0.2 * u * u, top = t1.set(tx, ty, dos(tx, ty) - 0.016).applyMatrix4(chest.matrixWorld); // posée sur les épaules
      const sh = t4.subVectors(top, P[c]), jump = this.init && sh.lengthSq() >= 400; // saut de plus de 20 m : téléportation (portail, QG, changement de héros)
      if (!this.init || jump) { for (let r = 0; r < CH; r++) { P[r * CW + c].copy(top).y -= r * seg; Vv[r * CW + c].set(0, 0, 0); } }
      else for (let r = 1; r < CH; r++) P[r * CW + c].addScaledVector(sh, 0.9); // le tissu suit le corps (sinon il traîne à grande vitesse)
      P[c].copy(top);
      for (let r = 1; r < CH; r++) {
        const i = r * CW + c, p = P[i], v = Vv[i];
        v.y -= 9.8 * dt * (wings ? 0.1 : fly ? 0.3 : 1); if (!wings) v.addScaledVector(vel, -dt * 0.9); v.multiplyScalar(Math.exp(-3 * dt));
        if (fly) { v.x += Math.sin(this.G.t * 9 + r * 0.8 + c) * dt * 3; v.y += Math.cos(this.G.t * 7 + r) * dt * 2; }
        if (!wings) { const fk = Math.min(1, vel.length() / 40) * (r / CH); v.y += Math.sin(this.G.t * 16 - r * 1.3 + c * 0.4) * dt * 14 * fk; } // le tissu claque au vent, plus fort vers le bas
        p.addScaledVector(v, dt);
        if (wings) { const want = V().addScaledVector(side, u * 1.9 * (0.4 + r / CH)).addScaledVector(back, r * seg * 0.9).add(P[c]); want.y = P[c].y - r * 0.02; p.lerp(want, 1 - Math.exp(-14 * dt)); }
        const q = P[i - CW], d = V().subVectors(p, q), L = d.length(); if (L > seg) p.copy(q).addScaledVector(d, seg / L);
        const fl = this.G.world.floor(p.x, p.z, p.y) + 0.05; if (p.y < fl) p.y = fl;
      }
    }
    // évasement : la cape s'élargit vers le bas (largeur du haut x 2,4), dans le sens des épaules
    if (!wings) for (let r = 1; r < CH; r++) {
      let cx = 0, cy = 0, cz = 0; for (let c = 0; c < CW; c++) { const p = P[r * CW + c]; cx += p.x; cy += p.y; cz += p.z; } cx /= CW; cy /= CW; cz /= CW;
      const wide = this.width * (1 + 1.4 * r / (CH - 1)), k = 1 - Math.exp(-18 * dt);
      for (let c = 0; c < CW; c++) { const p = P[r * CW + c], u = c / (CW - 1) - 0.5, cur = (p.x - cx) * side.x + (p.z - cz) * side.z, dd = (u * wide - cur) * k; p.x += side.x * dd; p.z += side.z * dd; }
    }
    this.init = true;
    const g = this.mesh.geometry, pos = g.attributes.position, A = pos.array, nor = g.attributes.normal.array, T = this.G.t;
    for (let r = 0, k = 0; r < FR; r++) for (let c = 0; c < FC; c++, k += 3) { let x = 0, y = 0, z = 0; for (const [i, a] of this.wr[r]) for (const [j, b] of this.wc[c]) { const p = P[i * CW + j], w = a * b; x += p.x * w; y += p.y * w; z += p.z * w; } A[k] = x; A[k + 1] = y; A[k + 2] = z; }
    g.computeVertexNormals();
    // plis : froncés en haut, amples en bas ; le vent les tend (sinon l'ourlet paraît dentelé à grande vitesse)
    const vent = Math.min(1, vel.length() / 25);
    for (let r = 0, k = 0; r < FR; r++) { const t = r / (FR - 1), a = wings ? 0.012 * t : (0.005 + 0.03 * t) * (1 - vent) + 0.006 * (1 - t) * vent; for (let c = 0; c < FC; c++, k += 3) { const u = c / (FC - 1) - 0.5, d = a * (0.6 * Math.cos(u * 33 + t * 1.7 + Math.sin(T * 1.3) * 0.25) + 0.4 * Math.cos(u * 55 - t * 2.6 + 1 + Math.sin(T * 0.9 + 2) * 0.3)); A[k] += nor[k] * d; A[k + 1] += nor[k + 1] * d; A[k + 2] += nor[k + 2] * d; } }
    // contact : dos (relevé), cuisses et mollets (capsules)
    const inv = m4.copy(chest.matrixWorld).invert(), legs = []; if (!wings) for (const s of ['L', 'R']) for (const [a, b, R0] of [['thigh', 'shin', 0.112], ['shin', 'foot', 0.098]]) legs.push([V().setFromMatrixPosition(rig[a + s].matrixWorld), V().setFromMatrixPosition(rig[b + s].matrixWorld), R0 * rig.S * (1 + 0.25 * (rig.opt.colosse || 0))]);
    for (let k = 0; k < A.length; k += 3) {
      t1.set(A[k], A[k + 1], A[k + 2]).applyMatrix4(inv); let touch = false; if (Math.abs(t1.x) < 0.27 && t1.y > Y0 && t1.y < 0.56) { const z = dos(t1.x, t1.y) - (t1.y < 0.12 ? 0.026 : 0.014); if (t1.z > z && t1.z < 0.16) { t1.z = z; touch = true; } } if (touch) { t1.applyMatrix4(chest.matrixWorld); A[k] = t1.x; A[k + 1] = t1.y; A[k + 2] = t1.z; }
      for (const [a, b, R0] of legs) { t1.set(A[k], A[k + 1], A[k + 2]); t4.subVectors(b, a); const q = Math.max(0, Math.min(1, ((t1.x - a.x) * t4.x + (t1.y - a.y) * t4.y + (t1.z - a.z) * t4.z) / t4.lengthSq())); t4.multiplyScalar(q).add(a); t1.sub(t4); const l = t1.length(); if (l < R0) { t1.addScaledVector(back, R0 - l).setLength(R0).add(t4); A[k] = t1.x; A[k + 1] = t1.y; A[k + 2] = t1.z; } }
    }
    pos.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
}
