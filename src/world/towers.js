/* Fûts des immeubles au-dessus du rez-de-chaussée : façades texturées (mur-rideau, bandeaux, pierre, brique) avec relief, reflets
   propres aux vitres et fenêtres qui s'allument la nuit, fusionnées par zone de 240 m et par style. Le relief qui se voit de loin
   (piles, ceintures, corniches, acrotères, locaux techniques) est en vraie géométrie. Le rez-de-chaussée (vitrines, entrées,
   auvents) reste fait par le kit commun : les tours du kit à 80 étages faisaient planter le navigateur. */
import * as THREE from 'three';
import { canvas, tileNoise, pixels, rng } from '../core/util.js';

export const BAY = 3.2, FLOOR = 3.6, TW = 8, TH = 8; // une tuile de texture = 8 travées x 8 étages
const P = 128, W = TW * P, R = rng(4242); // pixels par travée et par étage
const rgb = (c, k = 1, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
const j = (k) => 1 + (R() - 0.5) * k;

/* roughness / metalness du matériau = 1 : les cartes donnent les vraies valeurs (ro, me) */
export const STYLES = {
  glassA: { kind: 'glass', wall: [62, 74, 84], glass: [104, 130, 146], frame: [158, 165, 170], lit: 0.42 },
  glassB: { kind: 'glass', wall: [30, 32, 36], glass: [66, 72, 78], frame: [42, 44, 48], lit: 0.38 },
  glassC: { kind: 'glass', wall: [150, 156, 156], glass: [128, 150, 150], frame: [196, 199, 198], lit: 0.44 },
  ribbon: { kind: 'ribbon', wall: [168, 162, 151], glass: [78, 90, 98], frame: [60, 64, 68], lit: 0.4 },
  stone: { kind: 'stone', wall: [172, 159, 137], glass: [64, 76, 86], frame: [66, 62, 56], lit: 0.4 },
  stoneD: { kind: 'stone', wall: [132, 120, 105], glass: [60, 70, 80], frame: [50, 48, 46], lit: 0.4 },
  brick: { kind: 'brick', wall: [124, 66, 48], glass: [58, 68, 76], frame: [206, 200, 188], lit: 0.45 },
  brickD: { kind: 'brick', wall: [88, 52, 41], glass: [56, 64, 72], frame: [52, 50, 48], lit: 0.45 },
  brickL: { kind: 'brick', wall: [158, 118, 90], glass: [60, 70, 78], frame: [214, 208, 196], lit: 0.45 },
  // matières unies, à l'échelle du mètre (`m` = côté de la tuile)
  trim: { kind: 'plain', wall: [168, 158, 140], m: 6, ro: 0.86, me: 0 },
  steel: { kind: 'plain', wall: [120, 124, 128], m: 6, ro: 0.42, me: 0.75 },
  louver: { kind: 'louver', wall: [96, 100, 104], m: 4, ro: 0.5, me: 0.6 },
  roof: { kind: 'roof', wall: [92, 90, 86], m: 14, ro: 0.95, me: 0 },
};

let grimeC; // salissure commune, sans couture
function grime() {
  if (grimeC) return grimeC; const n = tileNoise(512, 7, 6, 4), s = tileNoise(512, 19, 4, 32);
  return (grimeC = pixels(512, 512, (x, y, i) => { const st = s[((y >> 4) * 512) + x]; return [18, 15, 12, Math.max(0, (n[i] - 0.35) * 90 + (st - 0.5) * 46)]; }));
}
const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

/* couleur (1024), relief et rugosité/métal (512, dessinés aux mêmes coordonnées) */
function facade(s) {
  const c = canvas(W, W), g = c.getContext('2d'), nc = canvas(W / 2, W / 2), n = nc.getContext('2d'), rc = canvas(W / 2, W / 2), r = rc.getContext('2d'); n.scale(0.5, 0.5); r.scale(0.5, 0.5);
  const put = (x, y, w, h, col, ro, me = 0) => { g.fillStyle = col; g.fillRect(x, y, w, h); if (ro !== undefined) { r.fillStyle = `rgb(255,${ro * 255 | 0},${me * 255 | 0})`; r.fillRect(x, y, w, h); } };
  const nrm = (x, y, w, h, dx, dy) => { n.fillStyle = `rgb(${128 + dx | 0},${128 + dy | 0},250)`; n.fillRect(x, y, w, h); };
  const edge = (x, y, w, h, k, e = 4) => { nrm(x, y, e, h, -k, 0); nrm(x + w - e, y, e, h, k, 0); nrm(x, y, w, e, 0, k); nrm(x, y + h - e, w, e, 0, -k); }; // k > 0 : saillie, k < 0 : creux
  n.fillStyle = 'rgb(128,128,255)'; n.fillRect(0, 0, W, W); put(0, 0, W, W, rgb(s.wall), s.ro ?? 0.88, s.me ?? 0);
  // vitre : léger défaut d'aplomb (le reflet se casse d'un panneau à l'autre), pièce sombre derrière, stores
  const pane = (x, y, w, h, home) => {
    const k = j(0.22), gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, rgb(s.glass, k * 0.72)); gr.addColorStop(0.35, rgb(s.glass, k)); gr.addColorStop(1, rgb(s.glass, k * 0.86)); put(x, y, w, h, gr, 0.05 + R() * 0.05, 0.82); nrm(x, y, w, h, (R() - 0.5) * 7, (R() - 0.5) * 7);
    const q = R();
    if (q < (home ? 0.4 : 0.26)) { const b = h * (0.15 + R() * 0.6), v = 120 + R() * 60; put(x + 1, y + 1, w - 2, b, `rgba(${v | 0},${v * 0.97 | 0},${v * 0.9 | 0},.8)`, 0.3, 0.25); if (!home) { g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 3; i < b; i += 4) g.fillRect(x + 1, y + i, w - 2, 1); } }
    else if (!home && q < 0.6) { g.fillStyle = 'rgba(235,235,225,.16)'; g.fillRect(x + w * 0.15, y + 6, w * 0.7, 3); g.fillRect(x + w * 0.15, y + 14, w * 0.7, 2); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, w, 3); g.fillRect(x, y, 2, h); // ombre du cadre
  };
  if (s.kind === 'glass') for (let f = 0; f < TH; f++) for (let b = 0; b < TW; b++) {
    const x = b * P, y = f * P;
    for (const q of [0, 1]) {
      pane(x + q * 64 + 2, y + 4, 60, 88);
      const k = j(0.12); put(x + q * 64 + 2, y + 96, 60, 30, rgb(s.wall, k), 0.16, 0.55); nrm(x + q * 64 + 2, y + 96, 60, 30, (R() - 0.5) * 5, (R() - 0.5) * 5);
      put(x + q * 64 - 2, y, 4, P, rgb(s.frame), 0.35, 0.85); nrm(x + q * 64 - 3, y, 3, P, -70, 0); nrm(x + q * 64, y, 3, P, 70, 0);
    }
    put(x, y + 92, P, 4, rgb(s.frame), 0.35, 0.85); put(x, y, P, 4, rgb(s.frame, 0.9), 0.35, 0.85); nrm(x, y + 91, P, 3, 0, 60); nrm(x, y + 95, P, 3, 0, -60);
  }
  else if (s.kind === 'ribbon') for (let f = 0; f < TH; f++) for (let b = 0; b < TW; b++) {
    const x = b * P, y = f * P;
    for (const q of [0, 1]) { pane(x + q * 64 + 2, y + 12, 60, 62); put(x + q * 64 - 2, y + 12, 4, 62, rgb(s.frame), 0.4, 0.7); }
    put(x + 1, y + 78, P - 2, 60, rgb(s.wall, j(0.09)), 0.8); edge(x + 1, y + 78, P - 2, 60, 46, 3); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y + 78, 1, 50); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y + 10, P, 7); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, y + 76, P, 3);
  }
  else if (s.kind === 'stone' || s.kind === 'brick') {
    const brick = s.kind === 'brick';
    if (brick) for (let y = 0; y < W; y += 4) { for (let x = (y / 4) % 2 ? -5 : 0; x < W; x += 10) { g.fillStyle = rgb(s.wall, j(0.42)); g.fillRect(x, y, 9, 3); } g.fillStyle = 'rgba(190,176,156,.22)'; g.fillRect(0, y + 3, W, 1); }
    else for (let y = 0; y < W; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < W; x += 64) { g.fillStyle = rgb(s.wall, j(0.13)); g.fillRect(x, y, 63, 31); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 63, y, 1, 32); g.fillRect(x, y + 31, 64, 1); nrm(x, y + 30, 64, 2, 0, -34); }
    for (let f = 0; f < TH; f++) for (let b = 0; b < TW; b++) {
      const x = b * P + 32, y = f * P + 20, w = 64, h = 76, lin = brick ? [178, 166, 146] : s.wall.map((v) => v * 1.12);
      put(x - 8, y - 14, w + 16, 14, rgb(lin, j(0.1)), 0.8); edge(x - 8, y - 14, w + 16, 14, 50, 2); // linteau
      put(x - 6, y + h, w + 12, 7, rgb(lin, 1.05), 0.8); nrm(x - 6, y + h, w + 12, 3, 0, 80); nrm(x - 6, y + h + 4, w + 12, 3, 0, -80); // appui
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x - 6, y + h + 7, w + 12, 5);
      for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(20,16,12,${0.05 + R() * 0.1})`; g.fillRect(x - 4 + R() * w, y + h + 8, 2 + R() * 5, 14 + R() * 26); } // coulures
      put(x, y, w, h, 'rgb(22,22,24)', 0.7); edge(x - 2, y - 2, w + 4, h + 4, -90, 4);
      put(x + 4, y + 5, w - 8, h - 7, rgb(s.frame), 0.6); pane(x + 7, y + 8, w - 14, h / 2 - 9, true); pane(x + 7, y + h / 2 + 3, w - 14, h / 2 - 8, true); // fenêtre à guillotine
      if (!brick || R() < 0.5) { g.fillStyle = rgb(s.frame); g.fillRect(x + w / 2 - 1, y + 6, 2, h - 9); }
      if (brick && R() < 0.16) { put(x + 14, y + h - 22, 36, 22, 'rgb(176,176,170)', 0.5, 0.3); edge(x + 14, y + h - 22, 36, 22, 70, 3); g.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 5; i++) g.fillRect(x + 18, y + h - 18 + i * 3.4, 28, 1.4); } // climatiseur de fenêtre
    }
  }
  else if (s.kind === 'louver') for (let y = 0; y < W; y += 32) { put(0, y, W, 18, rgb(s.wall, 1.1), s.ro, s.me); put(0, y + 18, W, 14, 'rgb(20,21,23)', 0.8, 0); nrm(0, y, W, 6, 0, 80); nrm(0, y + 12, W, 8, 0, -70); }
  else if (s.kind === 'roof') { // étanchéité gravillonnée, lés soudés, flaques séchées
    for (let i = 0; i < 26000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '225,220,210'},${R() * 0.3})`; g.fillRect(R() * W, R() * W, 2 + R() * 2, 2 + R() * 2); }
    for (let y = 0; y < W; y += 128) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y, W, 3); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, y + 3, W, 2); }
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(24,22,20,${0.12 + R() * 0.16})`; g.beginPath(); g.ellipse(R() * W, R() * W, 30 + R() * 120, 20 + R() * 70, R() * 3, 0, 7); g.fill(); }
  }
  else for (let y = 0; y < W; y += 256) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, W, 2); g.fillRect(((y / 256) % 2) * 256, y, 2, 256); g.fillRect(512 + ((y / 256) % 2) * 256, y, 2, 256); }
  g.globalAlpha = s.kind === 'glass' ? 0.35 : 0.85; g.drawImage(grime(), 0, 0, W, W); g.globalAlpha = 1;
  const orm = tex(rc); return { map: tex(c, true), normalMap: tex(nc), roughnessMap: orm, metalnessMap: orm };
}
/* fenêtres allumées : tuile de 16 x 16 travées, deux fois plus grande que la façade, pour que les motifs ne se répètent pas à l'œil */
function lights(s) {
  const N = 16, Q = 64, c = canvas(N * Q, N * Q), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N * Q, N * Q);
  const office = s.kind === 'glass' || s.kind === 'ribbon', warm = [[255, 196, 120], [255, 214, 150], [255, 178, 96], [255, 226, 180]], cool = [[222, 232, 250], [255, 238, 208], [255, 224, 178]];
  for (let f = 0; f < N; f++) {
    const busy = R(); let run = 0, on = false, col = null, k = 0;
    for (let b = 0; b < N; b++) {
      if (run-- <= 0) { run = office ? 1 + R() * 5 | 0 : 0; on = R() < (office ? (busy < 0.3 ? 0.85 : 0.22) : s.lit); const p = office ? cool.concat(warm[1]) : warm; col = p[R() * p.length | 0]; k = 0.35 + R() * 0.65; }
      if (!on || R() < 0.08) continue;
      const x = b * Q, y = f * Q, [wx, wy, ww, wh] = s.kind === 'glass' ? [x + 1, y + 2, Q - 2, 44] : s.kind === 'ribbon' ? [x + 1, y + 7, Q - 2, 30] : [x + 20, y + 14, 25, 33];
      const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, rgb(col, k)); gr.addColorStop(0.5, rgb(col, k * 0.62)); gr.addColorStop(1, rgb(col, k * 0.3)); g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
      if (office) { g.fillStyle = rgb([255, 255, 250], 1, k * 0.8); g.fillRect(wx + 6, wy + 3, 20, 2); g.fillRect(wx + 36, wy + 3, 20, 2); g.fillStyle = 'rgba(0,0,0,.6)'; for (let i = 0; i < 3; i++) g.fillRect(wx + R() * (ww - 12), wy + wh * (0.62 + R() * 0.16), 6 + R() * 10, wh); g.fillStyle = '#000'; g.fillRect(x + 31, wy, 2, wh); }
      else { const q = R(); g.fillStyle = 'rgba(0,0,0,.55)'; if (q < 0.4) { g.fillRect(wx, wy, 5, wh); g.fillRect(wx + ww - 5, wy, 5, wh); } else if (q < 0.65) g.fillRect(wx, wy, ww, wh * (0.2 + R() * 0.4)); g.fillStyle = '#000'; g.fillRect(wx, wy + wh / 2 - 1, ww, 3); }
    }
  }
  const t = tex(c, true); t.repeat.set(TW / N, TH / N); return t;
}

export class Shafts {
  constructor() { this.buckets = new Map(); this.mats = {}; }
  mat(style) {
    if (this.mats[style]) return this.mats[style];
    const s = STYLES[style], m = new THREE.MeshStandardMaterial({ ...facade(s), roughness: 1, metalness: 1, vertexColors: true }); m.normalScale.set(0.9, 0.9);
    if (s.lit) { m.emissiveMap = lights(s); m.emissive.set(0xffffff); m.emissiveIntensity = 0; }
    return (this.mats[style] = m);
  }
  bucket(style, x, z) {
    const k = style + '|' + Math.floor(x / 240) + ',' + Math.floor(z / 240);
    let b = this.buckets.get(k); if (!b) this.buckets.set(k, b = { style, p: [], n: [], uv: [], c: [], i: [] });
    return b;
  }
  // quadrilatère : 4 points (bas gauche, bas droite, haut droite, haut gauche), normale, uv des deux coins opposés, teinte bas / haut
  quad(b, q, n, uA, vA, uB, vB, lo, hi = lo) {
    const k = b.p.length / 3; b.p.push(...q); for (let i = 0; i < 4; i++) { b.n.push(...n); b.c.push(...(i < 2 ? lo : hi)); }
    b.uv.push(uA, vA, uB, vA, uB, vB, uA, vB); b.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /* pavé texturé : centre (x, z), base y0, taille w x d, hauteur h ; décalage de texture (u, v) et teinte (nombre ou [r, v, b]) ;
     le bas d'une façade est un peu plus sombre que le haut (rue étroite, salissure) */
  box(style, x, y0, z, w, d, h, u0 = 0, v0 = 0, tint = 1, top = true) {
    const s = STYLES[style], b = this.bucket(style, x, z), x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y0 + h, T = Array.isArray(tint) ? tint : [tint, tint, tint];
    const su = s.m || BAY * TW, sv = s.m || FLOOR * TH, vB = v0 + h / sv, k0 = s.lit ? 0.7 + Math.min(0.3, y0 / 300) : 1, k1 = s.lit ? Math.min(1.06, k0 + h / 220) : 1, lo = T.map((v) => v * k0), hi = T.map((v) => v * k1);
    const face = (ax, az, bx, bz, nx, nz, L) => this.quad(b, [ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], [nx, 0, nz], u0, v0, u0 + L / su, vB, lo, hi);
    face(x0, z1, x1, z1, 0, 1, w); face(x1, z0, x0, z0, 0, -1, w); face(x1, z1, x1, z0, 1, 0, d); face(x0, z0, x0, z1, -1, 0, d);
    if (top) { const t = s.m ? style : 'roof', r = STYLES[t].m, K = s.m ? T : [0.95, 0.95, 0.95]; this.quad(this.bucket(t, x, z), [x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0], [0, 1, 0], x0 / r, -z1 / r, x1 / r, -z0 / r, K); }
  }
  // acrotère : bord de toit en saillie (ov), le toit est en creux derrière
  rim(style, x, top, z, w, d, ov, h, tint) {
    const o = ov + 0.45, W2 = w + ov * 2, D2 = d + ov * 2, y = top - h + 0.35;
    for (const s of [-1, 1]) { this.box(style, x, y, z + s * (d / 2 + ov - o / 2), W2, o, h, 0, 0, tint); this.box(style, x + s * (w / 2 + ov - o / 2), y, z, o, D2 - o * 2, h, 0, 0, tint); }
  }
  /* un niveau de tour : fût + relief en vraie géométrie, calé sur les travées de la texture */
  tower(style, x, y0, z, w, d, h, u, v, tint, o = {}) {
    this.box(style, x, y0, z, w, d, h, u, v, tint);
    const y1 = y0 + h, tr = o.trim || 'trim', tt = o.tint || tint, b = this.bucket(tr, x, z), S = STYLES[tr].m, T = Array.isArray(tt) ? tt : [tt, tt, tt];
    const pier = (cx, cz, nx, nz, pw, pd) => { // montant vertical : face avant et deux joues
      const tx = -nz, tz = nx, hw = pw / 2, A = [cx + tx * hw, cz + tz * hw], B = [cx - tx * hw, cz - tz * hw], n = (a, c) => [a[0], y0, a[1], c[0], y0, c[1], c[0], y1, c[1], a[0], y1, a[1]], f = (a) => [a[0] + nx * pd, a[1] + nz * pd];
      this.quad(b, n(f(B), f(A)), [nx, 0, nz], 0, 0, pw / S, h / S, T); this.quad(b, n(B, f(B)), [-tx, 0, -tz], 0, 0, pd / S, h / S, T); this.quad(b, n(f(A), A), [tx, 0, tz], 0, 0, pd / S, h / S, T);
    };
    if (o.piers) for (const [ax, az, dx, dz, nx, nz, L] of [[x - w / 2, z + d / 2, 1, 0, 0, 1, w], [x + w / 2, z - d / 2, -1, 0, 0, -1, w], [x + w / 2, z + d / 2, 0, -1, 1, 0, d], [x - w / 2, z - d / 2, 0, 1, -1, 0, d]])
      for (let s = 0; s <= L + 0.01; s += BAY * o.piers) { const q = Math.min(L - o.pw / 2, Math.max(o.pw / 2, s)); pier(ax + dx * q, az + dz * q, nx, nz, o.pw, o.pd); }
    if (o.belt) for (let y = y0 + FLOOR * o.belt; y < y1 - FLOOR * 2; y += FLOOR * o.belt) this.box(o.beltStyle || tr, x, y - (o.bh || 0.5), z, w + 0.5, d + 0.5, o.bh || 0.5, 0, 0, tt);
  }
  build(parent) {
    for (const b of this.buckets.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat(b.style)); m.castShadow = b.style !== 'roof'; m.receiveShadow = true; parent.add(m);
    }
    this.buckets.clear();
  }
  setNight(n) { for (const k in this.mats) if (this.mats[k].emissiveMap) this.mats[k].emissiveIntensity = 1.5 * n; }
}
