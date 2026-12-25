/* Spider-Man : balancement à la toile (pendule à corde de longueur fixe, élan conservé) en maintenant Espace en l'air,
   toujours vers l'endroit regardé (point visé, sinon façade dans la direction du regard), ramper et courir sur les murs, propulsion
   vers un point (clic droit bref), toiles qui collent les ennemis, traction, sens d'araignée (ralenti). */
import * as THREE from 'three';
import { Hero, GRAV } from './Hero.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBody, mats, paintTex, colle, bombe, anneau, bande, autour, bloc, TETE } from './body.js';
import { V, clamp, damp, dampA, canvas } from '../core/util.js';
import { gain } from '../core/save.js';

const n = V(), d = V(), f = V(), tmp = V(), hand = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
const SENSE = { k: 0.25, body: 0.5, world: 5, real: 30, cd: 18 }; // 6e sens : monde à x0,25 (lui à x0,5), 5 s de temps du monde (~20 s réelles), jamais plus de 30 s réelles
const TRICKS = [{ name: 'Salto avant', axis: V(1, 0, 0), sign: 1, tuck: true }, { name: 'Vrille', axis: V(0, 0, 1), sign: 1, tuck: false }, { name: 'Salto arrière', axis: V(1, 0, 0), sign: -1, tuck: true }, { name: 'Tour complet', axis: V(0, 1, 0), sign: 1, tuck: false }];

/* costume (2026-12-14) : toile en relief (bumpMap) sur le rouge, panneaux bleus sur les flancs du buste bordés de noir,
   toile du masque qui rayonne depuis le visage. */
function webLines(g, W, H, col, lw, x0 = 0, x1 = W) {
  g.strokeStyle = col; g.lineWidth = lw; const sx = W / 12, sy = H / 10;
  for (let x = 0; x <= W; x += sx) if (x >= x0 - 1 && x <= x1 + 1) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = sy / 2; y < H + sy; y += sy) { g.beginPath(); for (let x = 0; x <= W; x += sx) { if (x < x0 - 1 || x > x1 + 1) continue; x <= x0 + 1 ? g.moveTo(x, y) : g.quadraticCurveTo(x - sx / 2, y + sy * 0.32, x, y); } g.stroke(); }
}
function webTex(base, line) {
  return paintTex(256, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = base; g.fillRect(0, 0, W, H); } webLines(g, W, H, bump ? '#e0e0e0' : line, bump ? 3.2 : 2.2); webLines(g, W, H, bump ? '#ffffff' : 'rgba(255,160,160,.25)', 1); });
}
function torsoTex() { // u : 0 = dos, 0,5 = devant (buste retourné) ; bleu sur les flancs (u ~ 0,25 et 0,75)
  return paintTex(512, 256, (g, W, H, bump) => {
    const red = '#c41e2a', blue = '#1b3f8f';
    if (!bump) { g.fillStyle = red; g.fillRect(0, 0, W, H); }
    for (const c of [0.25, 0.75]) {
      const a = (c - 0.075) * W, b = (c + 0.075) * W;
      if (!bump) { g.fillStyle = blue; g.fillRect(a, 0, b - a, H); }
      g.strokeStyle = bump ? '#d8d8d8' : '#120a0c'; g.lineWidth = bump ? 6 : 4; g.beginPath(); g.moveTo(a, 0); g.lineTo(a, H); g.moveTo(b, 0); g.lineTo(b, H); g.stroke();
    }
    for (const [x0, x1] of [[0, 0.175], [0.325, 0.675], [0.825, 1]]) webLines(g, W, H, bump ? '#e0e0e0' : '#3a0508', bump ? 3.2 : 2.2, x0 * W, x1 * W);
  });
}
function maskTex() { // sphère : u = 0,25 devant, v = 1 en haut ; toile qui rayonne depuis le visage
  return paintTex(512, 256, (g, W, H, bump) => {
    if (!bump) { g.fillStyle = '#c41e2a'; g.fillRect(0, 0, W, H); }
    const cx = 0.25 * W, cy = 0.5 * H; g.strokeStyle = bump ? '#e6e6e6' : '#3a0508'; g.lineWidth = bump ? 3 : 2;
    for (const off of [-W, 0, W]) {
      for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; g.beginPath(); g.moveTo(cx + off, cy); g.lineTo(cx + off + Math.cos(a) * W * 0.6, cy + Math.sin(a) * H * 1.1); g.stroke(); }
      for (let r = 1; r < 9; r++) { g.beginPath(); for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2, rr = r * 0.07, sag = k % 1 === 0 ? 1 : 0.9; const x = cx + off + Math.cos(a) * W * rr * sag, y = cy + Math.sin(a) * H * rr * 1.8; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    }
  });
}

