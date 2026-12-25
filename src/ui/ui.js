/* Écrans : titre, pause (sauvegarde n'importe où), réglages, commandes, roue des héros (Tab), carte (M).
   DA « planche de comics nocturne » sobre : cases encrées (cadre crème sur noir d'encre), récitatifs crème, accent
   jaune rare, couleur propre à chaque héros (voir style.css). */
import { Q, save as saveQ } from '../../../../assets/quality.js';
import { save, persist, wipe, heroSave, lvlXp } from '../core/save.js';
import { HEROES } from '../heroes/roster.js';
import { ISLAND, PARK, DOCKS, BRIDGE, FAR, STATUE, HQ, blocks } from '../world/layout.js';

const $ = (id) => document.getElementById(id);
const NUM = ['', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze'];
const CONTROLS = [
  ['Z Q S D', 'se déplacer'], ['Souris', 'caméra'], ['Clic gauche', 'attaque'], ['Clic droit', 'viser (toile, grappin, tir)'],
  ['Espace', 'sauter, monter en vol'], ['X', 'descendre en vol ; Spider-Man : bref = figure'], ['Maj', 'sprint, boost, hypervitesse'], ['1 2 3', 'pouvoirs'], ['Clic droit + Espace', 'Spider-Man : toile sur le point visé'], ['Clic droit maintenu', 'Spider-Man : verrouiller un ennemi (+ clic : rafale)'],
  ['F', 'pouvoir spécial'], ['G', 'armure (Iron Man)'], ['B', 'véhicule (Batman)'], ['E', 'monter, descendre, interagir'],
  ['Tab (maintenir)', 'roue des héros'], ['C', 'vue 3e / 1re personne'], ['M', 'carte'], ['R', 'réapparaître au QG'], ['Échap', 'pause et sauvegarde'],
];
export class UI {
  constructor(G) {
    this.G = G; this.s = $('screen'); this.wheelEl = $('wheel'); this.wheelOpen = false; this.mapOn = false; this.mapC = $('map');
    this.s.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { G.audio.play('ui'); this.act(b.dataset.a, b.dataset); } });
    this.s.addEventListener('input', (e) => { const r = e.target; if (r.dataset.opt) this.opt(r.dataset.opt, r.value); });
  }
  show(cls, html) { this.s.className = cls; this.s.innerHTML = html; this.s.hidden = false; }
  hide() { this.s.hidden = true; this.s.innerHTML = ''; }
  title(cont) {
    this.show('title', `<div class="ttl">
      <p class="kicker">Une ville. ${NUM[HEROES.length] || HEROES.length} héros. Toute la nuit.</p>
      <h1>Super-héros</h1>
      <p class="lede">Balance-toi entre les tours, vole au-dessus des toits, traverse la ville à la vitesse de l'éclair. Braquages, poursuites, robots : la ville a besoin de toi.</p>
      <div class="row"><button class="go" data-a="${cont ? 'continue' : 'new'}">Jouer</button>
      <button class="ghost" data-a="settings" data-back="title">Réglages</button><button class="ghost" data-quit>Quitter</button></div><div class="menu-liens"><button class="menu-lien" data-a="controls" data-back="title">Commandes</button></div></div>`);
  }
  pause() { // page de deux cases : le héros à gauche, les choix à droite
    const h = this.G.hero, hs = heroSave(h.id), lv = hs.lvl || 0;
    this.show('pause', `<div class="page" style="--hero:${h.def.css}">
      <div class="panel hero-case">
        <div class="strip"><span>PAUSE</span><h2>La ville attend</h2></div>
        <p class="big">${h.name}</p><p class="sub">${h.def.title} · niveau ${lv}</p>
        <p class="note">${hs.xp} / ${lvlXp(lv + 1)} XP</p>
        <dl class="mini"><div><dt>Réputation</dt><dd>${save.rep}</dd></div><div><dt>Braquages</dt><dd>${save.done.braquage}</dd></div><div><dt>Poursuites</dt><dd>${save.done.poursuite}</dd></div><div><dt>Robots</dt><dd>${save.done.robots}</dd></div></dl>
      </div>
      <div class="panel">
        <div class="strip"><h2>Choix</h2></div>
        <div class="col">
          <button class="go" data-a="resume">Continuer</button>
          <button class="ghost" data-a="restart">Recommencer</button>
          <button class="ghost" data-a="settings" data-back="pause">Réglages</button>
          <button class="ghost" data-a="quit">Écran titre</button>
        </div>
        <div class="menu-liens"><button class="menu-lien" data-a="save">Sauvegarder</button><button class="menu-lien" data-a="hq">Téléporter au QG</button><button class="menu-lien" data-a="controls" data-back="pause">Commandes</button></div>
        <p class="note" id="msg"></p>
      </div></div>`);
  }
  settings(back) {
    const seg = (k, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-a="q" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    this.show('pause', `<div class="panel"><div class="strip"><span>RÉGLAGES</span><h2>Options</h2></div>
      <div class="form">
        <label>Qualité graphique ${seg('mode', [['auto', 'Auto'], ['bas', 'Bas'], ['moyen', 'Moyen'], ['haut', 'Haut']], Q.mode)}</label>
        <label>Ombres ${seg('shadows', [[1, 'Oui'], [0, 'Non']], +Q.shadows)}</label>
        <label>Distance d'affichage ${seg('dist', [['proche', 'Proche'], ['normal', 'Normale'], ['loin', 'Loin']], Q.dist)}</label>
        <label>Limite d'images ${seg('fps30', [[1, '30 i/s'], [0, '60 i/s']], +Q.fps30)}</label>
        <label>Volume <input type="range" min="0" max="1" step="0.05" value="${save.opt.vol}" data-opt="vol"></label>
        <label>Sensibilité de la souris <input type="range" min="0.3" max="2.5" step="0.05" value="${save.opt.sens}" data-opt="sens"></label>
        <label>Champ de vision <input type="range" min="60" max="95" step="1" value="${save.opt.fov}" data-opt="fov"></label>
        <label>Durée d'une journée ${seg('daySec', [[720, '12 min'], [1440, '24 min'], [2880, '48 min'], [0, 'Figée']], save.opt.daySec)}</label>
        <label>Inverser la souris (haut/bas) ${seg('invertY', [[1, 'Oui'], [0, 'Non']], +save.opt.invertY)}</label>
      </div>
      <p class="note">Qualité « Bas » : bâtiments simplifiés, rechargez la page pour l'appliquer à la ville.</p>
      <div class="row"><button class="go" data-a="back" data-back="${back}">Retour</button>${back === 'title' ? '<button class="ghost" data-a="wipe">Effacer la sauvegarde</button>' : ''}</div></div>`);
  }
  controls(back) {
    this.show('pause', `<div class="panel"><div class="strip"><span>COMMANDES</span><h2>Clavier et souris</h2></div>
      <table class="keys">${CONTROLS.map(([k, d]) => `<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`).join('')}</table>
      <div class="row"><button class="go" data-a="back" data-back="${back}">Retour</button></div></div>`);
  }
  act(a, d) {
    const G = this.G;
    if (a === 'new') G.start(false);
    else if (a === 'restart') { G.toTitle(); G.start(false); } // au QG, progression gardée
    else if (a === 'continue') G.start(true);
    else if (a === 'resume') G.resume();
    else if (a === 'save') { const ok = G.saveGame(); $('msg').textContent = ok ? 'Partie sauvegardée.' : 'Impossible de sauvegarder (stockage plein ?)'; }
    else if (a === 'hq') { G.respawn(); G.resume(); }
    else if (a === 'settings') this.settings(d.back);
    else if (a === 'controls') this.controls(d.back);
    else if (a === 'back') { if (d.back === 'title') this.title(!!save.pos || save.rep > 0); else this.pause(); }
    else if (a === 'quit') { G.saveGame(); G.toTitle(); }
    else if (a === 'wipe') { wipe(); this.title(false); }
    else if (a === 'q') {
      const k = d.k, v = d.v;
      if (k === 'fps30') { save.opt.fps30 = v === '1'; Q.fps30 = save.opt.fps30; persist(); } // propre à ce jeu : ne change pas les autres jeux
      else if (k in Q) { if (k === 'shadows') Q[k] = v === '1'; else Q[k] = v; const mine = Q.fps30; Q.fps30 = this.G.globalFps30; saveQ(); Q.fps30 = mine; dispatchEvent(new CustomEvent('gamesettings', { detail: { ...Q } })); }
      else { save.opt[k] = k === 'invertY' ? v === '1' : +v; persist(); }
      this.settings(this.s.querySelector('[data-a="back"]').dataset.back);
    }
  }
  opt(k, v) { save.opt[k] = +v; if (k === 'vol') this.G.audio.setVol(+v); persist(); }

  /* ---------- roue des héros (maintenir Tab : le monde ralentit, la souris choisit, relâcher valide) ---------- */
  buildWheel() {
    // ellipse plus large que haute : les cases (168 x 58 px) ne se touchent pas, même à 9 héros ; réduite sur petit écran
    const n = HEROES.length, rx = Math.min(390, innerWidth * 0.5 - 100), ry = Math.min(255, innerHeight * 0.5 - 50); this.wk = rx / ry;
    this.wheelEl.innerHTML = `<div class="wring">${HEROES.map((d, i) => {
      const a = -Math.PI / 2 + i * Math.PI * 2 / n, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
      return `<div class="wslot" data-i="${i}" style="--hero:${d.css};transform:translate(${x}px,${y}px)"><b>${d.name}</b><small>${d.title}</small></div>`;
    }).join('')}<div class="wcenter"><span>HÉROS</span><b id="wname"></b><small id="wdesc"></small></div></div>`;
    this.wheelBuilt = true;
  }
  wheelTick(I, dt) {
    if (I.hit.wheel && !this.wheelOpen) {
      this.buildWheel(); // à chaque ouverture : suit la taille de la fenêtre
      this.wheelOpen = true; this.wheelEl.hidden = false; this.wx = 0; this.wy = 0; this.wsel = -1; this.G.audio.play('ui');
    }
    if (!this.wheelOpen) return;
    this.G.slow(0.12, 0.2);
    if (this.G.input.locked) { this.wx += I.dx; this.wy += I.dy; } else if (I.mx !== undefined) { this.wx = I.mx - innerWidth / 2; this.wy = I.my - innerHeight / 2; } // sans capture de la souris : position du pointeur
    I.dx = I.dy = 0; const L = Math.hypot(this.wx, this.wy);
    if (L > 160) { this.wx *= 160 / L; this.wy *= 160 / L; }
    const n = HEROES.length; // sélection dans le repère du cercle (wk = rx / ry) : la case visée suit l'ellipse
    if (L > 40) { let a = Math.atan2(this.wy * (this.wk || 1), this.wx) + Math.PI / 2; a = (a + Math.PI * 2) % (Math.PI * 2); const s = Math.round(a / (Math.PI * 2 / n)) % n; if (s !== this.wsel) { this.wsel = s; this.G.audio.play('ui'); } }
    this.wheelEl.querySelectorAll('.wslot').forEach((e, i) => { e.classList.toggle('on', i === this.wsel); e.classList.toggle('cur', HEROES[i].id === this.G.hero.id); });
    const d = HEROES[this.wsel]; $('wname').textContent = d ? d.name : this.G.hero.name; $('wdesc').textContent = d ? d.blurb : 'Bouge la souris vers un héros';
    if (!I.down.wheel) { this.wheelOpen = false; this.wheelEl.hidden = true; if (d) this.G.switchHero(d.id); }
  }

  /* ---------- carte (M) ---------- */
  toggleMap() { this.mapOn = !this.mapOn; this.mapC.hidden = !this.mapOn; }
  drawMap(markers = []) {
    if (!this.mapOn) return;
    const c = this.mapC, W = c.width = Math.min(innerWidth - 40, 900), H = c.height = Math.min(innerHeight - 40, 760), g = c.getContext('2d');
    const x0 = -1200, x1 = 1800, z0 = -1300, z1 = 1650, sc = Math.min(W / (x1 - x0), H / (z1 - z0)), ox = (W - (x1 - x0) * sc) / 2, oz = (H - (z1 - z0) * sc) / 2;
    const X = (x) => ox + (x - x0) * sc, Z = (z) => oz + (z - z0) * sc;
    g.fillStyle = 'rgba(6,14,26,.94)'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1a2534'; g.fillRect(X(ISLAND.x0), Z(ISLAND.z0), (ISLAND.x1 - ISLAND.x0) * sc, (ISLAND.z1 - ISLAND.z0) * sc);
    g.fillRect(X(FAR.x0), Z(FAR.z0), (FAR.x1 - FAR.x0) * sc, (FAR.z1 - FAR.z0) * sc);
    g.beginPath(); g.arc(X(STATUE.x), Z(STATUE.z), STATUE.r * sc, 0, 7); g.fill();
    g.fillStyle = '#2b3a4d'; for (const b of blocks()) if (b.zone !== 'park') g.fillRect(X(b.cx - b.w / 2), Z(b.cz - b.d / 2), b.w * sc, b.d * sc);
    g.fillStyle = '#1f4a2e'; g.fillRect(X(PARK.x0), Z(PARK.z0), (PARK.x1 - PARK.x0) * sc, (PARK.z1 - PARK.z0) * sc);
    g.fillStyle = '#3a3226'; g.fillRect(X(DOCKS.x0), Z(DOCKS.z0), (DOCKS.x1 - DOCKS.x0) * sc, (DOCKS.z1 - DOCKS.z0) * sc);
    g.strokeStyle = '#8aa'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(BRIDGE.x0), Z(BRIDGE.z)); g.lineTo(X(1390), Z(BRIDGE.z)); g.stroke();
    g.fillStyle = '#7fdcff'; g.beginPath(); g.arc(X(HQ.x), Z(HQ.z), 6, 0, 7); g.fill(); g.font = '600 14px Rajdhani, sans-serif'; g.fillText('QG', X(HQ.x) + 9, Z(HQ.z) + 5);
    for (const m of markers) { g.fillStyle = m.color; g.beginPath(); g.arc(X(m.x), Z(m.z), 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(m.label, X(m.x) + 10, Z(m.z) + 5); }
    const h = this.G.hero; g.save(); g.translate(X(h.pos.x), Z(h.pos.z)); g.rotate(-this.G.camYaw); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(-6, 7); g.closePath(); g.fill(); g.restore();
    g.fillStyle = '#9fb3c8'; g.font = '600 14px Rajdhani, sans-serif'; g.fillText('M : fermer la carte', 14, H - 14);
  }
}
