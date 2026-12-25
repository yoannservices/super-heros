/* Base commune des héros : corps physique (cylindre), gravité, sol, murs, eau, déplacement au sol relatif à la caméra,
   santé, énergie, coups au corps à corps, sons et effets communs. Chaque héros étend update() avec ses modes. */
import * as THREE from 'three';
import { V, clamp, damp, dampA, dampV } from '../core/util.js';
import { makeBody, pose } from './body.js';
import { travelAngles } from './movement.js';

const tmp = V(), tmp2 = V(), tA = V(), tB = V(), qYaw = new THREE.Quaternion(), qRoll = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);
export const GRAV = 26;

export class Hero {
  constructor(G, def) {
    this.G = G; this.def = def; this.id = def.id; this.name = def.name;
    this.pos = V(); this.vel = V(); this.yaw = 0; this.r = def.radius ?? 0.4; this.h = def.height ?? 1.85;
    this.hp = this.maxHp = def.hp ?? 100; this.energy = 1; this.ground = true; this.mode = 'idle'; this.t = 0; this.phase = 0;
    this.wall = { x: 0, z: 0, b: null }; this.wallT = 0; this.inWater = false; this.punchT = 0; this.punchSide = 'R'; this.combo = 0; this.landT = 0;
    this.cd = {}; this.speedMul = 1; this.armor = 0;
    this.rig = this.build(); this.root = this.rig.root; this.root.visible = false; G.scene.add(this.root);
    this.ps = { mode: 'idle', speed: 0, phase: 0 };
  }
  build() { return makeBody(() => new THREE.MeshStandardMaterial({ color: 0x888888 })); }
  get powers() { return []; } // [{ key: 'p1', name, ready (0-1), on }]
  spawn(p, vel, yaw) { this.pos.copy(p); this.vel.copy(vel || V()); this.yaw = yaw ?? this.yaw; this.root.visible = true; this.resetDyn(); this.onEnter?.(); }
  resetDyn() { this.lastVel = null; this.lastYaw = undefined; this.qs = null; } // après un saut de position : pas d'à-coup d'accélération
  leave() { this.root.visible = false; this.onLeave?.(); }
  // direction voulue dans le plan, relative à la caméra
  wish(I) {
    const y = this.G.camYaw, f = I.ay, s = I.ax;
    tmp.set(-Math.sin(y) * f + Math.cos(y) * s, 0, -Math.cos(y) * f - Math.sin(y) * s);
    if (tmp.lengthSq() > 1) tmp.normalize();
    return tmp;
  }
  camFwd(out = V()) { const y = this.G.camYaw, p = this.G.camPitch; return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)); }
  // déplacement au sol (marche, course) ; renvoie la vitesse horizontale
  walk(dt, I, run = 8, sprint = 14, acc = 40) {
    const w = this.wish(I), top = (I.down.boost ? sprint : run) * this.speedMul;
    if (!this.ground) { // en l'air : l'élan est gardé (pas d'amorti), on peut seulement l'infléchir
      const a = acc * 0.4 * dt, vh0 = Math.hypot(this.vel.x, this.vel.z);
      if (I.ay < 0 && vh0 > 1e-3) { const k = Math.max(0, 1 - a * 1.5 / vh0); this.vel.x *= k; this.vel.z *= k; } // S : freine, sans repartir en arrière
      const wf = this.wish({ ...I, ay: Math.max(0, I.ay) }), along = this.vel.x * wf.x + this.vel.z * wf.z;
      if (wf.lengthSq() > 0.01 && along < top) { this.vel.x += wf.x * a; this.vel.z += wf.z * a; }
      const hs = Math.hypot(this.vel.x, this.vel.z), k = Math.exp(-(0.08 + hs * 0.003) * dt); this.vel.x *= k; this.vel.z *= k; // traînée de l'air (plus forte très vite)
      if (this.vel.y < -55) this.vel.y = -55; // vitesse limite de chute
      if (hs > 2) this.yaw = dampA(this.yaw, Math.atan2(this.vel.x, this.vel.z), 4, dt);
      return hs;
    }
    const tx = w.x * top, tz = w.z * top, k = this.ground ? acc : acc * 0.25;
    this.vel.x = damp(this.vel.x, tx, k / Math.max(4, top) * 1.0 + 4, dt);
    this.vel.z = damp(this.vel.z, tz, k / Math.max(4, top) * 1.0 + 4, dt);
    if (w.lengthSq() > 0.01) this.yaw = dampA(this.yaw, Math.atan2(w.x, w.z), 14, dt);
    return Math.hypot(this.vel.x, this.vel.z);
  }
  // contrôle en l'air : pousse dans la direction voulue ; à l'opposé de la vitesse, freine seulement (pas de marche arrière)
  // S (I.ay < 0) ne pousse jamais vers l'arrière en l'air : il freine la vitesse horizontale jusqu'à l'arrêt
  airSteer(I, acc, dt) {
    const w = this.wish({ ...I, ay: Math.max(0, I.ay) });
    if (I.ay < 0) { const vh = Math.hypot(this.vel.x, this.vel.z); if (vh > 1e-3) { const k = Math.max(0, 1 - acc * 1.3 * dt / vh); this.vel.x *= k; this.vel.z *= k; } }
    this.vel.x += w.x * acc * dt; this.vel.z += w.z * acc * dt;
  }
  jump(v = 9) { if (this.ground) { this.vel.y = v; this.ground = false; this.G.audio.play('jump'); return true; } return false; }
  /* intégration avec sous-pas (vitesses très élevées), murs, sol, plafond, eau. Renvoie la vitesse d'impact au sol (0 si pas d'atterrissage). */
  integrate(dt, grav = GRAV, opt = {}) {
    const W = this.G.world, col = W.col;
    if (!opt.noGrav) this.vel.y -= grav * dt;
    const n = Math.min(40, Math.max(1, Math.ceil(this.vel.length() * dt / 1.2))), h = dt / n;
    let impact = 0; this.wall.b = null; const wasGround = this.ground; this.ground = false;
    for (let i = 0; i < n; i++) {
      this.pos.addScaledVector(this.vel, h);
      const w = col.push(this.pos, this.r, this.h, 0.55, this.wall);
      if (w?.b?.parked && Math.hypot(this.vel.x, this.vel.z) > 25 && this.G.traffic?.ram(w.b, this.vel)) { this.vel.x *= 0.97; this.vel.z *= 0.97; } // lancé à plus de 90 km/h : la voiture garée vole
      else if (w) { const d = this.vel.x * w.x + this.vel.z * w.z; if (d < 0) { this.wallHit = -d; this.vel.x -= w.x * d; this.vel.z -= w.z * d; } }
      let f = W.floor(this.pos.x, this.pos.z, this.pos.y, this.r * 0.6);
      if (opt.waterRun && W.water(this.pos.x, this.pos.z)) f = Math.max(f, W.WATER_Y);
      if (this.pos.y <= f + 0.02 && this.vel.y <= 0.01) { if (this.pos.y < f) this.pos.y = f; if (!wasGround && this.vel.y < -2) impact = Math.max(impact, -this.vel.y); this.vel.y = Math.max(0, this.vel.y); this.ground = true; }
      else if (this.pos.y < f) { this.pos.y = f; }
      const c = col.ceil(this.pos.x, this.pos.z, this.pos.y + 0.2, this.r * 0.6);
      if (this.pos.y + this.h > c) { this.pos.y = c - this.h; if (this.vel.y > 0) this.vel.y = 0; }
    }
    // collage au sol en descente de marche (trottoir, rampe) : pas de micro-sauts
    if (!this.ground && wasGround && this.vel.y <= 0) { const f = W.floor(this.pos.x, this.pos.z, this.pos.y, this.r * 0.6); if (this.pos.y - f < 0.45) { this.pos.y = f; this.ground = true; this.vel.y = 0; } }
    this.inWater = !this.ground && W.water(this.pos.x, this.pos.z) && this.pos.y < W.WATER_Y + 0.2;
    if (this.inWater && !opt.waterRun) { // nage : flotte en surface, freinée
      this.pos.y = W.WATER_Y - 1.1; this.vel.y = Math.max(0, this.vel.y); this.vel.multiplyScalar(Math.exp(-2.5 * dt)); this.swim = true;
    } else this.swim = false;
    if (impact > 4) this.onLand?.(impact);
    // sortie de l'eau sur un quai : petite aide
    if (this.swim && this.wall.b) { this.pos.y = this.wall.b.maxy + 0.05; this.vel.y = 2; }
    return impact;
  }
  // atterrissage (vitesse verticale d'impact) : poussière, son, posture accroupie si c'est fort
  // grande vitesse horizontale : roulade avant qui garde l'élan ; sinon réception accroupie
  onLand(v) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (v > 9 && hs > 9 && !this.noRoll) { this.rollT = 0.55; this.landT = 0; this.G.audio.play('land', 0.5); this.G.fx.dust(this.pos, 8, 4, 1.2); return; }
    if (v < 12) return; this.G.fx.dust(this.pos, Math.min(20, v), 4 + v * 0.1, 1.6); this.G.audio.play('land', Math.min(1, v / 30)); if (v > 22) { this.landT = 0.45; this.G.rig.shake(Math.min(0.8, v / 50)); }
  }
  /* vol libre (Superman, Doctor Strange) : la vitesse tend vers la direction de la caméra (Z/S, Q/D, Espace monte, X descend) */
  flyStep(dt, I, cruise, boostMax, k = 1.8) {
    const G = this.G, f = this.camFwd(tmp2), w = tmp.set(0, 0, 0), brake = I.ay < 0;
    if (I.ay > 0) w.addScaledVector(f, I.ay); // S : freinage seulement (plus de marche arrière en vol)
    if (I.ax) w.x += Math.cos(G.camYaw) * I.ax, w.z -= Math.sin(G.camYaw) * I.ax;
    if (I.down.jump) w.y += 1; if (I.down.descend) w.y -= 1;
    if (w.lengthSq() > 1) w.normalize();
    const top = (I.down.boost ? boostMax : cruise) * this.speedMul, input = w.lengthSq() > 0.01;
    if (brake) this.steerVel(w.set(0, 0, 0), 0, 2.4, dt); else this.steerVel(w.multiplyScalar(top), input ? k * 1.5 : 0, input ? k : 1.3, dt);
    this.integrate(dt, 0, { noGrav: true });
    const hs = Math.hypot(this.vel.x, this.vel.z), cr = this.flyMode(hs, 8, 5);
    this.yaw = dampA(this.yaw, cr ? Math.atan2(this.vel.x, this.vel.z) : G.camYaw + Math.PI, cr ? 5 : 6, dt);
    return hs;
  }
  /* vitesse vers une cible sans perdre d'élan dans les virages : la direction tourne (kDir), la norme suit à part (kSpd).
     Un simple lerp de vecteurs coupe la corde du virage et fait chuter la vitesse en tournant. */
  steerVel(target, kDir, kSpd, dt) {
    const ts = target.length(), sp = this.vel.length(), ns = damp(sp, ts, kSpd, dt);
    if (sp < 3 || ts < 0.5) { dampV(this.vel, target, kSpd, dt); return; }
    const a = tA.copy(this.vel).divideScalar(sp), b = tB.copy(target).divideScalar(ts), ang = a.angleTo(b);
    if (ang > 1e-4 && kDir > 0) {
      const ax = tmp.crossVectors(a, b); if (ax.lengthSq() < 1e-8) ax.set(0, 1, 0); // demi-tour exact : on tourne à plat
      a.applyAxisAngle(ax.normalize(), ang * (1 - Math.exp(-kDir * dt)));
    }
    this.vel.copy(a).multiplyScalar(ns);
  }
  // vol de croisière ou stationnaire, avec hystérésis (pas de bascule de pose ni de cap à la limite)
  flyMode(hs, on = 12, off = 8) { this.cruise = this.cruise ? hs > off : hs > on; return this.cruise; }
  // saisir la voiture la plus proche, la porter au-dessus de la tête, la lancer
  grabCar(r = 6) {
    const T = this.G.traffic; let best = null, bd = r;
    for (const c of T.cars) { if (!c.active || c.getaway) continue; const d = c.pos.distanceTo(this.pos); if (d < bd) { bd = d; best = c; } }
    if (!best) return false; this.held = best; best.state = 'held'; best.keep = true; this.G.audio.play('crash', 0.4); return true;
  }
  carry() { const c = this.held; if (!c) return; c.pos.copy(this.pos).setY(this.pos.y + this.h * (this.def.id === 'hulk' ? 1.35 : 1.15) + 0.4); c.yaw = this.yaw + Math.PI / 2; c.roll = 0; c.pitch = 0; }
  throwCar(power = 40) {
    const c = this.held; if (!c) return; this.held = null; const d = this.camFwd(tmp);
    c.state = 'phys'; c.physT = 0; c.vel.copy(d).multiplyScalar(power).add(this.vel).setY(d.y * power + 6); c.spin = (Math.random() - 0.5) * 5; c.keep = false; c.thrown = true;
    this.G.audio.play('whoosh'); this.punchT = 0.001;
  }
  // coup de poing / pied : touche ennemis et objets devant
  melee(dmg = 20, reach = 2.2, force = 10) {
    this.punchT = 0.001; this.punchSide = this.punchSide === 'R' ? 'L' : 'R'; this.combo++;
    tmp2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const at = tmp.copy(this.pos).addScaledVector(tmp2, reach * 0.6); at.y += 1.2;
    const n = this.G.combat.hit(at, reach, dmg, tmp2.clone().multiplyScalar(force).setY(force * 0.3), this);
    this.G.fx.slash(tA.copy(this.pos).setY(this.pos.y + this.h * 0.68), this.yaw, this.punchSide === 'R' ? -1 : 1, this.def.color, this.r + 0.95);
    this.G.audio.play(n ? 'punch' : 'whoosh');
    return n;
  }
  damage(n, from) {
    n *= 1 - this.armor;
    this.hp = Math.max(0, this.hp - n); this.G.hud.hurt(n);
    if (this.hp <= 0) this.G.down(this);
  }
  heal(dt) { if (this.t - (this.hurtT || -9) > 5) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.08 * dt); }
  // pose et placement du modèle
  /* extra.quat : orientation voulue du corps (sinon le cap yaw) ; le corps y va en douceur (orientK).
     Chute rapide en mode 'air' : pose 'fall' (bras et jambes qui battent). rollT : roulade à l'atterrissage. */
  animate(dt, extra = {}) {
    if (this.rollT > 0) { this.rollT -= dt; if (extra.mode !== 'sit') extra = { ...extra, mode: 'roll' }; }
    else if (this.landT > 0) { this.landT -= dt; if (extra.mode !== 'sit') extra = { ...extra, mode: 'land' }; }
    else if ((extra.mode || this.mode) === 'air' && this.vel.y < -10 && !extra.noFall) extra = { ...extra, mode: 'fall', cadence: 9 };
    const hs = Math.hypot(this.vel.x, this.vel.z), movement = travelAngles(this.vel);
    const mode = extra.mode || this.mode;
    if (movement?.yaw != null && ['air', 'fly', 'swing', 'glide'].includes(mode)) this.yaw = dampA(this.yaw, movement.yaw, hs > 6 ? 14 : 6, dt);
    this.phase += dt * (extra.cadence ?? (2 + hs * 1.05));
    if (this.punchT > 0) { this.punchT += dt * 3.2; if (this.punchT > 1) this.punchT = 0; }
    if (this.kickT > 0) { this.kickT += dt * 3; if (this.kickT > 1) this.kickT = 0; }
    // dynamique du mouvement pour les poses (vol, plané, balancement) : virage, accélération avant / latérale / verticale
    const id = 1 / Math.max(dt, 1e-3), lastYaw = this.lastYaw ?? this.yaw; this.lastYaw = this.yaw;
    const yr = Math.atan2(Math.sin(this.yaw - lastYaw), Math.cos(this.yaw - lastYaw)) * id;
    if (!this.lastVel) this.lastVel = this.vel.clone();
    const ax = (this.vel.x - this.lastVel.x) * id, ay = (this.vel.y - this.lastVel.y) * id, az = (this.vel.z - this.lastVel.z) * id; this.lastVel.copy(this.vel);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), dyn = this.dyn || (this.dyn = { turn: 0, accF: 0, accR: 0, accY: 0 });
    dyn.turn = damp(dyn.turn, clamp(yr / 2.5, -1, 1), 6, dt);
    dyn.accF = damp(dyn.accF, clamp((ax * sy + az * cy) / 25, -1, 1), 5, dt);
    dyn.accR = damp(dyn.accR, clamp((-ax * cy + az * sy) / 25, -1, 1), 5, dt);
    dyn.accY = damp(dyn.accY, clamp(ay / 25, -1, 1), 5, dt);
    const s = this.ps; s.mode = extra.mode || this.mode; s.speed = hs; s.phase = this.phase; s.vy = this.vel.y; s.punch = this.punchT; s.punchSide = this.punchSide;
    Object.assign(s, { adj: null, lean: 0, aimL: 0, aimR: 0, swingK: 0, flyK: 1, superman: false, kick: this.kickT || 0, palm: false, snap: false, bodyRoll: undefined, time: this.t, speed3: this.vel.length() }, dyn, extra);
    pose(this.rig, s, dt);
    const goal = extra.quat || (movement && ['air', 'fly', 'swing', 'glide'].includes(mode)
      ? qYaw.setFromEuler(new THREE.Euler(-movement.pitch, this.yaw, 0, 'YXZ'))
      : qYaw.setFromAxisAngle(Y, this.yaw));
    if (!this.qs) this.qs = goal.clone();
    else if (extra.snapQ) this.qs.copy(goal); else this.qs.slerp(goal, 1 - Math.exp(-(extra.orientK ?? (['air', 'fly', 'swing', 'glide', 'fall'].includes(mode) ? 10 : 22)) * dt)); // en l'air : plus doux
    this.root.quaternion.copy(this.qs); this.root.position.copy(this.pos); (this.animPos ||= V()).copy(this.pos);
    // rotation en plus autour des hanches, après le lissage : roulade (tour complet) ou figure (extra.postQ)
    let post = null, piv = 0.95;
    if (this.rollT > 0) { post = qRoll.setFromAxisAngle(X, (1 - this.rollT / 0.55) * Math.PI * 2); piv = 0.55; }
    else if (extra.postQ) post = extra.postQ;
    if (post) {
      this.root.quaternion.multiply(post);
      tmp.set(0, piv, 0).applyQuaternion(this.qs); tmp2.set(0, piv, 0).applyQuaternion(this.root.quaternion); this.root.position.add(tmp).sub(tmp2);
    }
  }
  /* position monde d'une articulation ou d'une pièce, à jour même si le héros a bougé depuis animate() (rayons, toiles,
     propulseurs lancés avant la pose : sinon ils partent de la position de l'image d'avant, très loin à grande vitesse) */
  wpos(obj, out) { obj.updateWorldMatrix(true, false); out.setFromMatrixPosition(obj.matrixWorld); if (this.animPos) out.add(tmp.subVectors(this.pos, this.animPos)); return out; }
  // tête (vue 1re personne)
  eye(out) { return out.copy(this.pos).setY(this.pos.y + this.h * 0.93); }
  camInfo() { return { dist: 4.2, height: 1.6, fov: 70, shoulder: 0.5 }; }
  hud() { return {}; }
  update(dt, I) {
    this.t += dt; this.heal(dt);
    const hs = this.walk(dt, I);
    if (I.hit.jump) this.jump();
    if (I.hit.attack) this.melee();
    this.integrate(dt);
    this.animate(dt, { mode: this.ground ? (hs > 0.6 ? 'run' : 'idle') : 'air' });
  }
}
