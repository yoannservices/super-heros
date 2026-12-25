/* Effets de vol communs (Superman, Iron Man, Thor, Doctor Strange, vol plané de Batman, chutes de Spider-Man), réglés par la vitesse :
   filets d'air autour du héros, rubans aux mains et aux pieds, cône de vapeur au passage du son, sillage sur l'eau ou la rue. */
import * as THREE from 'three';
import { V, clamp } from '../core/util.js';

const R = Math.random, dir = V(), a = V(), b = V(), cf = V(), sideV = V(), upV = V();

// traînée en ruban : points récents d'un objet ; s'arrête avant la caméra (sinon un mur de lumière bouche la vue)
export class Tail {
  constructor(n = 14, w = 0.035, life = 0.35) { this.n = n; this.w = w; this.life = life; this.p = []; }
  add(x, y, z, t) { const q = this.p.length >= this.n ? this.p.pop() : { v: V(), t: 0 }; q.v.set(x, y, z); q.t = t; this.p.unshift(q); }
  draw(fx, cam, t, col, al) {
    cam.getWorldDirection(cf); let prev = null, pw = 0;
    for (const q of this.p) {
      const k = 1 - (t - q.t) / this.life; const d = b.subVectors(q.v, cam.position).dot(cf); if (k <= 0 || d < 1.5) break;
      const w = this.w * k; if (prev) fx.trail(prev, q.v, pw, w, col, al * k * Math.min(1, (d - 1.5) / 4)); // fondu près de la caméra
      prev = q.v; pw = w;
    }
  }
}

export class Flight {
  constructor(G) { this.G = G; this.tails = ['handL', 'handR', 'footL', 'footR'].map((k) => ({ k, tail: new Tail() })); this.wind = Array.from({ length: 34 }, () => ({ p: V(), on: false })); this.boom = false; }
  update(dt, h) {
    const G = this.G, fx = G.fx, sp = h.vel.length(), mode = h.ps.mode, fly = !h.vehicle && !h.ground && (h.flying || ['fly', 'glide', 'swing', 'air', 'fall'].includes(mode)), k = fly ? clamp((sp - 20) / 70, 0, 1) : 0;
    if (h.id !== this.id || k <= 0) { this.id = h.id; for (const o of this.tails) o.tail.p.length = 0; for (const s of this.wind) s.on = false; if (sp < 90) this.boom = false; return; }
    dir.copy(h.vel).divideScalar(sp); const c = h.def.color, col = [0.55 + c[0] * 0.35, 0.6 + c[1] * 0.35, 0.65 + c[2] * 0.35], feet = h.id !== 'ironman'; // Iron Man : ses réacteurs font déjà les pieds et les paumes
    h.root.updateMatrixWorld(true);
    if (feet) for (const o of this.tails) { h.wpos(h.rig[o.k], a); o.tail.add(a.x, a.y, a.z, G.t); o.tail.draw(fx, G.cam, G.t, col, 0.24 * k); }
    // filets d'air : traits fixes dans le monde, semés devant, remis en jeu quand la caméra les dépasse
    sideV.crossVectors(dir, Math.abs(dir.y) > 0.95 ? a.set(1, 0, 0) : a.set(0, 1, 0)).normalize(); upV.crossVectors(sideV, dir); G.cam.getWorldDirection(cf);
    const n = Math.round(this.wind.length * k);
    for (let i = 0; i < this.wind.length; i++) {
      const s = this.wind[i]; if (i >= n) { s.on = false; continue; }
      if (!s.on || b.subVectors(s.p, G.cam.position).dot(dir) < -4 || s.p.distanceTo(h.pos) > 90) { const g = R() * 6.283, r = 2.2 + R() * 8; s.p.copy(h.pos).addScaledVector(dir, (s.on ? 30 : 0) + R() * 45).addScaledVector(sideV, Math.cos(g) * r).addScaledVector(upV, Math.sin(g) * r + 1); s.on = true; }
      const L = 1 + sp * 0.022; a.copy(s.p).addScaledVector(dir, L); fx.trail(s.p, a, 0.004, 0.018, [0.85, 0.92, 1], 0.32 * k);
    }
    // passage du son : cônes de vapeur qui s'ouvrent derrière lui, anneaux en travers de la route
    if (sp > 115 && !this.boom) { this.boom = true; a.copy(h.pos).setY(h.pos.y + 1); for (let i = 0; i < 3; i++) fx.ring(b.copy(a).addScaledVector(dir, -i * 5), 16 - i * 4, 0.5 + i * 0.12, [0.85, 0.92, 1], dir.clone()); fx.dome(a, 14, 0.45, [0.8, 0.9, 1]); for (let i = 0; i < 26; i++) { const g = i / 26 * 6.283, cx = Math.cos(g), cy = Math.sin(g); fx.smoke.emit(a.x + sideV.x * cx + upV.x * cy, a.y + sideV.y * cx + upV.y * cy, a.z + sideV.z * cx + upV.z * cy, (sideV.x * cx + upV.x * cy) * 22, (sideV.y * cx + upV.y * cy) * 22, (sideV.z * cx + upV.z * cy) * 22, 0.7, 1.5, 6, 0.95, 0.97, 1, 0.4, 0, 2.5); } }
    if (sp < 90) this.boom = false;
    if (sp > 95 && sp < 175) fx.cone(a.copy(h.pos).setY(h.pos.y + 1), dir, 1.5 + sp * 0.008, 0.55 * (1 - Math.abs(sp - 130) / 45)); // cône de condensation autour de la vitesse du son
    // sillage : eau soulevée en deux gerbes, poussière de rue
    if (sp > 28) {
      const w = G.world.water(h.pos.x, h.pos.z), f = w ? G.world.WATER_Y : G.world.floor(h.pos.x, h.pos.z, h.pos.y + 0.5), hgt = h.pos.y - f;
      if (hgt < 9) { const q = 1 - hgt / 9; for (let i = 0; i < 3; i++) if (R() < q) { const s = i % 2 ? 1 : -1, o = (0.8 + R() * 1.4) * s; if (w) fx.smoke.emit(h.pos.x + sideV.x * o, f + 0.2, h.pos.z + sideV.z * o, sideV.x * s * 6 + h.vel.x * 0.25, 5 + R() * 7 * q, sideV.z * s * 6 + h.vel.z * 0.25, 0.9, 0.5, 2.6, 0.86, 0.93, 1, 0.5, 12, 0.6); else fx.smoke.emit(h.pos.x + sideV.x * o, f + 0.2, h.pos.z + sideV.z * o, sideV.x * s * 5 + h.vel.x * 0.2, 1 + R() * 2, sideV.z * s * 5 + h.vel.z * 0.2, 1, 0.8, 3.2, 0.55, 0.53, 0.5, 0.25 * q, -0.2, 1.5); } }
    }
  }
}
