/* Objets lancés, dessinés pour ce jeu : mini-missile et roquette, lame de jet à trois branches, grappin et son lanceur.
   Formes et matières gardées en mémoire : un tir ne reconstruit rien. */
import * as THREE from 'three';
import { Lot, aile2, bloc, tour, tube } from '../vehicles/modeles.js';

const PI = Math.PI, KEEP = {}, std = (o) => new THREE.MeshStandardMaterial(o), phy = (o) => new THREE.MeshPhysicalMaterial(o);
const M = () => (KEEP.m ??= { corps: phy({ color: 0xc9ced6, metalness: 0.75, roughness: 0.28, clearcoat: 0.6 }), rouge: phy({ color: 0xb3221f, roughness: 0.35, clearcoat: 0.8 }), nuit: phy({ color: 0x1b1d22, metalness: 0.7, roughness: 0.32, clearcoat: 0.5 }), acier: std({ color: 0x9aa0a8, metalness: 1, roughness: 0.25 }), feu: Object.assign(std({ color: 0x331100, emissive: 0xffa040, emissiveIntensity: 3 }), { userData: { noLod: true } }) });
const modele = (k, f) => { const g = (KEEP[k] ??= f().dans(new THREE.Group())).clone(); return g; };

// missile : avant vers +z, 0,5 m
export const missile = (s = 1) => { const g = modele('missile', () => {
  const m = M(), L = new Lot(), axe = (q) => q.rotateX(PI / 2);
  L.add(m.corps, axe(tour([[0, 0.27], [0.012, 0.262], [0.026, 0.235], [0.037, 0.19], [0.041, 0.14], [0.041, -0.02], [0.0395, -0.024], [0.041, -0.028], [0.041, -0.2], [0.034, -0.225]], 24)));
  L.add(m.rouge, axe(tour([[0.0415, 0.12], [0.043, 0.118], [0.043, 0.085], [0.0415, 0.083]], 24))); L.add(m.nuit, axe(tour([[0.0415, -0.06], [0.0428, -0.062], [0.0428, -0.075], [0.0415, -0.077]], 24)));
  L.add(m.nuit, axe(tour([[0.03, -0.22], [0.038, -0.255], [0.033, -0.255], [0.022, -0.225]], 24))); L.add(m.feu, new THREE.CircleGeometry(0.028, 18), 0, 0, -0.232, 0, PI);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; L.add(m.nuit, aile2([[-0.23, 0.036], [-0.09, 0.036], [-0.16, 0.105], [-0.235, 0.112]], 0.007, 0.0025), 0, 0, 0, 0, 0, a); L.add(m.rouge, aile2([[0.03, 0.038], [0.09, 0.038], [0.035, 0.075]], 0.006, 0.002), 0, 0, 0, 0, 0, a); }
  return L; }); g.scale.setScalar(s); return g; };

// lame de jet : trois branches courbes biseautées, moyeu évidé ; à plat, axe y
export const lame = () => modele('lame', () => {
  const s = new THREE.Shape(), P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], m = M(), L = new Lot(); s.moveTo(...P(0, 0.055));
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; s.quadraticCurveTo(...P(a + 0.25, 0.12), ...P(a + 0.95, 0.2)); s.quadraticCurveTo(...P(a + 1.05, 0.11), ...P(a + 1.75, 0.062)); s.quadraticCurveTo(...P(a + 1.95, 0.05), ...P(a + PI * 2 / 3, 0.055)); }
  const h = new THREE.Path(); h.absarc(0, 0, 0.022, 0, PI * 2, true); s.holes.push(h);
  L.add(m.nuit, new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.014, bevelOffset: -0.014, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.001).rotateX(PI / 2)); L.add(m.acier, new THREE.TorusGeometry(0.03, 0.006, 8, 24).rotateX(PI / 2)); return L; });

// tête de grappin : corps, trois griffes ouvertes ; pointe vers +z
export const crochet = () => modele('crochet', () => {
  const m = M(), L = new Lot(); L.add(m.nuit, tour([[0, 0.12], [0.02, 0.1], [0.032, 0.05], [0.032, -0.05], [0.02, -0.08], [0.02, -0.12], [0, -0.12]], 18).rotateX(PI / 2)); L.add(m.acier, new THREE.TorusGeometry(0.022, 0.006, 8, 18), 0, 0, -0.13, 0, PI / 2);
  for (let i = 0; i < 3; i++) { const g = tube([[0, 0.025, -0.04], [0, 0.1, 0.0], [0, 0.155, 0.075], [0, 0.13, 0.17], [0, 0.085, 0.2]], 0.012, 18, 8); L.add(m.acier, g, 0, 0, 0, 0, 0, i / 3 * PI * 2); L.add(m.nuit, new THREE.ConeGeometry(0.014, 0.05, 10).rotateX(-2.2).translate(0, 0.072, 0.215), 0, 0, 0, 0, 0, i / 3 * PI * 2); }
  return L; });

// lanceur tenu dans la main droite : canon vers -y (bout des doigts), poignée dans la paume
export const lanceur = () => modele('lanceur', () => {
  const m = M(), L = new Lot(); L.add(m.nuit, bloc(0.042, 0.16, 0.042), 0.03, -0.06); L.add(m.nuit, bloc(0.1, 0.034, 0.03), -0.025, 0, 0, 0, 0, 0.18); L.add(m.acier, tour([[0.013, 0.03], [0.02, 0.03], [0.02, -0.07], [0.026, -0.075], [0.026, -0.095], [0.013, -0.095]], 18), 0.034, -0.15);
  L.add(m.acier, new THREE.CylinderGeometry(0.034, 0.034, 0.03, 24).rotateX(PI / 2), 0.05, -0.03, 0.034); L.add(m.rouge, new THREE.CylinderGeometry(0.012, 0.012, 0.034, 14).rotateX(PI / 2), 0.05, -0.03, 0.036); L.add(m.acier, bloc(0.03, 0.01, 0.01), -0.012, -0.045); return L; });
