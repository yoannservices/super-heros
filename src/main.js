/* Nuit Haute : super-héros dans une grande ville. Boucle, état du jeu (titre, partie, pause), héros, monde, caméra.
   Le héros avance au temps réel ; le monde (trafic, ennemis, effets) au temps ralenti (G.timeScale) quand un pouvoir le ralentit. */
import * as THREE from 'three';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { save, persist, hasSave } from './core/save.js';
import { V, clamp } from './core/util.js';
import { buildCity } from './world/city.js';
import { Sky } from './world/sky.js';
import { HQ } from './world/layout.js';
import { Rig } from './camera/rig.js';
import { FX } from './fx/fx.js';
import { Flight } from './fx/flight.js';
import { HUD } from './ui/hud.js';
import { UI } from './ui/ui.js';
import { Combat } from './world/combat.js';
import { HEROES } from './heroes/roster.js';
import { Q } from '../../../assets/quality.js';
import { Traffic } from './world/traffic.js';
import { Events } from './world/events.js';
import { buildHQ } from './world/hq.js';

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(72, 1, 0.1, 5000); cam.rotation.order = 'YXZ';

const G = {
  renderer, scene, cam, save, camYaw: 0, camPitch: -0.15, timeScale: 1, slowT: 0, state: 'title', t: 0,
  input: new Input(canvas), audio: new Audio(), heroes: {}, hero: null,
};
G.audio.setVol(save.opt.vol);
// cible 30 images/s (choix de Yoann) : plafond 30 activé en mémoire pour ce jeu seulement, jamais écrit dans les réglages communs
G.globalFps30 = Q.fps30; Q.fps30 = save.opt.fps30 ?? true;
G.world = buildCity(scene);
G.sky = new Sky(scene); G.sky.t = save.time ?? 21.5; G.sky.bakeEnv(renderer);
G.fx = new FX(scene); G.fx.floor = (x, z, y) => G.world.floor(x, z, y);
G.flight = new Flight(G);
G.rig = new Rig(G, cam);
G.hud = new HUD(G);
G.combat = new Combat(G);
G.ui = new UI(G);
G.traffic = new Traffic(G);
G.events = new Events(G);
G.hq = buildHQ(G);
G.world.react = (p, r, f, src) => G.traffic.react(p, r, f, src);
globalThis.__nh = G; // inspection pendant les tests

for (const def of HEROES) G.heroes[def.id] = new def.cls(G, def);

// ralenti du monde (sens d'araignée, temps ralenti de Flash, roue des héros)
G.slow = (k, d) => { G.slowK = k; G.slowT = Math.max(G.slowT, d); };
G.switchHero = (id) => {
  const prev = G.hero, next = G.heroes[id]; if (!next || prev === next) return;
  const p = prev ? prev.pos.clone() : V(HQ.x, HQ.y + 2, HQ.z + 30), v = prev ? prev.vel.clone() : V();
  prev?.leave();
  next.spawn(p, v, prev ? prev.yaw : 0); G.hero = next; save.hero = id;
  G.fx.sparks(V(p.x, p.y + 1, p.z), 40, next.def.color, 6, 0.6, 0.4); G.audio.play('ok');
  G.hud.setHero(next);
};
G.down = (h) => { // héros à terre : retour au QG
  G.hud.toast(`${h.name} est à terre : retour au QG`); h.hp = h.maxHp; respawn();
};
function respawn() { const h = G.hero; if (h.vehicle) h.exitVehicle(); h.pos.set(HQ.x + (Math.random() - 0.5) * 6, HQ.y + 2, HQ.z + 30); h.vel.set(0, 0, 0); h.resetDyn(); G.rig.first = true; }
G.respawn = respawn;

