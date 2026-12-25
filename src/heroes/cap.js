/* Captain America : athlète au sol (sprint, grand saut, double saut, roulade à l'atterrissage), combat au bouclier (clic),
   parade (clic droit maintenu : bloque 90 % et renvoie les balles), lancer de bouclier qui ricoche sur plusieurs ennemis et
   revient (1), charge au bouclier (2), frappe du bouclier au sol (3), cri de ralliement (F : soin et résistance). */
import * as THREE from 'three';
import { Hero } from './Hero.js';
import { makeBody, mats, paintTex, weaveTex, face, colle, anneau, bande, autour, bloc, TETE } from './body.js';
import { Tail } from '../fx/flight.js';
import { V, clamp, damp, canvas } from '../core/util.js';

const t1 = V(), t2 = V();
// cotte en écailles (buste) : rangées d'écailles bleues, bandes rouges et blanches au ventre (u = 0,5 devant ; haut du dessin = taille)
const torsoTex = () => paintTex(512, 256, (g, W, H, bump) => {
  if (!bump) { g.fillStyle = '#24366e'; g.fillRect(0, 0, W, H); }
  g.strokeStyle = bump ? '#b0b0b0' : 'rgba(6,12,34,.55)'; g.lineWidth = bump ? 2 : 1;
  for (let y = 0, row = 0; y < H + 10; y += 7, row++) for (let x = -10; x < W + 10; x += 14) { g.beginPath(); g.arc(x + (row % 2 ? 7 : 0), y, 7, 0, Math.PI); g.stroke(); }
  for (let i = 0; i < 4; i++) { // bandes du ventre, en relief
    const y0 = H * (0.6 + i * 0.07); g.fillStyle = bump ? (i % 2 ? '#9a9a9a' : '#a4a4a4') : i % 2 ? '#e6e4dc' : '#a81e26'; g.fillRect(W * 0.35, y0, W * 0.3, H * 0.07);
  }
  g.strokeStyle = bump ? '#e0e0e0' : 'rgba(8,14,40,.8)'; g.lineWidth = bump ? 5 : 3; for (const c of [0.3, 0.7]) { g.beginPath(); g.moveTo(c * W, 0); g.lineTo(c * W, H); g.stroke(); }
});
const leatherTex = (base) => paintTex(128, 128, (g, W, H, bump) => { if (!bump) { g.fillStyle = base; g.fillRect(0, 0, W, H); } for (let i = 0; i < 260; i++) { g.fillStyle = bump ? `rgba(${Math.random() < 0.5 ? 90 : 170},${Math.random() < 0.5 ? 90 : 170},128,.35)` : `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * W, Math.random() * H, 3, 2); } g.strokeStyle = bump ? '#d0d0d0' : 'rgba(0,0,0,.3)'; g.lineWidth = 2; for (const y of [10, H - 10]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }, [2, 2]);
function starShape(R, r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); return s; }
const extr = (sh, d) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: d * 0.3, bevelSegments: 1 });
// bouclier : bandes concentriques creusées (relief), étoile, bord roulé, sangles au dos
function shieldTex() {
  return paintTex(512, 512, (g, W, H, bump) => {
    const ring = (r, col, b) => { g.fillStyle = bump ? b : col; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); };
    ring(256, '#b81f28', '#9a9a9a'); ring(204, '#e4e2dc', '#7c7c7c'); ring(156, '#b81f28', '#9a9a9a'); ring(108, '#1d3c8c', '#7a7a7a');
    g.fillStyle = bump ? '#b8b8b8' : '#f2f2ee'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 100, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } g.closePath(); g.fill();
    if (!bump) { g.globalAlpha = 0.18; for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 1); } g.globalAlpha = 1; } // patine
  });
}
function makeShield() {
  const tx = shieldTex(), m = new THREE.MeshPhysicalMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 3, metalness: 0.7, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const g = new THREE.Mesh(new THREE.SphereGeometry(0.75, 48, 10, 0, Math.PI * 2, 0, 0.62), m); g.scale.set(1, 0.28, 1); g.castShadow = true;
  const geo = g.geometry, uv = geo.attributes.uv, pos = geo.attributes.position; // UV en projection plane (motif concentrique)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 0.95 + 0.5, pos.getZ(i) / 0.95 + 0.5);
  const s = new THREE.Group(); g.rotation.x = -Math.PI / 2; s.add(g);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.437, 0.018, 8, 64), mats.metal(0xb4b8be, { r: 0.25 })); rim.position.z = -0.171; s.add(rim); // bord roulé
  const back = new THREE.Mesh(new THREE.CircleGeometry(0.43, 48), mats.metal(0x8a8e94, { r: 0.45 })); back.position.z = -0.168; /* face creuse (côté bras) vers +z */ s.add(back);
  for (const y of [-0.08, 0.08]) { const st = new THREE.Mesh(bloc(0.05, 0.3, 0.02), mats.cloth(0x3a2616)); st.position.set(0, y, -0.155); st.rotation.z = Math.PI / 2; s.add(st); } // sangles
  s.scale.setScalar(0.52); return s;
}

export class Cap extends Hero {
  build() {
    // tenue (2026-12-15) : cotte en écailles et bandes du ventre en relief, étoile en relief, casque à « A » et ailettes, gants et bottes de cuir
    const sc = weaveTex('#24366e', 'rgba(6,12,34,.45)', 22, [2, 2]), tt = torsoTex(), lg = leatherTex('#4a3020'), lr = leatherTex('#8e1c22');
    const blue = mats.suit(0xffffff, { map: sc.map, bump: sc.bump, bumpScale: 1, r: 0.55 }), torso = mats.suit(0xffffff, { map: tt.map, bump: tt.bump, bumpScale: 1.4, r: 0.5 });
    const white = mats.suit(0xe6e4dc, { r: 0.5 }), brown = mats.suit(0xffffff, { map: lg.map, bump: lg.bump, r: 0.7, cc: 0.1 }), glove = mats.suit(0xffffff, { map: lr.map, bump: lr.bump, r: 0.6, cc: 0.15 }), skin = mats.skin(0xe0b090);
    const zone = { torso, pec: blue, shoulder: blue, arm: blue, fore: glove, hand: glove, hips: blue, thigh: blue, shin: brown, foot: brown, head: blue, jaw: skin, neck: blue };
    const r = makeBody((z) => zone[z], { colosse: 0.08, masque: 0.001, yeux: true });
    face(r, skin, 0x5a4026, { masque: true, iris: '#5f88a8' }); const HZ = ['hips', 'torso'], TD = { bone: 'head', zones: TETE };
    colle(r, extr(starShape(0.055, 0.022), 0.004), white, 0, 0.345, 0.001);
    const A = new THREE.Shape(); [[-0.02, -0.022], [-0.006, 0.022], [0.006, 0.022], [0.02, -0.022], [0.011, -0.022], [0.007, -0.01], [-0.007, -0.01], [-0.011, -0.022]].forEach(([x, y], i) => (i ? A.lineTo(x, y) : A.moveTo(x, y))); A.closePath();
    colle(r, extr(A, 0.0025), white, 0, 0.096, 0.001, TD);
    for (const s of [-1, 1]) { // ailettes blanches du casque, ceinture à cartouchières, revers des gants et des bottes
      const w = new THREE.Mesh(extr(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.05, 0.012), new THREE.Vector2(-0.07, 0.03), new THREE.Vector2(-0.035, 0.026), new THREE.Vector2(-0.05, 0.042), new THREE.Vector2(0, 0.02)]), 0.004), white);
      w.position.set(s * 0.082, 0.058, 0.012); w.rotation.set(0, s * Math.PI / 2, 0); w.scale.x = -1; r.head.add(w);
      const side = s < 0 ? 'L' : 'R';
      anneau(r, 'fore' + side, ['fore'], glove, [[-0.05, -0.003], [-0.052, 0.008], [-0.04, 0.012], [-0.028, 0.012], [-0.022, 0.006], [-0.022, -0.003]]);
      anneau(r, 'shin' + side, ['shin'], brown, [[-0.115, -0.003], [-0.115, 0.007], [-0.09, 0.011], [-0.055, 0.013], [-0.045, 0.007], [-0.045, -0.003]]);
      for (const k of [0.62, 1.05, 2.1, 2.6]) { const pouch = new THREE.Mesh(bloc(0.05, 0.052, 0.024), brown); autour(r, 'hips', HZ, pouch, s * k, 0.092, 0.012); const fl = new THREE.Mesh(bloc(0.052, 0.02, 0.008), brown); fl.position.set(0, 0.017, 0.012); pouch.add(fl); }
    }
    anneau(r, 'hips', HZ, brown, bande(0.1, 0.036, 0.006), { seg: 56 }); autour(r, 'hips', HZ, new THREE.Mesh(bloc(0.052, 0.038, 0.012), mats.metal(0xb4b8be)), 0, 0.1, 0.008);
    this.shield = makeShield(); this.shield.position.set(0.03, -0.13, 0); this.shield.rotation.y = Math.PI / 2; r.foreL.add(this.shield); /* face bombée vers l'extérieur du bras */ this.shieldHome = { p: this.shield.position.clone(), r: this.shield.rotation.clone() };
    return r;
  }
  constructor(G, def) { super(G, def); this.cdThrow = 0; this.cdCharge = 0; this.cdSlam = 0; this.cdRally = 0; this.jumps = 0; this.thrown = null; this.chargeT = 0; }
  get powers() {
    const c = (t, m) => clamp(1 - t / m, 0, 1);
    return [{ k: 'Clic dr.', name: 'Parade', ready: this.thrown ? 0 : 1, on: this.block }, { k: '1', name: 'Lancer de bouclier', ready: this.thrown ? 0 : c(this.cdThrow, 1.5) }, { k: '2', name: 'Charge', ready: c(this.cdCharge, 4) }, { k: '3', name: 'Frappe au sol', ready: c(this.cdSlam, 5) }, { k: 'F', name: 'Cri de ralliement', ready: c(this.cdRally, 25) }];
  }
  hud() { const sp = this.vel.length(); return { speed: sp, status: this.block ? 'Parade' : this.thrown ? 'Bouclier lancé' : '', cross: this.G.input.down.aim ? 'aim' : this.G.rig.fp ? 'dot' : '' }; }
  camInfo() { return { dist: 4.3, height: 1.6, fovAdd: clamp((this.vel.length() - 10) * 0.6, 0, 12), shoulder: 0.55, follow: 20 }; }
  damage(n, from) { if (this.block) { n *= 0.1; if (from?.center && from.armed) { const c = from.center(t1); this.G.fx.beam(this.wpos(this.shield, t2).clone(), c.clone(), 0.03, 0xffd080, 0.08); from.hurt?.(12, V(), this, 'bullet', c); } this.G.audio.play('shield'); } super.damage(n, from); }
  pw() { return 1; }
  update(dt, I) {
    const G = this.G; this.t += dt; this.heal(dt);
    for (const k of ['cdThrow', 'cdCharge', 'cdSlam', 'cdRally']) this[k] = Math.max(0, this[k] - dt);
    if (this.rallyT > 0) { this.rallyT -= dt; this.armor = 0.5; } else this.armor = 0;
    this.block = I.down.aim && !this.thrown && this.chargeT <= 0;
    if (I.hit.attack && !this.block) { this.melee(30 * this.pw(), 2.4, 14); if (this.combo % 3 === 0) { this.punchT = 0; this.kickT = 0.001; } if (!this.ground) this.vel.y = Math.max(this.vel.y, 2); } // enchaînement : poing, poing, coup de pied
    if (I.hit.p1 && !this.thrown && !this.cdThrow) this.throwShield();
    if (I.hit.p2 && !this.cdCharge) { this.cdCharge = 4; this.chargeT = 0.5; G.audio.play('whoosh'); }
    if (I.hit.p3 && !this.cdSlam) { this.cdSlam = 5; if (this.ground) this.vel.y = 9; this.slamming = true; }
    if (I.hit.special && !this.cdRally) { this.cdRally = 25; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.35); this.rallyT = 6; this.rallyPose = 0.9; G.hud.bigText('Rassemblement !'); G.audio.play('ok'); G.fx.ring(this.pos, 10, 0.6, [0.4, 0.6, 1]); G.fx.ring(t1.copy(this.pos).setY(this.pos.y + 0.6), 6, 0.8, [1, 0.85, 0.5]); G.fx.light(this.pos, 0xffd8a0, 14, 0.5); }
    if (this.rallyT > 0 && Math.random() < 0.6) { const a = Math.random() * 6.28; G.fx.add.emit(this.pos.x + Math.cos(a) * 0.7, this.pos.y + 0.2, this.pos.z + Math.sin(a) * 0.7, 0, 2.5 + Math.random() * 2, 0, 0.8, 0.25, 0.05, 1, 0.85, 0.45, 0.8, 0, 0); } // halo doré qui monte pendant le ralliement
    // déplacement
    let hs;
    if (this.chargeT > 0) { this.chargeT -= dt; const f = t1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.vel.x = f.x * 28; this.vel.z = f.z * 28; hs = 28; if (this.ground) G.fx.dust(this.pos, 1, 3, 1.2); const sp = this.wpos(this.shield, t2); for (let i = 0; i < 2; i++) G.fx.smoke.emit(sp.x + (Math.random() - 0.5) * 0.6, sp.y + (Math.random() - 0.5) * 0.6, sp.z + (Math.random() - 0.5) * 0.6, -f.x * 10, 0, -f.z * 10, 0.25, 0.25, 0.9, 0.9, 0.92, 1, 0.35, 0, 1); /* l'air fendu devant le bouclier */ G.combat.hit(t2.copy(this.pos).setY(this.pos.y + 1).addScaledVector(f, 1), 1.8, 40 * this.pw(), f.clone().multiplyScalar(18).setY(6), this); G.world.react?.(this.pos, 2, 20, this); }
    else hs = this.walk(dt, I, this.block ? 3.5 : 8.5, 15.5);
    if (this.ground) this.jumps = 0;
    if (I.hit.jump && (this.ground || this.jumps < 2)) { this.vel.y = this.ground ? 11 : 10; this.jumps++; this.ground = false; G.audio.play('jump'); if (this.jumps === 2) this.flip = 0.001; }
    this.integrate(dt);
    if (this.slamming && this.ground) { this.slamming = false; this.landT = 0.5; G.fx.ring(this.pos, 12, 0.6, [0.6, 0.75, 1]); G.fx.ring(this.pos, 6, 0.35, [1, 1, 1]); G.fx.crack(this.pos, 3.2); G.fx.debris(this.pos, 10, [0.45, 0.43, 0.4], 9, 0.35); G.fx.dust(this.pos, 18, 8, 2.5); G.audio.play('smash'); G.rig.shake(0.6); G.combat.hit(t1.copy(this.pos).setY(this.pos.y + 1), 7, 45 * this.pw(), V(0, 12, 0), this, 'explosion'); G.world.react?.(this.pos, 7, 22, this); }
    else if (this.slamming) this.vel.y = Math.min(this.vel.y, -25);
    // postures : garde basse derrière le bouclier, épaule en avant pendant la charge, poing levé au ralliement
    this.rallyPose = Math.max(0, (this.rallyPose || 0) - dt);
    const guard = { armL: [-1.6, 0.8, 1.35], foreL: [-1.85, 0, 0] }; // avant-bras en travers de la poitrine, bouclier face à l'avant (réglé par recherche)
    const adj = this.block ? { ...guard, thighL: [-0.35, 0, 0], thighR: [-0.2, 0, 0], shinL: [0.6, 0, 0], shinR: [0.45, 0, 0], spine: [0.22, 0, 0], head: [-0.2, 0, 0], lift: -0.1 }
      : this.chargeT > 0 ? { ...guard, spine: [0.45, 0.2, 0], head: [-0.35, 0, 0] }
      : this.rallyPose > 0 ? { armR: [-2.9, 0, 0.2], foreR: [0.2, 0, 0], head: [-0.25, 0, 0] } : null;
    this.animate(dt, { mode: this.ground ? (hs > 0.6 ? 'run' : 'idle') : 'air', adj });
    if (this.flip > 0) { this.flip += dt * 2.6; this.rig.body.rotation.x = -this.flip * Math.PI * 2; if (this.flip >= 1) { this.flip = 0; this.rig.body.rotation.x = 0; } }
    this.updateShield(dt);
  }
  throwShield() {
    const G = this.G, o = G.cam.position, d = G.cam.getWorldDirection(t1).clone(), first = G.combat.pick(o, d, 60, 0.1);
    const chain = []; if (first) { chain.push(first); let last = first; for (let i = 0; i < 3; i++) { const nx = G.combat.near(last.center(t2), 18).filter((t) => !t.friendly && !chain.includes(t))[0]; if (!nx) break; chain.push(nx); last = nx; } }
    const h = G.world.col.ray(o, d, 60, true);
    this.thrown = { p: this.wpos(this.shield, V()), chain, i: 0, miss: h ? V(h.x, h.y, h.z) : V().copy(o).addScaledVector(d, 50), back: false, t: 0 };
    G.scene.attach(this.shield); this.cdThrow = 1.5; G.audio.play('whoosh'); this.punchT = 0.001; this.punchSide = 'L';
  }
  updateShield(dt) {
    const s = this.thrown; if (!s) return; const G = this.G; s.t += dt;
    const goal = s.back ? this.wpos(this.rig.foreL, t1) : s.chain.length ? s.chain[s.i].center(t1) : s.miss;
    const d = t2.subVectors(goal, s.p), L = d.length(); s.p.addScaledVector(d.normalize(), Math.min(L, 55 * dt));
    for (let i = 0; i < 3; i++) G.fx.add.emit(s.p.x + (Math.random() - 0.5) * 0.3, s.p.y + (Math.random() - 0.5) * 0.3, s.p.z + (Math.random() - 0.5) * 0.3, 0, 0, 0, 0.22, 0.35, 0.05, i ? 0.95 : 1, i ? 0.95 : 0.4, i ? 1 : 0.35, 0.7, 0, 0); /* traînée blanche et rouge */
    (s.tail ||= new Tail(16, 0.28, 0.28)).add(s.p.x, s.p.y, s.p.z, G.t); s.tail.draw(G.fx, G.cam, G.t, [0.6, 0.75, 1], 0.7);
    this.shield.position.copy(s.p); this.shield.rotation.set(Math.PI / 2, 0, s.t * 25);
    if (L < 1) {
      if (s.back) { this.rig.foreL.attach(this.shield); this.shield.position.copy(this.shieldHome.p); this.shield.rotation.copy(this.shieldHome.r); this.thrown = null; G.audio.play('shield', 0.6); return; }
      if (s.chain.length) { const t = s.chain[s.i]; t.hurt(40 * this.pw(), d.clone().multiplyScalar(10).setY(5), this, 'melee', s.p.clone()); t.stun?.(1.5); G.audio.play('shield'); G.fx.impact(s.p, d, [0.8, 0.9, 1], 1.2); /* ricochet : étincelles et onde face au choc */ s.i++; if (s.i >= s.chain.length) s.back = true; }
      else { G.fx.impact(s.p, d.clone().negate(), [1, 0.95, 0.85], 0.7); G.audio.play('shield'); G.world.react?.(s.p, 1.5, 15); s.back = true; }
    }
    if (s.t > 4) s.back = true;
  }
}
