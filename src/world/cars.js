/* Voitures civiles : les .glb du pack npc avec de vraies matières (vernis, vitres teintées, optiques qui s'allument), une teinte
   par voiture, des roues qui tournent, une ombre de contact et des phares sur la chaussée. Au-delà de NEAR, silhouette légère. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { canvas } from '../core/util.js';

export const PAINT = [0xe9e9e6, 0xe9e9e6, 0xd4d6d6, 0x101114, 0x25282c, 0x8d9296, 0xa9adb0, 0x4b4f54, 0x4b4f54, 0x1c3564, 0x2a5590, 0x7a1418, 0xa81c18, 0x274a3a, 0x6b5a45, 0xb7a98f];
export const paint = (r) => PAINT[Math.floor(r * PAINT.length)];
const dm = new THREE.Object3D(), wm = new THREE.Matrix4(), rm = new THREE.Matrix4(), tc = new THREE.Color();

// peinture d'origine (une seule couleur vive par texture) ramenée au gris clair : la teinte vient ensuite de instanceColor
function neutral(tex) {
  const im = tex.image, N = Math.min(1024, im.width), c = canvas(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, N, N);
  const id = g.getImageData(0, 0, N, N), d = id.data, H = new Float32Array(36), hsv = (i) => { const r = d[i], v = d[i + 1], b = d[i + 2], M = Math.max(r, v, b), m = Math.min(r, v, b), k = M - m; return [k ? (M === r ? ((v - b) / k + 6) % 6 : M === v ? (b - r) / k + 2 : (r - v) / k + 4) * 6 : 0, M ? k / M : 0, M]; };
  let n = 0; for (let i = 0; i < d.length; i += 16) { const [h, s, v] = hsv(i); if (s > 0.35 && v > 40) { H[Math.floor(h) % 36]++; n++; } }
  if (n > d.length / 16 * 0.04) {
    const top = H.indexOf(Math.max(...H)) + 0.5, sel = [], vs = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { const [h, s, v] = hsv(i), q = Math.abs(h - top); if (s > 0.25 && Math.min(q, 36 - q) < 3.2) { sel.push(i); vs[v]++; } }
    let ref = 255, k = sel.length * 0.15; while (ref > 60 && (k -= vs[ref]) > 0) ref--;
    for (const i of sel) d[i] = d[i + 1] = d[i + 2] = Math.min(255, Math.max(d[i], d[i + 1], d[i + 2]) / ref * 235);
    g.putImageData(id, 0, 0);
  }
  const t = new THREE.CanvasTexture(c); t.flipY = tex.flipY; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 4; return t;
}
const optics = []; // matières d'optiques, allumées la nuit
export async function loadCar(file) {
  const url = new URL(`../../assets/models/npc/${file}.glb`, location.href).href, p = new GLTFLoader().loadAsync(url);
  const root = (await (window.GameLoader?.trackPromise('Modèle 3D ' + file + '.glb', p) ?? p)).scene, tinted = file.startsWith('car-'); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), fit = new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z), parts = [], wheels = new Map(), cache = new Map();
  const mat = (m) => {
    if (cache.has(m)) return cache.get(m); const n = m.name.toLowerCase(); let o;
    if (n.includes('glass')) o = new THREE.MeshStandardMaterial({ color: 0x0b0f12, roughness: 0.04, metalness: 0.75 });
    else if (n.includes('optic')) { o = new THREE.MeshStandardMaterial({ map: m.map, roughness: 0.15, metalness: 0.2, emissive: 0xffffff, emissiveMap: m.map, emissiveIntensity: 0 }); optics.push(o); }
    else if (n.includes('whee')) o = new THREE.MeshStandardMaterial({ map: m.map, roughness: 0.55, metalness: 0.35 });
    else if (n.includes('decal')) { o = m; o.polygonOffset = true; o.polygonOffsetFactor = -1; }
    else o = new THREE.MeshPhysicalMaterial({ map: tinted ? neutral(m.map) : m.map, roughness: 0.42, metalness: tinted ? 0.4 : 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
    o.userData.paint = tinted && o.isMeshPhysicalMaterial; cache.set(m, o); return o;
  };
  root.traverse((o) => {
    if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(fit.clone().multiply(o.matrixWorld)), m = mat(o.material);
    if (!/^wheel/i.test(o.name)) return void parts.push({ geo, mat: m });
    geo.computeBoundingBox(); const b = geo.boundingBox, q = b.getCenter(new THREE.Vector3()), key = (q.x > 0 ? 'd' : 'g') + (q.z > 0 ? 'v' : 'r'), w = wheels.get(key) || wheels.set(key, { p: q, r: 0, parts: [] }).get(key);
    const r = (b.max.y - b.min.y) / 2; if (r > w.r) { w.r = r; w.p = q; } w.parts.push({ geo, mat: m });
  });
  const W = [...wheels.values()], one = W[0]; if (one) for (const q of one.parts) q.geo.translate(-one.p.x, -one.p.y, -one.p.z); // une seule roue, posée quatre fois
  const s = box.getSize(new THREE.Vector3()); return { parts, wheel: one && { r: one.r, side: Math.sign(one.p.x), parts: one.parts, at: W.map((w) => w.p) }, len: s.z, w: s.x, h: s.y };
}
/* silhouette lointaine : caisse et pavillon trapézoïdaux, bas de caisse sombre (~30 triangles) */
function shape() {
  const P = [], C = [], hull = (z0, z1, w, y0, z2, z3, w2, y1, lo, hi) => { const a = [[-w, y0, z0], [w, y0, z0], [w, y0, z1], [-w, y0, z1]], b = [[-w2, y1, z2], [w2, y1, z2], [w2, y1, z3], [-w2, y1, z3]]; const q = (p, r, s, t, c) => { for (const v of [p, r, s, p, s, t]) { P.push(...v); C.push(c, c, c); } }; for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; q(a[k], a[i], b[i], b[k], lo); } q(b[3], b[2], b[1], b[0], hi); };
  hull(-2.15, 2.1, 0.86, 0.12, -2.2, 2.2, 0.9, 0.5, 0.05, 0.05); hull(-2.2, 2.2, 0.9, 0.42, -2.1, 1.95, 0.84, 0.92, 1, 1); hull(-1.75, 1.05, 0.8, 0.9, -1.25, 0.35, 0.62, 1.42, 0.03, 0.9);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
