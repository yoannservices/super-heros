/* Effets : particules (étincelles filantes, feu, fumée, eau, poussière), débris solides, ondes et dômes de choc, rubans face à la
   caméra (toiles, éclairs, rayons, traînées), fissures incandescentes, traces de brûlure. Tout est en réserves de taille fixe.
   Couleurs des shaders : valeurs affichées telles quelles (pas de conversion ni de tone mapping). */
import * as THREE from 'three';
import { V, canvas, pixels, tileNoise } from '../core/util.js';

const UP = new THREE.Vector3(0, 1, 0), R = Math.random, tc = new THREE.Color(), rgb = { r: 0, g: 0, b: 0 }, w1 = V(), w2 = V(), w3 = V(), w4 = V();
export const GLOW = 0, STREAK = 1, SMOKE = 2, FLAME = 3, STAR = 4; // formes de particules
const WEB = 0, BOLT = 1, BEAM = 2, TRAIL = 3;                       // formes de rubans

const PV = `attribute float size; attribute vec4 col; attribute vec3 aux; attribute vec3 vel; uniform float uH; varying vec4 vC; varying vec3 vA; varying vec3 vD;
void main(){ vC = col; vA = aux; vec4 mv = modelViewMatrix * vec4(position,1.); float z = max(-mv.z, .05), s = size * uH * .55 / z; gl_Position = projectionMatrix * mv; vD = vec3(cos(aux.y), sin(aux.y), 1.);
  if (aux.x > .5 && aux.x < 1.5) { vec4 q = projectionMatrix * modelViewMatrix * vec4(position + vel * .035, 1.); vec2 d = (q.xy / max(q.w, .05) - gl_Position.xy / max(gl_Position.w, .05)) * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.);
    float L = length(d) * uH * .5, S = max(s, min(L, uH * .3)); s = max(s, 1.6); vD = vec3(L > .01 ? normalize(d) : vec2(1., 0.), max(S, s) / s); s = max(S, s); }
  vC.a *= smoothstep(.25, 1.6, z); gl_PointSize = min(s, uH * .7); }`;
const PF = `uniform sampler2D map; uniform float uL; varying vec4 vC; varying vec3 vA; varying vec3 vD;
void main(){ vec2 q = gl_PointCoord - .5; q.y = -q.y; vec4 c;
  if (vA.x < .5) { float d = length(q) * 2.; float a = max(0., 1. - d); a = a * a * (.55 + a * .9); c = vec4(vC.rgb + a * a * .35, min(a, 1.)); }
  else if (vA.x < 1.5) { float u = abs(dot(q, vD.xy)) * 2., v = abs(dot(q, vec2(-vD.y, vD.x))) * 2. * vD.z; float a = max(0., 1. - u) * smoothstep(1., .1, v); c = vec4(mix(vC.rgb, vec3(1.), a * a * .7), a); }
  else { vec2 r = vec2(q.x * vD.x - q.y * vD.y, q.x * vD.y + q.y * vD.x) + .5; if (r.x < .01 || r.y < .01 || r.x > .99 || r.y > .99) discard;
    vec2 cell = vA.x < 2.5 ? vec2(0.) : vA.x < 3.5 ? vec2(.5, 0.) : vec2(0., .5); vec4 t = texture2D(map, r * .5 + cell);
    if (vA.x < 2.5) c = vec4(vC.rgb * uL * (.62 + t.r * .5 + q.y * .35), t.a);
    else if (vA.x < 3.5) { float h = t.r * (.35 + vA.z * .95); vec3 f = mix(vec3(.22,.03,.0), vec3(1.,.34,.05), smoothstep(.12, .42, h)); f = mix(f, vec3(1.,.76,.3), smoothstep(.42, .72, h)); f = mix(f, vec3(1.,.96,.84), smoothstep(.78, 1.1, h)); c = vec4(f * vC.rgb, t.a * smoothstep(.05, .3, h)); }
    else c = vec4(mix(vC.rgb, vec3(1.), t.a * .6), t.a); }
  gl_FragColor = vec4(c.rgb, c.a * vC.a); if (gl_FragColor.a < .008) discard; }`;

// planche 2 x 2 : volute de fumée, flamme, éclat en étoile
function atlas() {
  const N = 256, n = tileNoise(N, 5, 6, 4), n2 = tileNoise(N, 9, 5, 4), c = canvas(N * 2, N * 2), g = c.getContext('2d');
  const puff = (hard) => pixels(N, N, (x, y, i) => {
    const dx = x / N - 0.5, dy = y / N - 0.5, d = Math.hypot(dx, dy) * 2, e = Math.max(0, 1 - d * (0.92 + (n[i] - 0.5) * 0.9)), a = Math.min(1, e * hard) * (0.45 + n2[i] * 0.75);
    const l = 255 * Math.min(1, n2[i] * 0.75 + e * 0.45); return [l, l, l, 255 * Math.min(1, a) * Math.min(1, (1 - d) * 6 > 0 ? (1 - d) * 6 : 0)];
  });
  // flipY : la rangée du bas du canevas est v = 0
  g.drawImage(puff(1.7), 0, N); g.drawImage(puff(2.6), N, N);
  g.save(); g.translate(N / 2, N / 2); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) { g.save(); g.rotate(i / 18 * 6.283 + R() * 0.3); const L = i % 3 ? 45 + R() * 35 : 120, gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -5); g.lineTo(L, 0); g.lineTo(0, 5); g.fill(); g.restore(); }
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-60, -60, 120, 120); g.restore();
  const t = new THREE.CanvasTexture(c); t.userData.noLod = true; return t;
}

