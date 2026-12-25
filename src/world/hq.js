/* QG volant au-dessus de Midtown : coque profilée, pont d'envol marqué, tour de commandement éclairée, quatre turbines
   lumineuses sous la coque, feux de bord. Deux consoles sur le pont (E) : roue des héros, sauvegarde.
   Le pont est solide (boîtes de collision) : on y réapparaît, on s'y pose, on en saute pour plonger sur la ville. */
import * as THREE from 'three';
import '../../../../assets/props-kit.js';
import { HQ } from './layout.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, glowSprite, V, rng } from '../core/util.js';

// tôle de coque : panneaux, rivets, coulures ; relief dans une seconde image ; hublots allumés dans la troisième
function tole() {
  const r = rng(41), W = 1024, C = [0, 1, 2].map(() => canvas(W, W)), [g, b, e] = C.map((c) => c.getContext('2d')); g.fillStyle = '#c4c8ce'; g.fillRect(0, 0, W, W); b.fillStyle = '#909090'; b.fillRect(0, 0, W, W); e.fillStyle = '#000'; e.fillRect(0, 0, W, W);
  for (let y = 0; y < W;) { const h = [48, 64, 96, 128][Math.floor(r() * 4)]; for (let x = 0; x < W;) { const w = 64 + Math.floor(r() * 5) * 32, v = 178 + r() * 34 | 0; g.fillStyle = `rgb(${v},${v + 3},${v + 8})`; g.fillRect(x, y, w, h); const k = 128 + r() * 36 | 0; b.fillStyle = `rgb(${k},${k},${k})`; b.fillRect(x, y, w, h); for (const q of [g, b]) { q.strokeStyle = q === g ? 'rgba(20,24,30,.55)' : '#202020'; q.lineWidth = 2.5; q.strokeRect(x, y, w, h); } g.fillStyle = 'rgba(30,34,40,.4)'; for (let i = 8; i < w; i += 14) { g.fillRect(x + i, y + 5, 2, 2); g.fillRect(x + i, y + h - 7, 2, 2); } if (r() < 0.12 && h > 60) for (let i = 10; i < h - 10; i += 7) { g.fillStyle = 'rgba(16,18,22,.8)'; g.fillRect(x + 12, y + i, Math.min(w, 128) - 24, 3); } x += w; } y += h; }
  for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * W, h = 30 + r() * 120, G = g.createLinearGradient(0, y, 0, y + h); G.addColorStop(0, 'rgba(40,36,32,.22)'); G.addColorStop(1, 'rgba(40,36,32,0)'); g.fillStyle = G; g.fillRect(x, y, 2 + r() * 6, h); }
  for (const y of [300, 620]) for (let x = 20; x < W; x += 28) { for (const q of [g, b]) { q.fillStyle = '#15181c'; q.fillRect(x - 3, y - 3, 18, 14); } if (r() < 0.7) { e.fillStyle = r() < 0.75 ? '#ffe2ae' : '#a8dcff'; e.fillRect(x, y, 12, 8); } }
  return C.map((c, i) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (i !== 1) t.colorSpace = THREE.SRGBColorSpace; return t; });
}

