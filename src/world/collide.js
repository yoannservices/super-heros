/* Collisions de la ville : boîtes 3D alignées sur les axes (bâtiments, piliers, toits du QG...) dans une grille spatiale.
   Les maillages de la ville sont fusionnés par zone : toile, grappin, course murale, atterrissages et tirs passent par ici. */
const CELL = 40;
const key = (cx, cz) => (cx + 512) * 1024 + (cz + 512);

export class Collide {
  constructor() { this.map = new Map(); this.boxes = []; this.stamp = 0; }
  add(minx, miny, minz, maxx, maxy, maxz, tag = 'b') {
    const b = { minx, miny, minz, maxx, maxy, maxz, tag, s: 0 };
    this.boxes.push(b);
    for (let cx = Math.floor(minx / CELL); cx <= Math.floor(maxx / CELL); cx++)
      for (let cz = Math.floor(minz / CELL); cz <= Math.floor(maxz / CELL); cz++) {
        const k = key(cx, cz); let a = this.map.get(k); if (!a) this.map.set(k, a = []); a.push(b);
      }
    return b;
  }
  // boîte centrée (x, z), base y0, largeur w (x), profondeur d (z), hauteur h
  addC(x, y0, z, w, h, d, tag) { return this.add(x - w / 2, y0, z - d / 2, x + w / 2, y0 + h, z + d / 2, tag); }
  near(minx, minz, maxx, maxz, fn) {
    const s = ++this.stamp;
    for (let cx = Math.floor(minx / CELL); cx <= Math.floor(maxx / CELL); cx++)
      for (let cz = Math.floor(minz / CELL); cz <= Math.floor(maxz / CELL); cz++) {
        const a = this.map.get(key(cx, cz)); if (!a) continue;
        for (const b of a) if (b.s !== s) { b.s = s; if (fn(b) === false) return; }
      }
  }
  // sol sous (x, z) à partir de la hauteur y (toit le plus haut sous y + marge), 0 = rue
  ground(x, z, y, r = 0) {
    let g = 0;
    this.near(x - r, z - r, x + r, z + r, (b) => {
      if (x + r > b.minx && x - r < b.maxx && z + r > b.minz && z - r < b.maxz && b.maxy <= y + 0.6 && b.maxy > g) g = b.maxy;
    });
    return g;
  }
  // plafond au-dessus de (x, z) depuis y
  ceil(x, z, y, r = 0) {
    let c = Infinity;
    this.near(x - r, z - r, x + r, z + r, (b) => {
      if (x + r > b.minx && x - r < b.maxx && z + r > b.minz && z - r < b.maxz && b.miny >= y && b.miny < c) c = b.miny;
    });
    return c;
  }
  /* Sort un cylindre vertical (pied p.y, rayon r, hauteur h) des boîtes. Modifie p, renvoie la normale de mur la plus forte (ou null).
     Les boîtes dont le dessus est à moins de step du pied sont ignorées (le sol les gère). */
  push(p, r, h, step = 0.5, out = null) {
    let wall = null, best = 0;
    this.near(p.x - r, p.z - r, p.x + r, p.z + r, (b) => {
      if (p.y + h <= b.miny || p.y + step >= b.maxy) return;
      const cx = Math.max(b.minx, Math.min(p.x, b.maxx)), cz = Math.max(b.minz, Math.min(p.z, b.maxz));
      let dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 < 1e-8) { // centre dans la boîte : sortir par la face la plus proche
        const e = [p.x - b.minx, b.maxx - p.x, p.z - b.minz, b.maxz - p.z], m = Math.min(...e), i = e.indexOf(m);
        dx = i === 0 ? -1 : i === 1 ? 1 : 0; dz = i === 2 ? -1 : i === 3 ? 1 : 0;
        p.x += dx * (m + r); p.z += dz * (m + r);
        if (m + r > best) { best = m + r; wall = { x: dx, z: dz, b }; }
        return;
      }
      const d = Math.sqrt(d2), k = (r - d) / d;
      p.x += dx * k; p.z += dz * k;
      if (r - d > best) { best = r - d; wall = { x: dx / d, z: dz / d, b }; }
    });
    if (out && wall) { out.x = wall.x; out.z = wall.z; out.b = wall.b; }
    return wall;
  }
  // point dans une boîte ?
  inside(x, y, z, pad = 0) {
    let hit = null;
    this.near(x - pad, z - pad, x + pad, z + pad, (b) => {
      if (x > b.minx - pad && x < b.maxx + pad && z > b.minz - pad && z < b.maxz + pad && y > b.miny - pad && y < b.maxy + pad) { hit = b; return false; }
    });
    return hit;
  }
  /* Rayon (o + d * t, d normalisé) contre les boîtes et le sol (y = 0). Renvoie { t, x, y, z, nx, ny, nz, b } ou null. */
  ray(o, d, max, ground = true) {
    let best = max, hit = null;
    const test = (b) => {
      let t0 = 0, t1 = best, n = -1;
      for (let a = 0; a < 3; a++) {
        const oa = a === 0 ? o.x : a === 1 ? o.y : o.z, da = a === 0 ? d.x : a === 1 ? d.y : d.z;
        const lo = a === 0 ? b.minx : a === 1 ? b.miny : b.minz, hi = a === 0 ? b.maxx : a === 1 ? b.maxy : b.maxz;
        if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) return; continue; }
        let ta = (lo - oa) / da, tb = (hi - oa) / da; if (ta > tb) { const t = ta; ta = tb; tb = t; }
        if (ta > t0) { t0 = ta; n = a; }
        if (tb < t1) t1 = tb;
        if (t0 > t1) return;
      }
      if (n < 0 || t0 >= best) return; // départ dans la boîte : ignoré
      best = t0;
      const s = n === 0 ? -Math.sign(d.x) : n === 1 ? -Math.sign(d.y) : -Math.sign(d.z);
      hit = { t: t0, nx: n === 0 ? s : 0, ny: n === 1 ? s : 0, nz: n === 2 ? s : 0, b };
    };
    // parcours des cellules le long du rayon (pas d'une demi-cellule : simple et suffisant à ces portées)
    const steps = Math.ceil(max / (CELL * 0.5)) + 1, s = ++this.stamp;
    for (let i = 0; i <= steps; i++) {
      const t = Math.min(max, (i / steps) * max), x = o.x + d.x * t, z = o.z + d.z * t;
      for (const [cx, cz] of [[Math.floor(x / CELL), Math.floor(z / CELL)], [Math.floor((x + 1) / CELL), Math.floor(z / CELL)], [Math.floor(x / CELL), Math.floor((z + 1) / CELL)]]) {
        const a = this.map.get(key(cx, cz)); if (!a) continue;
        for (const b of a) if (b.s !== s) { b.s = s; test(b); }
      }
      if (hit && hit.t < t) break;
    }
    if (ground && d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; hit = { t, nx: 0, ny: 1, nz: 0, b: null }; } }
    if (hit) { hit.x = o.x + d.x * hit.t; hit.y = o.y + d.y * hit.t; hit.z = o.z + d.z * hit.t; }
    return hit;
  }
  /* Point d'accroche automatique (toile, grappin) : point des boîtes le plus proche d'un point voulu D,
     au moins minUp au-dessus de p, à moins de maxD de p, et devant (produit scalaire avec fwd > 0). */
  anchor(p, D, fwd, maxD = 70, minUp = 6, avoid = 0) {
    let best = null, bs = Infinity;
    this.near(D.x - maxD, D.z - maxD, D.x + maxD, D.z + maxD, (b) => {
      if (b.tag === 'ghost') return;
      const x = Math.max(b.minx, Math.min(D.x, b.maxx)), y = Math.max(b.miny, Math.min(D.y, b.maxy - 0.4)), z = Math.max(b.minz, Math.min(D.z, b.maxz));
      if (y < p.y + minUp) return;
      const dx = x - p.x, dy = y - p.y, dz = z - p.z, dist = Math.hypot(dx, dy, dz);
      if (dist > maxD || dist < 8) return;
      if (dx * fwd.x + dz * fwd.z < 0) return;
      const sl = dx * fwd.z - dz * fwd.x, lat = Math.abs(sl); // écart latéral : on préfère les ancres dans l'axe, en alternant les côtés
      const s = Math.hypot(x - D.x, y - D.y, z - D.z) + lat * 0.7 + (avoid && Math.sign(sl) === avoid ? 12 : 0);
      if (s < bs) { bs = s; best = { x, y, z, b, side: Math.sign(sl) }; }
    });
    return best;
  }
}
