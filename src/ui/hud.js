/* HUD : santé, énergie, pouvoirs, viseur, vitesse, messages ; en vue 1re personne, masque du héros dessiné sur un canvas 2D
   (casque d'Iron Man complet, lentilles de Spider-Man, capuche de Batman...). */
import { clamp, kmh } from '../core/util.js';

const $ = (id) => document.getElementById(id);
export class HUD {
  constructor(G) {
    this.G = G; this.el = $('hud'); this.c = $('hud2d'); this.g = this.c.getContext('2d'); this.toastT = 0; this.hurtA = 0; this.t = 0;
    this.big = document.createElement('div'); this.big.id = 'h-big'; this.el.append(this.big);
  }
  resize() { const r = Math.min(devicePixelRatio || 1, 1.5); this.c.width = innerWidth * r; this.c.height = innerHeight * r; this.scale = r; }
  show(on) { this.el.hidden = !on; this.c.style.display = on ? '' : 'none'; document.getElementById('pause-btn').hidden = !on; }
  setHero(h) {
    document.documentElement.style.setProperty('--hero', h.def.css);
    $('h-hero').innerHTML = `<b>${h.name}</b><small>${h.def.title}</small>`;
    this.powersKey = '';
  }
  toast(s, d = 3) { const e = $('h-toast'); e.textContent = s; e.classList.add('on'); this.toastT = d; }
  bigText(s, d = 1.6) { this.big.textContent = s; this.big.classList.remove('on'); void this.big.offsetWidth; this.big.classList.add('on'); this.bigT = d; }
  prompt(s) { const e = $('h-prompt'); if (e.textContent !== (s || '')) e.textContent = s || ''; }
  hurt(n) { this.hurtA = Math.min(1, this.hurtA + n / 40); this.G.audio.play('hurt'); this.G.hero.hurtT = this.G.hero.t; }
  event(html) { const e = $('h-event'); if (e.innerHTML !== (html || '')) e.innerHTML = html || ''; }
  update(dt) {
    const G = this.G, h = G.hero, info = h.hud();
    this.t += dt;
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('h-toast').classList.remove('on'); }
    const bars = `<div class="bar hp"><i style="width:${(h.hp / h.maxHp * 100).toFixed(1)}%"></i><span>SANTÉ</span></div>` +
      (info.energy !== undefined ? `<div class="bar en"><i style="width:${(info.energy * 100).toFixed(1)}%"></i><span>${info.energyName || 'ÉNERGIE'}</span></div>` : '');
    if (bars !== this.barsH) { $('h-bars').innerHTML = bars; this.barsH = bars; }
    const pw = h.powers.map((p) => `<li class="${p.on ? 'on' : ''} ${p.ready < 1 ? 'cd' : ''}"><kbd>${p.k}</kbd><span>${p.name}</span><i style="width:${(p.ready * 100).toFixed(0)}%"></i></li>`).join('');
    if (pw !== this.powersKey) { $('h-powers').innerHTML = `<ul>${pw}</ul>`; this.powersKey = pw; }
    const sp = Math.hypot(h.vel.x, h.vel.y, h.vel.z), st = info.speed ?? sp;
    const spd = `<b>${kmh(st)}</b><small>km/h</small>${info.status ? `<em>${info.status}</em>` : ''}`;
    if (spd !== this.spdH) { $('h-speed').innerHTML = spd; this.spdH = spd; }
    $('h-cross').className = info.cross || (G.rig.fp ? 'dot' : '');
    this.prompt(info.prompt || G.events?.list.find((e) => e.prompt)?.prompt || G.hqPrompt);
    this.hurtA = Math.max(0, this.hurtA - dt * 0.8);
    this.draw(h, info);
  }
  // une flèche par incident en cours, à sa couleur, en haut de l'écran ; vers le haut = droit devant
  arrows(g, W, s) {
    const G = this.G, list = G.events?.markers() || []; if (!list.length) return;
    const fw = G.cam.getWorldDirection(G.cam.position.clone()), p = G.hero.pos;
    list.forEach((m, i) => {
      const dx = m.x - p.x, dz = m.z - p.z, a = Math.atan2(fw.x * dz - fw.z * dx, fw.x * dx + fw.z * dz);
      const x = W / 2 + (i - (list.length - 1) / 2) * 90 * s, y = (G.rig.fp && G.hero.id === 'ironman' ? 104 : 30) * s; // sous le compas du casque d'Iron Man
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = m.color; g.strokeStyle = '#0b0b0f'; g.lineWidth = 3 * s;
      g.beginPath(); g.moveTo(0, -22 * s); g.lineTo(15 * s, 16 * s); g.lineTo(0, 7 * s); g.lineTo(-15 * s, 16 * s); g.closePath(); g.stroke(); g.fill(); g.restore();
      g.font = `700 ${15 * s}px "Saira Condensed", sans-serif`; g.textAlign = 'center'; g.lineWidth = 3 * s; g.strokeStyle = '#0b0b0f';
      const t = `${Math.round(Math.hypot(dx, dz))} m`; g.strokeText(t, x, y + 40 * s); g.fillStyle = m.color; g.fillText(t, x, y + 40 * s);
    });
  }
  // couche 2D : vignette de dégâts, lignes de vitesse, masques en 1re personne
  draw(h, info) {
    const g = this.g, W = this.c.width, H = this.c.height, s = this.scale, G = this.G;
    g.clearRect(0, 0, W, H);
    if (info.speedLines > 0.02) { // lignes de vitesse sur les bords
      const k = info.speedLines; g.save(); g.translate(W / 2, H / 2); g.strokeStyle = info.lineColor || 'rgba(255,255,255,1)';
      for (let i = 0; i < 70 * k; i++) {
        const a = Math.random() * Math.PI * 2, r0 = (0.35 + Math.random() * 0.25) * Math.hypot(W, H) * 0.5, r1 = r0 + (40 + Math.random() * 200) * k * s;
        g.globalAlpha = 0.15 + Math.random() * 0.35 * k; g.lineWidth = (1 + Math.random() * 2) * s;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
      g.restore(); g.globalAlpha = 1;
    }
    if (G.rig.fp && h.drawMask && !h.vehicle) h.drawMask(g, W, H, s, this.t, info);
    if (h.overlay) h.overlay(g, W, H, s, this.t, info);
    this.arrows(g, W, s);
    if (this.hurtA > 0.01) {
      const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      gr.addColorStop(0, 'rgba(160,0,0,0)'); gr.addColorStop(1, `rgba(170,10,10,${clamp(this.hurtA, 0, 0.7)})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    if (G.timeScale < 0.6) { g.fillStyle = `rgba(40,80,140,${(1 - G.timeScale) * 0.18})`; g.fillRect(0, 0, W, H); }
  }
}