export class SpiderMan extends Hero {
  build() {
    const wt = webTex('#c41e2a', '#3a0508'), tt = torsoTex(), mt = maskTex();
    const red = mats.suit(0xffffff, { map: wt.map, bump: wt.bump, bumpScale: 2, r: 0.5, sheen: 0.2, sheenColor: 0xc41e2a });
    const torso = mats.suit(0xffffff, { map: tt.map, bump: tt.bump, bumpScale: 2, r: 0.5, sheen: 0.2, sheenColor: 0xc41e2a });
    const head = mats.suit(0xffffff, { map: mt.map, bump: mt.bump, bumpScale: 2, r: 0.45, sheen: 0.2, sheenColor: 0xc41e2a });
    const bt = paintTex(128, 128, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#1b3f8f'; g.fillRect(0, 0, W, H); } g.fillStyle = bump ? '#9a9a9a' : 'rgba(255,255,255,.05)'; for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 * 4; x < W; x += 8) g.fillRect(x, y, 3, 3); }, [4, 4]);
    const blue = mats.suit(0xffffff, { map: bt.map, bump: bt.bump, bumpScale: 0.8, r: 0.55 });
    const zone = { torso, head, hips: blue, thigh: blue, shin: red, foot: red, shoulder: red, arm: blue, fore: red, hand: red, neck: red };
    const r = makeBody((z) => zone[z] || red, { mince: 0.6, masque: 1 });
    // grandes lentilles blanches, cadre noir épais en goutte (forme plus marquée)
    const eyeM = new THREE.MeshPhysicalMaterial({ color: 0xf4f7ff, roughness: 0.08, clearcoat: 1, emissive: 0x99aacc, emissiveIntensity: 0.15, metalness: 0.1 }), rim = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.35 });
    for (const s of [-1, 1]) { // plaquées sur le masque
      const sh = (k) => { const q = new THREE.Shape(), P = (x, y) => [s * (0.006 + (x * 0.86 - 0.006) * k), y * k]; q.moveTo(...P(0, 0.03)); q.quadraticCurveTo(...P(0.045, 0.028), ...P(0.05, -0.004)); q.quadraticCurveTo(...P(0.03, -0.03), ...P(-0.01, -0.024)); q.quadraticCurveTo(...P(-0.03, 0), ...P(0, 0.03)); return q; }, on = { bone: 'head', zones: TETE }; on.lisse = bombe(r, s * 0.042, 0.046, 0.032, 0.026, { ...on, haut: 0.45 });
      colle(r, new THREE.ExtrudeGeometry(sh(0.92), { depth: 0.002, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 12 }), rim, s * 0.026, 0.044, 0.001, on);
      colle(r, new THREE.ShapeGeometry(sh(0.76), 14), eyeM, s * 0.026, 0.044, 0.0062, on);
    }
    // araignée noire sur la poitrine (corps en deux parties, 8 pattes coudées), grande araignée rouge dans le dos : plaquées sur le tissu
    const blk = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.4 }), redM = new THREE.MeshStandardMaterial({ color: 0xb01822, roughness: 0.45 });
    const spider = (y, s, m, back) => {
      const L = [], put = (g, x, y, rz = 0, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.rotateZ(rz); g.translate(x, y, 0); L.push(g); };
      put(new THREE.SphereGeometry(0.014, 12, 8), 0, 0.012, 0, 1, 1.2, 0.3); put(new THREE.SphereGeometry(0.018, 12, 8), 0, -0.022, 0, 0.9, 1.7, 0.3);
      for (let i = 0; i < 4; i++) for (const k of [-1, 1]) {
        const up = i < 2; put(new THREE.CylinderGeometry(0.0024, 0.0028, 0.042, 6).rotateZ(Math.PI / 2), k * 0.024, 0.016 - i * 0.008, k * (up ? 0.6 - i * 0.35 : -0.25 - (i - 2) * 0.35));
        put(new THREE.CylinderGeometry(0.0014, 0.0024, 0.047, 6).rotateZ(k * Math.PI / 2 * -1), k * 0.058, up ? 0.04 - i * 0.012 : -0.012 - (i - 2) * 0.025, k * (up ? 1.2 - i * 0.3 : -1.1 - (i - 2) * 0.3));
      }
      const g = mergeGeometries(L); g.scale(s, s, 1); colle(r, g, m, 0, y, 0.001, { back });
    };
    spider(0.35, 1.1, blk, false); spider(0.33, 1.8, redM, true);
    // lanceurs de toile aux poignets : bracelet, buse
    for (const side of ['L', 'R']) { anneau(r, 'fore' + side, ['fore'], mats.metal(0x9aa0a8), bande(-0.225, 0.03, 0.005)); autour(r, 'fore' + side, ['fore'], new THREE.Mesh(bloc(0.02, 0.026, 0.012), mats.metal(0x5a5f66)), Math.PI, -0.228, 0.008); }
    return r;
  }
  constructor(G, def) {
    super(G, def);
    this.st = 'ground'; this.A = V(); this.L = 20; this.swingCd = 0; this.aimT = 0; this.zipT = 0; this.zipTo = V(); this.senseCd = 0; this.bombCd = 0; this.pullCd = 0; this.spinCd = 0;
    this.webs = []; // toiles collées (traits du décor)
    this.wallUp = V(0, 1, 0); this.manual = false;
    this.shotCd = 0; this.trickT = 0; this.trickN = 0; this.catT = 0; this.combo4 = 0; this.sneakT = null; this.kickT = 0;
  }
  get powers() {
    const c = (t, m) => clamp(1 - t / m, 0, 1);
    return [{ k: '1', name: 'Toile explosive', ready: c(this.bombCd, 6) }, { k: '2', name: 'Attirer / faire tomber', ready: c(this.pullCd, 1.5) }, { k: '3', name: 'Toupie de toile', ready: c(this.spinCd, 5) }, { k: 'X', name: 'Figure (en l’air)', ready: this.trickT ? 0 : 1 }, { k: 'X', name: 'Catapulte (au sol, maintenu)', ready: 1, on: this.st === 'cat' }, { k: 'F', name: 'Sens d’araignée', ready: this.senseOn ? this.senseLeft() : c(this.senseCd, SENSE.cd), on: this.senseOn }];
  }
  onEnter() { this.st = this.ground ? 'ground' : 'air'; }
  onLeave() { if (this.senseOn) this.senseEnd(); }
  /* 6e sens : F l'active, F de nouveau l'arrête ; la recharge part de la fin. Le ralenti est redemandé à chaque image (il cesse seul
     si le héros change). Durée comptée en temps du monde : 5 s vues par les ennemis. */
  senseLeft() { return clamp(1 - Math.max(this.senseW / SENSE.world, this.senseR / SENSE.real), 0, 1); }
  senseStart() {
    const G = this.G; this.senseOn = true; this.senseW = this.senseR = 0; document.body.classList.add('sense');
    const p = V().copy(this.pos).setY(this.pos.y + 1.3); G.fx.dome(p, 16, 0.5, [1, 0.25, 0.2]); G.fx.ring(this.pos, 14, 0.4, [1, 0.35, 0.3]); G.rig.shake(0.25); G.audio.play('magic'); G.hud.bigText('Sixième sens');
  }
  senseEnd() { this.senseOn = false; this.senseCd = SENSE.cd; document.body.classList.remove('sense'); this.G.audio.play('whoosh', 0.8); }
  senseStep(dt) { const G = this.G; G.slow(SENSE.k, 0.15); this.senseW += dt * G.timeScale; this.senseR += dt; if (this.senseW >= SENSE.world || this.senseR >= SENSE.real) this.senseEnd(); }
  resetDyn() { super.resetDyn(); this.st = 'air'; this.trickT = 0; this.lock = null; } // retour au QG : plus de toile
  hud() {
    const sp = this.vel.length();
    return { speedLines: clamp((sp - 22) / 30, 0, 0.8), status: { swing: 'Balancement', wall: 'Mur', zip: 'Propulsion', zipk: 'Attaque', cat: 'Catapulte ' + Math.round(clamp(this.catT / 1.5, 0, 1) * 100) + ' %', air: this.trickT ? this.trickName : sp > 30 ? 'Chute libre' : '' }[this.st] || '', cross: this.G.input.down.aim ? 'aim' : this.G.rig.fp ? 'dot' : '', prompt: this.sneakT ? 'E : neutraliser en silence' : '' };
  }
  camInfo() {
    const sp = this.vel.length();
    return { dist: this.st === 'swing' ? 6.2 : this.st === 'wall' ? 5 : 4.4 + clamp(sp / 20, 0, 2), height: 1.5, fovAdd: clamp((sp - 10) * 0.45, 0, 18), shoulder: 0.55, follow: 18, roll: this.st === 'swing' ? clamp(-this.swingSide * 0.1, -0.12, 0.12) : 0 };
  }
  /* point d'accroche, toujours là où on regarde : d'abord le point visé par la caméra (au-dessus, entre 8 et 90 m) ;
     sinon une façade devant, dans la direction du regard. this.manual dit lequel des deux. */
  findAnchor() {
    const W = this.G.world.col, o = this.G.cam.position, dir = this.G.cam.getWorldDirection(tmp);
    const h = W.ray(o, dir, 110, false);
    if (h?.b && h.y > this.pos.y + 3) { const L = Math.hypot(h.x - this.pos.x, h.y - this.pos.y, h.z - this.pos.z); if (L > 8 && L < 90) { this.manual = true; return h; } }
    this.manual = false;
    const cf = this.camFwd(f).setY(0).normalize(), hs = Math.hypot(this.vel.x, this.vel.z);
    const D = d.copy(this.pos).addScaledVector(cf, 20 + hs * 0.45); D.y = this.pos.y + (this.pos.y > 70 ? 8 : this.pos.y > 40 ? 14 : 22); // plus haut on est, plus l'ancre est basse : on replonge
    const a = W.anchor(this.pos, D, cf, 75, 7, this.lastSide || 0);
    if (a) {
      const b = a.b, dx = Math.min(Math.abs(a.x - b.minx), Math.abs(b.maxx - a.x)), dz = Math.min(Math.abs(a.z - b.minz), Math.abs(b.maxz - a.z));
      if (dx < 1e-4 && dz < 1e-4) { if (Math.abs(a.x - b.minx) < Math.abs(b.maxx - a.x)) a.x = b.minx; else a.x = b.maxx; }
      else if (dx < dz) a.x = Math.abs(a.x - b.minx) < Math.abs(b.maxx - a.x) ? b.minx : b.maxx;
      else a.z = Math.abs(a.z - b.minz) < Math.abs(b.maxz - a.z) ? b.minz : b.maxz;
      this.lastSide = a.side;
    }
    return a;
  }
  attach(a, manual) {
    this.Avis = V(a.x, a.y, a.z); this.A.copy(this.Avis);
    if (!manual) { // pivot physique ramené sur l'axe du regard (la toile reste dessinée jusqu'à la façade) : on part là où on regarde, sans dériver vers les murs
      const hv = this.camFwd(d).setY(0).normalize();
      const rx = this.A.x - this.pos.x, rz = this.A.z - this.pos.z, along = rx * hv.x + rz * hv.z;
      this.A.x -= (rx - hv.x * along) * 0.8; this.A.z -= (rz - hv.z * along) * 0.8;
    }
    this.L = clamp(this.pos.distanceTo(this.A), 10, 110);
    // Lt : longueur qui garde 2,5 m sous les pieds au point bas ; la toile s'y enroule en douceur (pas de téléportation)
    const minY = this.G.world.floor(this.pos.x, this.pos.z, this.pos.y) + 2.5;
    this.Lt = Math.min(this.L, Math.max(8, this.A.y - minY)); this.Lmin = Math.max(8, this.Lt * 0.6);
    // la vitesse qui s'éloigne de l'ancre (surtout la chute d'un plongeon) passe dans le sens du balancement au lieu d'être perdue
    const rn = n.subVectors(this.pos, this.A).normalize(), vr = this.vel.dot(rn);
    if (vr > 0) {
      const sp = this.vel.length(); this.vel.addScaledVector(rn, -vr);
      if (this.vel.lengthSq() < 4) this.vel.copy(this.camFwd(d).setY(0).normalize()).addScaledVector(rn, -this.vel.dot(rn)); // presque à la verticale : élan vers le regard
      this.vel.setLength(sp); // élan gardé en entier (0,9 avant le 2026-12-14 : perte à chaque toile)
    }
    this.st = 'swing'; this.filT = this.t; this.trickT = 0; this.redir = 0; this.G.audio.play('web'); this.G.fx.web(this.Avis, n.subVectors(this.pos, this.Avis).setY(0).normalize(), 0.7, 0.9);
  }
  update(dt, I) {
    const G = this.G; this.t += dt; this.heal(dt);
    for (const k of ['swingCd', 'senseCd', 'bombCd', 'pullCd', 'spinCd']) this[k] = Math.max(0, this[k] - dt);
    this.swingSide = 0;
    this.shotCd = Math.max(0, this.shotCd - dt);
    // clic droit bref : propulsion vers le point visé, ou sur l'ennemi visé (coup de pied sauté) ; maintenu = viseur
    if (I.hit.aim) this.aimT = 0;
    if (I.down.aim) this.aimT += dt;
    if (I.up.aim && this.aimT < 0.25 && this.st !== 'swing' && this.st !== 'cat') { const t = this.aimedTarget(); if (t) this.zipKick(t); else this.zip(); }
    this.lockOn(dt, I);
    // clic droit + clic maintenu : rafale de toile (une couche par tir) ; clic seul : coups (le 4e est un coup de pied qui soulève)
    if (I.down.aim) { if (I.down.attack && !this.shotCd) this.webShot(); } else if (I.hit.attack) this.strike();
    if (I.hit.p1 && !this.bombCd) this.webBomb();
    if (I.hit.p2 && !this.pullCd) this.pull();
    if (I.hit.p3 && !this.spinCd) this.spin();
    // X bref en l'air : figure (X maintenu reste le plongeon)
    const flying = this.st === 'air' || this.st === 'swing';
    if (I.hit.descend) this.xT = flying ? 0 : null;
    if (I.down.descend && this.xT != null) this.xT += dt;
    if (I.up.descend) { if (this.xT != null && this.xT < 0.25 && !this.trickT && flying) this.startTrick(); this.xT = null; }
    // clic droit maintenu (viseur) + Espace : toile exactement sur le point visé
    if (I.hit.jump && I.down.aim && ['ground', 'air', 'wall', 'swing'].includes(this.st)) this.aimSwing();
    // E : neutralisation discrète d'un malfaiteur qui ne t'a pas vu
    this.sneakT = this.findSneak();
    if (I.hit.use && this.sneakT) this.takedown(this.sneakT);
    if (I.hit.special) { if (this.senseOn) this.senseEnd(); else if (!this.senseCd) this.senseStart(); }
    if (this.senseOn) this.senseStep(dt);
    this.senseK = damp(this.senseK ?? 1, this.senseOn ? SENSE.body : 1, 7, dt); if (this.senseK > 0.995) this.senseK = 1; // lui aussi ralentit, deux fois moins que le monde
    const fn = this['st_' + this.st]; fn.call(this, dt * this.senseK, I);
    // toiles collées aux ennemis et au décor
    for (const w of this.webs) { w.age = (w.age || 0) + dt; G.fx.fil(w.a, w.b, { age: w.age, mou: Math.min(1.2, w.age * w.age * 5), al: Math.min(1, w.t * 6), pince: 0.28, w: 0.011 }); } // tirés, puis ils se détendent et s'effacent
    this.webs = this.webs.filter((w) => (w.t -= dt) > 0);
  }
  st_ground(dt, I) {
    this.redir = 0; // virage du lâcher non fini : ne plie pas le saut suivant
    if (I.hit.descend) { this.st = 'cat'; this.catT = 0; this.vel.set(0, 0, 0); this.G.audio.play('web'); return; } // X maintenu : catapulte
    const hs = this.walk(dt, I, 9, 17, 50);
    if (I.hit.jump) { this.jump(I.down.boost ? 13 : 10.5); this.st = 'air'; this.swingCd = 0.25; }
    this.integrate(dt);
    if (!this.ground) this.st = 'air';
    // courir dans un mur en sprint : on y monte
    if (this.wall.b && I.ay > 0 && (I.down.boost || hs > 6)) return this.toWall();
    this.animate(dt, { mode: hs > 0.6 ? 'run' : 'idle' });
  }
  st_air(dt, I) {
    this.airSteer(I, 14, dt); // contrôle en l'air (S freine)
    const hs = Math.hypot(this.vel.x, this.vel.z); if (hs > 55) { const k = (55 + (hs - 55) * Math.exp(-2 * dt)) / hs; this.vel.x *= k; this.vel.z *= k; } // plafond progressif (coupure nette avant)
    if (hs > 1) this.yaw = dampA(this.yaw, Math.atan2(this.vel.x, this.vel.z), 6, dt);
    const dive = I.down.descend;
    // Espace maintenu en l'air : toile vers l'endroit regardé
    if (I.down.jump && !this.swingCd && !this.trickT && this.vel.y < 6) {
      const a = this.findAnchor();
      if (a) this.attach(a, this.manual);
    }
    if (this.st !== 'air') return;
    if (this.redir) { // changement de trajectoire au lâcher, étalé (pas de virage sec en une image)
      const step = Math.abs(this.redir) < 0.01 ? this.redir : this.redir * (1 - Math.exp(-10 * dt)), c = Math.cos(step), s = Math.sin(step), vx = this.vel.x;
      this.vel.x = vx * c + this.vel.z * s; this.vel.z = -vx * s + this.vel.z * c; this.redir -= step; if (Math.abs(this.redir) < 1e-3) this.redir = 0;
    }
    this.avoidWalls(dt, true);
    this.integrate(dt, GRAV * (dive ? 1.7 : 1));
    if (this.wall.b && !this.ground && (I.ay > 0 || this.wallHit > 6)) return this.toWall();
    if (this.ground) { this.st = 'ground'; this.trickT = 0; return; }
    if (this.trickT) return this.trickStep(dt);
    this.animate(dt, { mode: dive ? 'fly' : 'air', flyK: dive ? -0.9 : 1, noFall: true });
  }
  aimSwing() {
    const G = this.G, h = G.world.col.ray(G.cam.position, G.cam.getWorldDirection(tmp), 110, false);
    if (!h?.b || h.y < this.pos.y + 3 || Math.hypot(h.x - this.pos.x, h.y - this.pos.y, h.z - this.pos.z) > 110) return;
    if (this.st === 'ground') { this.jump(10.5); this.ground = false; }
    this.attach(h, true);
  }
  /* figures (X bref en l'air) : salto avant, salto arrière, vrille, tour complet ; 0,7 s ; à la fin, petit gain de vitesse et d'XP.
     La rotation est ajoutée après le lissage d'orientation (postQ), autour des hanches. */
  startTrick() {
    const T = TRICKS[this.trickN++ % TRICKS.length]; this.trick = T; this.trickName = T.name; this.trickT = 0.001; this.G.audio.play('whoosh', 0.7);
  }
  trickStep(dt) {
    this.integrate(dt);
    this.animate(dt, { mode: 'flip', tuck: this.trick.tuck, postQ: this.trickTurn(dt), noFall: true });
  }
  // avance la figure et renvoie sa rotation (aussi en balancement : la toile reste accrochée)
  trickTurn(dt) {
    const T = this.trick, D = 0.7; this.trickT += dt; const k = Math.min(1, this.trickT / D), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    Q2.setFromAxisAngle(T.axis, T.sign * e * Math.PI * 2);
    if (k >= 1) {
      this.trickT = 0; const hv = d.set(this.vel.x, 0, this.vel.z); if (hv.lengthSq() > 1) this.vel.addScaledVector(hv.normalize(), 3);
      gain(this.id, 3, 0); this.G.hud.toast(T.name + ' !');
    }
    return Q2;
  }
  // X maintenu au sol : deux toiles tendues devant, il recule et charge ; X relâché : catapulté dans la direction regardée
  st_cat(dt, I) {
    const G = this.G, cf = this.camFwd(f).setY(0).normalize(), right = tmp.set(-cf.z, 0, cf.x);
    this.catT += dt; const k = clamp(this.catT / 1.5, 0, 1);
    if (k < 1) this.pos.addScaledVector(cf, -1.4 * dt); // il recule en tendant les toiles
    const anchors = [-1, 1].map((s) => {
      const dir = n.copy(cf).addScaledVector(right, s * 0.8).normalize();
      const origin = hand.copy(this.pos).setY(this.pos.y + 1.2);
      return G.world.col.ray(origin, dir, 120, false);
    });
    this.yaw = dampA(this.yaw, Math.atan2(cf.x, cf.z), 12, dt);
    this.integrate(dt);
    this.animate(dt, { mode: 'land', aimL: 1, aimR: 1 });
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < anchors.length; i++) {
      const h = anchors[i]; if (!h) continue;
      const origin = hand.copy(this.pos).setY(this.pos.y + 1.2);
      this.rig[i === 0 ? 'handR' : 'handL'].getWorldPosition(origin);
      G.fx.fil(origin, d.set(h.x, h.y, h.z), { age: this.catT, mou: 0.8 * (1 - k), w: 0.016 }); // de plus en plus tendues
    }
    if (!I.down.descend) {
      const dir = this.camFwd(n); dir.y = Math.max(dir.y, 0.35); dir.normalize();
      if (anchors.every((h) => !h)) { this.st = 'ground'; this.catT = 0; G.hud.toast('Aucun immeuble devant pour tendre les toiles'); return; }
      this.vel.copy(dir).multiplyScalar(18 + 40 * k); this.st = 'air'; this.swingCd = 0.4; this.ground = false;
      G.audio.play('whoosh'); G.rig.shake(0.2 + k * 0.4); G.fx.ring(V().copy(this.pos).setY(this.pos.y + 0.2), 4 + k * 4, 0.4, [0.9, 0.95, 1]);
    }
  }
  st_swing(dt, I) {
    const G = this.G;
    if (this.L > this.Lt) this.L = Math.max(this.Lt, this.L - Math.min(12, (this.L - this.Lt) * 3 + 2) * dt); // enroulement progressif (25 m/s d'un coup avant)
    // gravité, pilotage latéral, élan au passage bas (le joueur sent l'accélération)
    this.vel.y -= GRAV * dt;
    n.subVectors(this.pos, this.A); const dist = n.length(); n.divideScalar(dist || 1);
    const w = this.wish(I), below = -n.y; // 1 = juste sous l'ancre
    this.vel.x += w.x * 9 * dt; this.vel.z += w.z * 9 * dt;
    const hv = d.set(this.vel.x, 0, this.vel.z), hs = hv.length();
    if (hs > 1 && below > 0.5) this.vel.addScaledVector(hv.divideScalar(hs), (I.down.boost ? 22 : 14) * dt * below);
    if (below > 0.3 && this.L > this.Lmin) this.L = Math.max(this.Lmin, this.L - 2.5 * dt); // la toile se rétracte un peu : on garde la vitesse
    // aide de trajectoire : en avançant, la vitesse latérale (vers la façade de l'ancre) s'amortit, on file dans l'axe de la caméra
    if (I.ay > 0) { const cf = this.camFwd(f).setY(0).normalize(), along = this.vel.x * cf.x + this.vel.z * cf.z, k = 1 - Math.exp(-3.5 * dt); this.vel.x -= (this.vel.x - cf.x * along) * k; this.vel.z -= (this.vel.z - cf.z * along) * k; }
    const vmax = Math.max(70, Math.sqrt(5 * GRAV * this.L) * 1.1), sp = this.vel.length(); if (sp > vmax) this.vel.multiplyScalar(vmax / sp); // assez haut pour boucler un tour complet
    this.avoidWalls(dt, false);
    this.integrate(dt, 0, { noGrav: true });
    // contrainte de corde
    n.subVectors(this.pos, this.A); const dd = n.length();
    if (dd > this.L) { n.divideScalar(dd); this.pos.copy(this.A).addScaledVector(n, this.L); const vr = this.vel.dot(n); if (vr > 0) this.vel.addScaledVector(n, -vr); }
    // côté du balancement (roulis de caméra)
    const right = tmp.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); this.swingSide = this.vel.dot(right);
    if (hs > 1) this.yaw = dampA(this.yaw, Math.atan2(this.vel.x, this.vel.z), 8, dt);
    // la toile ne lâche que quand Espace est relâché (saut d'élan) : ni angle, ni durée, ni mur, ni sol
    if (!I.down.jump) {
      this.st = 'air'; this.swingCd = 0.18;
      { // saut d'élan ; avec une direction (Z Q S D), la vitesse s'oriente jusqu'à 60° vers elle (changement de trajectoire)
        const w = this.wish(I);
        if (w.lengthSq() > 0.01) { const a = Math.atan2(this.vel.x, this.vel.z), want = Math.atan2(w.x, w.z); this.redir = clamp(Math.atan2(Math.sin(want - a), Math.cos(want - a)), -1.05, 1.05); } // tourné en ~0,3 s dans st_air
        this.vel.y += 6; this.vel.addScaledVector(d.set(this.vel.x, 0, this.vel.z).normalize(), 4);
      }
      G.audio.play('whoosh', 0.8); return;
    }
    if (this.ground && this.A.y > this.pos.y + 2) { this.L = Math.max(6, this.L - 18 * dt); this.Lt = Math.min(this.Lt, this.L); this.Lmin = Math.min(this.Lmin, this.L); } // au sol : la toile le soulève
    // corps aligné sur la toile visible : axe haut vers le point d'accroche, ventre dans le sens de la vitesse ; rotation lissée
    const up = tmp.subVectors(this.Avis, this.pos).normalize(), fw = d.copy(this.vel).addScaledVector(up, -this.vel.dot(up));
    let quat = null;
    if (fw.lengthSq() > 0.01) { fw.normalize(); const x = f.crossVectors(up, fw); quat = Q.setFromRotationMatrix(M4.makeBasis(x, up, fw)); }
    const lean = clamp(0.2 + this.vel.length() / 50 + clamp(-this.vel.y / 18, 0, 1) * 0.35, 0, 1); // le buste s'avance avec la vitesse et plonge quand l'élan retombe
    this.animate(dt, { mode: 'swing', swingK: clamp(this.vel.y / 20, -1, 1), swingLean: lean, quat, orientK: 9, postQ: this.trickT ? this.trickTurn(dt) : undefined });
    // toile tirée depuis la vraie main droite
    this.root.updateMatrixWorld(true); this.rig.handR.getWorldPosition(hand); G.fx.fil(hand, this.Avis, { age: this.t - this.filT, mou: Math.max(0, this.pos.distanceTo(this.A) < this.L - 0.5 ? 0.6 : 0.05) });
  }
  /* évitement des façades : si la trajectoire file vers un mur, la vitesse glisse le long de la façade avant le choc (même norme).
     En l'air, seulement en rasant (de face, il se pose sur le mur comme avant). */
  avoidWalls(dt, grazeOnly) {
    const sp = this.vel.length(); if (sp < 10) return;
    const dir = d.copy(this.vel).divideScalar(sp), look = Math.min(30, sp * 0.45), o = tmp.copy(this.pos).setY(this.pos.y + 1);
    const h = this.G.world.col.ray(o, dir, look, false); if (!h?.b || Math.abs(h.ny) > 0.5) return;
    const nx = h.nx, nz = h.nz, into = dir.x * nx + dir.z * nz; if (into > -0.05 || (grazeOnly && into < -0.6)) return;
    const k = 1 - Math.exp(-10 * (1 - h.t / look) * dt), vn = this.vel.x * nx + this.vel.z * nz;
    this.vel.x -= nx * vn * k; this.vel.z -= nz * vn * k;
    if (Math.hypot(this.vel.x, this.vel.z) < 2) { const r = this.G.camYaw; this.vel.x += -nz * Math.sign(Math.cos(r) * -nz + -Math.sin(r) * nx || 1) * 4; this.vel.z += nx * Math.sign(Math.cos(r) * -nz + -Math.sin(r) * nx || 1) * 4; } // de face : on part sur le côté
    this.vel.setLength(sp);
  }
  toWall() {
    const w = this.wall; if (!w.b || w.b.tag === 'tree') { this.st = this.ground ? 'ground' : 'air'; return; }
    this.redir = 0; this.wn = V(w.x, 0, w.z); this.wb = w.b; this.st = 'wall'; this.wallUp.set(0, 1, 0); this.vel.set(0, Math.max(0, this.vel.y * 0.3), 0); this.G.audio.play('webhit');
  }
  st_wall(dt, I) {
    const b = this.wb, wn = this.wn, side = tmp.set(-wn.z, 0, wn.x);
    if (I.hit.jump) { this.vel.copy(wn).multiplyScalar(10).setY(9); this.st = 'air'; this.swingCd = 0.2; this.yaw = Math.atan2(wn.x, wn.z); this.G.audio.play('jump'); return; }
    // haut / bas selon Z/S, côté selon Q/D (repère caméra projeté sur le mur)
    const run = I.down.boost ? 20 : 9;
    const camRight = d.set(Math.cos(this.G.camYaw), 0, -Math.sin(this.G.camYaw)), sx = I.ax * Math.sign(camRight.dot(side) || 1);
    this.vel.set(side.x * sx * run, I.ay * run, side.z * sx * run);
    this.pos.addScaledVector(this.vel, dt);
    // collé à la face : position projetée à r du mur
    const px = clamp(this.pos.x, b.minx, b.maxx), pz = clamp(this.pos.z, b.minz, b.maxz);
    if (wn.x) this.pos.x = (wn.x > 0 ? b.maxx : b.minx) + wn.x * this.r; else this.pos.z = (wn.z > 0 ? b.maxz : b.minz) + wn.z * this.r;
    const off = wn.x ? Math.abs(this.pos.z - pz) : Math.abs(this.pos.x - px);
    if (off > 0.4) { this.st = 'air'; return; } // coin dépassé
    if (this.pos.y + 1.2 > b.maxy) { this.pos.y = b.maxy + 0.05; this.pos.addScaledVector(wn, -1.2); this.vel.set(-wn.x * 3, 4, -wn.z * 3); this.st = 'air'; return; } // passage sur le toit
    const fl = this.G.world.floor(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= fl && I.ay < 0) { this.pos.y = fl; this.st = 'ground'; return; }
    this.pos.y = Math.max(this.pos.y, fl);
    this.yaw = Math.atan2(-wn.x, -wn.z); this.ground = false;
    // orienté vers là où il va : tête dans le sens du déplacement sur le mur, ventre contre la façade
    if (this.vel.lengthSq() > 1) this.wallUp.lerp(f.copy(this.vel).normalize(), 1 - Math.exp(-10 * dt));
    this.wallUp.addScaledVector(wn, -this.wallUp.dot(wn)); if (this.wallUp.lengthSq() < 0.01) this.wallUp.set(0, 1, 0); this.wallUp.normalize();
    const fw = d.copy(wn).negate(), x = f.crossVectors(this.wallUp, fw);
    this.animate(dt, { mode: 'crawl', cadence: 4 + this.vel.length() * 1.2, quat: Q.setFromRotationMatrix(M4.makeBasis(x, this.wallUp, fw)), orientK: 12 });
    this.root.position.addScaledVector(wn, -0.15);
  }
  zip() {
    const G = this.G, o = G.cam.position, dir = G.cam.getWorldDirection(tmp), h = G.world.col.ray(o, dir, 90, true);
    if (!h) return;
    this.zipTo.set(h.x + h.nx * 0.6, h.y + Math.max(0, h.ny) * 0.2, h.z + h.nz * 0.6); this.zipN = V(h.nx, h.ny, h.nz); this.zipB = h.b;
    this.st = 'zip'; this.zipT = 0; G.audio.play('zip');
  }
  st_zip(dt, I) {
    this.zipT += dt; d.subVectors(this.zipTo, this.pos); const L = d.length();
    hand.copy(this.pos).setY(this.pos.y + 1.6); this.G.fx.fil(hand, this.zipTo, { age: this.zipT });
    if (L < 1.2 || this.zipT > 3) {
      if (this.zipN.y > 0.5) { this.vel.set(0, 0, 0); this.st = 'air'; } // toit : on s'y pose
      else if (this.zipB) { this.wall.x = this.zipN.x; this.wall.z = this.zipN.z; this.wall.b = this.zipB; this.toWall(); } // mur
      else this.st = 'air';
      if (I.down.jump) { this.vel.copy(this.camFwd(f)).multiplyScalar(18).setY(16); this.st = 'air'; this.G.audio.play('whoosh'); } // propulsion
      return;
    }
    this.vel.copy(d).divideScalar(L).multiplyScalar(Math.min(48, 20 + this.zipT * 60));
    this.integrate(dt, 0, { noGrav: true });
    this.yaw = Math.atan2(d.x, d.z);
    this.animate(dt, { mode: 'swing', swingK: 0.5 });
  }
  aimedTarget() { const G = this.G; return this.lock || G.combat.pick(G.cam.position, G.cam.getWorldDirection(V()), 70, 0.06); }
  // à portée et pas derrière un mur
  seen(t) {
    const G = this.G, o = G.cam.position, v = t.center(V()).sub(o), L = v.length(); if (L > 70) return false;
    const h = G.world.col.ray(o, v.divideScalar(L || 1), L, false); return !h || h.t > L - 1.5;
  }
  // clic droit maintenu : la caméra s'accroche à l'ennemi visé ; un grand coup de souris le lâche pour en viser un autre
  lockOn(dt, I) {
    if (!I.down.aim) { this.lock = null; this.flick = this.lockWait = 0; return; }
    const G = this.G; this.lockWait = Math.max(0, (this.lockWait || 0) - dt);
    this.flick = (this.flick || 0) * Math.exp(-8 * dt) + Math.abs(I.dx || 0) + Math.abs(I.dy || 0);
    if (this.lock && this.flick > 150) { this.lock = null; this.flick = 0; this.lockWait = 0.35; }
    if (this.lock && (this.lock.dead || !this.seen(this.lock))) this.lock = null;
    if (!this.lock && !this.lockWait && this.aimT > 0.25) { /* un clic droit bref reste la propulsion */ const t = G.combat.pick(G.cam.position, G.cam.getWorldDirection(V()), 70, 0.15); if (t && this.seen(t)) this.lock = t; }
    if (!this.lock) return;
    const v = this.lock.center(V()).sub(G.cam.position).normalize();
    G.camYaw = dampA(G.camYaw, Math.atan2(-v.x, -v.z), 14, dt);
    G.camPitch += (Math.asin(clamp(v.y, -1, 1)) - G.camPitch) * (1 - Math.exp(-14 * dt));
  }
  /* 6e sens à l'écran : bords rougis, ondes autour de la tête, triangle sur chaque menace (rempli quand elle va frapper), jauge du temps restant */
  senseHud(g, W, H, s) {
    const G = this.G, left = this.senseLeft(), P = (v) => { const c = v.project(G.cam); return c.z > 1 ? null : { x: (c.x + 1) / 2 * W, y: (1 - c.y) / 2 * H }; };
    const beat = 0.5 + 0.5 * Math.sin(this.senseR * 5), gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
    gr.addColorStop(0, 'rgba(60,0,8,0)'); gr.addColorStop(1, `rgba(70,2,12,${0.5 + beat * 0.12})`); g.save(); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
    const head = G.rig.fp ? null : P(V().copy(this.pos).setY(this.pos.y + 1.95));
    if (head) for (let i = 0; i < 7; i++) { // traits ondulés qui rayonnent de la tête
      const a = -Math.PI * (0.12 + 0.76 * i / 6), L = (30 + 12 * beat) * s; g.strokeStyle = `rgba(255,${90 + 60 * beat},80,.85)`; g.lineWidth = 2.5 * s; g.beginPath();
      for (let k = 0; k <= 10; k++) { const r = 20 * s + L * k / 10, o = Math.sin(k * 1.5 - this.senseR * 9) * 3.5 * s, x = head.x + Math.cos(a) * r - Math.sin(a) * o, y = head.y + Math.sin(a) * r + Math.cos(a) * o; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    }
    for (const t of G.combat.targets) {
      if (t.dead || t.friendly || t.aware === false || !t.pos || t.pos.distanceTo(this.pos) > 70) continue; const q = P(t.center(V()).add(V(0, 1.5, 0))); if (!q) continue;
      const hot = t.cd < 0.6 && !(t.stunT > 0) && !(t.webT > 0), r = (hot ? 15 : 11) * s; g.strokeStyle = g.fillStyle = '#ff3b30'; g.lineWidth = 2.5 * s;
      g.beginPath(); g.moveTo(q.x - r, q.y - r * 1.5); g.lineTo(q.x + r, q.y - r * 1.5); g.lineTo(q.x, q.y); g.closePath(); hot ? g.fill() : g.stroke();
    }
    const y = H * 0.17, w = 190 * s; g.lineWidth = 4 * s; g.strokeStyle = 'rgba(10,8,10,.6)'; g.beginPath(); g.moveTo(W / 2 - w, y); g.lineTo(W / 2 + w, y); g.stroke();
    g.strokeStyle = left < 0.2 ? '#ff3b30' : '#f4ede0'; g.beginPath(); g.moveTo(W / 2 - w * left, y); g.lineTo(W / 2 + w * left, y); g.stroke(); g.restore();
  }
  // en visée : un point sur chaque ennemi visible, un cadre sur celui qui est verrouillé
  overlay(g, W, H, s) {
    const G = this.G; if (this.senseOn) this.senseHud(g, W, H, s); if (!G.input.down.aim) return;
    g.save(); g.strokeStyle = '#0b0b0f';
    for (const t of G.combat.targets) {
      if (t.dead || t.friendly || !this.seen(t)) continue;
      const c = t.center(V()).project(G.cam); if (c.z > 1 || Math.abs(c.x) > 1 || Math.abs(c.y) > 1) continue;
      const x = (c.x + 1) / 2 * W, y = (1 - c.y) / 2 * H, on = t === this.lock;
      g.fillStyle = on ? '#ff3b30' : '#ffffff'; g.lineWidth = 2 * s; g.beginPath(); g.arc(x, y, (on ? 6 : 4) * s, 0, Math.PI * 2); g.fill(); g.stroke();
      if (on) { const r = 22 * s; g.strokeStyle = '#ff3b30'; g.lineWidth = 3 * s; g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + a * r, y + b * r * 0.45); g.lineTo(x + a * r, y + b * r); g.lineTo(x + a * r * 0.45, y + b * r); } g.stroke(); g.strokeStyle = '#0b0b0f'; }
    }
    g.restore();
  }
  // tir de toile : une couche par tir (enchaînables) ; l'ennemi poussé dans le sens du tir se colle au mur ou au plafond proche
  webShot() {
    const G = this.G, t = this.aimedTarget(); G.audio.play('web'); this.shotCd = 0.16;
    this.root.updateMatrixWorld(true); this.rig.handR.getWorldPosition(hand);
    if (t) {
      const c = t.center(V()), dir = V().subVectors(c, hand).normalize();
      if (t.webHit) t.webHit(1, dir); else t.web?.(6);
      this.webs.push({ a: hand.clone(), b: c, t: 0.25 }); G.fx.web(c, V().copy(dir).negate(), 0.75, 0.5); G.fx.sparks(c, 7, [0.9, 0.95, 1], 7, 0.3, 0.2);
    } else { const dir = G.cam.getWorldDirection(V()), h = G.world.col.ray(G.cam.position, dir, 70, true); if (h) { this.webs.push({ a: hand.clone(), b: V(h.x, h.y, h.z), t: 0.25 }); G.fx.web(V(h.x, h.y, h.z), V(h.nx, h.ny, h.nz), 0.7, 1.2); } }
    this.punchT = 0.001; this.punchSide = 'R';
  }
  // coups : dégâts x1,5 sur un ennemi déjà pris dans la toile ; le 4e coup est un coup de pied qui soulève (à coller ensuite au plafond ou au mur)
  strike() {
    const G = this.G, fw = tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), at = d.copy(this.pos).addScaledVector(fw, 1.4).setY(this.pos.y + 1.2);
    const webbed = G.combat.near(at, 2.5).some((t) => t.webLayers > 0), k = webbed ? 1.5 : 1;
    if (++this.combo4 % 4 === 0) { this.kickT = 0.001; const n2 = G.combat.hit(at, 2.5, 30 * k, fw.clone().multiplyScalar(8).setY(14), this); G.audio.play(n2 ? 'punch' : 'whoosh'); G.fx.slash(V().copy(this.pos).setY(this.pos.y + 0.7), this.yaw, 1, this.def.color, 1.9); }
    else this.melee(24 * k, 2.3, 12);
  }
  // clic droit bref sur un ennemi : propulsion sur lui à la toile, coup de pied sauté, rebond en arrière
  zipKick(t) { this.zipT = 0; this.zipTarget = t; this.st = 'zipk'; this.G.audio.play('zip'); }
  st_zipk(dt, I) {
    const G = this.G, t = this.zipTarget; this.zipT += dt;
    if (!t || t.dead || this.zipT > 1.5) { this.st = 'air'; return; }
    const c = t.center(f); d.subVectors(c, this.pos).setY(c.y - this.pos.y - 1); const L = d.length();
    if (L < 1.7) {
      d.divideScalar(L || 1); t.hurt(40 * (t.webLayers > 0 ? 1.5 : 1), V(d.x * 20, 8, d.z * 20), this, 'melee', c.clone()); t.stun?.(1.5);
      this.vel.set(-d.x * 7, 9, -d.z * 7); this.st = 'air'; this.swingCd = 0.3; this.kickT = 0.001; G.rig.shake(0.5); G.audio.play('punch'); G.fx.impact(c, d, this.def.color, 1.5); return;
    }
    this.vel.copy(d).divideScalar(L).multiplyScalar(Math.min(42, 18 + this.zipT * 70));
    this.integrate(dt, 0, { noGrav: true });
    this.yaw = Math.atan2(d.x, d.z);
    this.animate(dt, { mode: 'fly', flyK: 0.6, kick: 0.5 });
    this.root.updateMatrixWorld(true); this.rig.handR.getWorldPosition(hand); G.fx.fil(hand, c, { pince: 0.25 });
  }
  // malfaiteur qui ne t'a pas vu, à portée : tu es au-dessus de lui (perché) ou dans son dos
  findSneak() {
    if (this.st === 'swing' || this.st === 'zipk' || this.st === 'cat') return null;
    for (const t of this.G.combat.near(this.pos, 16)) {
      if (t.aware !== false || t.d?.machine || t.pin) continue;
      const dx = this.pos.x - t.pos.x, dz = this.pos.z - t.pos.z, hd = Math.hypot(dx, dz), dy = this.pos.y - t.pos.y;
      const above = dy > 3 && hd < 9, behind = Math.abs(dy) < 2 && hd < 3 && (dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw)) / (hd || 1) < -0.3;
      if (above || behind) return t;
    }
    return null;
  }
  takedown(t) {
    const G = this.G; this.root.updateMatrixWorld(true); this.rig.handR.getWorldPosition(hand);
    if (this.pos.y - t.pos.y > 3) t.hang(V().copy(this.pos).setY(this.pos.y + 0.3)); // tiré vers le haut, pendu la tête en bas
    else { t.webLayers = 4; t.webHit(1, null); } // dans le dos : emballé d'un coup
    this.webs.push({ a: hand.clone(), b: t.center(V()), t: 0.5 }); this.punchT = 0.001; G.audio.play('zip'); gain(this.id, 10, 1); G.hud.toast('Neutralisé en silence');
  }
  webBomb() {
    const G = this.G; this.bombCd = 6; const dir = this.camFwd(V()), at = V().copy(this.pos).addScaledVector(dir, 14); at.y = Math.max(at.y, this.pos.y + 1);
    const h = G.world.col.ray(V().copy(this.pos).setY(this.pos.y + 1.4), dir, 25, true); if (h) at.set(h.x, h.y, h.z);
    if (this.lock) this.lock.center(at);
    G.audio.play('web'); G.fx.sparks(at, 50, [0.9, 0.95, 1], 16, 0.5, 0.35); G.fx.ring(at, 9, 0.5, [0.9, 0.95, 1]); G.fx.dome(at, 7, 0.4, [0.8, 0.9, 1]); G.fx.light(at, 0xdfe8ff, 16, 0.25); G.rig.shake(0.3);
    this.webs.push({ a: V().copy(this.pos).setY(this.pos.y + 1.4), b: at.clone(), t: 0.3 }); // explosion de toile : trois étoiles croisées et des fils tirés vers le sol
    for (const nn of [V(0, 1, 0), V(1, 0.2, 0).normalize(), V(0, 0.2, 1).normalize()]) G.fx.web(at, nn, 4.5, 1.1);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, x = at.x + Math.cos(a) * 6, z = at.z + Math.sin(a) * 6; this.webs.push({ a: at.clone(), b: V(x, G.world.floor(x, z, at.y + 1), z), t: 0.9 }); }
    for (const t of G.combat.near(at, 9)) { if (t.webHit) t.webHit(2, d.subVectors(t.center(f), at).normalize()); else t.web?.(7); } // plusieurs ennemis, collés aux surfaces proches
  }
  // 2 : ennemi loin (> 8 m) attiré vers soi ; proche : toile aux jambes, il est déséquilibré et tombe
  pull() {
    const G = this.G, t = this.aimedTarget() || G.combat.near(this.pos, 30)[0]; this.pullCd = 1.5; if (!t) return;
    const c = t.center(V()); hand.copy(this.pos).setY(this.pos.y + 1.4); G.audio.play('zip');
    if (c.distanceTo(this.pos) > 8 || !t.trip) { this.webs.push({ a: hand.clone(), b: c, t: 0.35 }); t.hurt(15, d.subVectors(this.pos, c).normalize().multiplyScalar(18).setY(6), this, 'pull', c); t.web?.(2); }
    else { const feet = V().copy(t.pos).setY(t.pos.y + 0.2); this.webs.push({ a: hand.clone(), b: feet, t: 0.35 }); t.trip(d.subVectors(this.pos, t.pos).setY(0).normalize()); t.hurt(8, null, this, 'pull', feet); }
  }
  spin() {
    const G = this.G; this.spinCd = 5; G.audio.play('whoosh');
    const at = V().copy(this.pos).setY(this.pos.y + 1);
    if (this.lock) { this.lock.center(at); this.webs.push({ a: V().copy(this.pos).setY(this.pos.y + 1.4), b: at.clone(), t: 0.3 }); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; this.webs.push({ a: at.clone(), b: V(at.x + Math.cos(a) * 5, at.y, at.z + Math.sin(a) * 5), t: 0.45 }); }
    G.fx.web(at, V(0, 1, 0), 5, 0.6); G.fx.ring(at, 5.5, 0.35, [0.9, 0.95, 1], V(0, 1, 0)); for (const s of [-1, 1]) G.fx.slash(at, this.yaw + s, s, [1, 1, 1], 2.4);
    G.combat.hit(at, 5, 30, V(0, 8, 0), this);
    for (const t of G.combat.near(at, 6)) { if (t.webHit) t.webHit(1, d.subVectors(t.center(f), at).normalize()); else t.web?.(3); }
  }
  /* vue 1re personne (2026-12-15) : tissu du masque sur les bords, deux grandes lentilles en goutte qui se rejoignent au nez,
     cerclage noir seulement côté extérieur (plus d'ellipses qui se croisent au milieu), voile blanc léger sur les bords des
     lentilles. Dessiné une fois par taille d'écran sur un canevas à part. */
  drawMask(g, W, H, s) {
    if (!this.maskC || this.maskC.width !== W || this.maskC.height !== H) {
      const c = this.maskC = canvas(W, H), m = c.getContext('2d');
      const lens = (sx) => { const p = new Path2D(); p.ellipse(W / 2 + sx * W * 0.26, H * 0.5, W * 0.34, H * 0.56, sx * -0.22, 0, Math.PI * 2); return p; };
      const L = [lens(-1), lens(1)];
      m.fillStyle = 'rgba(14,6,8,.96)'; m.fillRect(0, 0, W, H); // tissu
      m.save(); m.globalCompositeOperation = 'destination-out'; m.filter = `blur(${Math.round(10 * s)}px)`; for (const p of L) m.fill(p); m.restore();
      for (let k = 0; k < 2; k++) { // cerclage : seulement la partie hors de l'autre lentille
        m.save(); const clip = new Path2D(); clip.rect(0, 0, W, H); clip.addPath(L[1 - k]); m.clip(clip, 'evenodd');
        m.lineWidth = 18 * s; m.strokeStyle = 'rgba(6,6,8,.9)'; m.stroke(L[k]); m.restore();
      }
      m.save(); m.clip(L[0]); const gr = m.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.62); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(225,232,245,.28)'); m.fillStyle = gr; m.fillRect(0, 0, W, H); m.restore();
      m.save(); m.clip(L[1]); m.fillStyle = gr; m.fillRect(0, 0, W, H); m.restore();
    }
    g.drawImage(this.maskC, 0, 0);
  }

}
