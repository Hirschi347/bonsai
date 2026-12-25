import { describe, expect, it } from 'vitest';
import { SPECIES_IDS } from '../src/config/balance';
import { forecastWater, waterLoss } from '../src/sim/care';
import { advance, newGame, step } from '../src/sim/game';
import { hash } from '../src/sim/rng';
import { seasonOf } from '../src/sim/time';
import { DAY, grown, sowAll, withTree } from './helpers';

describe('Zeit', () => {
  it('90 Tage am Stück und in 1000 Stücken ergeben denselben Zustand', () => {
    const make = () => { const { g } = grown('ulme', 30, 9); g.lastReal = 0; g.items.duenger = 5; g.seeds.ficus = 1; g.items = { ...g.items, anzucht: 1, netz: 1, akadama: 20, bims: 9, lava: 9 }; sowAll(g, 'ficus'); return g; };
    const a = make(), b = make();
    advance(a, 90 * DAY);
    let now = 0;
    for (let i = 1; i <= 1000; i++) { now = i === 1000 ? 90 * DAY : Math.max(now, Math.round(((i - 0.5 + hash(i) * 0.4) / 1000) * 90 * DAY)); advance(b, now); }
    expect(b).toEqual(a);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
  it('gilt auch im Wachstum mit allen Arten und im Urlaub', () => {
    for (const s of SPECIES_IDS) {
      const x = grown(s, 26, 3).g; x.lastReal = 0; const y = structuredClone(x);
      advance(x, 9 * DAY); for (let i = 1; i <= 77; i++) advance(y, Math.round((9 * DAY * i) / 77));
      expect(y).toEqual(x);
    }
  });
  it('Uhr zurückgestellt: keine Zeit vergeht, danach läuft es normal weiter', () => {
    const { g } = withTree('ficus'); advance(g, 2 * DAY);
    const w = g.trees[0]!.water, tick = g.tick;
    expect(advance(g, DAY)).toBe(0); expect(g.trees[0]!.water).toBe(w); expect(g.tick).toBe(tick);
    advance(g, 2 * DAY); expect(g.tick).toBe(tick + 48);
    expect(advance(g, NaN)).toBe(0);
  });
  it('Uhr 400 Tage zurück und wieder vor: niemand war weg, der Baum lebt', () => {
    const { g } = withTree('ulme'), T = 1000 * DAY; g.lastReal = T; const tick = g.tick;
    expect(advance(g, T - 400 * DAY)).toBe(0); expect(advance(g, T - 399.5 * DAY)).toBe(24); expect(advance(g, T + DAY / 2)).toBe(24);
    expect(g.tick).toBe(tick + 48); expect(g.trees[0]!.dead).toBe(false); expect(g.peak).toBe(0); expect(advance(g, T + 3 * DAY)).toBe(120);
  });
  it('ein Jahr hat 14 Tage mit vier Jahreszeiten', () => {
    expect([0, 3.5, 7, 10.5, 14].map((d) => seasonOf(d * 48))).toEqual(['fruehling', 'sommer', 'herbst', 'winter', 'fruehling']);
  });
  it('Wasser reicht etwa 2, 3 und 5 Tage', () => {
    const { g, t } = withTree('ulme'); t.pot = 'tokoname'; t.water = 80; t.phase = 3;
    const span = (d: number) => forecastWater(t, d * 48) / 48;
    expect(span(0)).toBeGreaterThan(2.2); expect(span(0)).toBeLessThan(3.6);
    expect(span(3.5)).toBeGreaterThan(1.5); expect(span(3.5)).toBeLessThan(2.4);
    expect(span(10.5)).toBeGreaterThan(3); expect(span(10.5)).toBeLessThan(6);
    t.pot = 'anzucht'; const deep = forecastWater(t, g.tick); t.pot = 'flach_grau'; expect(forecastWater(t, g.tick)).toBeLessThan(deep);
    expect(waterLoss(t, 0)).toBeGreaterThan(0);
  });
  it('die Prognose stimmt auf den Tick mit der Simulation überein', () => {
    const { g, t } = withTree('ficus'); t.water = 80;
    const n = forecastWater(t, g.tick + 1); let k = 0;
    while (t.water > 35) { step(g); k++; }
    expect(Math.abs(k - n)).toBeLessThanOrEqual(1);
  });
  it('unmögliche Zeitsprünge werden ignoriert', () => { const g = newGame(0, 1); advance(g, 5000 * DAY); expect(g.tick).toBe(0); advance(g, 5001 * DAY); expect(g.tick).toBe(48); });
});
