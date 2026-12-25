/* Caméra : 3e personne en orbite (souris), recul et champ de vision selon la vitesse, tremblements,
   écartée des murs par lancer de rayon ; 1re personne dans la tête du héros (modèle masqué). */
import * as THREE from 'three';
import { V, clamp, damp, dampV, dampA } from '../core/util.js';

const tgt = V(), want = V(), dir = V(), off = V();
export class Rig {
  constructor(G, cam) {
    this.G = G; this.cam = cam; this.fp = false; this.shakeA = 0; this.dist = 4.5; this.fov = 72; this.smooth = V(); this.first = true; this.roll = 0; this.tvel = V(); this.lastT = V(); this.colD = 99;
  }
  shake(a) { this.shakeA = Math.min(1.5, this.shakeA + a); }
  update(dt, hero) {
    const G = this.G, I = G.input, c = this.cam, info = hero.camInfo();
    const sens = 0.0022 * (G.save.opt.sens || 1);
    G.camYaw -= I.dx * sens; G.camPitch -= I.dy * sens * (G.save.opt.invertY ? -1 : 1);
    G.camPitch = clamp(G.camPitch, -1.45, 1.35);
    if (info.autoYaw !== undefined && Math.abs(I.dx) < 2) { G.camYaw = dampA(G.camYaw, info.autoYaw, 2.2, dt); G.camPitch = damp(G.camPitch, -0.12, 1.5, dt); } // véhicule : la caméra revient derrière
    // cible : au-dessus du héros, lissée (sinon la caméra tremble aux vitesses folles)
    tgt.copy(hero.pos); tgt.y += info.height;
    if (this.first) { this.smooth.copy(tgt); this.lastT.copy(tgt); this.tvel.set(0, 0, 0); this.first = false; this.colD = 99; }
    // anticipation : la cible avance de sa vitesse lissée (aucun retard à vitesse constante), puis rattrapage amorti (absorbe les secousses)
    const follow = info.follow ?? 22, jump = this.lastT.distanceTo(tgt);
    if (jump > 60) { this.smooth.copy(tgt); this.tvel.set(0, 0, 0); } // téléportation (portail, QG)
    else { dampV(this.tvel, off.subVectors(tgt, this.lastT).divideScalar(Math.max(dt, 1e-3)), 10, dt); this.smooth.addScaledVector(this.tvel, dt); }
    this.lastT.copy(tgt);
    dampV(this.smooth, tgt, follow, dt);
    const lag = this.smooth.distanceTo(tgt); if (lag > 12) this.smooth.lerp(tgt, 1 - 12 / lag); // retard borné, sans saut
    const fovT = (G.save.opt.fov || 72) + (info.fovAdd || 0);
    this.fov = damp(this.fov, fovT, 4, dt);
    if (this.fp) {
      hero.eye(c.position); hero.root.visible = !!info.fpBody;
      c.rotation.set(G.camPitch, G.camYaw, 0, 'YXZ');
    } else {
      hero.root.visible = true;
      this.dist = damp(this.dist, info.dist, 5, dt);
      dir.set(-Math.sin(G.camYaw) * Math.cos(G.camPitch), Math.sin(G.camPitch), -Math.cos(G.camYaw) * Math.cos(G.camPitch));
      off.set(Math.cos(G.camYaw), 0, -Math.sin(G.camYaw)).multiplyScalar(info.shoulder ?? 0.5);
      const pivot = V().copy(this.smooth).add(off);
      want.copy(pivot).addScaledVector(dir, -this.dist);
      // collision : on rapproche la caméra si un mur est entre elle et le héros
      const back = V().subVectors(want, pivot), L = back.length(); back.divideScalar(L || 1);
      // collision : on rentre tout de suite (pas de mur entre caméra et héros), on ressort en douceur
      const hit = G.world.col.ray(pivot, back, L + 0.4, false), free = hit ? Math.max(0.6, hit.t - 0.4) : L;
      this.colD = free < this.colD ? free : damp(this.colD, free, 3, dt);
      if (this.colD < L) want.copy(pivot).addScaledVector(back, this.colD);
      const fl = G.world.floor(want.x, want.z, want.y) + 0.3; if (want.y < fl) want.y = fl;
      c.position.copy(want);
      c.lookAt(want.clone().add(dir));
      this.roll = damp(this.roll, info.roll || 0, 5, dt); c.rotateZ(this.roll);
    }
    if (this.shakeA > 0) { const s = this.shakeA * 0.12; c.position.x += (Math.random() - 0.5) * s; c.position.y += (Math.random() - 0.5) * s; c.rotateZ((Math.random() - 0.5) * s * 0.1); this.shakeA = Math.max(0, this.shakeA - dt * 2.2); }
    if (Math.abs(c.fov - this.fov) > 0.05) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
