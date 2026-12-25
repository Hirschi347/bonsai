import { describe, expect, it } from 'vitest';
import { ITEMS, levelXp, MAX_SEGS, SPECIES_IDS, STYLE_IDS } from '../src/config/balance';
import * as A from '../src/sim/actions';
import { step } from '../src/sim/game';
import { play } from '../src/sim/meister';
import { scoreForm } from '../src/sim/form';
import { levelOf, slotsOf, TASKS } from '../src/sim/progress';
import { layout } from '../src/sim/growth';
import type { Game } from '../src/sim/types';
import { grown, sowAll, withTree } from './helpers';
const run = (g: Game, d: number, each?: () => void) => { for (let i = 0; i < d * 48; i++) { each?.(); step(g); } };

describe('Reife', () => {
  for (const s of SPECIES_IDS) for (const seed of [2, 11]) it(`${s} wird bei guter Pflege zwischen Tag 60 und 100 reif (Seed ${seed})`, () => {
    const { t } = grown(s, 60, seed); expect(t.phase).toBeLessThan(4); expect(t.health).toBeGreaterThan(60);
    const r = grown(s, 100, seed, { prune: true }).t; expect(r.phase).toBeGreaterThanOrEqual(4);
  });
  it('schlechte Pflege bremst', () => {
    const a = grown('ulme', 40).t, { g, t } = withTree('ulme'); run(g, 40, () => { if (t.water <= 0 && t.dryTicks > 60) A.waterFull(g, t); });
    expect(t.dead).toBe(false); expect(t.ripe).toBeLessThan(a.ripe * 0.8);
  });
});
describe('Welken', () => {
  it('3 Tage weg töten keinen gut gegossenen Baum, zu keiner Jahreszeit', () => {
    for (const s of SPECIES_IDS) for (const start of [24, 28, 31, 35]) { const { g, t } = grown(s, start); A.waterFull(g, t); run(g, 3); expect(t.dead || t.critical).toBe(false); expect(t.health).toBeGreaterThan(50); }
  });
  it('stirbt 14 Tage nach leerem Wasserstand, vorher welk und kritisch', () => {
    const { g, t } = grown('ulme', 30); while (t.water > 0) step(g);
    run(g, 6.5); expect(t.critical).toBe(false); run(g, 1); expect(t.critical).toBe(true);
    run(g, 6); expect(t.dead).toBe(false); run(g, 0.6); expect(t.dead).toBe(true); expect(t.segs.length).toBeGreaterThan(5);
  });
  it('eine Rettungspflege heilt über mehrere Tage', () => {
    const { g, t } = grown('ahorn', 30); while (!t.critical) step(g);
    expect(A.rescue(g, t).ok).toBe(true); run(g, 1); expect(t.critical).toBe(true);
    run(g, 7, () => { if (t.water < 40) A.waterFull(g, t); }); expect(t.critical).toBe(false); expect(g.flags.rettung).toBe(1);
  });
  it('Urlaubsmodus schützt 60 Tage lang und pausiert das Wachstum', () => {
    const { g, t } = grown('kirsche', 30); const r = t.ripe, n = t.segs.length; g.vacation = true; run(g, 60);
    expect(t.dead).toBe(false); expect(t.health).toBeGreaterThan(60); expect(t.water).toBeGreaterThan(50); expect(t.ripe).toBe(r); expect(t.segs.length).toBe(n);
  });
});
describe('Eingriffe', () => {
  it('dauerhaftes Übergießen schadet, einmal zu viel nicht', () => {
    const a = grown('ulme', 30); a.t.water = 100; const h0 = a.t.health; run(a.g, 1.5); expect(a.t.health).toBeGreaterThan(h0 - 6);
    const b = grown('ulme', 30); const h = b.t.health; run(b.g, 8, () => A.water(b.g, b.t, 5)); expect(b.t.rootDamage).toBeGreaterThan(40); expect(b.t.health).toBeLessThan(h - 25);
  });
  it('Eingriffe häufen Stress an, die falsche Jahreszeit zählt mehr', () => {
    const { g, t } = grown('ahorn', 40); t.stress = 0; g.items.draht1 = 5;
    const b = t.segs.filter((s) => s.g === 1 && s.t >= 0);
    const big = t.segs.find((s) => s.g === 1 && A.subtree(t, s.id).size > 9)!;
    const plan = A.planCut(g, t, big.id)!; expect(plan.kind).toBe('gestaltung'); expect(plan.wrong).toBe(true); expect(plan.stress).toBeCloseTo(37.5);
    A.cut(g, t, big.id, false); expect(t.stress).toBeCloseTo(37.5);
    const x = t.segs.find((s) => s.g === 1 && s.id !== big.id && b.includes(s))!; A.wireOn(g, t, x.id, 1); expect(t.stress).toBeCloseTo(52.5);
  });
  it('ein Schnitt verzweigt und entfernt genau den Teilbaum', () => {
    const { g, t } = grown('ulme', 40); const s = t.segs.find((q) => q.g === 2)!, ids = A.subtree(t, s.id), n = t.segs.length, p = s.p;
    A.cut(g, t, s.id, false); expect(t.segs.length).toBe(n - ids.size); expect(t.segs.find((q) => q.id === p)!.buds).toBeGreaterThan(0);
    run(g, 8, () => { if (t.water < 40) A.waterFull(g, t); }); expect(t.segs.filter((q) => q.p === p).length).toBeGreaterThanOrEqual(2);
  });
  it('Draht: fixiert nach 5 Tagen, federt vorher zurück, narbt nach 9', () => {
    const make = () => { const r = grown('wacholder', 40); r.g.items.draht1 = 3; r.g.items.draht2 = 3; const s = r.t.segs.find((q) => q.g === 1)!; expect(A.wireOn(r.g, r.t, s.id, 2).ok).toBe(true); return { ...r, id: s.id, a: s.a }; };
    const keep = (r: ReturnType<typeof make>) => () => { if (r.t.water < 40) A.waterFull(r.g, r.t); };
    const at = (r: ReturnType<typeof make>) => r.t.segs.find((q) => q.id === r.id)!;
    const e = make(); expect(A.bend(e.g, e.t, e.id, 0.5).ok).toBe(true); const bent = at(e).a; expect(bent).not.toBe(e.a);
    run(e.g, 1, keep(e)); A.wireOff(e.g, e.t, e.id); expect(Math.abs(at(e).a - e.a)).toBeLessThan(Math.abs(bent - e.a) * 0.45);
    const f = make(); A.bend(f.g, f.t, f.id, 0.5); const fb = at(f).a; run(f.g, 5.5, keep(f)); A.wireOff(f.g, f.t, f.id); expect(at(f).a).toBeCloseTo(fb, 5); expect(at(f).scar).toBe(0); expect(f.g.flags.drahtGut).toBe(1);
    const h = make(); run(h.g, 14, keep(h)); expect(at(h).scar).toBeGreaterThan(0.2);
  });
  it('zu starkes Biegen bricht, zu dünner Draht hält nicht', () => {
    const { g, t } = grown('ginkgo', 45); g.items.draht1 = 5; g.items.draht2 = 5; const s = t.segs.find((q) => q.g === 1 && q.t < 6)!; s.t = 3.5;
    A.wireOn(g, t, s.id, 1); const a = s.a; expect(A.bend(g, t, s.id, 0.3).ok).toBe(false); expect(s.a).toBe(a); A.wireOff(g, t, s.id);
    A.wireOn(g, t, s.id, 2); expect(A.strain(t, s.id, 0.3)).toBeLessThan(1); expect(A.bend(g, t, s.id, 3).broke).toBe(true); expect(t.segs.some((q) => q.id === s.id)).toBe(false);
  });
  it('Umtopfen: Ruhe, Schale zurück ins Lager, zu viel Wurzelschnitt schadet', () => {
    const { g, t } = grown('ulme', 30); const mix = { akadama: 6, bims: 2, lava: 2 }; g.items = { ...g.items, akadama: 20, bims: 9, lava: 9 }; t.stress = 0; const anz = A.count(g, 'anzucht');
    expect(A.repot(g, t, 'tokoname', { ...mix, lava: 5 }, 0.2).ok).toBe(false);
    expect(A.repot(g, t, 'tokoname', mix, 0.2).ok).toBe(true); expect(t.pot).toBe('tokoname'); expect(A.count(g, 'anzucht')).toBe(anz + 1); expect(A.count(g, 'tokoname')).toBe(0); expect(t.restUntil).toBe(g.tick + 96);
    expect(A.fertAdvice(g, t)).toMatch(/umgetopft/); const u = grown('ulme', 30); u.g.items = { ...u.g.items, akadama: 20, bims: 9, lava: 9 }; A.repot(u.g, u.t, 'tokoname', mix, 0.6); expect(u.t.rootDamage).toBeGreaterThan(20);
  });
  it('tiefer Topf macht den Stamm schneller dick als eine flache Schale', () => {
    const a = grown('ficus', 60).t, b = grown('ficus', 60, 5, {}); const { g, t } = withTree('ficus'); t.pot = 'flach_grau'; run(g, 60, () => { if (t.water < 42) A.waterFull(g, t); if (t.phase > 1) t.fert = 40; });
    expect(a.segs[0]!.t).toBeGreaterThan(t.segs[0]!.t * 1.15); expect(b.t.segs[0]!.t).toBe(a.segs[0]!.t);
  });
  it('Kältephase: Ahorn keimt nur nach einem Tag Kälte', () => {
    const { g } = withTree('ficus'); g.seeds.ahorn = 1; expect(() => sowAll(g, 'ahorn')).toThrow(/Kältekiste/); A.prepEmpty(g); A.toColdbox(g, 'ahorn'); expect(() => sowAll(g, 'ahorn')).toThrow(/Kältekiste/); A.prepEmpty(g); run(g, 1); expect(sowAll(g, 'ahorn').species).toBe('ahorn');
  });
  it('Klicken bringt keine Erfahrung: Schnitte zählen nur alle 3 Tage', () => {
    const { g, t } = grown('ulme', 45); g.tasks = Object.fromEntries(TASKS.map((k) => [k.id, 1])); const x = g.xp; let n = 0;
    for (const s of t.segs.filter((q) => q.g >= 2 && q.tip).slice(0, 6)) if (A.cut(g, t, s.id, false).ok) n++;
    expect(n).toBeGreaterThan(3); expect(g.xp - x).toBeLessThanOrEqual(6);
  });
});
describe('Baum und Fortschritt', () => {
  it('Stamm verjüngt sich, zwei Seeds sehen verschieden aus', () => {
    for (const s of SPECIES_IDS) {
      const a = grown(s, 80, 3, { prune: true }).t, b = grown(s, 80, 4, { prune: true }).t, tr = a.segs.filter((q) => q.g === 0);
      for (let i = 1; i < tr.length; i++) expect(tr[i]!.t).toBeLessThanOrEqual(tr[i - 1]!.t);
      expect(tr[0]!.t).toBeGreaterThan(tr[tr.length - 1]!.t * 2.5); expect(a.segs.map((q) => q.a)).not.toEqual(b.segs.map((q) => q.a));
      expect(a.segs.length).toBeLessThanOrEqual(MAX_SEGS + 1);
    }
  });
  it('Formwertung nennt Stärke und Tipp, eine gedrahtete Kaskade fällt unter den Rand', () => {
    const { g, t } = grown('wacholder', 45); const f = scoreForm(t); expect(f.blooms).toBeGreaterThan(1); expect(f.good).toBeTruthy(); expect(f.tip).toBeTruthy(); expect(STYLE_IDS).toContain(f.nearest);
    play(g, t, 'kengai', 30); expect(Math.min(...[...layout(t).values()].map((n) => n.y))).toBeLessThan(-10);
  });
  it('Stufen und Plätze', () => {
    const { g } = withTree('ficus'); expect(slotsOf(g)).toBe(2); g.xp = levelXp(12); expect(levelOf(g.xp)).toBe(12); expect(slotsOf(g)).toBe(12);
    expect(ITEMS.filter((i) => i.kind === 'schale' && i.id !== 'becher' && i.id !== 'anzucht').length).toBeGreaterThanOrEqual(10);
  });
  it('Nur reife Bäume dürfen in die Ausstellung', () => {
    const { g, t } = grown('ulme', 30); expect(A.exhibit(g, t, 0).ok).toBe(false); t.phase = 4; expect(A.exhibit(g, t, 0).ok).toBe(true); expect(t.loc).toBe('tokonoma'); A.unexhibit(g, t.id); expect(t.loc).not.toBe('tokonoma');
  });
});
