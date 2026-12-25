/* Thor : envol en faisant tourner son marteau (Espace maintenu, au sol ou en l'air : plus la charge est longue, plus il part
   haut et loin), puis vol tiré par le marteau tendu devant (Z Q S D, Espace monte, X descend, Maj plus vite).
   Attaque : canalisation de la foudre (clic maintenu) : il lève le marteau, la foudre tombe du ciel dessus et part vers
   le point visé, puis saute sur 3 ennemis proches. Clic bref : coup de marteau. 1 : lancer du marteau (aller-retour),
   2 : frappe du tonnerre (au sol : onde ; en l'air : piqué puis onde), 3 : tempête (la foudre frappe 6 fois autour),
   F : Force divine (8 s : yeux et corps chargés d'éclairs, dégâts x2, foudre sans énergie). Cape rouge simulée. */
import * as THREE from 'three';
import { Hero } from './Hero.js';
import { makeBody, mats, paintTex, face, hair as cheveux, barbe, poils, toupet, meche, sst, anneau, bande, moule, pose3, bloc, OEIL } from './body.js';
import { Cape } from './cape.js';
import { Tail } from '../fx/flight.js';
import { V, clamp, glowSprite } from '../core/util.js';

const t1 = V(), t2 = V(), t3 = V(), head = V();
const SPIN_MAX = 0.9; // s : charge pleine du marteau

