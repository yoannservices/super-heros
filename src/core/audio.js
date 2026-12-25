/* Sons faits avec WebAudio (aucun fichier) : impacts, toile, réacteurs, éclairs, sirènes, ambiance de ville.
   play(nom) pour un son court ; loop(nom) renvoie { set(volume, hauteur), stop() } pour les sons continus. */
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.loops = {}; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    this.out = this.ctx.createGain(); this.out.gain.value = this.vol; this.lp = this.ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.out.connect(this.lp).connect(this.ctx.destination);
    const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b;
  }
  slow(k) { const f = k > 0.95 ? 20000 : 500 + 6000 * k * k; if (this.lp && Math.abs(f - (this.lpF || 20000)) > 40) { this.lpF = f; this.lp.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08); } } // ralenti : sons étouffés
  setVol(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  nz(t, dur, f, q, peak, type = 'bandpass', f2) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    s.connect(fl).connect(g).connect(this.out); this.env(g, t, 0.005, peak, dur); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  osc(t, dur, f, f2, peak, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    o.connect(g).connect(this.out); this.env(g, t, 0.005, peak, dur); o.start(t); o.stop(t + dur + 0.05);
  }
  play(name, k = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    switch (name) {
      case 'punch': this.nz(t, 0.12, 900, 0.8, 0.6 * k); this.osc(t, 0.12, 140, 50, 0.5 * k); break;
      case 'whoosh': this.nz(t, 0.18, 600, 1.2, 0.18 * k, 'bandpass', 2400); break;
      case 'jump': this.nz(t, 0.12, 500, 1, 0.08); break;
      case 'land': this.nz(t, 0.25, 220, 0.7, 0.5 * k, 'lowpass'); this.osc(t, 0.25, 90, 35, 0.4 * k); break;
      case 'web': this.nz(t, 0.16, 3200, 2, 0.22, 'bandpass', 1400); this.osc(t, 0.06, 1800, 900, 0.05, 'triangle'); break;
      case 'webhit': this.nz(t, 0.08, 1500, 1.5, 0.15); break;
      case 'zip': this.nz(t, 0.35, 900, 1.5, 0.2, 'bandpass', 3000); break;
      case 'grapple': this.osc(t, 0.12, 900, 300, 0.12, 'square'); this.nz(t, 0.3, 2000, 3, 0.15, 'bandpass', 600); break;
      case 'boom': this.nz(t, 1.4, 160, 0.5, 1 * k, 'lowpass', 40); this.osc(t, 1.0, 70, 25, 0.8 * k); break;
      case 'sonic': this.nz(t, 0.9, 400, 0.4, 0.9, 'lowpass', 60); this.osc(t, 0.5, 120, 30, 0.7); break;
      case 'zap': this.nz(t, 0.25, 5000, 3, 0.3, 'highpass'); this.osc(t, 0.2, 2400, 300, 0.12, 'sawtooth'); break;
      case 'repulsor': this.osc(t, 0.3, 1400, 200, 0.25, 'sawtooth'); this.nz(t, 0.3, 2500, 1, 0.2, 'bandpass', 500); break;
      case 'beam': this.osc(t, 1.0, 180, 360, 0.25, 'sawtooth'); this.nz(t, 1.0, 1200, 0.6, 0.25); break;
      case 'missile': this.nz(t, 0.6, 700, 0.8, 0.35, 'bandpass', 200); break;
      case 'armor': for (let i = 0; i < 9; i++) { this.osc(t + i * 0.07, 0.05, 1400 + i * 120, 600, 0.12, 'square'); this.nz(t + i * 0.07, 0.05, 3000, 2, 0.12); } break;
      case 'shield': this.osc(t, 0.25, 1600, 2200, 0.25, 'triangle'); this.nz(t, 0.2, 4000, 4, 0.2); break;
      case 'magic': this.osc(t, 0.6, 400, 1200, 0.15, 'triangle'); this.osc(t, 0.6, 600, 1800, 0.1, 'sine'); break;
      case 'smash': this.nz(t, 1.0, 120, 0.5, 1.2, 'lowpass', 40); this.osc(t, 0.6, 60, 20, 1.0); break;
      case 'glass': for (let i = 0; i < 6; i++) this.osc(t + Math.random() * 0.15, 0.25, 3000 + Math.random() * 3000, 2000, 0.05, 'triangle'); this.nz(t, 0.3, 6000, 2, 0.25, 'highpass'); break;
      case 'crash': this.nz(t, 0.6, 400, 0.6, 0.7, 'lowpass', 120); for (let i = 0; i < 4; i++) this.osc(t + i * 0.05, 0.2, 500 + Math.random() * 600, 200, 0.08, 'square'); break;
      case 'shot': this.nz(t, 0.14, 1800, 0.8, 0.35); this.osc(t, 0.08, 300, 80, 0.3, 'square'); break;
      case 'hurt': this.osc(t, 0.2, 200, 90, 0.25, 'sawtooth'); break;
      case 'ui': this.osc(t, 0.06, 900, 1200, 0.08, 'triangle'); break;
      case 'ok': this.osc(t, 0.12, 700, 700, 0.12, 'triangle'); this.osc(t + 0.1, 0.18, 1050, 1050, 0.12, 'triangle'); break;
      case 'alert': for (let i = 0; i < 3; i++) this.osc(t + i * 0.18, 0.12, 880, 880, 0.12, 'square'); break;
    }
  }
  // sons continus : vent, réacteurs, éclairs de vitesse, moteur
  loop(name) {
    if (!this.ctx) return { set() {}, stop() {} };
    if (this.loops[name]) return this.loops[name];
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.out);
    let src, fl, o;
    if (name === 'engine') { o = c.createOscillator(); o.type = 'sawtooth'; fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 600; o.connect(fl).connect(g); o.start(); }
    else {
      src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; fl = c.createBiquadFilter();
      fl.type = name === 'jet' ? 'bandpass' : name === 'speed' ? 'bandpass' : 'lowpass'; fl.frequency.value = name === 'jet' ? 900 : 500; fl.Q.value = name === 'jet' ? 0.6 : 0.4;
      src.connect(fl).connect(g); src.start();
    }
    const L = {
      set: (v, p = 1) => { const t = c.currentTime; g.gain.setTargetAtTime(v, t, 0.08); if (o) o.frequency.setTargetAtTime(40 + p * 120, t, 0.05); if (fl) fl.frequency.setTargetAtTime((name === 'jet' ? 500 : name === 'engine' ? 300 : 300) * (0.5 + p), t, 0.08); },
      stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.1); },
    };
    this.loops[name] = L; return L;
  }
  silence() { for (const k in this.loops) this.loops[k].stop(); }
}
