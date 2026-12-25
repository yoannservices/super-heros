/* Plan de la ville, sans Three.js (testable en Node) : île en grille d'avenues (le long de z) et de rues (le long de x),
   quartiers, parc, quais, pont, île à la statue. Le nord est vers -z. */
export const ISLAND = { x0: -660, x1: 660, z0: -1140, z1: 1020 };
export const AV = 30, ST = 20;                 // largeur des avenues (le long de z) et des rues (le long de x) ; 18 et 12 avant le 2026-12-14
export const PX = 132, PZ = 72;                // pas de la grille : un îlot = (PX - AV) x (PZ - ST) = 102 x 52 m
export const NX = 9, NZ = 29;                  // îlots en x et en z (fixés : des rues plus larges ne doivent pas ajouter de colonne sur la rampe du pont)
export const LANE_AV = [4.5, 8.5], LANE_ST = 4.5; // voies : écart à l'axe (avenue : deux voies par sens)
export const SIDE = 4;                         // trottoir
// emprises des immeubles dans un îlot : TW x TD (tours, 2 par îlot), LW x LD (immeubles bas, 4 par îlot)
export const FOOT = (() => { const w = PX - AV, d = PZ - ST; return { TW: Math.floor((w - 2 * SIDE - 10) / 2), TD: d - 2 * SIDE, LW: (w - 2 * SIDE - 4) / 2, LD: (d - SIDE - 4) / 2 }; })();
export const PARK = { x0: -264, x1: 264, z0: -756, z1: -252 };   // parc central (îlots entiers)
export const DOCKS = { x0: -660, x1: -396, z0: 252, z1: 1020 };  // quais à l'ouest du sud
export const PLAZA = { x: -66, z: -36 };       // la grande place (croisement)
export const BRIDGE = { z: 180, x0: 560, x1: 1260, deck: 32, towers: [800, 1100], towerH: 128, w: 24 };
export const FAR = { x0: 1260, x1: 1720, z0: -60, z1: 420 };     // rive d'en face (entrepôts)
export const STATUE = { x: -980, z: 1460, r: 70 };
export const HQ = { x: 0, y: 470, z: -120 };   // QG volant au-dessus de Midtown

export const onIsland = (x, z, m = 0) => x > ISLAND.x0 - m && x < ISLAND.x1 + m && z > ISLAND.z0 - m && z < ISLAND.z1 + m;
export const onLand = (x, z) => onIsland(x, z) || (x > FAR.x0 && x < FAR.x1 && z > FAR.z0 && z < FAR.z1) || Math.hypot(x - STATUE.x, z - STATUE.z) < STATUE.r;
export const inRect = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

// îlots : centre (cx, cz), taille (w = PX - AV, d = PZ - ST), quartier
export function district(cx, cz) {
  if (inRect(PARK, cx, cz)) return 'park';
  if (inRect(DOCKS, cx, cz)) return 'docks';
  if (cz > 560) return 'finance';
  if (cz > 230) return 'low';
  if (cz > -252) return 'midtown';
  if (cz > -760) return 'uptown';
  return 'north';
}
// centre d'un îlot : axe de la 1re avenue / rue (bord de l'île + 6 m) + demi-pas ; ne dépend pas de AV ni de ST
export function blocks() {
  const out = [], w = PX - AV, d = PZ - ST;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const cx = ISLAND.x0 + 6 + PX / 2 + i * PX, cz = ISLAND.z0 + 6 + PZ / 2 + j * PZ;
    out.push({ cx, cz, w, d, zone: district(cx, cz) });
  }
  return out;
}
// parc vu par les voitures et le décor : bords extérieurs des îlots du parc (rues intérieures comprises, rues du pourtour exclues)
export const PARK_IN = (() => {
  const r = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  for (const b of blocks()) if (b.zone === 'park') { r.x0 = Math.min(r.x0, b.cx - b.w / 2); r.x1 = Math.max(r.x1, b.cx + b.w / 2); r.z0 = Math.min(r.z0, b.cz - b.d / 2); r.z1 = Math.max(r.z1, b.cz + b.d / 2); }
  return r;
})();
export const inPark = (x, z, m = 0) => x > PARK_IN.x0 - m && x < PARK_IN.x1 + m && z > PARK_IN.z0 - m && z < PARK_IN.z1 + m;
// axes des rues (pour le trafic) : avenues en x fixes, rues en z fixes
export function roads() {
  const bs = blocks(), xs = new Set(), zs = new Set();
  for (const b of bs) { xs.add(Math.round(b.cx - b.w / 2 - AV / 2)); zs.add(Math.round(b.cz - b.d / 2 - ST / 2)); }
  const ax = [...xs].sort((a, b) => a - b), sz = [...zs].sort((a, b) => a - b);
  return { avenues: ax, streets: sz };
}
