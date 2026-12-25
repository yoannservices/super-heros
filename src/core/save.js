/* Sauvegarde locale (localStorage) : progression des héros, réputation, records, réglages, dernière position. */
const KEY = 'nuithaute.save.v1';
const fresh = () => ({
  v: 1, hero: 'spiderman', rep: 0, time: 21.5, pos: null, played: 0,
  heroes: {}, // id -> { xp, lvl } (améliorations supprimées le 2026-12-15 : les anciens champs pts / up sont ignorés)
  done: { braquage: 0, poursuite: 0, robots: 0, incendie: 0 },
  records: {}, // nom du défi -> secondes
  opt: { vol: 0.8, sens: 1, fov: 72, daySec: 1440, invertY: false },
});
export const save = (() => { try { return Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch { return fresh(); } })();
export const hasSave = () => !!localStorage.getItem(KEY);
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch { return false; } }
export function wipe() { const o = save.opt; Object.keys(save).forEach((k) => delete save[k]); Object.assign(save, fresh(), { opt: o }); persist(); }
export function heroSave(id) { return (save.heroes[id] ||= { xp: 0 }); }
export function gain(id, xp, rep) {
  const h = heroSave(id); h.xp += xp; save.rep += rep;
  let lv = 0; while (h.xp >= lvlXp(lv + 1)) lv++;
  const before = h.lvl || 0; h.lvl = lv; return lv > before;
}
export const lvlXp = (l) => Math.round(100 * l * (1 + l * 0.35));
export function record(name, t, lower = true) {
  const r = save.records[name]; if (r === undefined || (lower ? t < r : t > r)) { save.records[name] = t; persist(); return true; } return false;
}
