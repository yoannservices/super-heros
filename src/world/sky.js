/* Ciel et cycle jour/nuit : dôme (dégradé, nuages, soleil, lune, brume), étoiles, lumière directionnelle qui suit le joueur,
   lumière d'ambiance, brouillard. t = heure en [0, 24). Les reflets de la ville (vitres, carrosseries, eau) viennent de ce même
   ciel : bakeEnv() le photographie à 4 heures au chargement, update() choisit la bonne photo. */
import * as THREE from 'three';
import { clamp, glow, tileNoise, pixels, rng } from '../core/util.js';

const C = (h) => new THREE.Color(h);
// clés de couleur : [heure, haut du ciel, horizon, soleil, intensité soleil, ambiance ciel, ambiance sol, brouillard]
const KEYS = [
  [0, C(0x070c1c), C(0x1b2238), C(0x8fa6ff), 0.55, C(0x4a5c9a), C(0x2a2236), C(0x161b2e)],
  [5, C(0x0c1734), C(0x3b3452), C(0x9aa8ff), 0.5, C(0x4a5888), C(0x2a2232), C(0x2a2c44)],
  [6.5, C(0x4a6a9c), C(0xf2ae82), C(0xffb070), 1.9, C(0x8aa0c8), C(0x4a3a30), C(0xd0a694)],
  [9, C(0x3c78c0), C(0xbfd4e6), C(0xfff0d8), 3.3, C(0xb4cbe6), C(0x6a5e50), C(0xb9cbdb)],
  [16, C(0x3a74bc), C(0xc6d6e4), C(0xffecd0), 3.1, C(0xb6cae2), C(0x6a5e50), C(0xbfcdda)],
  [18.5, C(0x40598a), C(0xffa468), C(0xff9450), 2.1, C(0x9a90b0), C(0x4a3830), C(0xd49a7c)],
  [20, C(0x121c3c), C(0x4c3a5c), C(0xa0a8ff), 0.6, C(0x4a5288), C(0x2a2030), C(0x34304c)],
  [24, C(0x070c1c), C(0x1b2238), C(0x8fa6ff), 0.55, C(0x4a5c9a), C(0x2a2236), C(0x161b2e)],
];
const ENV_T = [1, 6.8, 12.5, 18.2]; // nuit, aube, jour, soir
const envAt = (t) => (t < 5.7 || t >= 19.3 ? 0 : t < 8.2 ? 1 : t < 17.2 ? 2 : 3);

