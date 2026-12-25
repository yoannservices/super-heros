/* Événements de la ville : braquages, poursuites, robots. Un directeur en lance un de temps en temps autour du
   joueur (colonne de lumière visible de loin, point sur la carte, panneau en haut à gauche). Réussite = XP au héros actif,
   réputation, compteur sauvegardé. */
import * as THREE from 'three';
import { Enemy } from './enemies.js';
import { V, clamp, rng } from '../core/util.js';
import { gain, save, persist } from '../core/save.js';
import { onIsland, roads, inPark, LANE_AV, LANE_ST } from './layout.js';

const t1 = V(), t2 = V();
const INFO = {
  braquage: { name: 'Braquage', color: '#ff5a3a', xp: 90, rep: 10 },
  poursuite: { name: 'Poursuite', color: '#ffb340', xp: 110, rep: 12 },
  robots: { name: 'Attaque de robots', color: '#39d5ff', xp: 130, rep: 15 },
};

function beacon(color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 600, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.geometry.translate(0, 300, 0); m.userData.noLod = true; m.renderOrder = 3; return m;
}

export class Events {
  constructor(G) {
    this.G = G; this.list = []; this.next = 25; this.n = 0; this.rand = rng(Date.now() & 0xffff); this.R = roads(); this.robotsN = 0; }
  markers() { return this.list.map((e) => ({ x: e.pos.x, z: e.pos.z, color: INFO[e.type].color, label: INFO[e.type].name })); }
  // lieu au hasard dans la rue, entre 160 et 420 m du héros
  spot(min = 160, max = 420) {
    const h = this.G.hero.pos, r = this.rand;
    for (let k = 0; k < 30; k++) {
      const a = r() * Math.PI * 2, d = min + r() * (max - min), axZ = r() < 0.5;
      let x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      if (axZ) x = this.R.avenues.reduce((b, v) => (Math.abs(v - x) < Math.abs(b - x) ? v : b)); else z = this.R.streets.reduce((b, v) => (Math.abs(v - z) < Math.abs(b - z) ? v : b));
      if (onIsland(x, z, -20) && !inPark(x, z, 6)) return V(x, 0, z);
    }
    return V(h.x + 100, 0, h.z);
  }
  start(type) {
    const G = this.G, e = { type, t: 0, enemies: [], pos: this.spot(), done: false, limit: 300 };
    e.beam = beacon(INFO[type].color); e.beam.position.copy(e.pos); G.scene.add(e.beam);
    if (type === 'braquage') {
      for (let i = 0; i < 5; i++) e.enemies.push(this.enemy(i % 2 ? 'gunman' : 'thug', t1.copy(e.pos).add(V((this.rand() - 0.5) * 10, 0, (this.rand() - 0.5) * 10))));
      e.flee = this.rand() < 0.5; // une partie de la bande s'enfuit en voiture
    } else if (type === 'poursuite') {
      const car = G.traffic.cars.find((c) => !c.active && c.kit !== 12) || G.traffic.cars.find((c) => c.kit !== 12);
      G.traffic.spawnCar(car, e.pos); car.pos.copy(e.pos); car.keep = true; car.vmax = 30; car.v = 20; car.hp = 220; car.wreck = false; car.getaway = true; car.friendly = false; car.radius = 2.4;
      car.s = car.axis === 'z' ? car.pos.z : car.pos.x; car.line = car.axis === 'z' ? car.pos.x + (car.dir > 0 ? -LANE_AV[0] : LANE_AV[0]) : car.pos.z + (car.dir > 0 ? LANE_ST : -LANE_ST);
      e.car = car; e.trail = []; e.police = G.traffic.cars.filter((c) => !c.active && c !== car && (c.pool || c.kit === 12)).slice(0, 2); // le trafic est au complet : police prise dans la réserve
      for (const p of e.police) { p.active = true; p.keep = true; p.state = 'escort'; p.kit = 12; p.spot = null; p.wreck = false; p.pos.copy(car.pos); p.yaw = car.yaw; p.roll = 0; p.pitch = 0; p.hp = 999; }
      e.limit = 150; G.audio.play('alert');
    } else if (type === 'robots') {
      this.robotsN++;
      for (let i = 0; i < 5; i++) e.enemies.push(this.enemy('drone', t1.copy(e.pos).add(V((this.rand() - 0.5) * 30, 0, (this.rand() - 0.5) * 30))));
      for (let i = 0; i < 2; i++) e.enemies.push(this.enemy('robot', t1.copy(e.pos).add(V((this.rand() - 0.5) * 20, 0, (this.rand() - 0.5) * 20))));
      if (this.robotsN % 3 === 0) { e.enemies.push(this.enemy('boss', e.pos.clone())); e.boss = true; }
    }
    this.list.push(e); G.audio.play('alert');
    G.hud.toast(`${INFO[type].name} signalé à ${Math.round(e.pos.distanceTo(G.hero.pos))} m${e.boss ? ' · robot géant !' : ''}`, 4);
    return e;
  }
  enemy(type, p) { const G = this.G, en = new Enemy(G, type, p); en.pos.y = G.world.floor(p.x, p.z, p.y + 300) + (type === 'drone' ? en.pos.y - p.y : 0); G.combat.register(en); return en; }
  finish(e, ok) {
    const G = this.G; e.done = true; G.scene.remove(e.beam);
    for (const en of e.enemies) if (!en.dead) en.dispose();
    if (e.car) { e.car.keep = false; e.car.getaway = false; e.car.friendly = true; e.car.vmax = 10; }
    if (e.police) for (const p of e.police) { p.keep = false; p.state = 'drive'; p.active = false; }
    if (ok) {
      const inf = INFO[e.type], bonus = 0, up = gain(G.hero.id, inf.xp + bonus + (e.boss ? 200 : 0), inf.rep);
      save.done[e.type]++; persist();
      G.hud.bigText({ braquage: 'Braquage déjoué', poursuite: 'Fuyards arrêtés', robots: 'Robots détruits' }[e.type]); G.audio.play('ok');
      G.hud.toast(`+${inf.xp + bonus} XP pour ${G.hero.name}${up ? ' · niveau supérieur !' : ''}`, 4);
    } else G.hud.toast(`${INFO[e.type].name} : trop tard…`, 3);
  }
  update(dt, wdt) {
    const G = this.G, h = G.hero;
    this.next -= dt;
    if (this.next <= 0 && this.list.length < 2) { this.next = 45 + this.rand() * 35; const types = ['braquage', 'poursuite', 'robots']; this.start(types[this.n++ % 3 === 0 ? 0 : Math.floor(this.rand() * 3)]); }
    let panel = '';
    for (const e of this.list) {
      e.t += dt; const dist = e.pos.distanceTo(t1.copy(h.pos).setY(0)), inf = INFO[e.type];
      e.beam.material.opacity = clamp(dist / 400, 0.05, 0.22); e.beam.position.copy(e.pos);
      let line = '';
      if (e.type === 'braquage' || e.type === 'robots') {
        const left = e.enemies.filter((x) => !x.dead).length;
        for (const en of e.enemies) if (!en.gone && dist > 250) { en.cd = Math.max(en.cd, 0.5); }
        if (e.flee && dist < 60 && !e.fled) { e.fled = true; const p = this.start('poursuite'); p.pos.copy(e.pos); p.car.pos.copy(e.pos); G.hud.toast('Une partie de la bande s’enfuit en voiture !'); }
        if (e.enemies.length && left === 0) this.finish(e, true);
        line = e.type === 'robots' ? `${left} machine${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''}${e.boss && e.enemies.at(-1).hp > 0 ? ` · robot géant ${Math.round(e.enemies.at(-1).hp / e.enemies.at(-1).maxHp * 100)} %` : ''}` : `${left} malfaiteur${left > 1 ? 's' : ''}`;
      } else if (e.type === 'poursuite') {
        const c = e.car; e.pos.copy(c.pos).setY(0);
        e.trail.unshift({ p: c.pos.clone(), yaw: c.yaw }); if (e.trail.length > 120) e.trail.length = 120;
        e.police.forEach((p, i) => { const k = e.trail[Math.min(e.trail.length - 1, 30 + i * 28)]; if (k && p.state === 'escort') { p.pos.copy(k.p); p.yaw = k.yaw; } if (Math.sin(G.t * 12 + i) > 0) G.fx.add.emit(p.pos.x, p.pos.y + 1.7, p.pos.z, 0, 0, 0, 0.08, 1.4, 1.4, i % 2 ? 0.2 : 1, 0.3, i % 2 ? 1 : 0.2, 1, 0, 0); });
        if (Math.random() < 0.05) G.audio.play('alert');
        if (c.hp <= 0 || c.state !== 'drive') { if (!e.stopped) { e.stopped = true; c.v = 0; c.state = c.wreck ? c.state : 'stop'; for (let i = 0; i < 2; i++) e.enemies.push(this.enemy(i ? 'gunman' : 'thug', t1.copy(c.pos).add(V(2 + i, 0, 2)))); G.hud.toast('Voiture arrêtée : maîtrise les fuyards !'); } }
        else if (c.webbed) c.v *= 0.9;
        const left = e.enemies.filter((x) => !x.dead).length;
        if (e.stopped && left === 0) this.finish(e, true);
        line = e.stopped ? `${left} fuyard${left > 1 ? 's' : ''}` : `voiture en fuite · blindage ${Math.max(0, Math.round(c.hp / 220 * 100))} %`;
      }
      if (e.t > e.limit && !e.done) this.finish(e, false);
      const ang = Math.atan2(e.pos.x - h.pos.x, e.pos.z - h.pos.z) - (G.camYaw + Math.PI);
      panel += `<div class="ev" style="border-color:${inf.color}"><b><i class="arr" style="transform:rotate(${(-ang * 180 / Math.PI).toFixed(0)}deg)">▲</i> ${inf.name}</b><small>${Math.round(dist)} m · ${line}</small></div>`;
    }
    this.list = this.list.filter((e) => !e.done);
    G.hud.event(panel);
  }
}
