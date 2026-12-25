import { describe, expect, it } from 'vitest';
import { GOOD_DAY, ITEM, ITEMS, REPOT, SHOP, SPECIES, SPECIES_IDS, STYLE_IDS, WATER, WIRE } from '../src/config/balance';
import { DEKO } from '../src/config/deko';
import * as A from '../src/sim/actions';
import { dayGaps, waterLoss } from '../src/sim/care';
import { backToStore, moveDeko, placePot, placeRoom, POT_DECO_MAX } from '../src/sim/deko';
import { newGame, step } from '../src/sim/game';
import * as L from '../src/sim/laden';
import { play } from '../src/sim/meister';
import { scoreForm } from '../src/sim/form';
import { parse, serialize } from '../src/sim/save';
import { SEASONS } from '../src/sim/time';
import type { Game } from '../src/sim/types';
import { grown, sowAll, withTree } from './helpers';
const run = (g: Game, d: number, each?: () => void) => { for (let i = 0; i < d * 48; i++) { each?.(); step(g); } };

describe('Topf vorbereiten', () => {
  it('führt Schritt für Schritt und nennt freundlich, was fehlt', () => {
    const g = newGame(0, 3); L.buySeed(g, 'ficus');
    expect(A.prepNet(g).msg).toMatch(/zuerst einen Topf/); expect(A.prepStep(g)).toBe('topf');
    expect(A.prepPot(g, 'anzucht').ok).toBe(true); expect(A.count(g, 'anzucht')).toBe(1); expect(A.prepSoil(g, 'akadama').msg).toMatch(/Netz/);
    expect(A.prepNet(g).ok).toBe(true); expect(A.prepSeed(g, 'ficus').msg).toMatch(/Es fehlt noch Erde/); expect(A.sow(g).msg).toMatch(/Es fehlt noch Erde/);
    for (let i = 0; i < A.FILL; i++) expect(A.prepSoil(g, 'akadama').ok).toBe(true);
    expect(A.prepSoil(g, 'bims').msg).toMatch(/Samen/); expect(A.prepSeed(g, 'ulme').msg).toMatch(/kein Samen/); expect(A.prepSeed(g, 'ficus').ok).toBe(true); expect(A.sow(g).msg).toMatch(/Deck den Samen/);
    expect(A.prepSoil(g, 'lava').ok).toBe(true); const r = A.sow(g); expect(r.ok).toBe(true); expect(r.tree!.soil).toEqual({ akadama: 9, bims: 0, lava: 1 }); expect(r.tree!.water).toBe(WATER.sown); expect(g.prep).toBeNull();
    const n = r.tree!; run(g, 2); expect(n.phase).toBe(0); A.waterFull(g, n); run(g, 1.5); expect(n.phase).toBe(1);
  });
  it('Leeren bringt alles zurück, der Topf bleibt über einen Neustart angefangen', () => {
    const g = newGame(0, 3); L.buySeed(g, 'ulme'); const vor = JSON.stringify([g.items, g.seeds]);
    A.prepPot(g, 'tokoname'); A.prepNet(g); for (let i = 0; i < A.FILL; i++) A.prepSoil(g, A.SOILS[i % 3]!); A.prepSeed(g, 'ulme');
    const h = parse(serialize(g), 0)!; expect(h.prep).toEqual(g.prep); expect(h.items).toEqual(g.items); A.prepEmpty(h); expect(JSON.stringify([h.items, h.seeds])).toBe(vor);
  });
  it('der Startvorrat reicht sicher für zwei Töpfe', () => {
    const g = newGame(0, 4); L.buySeed(g, 'ficus'); L.buySeed(g, 'ulme'); sowAll(g, 'ficus'); sowAll(g, 'ulme'); expect(g.trees.length).toBe(2); expect(g.mon).toBe(newGame(0, 4).mon);
  });
  it('die Mischung ändert, wie schnell die Erde trocknet', () => {
    const { t } = withTree('ficus'); t.soil = { akadama: 10, bims: 0, lava: 0 }; const a = waterLoss(t, 0); t.soil = { akadama: 0, bims: 0, lava: 10 }; expect(waterLoss(t, 0)).toBeGreaterThan(a * 1.3);
  });
});
describe('Laden', () => {
  it('beginnt ohne Samen, je Startart genau ein Geschenk, auch nach Neustart', () => {
    let g = newGame(0, 5); expect(Object.keys(g.seeds)).toEqual([]);
    for (const s of ['ficus', 'ulme'] as const) { const mon = g.mon; expect(L.buySeed(g, s).ok).toBe(true); expect(g.mon).toBe(mon); expect(g.seeds[s]).toBe(1); g = parse(serialize(g), 0)!; expect(L.giftLeft(g, s)).toBe(false); L.buySeed(g, s); expect(g.mon).toBe(mon - SPECIES[s].price); expect(g.seeds[s]).toBe(2); g.mon = mon; }
    g.mon = 3; expect(L.buySeed(g, 'ficus').ok).toBe(false);
  });
  it('Bestand sinkt beim Kauf und füllt sich nach der angezeigten Zeit', () => {
    const g = newGame(0, 5); g.mon = 500; const n = L.stockOf(g, 'akadama'), a = A.count(g, 'akadama'); expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) expect(L.buy(g, 'akadama').ok).toBe(true); expect(A.count(g, 'akadama')).toBe(a + n * ITEM.akadama!.pack!); expect(L.stockOf(g, 'akadama')).toBe(0); expect(L.buy(g, 'akadama').ok).toBe(false);
    const h = parse(serialize(g), 0)!; expect(L.stockOf(h, 'akadama')).toBe(0);
    const wait = L.nextTurn(g); for (let i = 0; i < wait - 1; i++) step(g); expect(L.stockOf(g, 'akadama')).toBe(0); step(g); expect(L.stockOf(g, 'akadama')).toBe(n);
  });
  it('Ersatzsamen gibt es nur ohne Baum, Samen und Geld', () => {
    const g = newGame(0, 6); g.mon = 0; expect(L.needsHelp(g)).toBe(false); g.gifts = { ficus: 1, ulme: 1 }; expect(L.needsHelp(g)).toBe(true);
    g.mon = 8; expect(L.needsHelp(g)).toBe(false); g.mon = 0; g.items = { schere: 1 }; expect(L.help(g).ok).toBe(true); expect(L.needsHelp(g)).toBe(false); expect(L.help(g).ok).toBe(false);
    sowAll(g, 'ulme', 'becher', Array<A.Soil>(REPOT.soilParts).fill('akadama')); expect(L.needsHelp(g)).toBe(false); g.trees[0]!.dead = true; expect(L.needsHelp(g)).toBe(true);
  });
  it('jede Ware kommt regelmäßig wieder', () => {
    const g = newGame(0, 7); g.xp = 1e5; for (const i of ITEMS.filter((x) => x.price > 0)) { let last = 0, gap = 0; for (let k = 1; k <= 40; k++) if (L.shopOffer(g, k).items.some((x) => x.id === i.id)) { gap = Math.max(gap, k - last); last = k; } expect(gap, i.id).toBeLessThanOrEqual(8); expect(L.backIn(g, i.id)).toBeLessThan(40 * SHOP.turnDays * 48); }
    for (const d of DEKO.filter((x) => x.season)) for (let k = 0; k < 8; k++) expect(L.shopOffer(g, k).items.some((x) => x.id === d.id)).toBe(SEASONS[k % 4] === d.season);
  });
});
describe('Deko', () => {
  it('mindestens 60 verschiedene Teile, jede Gruppe und jede Jahreszeit ist dabei', () => {
    expect(DEKO.length).toBeGreaterThanOrEqual(60); expect(new Set(DEKO.map((d) => d.id)).size).toBe(DEKO.length);
    for (const z of L.ZONES) expect(DEKO.filter((d) => d.zone === z).length).toBeGreaterThanOrEqual(12); for (const s of SEASONS) expect(DEKO.filter((d) => d.season === s).length).toBeGreaterThanOrEqual(3);
  });
  it('platzieren, verschieben, spiegeln, neu starten, zurücklegen', () => {
    const { g, t } = withTree('ficus'); g.items.laterne = 1; g.items.frosch = 1;
    const d = placeRoom(g, 'laterne', 'garten', 0.4, 0.6); if (typeof d === 'string') throw new Error(d); expect(g.items.laterne).toBe(0); moveDeko(d, 0.7, 2); d.flip = true; expect(d.y).toBe(1);
    const p = placePot(g, t, 'frosch', -0.5, 0.2); if (typeof p === 'string') throw new Error(p); const h = parse(serialize(g), 0)!; expect(h.deko).toEqual(g.deko); expect(h.trees[0]!.deko).toEqual(t.deko);
    expect(backToStore(h, d.n)).toBe('laterne'); expect(backToStore(h, p.n, h.trees[0]!)).toBe('frosch'); expect([h.items.laterne, h.items.frosch, h.deko.length]).toEqual([1, 1, 0]);
    expect(placeRoom(g, 'frosch', 'haus', 0, 0)).toMatch(/anderen Ort/); g.items.moos = 20; for (let i = 0; i < 20; i++) placePot(g, t, 'moos', 0, 0); expect(t.deko.length).toBe(POT_DECO_MAX);
  });
  it('bringt keinen Vorteil bei der Pflege', () => {
    const a = withTree('ulme', 5), b = withTree('ulme', 5); for (const d of DEKO.filter((x) => x.zone === 'baum').slice(0, 7)) { b.g.items[d.id] = 1; placePot(b.g, b.t, d.id, 0, 0); } for (const d of DEKO.filter((x) => x.zone === 'garten').slice(0, 7)) { b.g.items[d.id] = 1; placeRoom(b.g, d.id, 'garten', 0, 0); }
    for (const x of [a, b]) run(x.g, 40, () => { if (x.t.water < 42) A.waterFull(x.g, x.t); }); expect([b.t.ripe, b.t.health, b.t.water, b.g.mon, b.g.xp]).toEqual([a.t.ripe, a.t.health, a.t.water, a.g.mon, a.g.xp]); expect(b.t.segs).toEqual(a.t.segs);
  });
  it('in der ersten Woche sind ein paar Teile drin, nach drei Monaten bleiben Ziele', () => {
    const { g, t } = withTree('ulme', 5); g.gifts = { ficus: 1, ulme: 1 }; g.mon = newGame(0, 1).mon; let first = 0, all = 0;
    for (let d = 0; d < 90; d++) { play(g, t, 'moyogi', 1); for (const i of L.shopOffer(g).items.filter((x) => x.kind === 'deko').sort((a, b) => a.price - b.price)) if (g.mon - i.price >= 10 && L.buy(g, i.id).ok) { all++; if (d < 7) first++; } }
    expect(first).toBeGreaterThanOrEqual(2); expect(all).toBeLessThan(DEKO.length * 0.75); expect(DEKO.filter((x) => !g.items[x.id]).length).toBeGreaterThan(15);
  });
});
describe('Gute Tage', () => {
  it('zählen genau nach der Regel und bringen Erfahrung und Mon', () => {
    const { g, t } = grown('ulme', 10); while (g.tick % 48) step(g); A.waterFull(g, t); t.water = 80; const n = t.goodDays, x = g.xp, m = g.mon; run(g, 1); expect(t.goodDays).toBe(n + 1); expect(g.xp - x).toBeGreaterThanOrEqual(GOOD_DAY.xp); expect(g.mon - m).toBeGreaterThanOrEqual(GOOD_DAY.mon);
    t.water = 25; run(g, 1); expect(t.goodDays).toBe(n + 1); expect(t.lastDay).toMatch(/trocken/); t.water = 80; t.today = { ...t.today, low: 80 }; t.stress = 75; step(g); expect(dayGaps(t.today)).toContain('Er hatte zu viel Stress.');
  });
});
describe('Drahten', () => {
  it('grün, gelb, rot: gebrochen wird nur, wer über Rot hinaus biegt', () => {
    expect([0.3, WIRE.calm, WIRE.danger, 1].map(A.tension)).toEqual(['gut', 'warnung', 'gefahr', 'bruch']);
    const { g, t } = grown('ulme', 40); g.items.draht2 = 3; const s = t.segs.find((q) => q.g === 1 && q.t < 6)!; A.wireOn(g, t, s.id, 2); let d = 0; while (A.strain(t, s.id, d + 0.02) < 0.98) d += 0.02;
    expect(A.tension(A.strain(t, s.id, d))).toBe('gefahr'); expect(A.bend(g, t, s.id, d).broke).toBeUndefined(); expect(t.segs.includes(s)).toBe(true); expect(A.bend(g, t, s.id, 0.3).broke).toBe(true);
  });
});
describe('Stile', () => {
  const FIT = { chokkan: ['wacholder', 'kiefer'], moyogi: ['ulme', 'ahorn'], shakan: ['ficus', 'wacholder'], hokidachi: ['ulme', 'ginkgo'], fukinagashi: ['wacholder', 'kiefer'], kengai: ['wacholder', 'ficus'] } as const;
  for (const st of STYLE_IDS) for (const sp of FIT[st]) it(`${st} mit ${sp}: vom Samen an nur mit Spieler-Aktionen, mindestens 4 Blüten`, () => {
    const { g, t } = withTree(sp, 8); play(g, t, st, 82); const f = scoreForm(t); expect(f.blooms).toBeGreaterThanOrEqual(4); expect(f.nearest).toBe(st);
    for (const o of STYLE_IDS) if (o !== st) expect(scoreForm(t, o).blooms, o).toBeLessThanOrEqual(f.blooms - 1);
  }, 60000);
  it('ein nur gegossener Baum bekommt für keinen Stil viele Blüten', () => {
    for (const sp of SPECIES_IDS) { const { g, t } = withTree(sp, 8); run(g, 82, () => { if (t.water < 40) A.waterFull(g, t); }); for (const o of STYLE_IDS) expect(scoreForm(t, o).blooms, `${sp} ${o}`).toBeLessThanOrEqual(3); }
  }, 60000);
});