export function buildHQ(G) {
  const P = PropsKit(THREE);
  const g = new THREE.Group(); g.position.set(HQ.x, HQ.y, HQ.z); G.scene.add(g);
  const [tm, tb0, te] = tole(), hullM = new THREE.MeshPhysicalMaterial({ color: 0x626b7a, map: tm, bumpMap: tb0, bumpScale: 3, emissiveMap: te, emissive: 0xffffff, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.42, clearcoat: 0.3 }), murM = hullM.clone(); murM.emissiveIntensity = 0; // murM : sans hublots
  const jauneM = new THREE.MeshStandardMaterial({ color: 0xd9a21b, roughness: 0.6, metalness: 0.2 }), acierM = new THREE.MeshStandardMaterial({ color: 0x8b929c, metalness: 0.85, roughness: 0.35 }), feuM = new THREE.MeshStandardMaterial({ color: 0x201004, emissive: 0xffd9a0, emissiveIntensity: 3 }); feuM.userData.noLod = true;
  // pièces fixes fusionnées par matière
  const lots = new Map(), pose = (m, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0) => { const q = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); q.rotateX(rx).rotateY(ry).translate(x, y, z); if (!lots.has(m)) lots.set(m, []); lots.get(m).push(q); };
  const solide = (x, z, w, d, h) => G.world.col.add(HQ.x + x - w / 2, HQ.y, HQ.z + z - d / 2, HQ.x + x + w / 2, HQ.y + h, HQ.z + z + d / 2, 'hq');
  const darkM = new THREE.MeshStandardMaterial({ color: 0x23272e, metalness: 0.6, roughness: 0.5 });
  const glowC = new THREE.MeshStandardMaterial({ color: 0x0a2030, emissive: 0x39d5ff, emissiveIntensity: 2.5 }); glowC.userData.noLod = true;
  const L = 230, W = 92;
  // coque : profil tourné (fuseau aplati) couché le long de z
  const prof = [[0, -115], [14, -108], [30, -90], [42, -55], [46, -10], [44, 40], [36, 85], [20, 108], [0, 116]].map(([r, z]) => new THREE.Vector2(r, z)), lis = new THREE.SplineCurve(prof).getPoints(48), hg = new THREE.LatheGeometry(lis, 72); { const u = hg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 6, u.getY(i) * 5); }
  const hull = new THREE.Mesh(hg, hullM); hull.rotation.x = Math.PI / 2; hull.scale.set(1, 1, 0.32); hull.position.y = -16.5; g.add(hull); // sommet de la coque 1,5 m sous le pont
  // pont d'envol
  const dc = canvas(768, 2048), d = dc.getContext('2d'), rd = rng(9), X = (x) => (x / (W - 24) + 0.5) * 768, Z = (z) => (z / (L - 50) + 0.5) * 2048, k = 768 / (W - 24); d.fillStyle = '#2f343c'; d.fillRect(0, 0, 768, 2048);
  for (let z = 0; z < 2048; z += 64) for (let x = 0; x < 768; x += 96) { const v = rd() * 0.07; d.fillStyle = rd() < 0.5 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${v * 1.6})`; d.fillRect(x, z, 96, 64); d.strokeStyle = 'rgba(8,10,13,.6)'; d.lineWidth = 1.5; d.strokeRect(x, z, 96, 64); d.fillStyle = '#0d0f12'; d.beginPath(); d.arc(x + 48, z + 32, 2.6, 0, 7); d.fill(); }
  for (let i = 0; i < 16000; i++) { d.fillStyle = `rgba(${rd() < 0.5 ? '255,255,255' : '0,0,0'},${rd() * 0.08})`; d.fillRect(rd() * 768, rd() * 2048, 2, 2); }
  for (let i = 0; i < 46; i++) { const x = 300 + rd() * 170, z = rd() * 1900, h = 60 + rd() * 220; d.strokeStyle = `rgba(6,6,8,${0.12 + rd() * 0.2})`; d.lineWidth = 3 + rd() * 5; d.beginPath(); d.moveTo(x, z); d.quadraticCurveTo(x + 8 - rd() * 16, z + h / 2, x + 14 - rd() * 28, z + h); d.stroke(); } // traces de pneus
  d.strokeStyle = '#e8e2c8'; d.lineWidth = 7; d.setLineDash([46, 34]); d.beginPath(); d.moveTo(384, 70); d.lineTo(384, 1980); d.stroke(); d.setLineDash([]); d.lineWidth = 4; for (const x of [-15, 15]) { d.beginPath(); d.moveTo(X(x), 40); d.lineTo(X(x), 2008); d.stroke(); }
  d.fillStyle = '#e8e2c8'; for (const z of [44, 1964]) for (let i = 0; i < 8; i++) d.fillRect(X(-13) + i * 40, z, 20, 40);
  for (const x of [8, 748]) for (let z = 0; z < 2048; z += 48) { d.fillStyle = '#d9a21b'; d.beginPath(); d.moveTo(x, z); d.lineTo(x + 12, z); d.lineTo(x + 12, z + 24); d.lineTo(x, z + 24); d.fill(); }
  for (const z of [-50, 48]) { d.strokeStyle = '#39d5ff'; d.lineWidth = 9; d.beginPath(); d.arc(384, Z(z), 11.5 * k, 0, 7); d.stroke(); d.lineWidth = 3; d.beginPath(); d.arc(384, Z(z), 9.6 * k, 0, 7); d.stroke(); d.fillStyle = '#2f343c'; d.fillRect(352, Z(z) - 60, 64, 120); d.font = '700 150px "Saira Condensed", sans-serif'; d.fillStyle = '#39d5ff'; d.textAlign = 'center'; d.fillText('H', 384, Z(z) + 53); }
  d.strokeStyle = '#d9a21b'; d.lineWidth = 5; for (const [x, z, w, h] of [[-26, 22, 13, 20], [-26, 62, 13, 20]]) { d.strokeRect(X(x - w / 2), Z(z - h / 2), w * k, h * k); d.fillStyle = 'rgba(217,162,27,.12)'; d.fillRect(X(x - w / 2), Z(z - h / 2), w * k, h * k); } // ascenseurs
  const dt = new THREE.CanvasTexture(dc); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 8;
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(W - 24.6, L - 50.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, map: dt, bumpMap: dt, bumpScale: 1.5, roughness: 0.8, metalness: 0.2 })); pose(murM, P.uv(P.soft(W - 24, 3, L - 50, 0.28), 14), 0, -1.5);
  // coursives sous le bord du pont, consoles de soutien, garde-corps (hors du pont : on saute toujours librement)
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 12); pose(darkM, P.soft(3, 0.25, 168, 0.08), x + s * 1.5, -2.6); pose(jauneM, P.soft(0.12, 0.3, 168, 0.04), x + s * 2.95, -2.4);
    for (const y of [-1.95, -1.45]) pose(acierM, new THREE.CylinderGeometry(0.05, 0.05, 168, 8).rotateX(Math.PI / 2), x + s * 2.9, y); for (let z = -84; z <= 84; z += 4) pose(acierM, new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), x + s * 2.9, -2, z);
    for (let z = -78; z <= 78; z += 12) { pose(murM, P.soft(0.5, 4, 0.7, 0.1).rotateZ(s * 0.75), x + s * 0.6, -4, z); pose(feuM, P.soft(0.3, 0.12, 0.8, 0.04), x + s * 0.15, -2.1, z + 6); }
    pose(murM, P.uv(P.soft(1.6, 5, 150, 0.4), 14), s * 33.2, -5.4); // ceinture entre pont et coque
  }
  deck.position.y = 0.02; deck.receiveShadow = true; g.add(deck);
  G.world.col.add(HQ.x - (W - 24) / 2, HQ.y - 22, HQ.z - (L - 50) / 2, HQ.x + (W - 24) / 2, HQ.y, HQ.z + (L - 50) / 2, 'hq');
  // tour de commandement
  const tw = new THREE.Group(); tw.position.set(28, 0, -20); g.add(tw);
  const tb = new THREE.Mesh(P.uv(P.soft(14, 22, 40, 2), 16), murM); tb.position.y = 11; tw.add(tb);
  const win = new THREE.Mesh(P.soft(14.2, 2.2, 40.2, 0.9), glowC); win.position.y = 17; tw.add(win);
  const tt = new THREE.Mesh(P.soft(10, 6, 26, 1.5), darkM); tt.position.y = 25; tw.add(tt);
  { // meneaux de la passerelle, rangées de fenêtres, portes, échelles, balises
    const T = (m, g, x, y, z, ry, rx) => pose(m, g, 28 + x, y, z - 20, ry, rx), M = murM;
    for (let z = -19; z <= 19; z += 2) for (const s of [-1, 1]) T(darkM, P.soft(0.35, 2.6, 0.22, 0.05), s * 7.15, 17, z); for (let x = -6; x <= 6; x += 2) for (const s of [-1, 1]) T(darkM, P.soft(0.22, 2.6, 0.35, 0.05), x, 17, s * 20.15);
    for (const y of [15.6, 18.4]) T(M, P.soft(15.4, 0.5, 41.4, 0.2), 0, y, 0);
    for (const y of [7.4, 13]) for (let z = -16; z <= 16; z += 3.2) for (const s of [-1, 1]) { T(darkM, P.soft(0.3, 1.5, 1.9, 0.1), s * 7.02, y, z); T((z * 7 + y * 3 | 0) % 3 ? feuM : glowC, P.soft(0.1, 1.05, 1.45, 0.04), s * 7.16, y, z); }
    for (const z of [-12, 10]) { T(darkM, P.soft(0.5, 3.4, 2.6, 0.12), -7, 1.7, z); T(acierM, P.soft(0.2, 2.9, 2, 0.08), -7.2, 1.5, z); T(feuM, P.soft(0.3, 0.16, 1.6, 0.05), -7.3, 3.7, z); }
    for (const [z, d] of [[-1, 1]]) { for (const q of [-0.35, 0.35]) T(acierM, P.soft(0.08, 21, 0.08, 0.02), -7.35, 10.6, z + q * d); for (let y = 0.6; y < 21; y += 0.45) T(acierM, P.soft(0.06, 0.06, 0.7, 0.02), -7.35, y, z); }
    for (const [x, z, w, h, dd] of [[-3.5, -16, 5, 1.8, 3.5], [3.4, -15.5, 4, 1.5, 3], [3, 16.5, 4.5, 1.6, 3]]) T(acierM, P.ac(w, h, dd), x, 22, z);
    for (const s of [-1, 1]) { for (const y of [22.5, 23.1]) { T(acierM, new THREE.CylinderGeometry(0.05, 0.05, 37, 8).rotateX(Math.PI / 2), s * 6, y, 0); T(acierM, new THREE.CylinderGeometry(0.05, 0.05, 12, 8).rotateZ(Math.PI / 2), 0, y, s * 18.5); } for (let z = -18; z <= 18; z += 3) T(acierM, new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), s * 6, 22.5, z); }
    for (const z of [-8, 6]) for (const y of [33, 38, 43]) { T(acierM, P.soft(4.4 - (y - 33) * 0.2, 0.14, 0.14, 0.04), 0, y, z); T(acierM, P.soft(0.14, 0.14, 3 - (y - 33) * 0.12, 0.04), 0, y + 0.6, z); }
  }
  const radar = new THREE.Group(); radar.position.set(0, 28.4, 10); tw.add(radar); { const a = new THREE.Mesh(P.truss(9, 1.5, 0.5, 0.12), acierM), b = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 1.3, 24, 1, true, -0.85, 1.7).translate(0, 0.75, -4.1), acierM.clone()); b.material.side = THREE.DoubleSide; radar.add(a, b); }
  // matériel posé le long du pont, solide : conteneurs, caisses, tracteurs de piste, chariots
  for (const [x, z, ry, m] of [[28.6, 14, 0, 0x2f5f7d], [28.6, 21, 0, 0x7a3a2c], [31.4, 14, 0, 0x59636f]]) { const w = 2.44, h = 2.6, l = 6.1; pose(new THREE.MeshStandardMaterial({ color: m, roughness: 0.6, metalness: 0.35 }), P.container(l, h, w), x, 0, z, Math.PI / 2 + ry); solide(x, z, w, l, h); }
  for (const [x, z, a] of [[25.4, 27, 1.5], [27.2, 27.4, 1.3], [26.2, 29.2, 1.1], [-31, 6, 1.4], [-29.2, 5.4, 1.1], [-31, 82, 1.4]]) { pose(jauneM, P.crate(a, a, a), x, 0, z, a); solide(x, z, a, a, a); }
  for (const [x, z, ry] of [[-30, 40, 0.1], [29, 46, -0.15]]) { // tracteur de piste : châssis bas, cabine, gyrophare, roues
    const q = (m, g, a, b, c) => { g.translate(a, b, c); pose(m, g, x, 0, z, ry); }; q(jauneM, P.soft(1.9, 0.7, 3.8, 0.14), 0, 0.75, 0); q(jauneM, P.soft(1.7, 0.25, 1.5, 0.08), 0, 1.2, 1); q(darkM, P.soft(1.5, 0.7, 1.15, 0.12), 0, 1.45, -0.5); q(acierM, P.soft(1.6, 0.1, 1.3, 0.04), 0, 1.85, -0.5); q(feuM, new THREE.CylinderGeometry(0.1, 0.12, 0.18, 14), 0, 2, -0.5); q(darkM, P.soft(2, 0.22, 0.2, 0.05), 0, 0.55, 2); for (const s of [-1, 1]) { q(feuM, P.soft(0.28, 0.16, 0.06, 0.03), s * 0.65, 0.85, 1.92); for (const w of [-1.2, 1.2]) { q(darkM, new THREE.TorusGeometry(0.3, 0.13, 12, 26).rotateY(Math.PI / 2), s * 0.88, 0.43, w); q(acierM, new THREE.CylinderGeometry(0.2, 0.2, 0.2, 18).rotateZ(Math.PI / 2), s * 0.88, 0.43, w); } }
    solide(x, z, 2, 4, 1.9);
  }
  for (const y of [5, 11]) { const b = new THREE.Mesh(P.soft(14.7, 0.7, 40.7, 0.3), darkM); b.position.y = y; tw.add(b); }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 8, 0, Math.PI * 2, 0, 1.1), hullM); dish.position.set(0, 27, -1); tw.add(dish);
  for (const z of [-8, 6]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 22, 6), darkM); a.position.set(0, 39, z); tw.add(a); const s = glowSprite(0xff3020, 3); s.position.set(0, 50, z); tw.add(s); }
  G.world.col.add(HQ.x + 28 - 7, HQ.y, HQ.z - 20 - 20, HQ.x + 28 + 7, HQ.y + 28, HQ.z - 20 + 20, 'hq');
  // turbines sous la coque (anneaux lumineux) et feux de bord
  const rotors = [], podG = new THREE.LatheGeometry([[12, -3], [13.4, -3.2], [14.6, -1.5], [14.9, 1], [14.6, 2.6], [13.6, 3.4], [12.4, 3.2], [12, 2]].map(([a, b]) => new THREE.Vector2(a, b)), 64); { const u = podG.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 5, u.getY(i) * 0.5); }
  const aubes = mergeGeometries(Array.from({ length: 14 }, (_, i) => { const q = new THREE.BoxGeometry(9.2, 0.16, 2.1, 8, 1, 4), p = q.attributes.position; for (let v = 0; v < p.count; v++) { const t = p.getX(v) / 9.2 + 0.5, z = p.getZ(v) * (1 - 0.35 * t), a = 0.9 - 0.55 * t, y = p.getY(v) * (1 - Math.abs(p.getZ(v)) / 1.4) + 0.14 * (1 - (p.getZ(v) / 1.05) ** 2); p.setXYZ(v, p.getX(v) + 6.9, y * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - y * Math.sin(a) + t * t * 1.2); } q.computeVertexNormals(); return q.rotateY(i / 14 * Math.PI * 2); })); // aubes vrillées
  for (const [x, z] of [[-34, -60], [34, -60], [-34, 60], [34, 60]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(13, 1.6, 16, 64), darkM); ring.rotation.x = Math.PI / 2; ring.position.set(x, -32, z); g.add(ring);
    const core = new THREE.Mesh(new THREE.CircleGeometry(11.5, 32), glowC); core.rotation.x = Math.PI / 2; core.position.set(x, -29.6, z); g.add(core);
    const sp = glowSprite(0x6fe0ff, 40, 0.5); sp.position.set(x, -36, z); g.add(sp);
    const pod = new THREE.Mesh(podG, hullM); pod.position.set(x, -30, z); g.add(pod);
    const ro = new THREE.Mesh(aubes, acierM); ro.position.set(x, -31, z); g.add(ro); rotors.push(ro);
    pose(darkM, new THREE.LatheGeometry([[0, -3.4], [1.4, -2.8], [2.5, -1], [2.7, 1], [2.2, 3], [0, 3.4]].map(([a, b]) => new THREE.Vector2(a, b)), 32), x, -32, z); for (let i = 0; i < 6; i++) pose(darkM, P.soft(11.5, 1.1, 0.5, 0.15).translate(7, 0, 0), x, -34.2, z, i / 6 * Math.PI * 2);
    for (const q of [-13.2, 13.2]) pose(murM, P.uv(P.soft(2.4, 9, 4.6, 0.7), 14), Math.sign(x) * 29, -26.5, z + q); // pylônes
    for (const y of [-27.4, -33.2]) pose(jauneM, new THREE.TorusGeometry(y > -30 ? 14.7 : 13, 0.16, 8, 64).rotateX(Math.PI / 2), x, y, z);
  }
  const lights = [];
  for (let z = -85; z <= 85; z += 17) for (const s of [-1, 1]) { const l = glowSprite(s > 0 ? 0x30ff70 : 0xff3040, 2.2); l.position.set(s * (W / 2 - 13), 0.6, z); g.add(l); lights.push(l); }
  // consoles du pont
  const consoles = [
    { key: 'heroes', label: 'Héros', x: -7, z: 20 }, { key: 'save', label: 'Sauvegarde', x: 7, z: 20 },
  ];
  for (const c of consoles) {
    const p = new THREE.Mesh(new THREE.LatheGeometry([[1.25, 0], [1.25, 0.1], [1.05, 0.2], [0.62, 0.45], [0.55, 0.9], [0.8, 1.2], [1.42, 1.32], [1.46, 1.38], [1.42, 1.42], [0, 1.42]].map(([a, b]) => new THREE.Vector2(a, b)), 40), darkM); p.position.set(c.x, 0, c.z); g.add(p); pose(acierM, new THREE.TorusGeometry(1.44, 0.05, 10, 48).rotateX(Math.PI / 2), c.x, 1.4, c.z); pose(glowC, new THREE.TorusGeometry(0.72, 0.03, 8, 40).rotateX(Math.PI / 2), c.x, 0.4, c.z);
    const scr = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.06, 40), glowC); scr.position.set(c.x, 1.42, c.z); g.add(scr);
    const holo = glowSprite(0x39d5ff, 3, 0.6); holo.position.set(c.x, 2.6, c.z); g.add(holo); c.holo = holo;
    c.world = V(HQ.x + c.x, HQ.y, HQ.z + c.z);
  }
  for (const [m, L] of lots) { const q = new THREE.Mesh(mergeGeometries(L), m); g.add(q); }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = ![acierM, feuM, glowC, jauneM].includes(m.material); // rambardes, lampes, liserés : ombre invisible, coûteuse
    m.receiveShadow = true; } });
  return {
    consoles,
    update(t) { for (const r of rotors) r.rotation.y = t * 9 % (Math.PI * 2); radar.rotation.y = t * 0.8; lights.forEach((l, i) => { l.material.opacity = (Math.sin(t * 3 + i * 0.5) > 0.3) ? 1 : 0.25; }); for (const c of consoles) c.holo.position.y = 2.6 + Math.sin(t * 2 + c.x) * 0.2; },
    near(p) { return consoles.find((c) => c.world.distanceTo(p) < 3.2); },
  };
}
