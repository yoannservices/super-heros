/* Petits outils communs : nombres, hasard à graine, vecteurs de travail. */
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const dampV = (v, t, k, dt) => v.lerp(t, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const dampA = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export const kmh = (ms) => Math.round(ms * 3.6);

// texture de halo radial (sprites lumineux : lampadaires, néons, réacteurs)
let glowTex = null;
export function glow() {
  if (glowTex) return glowTex;
  const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; glowTex.userData.noLod = true;
  return glowTex;
}
export const glowSprite = (color, size, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size); return s;
};

/* bruit fractal qui se répète sans couture (n x n valeurs 0..1) : nuages, vagues, asphalte, fumée */
export function tileNoise(n, seed = 1, oct = 5, base = 4) {
  const r = rng(seed), out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0, f = base; o < oct && f <= n; o++, f *= 2) {
    const g = Float32Array.from({ length: f * f }, r), s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * f, v = y / n * f, x0 = u | 0, y0 = v | 0, x1 = (x0 + 1) % f, y1 = (y0 + 1) % f, a = s(u - x0), b = s(v - y0);
      out[y * n + x] += amp * ((g[y0 * f + x0] * (1 - a) + g[y0 * f + x1] * a) * (1 - b) + (g[y1 * f + x0] * (1 - a) + g[y1 * f + x1] * a) * b);
    }
    sum += amp; amp *= 0.5;
  }
  let lo = 9, hi = -9; for (let i = 0; i < out.length; i++) { out[i] /= sum; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}
// canevas rempli pixel par pixel : fn(x, y, i) -> [r, v, b, a] en 0..255
export function pixels(w, h, fn) {
  const c = canvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const p = fn(x, y, i); im.data[i * 4] = p[0]; im.data[i * 4 + 1] = p[1]; im.data[i * 4 + 2] = p[2]; im.data[i * 4 + 3] = p[3] ?? 255; }
  g.putImageData(im, 0, 0); return c;
}
