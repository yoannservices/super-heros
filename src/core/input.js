/* Clavier AZERTY (event.code) et souris (capture du pointeur). Un seul état lu par le jeu.
   Sur AZERTY : KeyW = Z, KeyA = Q, KeyQ = A ; la lettre M arrive en KeyM (relais de site.js). */
const MAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', KeyX: 'descend', ShiftLeft: 'boost', ShiftRight: 'boost',
  Digit1: 'p1', Digit2: 'p2', Digit3: 'p3', Digit4: 'p4', KeyF: 'special', KeyG: 'armor', KeyB: 'vehicle', KeyE: 'use',
  KeyC: 'view', KeyM: 'map', KeyR: 'respawn', KeyL: 'lights', Tab: 'wheel',
};
export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.down = {}; this.hit = {}; this.up = {}; this.dx = this.dy = this.wheelD = 0; this.active = false; this.mute = 0;
    this.onPause = () => {};
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { if (this.active) { e.preventDefault(); this.onPause(); } return; }
      const k = MAP[e.code]; if (!k || !this.active) return;
      e.preventDefault(); // Tab ne déplace plus le focus, Espace ne fait plus défiler
      if (!e.repeat) { if (!this.down[k]) this.hit[k] = true; this.down[k] = true; }
    });
    addEventListener('keyup', (e) => { const k = MAP[e.code]; if (k) { if (this.down[k]) this.up[k] = true; this.down[k] = false; } });
    addEventListener('blur', () => { this.down = {}; });
    addEventListener('mousemove', (e) => {
      const x = e.movementX || 0, y = e.movementY || 0;
      if (this.active && document.pointerLockElement === canvas && performance.now() > this.mute && Math.abs(x) + Math.abs(y) < 400) { this.dx += x; this.dy += y; }
      this.mx = e.clientX; this.my = e.clientY;
    });
    const sync = (e) => {
      const a = !!(e.buttons & 1), b = !!(e.buttons & 2);
      if (a && !this.down.attack) this.hit.attack = true; if (!a && this.down.attack) this.up.attack = true;
      if (b && !this.down.aim) this.hit.aim = true; if (!b && this.down.aim) this.up.aim = true;
      this.down.attack = a; this.down.aim = b;
    };
    canvas.addEventListener('mousedown', (e) => { if (!this.active) return; if (document.pointerLockElement !== canvas) { this.lock(); return; } sync(e); });
    addEventListener('mouseup', (e) => { if (this.active) sync(e); else this.down.attack = this.down.aim = false; });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.active) this.wheelD += Math.sign(e.deltaY); }, { passive: true });
    let had = false; // Chrome rend la souris sur Échap sans envoyer la touche : pause, puis un clic reprend la capture
    document.addEventListener('pointerlockchange', () => {
      const on = document.pointerLockElement === canvas;
      if (had && !on && this.active && !this.free) this.onPause();
      had = on; this.mute = performance.now() + 120;
    });
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  lock() {
    if (this.locked) return;
    const plain = () => { try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* capture refusée : le jeu tourne sans */ } };
    try { const p = this.canvas.requestPointerLock({ unadjustedMovement: true }); if (p?.catch) p.catch(plain); } catch { plain(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  start() { this.active = true; this.flush(); this.lock(); }
  stop() { this.active = false; this.flush(); this.unlock(); }
  flush() { this.hit = {}; this.up = {}; this.down = {}; this.dx = this.dy = this.wheelD = 0; }
  poll() {
    const d = this.down;
    this.ax = (d.right ? 1 : 0) - (d.left ? 1 : 0);
    this.ay = (d.up ? 1 : 0) - (d.down ? 1 : 0);
  }
  end() { this.hit = {}; this.up = {}; this.dx = this.dy = this.wheelD = 0; }
}