// armure : écailles sombres en rangées, coutures (u = 0,5 devant sur le buste)
const scaleTex = (base, line, s, rep) => paintTex(256, 256, (g, W, H, bump) => {
  if (!bump) { g.fillStyle = base; g.fillRect(0, 0, W, H); }
  for (let y = 0, row = 0; y < H + s; y += s * 0.6, row++) for (let x = -s; x < W + s; x += s) {
    const cx = x + (row % 2 ? s / 2 : 0); g.beginPath(); g.arc(cx, y, s / 2, 0, Math.PI);
    if (bump) { const gr = g.createLinearGradient(0, y, 0, y + s / 2); gr.addColorStop(0, '#c0c0c0'); gr.addColorStop(1, '#505050'); g.fillStyle = gr; g.fill(); } else { g.strokeStyle = line; g.lineWidth = 1.5; g.stroke(); }
  }
}, rep);
// runes gravées (tête du marteau, brassards)
const runeTex = (base) => paintTex(256, 128, (g, W, H, bump) => {
  if (!bump) { g.fillStyle = base; g.fillRect(0, 0, W, H); g.globalAlpha = 0.15; for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(Math.random() * W, Math.random() * H, 2, 1); } g.globalAlpha = 1; }
  g.strokeStyle = bump ? '#303030' : 'rgba(30,34,40,.75)'; g.lineWidth = bump ? 4 : 3; g.lineCap = 'round';
  g.strokeRect(10, 10, W - 20, H - 20);
  for (let k = 0; k < 6; k++) { const x = 30 + k * 38, y = H / 2; g.beginPath(); g.moveTo(x, y - 26); g.lineTo(x, y + 26); const t = k % 3; if (t === 0) { g.moveTo(x, y - 26); g.lineTo(x + 14, y - 10); } else if (t === 1) { g.moveTo(x, y); g.lineTo(x + 14, y - 16); g.moveTo(x, y); g.lineTo(x + 14, y + 16); } else { g.moveTo(x - 12, y - 14); g.lineTo(x + 12, y + 14); } g.stroke(); }
});
const wrapTex = () => paintTex(64, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#4a3020'; g.fillRect(0, 0, W, H); } g.strokeStyle = bump ? '#262626' : 'rgba(20,10,4,.7)'; g.lineWidth = 3; for (let y = -W; y < H + W; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 10); g.stroke(); } }, [1, 1]);
function rounded(w, h, r) { const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return s; }

export class Thor extends Hero {
  build() {
    // tenue (2026-12-15) : écailles d'armure en relief, disques d'argent en relief, brassards et épaulières gravés, cheveux longs, marteau à runes
    const sc = scaleTex('#1e222a', 'rgba(105,115,130,.3)', 14, [3, 3]), st = scaleTex('#1e222a', 'rgba(105,115,130,.3)', 10, [1, 1]);
    const armor = mats.suit(0xffffff, { map: sc.map, bump: sc.bump, bumpScale: 1.5, r: 0.5, m: 0.15, cc: 0.3 }), chestM = mats.suit(0xffffff, { map: st.map, bump: st.bump, bumpScale: 1.5, r: 0.5, m: 0.15, cc: 0.3 });
    const silver = mats.metal(0xc7ccd4), rt = runeTex('#aab0ba'), runeM = mats.metal(0xffffff, { map: rt.map, bump: rt.bump, bumpScale: 2, r: 0.3 });
    const skin = mats.skin(0xe3b590), boot = mats.suit(0x1a1c22, { r: 0.6 });
    const zone = { torso: chestM, pec: armor, head: skin, jaw: skin, neck: skin, hips: armor, thigh: armor, shin: boot, foot: boot, shoulder: silver, arm: skin, fore: runeM, hand: mats.suit(0x2a2a30, { r: 0.6 }) };
    const r = makeBody((z) => zone[z], { colosse: 0.3, masque: 0.001 });
    face(r, skin, 0x8a6a34, { iris: '#4f86b8' });
    // cheveux : calotte, mèches longues sur la nuque et les épaules, barbe
    const LONG = [[0, 0.106], [0.45, 0.103], [0.8, 0.088], [1.05, 0.062], [1.25, 0.02], [1.45, -0.02], [1.8, -0.06], [2.3, -0.08], [3.15, -0.085]];
    const hair = cheveux(r, 0xc79a4a, (p, a) => 0.007 + 0.008 * sst(0.02, 0.17, p.y) + 0.012 * sst(1.4, 2.2, a), { ligne: LONG }), hairM = hair.material; toupet(r, hairM, { b: 0.006, h: 0.05, n: 15, l: 0.058, sens: 0, y: 0.1 });
    for (let i = 0; i < 26; i++) { const a = 1.42 + i / 25 * (Math.PI * 2 - 2.84), q = Math.sin(i * 7.3) * 0.5 + 0.5, x = Math.sin(a), z = Math.cos(a); meche(r, hairM, [x * 0.07, 0.03 - q * 0.03, z * 0.084 - 0.006], [x * (0.092 + q * 0.014), -0.115 - q * 0.04, z * (0.094 + q * 0.014) - 0.012], 0.0115, 0.017); } // mèches jusqu'aux épaules, visage dégagé
    barbe(r, 0xb98d44, (x, y, a) => Math.max(sst(0.0, 0.012, (a > 0.5 ? 0.02 + (a - 0.5) * 0.045 : 0.004) - y) * sst(1.5, 1.35, a) * (1 - sst(0.03, 0.024, Math.abs(x)) * sst(-0.014, -0.008, y)), sst(0.03, 0.024, Math.abs(x)) * sst(0.007, 0.011, y) * sst(0.024, 0.018, y) * 0), 0.009); poils(r, 0xb98d44, [[0, 0.0115], [0.012, 0.0095], [0.026, -0.004], [0.031, 0.001], [0.021, 0.0165], [0.008, 0.0195], [0, 0.0178]], 0, 0.005);
    // disques d'argent en relief (posés sur le buste, pas dedans)
    for (let i = 0; i < 6; i++) { const row = Math.floor(i / 2), d = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.014, 24).rotateX(Math.PI / 2), silver); pose3(r, 'chest', ['torso'], d, (i % 2 ? 0.06 : -0.06), 0.4 - row * 0.09, 0.004); const c = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.003, 6, 20), silver); c.position.z = 0.009; d.add(c); }
    // épaulières (attaches de la cape), ceinture
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'L' : 'R'; moule(r, 'delt' + side, ['shoulder'], silver, (p) => sst(-0.085, -0.065, p.y - Math.abs(p.z) * 0.2), 0.016, { side: s });
      const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.012, 28).rotateX(Math.PI / 2), silver); pose3(r, 'chest', ['torso'], cl, s * 0.115, 0.455, 0.006); cl.add(new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 8, 24).translate(0, 0, 0.007), silver));
    }
    anneau(r, 'hips', ['hips', 'torso'], mats.metal(0x6a6e76, { r: 0.4 }), bande(0.1, 0.045, 0.008), { seg: 56 });
    // marteau : manche gainé de cuir en spirale, pommeau, lanière ; tête aux bords arrondis, runes sur les faces ; sur un pivot à la main
    const piv = new THREE.Group(); piv.position.set(0, -0.086, -0.03); r.handR.add(piv);
    const ham = new THREE.Group(); piv.add(ham);
    const wt = wrapTex(), handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.36, 12), mats.suit(0xffffff, { map: wt.map, bump: wt.bump, bumpScale: 2, r: 0.8, cc: 0 })); handle.position.y = -0.08; ham.add(handle);
    const pom = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.04, 12), silver); pom.position.y = 0.11; ham.add(pom);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 16), mats.cloth(0x3a2616)); loop.position.y = 0.15; ham.add(loop);
    const hg = new THREE.ExtrudeGeometry(rounded(0.15, 0.15, 0.03), { depth: 0.24, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }); hg.translate(0, 0, -0.12); hg.rotateY(Math.PI / 2);
    const hp = hg.attributes.position, huv = hg.attributes.uv; for (let i = 0; i < hp.count; i++) huv.setXY(i, (hp.getX(i) + 0.13) / 0.26, (hp.getY(i) + 0.085) / 0.17); // runes sur les grandes faces
    const hd = new THREE.Mesh(hg, runeM); hd.position.y = -0.27; ham.add(hd);
    for (const s of [-1, 1]) { const f = new THREE.Mesh(bloc(0.13, 0.13, 0.012).rotateY(Math.PI / 2), silver); f.position.set(s * 0.137, -0.27, 0); ham.add(f); }
    this.hamPiv = piv; this.ham = ham; this.hamHead = hd;
    this.hamGlow = glowSprite(0x9fc4ff, 0.9, 0); this.hamGlow.position.y = -0.27; ham.add(this.hamGlow); // halo électrique du marteau
    // yeux : lueur bleue pendant la Force divine
    this.eyeM = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0 });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(OEIL * 1.02, 16, 12), this.eyeM); e.position.copy(r.eye(s)); r.head.add(e); }
    return r;
  }
  constructor(G, def) {
    super(G, def); this.capeObj = new Cape(G, 0x9e1b1b, { h: 1.3 }); this.flying = false; this.energy = 1; this.spinT = 0; this.channelT = 0; this.boomed = false;
    this.cdThrow = 0; this.cdSlam = 0; this.cdStorm = 0; this.cdGod = 0; this.godT = 0; this.slamming = false; this.strikes = []; this.thrown = null;
    this.flyHam = this.ham.clone(); this.flyHam.visible = false; G.scene.add(this.flyHam); // marteau lancé (copie dans la scène)
  }
  get powers() {
    const c = (t, m) => clamp(1 - t / m, 0, 1);
    return [{ k: 'Clic', name: 'Coup de marteau · maintenu : foudre', ready: this.energy, on: this.channelT > 0.25 }, { k: '1', name: this.thrown ? 'Marteau lancé' : 'Lancer du marteau', ready: this.thrown ? 0 : c(this.cdThrow, 3), on: !!this.thrown }, { k: '2', name: 'Frappe du tonnerre', ready: c(this.cdSlam, 5), on: this.slamming }, { k: '3', name: 'Tempête', ready: c(this.cdStorm, 9), on: this.strikes.length > 0 }, { k: 'F', name: 'Force divine', ready: c(this.cdGod, 25), on: this.godT > 0 }];
  }
  pw() { return 1 * (this.godT > 0 ? 2 : 1); }
  onEnter() { this.capeObj.show(true); }
  onLeave() { this.capeObj.show(false); this.spinT = 0; this.channelT = 0; this.godT = 0; this.strikes.length = 0; this.catchHammer(); }
  hud() { const sp = this.vel.length(); return { energy: this.energy, energyName: 'FOUDRE', speed: sp, speedLines: clamp((sp - 30) / 90, 0, 0.9), status: this.spinT > 0 ? 'Marteau ' + Math.round(clamp(this.spinT / SPIN_MAX, 0, 1) * 100) + ' %' : this.channelT > 0.25 ? 'Foudre' : this.flying ? (sp > 15 ? 'Vol' : 'Stationnaire') : '', cross: this.G.rig.fp || this.channelT > 0 ? 'dot' : '' }; }
  camInfo() { const sp = this.vel.length(); return { dist: this.flying ? 5.5 + clamp(sp / 40, 0, 3.5) : 4.6, height: this.flying ? 1.2 : 1.6, fovAdd: clamp((sp - 25) * 0.15, 0, 22), shoulder: 0.5, follow: 15 }; }
  update(dt, I) {
    const G = this.G; this.t += dt; this.heal(dt);
    for (const k of ['cdThrow', 'cdSlam', 'cdStorm', 'cdGod']) this[k] = Math.max(0, this[k] - dt);
    // clic bref : coup de marteau ; maintenu 0,25 s : il lève le marteau et canalise la foudre tant qu'il reste de l'énergie
    if (I.up.attack && this.channelT > 0 && this.channelT < 0.25 && !this.thrown) this.smash();
    if (I.down.attack && (this.energy > 0.02 || this.godT > 0) && !this.thrown) this.channelT += dt; else this.channelT = 0;
    if (I.hit.p1 && !this.cdThrow && !this.thrown) this.throwHammer();
    if (I.hit.p2 && !this.cdSlam) this.thunderSlam();
    if (I.hit.p3 && !this.cdStorm) this.storm();
    if (I.hit.special && !this.cdGod) { this.cdGod = 25; this.godT = 8; this.godPose = 0.9; G.fx.arc(t1.copy(this.pos).add(t2.set(0, 80, 0)), t2.copy(this.pos).setY(this.pos.y + 2.3), [0.8, 0.9, 1], 16, 3, 1.2); G.fx.ring(this.pos, 12, 0.6, [0.7, 0.85, 1]); G.audio.play('sonic'); G.fx.light(this.pos, 0xa8ccff, 30, 0.5); G.hud.bigText('Force divine'); G.rig.shake(0.6); }
    this.godT = Math.max(0, this.godT - dt); this.speedMul = this.godT > 0 ? 1.25 : 1;
    if (this.channelT > 0.25 && this.godT <= 0) this.energy = Math.max(0, this.energy - dt * 0.16); else this.energy = Math.min(1, this.energy + dt * 0.09);
    // Espace maintenu au sol (ou en l'air sans voler) : le marteau tourne ; relâché ou charge pleine : envol
    const canSpin = (!this.flying || this.vel.y < -6) && !this.thrown;
    if (I.down.jump && canSpin && (this.spinT > 0 || I.hit.jump)) {
      this.spinT += dt; if (!this.ground) this.vel.y = Math.max(this.vel.y, -4); // le marteau qui tourne freine la chute
      if (Math.random() < 0.3) G.audio.play('whoosh', 0.3);
      if (this.spinT >= SPIN_MAX) this.launch();
    } else if (this.spinT > 0) this.launch();
    let mode;
    if (this.flying) {
      const hs = this.flyStep(dt, I, 45, 160, 1.5), sp = this.vel.length();
      if (sp > 120 && !this.boomed) { this.boomed = true; G.audio.play('sonic'); G.rig.shake(0.5); }
      if (sp < 90) this.boomed = false;
      if (this.ground && !I.down.jump && (sp < 12 || I.down.descend)) { this.flying = false; this.onLand(Math.max(14, sp)); }
      mode = this.flyMode(hs) ? 'fly' : 'hover';
      G.audio.loop('speed').set(clamp(sp / 160, 0, 0.5), 0.4 + sp / 120);
    } else if (this.slamming) { this.vel.set(this.vel.x * 0.9, -65, this.vel.z * 0.9); this.integrate(dt); mode = 'fly'; if (this.ground) this.slamWave(); }
    else { const hs = this.walk(dt, I, 7.5, 13); this.integrate(dt); mode = this.ground ? (hs > 0.5 ? 'run' : 'idle') : 'air'; }
    if (this.spinT > 0) mode = this.ground ? 'idle' : 'hover';
    // en vol, le marteau tendu devant tire Thor (pose « superman » avec le bras droit)
    this.godPose = Math.max(0, (this.godPose || 0) - dt); // marteau brandi vers le ciel à l'éveil de la Force divine
    this.animate(dt, { mode, superman: mode === 'fly', flyK: clamp(this.vel.length() / 25, 0.2, 1), aimR: this.channelT > 0 && mode !== 'fly' ? 1 : 0, adj: this.godPose > 0 ? { armR: [-3, 0, 0.15], foreR: [0.15, 0, 0], head: [-0.4, 0, 0], spine: [-0.15, 0, 0] } : null });
    this.fxHammer(dt, mode);
    this.poseHammer(dt);
    if (this.channelT > 0.25) this.lightning(dt);
    this.updateThrow(dt); this.updateStorm(dt);
    // Force divine : yeux qui brillent, éclairs qui courent sur le corps
    this.eyeM.opacity = this.godT > 0 ? 1 : 0;
    if (this.godT > 0 && Math.random() < 0.5) { const a = t1.copy(this.pos).add(t2.set((Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 1.6, (Math.random() - 0.5) * 1.2)); G.fx.bolt(a, t2.copy(a).add(V((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4)), [0.75, 0.88, 1], 4, 0.3); }
    this.capeObj.update(dt, this.rig.chest, this.vel, this.yaw, this.flying ? 'fly' : 'normal');
  }
  // halo du marteau (charge, foudre, Force divine), vent autour du marteau qui tourne, arcs derrière Thor en vol rapide
  fxHammer(dt, mode) {
    const G = this.G, live = this.spinT > 0 || this.channelT > 0.25 || this.godT > 0 || this.godPose > 0;
    this.hamGlow.material.opacity = live ? 0.55 + Math.random() * 0.45 : 0; this.hamGlow.scale.setScalar(live ? 0.7 + Math.random() * 0.6 : 0.9);
    if (this.spinT > 0) { const h = this.wpos(this.hamHead, t1); for (let i = 0; i < 3; i++) G.fx.smoke.emit(h.x, h.y, h.z, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2, 0.35, 0.15, 0.6, 0.85, 0.9, 1, 0.35, 0, 1); if (Math.random() < 0.3) G.fx.bolt(h, t2.copy(h).add(t3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)), [0.75, 0.88, 1], 3, 0.2); }
    const sp = this.vel.length();
    if (mode === 'fly' && sp > 80 && Math.random() < 0.6) { const a = this.wpos(this.rig.footL, t1); G.fx.bolt(a, t2.copy(a).addScaledVector(this.vel, -0.06).add(t3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)), [0.75, 0.88, 1], 5, 0.6); }
  }
  // coup de marteau (clic bref) : gros recul, foudre au contact pendant la Force divine
  smash() {
    const n = this.melee(38 * this.pw(), 2.5, 22); this.G.world.react?.(t1.copy(this.pos).add(t2.set(Math.sin(this.yaw), 1, Math.cos(this.yaw)).multiplyScalar(2)), 2, 22);
    if (n && this.godT > 0) this.G.fx.sparks(t1, 20, [0.75, 0.9, 1], 8, 0.4, 0.3);
  }
  // 1 : le marteau part vers le point visé en frappant tout sur sa route, puis revient dans la main
  throwHammer() {
    const G = this.G, tg = G.combat.pick(G.cam.position, G.cam.getWorldDirection(t1), 120, 0.06), to = tg ? tg.center(V()) : this.aim(90);
    this.root.updateMatrixWorld(true); const from = this.hamHead.getWorldPosition(V());
    this.thrown = { p: from, to, back: false, t: 0, hit: new Set() }; this.ham.visible = false; this.flyHam.visible = true; this.punchT = 0.001; this.punchSide = 'R';
    G.audio.play('whoosh');
  }
  updateThrow(dt) {
    const s = this.thrown; if (!s) return; const G = this.G; s.t += dt;
    this.root.updateMatrixWorld(true); const hand = this.rig.handR.getWorldPosition(t2);
    const goal = s.back ? hand : s.to, d = t1.subVectors(goal, s.p), L = d.length(), step = (s.back ? 75 : 65) * dt;
    if (L <= step) { if (s.back) return this.catchHammer(); s.back = true; G.fx.impact(s.p, d.clone().negate(), [0.7, 0.87, 1], 1.4); G.audio.play('punch'); }
    else s.p.addScaledVector(d, step / L);
    if (!s.back && s.t > 2) s.back = true;
    (s.tail ||= new Tail(16, 0.2, 0.28)).add(s.p.x, s.p.y, s.p.z, G.t); s.tail.draw(G.fx, G.cam, G.t, [0.6, 0.8, 1], 0.7);
    this.flyHam.position.copy(s.p); this.flyHam.rotation.set(s.t * 18, 0, 0); this.flyHam.rotation.y = Math.atan2(d.x, d.z);
    for (const t of G.combat.near(s.p, 1.8)) if (!s.hit.has(t)) { s.hit.add(t); t.hurt(55 * this.pw(), d.clone().normalize().multiplyScalar(16).setY(5), this, 'melee', s.p.clone()); t.stun?.(1); G.fx.impact(s.p, d, [0.7, 0.87, 1], 1.4); for (let i = 0; i < 4; i++) G.fx.bolt(s.p, t3.copy(s.p).add(V((Math.random() - 0.5) * 5, (Math.random() - 0.3) * 4, (Math.random() - 0.5) * 5)), [0.7, 0.87, 1], 5, 0.6, 0.1); }
    G.world.react?.(s.p, 1.5, 14);
    if (Math.random() < 0.5) G.fx.bolt(s.p, t1.copy(s.p).add(V((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6)), [0.75, 0.88, 1], 3, 0.3);
  }
  catchHammer() { if (!this.thrown) return; this.thrown = null; this.ham.visible = true; this.flyHam.visible = false; this.cdThrow = 3; this.G.audio.play('ok', 0.4); }
  // 2 : frappe du tonnerre : au sol, onde de foudre tout autour ; en l'air, piqué puis onde à l'impact
  thunderSlam() { this.cdSlam = 5; if (this.ground) this.slamWave(); else { this.slamming = true; this.flying = false; this.G.audio.play('whoosh'); } }
  slamWave() {
    const G = this.G, p = this.pos, pw = this.pw(); this.slamming = false; this.landT = 0.6; this.rollT = 0;
    G.fx.ring(p, 14, 0.6, [0.7, 0.85, 1]); G.fx.dust(p, 20, 10, 3); G.fx.light(p, 0x9fc4ff, 30, 0.3); G.audio.play('smash'); G.rig.shake(1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; G.fx.arc(t1.copy(p).setY(p.y + 0.3), t2.set(p.x + Math.cos(a) * 9, p.y + 0.3, p.z + Math.sin(a) * 9), [0.75, 0.88, 1], 8, 0.8, 0.5); }
    G.fx.crack(p, 5.5, [0.45, 0.72, 1]); G.fx.sparks(t1.copy(p).setY(p.y + 0.5), 40, [0.75, 0.9, 1], 20, 0.6, 0.4); G.fx.debris(p, 14, [0.45, 0.43, 0.4], 10, 0.4);
    G.combat.hit(t1.copy(p).setY(p.y + 1), 9, 60 * pw, V(0, 14, 0), this, 'explosion');
    for (const t of G.combat.near(p, 9)) t.stun?.(1.5);
    G.world.react?.(p, 9, 26, this);
  }
  // 3 : tempête : 6 éclairs du ciel sur les ennemis à moins de 40 m (sinon autour de Thor), un toutes les 0,2 s
  storm() {
    const G = this.G; this.cdStorm = 9; G.audio.play('magic'); G.hud.bigText('Tempête', 1);
    const list = G.combat.near(this.pos, 40);
    for (let i = 0; i < 6; i++) { const t = list[i % Math.max(1, list.length)]; this.strikes.push({ at: 0.2 * i, t: t || null, p: t ? null : V().copy(this.pos).add(V((Math.random() - 0.5) * 30, 0, (Math.random() - 0.5) * 30)) }); }
    this.stormT = 0;
  }
  updateStorm(dt) {
    if (!this.strikes.length) return; const G = this.G; this.stormT += dt;
    while (this.strikes.length && this.strikes[0].at <= this.stormT) {
      const s = this.strikes.shift(), p = s.t && !s.t.dead ? s.t.center(V()) : s.p || V().copy(this.pos).add(V((Math.random() - 0.5) * 30, 0, (Math.random() - 0.5) * 30));
      if (!s.t) p.y = G.world.floor(p.x, p.z, p.y + 50);
      G.fx.arc(t1.copy(p).add(t2.set((Math.random() - 0.5) * 6, 80, (Math.random() - 0.5) * 6)), p, [0.8, 0.9, 1], 16, 3, 1.3); G.fx.bolt(t1.copy(p).add(t2.set((Math.random() - 0.5) * 8, 80, (Math.random() - 0.5) * 8)), p, [0.7, 0.85, 1], 14, 2.5);
      G.fx.crack(t1.set(p.x, G.world.floor(p.x, p.z, p.y + 0.5), p.z), 2.8, [0.45, 0.72, 1]);
      G.fx.explosion(p, 0.5); G.fx.light(p, 0xa8ccff, 26, 0.2); G.audio.play('boom', 0.6);
      G.combat.hit(p, 4, 70 * this.pw(), V(0, 10, 0), this, 'energy'); for (const t of G.combat.near(p, 4)) t.stun?.(1.5);
      G.world.react?.(p, 4, 20);
    }
  }
  launch() {
    const G = this.G, k = clamp(this.spinT / SPIN_MAX, 0.3, 1); this.spinT = 0;
    const f = this.camFwd(t1).setY(0).normalize();
    this.vel.set(f.x * 22 * k, 14 + 26 * k, f.z * 22 * k); this.flying = true; this.ground = false;
    G.audio.play('sonic', 0.5 + k * 0.4); G.fx.ring(t2.copy(this.pos).setY(this.pos.y + 0.2), 4 + k * 6, 0.45, [0.7, 0.85, 1]); G.fx.dust(this.pos, 10, 6, 2); G.rig.shake(0.2 + k * 0.4);
  }
  // marteau : tourne au-dessus de la tête pendant la charge, levé vers le ciel pendant la foudre
  poseHammer(dt) {
    const r = this.rig;
    if (this.spinT > 0) {
      r.armR.rotation.set(-2.9, 0, 0.2); r.foreR.rotation.x = 0;
      this.hamPiv.rotation.set(0, this.t * (12 + this.spinT * 14), 1.35); // lanière : le marteau décrit un cercle autour du poing
    } else if (this.channelT > 0) {
      const k = clamp(this.channelT / 0.25, 0, 1); r.armR.rotation.x = r.armR.rotation.x * (1 - k) - 3.05 * k; r.armR.rotation.z = 0.1; r.foreR.rotation.x = 0;
      this.hamPiv.rotation.set(Math.PI, 0, 0); // tête du marteau vers le ciel
    } else this.hamPiv.rotation.set(0, 0, -1.1); // en travers du poing, tête vers l'avant et le bas
  }
  aim(max = 160) { const G = this.G, d = G.cam.getWorldDirection(t1), h = G.world.col.ray(G.cam.position, d, max, true); return h ? V(h.x, h.y, h.z) : V().copy(G.cam.position).addScaledVector(d, max); }
  // foudre : du ciel au marteau, du marteau à la cible, puis en chaîne sur 3 ennemis proches
  lightning(dt) {
    const G = this.G, pw = this.pw();
    this.root.updateMatrixWorld(true); this.hamHead.getWorldPosition(head);
    G.fx.arc(t2.copy(head).add(t1.set((Math.random() - 0.5) * 8, 70, (Math.random() - 0.5) * 8)), head, [0.75, 0.85, 1], 12, 2.5, 0.9);
    const tg = G.combat.pick(G.cam.position, G.cam.getWorldDirection(t1), 160, 0.05), to = tg ? tg.center(V()) : this.aim();
    G.fx.arc(head, to, [0.7, 0.85, 1], 14, 1.6, 0.7); G.fx.bolt(head, to, [0.85, 0.92, 1], 12, 1.2); G.fx.beam(head, to, 0.05, 0xd8e8ff, 0.06, this.pos); // cœur lumineux qui suit Thor
    G.fx.sparks(to, 6, [0.75, 0.9, 1], 9, 0.3, 0.3); if (Math.random() < 0.35) G.fx.light(to, 0x9fc4ff, 18, 0.12);
    G.combat.hit(to, 2.5, 90 * pw * dt, t2.subVectors(to, head).normalize().multiplyScalar(4), this, 'energy');
    G.world.react?.(to, 2.5, 14);
    let prev = to;
    for (const t of G.combat.near(to, 12).filter((x) => x !== tg).slice(0, 3)) { const c = t.center(V()); G.fx.bolt(prev, c, [0.7, 0.85, 1], 8, 1); t.hurt(45 * pw * dt, V(), this, 'energy', c); t.stun?.(0.4); prev = c; }
    if (Math.random() < 0.25) G.audio.play('zap', 0.6);
    G.rig.shake(0.05);
  }
}