const size2 = new THREE.Vector2();
// hauteur réelle de l'image : les particules gardent leur taille à l'écran quand la résolution adaptative baisse
const track = (m) => { m.onBeforeRender = (r) => { m.material.uniforms.uH.value = r.getDrawingBufferSize(size2).y; }; m.frustumCulled = false; m.userData.noLod = true; return m; };

class Pool {
  constructor(scene, n, additive, map) {
    this.n = n; this.i = 0; this.kind = additive ? GLOW : SMOKE; this.on = 0;
    for (const [k, w] of [['p', 3], ['v', 3], ['c', 4], ['s', 1], ['a', 3], ['life', 1], ['max', 1], ['s0', 1], ['s1', 1], ['g', 1], ['drag', 1], ['al', 1], ['rot', 1]]) this[k] = new Float32Array(n * w);
    const geo = new THREE.BufferGeometry(), at = (k, a, w) => geo.setAttribute(k, new THREE.BufferAttribute(a, w).setUsage(THREE.DynamicDrawUsage));
    at('position', this.p, 3); at('col', this.c, 4); at('size', this.s, 1); at('aux', this.a, 3); at('vel', this.v, 3);
    this.mesh = track(new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { map: { value: map }, uH: { value: 720 }, uL: { value: 1 } }, vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })));
    this.mesh.renderOrder = additive ? 5 : 4; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, grav = 0, drag = 0, kind = this.kind) {
    const i = this.i, j = i * 3; this.i = (i + 1) % this.n; this.on = Math.max(this.on, life);
    this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
    this.c[i * 4] = r; this.c[i * 4 + 1] = g; this.c[i * 4 + 2] = b; this.al[i] = a;
    this.life[i] = this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.g[i] = grav; this.drag[i] = drag; this.a[j] = kind; this.a[j + 1] = R() * 6.28; this.rot[i] = (R() - 0.5) * 1.2;
  }
  update(dt) {
    if (this.on <= -0.1) return; this.on -= dt; // plus rien en vie : ni calcul, ni envoi au GPU
    const { p, v, c, s, a } = this;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (s[i]) { s[i] = 0; c[i * 4 + 3] = 0; } continue; }
      this.life[i] -= dt; const j = i * 3, k = Math.max(0, this.life[i] / this.max[i]), d = Math.exp(-this.drag[i] * dt);
      v[j] *= d; v[j + 1] = v[j + 1] * d - this.g[i] * dt; v[j + 2] *= d;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      const e = a[j] === SMOKE || a[j] === FLAME ? 1 - (1 - k) ** 0.6 : k; // fumée et feu gonflent vite puis ralentissent
      s[i] = this.s1[i] + (this.s0[i] - this.s1[i]) * e; a[j + 1] += this.rot[i] * dt; a[j + 2] = k;
      c[i * 4 + 3] = this.al[i] * Math.min(1, k * 1.6);
    }
    for (const n in this.mesh.geometry.attributes) this.mesh.geometry.attributes[n].needsUpdate = true;
  }
}

/* rubans face à la caméra, une instance par segment, reconstruits à chaque image ; largeur minimale d'un pixel environ */
const RV = `attribute vec3 ia, ib; attribute vec4 ic, ip; uniform float uH; varying vec2 vU; varying vec4 vC; varying vec3 vK;
void main(){ vec3 A = (modelViewMatrix * vec4(ia,1.)).xyz, B = (modelViewMatrix * vec4(ib,1.)).xyz, D = B - A; float L = length(D); D /= max(L, 1e-4);
  vec3 P = mix(A, B, position.x), S = cross(D, P); float sl = length(S); S = sl < 1e-5 ? vec3(1.,0.,0.) : S / sl;
  float w = mix(ip.x, ip.y, position.x), m = (ip.z < .5 ? .75 : 1.8) * max(-P.z, .01) / (uH * projectionMatrix[1][1] * .5), W = max(w, m);
  vC = ic; vC.a *= ip.z < .5 ? mix(.5, 1., w / W) : mix(.35, 1., w / W); vC.a *= ip.z < .5 ? smoothstep(.05, .3, -P.z) : smoothstep(.6, 3., -P.z);
  P += S * position.y * W; if (ip.z > .5 && ip.z < 1.5) P += D * (position.x - .5) * W * .5;
  vU = vec2(position.x * L, position.y); vK = vec3(ip.zw, L); gl_Position = projectionMatrix * vec4(P, 1.); }`;
const RF = `uniform float uT; varying vec2 vU; varying vec4 vC; varying vec3 vK;
void main(){ float y = abs(vU.y); vec4 c;
  if (vK.x < .5) { float z = sqrt(max(0., 1. - y * y)), acier = step(.5, vK.y), tw = .5 + .5 * sin(vU.x * mix(150., 260., acier) + vU.y * 2.4), e = max(0., z * .82 + vU.y * .4); // brin rond, torsadé, avec son reflet
    c = vec4(vC.rgb * (.42 + .58 * z) * mix(.8, 1., tw) + (.22 + .5 * acier) * pow(e, 14.), smoothstep(1., .7, y)); }
  else if (vK.x < 1.5) { float k = smoothstep(.24, .06, y), h = pow(1. - y, 2.6); c = vec4(vC.rgb * h * .75 + mix(vC.rgb, vec3(1.), .8) * k * max(max(vC.r, vC.g), vC.b), 1.); }
  else if (vK.x < 2.5) { float n = sin(vU.x * 2.3 - uT * 70. + vK.y) * .5 + sin(vU.x * 6.1 - uT * 110. + vK.y * 3.) * .3, w = .2 + n * .05; float k = smoothstep(w + .12, w - .06, y), h = pow(1. - y, 2.2) * (.75 + n * .3); c = vec4(vC.rgb * h + mix(vC.rgb, vec3(1.), .75) * k, 1.); }
  else { float a = 1. - y * y; c = vec4(vC.rgb, a * a); }
  gl_FragColor = vec4(c.rgb, c.a * vC.a); }`;
