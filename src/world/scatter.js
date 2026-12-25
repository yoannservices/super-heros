/* Objets répétés dans toute la ville (lampadaires, clim, citernes…) : un maillage instancié par carré de 160 m, pour que le champ
   de vision et la distance `far` en éliminent la plus grande partie. Un seul maillage pour toute l'île était dessiné en entier. */
import * as THREE from 'three';

const CELL = 160, all = [], dm = new THREE.Object3D();
// list : [{ x, y, z, ry, sx, sy, sz, col }] ; rend at[i] = [maillage, rang] pour déplacer un exemplaire plus tard
export function scatter(root, geo, mat, list, { far = 300, cast = false, recv = true, order = 0 } = {}) {
  const cells = new Map(), at = [], c = new THREE.Color();
  list.forEach((o, i) => { const k = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL); (cells.get(k) || cells.set(k, []).get(k)).push(i); });
  for (const ids of cells.values()) {
    const m = new THREE.InstancedMesh(geo, mat, ids.length); let x = 0, z = 0;
    ids.forEach((id, j) => {
      const o = list[id]; dm.position.set(o.x, o.y, o.z); dm.rotation.set(0, o.ry || 0, 0); dm.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); dm.updateMatrix();
      m.setMatrixAt(j, dm.matrix); if (o.col !== undefined) m.setColorAt(j, c.set(o.col)); at[id] = [m, j]; x += o.x; z += o.z;
    });
    m.castShadow = cast; m.receiveShadow = recv; m.renderOrder = order; m.computeBoundingSphere(); root.add(m); all.push({ m, x: x / ids.length, z: z / ids.length, far: far + CELL * 0.6 });
  }
  return at;
}
let tick = 0;
export function cullScatter(p) { // p : caméra ; `visible` ne change qu'au passage du seuil (quality.js gère aussi cette propriété)
  if (tick++ % 8) return;
  for (const o of all) { const on = Math.hypot(o.x - p.x, p.y * 0.8, o.z - p.z) < o.far; if (on !== o.on) { o.on = on; o.m.visible = on; } }
}
