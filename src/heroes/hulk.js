/* Hulk : 2,6 m, très résistant. Saut géant chargé (maintenir Espace puis relâcher : on franchit des tours), atterrissage qui
   fissure le sol et projette tout, escalade des murs en y plantant les doigts, coups dévastateurs (clic), frappe au sol (1),
   applaudissement (2 : onde de choc), soulever et lancer une voiture (3), rage (F). */
import * as THREE from 'three';
import { Hero, GRAV } from './Hero.js';
import { makeBody, mats, paintTex, face, hair as cheveux, sst, anneau, moule, OEIL } from './body.js';
import { V, clamp, damp, dampA } from '../core/util.js';

const t1 = V(), t2 = V();
// peau : vert irrégulier, ombres des muscles, veines en relief
const skinTex = (rep) => paintTex(256, 256, (g, W, H, bump) => {
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  if (!bump) { g.fillStyle = '#44782f'; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { const x = rnd() * W, y = rnd() * H, r = 10 + rnd() * 30, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rnd() < 0.5 ? 'rgba(30,70,20,.35)' : 'rgba(95,140,60,.15)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } }
  g.strokeStyle = bump ? '#d0d0d0' : 'rgba(40,90,40,.55)'; g.lineCap = 'round';
  for (let i = 0; i < 14; i++) { let x = rnd() * W, y = rnd() * H, a = rnd() * 6.28; g.lineWidth = bump ? 3 : 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { a += (rnd() - 0.5) * 1.2; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
}, rep);
// pantalon violet déchiré, effiloché
const pantsTex = () => paintTex(256, 256, (g, W, H, bump) => {
  if (!bump) { g.fillStyle = '#4a2a6a'; g.fillRect(0, 0, W, H); g.globalAlpha = 0.25; for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < 0.5 ? '#2a1640' : '#6a4a8a'; g.fillRect(Math.random() * W, Math.random() * H, 1, 3); } g.globalAlpha = 1; }
  g.fillStyle = bump ? '#505050' : 'rgba(20,10,30,.6)'; for (let i = 0; i < 7; i++) { const x = Math.random() * W, y = Math.random() * H; g.beginPath(); g.ellipse(x, y, 6 + Math.random() * 10, 2 + Math.random() * 3, Math.random(), 0, 7); g.fill(); } // accrocs
}, [2, 2]);

export class Hulk extends Hero {
  build() {
    // corps (2026-12-15) : peau marbrée à veines en relief, visage furieux, cheveux en épis, mains et pieds énormes, pantalon déchiré
    const sk = skinTex([2, 2]), pt = pantsTex();
    const skin = new THREE.MeshPhysicalMaterial({ color: 0xcfd8c8, map: sk.map, bumpMap: sk.bump, bumpScale: 2.5, roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color(0x2a4a20), clearcoat: 0.1 });
    const pants = mats.suit(0xffffff, { map: pt.map, bump: pt.bump, bumpScale: 2, r: 0.85, cc: 0 });
    const zone = { torso: skin, head: skin, jaw: skin, neck: skin, shoulder: skin, arm: skin, fore: skin, hand: skin, hips: pants, thigh: pants, shin: skin, foot: skin };
    const r = makeBody((z) => zone[z], { colosse: 1.2, scale: 1.42, pieds: true, corps: false });
    face(r, skin, 0x14140f, { iris: '#5c7a2c', frown: 1.1, fond: '#44782f', levre: 'rgba(38,66,30,.55)' }); // sourcils froncés
    cheveux(r, 0x14140f, (p, a) => 0.012 + 0.016 * sst(0.06, 0.15, p.y), { meche: 0.011, rough: 0.6 }); // épis
    this.eyeM = new THREE.MeshBasicMaterial({ color: 0x9cff70, transparent: true, opacity: 0 }); // yeux qui brillent pendant la rage
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(OEIL * 1.02, 16, 12), this.eyeM); e.position.copy(r.eye(s)); r.head.add(e); }
    for (const m of [r.handL, r.handR]) m.scale.setScalar(1.15);
    for (const side of ['L', 'R']) moule(r, 'shin' + side, ['shin', 'thigh'], pants, (p) => { const a = Math.atan2(p.x, p.z), b = -0.13 - 0.035 * Math.sin(a * 5 + 1) - 0.028 * Math.sin(a * 11); return p.y > 0.1 || p.y < b - 0.03 ? -1 : sst(b, b + 0.01, p.y); }, 0.012, { side: side === 'L' ? -1 : 1 }); // bas du pantalon déchiré
    anneau(r, 'hips', ['hips', 'torso'], mats.cloth(0x4a3a24), Array.from({ length: 9 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [0.1 - Math.cos(a) * 0.012, 0.006 + Math.sin(a) * 0.012 * (i ? 1 : 0)]; }).slice(0, 5), { seg: 56 });
    return r;
  }
  constructor(G, def) { super(G, def); this.r = 0.75; this.h = 2.6; this.armor = 0.35; this.charge = 0; this.rage = 0; this.cdPound = 0; this.cdClap = 0; this.st = 'ground'; }
  get powers() {
    const c = (t, m) => clamp(1 - t / m, 0, 1);
    return [{ k: 'Espace', name: 'Saut géant (maintenir)', ready: this.ground ? 1 : 0, on: this.charge > 0 }, { k: '1', name: 'Frappe au sol', ready: c(this.cdPound, 4) }, { k: '2', name: 'Applaudissement', ready: c(this.cdClap, 5) }, { k: '3', name: this.held ? 'Lancer (clic)' : 'Soulever une voiture', ready: 1, on: !!this.held }, { k: 'F', name: 'Rage', ready: this.rage > 0 ? 0 : 1, on: this.rage > 0 }];
  }
  onLeave() { if (this.held) this.throwCar(5); }
  hud() { const sp = this.vel.length(); return { speed: sp, speedLines: clamp((sp - 25) / 40, 0, 0.7), status: this.st === 'wall' ? 'Escalade' : this.charge > 0 ? `Saut ${Math.round(this.charge / 1.2 * 100)} %` : this.rage > 0 ? 'Rage' : '', cross: this.G.rig.fp ? 'dot' : '' }; }
  camInfo() { const sp = this.vel.length(); return { dist: 6.5 + clamp(sp / 25, 0, 4), height: 2.6, fovAdd: clamp((sp - 15) * 0.4, 0, 18), shoulder: 0.8, follow: 14 }; }
  eye(out) { return out.copy(this.pos).setY(this.pos.y + 2.45); }
  pow() { return 1 * (this.rage > 0 ? 2 : 1); }
  update(dt, I) {
    const G = this.G; this.t += dt; this.heal(dt * 1.5);
    this.cdPound = Math.max(0, this.cdPound - dt); this.cdClap = Math.max(0, this.cdClap - dt);
    if (this.rage > 0) { this.rage -= dt; this.speedMul = 1.3; this.armor = 0.6; for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, h = Math.random() * 2.6; G.fx.add.emit(this.pos.x + Math.cos(a) * 0.9, this.pos.y + h, this.pos.z + Math.sin(a) * 0.9, 0, 1.5 + Math.random() * 2, 0, 0.6, 0.3, 0.05, 0.45, 1, 0.3, 0.7, 0, 0); } /* aura verte qui monte */ if (this.rage <= 0) { this.speedMul = 1; this.armor = 0.35; this.rageCd = 15; } }
    this.rageCd = Math.max(0, (this.rageCd || 0) - dt);
    if (I.hit.special && this.rage <= 0 && !this.rageCd) { this.rage = 8; this.roarT = 1.1; G.audio.play('smash'); G.hud.bigText('Rage'); G.rig.shake(0.8); G.fx.ring(this.pos, 14, 0.7, [0.5, 1, 0.4]); G.fx.ring(t1.copy(this.pos).setY(this.pos.y + 2.2), 6, 0.5, [0.6, 1, 0.5], t2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).clone()); G.world.react?.(this.pos, 6, 12, this); }
    this.eyeM.opacity = this.rage > 0 ? 0.9 : 0; this.roarT = Math.max(0, (this.roarT || 0) - dt);
    if (I.hit.p3) { if (this.held) this.throwCar(55); else if (!this.grabCar(7)) G.hud.toast('Aucune voiture à portée'); }
    if (I.hit.attack) { if (this.held) this.throwCar(55); else this.smash(); }
    if (I.hit.p1 && !this.cdPound && this.ground) this.pound();
    if (I.hit.p2 && !this.cdClap) this.clap();
    this['st_' + this.st](dt, I);
    this.carry();
    if (this.held) { this.rig.armL.rotation.x = -3; this.rig.armR.rotation.x = -3; }
  }
  st_ground(dt, I) {
    const hs = this.walk(dt, I, 11, 21, 30);
    if (I.down.jump && this.ground) this.charge = Math.min(1.2, this.charge + dt); // charge du saut
    if (I.up.jump && this.charge > 0) {
      const k = this.charge / 1.2, f = this.camFwd(t1).setY(0).normalize();
      this.vel.copy(f).multiplyScalar(14 + 46 * k).setY(14 + 30 * k); this.ground = false; this.charge = 0;
      G_dust(this, 14); this.G.audio.play('smash'); this.G.rig.shake(0.4); this.st = 'air'; this.G.world.react?.(this.pos, 4, 15, this);
    }
    this.integrate(dt);
    if (!this.ground && this.st === 'ground') this.st = 'air';
    if (this.wall.b && I.ay > 0 && this.wall.b.tag !== 'tree' && this.wall.b.maxy - this.pos.y > 3) { this.toWall(); return; }
    // posture voûtée, bras écartés et lourds ; rugissement au déclenchement de la rage (bras ouverts, tête en arrière)
    const adj = this.roarT > 0 ? { armL: [-0.7, 0, -1.2], armR: [-0.7, 0, 1.2], foreL: [-1.3, 0, 0], foreR: [-1.3, 0, 0], head: [-0.6, 0, 0], spine: [-0.25, 0, 0], chest: [-0.15, 0, 0] }
      : { spine: [0.28, 0, 0], head: [-0.32, 0, 0], armL: [0.1, 0, -0.22], armR: [0.1, 0, 0.22], foreL: [-0.25, 0, 0], foreR: [-0.25, 0, 0], thighL: [-0.1, 0, 0.08], thighR: [-0.1, 0, -0.08], shinL: [0.15, 0, 0], shinR: [0.15, 0, 0], lift: -0.05 };
    this.animate(dt, { mode: this.charge > 0 ? 'land' : hs > 0.6 ? 'run' : 'idle', cadence: 1.6 + hs * 0.7, adj });
  }
  st_air(dt, I) {
    this.airSteer(I, 6, dt);
    const hs = Math.hypot(this.vel.x, this.vel.z); if (hs > 1) this.yaw = dampA(this.yaw, Math.atan2(this.vel.x, this.vel.z), 4, dt);
    this.integrate(dt, GRAV * 0.85);
    if (this.wall.b && this.wall.b.tag !== 'tree' && this.wall.b.maxy - this.pos.y > 3) { this.toWall(); return; }
    if (this.ground) { this.st = 'ground'; return; }
    this.animate(dt, { mode: 'air' });
  }
  onLand(v) { // atterrissage : fissure, onde, tout vole
    if (v < 14) return; const G = this.G, k = clamp(v / 40, 0.4, 1.6);
    G.fx.ring(this.pos, 10 * k + 4, 0.6, [0.8, 0.75, 0.6]); G.fx.crack(this.pos, 3 + 3 * k); G_dust(this, 24 * k); G.fx.debris(this.pos, Math.round(18 * k), [0.45, 0.43, 0.4], 12 * k, 0.6);
    if (k > 0.7) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, c = Math.cos(a), s = Math.sin(a); G.fx.smoke.emit(this.pos.x + c * 2, this.pos.y + 0.3, this.pos.z + s * 2, c * 16 * k, 1.5, s * 16 * k, 1.6, 1.5, 5.5 * k, 0.5, 0.48, 0.44, 0.45, -0.2, 2.2); G.fx.smoke.emit(this.pos.x + c, this.pos.y, this.pos.z + s, c * 3, 13 * k + Math.random() * 7, s * 3, 1.3, 0.8, 3, 0.45, 0.43, 0.4, 0.5, 18, 0.6); } // couronne de poussière et gerbe de gravats
    G.audio.play('smash'); G.rig.shake(Math.min(1.5, k)); this.landT = 0.5;
    G.combat.hit(t1.copy(this.pos).setY(this.pos.y + 1), 6 * k + 2, 50 * k * this.pow(), V(0, 14 * k, 0), this, 'explosion'); G.world.react?.(this.pos, 7 * k + 2, 25 * k, this);
  }
  toWall() { this.wn = V(this.wall.x, 0, this.wall.z); this.wb = this.wall.b; this.st = 'wall'; this.vel.set(0, 0, 0); this.G.fx.debris(this.pos.clone().setY(this.pos.y + 1.5), 6, [0.5, 0.5, 0.5], 4, 0.3); this.G.audio.play('punch'); }
  st_wall(dt, I) {
    const b = this.wb, n = this.wn, side = t1.set(-n.z, 0, n.x);
    if (I.hit.jump) { this.vel.copy(n).multiplyScalar(16).setY(14); this.st = 'air'; this.yaw = Math.atan2(n.x, n.z); return; }
    const sp = I.down.boost ? 9 : 5.5, camR = t2.set(Math.cos(this.G.camYaw), 0, -Math.sin(this.G.camYaw)), sx = I.ax * Math.sign(camR.dot(side) || 1);
    this.pos.addScaledVector(side, sx * sp * dt); this.pos.y += I.ay * sp * dt;
    if (n.x) this.pos.x = (n.x > 0 ? b.maxx : b.minx) + n.x * this.r; else this.pos.z = (n.z > 0 ? b.maxz : b.minz) + n.z * this.r;
    if (this.pos.y + 1.6 > b.maxy) { this.pos.y = b.maxy + 0.05; this.pos.addScaledVector(n, -1.5); this.st = 'ground'; this.vel.set(0, 3, 0); return; }
    const fl = this.G.world.floor(this.pos.x, this.pos.z, this.pos.y); if (this.pos.y <= fl && I.ay < 0) { this.pos.y = fl; this.st = 'ground'; return; }
    if ((I.ay || I.ax) && Math.random() < 0.15) this.G.fx.debris(t2.copy(this.pos).setY(this.pos.y + 1.8), 2, [0.5, 0.5, 0.5], 3, 0.2);
    this.yaw = Math.atan2(-n.x, -n.z); this.vel.set(0, 0, 0);
    this.animate(dt, { mode: 'crawl', cadence: (I.ay || I.ax) ? 3 : 0.5 });
    this.root.position.addScaledVector(n, -0.2);
  }
  smash() { const G = this.G, n = this.melee(70 * this.pow(), 3.2, 30); const hp = t2.copy(this.pos).add(t1.set(Math.sin(this.yaw) * 2, 1.6, Math.cos(this.yaw) * 2)); if (n) { G.fx.ring(hp, 3, 0.25, [1, 0.95, 0.8], t1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).clone()); G.fx.dust(hp, 4, 6, 1.5); } G.world.react?.(t1.copy(this.pos).add(t2.set(Math.sin(this.yaw), 1, Math.cos(this.yaw)).multiplyScalar(2.5)), 2.5, 35, this); if (n) G.rig.shake(0.5); }
  pound() { const G = this.G; this.cdPound = 4; this.landT = 0.5; this.onLand(42); G.fx.ring(this.pos, 16, 0.7, [1, 0.8, 0.5]); }
  clap() { // onde en cône devant
    const G = this.G; this.cdClap = 5; G.audio.play('boom', 0.8); G.rig.shake(0.7); this.punchT = 0.001;
    const f = t1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), at = t2.copy(this.pos).addScaledVector(f, 8).setY(this.pos.y + 1.5);
    G.fx.ring(at, 12, 0.5, [0.9, 0.95, 1], f.clone()); G.fx.ring(V().copy(this.pos).setY(this.pos.y + 1.6).addScaledVector(f, 2), 4, 0.3, [1, 1, 1], f.clone()); G.fx.dome(at, 11, 0.45, [0.8, 1, 0.8]); G.fx.impact(V().copy(this.pos).setY(this.pos.y + 1.6).addScaledVector(f, 1.4), f, [0.7, 1, 0.6], 2); for (let i = 1; i < 4; i++) G.fx.ring(V().copy(this.pos).setY(this.pos.y + 1.6).addScaledVector(f, i * 4), 3 + i * 3, 0.3 + i * 0.09, [0.85, 1, 0.85], f.clone()); for (let i = 0; i < 40; i++) G.fx.smoke.emit(at.x, at.y, at.z, f.x * 20 + (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 6, f.z * 20 + (Math.random() - 0.5) * 10, 0.8, 1, 4, 0.8, 0.85, 0.9, 0.4, 0, 2);
    G.combat.hit(at, 9, 45 * this.pow(), f.clone().multiplyScalar(30).setY(8), this, 'wind'); G.world.react?.(at, 10, 35, this);
  }
}
function G_dust(h, n) { h.G.fx.dust(h.pos, n, 8, 3); }
