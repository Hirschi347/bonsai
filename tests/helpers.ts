import { SPECIES, TICK_MS, type SpeciesId } from '../src/config/balance';
import * as A from '../src/sim/actions';
import { bestLoc } from '../src/sim/care';
import { newGame } from '../src/sim/game';
import { tendFor } from '../src/sim/gardener';
import { seasonOf } from '../src/sim/time';
import type { Game, Tree } from '../src/sim/types';
export const DAY = 48 * TICK_MS;
/** Alle Schritte wie ein Spieler: Topf, Netz, Erde, Samen, zudecken. */
export function sowAll(g: Game, s: SpeciesId, pot = 'anzucht', layers?: A.Soil[]): Tree {
  const m = SPECIES[s].soil, l = layers ?? A.SOILS.flatMap((k) => Array<A.Soil>(m[k]).fill(k));
  const ok = (r: A.Result) => { if (!r.ok) throw new Error(r.msg); };
  ok(A.prepPot(g, pot)); ok(A.prepNet(g)); l.slice(0, A.FILL).forEach((k) => ok(A.prepSoil(g, k))); ok(A.prepSeed(g, s)); ok(A.prepSoil(g, l[A.FILL]!));
  const r = A.sow(g); ok(r); return r.tree!;
}
export function withTree(s: SpeciesId, seed = 5): { g: Game; t: Tree } {
  const g = newGame(0, seed);
  if (SPECIES[s].cold) g.coldbox.push({ species: s, ticks: 48 }); else g.seeds[s] = 1;
  const t = sowAll(g, s); t.loc = t.homeLoc = bestLoc(t, seasonOf(0)); A.waterFull(g, t);
  return { g, t };
}
export function grown(s: SpeciesId, d: number, seed = 5, o = {}) { const r = withTree(s, seed); tendFor(r.g, d, o); return r; }