G.input.onPause = () => { if (G.state === 'play') G.pause(); };
G.start = (cont) => {
  G.audio.init();
  if (!cont || !save.pos) { save.pos = null; }
  const id = save.hero && G.heroes[save.hero] ? save.hero : 'spiderman';
  G.hero = null; G.switchHero(id);
  if (cont && save.pos) { G.hero.pos.set(...save.pos); const p = G.hero.pos; if (G.world.col.inside(p.x, p.y + 1, p.z)) respawn(); } else respawn(); // ancienne sauvegarde dans un immeuble déplacé (rues élargies) : retour au QG
  G.state = 'play'; G.ui.hide(); G.hud.show(true); G.input.start(); document.body.classList.remove('home'); G.rig.first = true;
};
G.pause = () => { G.state = 'pause'; G.input.stop(); G.hud.show(false); G.ui.pause(); G.audio.silence(); };
G.resume = () => { G.state = 'play'; G.ui.hide(); G.hud.show(true); G.input.start(); };
G.saveGame = () => { const p = G.hero.pos; save.pos = [p.x, Math.max(p.y, 0), p.z]; save.time = G.sky.t; return persist(); };
G.toTitle = () => { G.state = 'title'; G.input.stop(); G.hud.show(false); for (const h of Object.values(G.heroes)) h.leave(); G.hero = null; document.body.classList.add('home'); G.ui.title(hasSave()); };
document.getElementById('pause-btn').addEventListener('click', () => { if (G.state === 'play') G.pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') G.pause(); });
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => G.audio.init());

function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); G.hud.resize(); }
addEventListener('resize', resize); resize();

// caméra de l'écran titre : vue lente de la ville depuis le QG
let titleA = 0;
function titleCam(dt) {
  titleA += dt * 0.03;
  cam.position.set(HQ.x + Math.sin(titleA) * 420, 260, HQ.z + Math.cos(titleA) * 420);
  cam.lookAt(HQ.x, 90, HQ.z); if (cam.fov !== 60) { cam.fov = 60; cam.updateProjectionMatrix(); }
}

let last = performance.now(), saveT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000); /* la 1re image après le chargement est datée d'avant : sans borne, temps négatif */ last = now; G.t += dt;
  if (G.slowT > 0) { G.slowT -= dt; G.timeScale = clamp(G.timeScale + (G.slowK - G.timeScale) * Math.min(1, dt * 10), 0.05, 1); }
  else G.timeScale = Math.min(1, G.timeScale + dt * 3);
  const wdt = dt * G.timeScale;
  G.fx.clearLines();
  G.input.poll();
  if (G.state === 'play') {
    const I = G.input, h = G.hero;
    if (I.hit.view) { G.rig.fp = !G.rig.fp; G.audio.play('ui'); }
    if (I.hit.respawn) respawn();
    G.ui.wheelTick(I, dt);
    if (!G.ui.wheelOpen) h.update(dt, I);
    else h.update(dt, { ...I, ax: 0, ay: 0, hit: {}, down: {}, up: {}, dx: 0, dy: 0 });
    G.flight.update(dt, h);
    G.rig.update(dt, h);
    G.combat.update(wdt);
    G.traffic.update(wdt);
    G.events.update(dt, wdt);
    // consoles du QG
    const con = G.hq.near(h.pos); G.hqPrompt = con ? `E : ${con.label}` : '';
    if (con && I.hit.use) {
      if (con.key === 'save') { G.saveGame(); G.hud.toast('Partie sauvegardée'); G.audio.play('ok'); }
      else G.hud.toast('Maintiens Tab pour choisir un héros');
    }
    if (I.hit.map) G.ui.toggleMap();
    G.ui.drawMap(G.events ? G.events.markers() : []);
    saveT += dt; if (saveT > 60) { saveT = 0; G.saveGame(); }
    G.hud.update(dt);
  } else if (G.state === 'title') titleCam(dt);
  G.sky.update(G.state === 'title' ? dt * 0.2 : wdt, G.state === 'play' ? G.hero.pos : cam.position, save.opt.daySec);
  G.world.setNight(G.sky.night, G.t); G.world.cull(cam.position); G.fx.setNight(G.sky.night); G.hq.update(G.t);
  G.fx.update(wdt, dt); G.audio.slow(G.state === 'play' ? G.timeScale : 1);
  G.input.end();
  renderer.render(scene, cam);
}
G.ui.title(hasSave());
requestAnimationFrame(loop);
window.GameLoader?.ready();