class Ribbons {
  constructor(scene, n, additive) {
    this.n = n; this.i = 0; const g = new THREE.InstancedBufferGeometry(); this.geo = g;
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (k, w) => { const a = new Float32Array(n * w); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, w).setUsage(THREE.DynamicDrawUsage)); return a; };
    this.a = at('ia', 3); this.b = at('ib', 3); this.c = at('ic', 4); this.w = at('ip', 4);
    this.mesh = track(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uH: { value: 720 }, uT: { value: 0 } }, vertexShader: RV, fragmentShader: RF, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })));
    this.mesh.renderOrder = 6; g.instanceCount = 0; scene.add(this.mesh);
  }
  seg(ax, ay, az, bx, by, bz, wa, wb, kind, r, g, b, al = 1, seed = 0) {
    const i = this.i; if (i >= this.n) return; this.i++; const j = i * 3, k = i * 4;
    this.a[j] = ax; this.a[j + 1] = ay; this.a[j + 2] = az; this.b[j] = bx; this.b[j + 1] = by; this.b[j + 2] = bz;
    this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; this.c[k + 3] = al; this.w[k] = wa; this.w[k + 1] = wb; this.w[k + 2] = kind; this.w[k + 3] = seed;
  }
  flush(t) { this.geo.instanceCount = this.i; this.mesh.visible = this.i > 0; this.mesh.material.uniforms.uT.value = t; if (this.i) for (const k of ['ia', 'ib', 'ic', 'ip']) { const a = this.geo.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.i * a.itemSize); a.needsUpdate = true; } }
}

// fissures rayonnantes (dessinées une fois)
function crackTex() {
  const c = canvas(512, 512), g = c.getContext('2d'); g.translate(256, 256); g.lineCap = g.lineJoin = 'round';
  const cr = (a, len, w, n = 10) => { let x = 0, y = 0; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); for (let k = 0; k < n; k++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; g.lineTo(x, y); } g.stroke(); };
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 70); gr.addColorStop(0, 'rgba(30,26,22,.55)'); gr.addColorStop(1, 'rgba(30,26,22,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill(); // cratère assombri
  for (let i = 0; i < 13; i++) {
    const a = i / 13 * 6.28 + R() * 0.4, L = 140 + R() * 110;
    g.strokeStyle = 'rgba(150,145,138,.35)'; g.save(); g.translate(1, 1); cr(a, L, 3.2); g.restore(); // bord clair de la fente
    g.strokeStyle = 'rgba(16,14,12,.8)'; cr(a, L, 2.6);
    for (let k = 0; k < 2; k++) { g.save(); g.rotate(a); g.translate(50 + R() * 90, 0); cr((R() - 0.5) * 1.8, 40 + R() * 40, 1.3, 6); g.restore(); }
  }
  const t = new THREE.CanvasTexture(c); t.userData.noLod = true; return t;
}
// trace de brûlure : tache noire aux bords déchirés
function scorchTex() {
  const N = 256, n = tileNoise(N, 21, 6, 6), t = new THREE.CanvasTexture(pixels(N, N, (x, y, i) => { const d = Math.hypot(x / N - 0.5, y / N - 0.5) * 2, a = Math.max(0, Math.min(1, (1 - d - (n[i] - 0.4) * 0.75) * 2.2)); return [16, 13, 11, 225 * a * Math.min(1, (1 - d) * 5 > 0 ? (1 - d) * 5 : 0)]; }));
  t.userData.noLod = true; return t;
}
const DV = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
const DF = 'uniform sampler2D map; uniform vec3 hot; uniform float heat, op; varying vec2 vU; void main(){ vec4 t = texture2D(map, vU); float d = length(vU - .5) * 2., k = heat * smoothstep(1.05, .1, d); gl_FragColor = vec4(mix(t.rgb, hot + k * .45, min(k, 1.)), t.a * op); }';
const GV = 'varying vec3 vP, vN, vE; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vE = -m.xyz; gl_Position = projectionMatrix * m; }';
// front d'onde : arête vive dehors, souffle strié derrière
const RGF = 'uniform vec3 col; uniform float op, seed; varying vec3 vP; void main(){ float r = length(vP.xz), a = atan(vP.z, vP.x), x = (r - .5) * 2.; float n = .72 + .28 * sin(a * 23. + seed) * sin(a * 41. - seed * 2.); float e = smoothstep(1., .95, x) * smoothstep(.72, .96, x) * (.55 + .45 * n), t = x * x * x * .26 * n * smoothstep(1., .9, x); gl_FragColor = vec4(mix(col, vec3(1.), e * .45 * max(max(col.r, col.g), col.b)), (e + t) * op); }';
const DMF = 'uniform vec3 col; uniform float op; varying vec3 vP, vN, vE; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vE))); f = pow(f, 3.2); gl_FragColor = vec4(mix(col, vec3(1.), f * .5), f * op); }';
const CNF = 'uniform vec3 col; uniform float op; varying vec3 vP, vN, vE; void main(){ float y = .5 - vP.y / 1.1, f = 1. - abs(dot(normalize(vN), normalize(vE))), a = atan(vP.z, vP.x); float n = .8 + .2 * sin(a * 17. + y * 9.); gl_FragColor = vec4(col, (.12 + f * f * .6) * smoothstep(0., .35, y) * smoothstep(1., .75, y) * n * op); }';

