import { FERT, ITEM, SPECIES, STRESS } from '../config/balance';
import { count, cut, fertAdvice, fertilize, give, moveTo, planCut, repot, repotSeasonOk, waterFull } from './actions';
import { bestLoc, potAge, repotDue } from './care';
import { step } from './game';
import { seasonOf } from './time';
import type { Game, Tree } from './types';

/** Ein geduldiger Gärtner für Tests. Material bekommt er gestellt, gepflegt wird mit den normalen Aktionen. */
export function tend(g: Game, t: Tree, o: { prune?: boolean; pot?: string } = {}): void {
  if (t.dead) return;
  if (t.water < 42) waterFull(g, t);
  if (t.fert < FERT.low + 4 && !fertAdvice(g, t)) { give(g, 'duenger'); fertilize(g, t); }
  if (t.pest) t.pest = null;
  if (t.loc !== 'tokonoma' && g.tick % 24 === 0) moveTo(g, t, bestLoc(t, seasonOf(g.tick)) as 'fenster');
  const calm = t.stress < 20;
  if (calm && t.phase >= 2 && potAge(t, g.tick) > repotDue(t) * 0.85 && repotSeasonOk(g, t)) {
    const pot = t.phase >= 3 && t.ripe > 40 && o.pot ? o.pot : t.pot;
    for (const k of ['akadama', 'bims', 'lava']) give(g, k, 10);
    if (pot !== t.pot && !count(g, pot) && ITEM[pot]) give(g, pot);
    repot(g, t, pot, SPECIES[t.species].soil, 0.25);
  } else if (o.prune && calm && t.phase >= 3 && g.tick % 48 === 0) {
    const wild = t.segs.filter((s) => s.shoot && !t.segs.some((p) => p.id === s.p && p.shoot));
    for (const s of wild) { if (t.stress > STRESS.warn - 20) break; const p = planCut(g, t, s.id); if (p?.allowed && p.kind === 'pflege') cut(g, t, s.id, true); }
    if (!wild.length && g.tick % (48 * 4) === 0) {
      const tips = t.segs.filter((s) => s.tip && s.g >= 1 && s.goal <= 0 && s.l > 3), s = tips[g.tick % Math.max(1, tips.length)];
      if (s && planCut(g, t, s.id)?.allowed) cut(g, t, s.id, true);
    }
  }
}
export function tendFor(g: Game, daysN: number, o: { prune?: boolean; pot?: string } = {}): void {
  for (let i = 0; i < daysN * 48; i++) { step(g); g.simMs += 30 * 60000; for (const t of g.trees) if (g.tick % 6 === 0) tend(g, t, o); }
}
