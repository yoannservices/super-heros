/* Flash : course hypersonique jusqu'à 1 200 km/h (Maj maintenu), paliers avec bang, champ de vision qui s'élargit,
   traînée d'éclairs, souffle sur les voitures et les passants ; course sur les murs (on monte les tours) et sur l'eau ;
   Force véloce (F) : temps ralenti (monde ×0,06, Flash ×0,3, virage en temps réel pour les virages serrés) ; tornade (1), éclair lancé (2), coups en chaîne (3), rafale de coups (clic). */
import * as THREE from 'three';
import { Hero, GRAV } from './Hero.js';
import { makeBody, mats, paintTex, face, colle, anneau, bande, autour, figer } from './body.js';
import { V, clamp, damp, dampA, kmh, canvas } from '../core/util.js';

const t1 = V(), t2 = V(), t3 = V();
const TIERS = [55, 140, 250]; // m/s : paliers (bang)

// éclair stylisé (emblème, ailettes, poignets), hauteur 2 unités
function boltShape(s = 1) {
  const sh = new THREE.Shape();
  [[0.15, 1], [-0.38, 0.02], [0.02, 0.02], [-0.22, -1], [0.42, -0.08], [0.04, -0.08], [0.4, 1]].forEach(([x, y], i) => (i ? sh.lineTo(x * s, y * s) : sh.moveTo(x * s, y * s))); sh.closePath(); return sh;
}
const extr = (sh, d) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: d * 0.3, bevelSegments: 1 });
// tissu à fines écailles (costume moderne) ; buste : coutures et passepoils dorés sur les flancs (u = 0,5 devant)
function scales(g, W, H, bump, s) {
  g.strokeStyle = bump ? '#a8a8a8' : 'rgba(70,0,6,.5)'; g.lineWidth = bump ? 2 : 1;
  for (let y = 0, row = 0; y < H + s; y += s / 2, row++) for (let x = -s; x < W + s; x += s) { g.beginPath(); g.arc(x + (row % 2 ? s / 2 : 0), y, s / 2, 0, Math.PI); g.stroke(); }
}
const suitTex = () => paintTex(256, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#b3121c'; g.fillRect(0, 0, W, H); } scales(g, W, H, bump, 16); }, [3, 3]);
const torsoTex = () => paintTex(512, 256, (g, W, H, bump) => {
  if (!bump) { g.fillStyle = '#b3121c'; g.fillRect(0, 0, W, H); } scales(g, W, H, bump, 12);
  g.lineWidth = bump ? 6 : 3; g.strokeStyle = bump ? '#e0e0e0' : 'rgba(40,0,4,.85)';
  for (const c of [0.29, 0.71]) { g.beginPath(); g.moveTo(c * W, 0); g.lineTo(c * W, H); g.stroke(); }
  g.beginPath(); g.moveTo(0.36 * W, 0.47 * H); g.quadraticCurveTo(0.44 * W, 0.56 * H, 0.5 * W, 0.51 * H); g.quadraticCurveTo(0.56 * W, 0.56 * H, 0.64 * W, 0.47 * H); g.stroke();
  if (!bump) { g.strokeStyle = '#e8b430'; g.lineWidth = 2; for (const c of [0.3, 0.7]) { g.beginPath(); g.moveTo(c * W, 0); for (let k = 1; k <= 6; k++) g.lineTo(c * W + (k % 2 ? 5 : -5), k * H / 6); g.stroke(); } }
});
const bootTex = () => paintTex(128, 256, (g, W, H, bump) => { if (!bump) { g.fillStyle = '#e0ad2a'; g.fillRect(0, 0, W, H); } g.strokeStyle = bump ? '#303030' : 'rgba(110,70,0,.6)'; g.lineWidth = bump ? 3 : 2; for (let y = 10; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 8); g.stroke(); } });