export class FX {
  constructor(scene) {
    this.scene = scene; this.t = 0; this.floor = null; const map = atlas(); // floor(x, z, y) : fourni par le monde (traces au sol)
    this.add = new Pool(scene, 3000, true, map);   // lumineux : étincelles, éclairs, feu, réacteurs
    this.smoke = new Pool(scene, 1400, false, map); // fumée, poussière, eau
    // débris solides : éclats irréguliers
    const n = 260, dg = new THREE.DodecahedronGeometry(0.62, 0), dp = dg.attributes.position; for (let i = 0; i < dp.count; i++) { const k = 0.8 + 0.35 * Math.abs(Math.sin(dp.getX(i) * 7.1 + dp.getY(i) * 5.3 + dp.getZ(i) * 9.7)); dp.setXYZ(i, dp.getX(i) * k, dp.getY(i) * k, dp.getZ(i) * k); } dg.computeVertexNormals();
    this.deb = { n, i: 0, p: [], v: [], r: [], w: [], s: [], tr: new Uint8Array(n), life: new Float32Array(n) };
    this.debM = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.2 }), n);
    this.debM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.debM.frustumCulled = false; this.debM.castShadow = true; scene.add(this.debM);
    for (let i = 0; i < n; i++) { this.deb.p.push(V()); this.deb.v.push(V()); this.deb.r.push(new THREE.Euler()); this.deb.w.push(V()); this.deb.s.push(V(1, 1, 1)); this.debM.setColorAt(i, new THREE.Color(1, 1, 1)); }
    this.dm = new THREE.Object3D(); this.dm.scale.setScalar(0); this.dm.updateMatrix(); for (let i = 0; i < n; i++) this.debM.setMatrixAt(i, this.dm.matrix);
    const glowMat = (vs, fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const pool = (k, geo, mat) => Array.from({ length: k }, () => { const m = new THREE.Mesh(geo, mat()); m.visible = false; m.userData.noLod = true; m.renderOrder = 3; scene.add(m); return { m, u: m.material.uniforms, t: 0, d: 1, r: 1 }; });
    this.rings = pool(18, new THREE.RingGeometry(0.5, 1, 56).rotateX(-Math.PI / 2), () => glowMat(GV, RGF, { col: { value: V() }, op: { value: 0 }, seed: { value: 0 } }));
    this.domes = pool(6, new THREE.SphereGeometry(1, 28, 18), () => glowMat(GV, DMF, { col: { value: V() }, op: { value: 0 } }));
    this.coneM = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1, 1.1, 40, 6, true), glowMat(GV, CNF, { col: { value: V(0.85, 0.93, 1) }, op: { value: 0 } })); this.coneM.visible = false; this.coneM.frustumCulled = false; this.coneM.userData.noLod = true; scene.add(this.coneM); this.coneOn = 0;
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), decal = (tex) => () => new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, hot: { value: V() }, heat: { value: 0 }, op: { value: 1 } }, vertexShader: DV, fragmentShader: DF, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.cracks = pool(6, flat, decal(crackTex())); this.scorches = pool(8, flat, decal(scorchTex()));
    this.lines = new Ribbons(scene, 2600, false); this.glows = new Ribbons(scene, 1300, true); this.beams = []; this.slashes = []; this.splats = [];
    // lumière ponctuelle pour les explosions (une seule, réutilisée : en ajouter recompilerait tous les matériaux)
    this.flash = new THREE.PointLight(0xffaa55, 0, 60, 2); scene.add(this.flash); this.flashT = 0;
  }
  setNight(n) { this.smoke.mesh.material.uniforms.uL.value = 1 - n * 0.5; } // la fumée n'est pas éclairée par la scène
  // gerbes d'étincelles filantes
  sparks(p, n, col = [1, 0.8, 0.4], sp = 8, life = 0.5, size = 0.25) {
    for (let i = 0; i < n; i++) { const a = R() * 6.283, u = R() * 1.5 - 0.5, h = Math.sqrt(Math.max(0, 1 - u * u)), s = sp * (0.35 + R() * 0.9); this.add.emit(p.x, p.y, p.z, Math.cos(a) * h * s, u * s, Math.sin(a) * h * s, life * (0.5 + R()), size * 0.32, 0.02, col[0], col[1], col[2], 1, 12, 1, STREAK); }
    if (n >= 8) this.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.12, size * 4.5, size * 7, col[0], col[1], col[2], 0.55, 0, 0, STAR);
  }
  dust(p, n, sp = 4, size = 2, col = [0.55, 0.52, 0.48]) { if (!Array.isArray(col)) col = [0.55, 0.52, 0.48]; for (let i = 0; i < n; i++) { const a = R() * 6.283, s = sp * (0.3 + R() * 0.5); this.smoke.emit(p.x + Math.cos(a), p.y + R() * 0.6, p.z + Math.sin(a), Math.cos(a) * s, R() * sp * 0.3, Math.sin(a) * s, 1.1 + R() * 1.3, size * 0.5, size * 1.9, col[0], col[1], col[2], 0.42, -0.3, 1.8); } }
  fire(p, k = 1) {
    this.add.emit(p.x + (R() - 0.5) * k, p.y, p.z + (R() - 0.5) * k, (R() - 0.5) * 0.6, 2 + R() * 2, (R() - 0.5) * 0.6, 0.7 + R() * 0.4, 1.2 * k, 1.9 * k, 1, 1, 1, 0.8, -1.5, 0.5, FLAME);
    if (R() < 0.35) this.smoke.emit(p.x, p.y + 1.5 * k, p.z, (R() - 0.5), 2.5 + R(), (R() - 0.5), 3 + R() * 2, 1.5 * k, 6 * k, 0.12, 0.11, 0.1, 0.6, -0.3, 0.3);
  }
  water(p, dir, n = 6) { for (let i = 0; i < n; i++) this.smoke.emit(p.x, p.y, p.z, dir.x + (R() - 0.5) * 2, dir.y + (R() - 0.5) * 2, dir.z + (R() - 0.5) * 2, 0.8, 0.35, 1.5, 0.78, 0.87, 0.95, 0.5, 9.8, 0.4); }
  /* explosion en couches : éclair blanc, boule de feu, fumée noire, éclats filants, braises, débris fumants, dôme, brûlure au sol */
  explosion(p, k = 1) {
    const A = this.add, dir = (s) => { const a = R() * 6.283, u = R() * 2 - 1, h = Math.sqrt(1 - u * u); return w1.set(Math.cos(a) * h * s, Math.abs(u) * s * 0.9, Math.sin(a) * h * s); };
    A.emit(p.x, p.y, p.z, 0, 0, 0, 0.14, 7 * k, 11 * k, 1, 0.85, 0.6, 1, 0, 0, STAR); A.emit(p.x, p.y, p.z, 0, 0, 0, 0.28, 8 * k, 12 * k, 1, 0.5, 0.18, 0.6, 0, 0);
    for (let i = 0; i < 16 + 12 * k; i++) { const v = dir((3 + R() * 9) * k); A.emit(p.x, p.y, p.z, v.x, v.y, v.z, 0.45 + R() * 0.55, 1.5 * k, (3 + R() * 1.6) * k, 1, 1, 1, 0.75, -2, 3.2, FLAME); }
    for (let i = 0; i < 10 + 9 * k; i++) { const v = dir((2 + R() * 6) * k); this.smoke.emit(p.x + v.x * 0.12, p.y + v.y * 0.12 + 0.3, p.z + v.z * 0.12, v.x, v.y + 1.5, v.z, 1.8 + R() * 2.2, 1.6 * k, (5.5 + R() * 3) * k, 0.13, 0.12, 0.115, 0.62, -0.7, 1.5); }
    for (let i = 0; i < 22 + 16 * k; i++) { const v = dir((10 + R() * 22) * Math.sqrt(k)); A.emit(p.x, p.y, p.z, v.x, v.y + 3, v.z, 0.5 + R() * 0.8, 0.13, 0.03, 1, 0.62, 0.22, 1, 16, 0.8, STREAK); }
    for (let i = 0; i < 12 * k; i++) { const v = dir((2 + R() * 6) * k); A.emit(p.x, p.y, p.z, v.x, v.y + 2, v.z, 1.4 + R() * 1.4, 0.12, 0.03, 1, 0.42, 0.12, 1, 0.8, 1.4); }
    this.debris(p, 9 * k, [0.2, 0.2, 0.21], 13 * k, 0.4, false, true);
    this.ring(p, 14 * k, 0.55, [1, 0.62, 0.3]); this.light(p, 0xffa050, 30 * k, 0.4); this.scorch(p, 2.6 * k);
  }
  /* choc de mêlée : étoile, anneau dressé dans l'axe du coup, gerbe projetée devant ; k = force (1 = coup de poing appuyé) */
  impact(p, dir, col = [1, 0.9, 0.6], k = 1) {
    const d = w2.copy(dir || UP); if (d.lengthSq() < 1e-4) d.copy(UP); d.normalize(); const A = this.add;
    A.emit(p.x, p.y, p.z, 0, 0, 0, 0.13, 1.5 + k * 1.6, 2.4 + k * 2.4, col[0], col[1], col[2], 1, 0, 0, STAR);
    A.emit(p.x, p.y, p.z, 0, 0, 0, 0.2, 1 + k, 2 + k * 2, col[0], col[1], col[2], 0.45, 0, 0);
    this.ring(p, 0.7 + k * 0.9, 0.16, [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6], d); if (k > 0.8) this.ring(w3.copy(p).addScaledVector(d, 0.5 * k), 0.5 + k * 0.9, 0.24, [0.7, 0.7, 0.7], d);
    for (let i = 0; i < 10 + k * 14; i++) { const s = (9 + R() * 17) * (0.6 + k * 0.4); A.emit(p.x, p.y, p.z, (d.x + (R() - 0.5) * 1.1) * s, (d.y + (R() - 0.35) * 0.9) * s, (d.z + (R() - 0.5) * 1.1) * s, 0.22 + R() * 0.3, 0.1, 0.02, col[0], col[1], col[2], 1, 10, 2, STREAK); }
    for (let i = 0; i < 2 + k * 3; i++) this.smoke.emit(p.x, p.y, p.z, d.x * 4 + (R() - 0.5) * 3, d.y * 2 + R() * 1.5, d.z * 4 + (R() - 0.5) * 3, 0.5 + R() * 0.4, 0.5, 1.6 + k, 0.7, 0.68, 0.65, 0.3, 0, 2.5);
  }
  debris(p, n, col = [0.6, 0.6, 0.6], sp = 10, size = 0.3, glass = false, trail = false) {
    const D = this.deb;
    for (let i = 0; i < n; i++) {
      const j = D.i; D.i = (j + 1) % D.n; D.p[j].copy(p); D.v[j].set((R() - 0.5) * sp, R() * sp * 0.8, (R() - 0.5) * sp);
      D.w[j].set(R() * 12, R() * 12, R() * 12); D.life[j] = 3 + R() * 2; D.tr[j] = trail && i % 2 === 0 ? 1 : 0;
      const s = size * (0.25 + R() * R() * 0.8); D.s[j].set(s, glass ? s * 0.08 : s * (0.4 + R() * 0.8), s * (0.5 + R()));
      this.debM.setColorAt(j, glass ? tc.setRGB(0.6, 0.8, 0.95) : tc.setRGB(col[0], col[1], col[2], THREE.SRGBColorSpace));
    }
    this.debM.instanceColor.needsUpdate = true;
  }
  take(list) { return list.reduce((a, b) => (b.t < a.t ? b : a)); } // élément libre, sinon le plus proche de sa fin
  // onde de choc ; dir : axe de l'anneau (défaut : à plat au sol). Une grande onde au sol lève aussi un dôme.
  ring(p, r, d = 0.5, col = [1, 1, 1], dir = null) {
    const o = this.take(this.rings); o.m.position.copy(p); if (dir) o.m.quaternion.setFromUnitVectors(UP, dir); else { o.m.quaternion.identity(); o.m.position.y += 0.2; }
    o.t = o.d = d; o.r = r; o.u.col.value.set(...col); o.u.seed.value = R() * 6; o.m.visible = true; if (!dir && r >= 10) this.dome(p, r * 0.6, d * 0.9, col);
  }
  dome(p, r, d = 0.5, col = [1, 1, 1]) { const o = this.take(this.domes); o.m.position.copy(p); o.t = o.d = d; o.r = r; o.u.col.value.set(...col); o.m.visible = true; }
  // cône de vapeur accroché au héros, à redemander à chaque image (dir : sens du vol)
  cone(p, dir, r, op) { const m = this.coneM; m.quaternion.setFromUnitVectors(UP, dir); m.scale.set(r, r * 1.2, r); m.position.copy(p).addScaledVector(dir, -r * 0.35); m.material.uniforms.op.value = op; m.visible = op > 0.02; this.coneOn = 2; }
  light(p, color, I, d) { this.flash.position.copy(p); this.flash.color.set(color); this.flash.intensity = I * 30; this.flashT = d; this.flashD = d; this.flashI = I * 30; }
  // fissures : rougeoient (hot) puis refroidissent
  crack(p, r, hot = [1, 0.45, 0.12]) { const C = this.take(this.cracks); C.m.position.set(p.x, p.y + 0.04, p.z); C.m.scale.setScalar(r * 1.15); C.m.rotation.y = R() * 6.28; C.t = C.d = 6; C.u.hot.value.set(...hot); C.m.visible = true; }
  scorch(p, r) { const f = this.floor?.(p.x, p.z, p.y + 0.5); if (f === undefined || p.y - f > 4) return; const S = this.take(this.scorches); S.m.position.set(p.x, f + 0.05, p.z); S.m.scale.setScalar(r); S.m.rotation.y = R() * 6.28; S.t = S.d = 9; S.u.hot.value.set(1, 0.3, 0.06); S.m.visible = true; }
  /* fil tendu de l'image courante. Toile : un brin principal, deux brins fins qui s'enroulent autour, un éventail d'attache sur la
     surface. Acier (grappin) : un câble torsadé. age : secondes depuis le tir (le fil part de la main, puis vibre et se calme) ;
     mou : flèche au milieu, en mètres ; pince : rayon de l'éventail ; al : opacité */
  fil(a, b, { age = 9, mou = 0, w = 0.013, al = 1, pince = 0.45, acier = false } = {}) {
    const L = a.distanceTo(b); if (L < 0.05) return; const q = Math.min(1, age / 0.09), l = L * q, n = Math.max(6, Math.min(16, Math.ceil(l / 2.5))), F = this.lines, on = 0.3 * Math.exp(-age * 5) * Math.min(1, L / 8);
    w1.subVectors(b, a).divideScalar(L); w2.crossVectors(Math.abs(w1.y) > 0.92 ? w3.set(1, 0, 0) : UP, w1).normalize(); w3.crossVectors(w1, w2);
    const [r, g, bl] = acier ? [0.34, 0.36, 0.4] : [0.93, 0.95, 1], fin = l - (pince && !acier ? Math.min(0.9, l * 0.2) * (q === 1 ? 1 : 0) : 0);
    for (let s = 0; s < (acier ? 1 : 3); s++) {
      let px = a.x, py = a.y, pz = a.z; const e0 = s ? w * 0.42 : w;
      for (let k = 1; k <= n; k++) {
        const t = k / n, e = Math.sin(t * Math.PI), o = on * e * Math.sin(t * 16 - age * 48), R0 = s ? 0.016 + 0.045 * e : 0, h = k * 1.15 + s * Math.PI, u = o + Math.cos(h) * R0, v = Math.sin(h) * R0 + o * 0.5, d = t * fin, x = a.x + w1.x * d + w2.x * u + w3.x * v, y = a.y + w1.y * d + w2.y * u + w3.y * v - mou * e, z = a.z + w1.z * d + w2.z * u + w3.z * v;
        F.seg(px, py, pz, x, y, z, e0, e0, WEB, r, g, bl, al, acier ? 1 : 0); px = x; py = y; pz = z;
      }
      if (s || acier || q < 1 || !pince) continue; // éventail : le brin se divise avant la surface
      w4.set(-w1.x, 0, -w1.z); if (w4.lengthSq() < 0.05) w4.set(1, 0, 0); w4.normalize(); // surface supposée verticale, face au tireur
      for (let i = 0; i < 7; i++) { const c = i / 7 * 6.283 + 0.4, R1 = pince * (0.7 + 0.3 * Math.sin(i * 2.4)), cx = Math.cos(c) * R1; F.seg(px, py, pz, b.x + w4.z * cx, b.y + Math.sin(c) * R1, b.z - w4.x * cx, w * 0.8, w * 0.35, WEB, r, g, bl, al, 0); }
    }
  }
  // lien de toile autour d'un corps, à la hauteur y
  // toile serrée autour d'un corps : ellipse (rx, rz) tournée de yaw, avancée de dz, penchée de t, k = taille
  lien(p, y, rx, rz, yaw, dz = 0, t = 0.04, k = 1) {
    const c = Math.cos(yaw), s = Math.sin(yaw), n = 16; let x0, y0, z0;
    for (let i = 0; i <= n; i++) {
      const a = i / n * 6.2832, u = Math.cos(a) * rx * k, v = (Math.sin(a) * rz + dz) * k, x = p.x + u * c + v * s, h = p.y + (y + Math.cos(a) * t) * k, z = p.z - u * s + v * c;
      if (i) for (const o of [0, 0.035 * k]) this.lines.seg(x0, y0 + o, z0, x, h + o, z, 0.012 * k, 0.012 * k, WEB, 0.93, 0.95, 1);
      x0 = x; y0 = h; z0 = z;
    }
  }
  // ruban doux de l'image courante (traînées, vent)
  trail(a, b, wa, wb, col, al) { this.glows.seg(a.x, a.y, a.z, b.x, b.y, b.z, wa, wb, TRAIL, col[0], col[1], col[2], al); }
  // éclair en zigzag entre a et b, avec ramifications ; w = demi-largeur du halo
  bolt(a, b, col = [1, 0.85, 0.3], seg = 8, jit = 0.6, w = 0.07, fork = 0.18) {
    let px = a.x, py = a.y, pz = a.z; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, G = this.glows, len = Math.hypot(dx, dy, dz);
    if (seg >= 8 && len / seg > 3) seg = Math.min(30, Math.ceil(len / 3)); // un éclair venu du ciel garde ses zigzags
    for (let k = 1; k <= seg; k++) {
      const t = k / seg, j = k === seg ? 0 : jit, x = a.x + dx * t + (R() - 0.5) * j, y = a.y + dy * t + (R() - 0.5) * j, z = a.z + dz * t + (R() - 0.5) * j;
      G.seg(px, py, pz, x, y, z, w, w, BOLT, col[0], col[1], col[2]);
      if (seg >= 8 && R() < fork) { let qx = x, qy = y, qz = z; const L = Math.min(1 / seg, 1.6 / len); for (let m = 0; m < 3; m++) { const nx = qx + dx * L * 0.7 + (R() - 0.5) * jit * 2, ny = qy + dy * L * 0.7 + (R() - 0.5) * jit * 2, nz = qz + dz * L * 0.7 + (R() - 0.5) * jit * 2, f = w * (0.6 - m * 0.18); G.seg(qx, qy, qz, nx, ny, nz, f, f, BOLT, col[0] * 0.8, col[1] * 0.8, col[2] * 0.8); qx = nx; qy = ny; qz = nz; } }
      px = x; py = y; pz = z;
    }
  }
  // éclair épais : zigzag large, filet blanc et halo aux deux bouts (foudre, éclair lancé)
  arc(a, b, col, seg = 10, jit = 1, size = 0.6) {
    this.bolt(a, b, col, seg, jit, size * 0.42, 0.3); this.bolt(a, b, [1, 1, 1], seg, jit * 0.6, size * 0.12, 0);
    for (const q of [a, b]) this.add.emit(q.x, q.y, q.z, 0, 0, 0, 0.07, size * 2.2, size * 1.4, col[0], col[1], col[2], 0.7, 0, 0, STAR);
  }
  /* rayon de a à b (rad : rayon du cœur) ; ref (vecteur vivant, ex. la position du héros) : le départ reste accroché à lui pendant
     que le rayon s'efface (sinon, en vol rapide, le rayon reste en l'air là où il a été tiré) */
  beam(a, b, rad, col, d = 0.12, ref = null) {
    tc.set(col).getRGB(rgb, THREE.SRGBColorSpace); if (this.beams.length > 40) this.beams.shift();
    this.beams.push({ a: V().copy(a), b: V().copy(b), rad: rad * 3.4, r: rgb.r, g: rgb.g, bl: rgb.b, t: d, d, ref, rel: ref ? V().subVectors(a, ref) : null, s: R() * 6 });
  }
  /* arc de coup : ruban courbe balayé devant le frappeur en 0,2 s ; side 1 ou -1 : côté d'où part le coup */
  slash(p, yaw, side, col, r = 1.4) { if (this.slashes.length > 11) this.slashes.shift(); this.slashes.push({ p: V().copy(p), yaw, side, col, r, tilt: (R() - 0.5) * 0.9, t: 0.2 }); }
  // toile étoilée plaquée sur une surface (n : normale) ou en l'air
  web(p, n, r = 0.8, d = 0.7) {
    if (this.splats.length > 9) this.splats.shift(); const u = V().crossVectors(Math.abs(n.y) > 0.9 ? w1.set(1, 0, 0) : UP, n).normalize(), v = V().crossVectors(n, u);
    this.splats.push({ p: V().copy(p).addScaledVector(n, 0.05), u, v, r, t: d, d, s: Array.from({ length: 9 }, () => 0.65 + R() * 0.5), o: R() * 6 });
  }
  // tir d'énergie : éclair et anneau à la bouche, choc à l'arrivée
  blast(from, to, col, k = 1) {
    const d = V().subVectors(to, from).normalize();
    this.add.emit(from.x, from.y, from.z, 0, 0, 0, 0.09, 0.9 * k, 1.5 * k, col[0], col[1], col[2], 1, 0, 0, STAR); this.ring(from, 0.42 * k, 0.12, col, d);
    this.impact(to, d.negate(), col, 0.7 * k); this.light(to, tc.setRGB(...col), 12 * k, 0.15);
  }
  // dt : temps du monde (ralenti compris) ; rdt : temps réel (les rayons tenus par un héros durent en temps réel, sinon ils s'empilent au ralenti)
  update(dt, rdt = dt) {
    this.t += dt; this.add.update(dt); this.smoke.update(dt);
    const D = this.deb, dm = this.dm; let moved = false;
    for (let i = 0; i < D.n; i++) {
      if (D.life[i] <= 0) continue;
      moved = true; D.life[i] -= dt; const p = D.p[i], v = D.v[i];
      v.y -= 22 * dt; p.addScaledVector(v, dt); if (p.y < 0.1) { p.y = 0.1; v.y *= -0.3; v.x *= 0.6; v.z *= 0.6; D.w[i].multiplyScalar(0.6); D.tr[i] = 0; }
      if (D.tr[i] && dt > 0) { if (R() < 0.5) this.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.3, 0.5, 0.9, 1, 1, 1, 0.7, -1, 0, FLAME); else this.smoke.emit(p.x, p.y, p.z, 0, 0.4, 0, 0.9, 0.35, 1.3, 0.2, 0.19, 0.18, 0.4, -0.3, 0.5); }
      D.r[i].x += D.w[i].x * dt; D.r[i].y += D.w[i].y * dt; D.r[i].z += D.w[i].z * dt;
      dm.position.copy(p); dm.rotation.copy(D.r[i]); dm.scale.copy(D.s[i]).multiplyScalar(Math.max(0, Math.min(1, D.life[i]))); dm.updateMatrix(); this.debM.setMatrixAt(i, dm.matrix);
    }
    if (moved) this.debM.instanceMatrix.needsUpdate = true;
    const live = (list, fn) => { for (const o of list) { if (o.t <= 0) continue; o.t -= dt; const k = Math.max(0, o.t / o.d); fn(o, k); if (o.t <= 0) o.m.visible = false; } };
    live(this.rings, (o, k) => { o.m.scale.setScalar(0.3 + (1 - k ** 2.4) * o.r); o.u.op.value = k ** 1.3; });
    live(this.domes, (o, k) => { o.m.scale.setScalar(0.3 + (1 - k ** 3) * o.r); o.u.op.value = k * 0.7; });
    live(this.cracks, (o, k) => { o.u.op.value = Math.min(1, k * 3); o.u.heat.value = Math.max(0, k * 4 - 2.7); });
    live(this.scorches, (o, k) => { o.u.op.value = Math.min(1, k * 2.5); o.u.heat.value = Math.max(0, k * 6 - 5.1); });
    for (const B of this.beams) {
      const k = Math.max(0, B.t / B.d), w = B.rad * (0.45 + k * 0.55); if (B.ref) B.a.copy(B.ref).add(B.rel);
      this.glows.seg(B.a.x, B.a.y, B.a.z, B.b.x, B.b.y, B.b.z, w, w, BEAM, B.r, B.g, B.bl, k, B.s); B.t -= B.ref ? rdt : dt;
    }
    this.beams = this.beams.filter((B) => B.t > 0);
    for (const S of this.slashes) {
      const k = S.t / 0.2, head = 1 - k * k * k, c = S.col, n = 12; let ox, oy, oz, ow;
      for (let i = 0; i <= n; i++) {
        const q = Math.max(0, head - (1 - i / n) * 0.6), a = S.yaw + S.side * (1.5 - q * 3), y = S.tilt * (0.5 - q) * S.side + Math.sin(q * 3.14) * 0.15, x1 = S.p.x + Math.sin(a) * S.r, y1 = S.p.y + y, z1 = S.p.z + Math.cos(a) * S.r, w = 0.02 + 0.2 * (i / n) * S.r / 1.4;
        if (i) this.glows.seg(ox, oy, oz, x1, y1, z1, ow, w, TRAIL, c[0] * 0.5 + 0.4, c[1] * 0.5 + 0.4, c[2] * 0.5 + 0.4, (i / n) * k * 0.8);
        ox = x1; oy = y1; oz = z1; ow = w;
      }
      S.t -= dt;
    }
    this.slashes = this.slashes.filter((S) => S.t > 0);
    for (const S of this.splats) {
      const N = 13, k = Math.min(1, S.t / S.d * 2.5), g = 1 - (1 - Math.min(1, (1 - S.t / S.d) * 8)) ** 3, at = (i, f, o) => { const a = S.o + i / N * 6.283 + Math.sin(i * 2.7) * 0.12, r = S.r * S.s[(i % N) % 9] * f * g, c = Math.cos(a) * r, s = Math.sin(a) * r; return o.set(S.p.x + S.u.x * c + S.v.x * s, S.p.y + S.u.y * c + S.v.y * s, S.p.z + S.u.z * c + S.v.z * s); };
      for (let i = 0; i < N; i++) { // rayons, puis arcs creusés vers le centre entre deux rayons
        at(i, 1, w1); this.lines.seg(S.p.x, S.p.y, S.p.z, w1.x, w1.y, w1.z, 0.017, 0.005, WEB, 0.95, 0.96, 1, k);
        for (const f of [0.2, 0.4, 0.62, 0.84]) { at(i, f, w1); at((i + 1) % N, f, w2); w3.addVectors(w1, w2).multiplyScalar(0.5).lerp(S.p, 0.08); this.lines.seg(w1.x, w1.y, w1.z, w3.x, w3.y, w3.z, 0.008, 0.007, WEB, 0.93, 0.95, 1, k); this.lines.seg(w3.x, w3.y, w3.z, w2.x, w2.y, w2.z, 0.007, 0.008, WEB, 0.93, 0.95, 1, k); }
      }
      S.t -= dt;
    }
    this.splats = this.splats.filter((S) => S.t > 0);
    if (this.flashT > 0) { this.flashT -= dt; this.flash.intensity = this.flashI * Math.max(0, this.flashT / this.flashD); }
    if (this.coneOn > 0 && --this.coneOn === 0) this.coneM.visible = false;
    this.lines.flush(this.t); this.glows.flush(this.t);
  }
  clearLines() { this.lines.i = 0; this.glows.i = 0; } // rubans vidés à chaque image (redessinés par les héros)
}
