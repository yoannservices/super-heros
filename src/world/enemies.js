/* Ennemis : malfaiteurs (poing, batte, arme), drones volants, robots de combat, robot géant (boss).
   Chacun est une cible du combat : center(), hurt(), web() (collé), stun() (assommé). IA simple : approche, tir, mêlée,
   projection physique quand on les frappe, mise à terre puis arrestation (ou explosion pour les machines). */
import * as THREE from 'three';
import { makeBody, mats, pose, paintTex, moule, anneau, bande, bloc, pose3, sst, eyeTex, OEIL, TETE } from '../heroes/body.js';
import { missile } from '../fx/objets.js';
import { Tail } from '../fx/flight.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, canvas, clamp, damp, dampA, glowSprite } from '../core/util.js';

const t1 = V(), t2 = V(), t3 = V();
const COCOON_G = new THREE.LatheGeometry([[0.1, -0.93], [0.17, -0.9], [0.185, -0.7], [0.2, -0.5], [0.26, -0.25], [0.33, 0], [0.32, 0.2], [0.35, 0.4], [0.34, 0.5], [0.25, 0.58], [0.12, 0.63], [0.08, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 30).scale(1, 1, 0.8);
const cocoonM = () => { // l'opacité du dessin va de brin en brin : le seuil baisse, de nouveaux brins apparaissent
  const T = keep('cocon', () => { const faire = (relief) => { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = relief ? '#303030' : 'rgba(236,239,244,.12)'; g.fillRect(0, 0, 512, 512); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) { const a = 1 - i / 260, y = R() * 512, d = (R() - 0.5) * 330, k = 200 + R() * 55 | 0; g.strokeStyle = relief ? `rgb(${k},${k},${k})` : `rgba(${k},${k},${k + 4 > 255 ? 255 : k + 4},${1 - a * 0.85})`; g.lineWidth = 2 + R() * 5; for (const o of [-512, 0, 512]) { g.beginPath(); g.moveTo(-10, y + o); g.bezierCurveTo(170, y + o + d, 340, y + o - d, 522, y + o); g.stroke(); } } const t = new THREE.CanvasTexture(c); if (!relief) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }; return { map: faire(false), bumpMap: faire(true) }; });
  return new THREE.MeshStandardMaterial({ color: 0xf4f6fa, ...T, bumpScale: 4, roughness: 0.75, alphaTest: 0.9, side: THREE.DoubleSide });
};
// toiles sur drone, robot et géant : hauteur, demi-largeur, demi-profondeur, avancée, pente (mesurées sur les modèles, taille 1)
const LIENS = { corps: [[0.42, 0.22, 0.13, -0.03, 0.05], [0.8, 0.26, 0.15, 0.03, -0.05], [1.14, 0.23, 0.22, 0, 0.06], [1.36, 0.31, 0.26, 0.015, -0.05]], vol: [[-0.08, 0.48, 0.6, 0, 0.05], [0.07, 0.46, 0.58, 0, -0.06]] };
const TYPES = {
  thug: { hp: 60, r: 0.5, speed: 5, range: 1.8, dmg: 7, cd: 1.1 },
  gunman: { hp: 50, r: 0.5, speed: 4.5, range: 22, dmg: 3, cd: 1.6, gun: true },
  drone: { hp: 45, r: 0.8, speed: 12, range: 30, dmg: 2.5, cd: 1.7, fly: true, machine: true },
  robot: { hp: 180, r: 1.0, speed: 3.5, range: 26, dmg: 6, cd: 2, machine: true, big: 1.6 },
  boss: { hp: 1400, r: 4, speed: 3, range: 60, dmg: 16, cd: 2.2, machine: true, big: 6.5 },
};

// formes et matières gardées d'un ennemi à l'autre : une apparition ne reconstruit rien
const KEEP = {}, keep = (k, f) => (KEEP[k] ??= f()), hexa = (c) => '#' + c.toString(16).padStart(6, '0');
const plate = (r, key, bone, zones, m, k, e, o = {}) => { if (KEEP[key]) { const x = new THREE.Mesh(KEEP[key], m); x.castShadow = x.receiveShadow = true; r[bone].add(x); return x; } const x = moule(r, bone, zones, m, k, e, { lite: true, ...o }); KEEP[key] = x.geometry; return x; };
const ring = (r, key, bone, zones, m, b) => { if (KEEP[key]) { const x = new THREE.Mesh(KEEP[key], m); r[bone].add(x); return; } const n = r[bone].children.length; anneau(r, bone, zones, m, b, { seg: 28 }); KEEP[key] = r[bone].children[n].geometry; };
const grain = (g, W, H, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.6})`; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1 + Math.random() * 3); } };
const plis = (g, W, H, n, bump) => { for (let i = 0; i < n; i++) { const x = Math.random() * W, y = Math.random() * H, l = 20 + Math.random() * 50; g.strokeStyle = bump ? (i % 2 ? '#a8a8a8' : '#585858') : `rgba(0,0,0,${0.08 + Math.random() * 0.12})`; g.lineWidth = 2 + Math.random() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + 8 - Math.random() * 16, x + l, y + 4); g.stroke(); } };
const tissu = (T, r = 0.82) => new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.map, bumpMap: T.bump, bumpScale: 2, roughness: r });
function tenue(i) { // blouson zippé à poches, manches et jean à coutures : quatre couleurs
  return keep('tenue' + i, () => {
    const c = [0x353b4a, 0x5a3230, 0x3a4a36, 0x4a4640][i], seam = (g, bump) => { g.strokeStyle = bump ? '#404040' : 'rgba(0,0,0,.45)'; g.lineWidth = 2; };
    const torse = paintTex(512, 256, (g, W, H, bump) => {
      if (!bump) { g.fillStyle = hexa(c); g.fillRect(0, 0, W, H); } grain(g, W, H, 5000, 0.05); plis(g, W, H, 34, bump); seam(g, bump);
      for (const x of [0.25, 0.75]) { g.beginPath(); g.moveTo(x * W, 0); g.lineTo(x * W, H); g.stroke(); } g.beginPath(); g.moveTo(0, H * 0.2); g.lineTo(W * 0.46, H * 0.2); g.moveTo(W * 0.54, H * 0.2); g.lineTo(W, H * 0.2); g.stroke();
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(W * (0.5 + s * 0.06), H * 0.88); g.lineTo(W * (0.5 + s * 0.12), H * 0.62); g.stroke(); }
      g.fillStyle = bump ? '#b0b0b0' : 'rgba(0,0,0,.5)'; g.fillRect(W * 0.492, 0, W * 0.016, H); g.fillStyle = bump ? '#e0e0e0' : '#a8a9ab'; for (let y = 0; y < H; y += 5) g.fillRect(W * 0.496, y, W * 0.008, 2.5);
      g.fillStyle = bump ? '#a0a0a0' : 'rgba(0,0,0,.28)'; g.fillRect(0, H * 0.94, W, H * 0.06);
    }), manche = paintTex(256, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = hexa(c); g.fillRect(0, 0, W, H); } grain(g, W, H, 2500, 0.05); plis(g, W, H, 26, bump); g.fillStyle = bump ? '#a0a0a0' : 'rgba(0,0,0,.28)'; g.fillRect(0, H * 0.93, W, H * 0.07); });
    return { torse: tissu(torse), manche: tissu(manche) };
  });
}
const jean = () => keep('jean', () => tissu(paintTex(256, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#2c3442'; g.fillRect(0, 0, W, H); const G = g.createRadialGradient(6, H * 0.45, 4, 6, H * 0.45, 90); G.addColorStop(0, 'rgba(150,165,190,.35)'); G.addColorStop(1, 'rgba(150,165,190,0)'); g.fillStyle = G; g.fillRect(0, 0, W, H); } grain(g, W, H, 4000, 0.07); plis(g, W, H, 20, bump); g.strokeStyle = bump ? '#c0c0c0' : 'rgba(190,150,90,.55)'; g.setLineDash([4, 3]); g.lineWidth = 1.4; for (const x of [0.24, 0.26, 0.74, 0.76]) { g.beginPath(); g.moveTo(x * W, 0); g.lineTo(x * W, H); g.stroke(); } })));
const armeG = () => keep('arme', () => { // pistolet-mitrailleur compact : canon vers -y (doigts), poignée vers -x
  const L = [], b = (w, h, d, x, y, rz = 0) => { const g = bloc(w, h, d, 0.25); g.rotateZ(rz); g.translate(x, y, 0); L.push(g); }, c = (r, h, x, y) => { const g = new THREE.CylinderGeometry(r, r, h, 14).toNonIndexed(); g.translate(x, y, 0); L.push(g); };
  b(0.046, 0.25, 0.032, 0.035, -0.075); b(0.1, 0.036, 0.028, -0.03, -0.012, 0.18); b(0.09, 0.026, 0.02, -0.02, -0.11, -0.1); b(0.012, 0.16, 0.012, 0.062, -0.07); b(0.02, 0.012, 0.01, 0.075, -0.15); b(0.04, 0.03, 0.03, 0.035, 0.06); c(0.009, 0.09, 0.04, -0.235); c(0.013, 0.03, 0.04, -0.27);
  return mergeGeometries(L.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
});
const batteG = () => keep('batte', () => new THREE.LatheGeometry([[0, 0.17], [0.022, 0.168], [0.024, 0.155], [0.0155, 0.14], [0.0145, 0], [0.016, -0.14], [0.026, -0.36], [0.034, -0.52], [0.033, -0.6], [0.022, -0.632], [0, -0.64]].map(([x, y]) => new THREE.Vector2(x, y)), 18));
const TEINTS = [0xd2a07e, 0x8a5a3c, 0xe8c0a0], IRIS = ['#5a3a22', '#3d2a1c', '#5b7d92'];
function thugModel(gun) {
  const { torse, manche } = tenue(Math.floor(Math.random() * 4)), i = Math.floor(Math.random() * 3), skin = keep('peau' + i, () => mats.skin(TEINTS[i])), jeans = jean(), noir = keep('noir', () => tissu(paintTex(128, 128, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#17181b'; g.fillRect(0, 0, W, H); } g.fillStyle = bump ? '#c0c0c0' : 'rgba(255,255,255,.07)'; for (let x = 0; x < W; x += 4) g.fillRect(x, 0, 2, H); }, [6, 4]), 0.95)), cuir = keep('cuir', () => mats.suit(0x1a1a1c, { r: 0.6 }));
  const zone = { torso: torse, shoulder: manche, arm: manche, fore: manche, hips: jeans, thigh: jeans, shin: jeans, foot: cuir, hand: cuir, head: noir, neck: noir, jaw: noir, yeux: skin };
  const r = makeBody((z) => zone[z], { lite: true, masque: 0.001, mince: i * 0.25 }), eye = keep('oeil' + i, () => new THREE.MeshStandardMaterial({ map: eyeTex(IRIS[i]), roughness: 0.2 })), eg = keep('oeilG', () => new THREE.SphereGeometry(OEIL * 0.985, 14, 10));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(eg, eye); e.position.copy(r.eye(s)); r.head.add(e); }
  ring(r, 'col' + i, 'chest', ['torso', 'neck'], manche, [[0.47, -0.004], [0.475, 0.012], [0.5, 0.018], [0.53, 0.016], [0.535, 0.006], [0.52, -0.004]]); ring(r, 'ceinture' + i, 'hips', ['hips', 'torso'], cuir, bande(0.085, 0.032, 0.007));
  for (const s of ['L', 'R']) ring(r, 'poignet' + s + i, 'fore' + s, ['fore'], manche, [[-0.255, -0.004], [-0.255, 0.008], [-0.225, 0.011], [-0.215, 0.003], [-0.215, -0.004]]);
  const a = new THREE.Mesh(gun ? armeG() : batteG(), gun ? keep('acier', () => mats.metal(0x2a2c30, { r: 0.45 })) : keep('bois', () => { const T = paintTex(128, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#9a6a3a'; g.fillRect(0, 0, W, H); } for (let k = 0; k < 40; k++) { g.strokeStyle = bump ? '#707070' : 'rgba(70,40,15,.3)'; g.beginPath(); const x = Math.random() * W; g.moveTo(x, 0); g.bezierCurveTo(x + 8, H / 3, x - 8, H * 0.66, x + 4, H); g.stroke(); } g.fillStyle = bump ? '#909090' : '#26262a'; g.fillRect(0, H * 0.72, W, H * 0.28); }); return mats.suit(0xffffff, { map: T.map, bump: T.bump, r: 0.5, cc: 0.4 }); }));
  a.castShadow = true; a.position.set(0, -0.086, -0.03); if (!gun) a.rotation.z = Math.PI / 2 - 0.35; r.handR.add(a); return r;
}
function droneModel() {
  const g = new THREE.Group(), body = keep('drone', () => mats.metal(0x3a3f46, { r: 0.35, cc: 0.5 })), noir = keep('ossature', () => mats.metal(0x1d2024, { r: 0.5, cc: 0.2 })), red = mats.glow(0xff3020, 3), F = keep('droneG', () => {
    const net = (q) => { q = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }, A = [], B = [], P4 = [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]];
    A.push(new THREE.LatheGeometry([[0, 0.24], [0.2, 0.22], [0.36, 0.13], [0.45, 0.02], [0.44, -0.04], [0.32, -0.15], [0.14, -0.21], [0, -0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 32).scale(1, 1, 1.25), bloc(0.3, 0.05, 0.42).translate(0, 0.235, -0.05));
    for (const [x, z] of P4) { A.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x * 0.35, 0.02, z * 0.4), new THREE.Vector3(x * 0.7, 0.09, z * 0.72), new THREE.Vector3(x, 0.03, z)]), 12, 0.045, 10)); B.push(new THREE.CylinderGeometry(0.075, 0.09, 0.13, 18).translate(x, 0.05, z), new THREE.TorusGeometry(0.47, 0.022, 8, 32).rotateX(Math.PI / 2).translate(x, 0.09, z), bloc(0.94, 0.012, 0.018).translate(x, 0.075, z)); }
    for (const s of [-1, 1]) B.push(new THREE.CylinderGeometry(0.028, 0.034, 0.5, 14).rotateX(Math.PI / 2).translate(s * 0.13, -0.24, 0.35), new THREE.CylinderGeometry(0.045, 0.045, 0.1, 14).rotateX(Math.PI / 2).translate(s * 0.13, -0.24, 0.55), bloc(0.02, 0.3, 0.02).translate(s * 0.25, -0.3, -0.15), bloc(0.02, 0.02, 0.5).translate(s * 0.25, -0.45, -0.1));
    B.push(new THREE.TorusGeometry(0.135, 0.03, 10, 28).translate(0, -0.02, 0.52), new THREE.SphereGeometry(0.15, 20, 12).translate(0, -0.03, 0.42)); return [mergeGeometries(A.map(net)), mergeGeometries(B.map(net))];
  });
  g.add(new THREE.Mesh(F[0], body), new THREE.Mesh(F[1], noir));
  const eye = new THREE.Mesh(keep('droneO', () => new THREE.SphereGeometry(0.1, 16, 12)), red); eye.position.set(0, -0.02, 0.51); g.add(eye); const rotors = [], pale = keep('pales', () => { const c = canvas(128, 128), q = c.getContext('2d'); q.translate(64, 64); for (let i = 0; i < 3; i++) { q.rotate(Math.PI * 2 / 3); const G = q.createConicGradient(0, 0, 0); G.addColorStop(0, 'rgba(255,255,255,.75)'); G.addColorStop(0.2, 'rgba(255,255,255,.1)'); G.addColorStop(0.21, 'rgba(255,255,255,0)'); q.fillStyle = G; q.beginPath(); q.arc(0, 0, 62, 0, 7); q.fill(); } return new THREE.MeshBasicMaterial({ color: 0x9fb0c2, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }); });
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { const ro = new THREE.Mesh(keep('droneR', () => new THREE.CircleGeometry(0.45, 28).rotateX(-Math.PI / 2)), pale); ro.position.set(x, 0.13, z); g.add(ro); rotors.push(ro); }
  g.traverse((m) => { if (m.isMesh && m.material !== pale) m.castShadow = true; });
  return { root: g, rotors, eye };
}
// robot de combat : ossature sombre, blindage moulé, visière, réacteur, vérins ; le géant a la version fine du corps
function robotModel(scale) {
  const big = scale > 3, lite = !big, blind = keep('blindage', () => { const T = paintTex(512, 512, (g, W, H, bump) => {
    if (!bump) { g.fillStyle = '#7d8590'; g.fillRect(0, 0, W, H); } grain(g, W, H, 6000, 0.04); let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const cut = (x, y, w, h) => { if (w > 90 && h > 90 && R() < 0.85) { const k = 0.35 + R() * 0.3; if (w > h) { cut(x, y, w * k, h); cut(x + w * k, y, w * (1 - k), h); } else { cut(x, y, w, h * k); cut(x, y + h * k, w, h * (1 - k)); } return; } if (!bump) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.09})`; g.fillRect(x, y, w, h); } g.strokeStyle = bump ? '#202020' : 'rgba(20,24,30,.8)'; g.lineWidth = 3; g.strokeRect(x, y, w, h); g.fillStyle = bump ? '#d8d8d8' : 'rgba(35,40,46,.8)'; for (const [a, b] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) { g.beginPath(); g.arc(x + a, y + b, 2.6, 0, 7); g.fill(); } }; cut(0, 0, W, H);
    if (!bump) for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(225,230,235,${R() * 0.35})`; g.lineWidth = 0.6 + R(); const x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 50, y + (R() - 0.5) * 20); g.stroke(); }
  }); return mats.metal(0xffffff, { map: T.map, bump: T.bump, r: 0.42, cc: 0.3, bumpScale: 2.5 }); }), os = keep('ossature', () => mats.metal(0x1d2024, { r: 0.5, cc: 0.2 })), orange = keep('orange', () => mats.suit(0xc8641e, { r: 0.45, cc: 0.5 })), eyeM = mats.glow(0xff4020, 4), chrome = keep('chrome', () => mats.metal(0xc4c9d0, { r: 0.15 }));
  const r = makeBody(() => os, { colosse: 0.75, scale, lite, masque: 1, heaume: 1 }), K = big ? 'g' : 'p', P = (k, b, z, m, f, e, o = {}) => plate(r, K + k, b, z, m, f, e, { lite, ...o });
  P('tete', 'head', TETE, blind, (p) => sst(-0.045, -0.035, p.y - Math.max(0, p.z) * 0.1) * (1 - sst(0.02, 0.028, p.y) * sst(0.088, 0.08, p.y) * sst(0.02, 0.035, p.z)), 0.012);
  P('machoire', 'head', TETE, orange, (p) => sst(-0.05, -0.058, p.y) * sst(0.02, 0.035, p.z), 0.014);
  const vis = P('visiere', 'head', TETE, eyeM, (p) => sst(0.036, 0.041, p.y) * sst(0.071, 0.066, p.y) * sst(0.03, 0.04, p.z), 0.004); vis.castShadow = false;
  P('plastron', 'chest', ['torso'], blind, (p) => sst(0.2, 0.215, p.y - Math.abs(p.x) * 0.25) * sst(0.47, 0.455, p.y) * (p.z > 0 ? sst(0.004, 0.012, Math.abs(p.x)) : 1), 0.026);
  P('ventre', 'chest', ['torso'], orange, (p) => sst(0.075, 0.085, p.y) * sst(0.165, 0.155, p.y - Math.abs(p.x) * 0.2) * sst(0.02, 0.04, p.z), 0.014);
  P('bassin', 'hips', ['hips'], blind, (p) => sst(0.085, 0.07, p.y) * sst(-0.06, -0.04, p.y + Math.abs(p.x) * 0.3), 0.018);
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1, on = { side: s };
    P('epaule' + side, 'delt' + side, ['shoulder'], blind, (p) => sst(-0.1, -0.08, p.y - Math.abs(p.z) * 0.2), 0.034, on); P('liseré' + side, 'delt' + side, ['shoulder'], orange, (p) => sst(-0.112, -0.106, p.y - Math.abs(p.z) * 0.2) * sst(-0.084, -0.09, p.y - Math.abs(p.z) * 0.2), 0.03, on);
    P('bras' + side, 'arm' + side, ['arm'], blind, (p) => sst(-0.23, -0.215, p.y) * sst(-0.14, -0.155, p.y), 0.014, on);
    P('avant' + side, 'fore' + side, ['fore'], blind, (p) => sst(-0.045, -0.06, p.y) * sst(-0.25, -0.235, p.y), 0.024, on);
    P('cuisse' + side, 'thigh' + side, ['thigh'], blind, (p) => sst(-0.09, -0.11, p.y) * sst(-0.35, -0.33, p.y) * Math.max(sst(-0.01, 0.01, p.z), sst(0, 0.03, p.x * s)), 0.022, on);
    P('genou' + side, 'shin' + side, ['shin', 'thigh'], orange, (p) => sst(-0.075, -0.06, p.y) * sst(0.055, 0.04, p.y) * sst(0, 0.012, p.z), 0.022, on);
    P('tibia' + side, 'shin' + side, ['shin'], blind, (p) => sst(-0.09, -0.105, p.y) * sst(-0.38, -0.36, p.y), 0.02, on);
    for (const [b, h] of [['shin', 0.3], ['fore', 0.18]]) { const v = new THREE.Mesh(keep('verin' + b, () => mergeGeometries([new THREE.CylinderGeometry(0.008, 0.008, h, 10), new THREE.CylinderGeometry(0.014, 0.014, h * 0.55, 10).translate(0, h * 0.2, 0)])), chrome); v.position.set(0, -h / 2 - 0.05, b === 'shin' ? -0.1 : -0.062); r[b + side].add(v); }
  }
  const core = new THREE.Mesh(keep('coeur', () => new THREE.CircleGeometry(0.045, 24)), eyeM); pose3(r, 'chest', ['torso'], core, 0, 0.33, 0.034); core.add(new THREE.Mesh(keep('coeurA', () => new THREE.TorusGeometry(0.052, 0.01, 10, 28)), os));
  const dos = new THREE.Mesh(keep('dos', () => { const L = [bloc(0.2, 0.2, 0.09)]; for (const s of [-1, 1]) L.push(new THREE.CylinderGeometry(0.03, 0.038, 0.24, 16).toNonIndexed().translate(s * 0.13, -0.01, 0.01)); return mergeGeometries(L.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; })); }), blind); dos.castShadow = true; pose3(r, 'chest', ['torso'], dos, 0, 0.3, 0.05, { back: true, tilt: 0 });
  return r;
}

export class Enemy {
  constructor(G, type, p) {
    this.G = G; this.type = type; this.d = TYPES[type]; this.hp = this.maxHp = this.d.hp; this.radius = this.d.r * (this.d.big || 1) * 0.8; this.pos = p.clone(); this.vel = V(); this.yaw = 0;
    this.state = 'idle'; this.cd = 1 + Math.random(); this.stunT = 0; this.webT = 0; this.t = 0; this.armed = !!this.d.gun || type === 'robot' || type === 'boss'; this.phase = 0;
    if (type === 'drone') { const m = droneModel(); this.root = m.root; this.rotors = m.rotors; this.pos.y += 10 + Math.random() * 8; }
    else if (type === 'robot' || type === 'boss') { this.rig = robotModel(this.d.big); this.root = this.rig.root; }
    else { this.rig = thugModel(this.d.gun); this.root = this.rig.root; }
    G.scene.add(this.root); this.ps = { mode: 'idle', speed: 0, phase: 0 };
    this.aware = !!this.d.machine; this.yaw = Math.random() * Math.PI * 2; this.webLayers = 0; // malfaiteurs : pas encore alertés (discrétion)
    if (type === 'boss') { this.bar = true; }
  }
  center(o) { return o.copy(this.pos).setY(this.pos.y + (this.d.fly ? 0 : 1.1 * (this.d.big || 1))); }
  web(d) { if (this.d.machine && this.type !== 'drone') d *= 0.4; this.webT = Math.max(this.webT, d); this.aware = true; if (this.type === 'drone') { this.state = 'fall'; } }
  /* toile de Spider-Man, par couches : 1-2 ralenti, 3 immobilisé, 5 emballé (neutralisé). dir = sens du tir :
     un ennemi tout près d'un mur (dans ce sens) ou sous un plafond y reste collé. */
  webHit(n, dir) {
    if (this.dead && !this.cocoonM) return;
    if (this.d.big || this.type === 'robot') return this.web(3 * n); // trop lourd : juste ralenti
    if (this.type === 'drone') return this.web(6);
    this.aware = true; this.webLayers = Math.min(5, (this.webLayers || 0) + n); this.webT = Math.max(this.webT, 2 + this.webLayers * 2.5);
    const G = this.G, c = this.center(t2);
    if (!this.pin && dir && this.webLayers >= 2) {
      const h = G.world.col.ray(c, t3.set(dir.x, 0, dir.z).normalize(), 3.5, false);
      if (h && Math.abs(h.ny) < 0.5) { this.pin = { kind: 'wall', n: V(h.nx, 0, h.nz), at: V(h.x, h.y, h.z) }; this.pos.set(h.x + h.nx * 0.45, Math.max(this.pos.y, h.y - 1.1), h.z + h.nz * 0.45); }
      else { const top = G.world.col.ceil(this.pos.x, this.pos.z, this.pos.y + 2, 0.3); if (top - this.pos.y < 6) { this.pin = { kind: 'ceil', y: top }; this.pos.y = top - 1.9; } }
      if (this.pin) { G.audio.play('webhit'); this.webLayers = 5; }
    }
    if (this.webLayers >= 3) this.state = 'webbed';
    if (this.webLayers >= 5 && !this.dead) { this.hp = 0; this.die('web'); }
    this.cocoon();
  }
  cocoon() { // cocon blanc qui s'épaissit à chaque couche
    if (!this.rig) return;
    if (!this.cocoonM) { this.cocoonM = new THREE.Mesh(COCOON_G, cocoonM()); this.cocoonM.castShadow = true; this.cocoonM.position.y = 0.95; this.root.add(this.cocoonM); }
    const k = (this.webLayers || 0) / 5; this.cocoonM.visible = true; this.cocoonM.material.alphaTest = 0.95 - k * 0.87; this.cocoonM.scale.set(0.92 + k * 0.12, 1, 0.92 + k * 0.12);
  }
  // déséquilibré par une toile aux jambes : il tombe
  trip(dir) { if (this.d.big || this.d.fly || this.dead) return; this.aware = true; this.vel.add(t1.set(dir.x * 3, 3, dir.z * 3)); this.state = 'knock'; this.knockT = -0.6; this.stunT = Math.max(this.stunT, 2); }
  // neutralisé en silence : pendu la tête en bas à un fil (perch = point d'attache)
  hang(perch) {
    const G = this.G, fl = G.world.floor(this.pos.x, this.pos.z, this.pos.y + 0.5);
    this.pin = { kind: 'hang', at: perch.clone() }; this.pos.y = Math.min(fl + 4.5, perch.y - 1.5); this.webLayers = 5; this.cocoon(); this.hp = 0; this.die('stealth');
  }
  stun(d) { this.stunT = Math.max(this.stunT, d); }
  hurt(dmg, push, src, kind, at) {
    if (this.dead) return; this.hp -= dmg; this.hurtT = 0.15; this.aware = true;
    if (push && !this.d.big) { this.vel.add(t1.copy(push).multiplyScalar(this.d.machine ? 0.6 : 1)); if (push.lengthSq() > 30) { this.state = 'knock'; this.knockT = 0; } }
    if (push && this.d.big) this.vel.addScaledVector(push, 0.08);
    if (this.d.machine) this.G.fx.sparks(at || this.center(t2), 6, [1, 0.8, 0.4], 6, 0.3, 0.2);
    if (this.hp <= 0) this.die(src);
  }
  die(src) {
    this.dead = true; this.deadT = 0; const G = this.G;
    if (this.d.machine) { G.fx.explosion(this.center(t1), this.type === 'boss' ? 3 : this.type === 'robot' ? 1.3 : 0.8); G.audio.play('boom', this.type === 'boss' ? 1 : 0.6); G.rig.shake(this.type === 'boss' ? 1.5 : 0.4); this.root.visible = this.type !== 'drone'; }
    else { this.state = 'down'; G.audio.play('punch'); }
    this.onDie?.(this, src);
  }
  dispose() { for (const r of this.roq || []) this.G.scene.remove(r.m); this.G.scene.remove(this.root); this.G.combat.remove(this); }
  update(dt) {
    const G = this.G, h = G.hero; if (!h) return; this.t += dt; if (this.roq?.length) this.roquettes(dt);
    if (this.pin) this.pinned(dt);
    if (this.dead) {
      this.deadT += dt;
      if (this.rig && !this.pin) { this.ps.mode = 'land'; pose(this.rig, this.ps, dt); this.root.rotation.x = damp(this.root.rotation.x, -Math.PI / 2, 6, dt); }
      if (this.deadT > (this.pin ? 30 : 12)) { this.gone = true; this.dispose(); } return;
    }
    this.cd -= dt; this.stunT -= dt; this.webT -= dt; this.hurtT = (this.hurtT || 0) - dt;
    if (this.webT <= 0 && this.webLayers) { this.webLayers = 0; if (this.cocoonM) this.cocoonM.visible = false; if (this.state === 'webbed') this.state = 'chase'; } // il se libère
    const to = t1.subVectors(h.pos, this.pos), dist = to.length();
    // vigilance : il ne voit que devant lui et ne lève pas la tête ; à l'alerte, ses voisins aussi
    if (!this.aware) {
      const hd = Math.hypot(to.x, to.z), see = dist < 5 || (dist < 30 && (to.x * Math.sin(this.yaw) + to.z * Math.cos(this.yaw)) / (hd || 1) > 0.3 && to.y < Math.max(5, hd * 0.6)); // ne lève pas la tête au-dessus de ~30°
      if (see) this.alert();
      else { // il fait les cent pas
        this.yaw += Math.sin(this.t * 0.4 + this.pos.x) * dt * 0.6; this.vel.set(0, 0, 0); this.pos.y = G.world.floor(this.pos.x, this.pos.z, this.pos.y + 0.6);
        if (this.rig) { this.phase += dt * 2; Object.assign(this.ps, { mode: 'idle', speed: 0, phase: this.phase, aimR: 0, punch: 0 }); pose(this.rig, this.ps, dt); this.root.rotation.set(0, this.yaw, 0); }
        this.root.position.copy(this.pos); return;
      }
    }
    const disabled = this.stunT > 0 || this.webT > 0 || this.state === 'knock';
    // déplacement
    if (this.d.fly && this.state !== 'fall') {
      const want = t2.copy(h.pos).add(t3.set(Math.sin(this.t * 0.7 + this.pos.x) * 12, 9 + Math.sin(this.t) * 2, Math.cos(this.t * 0.6) * 12));
      if (!disabled) this.vel.lerp(t3.subVectors(want, this.pos).clampLength(0, this.d.speed), 1 - Math.exp(-2 * dt));
      else this.vel.multiplyScalar(Math.exp(-2 * dt));
      this.pos.addScaledVector(this.vel, dt); G.world.col.push(this.pos, 0.9, 0.6, 0);
      for (const ro of this.rotors) ro.rotation.y += dt * 40;
    } else if (this.state === 'fall') { this.vel.y -= 22 * dt; this.pos.addScaledVector(this.vel, dt); const fl = G.world.floor(this.pos.x, this.pos.z, this.pos.y); if (this.pos.y < fl) { this.pos.y = fl; this.hurt(999, null, null, 'fall'); } }
    else {
      const fl = G.world.floor(this.pos.x, this.pos.z, this.pos.y + 0.6);
      if (this.state === 'knock') { this.knockT += dt; if (this.knockT > 1.4 && this.pos.y <= fl + 0.05) this.state = 'chase'; }
      else if (!disabled) {
        const keep = this.d.gun || this.type === 'robot' ? Math.min(this.d.range * 0.6, 16) : this.d.range * 0.8;
        const sp = dist > keep + 1 ? this.d.speed : dist < keep - 3 && this.d.gun ? -this.d.speed * 0.5 : 0;
        const hx = to.x / (dist || 1), hz = to.z / (dist || 1);
        this.vel.x = damp(this.vel.x, hx * sp, 6, dt); this.vel.z = damp(this.vel.z, hz * sp, 6, dt);
        this.yaw = dampA(this.yaw, Math.atan2(hx, hz), 6, dt);
      } else { this.vel.x = damp(this.vel.x, 0, 3, dt); this.vel.z = damp(this.vel.z, 0, 3, dt); }
      this.vel.y -= 22 * dt; this.pos.addScaledVector(this.vel, dt);
      G.world.col.push(this.pos, this.radius, 1.8 * (this.d.big || 1), 0.5);
      if (this.pos.y < fl) { this.pos.y = fl; this.vel.y = 0; if (this.state === 'knock') { this.vel.x *= 0.8; this.vel.z *= 0.8; } }
    }
    // attaque
    this.attacking = false;
    if (!disabled && dist < this.d.range && this.cd <= 0) { this.cd = this.d.cd * (0.8 + Math.random() * 0.4); this.attack(h, dist); }
    if (!disabled && this.d.range < 3 && dist < 3 && this.cd < 0.35) this.attacking = true; // fenêtre de contre
    // pose et placement
    this.root.position.copy(this.pos);
    if (this.rig) {
      this.phase += dt * (2 + Math.hypot(this.vel.x, this.vel.z) * 1.1);
      Object.assign(this.ps, { mode: this.state === 'knock' ? 'air' : disabled ? 'idle' : Math.hypot(this.vel.x, this.vel.z) > 0.5 ? 'run' : 'idle', speed: Math.hypot(this.vel.x, this.vel.z), phase: this.phase, vy: this.vel.y, aimR: this.armed && dist < this.d.range ? 1 : 0, punch: this.punchT || 0, punchSide: 'R' });
      if (this.punchT) { this.punchT += dt * 3; if (this.punchT > 1) this.punchT = 0; }
      pose(this.rig, this.ps, dt);
      this.root.rotation.set(this.state === 'knock' ? -0.8 : 0, this.yaw, 0);
    } else { this.root.rotation.set(this.vel.z * 0.03, Math.atan2(to.x, to.z), -this.vel.x * 0.03); }
    if (this.webT > 0 && !this.webLayers) for (const [y, rx, rz, dz, t] of this.d.fly ? LIENS.vol : LIENS.corps) G.fx.lien(this.pos, y, rx, rz, this.root.rotation.y, dz, t, this.d.big || 1);
  }
  alert() { if (this.aware) return; this.aware = true; for (const t of this.G.combat.targets) if (t instanceof Enemy && !t.aware && t.pos.distanceTo(this.pos) < 20) t.aware = true; }
  // collé au mur, au plafond, ou pendu : tenu en place, toile dessinée
  pinned(dt) {
    const p = this.pin, G = this.G; this.vel.set(0, 0, 0);
    if (this.rig) { Object.assign(this.ps, { mode: p.kind === 'hang' ? 'fall' : 'idle', speed: 0, phase: (this.phase += dt * (p.kind === 'hang' ? 1.5 : 0.5)), aimR: 0, punch: 0, armL: 0 }); pose(this.rig, this.ps, dt); }
    if (p.kind === 'wall') { this.root.position.copy(this.pos); this.root.rotation.set(0, Math.atan2(p.n.x, p.n.z), 0); for (const k of [0.5, 1.2, 1.7]) for (const s of [-1, 1]) G.fx.fil(t2.copy(this.pos).setY(this.pos.y + k).addScaledVector(p.n, 0.12), t3.set(this.pos.x + p.n.z * s * 0.75, this.pos.y + k + (k - 1) * 0.5, this.pos.z - p.n.x * s * 0.75).addScaledVector(p.n, -0.42), { pince: 0.16, w: 0.016 }); }
    else if (p.kind === 'ceil') { this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); for (let i = 0; i < 4; i++) G.fx.fil(t2.copy(this.pos).setY(this.pos.y + 1.6), t3.set(this.pos.x + Math.cos(i * 1.57) * 0.6, p.y, this.pos.z + Math.sin(i * 1.57) * 0.6), { pince: 0 }); }
    else { // pendu tête en bas : pieds en haut, fil jusqu'au point d'attache
      this.root.position.copy(this.pos).setY(this.pos.y + 1.9); this.root.rotation.set(Math.PI + Math.sin(this.t * 1.3) * 0.08, this.yaw, 0);
      G.fx.fil(t2.copy(this.pos).setY(this.pos.y + 1.9), p.at, { age: this.t, pince: 0.2, w: 0.018 });
    }
  }
  roquettes(dt) {
    const G = this.G; for (const r of this.roq) {
      r.t = Math.min(1, r.t + dt / 0.75); const p = t1.lerpVectors(r.a, r.b, r.t); p.y += Math.sin(r.t * Math.PI) * 7; r.m.lookAt(t2.copy(p).multiplyScalar(2).sub(r.m.position)); r.m.position.copy(p); r.tail.add(p.x, p.y, p.z, G.t); r.tail.draw(G.fx, G.cam, G.t, [1, 0.55, 0.25], 0.8); G.fx.smoke.emit(p.x, p.y, p.z, 0, 0.3, 0, 1.2, 0.5, 2, 0.6, 0.6, 0.62, 0.45, -0.2, 1);
      if (r.t >= 1) { const h = G.hero; G.scene.remove(r.m); G.fx.explosion(p, 0.8); G.audio.play('boom', 0.5); if (p.distanceTo(h.pos) < 4) h.damage(12, this); G.world.react?.(p, 4, 18); }
    } this.roq = this.roq.filter((r) => r.t < 1);
  }
  attack(h, dist) {
    const G = this.G, from = this.center(t2).clone(); from.y += this.type === 'boss' ? 6 : 0.3;
    if (!this.armed) { this.punchT = 0.001; if (dist < this.d.range + 0.4) { h.damage(this.d.dmg, this); G.audio.play('punch', 0.6); } return; }
    const tgt = V().copy(h.pos).setY(h.pos.y + 1.1);
    // plus le héros va vite, plus il est dur à toucher
    const miss = clamp(h.vel.length() / 40, 0, 0.85) + (this.type === 'drone' ? 0.2 : 0.1);
    const hit = Math.random() > miss; if (!hit) tgt.add(V((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4));
    if (this.type === 'boss' && Math.random() < 0.35) { // salve de roquettes : explosions autour du héros
      for (let i = 0; i < 4; i++) G.combat.later(i * 0.2, () => { if (this.dead) return; const m = missile(3.2), a = V(i % 2 ? 1.8 : -1.8, 9.6, 0).applyAxisAngle(t1.set(0, 1, 0), this.yaw).add(this.pos); m.position.copy(a); G.scene.add(m); (this.roq ||= []).push({ m, a, b: V().copy(h.pos).add(V((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8)), t: 0, tail: new Tail(16, 0.22, 0.35) }); G.fx.sparks(a, 10, [1, 0.7, 0.3], 8, 0.3, 0.3); G.audio.play('missile', 0.5); });
      return;
    }
    const col = this.d.machine ? 0xff4030 : 0xffd080;
    G.fx.beam(from, tgt, this.d.machine ? 0.08 : 0.025, col, 0.08); G.audio.play(this.d.machine ? 'zap' : 'shot', 0.5);
    if (hit) h.damage(this.d.dmg, this);
  }
}