export class Sky {
  constructor(scene) {
    this.scene = scene; this.t = 21.5;
    const n1 = tileNoise(256, 11, 6, 4), n2 = tileNoise(256, 29, 6, 5);
    const nt = new THREE.CanvasTexture(pixels(256, 256, (x, y, i) => [n1[i] * 255, n2[i] * 255, 0])); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.userData.noLod = true;
    this.uni = { top: { value: C(0) }, hor: { value: C(0) }, haze: { value: C(0) }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: C(0) }, nightK: { value: 0 }, wind: { value: 0 }, noise: { value: nt } };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top, hor, haze, sunCol, sunDir; uniform float nightK, wind; uniform sampler2D noise; varying vec3 vD;
        float dens(vec2 p){ vec2 a = texture2D(noise, p).rg, b = texture2D(noise, p * 3.7 + a.g * .06).rg; return smoothstep(.5, .8, a.r * .78 + b.g * .3); }
        void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.), s = max(dot(d, sunDir), 0.);
          vec3 c = mix(hor, top, pow(h, .5));
          c += sunCol * (pow(s, 6.) * .1 + pow(s, 60.) * .22) * (1. - nightK);
          float moon = max(dot(d, -sunDir), 0.), disc = smoothstep(.99972, .9998, moon);
          c += vec3(.75, .82, 1.) * nightK * (disc * (.7 + .5 * texture2D(noise, d.xz * 9.).r) + pow(moon, 900.) * .16 + pow(moon, 30.) * .02);
          c += vec3(.16, .085, .07) * nightK * pow(1. - h, 14.); /* halo de la ville sur l'horizon */
          float cl = 0.;
          if (h > .015) { vec2 p = d.xz / (h + .16) * .085 + vec2(wind, wind * .4);
            cl = dens(p); float sh = dens(p + sunDir.xz * .02 / (abs(sunDir.y) + .35));
            vec3 lit = mix(hor * 1.02, vec3(1.), .4) * (.55 + .5 * (1. - nightK)) + sunCol * .12 * (1. - nightK), dk = mix(top, hor, .55) * .82;
            vec3 cc = mix(lit, dk, clamp(sh * .75 + cl * .2, 0., 1.)); cc = mix(cc, hor * .55 + vec3(.03, .02, .018), nightK);
            cc += sunCol * pow(s, 10.) * .5 * (1. - cl) * (1. - nightK);
            cl *= smoothstep(.015, .16, h) * (.9 - .45 * nightK); c = mix(c, cc, cl); }
          c += sunCol * smoothstep(.99965, .99985, s) * 6. * (1. - cl) * (1. - nightK);
          c = mix(haze, c, smoothstep(-.01, .11, d.y));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    dome.userData.noLod = true; dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome); this.dome = dome;
    // étoiles
    const n = 1400, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const u = Math.random() * Math.PI * 2, v = Math.acos(0.06 + Math.random() * 0.92), r = 3800; p.set([Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.stars.userData.noLod = true; this.stars.frustumCulled = false; scene.add(this.stars);
    this.sun = new THREE.DirectionalLight(0xffffff, 2); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.near = 10; sc.far = 900; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1); scene.add(this.hemi);
    scene.fog = new THREE.Fog(0x141a30, 300, 2400);
    this.night = 1; this.envs = null; this.update(0, new THREE.Vector3());
  }
  /* photos du ciel pour les reflets, avec une ligne d'immeubles à l'horizon : une vitre reflète la ville d'en face, pas un studio.
     Toutes au chargement : en partie, perf.js peut sauter un rendu et la photo serait vide. */
  bakeEnv(renderer) {
    const S = new THREE.Scene(), r = rng(5), day = this.t, focus = new THREE.Vector3();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), this.dome.material); S.add(dome);
    const gM = new THREE.MeshBasicMaterial(), g = new THREE.Mesh(new THREE.CircleGeometry(380, 24).rotateX(-Math.PI / 2), gM); g.position.y = -6; S.add(g);
    const win = (lit) => { const t = new THREE.CanvasTexture(pixels(32, 64, (x, y) => { const w = x % 4 > 0 && y % 4 > 1, q = r(); if (!lit) return w ? [70, 82, 94] : [170, 164, 154]; return w && q < 0.32 ? [255, 205, 140] : [9, 10, 14]; })); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const mD = new THREE.MeshBasicMaterial({ map: win(false) }), mN = new THREE.MeshBasicMaterial({ map: win(true) }), bs = [];
    for (let i = 0; i < 70; i++) { const a = r() * Math.PI * 2, R = 60 + r() * 120, b = new THREE.Mesh(new THREE.BoxGeometry(14 + r() * 16, 1, 14 + r() * 16), mD), h = 12 + r() * r() * 95; b.scale.y = h; b.position.set(Math.cos(a) * R, h / 2 - 6, Math.sin(a) * R); b.rotation.y = r() < 0.5 ? 0 : Math.PI / 2; S.add(b); bs.push(b); }
    const P = new THREE.PMREMGenerator(renderer);
    this.envs = ENV_T.map((t) => {
      this.t = t; this.update(0, focus, 0); const nk = this.night, u = this.uni;
      gM.color.copy(u.haze.value).multiplyScalar(nk > 0.5 ? 0.5 : 0.28); mD.color.copy(u.haze.value).lerp(u.sunCol.value, 0.3).multiplyScalar(0.75);
      for (const b of bs) b.material = nk > 0.5 ? mN : mD;
      return P.fromScene(S, nk > 0.5 ? 0.05 : 0.008, 0.1, 1000).texture;
    });
    P.dispose(); this.t = day; this.update(0, focus, 0);
  }
  sample(t) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++;
    const a = KEYS[i], b = KEYS[i + 1], k = (t - a[0]) / (b[0] - a[0]);
    return a.map((v, j) => (j === 0 ? t : v instanceof THREE.Color ? v.clone().lerp(b[j], k) : v + (b[j] - v) * k));
  }
  // dt en secondes réelles ; daySec = durée d'une journée complète
  update(dt, focus, daySec = 1440) {
    if (daySec > 0) this.t = (this.t + dt * 24 / daySec) % 24; // 0 = heure figée
    const [, top, hor, sunC, sunI, skyA, gndA, fogC] = this.sample(this.t);
    const a = (this.t - 6) / 24 * Math.PI * 2, sd = new THREE.Vector3(Math.cos(a) * 0.8, Math.sin(a), 0.45).normalize(); // lever à 6 h à l'est (+x)
    const day = clamp(sd.y * 4 + 0.2, 0, 1); this.night = 1 - day;
    const ld = day > 0 ? sd : sd.clone().negate(); // la nuit, la lune éclaire (direction opposée)
    const u = this.uni; u.top.value.copy(top); u.hor.value.copy(hor); u.haze.value.copy(fogC); u.sunDir.value.copy(sd); u.sunCol.value.copy(sunC).multiplyScalar(day); u.nightK.value = this.night; u.wind.value = (u.wind.value + dt * 0.0006) % 1;
    this.sun.color.copy(sunC); this.sun.intensity = sunI;
    this.sun.position.copy(focus).addScaledVector(ld, 450); this.sun.target.position.copy(focus);
    this.hemi.color.copy(skyA); this.hemi.groundColor.copy(gndA); this.hemi.intensity = 2.6 - day * 1.6; this.scene.environmentIntensity = 0.9 + this.night * 0.6;
    if (this.envs) this.scene.environment = this.envs[envAt(this.t)];
    this.scene.fog.color.copy(fogC);
    this.stars.material.opacity = clamp(this.night * 1.2 - 0.2, 0, 1) * 0.8; this.stars.position.copy(focus); this.dome.position.copy(focus);
  }
}