const blob = (w, h, fn) => { const c = canvas(w, h); fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.userData.noLod = true; return t; };

export class CarDraw {
  constructor(scene, nKit, nFar) {
    this.scene = scene; this.kits = []; this.nKit = nKit;
    const inst = (g, m, n) => { const I = new THREE.InstancedMesh(g, m, n); I.frustumCulled = false; I.count = 0; I.userData.noLod = true; scene.add(I); return I; };
    this.inst = inst; const far = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 });
    this.far = inst(shape(), far, nFar); this.farMove = inst(this.far.geometry, far, 60);
    const flat = (w, d, z) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, 0.03, z), off = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
    this.shade = inst(flat(2.9, 5.6, 0), new THREE.MeshBasicMaterial({ ...off, color: 0, map: blob(64, 128, (g, w, h) => { g.filter = 'blur(9px)'; g.fillStyle = 'rgba(0,0,0,.95)'; g.fillRect(15, 17, w - 30, h - 34); }) }), 110); this.shade.renderOrder = 2;
    this.beamM = new THREE.MeshBasicMaterial({ ...off, blending: THREE.AdditiveBlending, color: 0xffe6bd, opacity: 0, map: blob(128, 256, (g, w, h) => { for (const x of [42, 86]) { const r = g.createRadialGradient(x, h - 20, 4, x, h - 110, 118); r.addColorStop(0, 'rgba(255,255,255,.5)'); r.addColorStop(0.4, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.globalCompositeOperation = 'lighter'; g.fillStyle = r; g.beginPath(); g.moveTo(x - 7, h); g.lineTo(x + 7, h); g.lineTo(x + 46, 0); g.lineTo(x - 46, 0); g.fill(); } }) });
    const bg = flat(7, 15, 9.4); bg.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = 1 - v; }); this.beam = inst(bg, this.beamM, 60); this.beam.renderOrder = 3; // le bas de la texture touche le pare-chocs
    this.tailM = this.beamM.clone(); this.tailM.color.set(0xff2a14); this.tail = inst(flat(3, 3.4, -3.2), this.tailM, 60); this.tailM.map = blob(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); this.tail.renderOrder = 3;
  }
  add(kit) { const mk = (p, n) => { const I = this.inst(p.geo, p.mat, n); if (p.mat.userData.paint) I.setColorAt(0, tc.set(0xffffff)); return I; }; this.kits.push({ ...kit, n: 0, body: kit.parts.map((p) => mk(p, this.nKit)), wheels: kit.wheel ? kit.wheel.parts.map((p) => mk(p, this.nKit * 4)) : [] }); }
  begin() { for (const k of this.kits) k.n = 0; this.ns = this.nb = this.nm = 0; }
  // c : { pos, yaw, pitch, roll, kit, col, spin } ; on = phares allumés, brake = feux stop
  car(c, on, brake) {
    const k = this.kits[c.kit]; if (!k || k.n >= this.nKit) return; const i = k.n++;
    dm.position.copy(c.pos); dm.rotation.set(c.pitch || 0, c.yaw, c.roll || 0, 'YXZ'); dm.scale.set(1, 1, 1); dm.updateMatrix(); tc.set(c.wreck ? 0x15120f : c.col);
    for (const I of k.body) { I.setMatrixAt(i, dm.matrix); if (I.instanceColor) I.setColorAt(i, tc); }
    if (k.wheel) k.wheel.at.forEach((p, w) => { wm.makeTranslation(p.x, p.y, p.z).multiply(rm.makeRotationX(c.spinW || 0)); if (Math.sign(p.x) !== k.wheel.side) wm.multiply(rm.makeRotationY(Math.PI)); wm.premultiply(dm.matrix); for (const I of k.wheels) { I.setMatrixAt(i * 4 + w, wm); if (I.instanceColor) I.setColorAt(i * 4 + w, tc); } });
    if (c.pos.y > 0.6 || Math.abs(c.roll || 0) > 0.3) return;
    if (this.ns < 110) this.shade.setMatrixAt(this.ns++, dm.matrix);
    if (on && this.nb < 60) { this.beam.setMatrixAt(this.nb, dm.matrix); this.tail.setMatrixAt(this.nb, dm.matrix); this.tail.setColorAt(this.nb++, tc.setScalar(brake ? 1 : 0.35)); }
  }
  mover(c) { if (this.nm >= 60) return; dm.position.copy(c.pos); dm.rotation.set(c.pitch || 0, c.yaw, c.roll || 0, 'YXZ'); dm.updateMatrix(); this.farMove.setMatrixAt(this.nm, dm.matrix); this.farMove.setColorAt(this.nm++, tc.set(c.kit > 9 && c.kit < 12 ? 0xe0a010 : c.col)); }
  parked(list) { let n = 0; for (const p of list) { if (n >= this.far.instanceMatrix.count) break; this.far.setMatrixAt(n, p.m); this.far.setColorAt(n++, tc.set(p.col)); } this.commit(this.far, n); }
  commit(I, n) { I.count = n; I.instanceMatrix.needsUpdate = true; if (I.instanceColor) I.instanceColor.needsUpdate = true; }
  end(night) {
    for (const k of this.kits) { for (const I of k.body) this.commit(I, k.n); for (const I of k.wheels) this.commit(I, k.n * 4); }
    this.commit(this.shade, this.ns); this.commit(this.beam, this.nb); this.commit(this.tail, this.nb); this.commit(this.farMove, this.nm);
    this.beamM.opacity = night * 0.75; this.tailM.opacity = night * 0.8; for (const m of optics) m.emissiveIntensity = night * 1.1;
  }
}
