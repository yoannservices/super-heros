/* Trafic et passants autour du joueur : vraies voitures .glb du pack npc (assets/models/npc, instanciées), passants .glb.
   Les voitures roulent sur les voies des avenues et des rues, tournent aux carrefours, gardent leurs distances.
   Le décor réagit : react(p, r, force) projette voitures et passants, plie les lampadaires, casse les vitrines,
   fait jaillir l'eau des bouches à incendie. Les voitures sont aussi des cibles « amies » du combat (tir = carcasse). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bakeParts } from '../../../../assets/glb.js';
import { V, clamp, rng, glow } from '../core/util.js';
import { CarDraw, loadCar, paint } from './cars.js';
import { Passants } from './passants.js';
import { ISLAND, AV, ST, roads, onIsland, inPark, LANE_AV, LANE_ST } from './layout.js';

const CARS = ['car-compact', 'car-coupe', 'car-hatchback', 'car-minivan', 'car-offroad', 'car-pickup', 'car-sedan', 'car-sport', 'car-suv', 'car-wagon', 'veh-taxi', 'veh-taxi', 'veh-police_sedan'];
const PERSON = 'proportional_low_poly_man__free_download', PERSON_SCALE = 1.75 / 5.75;
const N_CAR = 44, N_POOL = 10, N_PED = 60, R_SPAWN = 260, R_KILL = 340, NEAR = 55, FAR = 460; // .glb (~6 000 triangles) à moins de NEAR de la caméra, silhouettes jusqu'à FAR
const WAKE = 13; // une voiture garée à moins de WAKE m du héros prend une des N_POOL places actives : on peut la soulever, la frapper, l'exploser
const dm = new THREE.Object3D(), t1 = V(), t2 = V();

async function loadKit(file, scale = 1) {
  const url = new URL(`../../assets/models/${file}.glb`, location.href).href;
  const p = new GLTFLoader().loadAsync(url);
  const g = await (window.GameLoader?.trackPromise('Modèle 3D ' + file + '.glb', p) ?? p);
  return bakeParts(g.scene, scale);
}

export class Traffic {
  constructor(G) {
    this.G = G; this.rand = rng(77); const R = roads(); this.av = R.avenues; this.st = R.streets;
    this.cars = []; this.peds = []; this.kits = null; this.hyd = []; this.lampHit = new Set();
    for (let i = 0; i < N_CAR + N_POOL; i++) this.cars.push({ i, active: false, pool: i >= N_CAR, spinW: 0, col: paint(this.rand()), kit: i < N_CAR ? i % CARS.length : 0, hp: 60, friendly: true, radius: 2.2, pos: V(), vel: V(), center: (o) => o.copy(this.cars[i].pos).setY(this.cars[i].pos.y + 0.8), hurt: (d, push) => this.hitCar(this.cars[i], d, push), web: () => { const c = this.cars[i]; if (c.getaway) c.hp -= 40; c.v *= 0.3; }, stun: () => {} });
    for (let i = 0; i < N_PED; i++) this.peds.push({ i, active: false, pos: V(), vel: V(), yaw: 0 });
    this.park(); this.draw = new CarDraw(G.scene, 40, 3500);
    Promise.all(CARS.map(loadCar)).then((kits) => { for (const k of kits) this.draw.add(k); this.kits = kits; }).catch((e) => console.warn('trafic : modèles indisponibles', e));
    loadKit(PERSON, PERSON_SCALE).catch(() => null).then((kit) => { this.foule = new Passants(G.scene, N_PED, kit); for (const q of this.peds) q.look = this.foule.look(this.rand); });
    for (const c of this.cars) G.combat.register(c);
    // phares (blancs) et feux arrière (rouges) la nuit : un nuage de points
    this.lp = new Float32Array((N_CAR + N_POOL) * 4 * 3); this.lc = new Float32Array((N_CAR + N_POOL) * 4 * 3);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(this.lc, 3));
    this.lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 1.6, map: glow(), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.lights.frustumCulled = false; this.lights.userData.noLod = true; G.scene.add(this.lights);
    // bouches à incendie (instances) : jet d'eau quand on les percute
    const hg = new THREE.CylinderGeometry(0.16, 0.2, 0.75, 10); hg.translate(0, 0.37, 0);
    const pts = []; for (const b of G.world.blocks) if (b.zone !== 'park' && this.rand() < 0.6) pts.push([b.cx - b.w / 2 + 1.2, b.cz - b.d / 2 + 1.2]);
    this.hydM = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ color: 0xc23a22, roughness: 0.5, metalness: 0.3 }), pts.length);
    pts.forEach(([x, z], i) => { dm.position.set(x, 0.16, z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); this.hydM.setMatrixAt(i, dm.matrix); this.hyd.push({ x, z, t: 0, broken: false }); });
    this.hydM.castShadow = true; G.scene.add(this.hydM);
  }
  // voitures garées le long des trottoirs (file de stationnement tracée par streets.js), avec leur boîte de collision
  park() {
    const r = this.rand, A = AV / 2, S = ST / 2, out = this.parkedAll = [];
    const row = (axis, line, a, b, dir) => {
      for (let s = a + 9; s < b - 8; s += 5.9) {
        if (r() < 0.3) continue; const x = axis === 'z' ? line : s, z = axis === 'z' ? s : line; if (!onIsland(x, z, -4) || inPark(x, z, 3)) continue;
        const yaw = axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2), pos = V(x + (r() - 0.5) * 0.16, 0, z + (r() - 0.5) * 0.7), kit = r() < 0.04 ? 10 : Math.floor(r() * 10);
        dm.position.copy(pos); dm.rotation.set(0, yaw + (r() - 0.5) * 0.03, 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
        const p = { pos, yaw: dm.rotation.y, kit, col: paint(r()), axis, dir, line, m: dm.matrix.clone(), b: null }; if (kit === 10) p.col = 0xe0a010; p.b = this.G.world.col.addC(pos.x, 0, pos.z, axis === 'z' ? 1.8 : 4.3, 1.35, axis === 'z' ? 4.3 : 1.8, 'car'); p.b.parked = p; out.push(p);
      }
    };
    for (const x of this.av) for (let i = 0; i <= this.st.length; i++) for (const s of [-1, 1]) row('z', x + s * 13.7, i ? this.st[i - 1] + S : ISLAND.z0, i < this.st.length ? this.st[i] - S : ISLAND.z1, -s);
    for (const z of this.st) for (let i = 0; i <= this.av.length; i++) for (const s of [-1, 1]) row('x', z + s * 8.7, i ? this.av[i - 1] + A : ISLAND.x0, i < this.av.length ? this.av[i] - A : ISLAND.x1, s);
    this.nearP = []; this.pkT = 0; this.pkC = V();
  }
  solid(p, on) { p.b.miny = on ? 0 : -999; p.b.maxy = on ? 1.35 : -998; }
  // voitures garées : listes proche / loin (2 fois par seconde), prise en main de celles qui touchent le héros
  parkStep(dt, focus) {
    const cp = this.G.cam.position; this.pkT -= dt;
    if (this.pkT <= 0 || cp.distanceToSquared(this.pkC) > 100) {
      this.pkT = 0.5; this.pkC.copy(cp); const near = this.nearP = [], far = [];
      for (const p of this.parkedAll) { if (p.used) continue; const d = Math.max(Math.abs(p.pos.x - cp.x), Math.abs(p.pos.z - cp.z)); if (d < NEAR && cp.y < NEAR * 1.3) near.push(p); else if (d < FAR) far.push(p); }
      this.draw.parked(this.kits ? far : far.concat(near));
    }
    for (const p of this.nearP) if (!p.used && Math.abs(p.pos.x - focus.x) < WAKE && Math.abs(p.pos.z - focus.z) < WAKE) this.wake(p);
    for (const c of this.cars) if (c.spot) {
      if (c.state !== 'park') { this.solid(c.spot, false); c.line = c.axis === 'z' ? c.line - Math.sign(c.line - this.av.reduce((m, q) => (Math.abs(q - c.line) < Math.abs(m - c.line) ? q : m))) * 5.2 : c.line - Math.sign(c.line - this.st.reduce((m, q) => (Math.abs(q - c.line) < Math.abs(m - c.line) ? q : m))) * 4.2; c.spot = null; } // déplacée : sa place reste vide, elle repartira sur la voie d'à côté
      else if (Math.abs(c.pos.x - focus.x) > WAKE + 6 || Math.abs(c.pos.z - focus.z) > WAKE + 6) { c.spot.used = false; c.spot = null; c.active = false; if (!this.nearP.length) this.pkT = 0; }
    }
  }
  wake(p) {
    const h = this.G.hero.pos, c = this.cars.find((q) => q.pool && !q.active) || this.cars.find((q) => q.pool && !q.spot && !q.keep && q.state !== 'held' && q.pos.distanceToSquared(h) > 1600); if (!c) return null; p.used = true; // réserve vide : reprend une voiture déjà déplacée, à plus de 40 m
    Object.assign(c, { spot: p, active: true, state: 'park', kit: p.kit, col: p.col, yaw: p.yaw, axis: p.axis, dir: p.dir, line: p.line, s: p.axis === 'z' ? p.pos.z : p.pos.x, v: 0, vmax: 10, hp: 60, wreck: false, thrown: false, keep: false, roll: 0, pitch: 0, turnCd: 0, spinW: 0 }); c.pos.copy(p.pos); c.vel.set(0, 0, 0); return c;
  }
  // une voiture apparaît sur une voie au hasard, hors de la vue proche
  spawnCar(c, focus) {
    const r = this.rand;
    for (let k = 0; k < 8; k++) {
      const alongZ = r() < 0.55, dir = r() < 0.5 ? 1 : -1;
      if (alongZ) { const ax = this.av[Math.floor(r() * this.av.length)]; c.line = ax + (dir > 0 ? -1 : 1) * LANE_AV[r() < 0.5 ? 0 : 1]; c.s = focus.z + (r() - 0.5) * R_SPAWN * 2; }
      else { const sz = this.st[Math.floor(r() * this.st.length)]; c.line = sz + (dir > 0 ? LANE_ST : -LANE_ST); c.s = focus.x + (r() - 0.5) * R_SPAWN * 2; }
      c.axis = alongZ ? 'z' : 'x'; c.dir = dir;
      const x = alongZ ? c.line : c.s, z = alongZ ? c.s : c.line;
      const ax2 = alongZ ? x : x + dir * 30, az2 = alongZ ? z + dir * 30 : z; // ni dans le parc, ni juste avant d'y entrer
      if (!(alongZ ? this.st : this.av).some((q) => (q - c.s) * dir > 6)) continue; // pas de carrefour devant : elle irait droit au bord
      if (!onIsland(x, z, -2) || inPark(x, z, 6) || inPark(ax2, az2) || Math.hypot(x - focus.x, z - focus.z) < 80) continue;
      c.pos.set(x, 0, z); c.v = 8 + r() * 6; c.vmax = c.v; c.active = true; c.state = 'drive'; c.hp = 60; c.dead = false; c.wreck = false; c.spot = null; c.col = paint(r()); c.yaw = alongZ ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2); c.roll = 0; c.pitch = 0; c.turnCd = 0;
      return true;
    }
    return false;
  }
  hitCar(c, dmg, push) {
    if (!c.active) return; c.hp -= dmg;
    if (push && push.lengthSq() > 4) { c.state = 'phys'; c.vel.copy(push).multiplyScalar(0.8).setY(Math.max(3, push.y * 0.6 + push.length() * 0.15)); c.spin = (Math.random() - 0.5) * 6; c.physT = 0; }
    if (c.hp <= 0 && !c.wreck) { c.wreck = true; this.G.fx.explosion(t1.copy(c.pos).setY(c.pos.y + 0.8), 0.9); this.G.audio.play('boom', 0.7); c.state = 'phys'; c.vel.y = Math.max(c.vel.y, 7); c.spin = (Math.random() - 0.5) * 4; c.physT = 0; }
  }
  // véhicule lancé contre une voiture garée (boîte b) : elle est projetée au lieu de l'arrêter net
  ram(b, vel) {
    const p = b.parked, c = p && (this.cars.find((q) => q.spot === p) || this.wake(p)); if (!c) return false;
    this.solid(p, false); this.hitCar(c, vel.length() * 0.24, V().copy(vel).multiplyScalar(0.6).setY(4)); this.G.audio.play('crash', 0.5); return true;
  }
  // le décor réagit à un choc, un souffle, une explosion
  react(p, r, force, src) {
    const G = this.G;
    for (const q of this.nearP) if (!q.used && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < r + 2) this.wake(q);
    for (const c of this.cars) {
      if (!c.active || c === src) continue; const d = t1.subVectors(c.pos, p); d.y = 0; const L = d.length();
      if (L < r + 2) { d.normalize(); this.hitCar(c, force * 0.4, d.multiplyScalar(force).setY(force * 0.25)); G.audio.play('crash', 0.5); }
    }
    for (const q of this.peds) {
      if (!q.active || q.state === 'thrown') continue; const d = t1.subVectors(q.pos, p); d.y = 0; const L = d.length();
      if (L < r + 0.8) { q.state = 'thrown'; q.vel.copy(d.normalize().multiplyScalar(Math.min(14, force * 0.6))).setY(4 + Math.min(8, force * 0.2)); q.t = 0; }
      else if (L < r + 25) { q.state = 'flee'; q.fleeFrom = p.clone(); q.t = 0; }
    }
    for (const h of this.hyd) if (!h.broken && Math.hypot(h.x - p.x, h.z - p.z) < r + 0.6) { h.broken = true; h.t = 12; G.audio.play('crash', 0.4); }
    // lampadaires pliés
    if (force > 8) G.world.lamps.forEach(([x, z, yaw], i) => {
      if (this.lampHit.has(i) || Math.hypot(x - p.x, z - p.z) > r + 0.6) return; this.lampHit.add(i);
      const a = Math.atan2(x - p.x, z - p.z); dm.position.set(x, 0.16, z); dm.rotation.set(0, yaw, 0); dm.updateMatrix();
      const tilt = new THREE.Matrix4().makeRotationAxis(t2.set(Math.cos(a), 0, -Math.sin(a)), 0.9 + Math.random() * 0.5);
      const m = new THREE.Matrix4().makeTranslation(x, 0.16, z).multiply(tilt).multiply(new THREE.Matrix4().makeTranslation(-x, -0.16, -z)).multiply(dm.matrix);
      G.world.lampSet(i, m);
      G.fx.sparks(t1.set(x, 3, z), 10, [1, 0.8, 0.4], 6, 0.4, 0.2); G.audio.play('crash', 0.5);
    });
    // vitrines brisées (rez-de-chaussée)
    if (force > 14 && p.y < 7) { const b = G.world.col.inside(p.x, 2, p.z, 3); if (b) { G.fx.debris(p, 14, [0.6, 0.8, 0.95], 8, 0.25, true); G.audio.play('glass'); } }
  }
  update(dt) {
    const G = this.G, focus = G.hero ? G.hero.pos : G.cam.position;
    // voitures
    for (const c of this.cars) {
      if (!c.active) { if (!c.pool && Math.random() < 0.1) this.spawnCar(c, focus); continue; }
      if (Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z) > R_KILL && !c.keep) { c.active = false; continue; }
      if (c.state === 'drive') this.drive(c, dt);
      else if (c.state === 'phys') this.phys(c, dt);
      else if (c.state === 'wreck' && c.wreck && Math.random() < 0.3) G.fx.smoke.emit(c.pos.x, c.pos.y + 1, c.pos.z, 0, 2, 0, 3, 1, 4, 0.12, 0.12, 0.12, 0.5, -0.3, 0.3);
    }
    this.parkStep(dt, focus);
    const cp = G.cam.position, D = this.draw, f = G.cam.getWorldDirection(t2), nt = G.sky.night, seen = (p) => (p.x - cp.x) * f.x + (p.y - cp.y) * f.y + (p.z - cp.z) * f.z > -6; D.begin(); // ni devant ni à côté : pas dessinée
    for (const c of this.cars) {
      if (!c.active || !seen(c.pos)) continue; const near = this.kits && Math.max(Math.abs(c.pos.x - cp.x), Math.abs(c.pos.y - cp.y) * 0.8, Math.abs(c.pos.z - cp.z)) < NEAR;
      if (near) D.car(c, nt > 0.05 && !c.wreck && c.state !== 'park' && !c.spot && !(c.pool && c.state === 'phys'), c.brake); else D.mover(c);
    }
    if (this.kits) for (const p of this.nearP) if (!p.used && seen(p.pos)) D.car(p, false);
    D.end(nt);
    // feux des voitures
    let li = 0; const night = G.sky.night;
    this.lights.material.opacity = night;
    if (night > 0.05) for (const c of this.cars) {
      if (!c.active || c.wreck || c.state === 'park') continue; const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), L = (this.kits?.[c.kit]?.len || 4.4) / 2, bk = c.brake ? 1 : 0.45;
      for (const [a, s, r, g, b] of [[L, 0.7, 1, 0.95, 0.85], [L, -0.7, 1, 0.95, 0.85], [-L, 0.7, bk, 0.08 * bk, 0.05 * bk], [-L, -0.7, bk, 0.08 * bk, 0.05 * bk]]) {
        this.lp.set([c.pos.x + fx * a + fz * s, c.pos.y + 0.75, c.pos.z + fz * a - fx * s], li * 3); this.lc.set([r, g, b], li * 3); li++;
      }
    }
    this.lights.geometry.setDrawRange(0, li); this.lights.geometry.attributes.position.needsUpdate = true; this.lights.geometry.attributes.color.needsUpdate = true;
    // passants
    this.foule?.begin();
    for (const q of this.peds) {
      if (!q.active) { if (Math.random() < 0.08) this.spawnPed(q, focus); continue; }
      if (Math.hypot(q.pos.x - focus.x, q.pos.z - focus.z) > 260) { q.active = false; continue; }
      this.walk(q, dt);
      if (this.foule && seen(q.pos)) this.foule.add(q, G.cam, dt);
    }
    this.foule?.end();
    for (const h of this.hyd) if (h.t > 0) { h.t -= dt; if (Math.hypot(h.x - focus.x, h.z - focus.z) < 150) G.fx.water(t1.set(h.x, 0.9, h.z), t2.set((Math.random() - 0.5), 9 + Math.random() * 3, (Math.random() - 0.5)), 3); }
  }
  drive(c, dt) {
    // distance à la voiture devant sur la même voie
    let gap = 99;
    for (const o of this.cars) {
      if (o === c || !o.active || o.axis !== c.axis || Math.abs(o.line - c.line) > 1.5 && o.state === 'drive') continue;
      const ahead = (c.axis === 'z' ? o.pos.z - c.pos.z : o.pos.x - c.pos.x) * c.dir; const side = c.axis === 'z' ? Math.abs(o.pos.x - c.pos.x) : Math.abs(o.pos.z - c.pos.z);
      if (ahead > 0 && ahead < gap && side < 2.2) gap = ahead;
    }
    const hp = this.G.hero?.pos; if (hp) { const ahead = (c.axis === 'z' ? hp.z - c.pos.z : hp.x - c.pos.x) * c.dir, side = c.axis === 'z' ? Math.abs(hp.x - c.pos.x) : Math.abs(hp.z - c.pos.z); if (ahead > 0 && ahead < gap && side < 2 && hp.y < 3) gap = ahead; }
    const want = gap < 8 ? 0 : gap < 20 ? c.vmax * (gap - 8) / 12 : c.vmax;
    c.brake = want < c.v - 0.4 || c.v < 0.3; c.v += clamp(want - c.v, -12 * dt, 4 * dt); c.spinW = (c.spinW + c.v * dt / 0.32) % 6.2832;
    c.s += c.v * c.dir * dt;
    // carrefour : tourner parfois (à droite), sinon continuer ; jamais vers l'intérieur du parc. Le virage part quand la voiture
    // passe sur la voie de la rue croisée (pas de saut de côté)
    c.turnCd -= dt;
    const cross = c.axis === 'z' ? this.st : this.av, right = c.axis === 'z' ? -c.dir : c.dir;
    const laneOf = (q, nd) => c.axis === 'z' ? q + (nd > 0 ? LANE_ST : -LANE_ST) : q + (nd > 0 ? -LANE_AV[0] : LANE_AV[0]);
    const at = cross.find((q) => Math.abs(laneOf(q, right) - c.s) < 0.6 + c.v * dt);
    if (at !== undefined && c.turnCd < 2.5) { // pas deux virages au même carrefour
      const P = (axis, line, s) => (axis === 'z' ? inPark(line, s) : inPark(s, line));
      const nx = c.axis === 'z' ? 'x' : 'z', nlist = c.axis === 'z' ? this.av : this.st;
      const okTurn = (nd) => !P(nx, laneOf(at, nd), c.line + nd * 25) && nlist.some((q) => (q - c.line) * nd > 1); // ni parc, ni cul-de-sac
      let nd = null;
      // tout droit = dans le parc, ou plus aucune rue croisée avant le bord de l'île (sinon la voiture disparaissait au bord)
      const deadEnd = !cross.some((q) => (q - at) * c.dir > 1);
      if (deadEnd || P(c.axis, c.line, at + c.dir * 25)) nd = okTurn(right) ? right : okTurn(-right) ? -right : 0;
      else if (c.turnCd <= 0 && this.rand() < 0.3 && okTurn(right)) nd = right;
      if (nd) { const nl = laneOf(at, nd); c.s = c.line; c.axis = nx; c.dir = nd; c.line = nl; c.turnCd = 3; }
      else if (nd === 0) { const ax = (c.axis === 'z' ? this.av : this.st).reduce((m, q) => (Math.abs(q - c.line) < Math.abs(m - c.line) ? q : m)); c.dir = -c.dir; c.line = 2 * ax - c.line; c.turnCd = 3; } // demi-tour : voie d'en face
    }
    if (c.axis === 'z') { c.pos.set(c.line, 0, c.s); c.yaw += clamp(((c.dir > 0 ? 0 : Math.PI) - c.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI, -dt * 3, dt * 3); }
    else { c.pos.set(c.s, 0, c.line); c.yaw += clamp(((c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) - c.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI, -dt * 3, dt * 3); }
    c.pos.y = this.G.world.floor(c.pos.x, c.pos.z, 2) > 1 ? 0 : 0;
    if (!onIsland(c.pos.x, c.pos.z, 2)) c.active = false; // seulement si elle a vraiment quitté l'île (projetée à l'eau)
  }
  phys(c, dt) { // voiture projetée : vol, tonneaux, rebonds, puis carcasse ou retour à la route
    const G = this.G; c.physT += dt; c.vel.y -= 22 * dt;
    if (c.thrown && c.vel.length() > 10) G.combat.hit(t1.copy(c.pos).setY(c.pos.y + 0.8), 2.6, 70, t2.copy(c.vel).multiplyScalar(0.3), c, 'vehicle'); c.pos.addScaledVector(c.vel, dt); c.yaw += c.spin * dt; c.roll += c.spin * 0.6 * dt;
    const w = G.world.col.push(c.pos, 1.6, 1.4, 0.4); if (w) { const into = c.vel.x * w.x + c.vel.z * w.z; if (into < 0) { c.vel.x -= w.x * into * 1.5; c.vel.z -= w.z * into * 1.5; } }
    const fl = G.world.floor(c.pos.x, c.pos.z, c.pos.y + 0.5);
    if (c.pos.y < fl) { c.pos.y = fl; if (c.vel.y < -4) { c.vel.y *= -0.3; G.fx.dust(c.pos, 4, 3, 1.5); G.audio.play('crash', 0.4); c.hp -= 5; } else c.vel.y = 0; c.vel.x *= 0.92; c.vel.z *= 0.92; c.spin *= 0.8; c.roll *= 0.85; }
    if (G.world.water(c.pos.x, c.pos.z) && c.pos.y < -1) { c.active = false; G.fx.water(c.pos, t1.set(0, 8, 0), 20); }
    if (c.physT > 4 && c.vel.length() < 1) { c.thrown = false; if (c.wreck) c.state = 'wreck'; else if (!c.getaway && inPark(c.pos.x, c.pos.z)) c.active = false; else { c.state = 'drive'; c.roll = 0; c.v = 0; c.s = c.axis === 'z' ? c.pos.z : c.pos.x; } }
  }
  spawnPed(q, focus) {
    const r = this.rand, b = this.G.world.blocks[Math.floor(r() * this.G.world.blocks.length)]; if (b.zone === 'park' && r() < 0.5) return;
    const x = b.cx + (r() - 0.5) * (b.w - 1.5), z = b.cz + (r() < 0.5 ? -1 : 1) * (b.d / 2 - 1.2);
    if (Math.hypot(x - focus.x, z - focus.z) > 220 || Math.hypot(x - focus.x, z - focus.z) < 30) return;
    q.pos.set(x, 0.16, z); q.dir = r() < 0.5 ? 1 : -1; q.yaw = q.dir > 0 ? Math.PI / 2 : -Math.PI / 2; q.sp = 1.1 + r() * 0.6; q.state = 'walk'; q.lie = false; q.b = b; q.active = true;
  }
  walk(q, dt) {
    const G = this.G;
    if (q.state === 'thrown') {
      q.t += dt; q.vel.y -= 20 * dt; q.pos.addScaledVector(q.vel, dt); q.lie = true; const fl = G.world.floor(q.pos.x, q.pos.z, q.pos.y + 0.3);
      if (q.pos.y < fl) { q.pos.y = fl; q.vel.multiplyScalar(0.5); q.vel.y = 0; }
      if (q.t > 4) { q.state = 'walk'; q.lie = false; }
      return;
    }
    if (q.state === 'flee') { q.t += dt; const d = t1.subVectors(q.pos, q.fleeFrom).setY(0).normalize(); q.yaw = Math.atan2(d.x, d.z); q.pos.addScaledVector(d, 5 * dt); G.world.col.push(q.pos, 0.3, 1.7); if (q.t > 6) q.state = 'walk'; }
    else { q.pos.x += q.dir * q.sp * dt; if (Math.abs(q.pos.x - q.b.cx) > q.b.w / 2 - 0.8) { q.dir *= -1; q.yaw = q.dir > 0 ? Math.PI / 2 : -Math.PI / 2; } }
    q.pos.y = G.world.floor(q.pos.x, q.pos.z, q.pos.y + 0.5);
  }
}
