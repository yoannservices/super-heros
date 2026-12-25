/* Batman : grappin (clic droit : point visé ou rebord le plus proche devant), vol plané à la cape (Espace maintenu en l'air :
   piquer avec X pour prendre de la vitesse, relâcher pour remonter), combat en chaîne attiré vers l'ennemi le plus proche,
   batarang (1), bombe fumigène (2), contre-attaque (3), vision de détective (F), Batmobile et Batmoto (B, B deux fois). */
import * as THREE from 'three';
import { Hero, GRAV } from './Hero.js';
import { makeBody, mats, weaveTex, paintTex, face, sst, colle, bombe, anneau, bande, autour, moule, bloc, TETE } from './body.js';
import { V, clamp, damp, dampA, canvas } from '../core/util.js';
import { Vehicle } from '../vehicles/vehicle.js';
import { Cape } from './cape.js';
import { Tail } from '../fx/flight.js';
import { lame, crochet, lanceur } from '../fx/objets.js';

const t1 = V(), t2 = V(), t3 = V(), gn = V(), gd = V(), gf = V(), gh = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion();

export class Batman extends Hero {
  build() {
    // armure souple (2026-12-14) : tissu tressé gris en relief, plaques du buste (abdominaux, pectoraux), capuche à arcades,
    // emblème en relief, ceinture à capsules, ailerons des gants, genouillères et épaulières
    const wv = weaveTex('#4a4e55', 'rgba(10,12,16,.6)', 34, [2, 2]);
    const suit = mats.suit(0xffffff, { map: wv.map, bump: wv.bump, bumpScale: 1.2, r: 0.62, sheen: 0.4 }), black = mats.suit(0x15161a, { r: 0.42, cc: 0.45 }), gold = mats.metal(0xb8902e, { r: 0.35 });
    const tt = paintTex(512, 256, (g, W, H, bump) => { // u = 0,5 devant ; v = 0 en bas
      if (!bump) { g.fillStyle = '#4a4e55'; g.fillRect(0, 0, W, H); }
      g.strokeStyle = bump ? '#bdbdbd' : 'rgba(10,12,16,.55)'; g.lineWidth = bump ? 2 : 1.2; const s = W / 68;
      for (let i = -68; i <= 136; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s + H, H); g.moveTo(i * s, 0); g.lineTo(i * s - H, H); g.stroke(); }
      const line = (pts, w) => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.stroke(); };
      g.strokeStyle = bump ? '#202020' : 'rgba(6,7,9,.9)'; // rainures (creux)
      line([[0.5, 0.95], [0.5, 0.45]], bump ? 6 : 3); // ligne blanche
      for (const y of [0.62, 0.74, 0.86]) line([[0.42, y], [0.58, y]], bump ? 5 : 2.5); // abdominaux
      line([[0.36, 0.45], [0.5, 0.52], [0.64, 0.45]], bump ? 6 : 3); // bas des pectoraux
      for (const c of [0.27, 0.73]) line([[c, 0], [c, 1]], bump ? 5 : 2.5);
      line([[0, 0.3], [0.2, 0.36]], bump ? 5 : 2.5); line([[1, 0.3], [0.8, 0.36]], bump ? 5 : 2.5); // omoplates
    });
    const torso = mats.suit(0xffffff, { map: tt.map, bump: tt.bump, bumpScale: 2, r: 0.6, sheen: 0.4 });
    const skin = mats.skin(0xd2a07e), zone = { torso, pec: suit, head: black, jaw: skin, yeux: mats.glow(0xe8f0ff, 0.5), hips: black, thigh: suit, shin: black, foot: black, shoulder: suit, arm: suit, fore: black, hand: black, neck: black };
    const r = makeBody((z) => zone[z], { colosse: 0.12, masque: 0.001 });
    const add = (parent, g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    // capuche : oreilles hautes et fines, arcades, nez de la capuche, bas du visage visible (bouche, menton)
    const f = face(r, skin, 0x241a14, { masque: true, barbe: 0.45 }); for (const e of f.yeux) e.visible = false; // lentilles claires dans la capuche
    for (const s of [-1, 1]) {
      const e = new THREE.ConeGeometry(0.02, 0.13, 20); e.scale(1, 1, 0.6); add(r.head, e, black, s * 0.05, 0.176, -0.004).rotation.z = s * -0.1;
      const b = new THREE.Shape(); b.moveTo(s * -0.02, 0.008); b.quadraticCurveTo(s * 0.004, 0.017, s * 0.026, 0.026); b.quadraticCurveTo(s * 0.006, 0.027, s * -0.02, 0.018); b.closePath();
      colle(r, new THREE.ExtrudeGeometry(b, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 8 }), black, s * 0.031, 0.033, 0, { bone: 'head', zones: TETE, lisse: bombe(r, s * 0.034, 0.055, 0.024, 0.01, { bone: 'head', zones: TETE }) }); // arcade
    }
    // emblème : chauve-souris extrudée sur la poitrine
    const bs = new THREE.Shape(); [[0, 0.03], [0.022, 0.058], [0.018, 0.024], [0.07, 0.044], [0.12, 0.016], [0.082, 0.006], [0.06, -0.03], [0.036, -0.012], [0, -0.06], [-0.036, -0.012], [-0.06, -0.03], [-0.082, 0.006], [-0.12, 0.016], [-0.07, 0.044], [-0.018, 0.024], [-0.022, 0.058]].forEach(([x, y], i) => (i ? bs.lineTo(x * 0.85, y * 0.85) : bs.moveTo(x * 0.85, y * 0.85))); bs.closePath();
    colle(r, new THREE.ExtrudeGeometry(bs, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }), new THREE.MeshPhysicalMaterial({ color: 0x08080a, roughness: 0.3, clearcoat: 1 }), 0, 0.355, 0, { lisse: bombe(r, 0, 0.355, 0.1, 0.05) });
    // ceinture : sangle, boucle, capsules
    const HZ = ['hips', 'torso']; anneau(r, 'hips', HZ, gold, bande(0.1, 0.042, 0.009), { seg: 56 }); autour(r, 'hips', HZ, new THREE.Mesh(bloc(0.07, 0.05, 0.02), gold), 0, 0.1, 0.012);
    for (let i = 0; i < 12; i++) { const a = (i + 1.05) / 13.1 * Math.PI * 2, c = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.03, 5, 12), gold); autour(r, 'hips', HZ, c, a, 0.1, 0.013); c.castShadow = true; }
    // gants : trois ailerons tranchants ; genouillères, épaulières, semelles
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? -1 : 1;
      for (let i = 0; i < 3; i++) { const fg = new THREE.ConeGeometry(0.014, 0.07, 12); fg.scale(1, 1, 0.3); const f = add(r['fore' + side], fg, black, sx * 0.052, -0.09 - i * 0.045, -0.005); f.rotation.z = sx * -1.15; }
      moule(r, 'shin' + side, ['shin', 'thigh'], black, (p) => (p.y > 0.09 || p.y < -0.13 ? -1 : sst(-0.1, -0.075, p.y) * sst(0.06, 0.04, p.y) * sst(-0.005, 0.012, p.z)), 0.012, { side: sx });
      moule(r, 'delt' + side, ['shoulder'], black, (p) => sst(-0.075, -0.05, p.y - Math.abs(p.z) * 0.25) * sst(-0.07, -0.045, p.x * sx), 0.011, { side: sx });
      anneau(r, 'shin' + side, ['shin'], black, bande(-0.3, 0.018, 0.005));
    }
    return r;
  }
  constructor(G, def) {
    super(G, def);
    // cape : bas découpé en festons (ailes de chauve-souris), plis verticaux en relief
    const cv = paintTex(256, 256, (g, W, H, bump) => {
      if (bump) { for (let x = 0; x < W; x += 4) { const v = 128 + Math.sin(x / W * Math.PI * 10) * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 4, H); } return; }
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#000';
      for (let k = 0; k < 5; k++) { const cx = (k + 0.5) * W / 5; g.beginPath(); g.ellipse(cx, H + 6, W / 10, H * 0.14, 0, 0, Math.PI * 2); g.fill(); }
    });
    this.capeObj = new Cape(G, 0x111215, { alpha: cv.map, bump: cv.bump, rough: 0.6, width: 0.52, w: 1.1 });
    this.arme = lanceur(); this.arme.position.set(0, -0.086, -0.03); this.rig.handR.add(this.arme); this.croc = crochet(); this.croc.scale.setScalar(1.3); G.scene.add(this.croc); this.arme.visible = this.croc.visible = false;
    this.st = 'ground'; this.cdRang = 0; this.cdSmoke = 0; this.cdCounter = 0; this.detective = false; this.grapT = 0; this.rangs = []; this.vehicle = null; this.lastB = -9;
    this.vehicles = { car: new Vehicle(G, 'batmobile'), bike: new Vehicle(G, 'batmoto') };
  }
  get powers() {
    const c = (t, m) => clamp(1 - t / m, 0, 1);
    if (this.vehicle) return this.vehicle.powers;
    return [{ k: '1', name: 'Batarang', ready: c(this.cdRang, 1.2) }, { k: '2', name: 'Bombe fumigène', ready: c(this.cdSmoke, 10) }, { k: '3', name: 'Contre-attaque', ready: c(this.cdCounter, 3) }, { k: 'F', name: 'Vision de détective', ready: 1, on: this.detective }, { k: 'B', name: 'Batmobile (2× : Batmoto)', ready: 1 }];
  }
  onEnter() { this.capeObj.show(true); this.st = this.ground ? 'ground' : 'air'; }
  onLeave() { this.capeObj.show(false); this.arme.visible = this.croc.visible = false; if (this.st === 'board' || this.st === 'grapple') this.st = 'air'; if (this.vehicle) this.exitVehicle(); for (const v of Object.values(this.vehicles)) v.hide(); }
  hud() {
    if (this.vehicle) return this.vehicle.hud();
    const sp = this.vel.length();
    return { speed: sp, speedLines: clamp((sp - 25) / 30, 0, 0.7), status: { glide: 'Vol plané', grapple: 'Grappin', air: '' }[this.st] || '', cross: this.G.input.down.aim ? 'aim' : this.G.rig.fp ? 'dot' : '', prompt: this.nearVehicle ? 'E : monter' : '' };
  }
  camInfo() {
    if (this.vehicle) return this.vehicle.camInfo();
    const sp = this.vel.length();
    return { dist: this.st === 'glide' ? 6.5 : 4.4, height: 1.55, fovAdd: clamp((sp - 12) * 0.5, 0, 18), shoulder: 0.55, follow: 18 };
  }
  eye(out) { return this.vehicle ? this.vehicle.eye(out) : super.eye(out); }
  update(dt, I) {
    const G = this.G; this.t += dt; this.heal(dt); this.arme.visible = this.croc.visible = false;
    for (const k of ['cdRang', 'cdSmoke', 'cdCounter']) this[k] = Math.max(0, this[k] - dt);
    if (I.hit.special) { this.detective = !this.detective; G.audio.play('ui'); }
    // véhicules : B appelle la Batmobile, B deux fois de suite la Batmoto
    if (I.hit.vehicle) {
      const twice = this.t - this.lastB < 0.45; this.lastB = this.t;
      if (!this.vehicle) { const kind = twice ? 'bike' : 'car'; if (twice) this.vehicles.car.hide(); this.vehicles[kind].call(this); G.hud.toast(twice ? 'Batmoto en approche : continuez, elle vous rejoint' : 'Batmobile en approche (B deux fois : Batmoto)'); }
    }
    for (const v of Object.values(this.vehicles)) if (v !== this.vehicle) v.update(dt, null);
    if (this.st === 'board') return this.st_board(dt);
    if (this.vehicle) {
      this.vehicle.update(dt, I);
      this.pos.copy(this.vehicle.pos); this.vel.copy(this.vehicle.vel); this.yaw = this.vehicle.yaw;
      if (I.hit.use) { this.exitVehicle(); return; } // (avant : seat() sur un véhicule déjà nul, exception, E jamais consommé : il remontait)
      this.vehicle.seat(this); this.capeObj.mesh.visible = false;
      this.updateRangs(dt);
      return;
    }
    if (!this.capeObj.mesh.visible) this.capeObj.show(true);
    this.nearVehicle = Object.values(this.vehicles).find((v) => v.ready && v.pos.distanceTo(this.pos) < 5);
    if (I.hit.use && this.nearVehicle) return this.enterVehicle(this.nearVehicle);
    if (I.hit.aim && this.st !== 'grapple') this.grapple();
    if (I.hit.attack) this.strike();
    if (I.hit.p1 && !this.cdRang) this.batarang();
    if (I.hit.p2 && !this.cdSmoke) this.smoke();
    if (I.hit.p3 && !this.cdCounter) this.counter();
    this['st_' + this.st](dt, I);
    this.updateRangs(dt);
    this.capeObj.update(dt, this.rig.chest, this.vel, this.yaw, this.st === 'glide' ? 'wings' : 'normal');
  }
  /* le véhicule appelé est à sa hauteur : 'walk' = saut en arc (0,6 s) ; 'dive' = piqué, la cape se déploie, la verrière
     s'ouvre, il plonge dedans (0,85 s). Puis il prend le volant. */
  board(v, mode = 'walk') { if (this.vehicle || this.st === 'board') return; this.boardV = v; this.boardT = 0; this.boardMode = mode; this.boardP = this.pos.clone(); this.st = 'board'; this.G.audio.play(mode === 'dive' ? 'whoosh' : 'jump'); }
  st_board(dt) {
    const v = this.boardV, dive = this.boardMode === 'dive', T = dive ? 0.85 : 0.6; this.boardT += dt; const k = Math.min(1, this.boardT / T), e = dive ? k * k : k * k * (3 - 2 * k), old = t2.copy(this.pos);
    v.seatPos(t1); this.pos.lerpVectors(this.boardP, t1, e); if (!dive) this.pos.y += Math.sin(k * Math.PI) * 2.2;
    this.vel.copy(this.pos).sub(old).divideScalar(Math.max(dt, 1e-3)); if (!dive) this.vel.add(v.vel);
    this.yaw = dampA(this.yaw, v.yaw, 10, dt);
    v.openTarget = k < 0.8 ? 1 : 0; // la verrière (Batmobile) s'ouvre à l'approche et se referme sur lui
    this.animate(dt, { mode: k < 0.6 ? (dive ? 'glide' : 'air') : 'sit', noFall: true });
    this.capeObj.update(dt, this.rig.chest, this.vel, this.yaw, k < 0.6 ? 'wings' : 'normal'); // cape déployée pendant l'approche
    if (k >= 1) { this.st = 'ground'; this.enterVehicle(v); }
  }
  enterVehicle(v) { this.vehicle = v; v.enter(this); v.openTarget = 0; this.root.visible = true; this.G.audio.play('ok'); this.G.hud.toast(v.def.name + ' : E pour descendre'); }
  exitVehicle() { const v = this.vehicle; this.vehicle = null; v.exit(); this.pos.copy(v.pos).add(t1.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(-2.6)); this.pos.y = this.G.world.floor(this.pos.x, this.pos.z, this.pos.y + 2); this.vel.set(0, 0, 0); this.st = 'ground'; this.rig.body.position.y = 0.95; this.capeObj.init = false; }
  st_ground(dt, I) {
    const hs = this.walk(dt, I, 7.5, 12.5);
    if (I.hit.jump) { this.jump(9); this.st = 'air'; }
    this.integrate(dt); if (!this.ground) this.st = 'air';
    this.animate(dt, { mode: hs > 0.5 ? 'run' : 'idle' });
  }
  st_air(dt, I) {
    this.airSteer(I, 8, dt);
    if (I.down.jump && this.vel.y < 2 && !this.ground) { this.st = 'glide'; this.gs = Math.max(14, Math.hypot(this.vel.x, this.vel.z)); this.G.audio.play('whoosh'); }
    const dive = I.down.descend; // X en l'air, sans cape : piqué (vers la Batmobile, un ennemi...)
    if (dive) this.vel.y = Math.max(-55, this.vel.y - 40 * dt);
    this.integrate(dt);
    if (this.ground) this.st = 'ground';
    this.animate(dt, dive ? { mode: 'fly', flyK: -0.9, noFall: true } : { mode: 'air' });
  }
  st_glide(dt, I) {
    // vol plané : ~60 km/h en descente douce ; piquer (X) jusqu'à ~140 km/h ; relâcher après un piqué = remontée (la vitesse devient de l'altitude)
    const G = this.G, dive = I.down.descend;
    this.yaw = dampA(this.yaw, G.camYaw + Math.PI, 1.8, dt); this.yaw -= I.ax * dt * 0.9;
    this.gs = damp(this.gs ?? 17, dive ? 39 : I.ay < 0 ? 12 : 17, dive ? 1.3 : 0.5, dt);
    if (this.wasDive && !dive && this.gs > 22) this.lift = (this.gs - 17) * 0.9;
    this.wasDive = dive; this.lift = damp(this.lift || 0, 0, 1.2, dt);
    this.vel.y = damp(this.vel.y, (dive ? -24 : -3.2) + this.lift, 3, dt);
    this.vel.x = Math.sin(this.yaw) * this.gs; this.vel.z = Math.cos(this.yaw) * this.gs;
    this.integrate(dt, 0, { noGrav: true });
    if (!I.down.jump || this.ground) { this.st = this.ground ? 'ground' : 'air'; if (this.ground) this.onLand(-this.vel.y); }
    // piqué sur un ennemi : coup de pied plongeant
    if (dive) for (const t of G.combat.near(this.pos, 3)) { t.hurt(60, V(this.vel.x * 0.5, 6, this.vel.z * 0.5), this, 'melee', t.center(V())); this.vel.y = 6; this.st = 'air'; G.rig.shake(0.6); G.audio.play('punch'); break; }
    this.animate(dt, { mode: 'glide' });
    this.root.rotateX(clamp(-this.vel.y / this.gs, -1, 1) * 0.5);
  }
  /* grappin (2026-12-15) comme la toile de Spider-Man : accroché tant que le clic droit est maintenu, lâché au relâchement.
     Pendule à corde de longueur fixe, élan conservé, rétraction lente ; Espace au lâcher = vol plané. */
  grapple() {
    const G = this.G, o = G.cam.position, d = G.cam.getWorldDirection(t1).clone();
    let h = G.world.col.ray(o, d, 85, false), to;
    if (h && h.b) to = V(clamp(h.x, h.b.minx, h.b.maxx), h.b.maxy, clamp(h.z, h.b.minz, h.b.maxz)); // on vise le rebord du toit au-dessus du point touché
    else { const a = G.world.col.anchor(this.pos, t2.copy(this.pos).addScaledVector(d.setY(0).normalize(), 25).setY(this.pos.y + 20), d, 70, 3); if (a) to = V(a.x, a.b.maxy, a.z); }
    if (!to || to.y - this.pos.y < 4 || to.y - this.pos.y > 120) return;
    this.A = to; this.L = clamp(this.pos.distanceTo(to), 8, 110);
    const minY = G.world.floor(this.pos.x, this.pos.z, this.pos.y) + 2.5; this.Lt = Math.min(this.L, Math.max(8, to.y - minY)); this.Lmin = Math.max(8, this.Lt * 0.6);
    const rn = gn.subVectors(this.pos, to).normalize(), vr = this.vel.dot(rn);
    if (vr > 0) { const sp = this.vel.length(); this.vel.addScaledVector(rn, -vr); if (this.vel.lengthSq() < 4) this.vel.copy(this.camFwd(gd).setY(0).normalize()).addScaledVector(rn, -gd.dot(rn)); this.vel.setLength(sp); } // la chute devient balancement
    this.st = 'grapple'; this.grapT = 0; this.ground = false; G.audio.play('grapple');
  }
  st_grapple(dt, I) {
    const G = this.G; this.grapT += dt;
    if (this.L > this.Lt) this.L = Math.max(this.Lt, this.L - Math.min(12, (this.L - this.Lt) * 3 + 2) * dt);
    this.vel.y -= GRAV * dt;
    gn.subVectors(this.pos, this.A); const dist = gn.length(); gn.divideScalar(dist || 1);
    const w = this.wish(I), below = -gn.y;
    this.vel.x += w.x * 9 * dt; this.vel.z += w.z * 9 * dt;
    const hv = gd.set(this.vel.x, 0, this.vel.z), hs = hv.length();
    if (hs > 1 && below > 0.5) this.vel.addScaledVector(hv.divideScalar(hs), (I.down.boost ? 22 : 14) * dt * below);
    if (below > 0.3 && this.L > this.Lmin) this.L = Math.max(this.Lmin, this.L - 2.5 * dt);
    const vmax = Math.max(60, Math.sqrt(5 * GRAV * this.L)), sp = this.vel.length(); if (sp > vmax) this.vel.multiplyScalar(vmax / sp);
    this.integrate(dt, 0, { noGrav: true });
    gn.subVectors(this.pos, this.A); const dd = gn.length();
    if (dd > this.L) { gn.divideScalar(dd); this.pos.copy(this.A).addScaledVector(gn, this.L); const vr = this.vel.dot(gn); if (vr > 0) this.vel.addScaledVector(gn, -vr); }
    if (hs > 1) this.yaw = dampA(this.yaw, Math.atan2(this.vel.x, this.vel.z), 8, dt);
    if (!I.down.aim) { // clic droit relâché : la corde lâche, petit saut d'élan ; Espace tenu = vol plané
      this.st = 'air'; this.vel.y += 5; const fw = gd.set(this.vel.x, 0, this.vel.z); if (fw.lengthSq() > 1) this.vel.addScaledVector(fw.normalize(), 3);
      if (I.down.jump) { this.st = 'glide'; this.gs = Math.max(16, Math.hypot(this.vel.x, this.vel.z)); G.audio.play('whoosh'); } else G.audio.play('whoosh', 0.7);
      return;
    }
    if (this.ground && this.A.y > this.pos.y + 2) { this.L = Math.max(6, this.L - 18 * dt); this.Lt = Math.min(this.Lt, this.L); this.Lmin = Math.min(this.Lmin, this.L); } // au sol : la corde le soulève
    // corps : axe haut vers l'accroche, ventre dans le sens de la vitesse, buste qui s'avance avec la vitesse (comme Spider-Man)
    const up = gh.subVectors(this.A, this.pos).normalize(), fw = gf.copy(this.vel).addScaledVector(up, -this.vel.dot(up));
    let quat = null; if (fw.lengthSq() > 0.01) { fw.normalize(); quat = Q.setFromRotationMatrix(M4.makeBasis(gd.crossVectors(up, fw), up, fw)); }
    const lean = clamp(0.2 + this.vel.length() / 50 + clamp(-this.vel.y / 18, 0, 1) * 0.35, 0, 1);
    this.animate(dt, { mode: 'swing', swingK: clamp(this.vel.y / 20, -1, 1), swingLean: lean, quat, orientK: 9 });
    // lanceur en main, câble d'acier, crochet qui file jusqu'au rebord
    this.arme.visible = this.croc.visible = true; this.root.updateMatrixWorld(true); this.arme.localToWorld(gh.set(0.034, -0.25, 0));
    const ac = t3.subVectors(this.pos, this.A).setY(0); ac.multiplyScalar(0.6 / Math.max(0.6, ac.length())).add(this.A); // devant la corniche, qui dépasse du mur
    G.fx.fil(gh, ac, { age: this.grapT, acier: true, w: 0.012, mou: this.pos.distanceTo(this.A) < this.L - 0.5 ? 0.5 : 0 });
    this.croc.position.lerpVectors(gh, ac, Math.min(1, this.grapT / 0.09)); this.croc.lookAt(ac.add(t2.subVectors(ac, gh)));
  }
  strike() { // le coup attire vers l'ennemi le plus proche devant (combat en chaîne)
    const G = this.G, near = G.combat.near(this.pos, 7).filter((t) => !t.friendly);
    if (near.length) {
      near.sort((a, b) => a.center(t1).distanceTo(this.pos) - b.center(t2).distanceTo(this.pos));
      const c = near[0].center(t1); const d = t2.subVectors(c, this.pos).setY(0); const L = d.length();
      if (L > 2) this.pos.addScaledVector(d.normalize(), L - 1.6); this.yaw = Math.atan2(d.x, d.z);
    }
    const n = this.melee(26, 2.4, 10);
    if (n && this.combo % 4 === 0) { G.hud.bigText(`${this.combo} coups`, 0.9); }
    if (this.combo % 3 === 2) this.ps.kick = 0.001;
  }
  batarang() {
    const G = this.G; this.cdRang = 1.2; const o = G.cam.position, d = G.cam.getWorldDirection(t1).clone(), tg = G.combat.pick(o, d, 60, 0.08);
    const m = lame();
    const p = this.wpos(this.rig.handR, V()); m.position.copy(p); G.scene.add(m);
    this.rangs.push({ m, p, tg, dir: d, t: 0, back: false }); G.audio.play('whoosh');
  }
  updateRangs(dt) {
    const G = this.G;
    for (const r of this.rangs) {
      r.t += dt; const goal = r.back ? t1.copy(this.pos).setY(this.pos.y + 1.4) : r.tg && !r.tg.dead ? r.tg.center(t1) : t1.copy(r.p).addScaledVector(r.dir, 3);
      const d = t2.subVectors(goal, r.p), L = d.length(); r.p.addScaledVector(d.normalize(), Math.min(L, 45 * dt)); r.m.position.copy(r.p); r.m.rotation.set(0.25, r.m.rotation.y + dt * 30, 0.2); (r.tail ||= new Tail(14, 0.06, 0.22)).add(r.p.x, r.p.y, r.p.z, G.t); r.tail.draw(G.fx, G.cam, G.t, [0.7, 0.8, 0.95], 0.55);
      if (!r.back && (L < 0.8 || r.t > 1.4)) { if (r.tg && !r.tg.dead && L < 1) { r.tg.hurt(30, V(0, 4, 0), this, 'melee', r.p); r.tg.stun?.(2.5); G.fx.impact(r.p, d.negate(), [0.8, 0.9, 1], 0.6); } r.back = true; }
      if (r.back && L < 1) { G.scene.remove(r.m); r.dead = true; }
    }
    this.rangs = this.rangs.filter((r) => !r.dead);
  }
  smoke() {
    const G = this.G; this.cdSmoke = 10; G.audio.play('boom', 0.3);
    for (let i = 0; i < 50; i++) G.fx.smoke.emit(this.pos.x + (Math.random() - 0.5) * 3, this.pos.y + Math.random() * 2, this.pos.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 9, Math.random() * 3, (Math.random() - 0.5) * 9, 5 + Math.random() * 2, 3, 9, 0.3, 0.32, 0.36, 0.42, -0.2, 1.5);
    for (const t of G.combat.near(this.pos, 10)) t.stun?.(4);
  }
  counter() {
    const G = this.G, list = G.combat.near(this.pos, 5); this.cdCounter = 3; if (!list.length) return;
    for (const t of list) t.hurt(40, t2.subVectors(t.center(t1), this.pos).normalize().multiplyScalar(12).setY(5), this, 'melee', t.center(V()));
    this.punchT = 0.001; G.audio.play('punch'); G.rig.shake(0.4); G.hud.bigText('Contre');
  }
  // vision de détective : silhouettes des ennemis à travers les murs (en 3e comme en 1re personne)
  drawMask(g, W, H, s) {
    g.save(); const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); g.restore();
  }
  overlay(g, W, H, s) {
    if (!this.detective) return;
    const G = this.G; g.save(); g.fillStyle = 'rgba(20,60,120,.22)'; g.fillRect(0, 0, W, H);
    for (const t of G.combat.targets) {
      if (t.dead || t.friendly) continue; const c = t.center(t1); if (c.distanceTo(this.pos) > 120) continue; c.project(G.cam); if (c.z > 1) continue;
      const x = (c.x + 1) / 2 * W, y = (1 - c.y) / 2 * H, k = 900 / Math.max(6, t.center(t2).distanceTo(G.cam.position)) * s;
      g.fillStyle = t.armed ? 'rgba(255,90,40,.55)' : 'rgba(255,170,60,.45)'; g.beginPath(); g.ellipse(x, y, k * 0.022, k * 0.06, 0, 0, 7); g.fill();
      g.beginPath(); g.arc(x, y - k * 0.075, k * 0.018, 0, 7); g.fill();
    }
    g.restore();
  }
}