export class Flash extends Hero {
  build() {
    // costume (2026-12-15) : écailles fines en relief, coutures et passepoils dorés, emblème en relief, bottes dorées nervurées
    const st = suitTex(), tt = torsoTex(), bt = bootTex();
    const red = mats.suit(0xffffff, { map: st.map, bump: st.bump, bumpScale: 1, r: 0.38, cc: 0.5, sheen: 0.6, sheenColor: 0xff4030 });
    const torso = mats.suit(0xffffff, { map: tt.map, bump: tt.bump, bumpScale: 1, r: 0.38, cc: 0.5, sheen: 0.6, sheenColor: 0xff4030 });
    const gold = mats.metal(0xe0ad2a, { r: 0.3 }), boot = mats.metal(0xffffff, { r: 0.32, map: bt.map, bump: bt.bump, bumpScale: 2 }), skin = mats.skin(0xd8aa86);
    const zone = { torso, pec: red, head: red, jaw: skin, hips: red, thigh: red, shin: boot, foot: gold, shoulder: red, arm: red, fore: red, hand: red, neck: red };
    const r = makeBody((z) => zone[z], { mince: 0.5, masque: 0.001, yeux: true });
    face(r, skin, 0x5a3a20, { masque: true, iris: '#5d7f4a' });
    // emblème : disque crème cerclé d'or, éclair doré en relief, plaqués sur le tissu
    colle(r, new THREE.CylinderGeometry(0.066, 0.068, 0.006, 48).rotateX(Math.PI / 2), mats.suit(0xf4e9cf, { r: 0.35, cc: 0.6 }), 0, 0.345, 0.002);
    colle(r, new THREE.TorusGeometry(0.069, 0.005, 10, 56), gold, 0, 0.345, 0.004); colle(r, extr(boltShape(0.055), 0.0035), gold, 0, 0.345, 0.006);
    // ailettes en éclair sur la cagoule, éclairs aux poignets
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(extr(boltShape(0.045), 0.006), gold); w.position.set(s * 0.086, 0.062, -0.02); w.rotation.set(0, s * Math.PI / 2, -s * 0.75); r.head.add(w);
      const side = s < 0 ? 'L' : 'R', wb = new THREE.Mesh(extr(boltShape(0.03), 0.004), gold); autour(r, 'fore' + side, ['fore'], wb, s * Math.PI / 2, -0.17, 0.001);
      anneau(r, 'shin' + side, ['shin'], gold, bande(-0.035, 0.02, 0.006));
    }
    // ceinture dorée en chevrons, éclair en boucle
    const HZ = ['hips', 'torso']; anneau(r, 'hips', HZ, gold, bande(0.1, 0.034, 0.006), { seg: 56 }); autour(r, 'hips', HZ, new THREE.Mesh(extr(boltShape(0.03), 0.005), gold), 0, 0.1, 0.006);
    return r;
  }
  constructor(G, def) {
    super(G, def);
    this.spd = 0; this.tier = 0; this.energy = 1; this.slowOn = false; this.cdTor = 0; this.cdBolt = 0; this.cdChain = 0; this.torT = 0; this.trail = []; this.st = 'run'; this.flurry = 0;
    this.noRoll = true; // il retombe en courant
    this.initGhosts(); this.ghostT = 0;
  }
  /* images rémanentes (2026-12-15) : 5 silhouettes lumineuses figées dans la pose du moment, qui s'effacent en 0,3 s.
     Une seule géométrie par silhouette (sommets du corps recopiés en coordonnées monde) : 5 appels de dessin en tout. */
  initGhosts() {
    this.fige = figer(this.rig); const n = this.fige.n;     this.ghosts = [];
    for (let i = 0; i < 5; i++) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n), 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.frustumCulled = false; m.visible = false; m.userData.noLod = true; this.G.scene.add(m); this.ghosts.push({ m, t: 0, d: 0.3, at: V() });
    }
  }
  snapGhost(d = 0.3) {
    const gh = this.ghosts.reduce((a, b) => (b.t < a.t ? b : a)), out = gh.m.geometry.attributes.position;
    this.root.updateMatrixWorld(true);
    this.fige.ecrire(out.array);
    out.needsUpdate = true; gh.t = gh.d = d; gh.m.visible = true; gh.at.copy(this.root.position).setY(this.root.position.y + 1); gh.m.material.color.setHex(Math.random() < 0.5 ? 0xffa020 : 0xff5018);
  }
  // estompées près de la caméra : derrière Flash, elles passeraient entre la caméra et lui
  updGhosts(dt) { const cam = this.G.cam.position; for (const g of this.ghosts) { if (g.t <= 0) continue; g.t -= dt; const near = clamp((g.at.distanceTo(cam) - 2.5) / 4, 0, 1); g.m.material.opacity = Math.max(0, g.t / g.d) * 0.16 * near; if (g.t <= 0) g.m.visible = false; } }
  onLeave() { for (const g of this.ghosts) { g.t = 0; g.m.visible = false; } }
  // petits arcs électriques qui courent sur le corps en vitesse
  crackle(n) {
    const G = this.G, J = this.rig, parts = [J.handL, J.handR, J.foreL, J.foreR, J.shinL, J.shinR, J.chest, J.head, J.thighL, J.thighR];
    for (let i = 0; i < n; i++) { const a = this.wpos(parts[(Math.random() * parts.length) | 0], t1); G.fx.bolt(a, t2.copy(a).add(t3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7)), Math.random() < 0.5 ? [0.6, 0.48, 0.2] : [0.62, 0.55, 0.38], 3, 0.15); } /* arcs atténués (couleurs additives sous 1) */
  }
  get powers() {
    const c = (t, m) => clamp(1 - t / m, 0, 1);
    return [{ k: 'F', name: 'Force véloce', ready: this.energy, on: this.slowOn }, { k: '1', name: 'Tornade', ready: c(this.cdTor, 7), on: this.torT > 0 }, { k: '2', name: 'Éclair', ready: c(this.cdBolt, 2.5) }, { k: '3', name: 'Coups en chaîne', ready: c(this.cdChain, 6) }];
  }
  hud() {
    const sp = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    return { energy: this.energy, energyName: 'FORCE VÉLOCE', speed: sp, speedLines: clamp((sp - 20) / 120, 0, 1), lineColor: 'rgba(255,215,120,1)', status: this.st === 'wall' ? 'Course murale' : this.onWater ? 'Sur l’eau' : sp > 250 ? 'Hypervitesse' : sp > 140 ? 'Supersonique' : sp > 40 ? 'Vitesse' : '', cross: this.G.rig.fp ? 'dot' : '' };
  }
  camInfo() {
    const sp = this.spd;
    return { dist: 4.4 + clamp(sp / 60, 0, 4.5), height: 1.35, fovAdd: clamp(sp / 9, 0, 34), shoulder: 0.35, follow: 26 + clamp(sp / 10, 0, 20) };
  }
  update(dt, I) {
    const G = this.G; this.t += dt; this.heal(dt);
    for (const k of ['cdTor', 'cdBolt', 'cdChain']) this[k] = Math.max(0, this[k] - dt);
    /* Force véloce (F) : le temps ralentit pour tout le monde, Flash compris (×0,3) ; seul le virage reste en temps réel :
       à pleine vitesse, le rayon de virage devient environ 5 fois plus court (virages serrés) */
    if (I.hit.special) { this.slowOn = !this.slowOn && this.energy > 0.1; G.audio.play(this.slowOn ? 'magic' : 'ui'); }
    if (this.slowOn) { this.energy -= dt * 0.07; G.slow(0.06, 0.15); if (this.energy <= 0) { this.energy = 0; this.slowOn = false; } }
    else this.energy = Math.min(1, this.energy + dt * 0.06);
    if (I.hit.p1 && !this.cdTor) { this.torT = 3; this.cdTor = 7; this.torC = this.pos.clone(); G.audio.play('whoosh'); }
    if (I.hit.p2 && !this.cdBolt) this.throwBolt();
    if (I.hit.p3 && !this.cdChain) this.chain();
    if (I.down.attack) this.punchFlurry(dt); else this.flurry = 0;
    const md = this.slowOn ? dt * 0.3 : dt; // temps de Flash
    if (this.torT > 0) { this.updGhosts(dt); this.ghostT -= dt; if (this.ghostT <= 0) { this.ghostT = 0.04; this.snapGhost(0.25); } return this.tornado(md); }
    this['st_' + this.st](md, I, dt);
    this.fxTrail(dt); this.updGhosts(dt);
    if (this.spd > 20 || this.slowOn) this.crackle(this.spd > 120 ? 2 : 1);
    this.ghostT -= dt; if (this.spd > 45 && this.ghostT <= 0) { this.ghostT = this.slowOn ? 0.14 : 0.08; this.snapGhost(this.slowOn ? 0.8 : 0.3); }
    // souffle : voitures, passants et objets poussés par le passage
    if (this.spd > 35) { G.world.react?.(this.pos, 3 + this.spd * 0.02, this.spd * 0.25, this); G.combat.hit(t1.copy(this.pos).setY(this.pos.y + 1), 1.6, this.spd * 0.25, t2.set(this.vel.x, 4, this.vel.z).multiplyScalar(0.12), this, 'speed'); }
    const loop = G.audio.loop('speed'); loop.set(clamp(this.spd / 150, 0, 0.7), 0.5 + this.spd / 120);
  }
  st_run(dt, I, rdt = dt) {
    const G = this.G, w = this.wish(I), boost = I.down.boost, moving = w.lengthSq() > 0.01;
    const max = 333 * this.speedMul;
    // vitesse : montée progressive (on sent l'accélération), freinage rapide sans entrée
    if (moving) this.spd = boost ? Math.min(max, this.spd + (8 + this.spd * 0.55) * dt) : damp(this.spd, 11, 3, dt);
    else this.spd = damp(this.spd, 0, this.spd > 60 ? 1.6 : 6, dt);
    // cap : virage limité par la vitesse (rayon de virage qui grandit) ; en Force véloce, virage en temps réel et plus vif
    if (moving) { const want = Math.atan2(w.x, w.z), rate = this.slowOn ? clamp(24 / (1 + this.spd / 80), 8, 16) : clamp(14 / (1 + this.spd / 25), 1.2, 14); this.yaw = dampA(this.yaw, want, rate, this.slowOn ? rdt : dt); }
    const vy = this.vel.y;
    this.vel.set(Math.sin(this.yaw) * this.spd, vy, Math.cos(this.yaw) * this.spd);
    if (I.hit.jump && this.ground) { this.vel.y = 11 + this.spd * 0.06; this.ground = false; G.audio.play('jump'); }
    const wasWater = this.onWater;
    this.integrate(dt, GRAV, { waterRun: this.spd > 22 });
    this.onWater = this.ground && G.world.water(this.pos.x, this.pos.z);
    if (this.onWater) for (let i = 0; i < 3; i++) G.fx.water(t1.copy(this.pos), t2.set(-this.vel.x * 0.05, 4 + Math.random() * 4, -this.vel.z * 0.05), 2);
    if (wasWater && !this.onWater && this.swim) this.spd = 0;
    // mur percuté en vitesse : on monte la façade
    if (this.wall.b && this.spd > 22 && moving && this.wall.b.tag !== 'tree') { this.wn = V(this.wall.x, 0, this.wall.z); this.wb = this.wall.b; this.st = 'wall'; this.wallSpd = Math.min(this.spd, 140); G.audio.play('whoosh'); return; }
    if (this.wall.b && this.spd > 40) { this.spd *= 0.5; G.rig.shake(0.4); }
    // paliers : bang sonique
    const tier = TIERS.filter((v) => this.spd > v).length;
    if (tier > this.tier) { G.audio.play('sonic'); { const vd = V().copy(this.vel).normalize(); t1.copy(this.pos).setY(this.pos.y + 1); G.fx.ring(t1, 6 + tier * 6, 0.45, [1, 0.8, 0.35], vd); G.fx.ring(t1, 3 + tier * 4, 0.6, [1, 1, 0.9], vd.clone()); G.fx.dome(t1, 5 + tier * 5, 0.4, [1, 0.8, 0.4]); } G.rig.shake(0.3 + tier * 0.2); G.hud.bigText(['', 'Vitesse', 'Supersonique', 'Hypervitesse'][tier], 1.2); }
    this.tier = tier;
    const hs = this.spd;
    const lean = clamp((hs - 14) / 160, 0, 0.3); // plus il va vite, plus il se couche vers l'avant, tête relevée
    this.animate(dt, { mode: !this.ground ? 'air' : hs > 14 ? 'sprint' : hs > 0.6 ? 'run' : 'idle', cadence: Math.min(40, 2 + hs * 1.2), adj: { spine: [lean, 0, 0], head: [-lean, 0, 0], foreL: [-lean, 0, 0], foreR: [-lean, 0, 0] } });
  }
  st_wall(dt, I) {
    const G = this.G, b = this.wb, n = this.wn;
    this.pos.y += this.wallSpd * dt;
    if (n.x) this.pos.x = (n.x > 0 ? b.maxx : b.minx) + n.x * this.r; else this.pos.z = (n.z > 0 ? b.maxz : b.minz) + n.z * this.r;
    this.vel.set(0, this.wallSpd, 0); this.yaw = Math.atan2(-n.x, -n.z);
    if (I.hit.jump || !I.down.up) { this.vel.set(n.x * 14, 8, n.z * 14); this.spd = 14; this.st = 'run'; this.yaw = Math.atan2(n.x, n.z); return; } // saut arrière
    if (this.pos.y > b.maxy) { // sommet : on passe sur le toit et on continue
      this.pos.y = b.maxy + 0.1; this.pos.addScaledVector(n, -1); this.spd = this.wallSpd * 0.6; this.vel.set(-n.x * this.spd, 6, -n.z * this.spd); this.st = 'run'; G.audio.play('whoosh'); return;
    }
    this.animate(dt, { mode: 'sprint', cadence: 40 });
    this.root.rotateX(-Math.PI / 2); // pieds sur la façade, tête vers l'extérieur, regard vers le ciel
  }
  fxTrail(dt) {
    const G = this.G, sp = this.spd; if (sp < 14 && this.st !== 'wall') { this.trail.length = 0; return; }
    const p = t1.copy(this.pos).setY(this.pos.y + 1.1), reach = (G.cam.position.distanceTo(p) * 0.45) ** 2;
    this.trail.unshift(p.clone()); if (this.trail.length > 7) this.trail.length = 7;
    for (let i = 0; i < this.trail.length - 1; i++) { const a = this.trail[i], b = this.trail[i + 1], j = 0.6 + sp * 0.002; if (b.distanceToSquared(p) > reach) break; /* traînée limitée à 45 % de la distance de la caméra : sinon elle passe sous son nez */ const fade = 1 - i / this.trail.length; G.fx.bolt(a, b, i % 2 ? [0.6 * fade, 0.36 * fade, 0.09 * fade] : [0.6 * fade, 0.52 * fade, 0.25 * fade], 4, j); G.fx.bolt(t2.copy(a).setY(a.y - 0.55), t3.copy(b).setY(b.y - 0.55), [0.5 * fade, 0.22 * fade, 0.05 * fade], 4, j); } // deux traînées atténuées (hanches, jambes), qui s'éteignent vers l'arrière
    const vx = this.vel.x * 0.8, vy = this.vel.y * 0.8, vz = this.vel.z * 0.8; // halos qui accompagnent Flash (s'ils restaient sur place, la caméra les traverserait)
    for (let i = 0; i < 1 + sp / 120; i++) G.fx.add.emit(p.x + (Math.random() - 0.5) * 0.8, p.y + (Math.random() - 0.5) * 1.6, p.z + (Math.random() - 0.5) * 0.8, vx + (Math.random() - 0.5) * 3, vy + (Math.random() - 0.5) * 3, vz + (Math.random() - 0.5) * 3, 0.22, 0.2, 0.03, 1, 0.75 + Math.random() * 0.2, 0.25, 0.5, 0, 0);
    if (sp > 80 && this.ground) G.fx.dust(t2.copy(this.pos), 1, 3, 1.4);
  }
  punchFlurry(dt) { // rafale : un coup tous les 1/15 s
    this.flurry -= dt; if (this.flurry > 0) return; this.flurry = 0.07;
    const n = this.melee(9 + this.spd * 0.3, 2.4, 6 + this.spd * 0.2);
    if (n) this.G.fx.bolt(t1.copy(this.pos).setY(this.pos.y + 1.3), t2.copy(this.pos).setY(this.pos.y + 1.3).add(t3.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(2)), [1, 0.9, 0.5], 4, 0.4);
  }
  tornado(dt) { // il tourne autour du point de départ : aspire les ennemis
    const G = this.G; this.torT -= dt; const a = this.t * 14, R = 4.5;
    this.pos.set(this.torC.x + Math.cos(a) * R, this.torC.y, this.torC.z + Math.sin(a) * R); this.yaw = -a; this.spd = 60;
    for (let i = 0; i < 6; i++) { const b = Math.random() * 6.28, h = Math.random() * 12; G.fx.smoke.emit(this.torC.x + Math.cos(b) * (1 + h * 0.4), this.torC.y + h, this.torC.z + Math.sin(b) * (1 + h * 0.4), -Math.sin(b) * 8, 3, Math.cos(b) * 8, 0.8, 1, 2.5, 0.7, 0.7, 0.75, 0.45, 0, 0.5); }
    G.fx.bolt(t1.copy(this.pos).setY(this.pos.y + 1), t2.set(this.torC.x, this.torC.y + 6, this.torC.z), [1, 0.85, 0.4], 6, 1.2);
    if ((this.torRing = (this.torRing || 0) - dt) <= 0) { this.torRing = 0.12; G.fx.ring(t1.set(this.torC.x, this.torC.y + Math.random() * 10, this.torC.z), 5 + Math.random() * 4, 0.35, [0.85, 0.85, 0.9]); } // anneaux d'air qui montent dans l'entonnoir
    for (const t of G.combat.near(this.torC, 16)) { const c = t.center(t1); t.hurt(25 * dt, t2.subVectors(this.torC, c).normalize().multiplyScalar(8).setY(10), this, 'wind', c); }
    G.world.react?.(this.torC, 14, 10, this);
    this.animate(dt, { mode: 'sprint', cadence: 40 });
  }
  throwBolt() {
    const G = this.G; this.cdBolt = 2.5; const o = G.cam.position, d = G.cam.getWorldDirection(t1);
    const tg = G.combat.pick(o, d, 140, 0.06), h = G.world.col.ray(o, d, 140, true), to = tg ? tg.center(V()) : h ? V(h.x, h.y, h.z) : V().copy(o).addScaledVector(d, 140);
    const from = this.wpos(this.rig.handR, V());
    G.fx.arc(from, to, [0.85, 0.65, 0.25], 16, 2.2, 0.55); G.fx.beam(from, to, 0.02, 0xc8b070, 0.08, this.pos);
    G.fx.blast(from, to, [1, 0.8, 0.35], 1.7); G.fx.crack(V(to.x, G.world.floor(to.x, to.z, to.y + 0.5), to.z), 1.6, [1, 0.75, 0.2]); for (let i = 0; i < 5; i++) G.fx.bolt(to, t3.copy(to).add(V((Math.random() - 0.5) * 7, (Math.random() - 0.2) * 4, (Math.random() - 0.5) * 7)), [1, 0.8, 0.35], 6, 0.7, 0.1); G.audio.play('zap');
    G.combat.hit(to, 3, 60, t2.subVectors(to, from).normalize().multiplyScalar(12), this, 'energy');
  }
  chain() { // coups en chaîne : il frappe jusqu'à 6 ennemis proches en un éclair
    const G = this.G, list = G.combat.near(this.pos, 40).slice(0, 6); this.cdChain = 6; if (!list.length) return;
    let prev = this.pos.clone().setY(this.pos.y + 1);
    for (const t of list) { const c = t.center(V()); G.fx.arc(prev, c, [1, 0.85, 0.4], 10, 1, 0.6); this.root.position.copy(c).setY(c.y - 1); this.snapGhost(0.6); t.hurt(45, V(0, 10, 0), this, 'melee', c); G.fx.impact(c, t2.subVectors(c, prev), [1, 0.85, 0.4], 1.3); prev = c; }
    this.pos.copy(prev).setY(G.world.floor(prev.x, prev.z, prev.y + 1)); G.audio.play('sonic'); G.rig.shake(0.5);
  }
}
