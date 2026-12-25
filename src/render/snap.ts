import { SPECIES } from '../config/balance';
import type { Snap, Tree } from '../sim/types';
/** Macht aus einem gespeicherten Bild im Tagebuch wieder einen zeichenbaren Baum. */
export function fromSnap(t: Tree, s: Snap): Tree {
  const segs: Tree['segs'] = [];
  for (let i = 0; i * 7 < s.s.length; i++) { const [p, a, y, l, th, gr, leaf] = s.s.slice(i * 7, i * 7 + 7) as [number, number, number, number, number, number, number]; segs.push({ id: i, p, a, y, l, t: th, g: gr % 10, ...(gr >= 10 ? { jin: true } : {}), leaf, tip: false, goal: 0, dens: 1, buds: 0, scar: 0, wound: 0 }); }
  for (const q of segs) q.tip = !segs.some((k) => k.p === q.id && k.g === q.g);
  return { ...t, segs, ripe: s.ripe, rot: s.rot, health: s.h, pot: s.pot, water: 60, dryTicks: 0, dead: false, pest: null, fert: 30, rootDamage: 0, deko: [], phase: s.ripe >= SPECIES[t.species].mature ? 4 : s.ripe > 21 ? 3 : 2 };
}
