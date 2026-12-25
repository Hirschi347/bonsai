import { describe, expect, it } from 'vitest';
import { ITEM, STYLE_IDS, type StyleId } from '../src/config/balance';
import { stateLines } from '../src/content/haendler';
import * as A from '../src/sim/actions';
import { measure, scoreForm, styleTip } from '../src/sim/form';
import { newGame, step } from '../src/sim/game';
import { layout } from '../src/sim/growth';
import * as L from '../src/sim/laden';
import { play } from '../src/sim/meister';
import { checkTasks, levelOf } from '../src/sim/progress';
import { seasonOf } from '../src/sim/time';
import { parse, serialize } from '../src/sim/save';
import type { Game } from '../src/sim/types';
import { formOf, needs } from '../src/ui/panels';
import { grown, sowAll, withTree } from './helpers';
/* Fehler aus der kritischen Prüfung vom 25.12.2026. Jeder Test wäre vorher durchgefallen. */
const SCHOEN = 'So ist er schön. Lass ihn in Ruhe wachsen.';
describe('Tipps', () => {
  for (const [st, sp] of [['shakan', 'wacholder'], ['shakan', 'ulme'], ['moyogi', 'ulme'], ['hokidachi', 'ginkgo'], ['fukinagashi', 'wacholder'], ['kengai', 'wacholder'], ['chokkan', 'ulme']] as const) it(`${st} mit ${sp}: nennt nur Schwächen, die es gibt`, () => {
    const { g, t } = withTree(sp, 8); let schoen = 0, fuenf = 0;
    for (let d = 0; d < 84; d += 2) {
      play(g, t, st, 2); if (t.phase < 2 || t.segs.length < 12) continue; const f = scoreForm(t), m = measure(t), all = m.left + m.right || 1, less = Math.min(m.left, m.right) / all;
      if (f.blooms === 5) fuenf++; if (f.tip === SCHOEN) { schoen++; expect(f.blooms).toBeGreaterThanOrEqual(4); }
      if (f.parts.Stil! >= 0.95) expect(f.tip).not.toBe(styleTip(st, m));
      if (st === 'shakan' && /Draht vorsichtig einen Ast/.test(f.tip)) { expect(less).toBeLessThan(0.13); expect(f.tip).toContain(`einen Ast nach ${m.left < m.right ? 'links' : 'rechts'}`); }
      if (st === 'fukinagashi' || st === 'kengai') expect(f.tip).not.toMatch(/schwerer|oberen Äste/);
      if (/oberen Äste/.test(f.tip)) expect(m.branches.length).toBeGreaterThanOrEqual(5);
    }
    expect(fuenf).toBeGreaterThan(0); expect(schoen).toBeGreaterThan(0);
  }, 60000);
  it('Kaskade: Dreht sich nur die Spitze hoch, stürzt die Wertung nicht ab, und der Tipp nennt die Spitze', () => {
    const { g, t } = withTree('wacholder', 8); play(g, t, 'kengai', 70); const a = scoreForm(t); expect(a.nearest).toBe('kengai');
    const m0 = measure(t), n = t.segs.filter((s) => s.g === 0), end = n[n.length - 1]!;
    // Am Ende wächst ein Stück wieder nach oben, so wie es im Spiel nach ein paar Tagen ohne Draht geschieht.
    const pos = layout(t, 0).get(end.id)!; end.tip = false; t.segs.push({ ...structuredClone(end), id: t.nextId++, p: end.id, a: -pos.a, l: 22, t: end.t * 0.8, tip: true });
    const m1 = measure(t), b = scoreForm(t); expect(m1.tipY).toBeGreaterThan(m0.tipY + 12); expect(m1.lowY).toBeLessThanOrEqual(m0.lowY + 0.01); expect(b.blooms).toBeGreaterThanOrEqual(a.blooms - 1.5); expect(b.nearest).toBe('kengai');
    expect(styleTip('kengai', { ...m1, lowY: -10, tipY: 6 })).toMatch(/Spitze wächst wieder nach oben. Kürze sie/); expect(styleTip('kengai', { ...m1, lowY: 20, tipY: 20 })).toMatch(/nach unten/);
  }, 30000);
  it('die Anzeige merkt auch seitliches Drehen', () => {
    const { t } = grown('wacholder', 45); const f = formOf(t); expect(formOf(t)).toBe(f); t.segs.find((s) => s.g === 1)!.y += 0.4; expect(formOf(t)).not.toBe(f);
  });
  it('für jeden Stil gibt es zu jeder Lage einen Satz', () => { const m = measure(grown('ulme', 40).t); for (const s of STYLE_IDS as StyleId[]) for (const lean of [-70, -30, 0, 30, 70]) for (const dev of [0, 0.1, 0.4]) expect(styleTip(s, { ...m, lean, dev })).toMatch(/\.$/); });
});
describe('Sackgassen', () => {
  const leer = (): Game => { const g = newGame(0, 3); g.gifts = { ficus: 1, ulme: 1 }; g.mon = 0; g.items = { schere: 1, kanne: 1 }; return g; };
  it('Samen da, aber weder Netz noch Erde noch Topf noch Geld: der Händler hilft, danach lässt sich säen', () => {
    const g = leer(); g.seeds.ulme = 1; expect(L.needsSoil(g)).toBe(true); expect(L.help(g).ok).toBe(true); expect(L.needsSoil(g)).toBe(false); expect(L.help(g).ok).toBe(false);
    expect(sowAll(g, 'ulme', 'anzucht', Array(10).fill('akadama')).species).toBe('ulme');
  });
  it('nur das Netz fehlt', () => { const g = leer(); g.seeds.ulme = 1; Object.assign(g.items, { akadama: 20, anzucht: 1, netz: 0 }); expect(L.help(g).ok).toBe(true); expect(g.items.netz).toBe(1); expect(g.items.akadama).toBe(20); });
  it('wer es sich leisten kann, bekommt nichts geschenkt', () => { const g = leer(); g.seeds.ulme = 1; g.mon = 500; expect(L.help(g).ok).toBe(false); expect(ITEM.netz!.price).toBeGreaterThan(0); });
});
describe('Verschiedenes', () => {
  it('ein Baum, der in der Tokonoma stirbt, steht danach wieder an seinem Platz', () => {
    const { g, t } = grown('ulme', 70); t.phase = 4; expect(A.exhibit(g, t, 0).ok).toBe(true); for (let i = 0; i < 48 * 40 && !t.dead; i++) step(g); expect(t.dead).toBe(true); expect(t.loc).toBe(t.homeLoc); expect(g.exhibit.slots).not.toContain(t.id);
  });
  it('vertrocknet: vom Dünger wird abgeraten', () => { const { g, t } = grown('ulme', 40); t.water = 0; t.fert = 0; expect(A.fertAdvice(g, t)).toMatch(/kranker Baum/); });
  it('kaputte Mengen aus fremden Dateien fallen weg', () => { const g = newGame(0, 1), r = JSON.parse(serialize(g)) as { items: Record<string, unknown> }; r.items.draht1 = '<b>x</b>'; r.items.bims = -4; r.items.lava = 7; const n = parse(JSON.stringify(r), 0)!; expect(n.items.draht1).toBeUndefined(); expect(n.items.bims).toBeUndefined(); expect(n.items.lava).toBe(7); });
  it('Meldungen stehen im richtigen Fall', () => { const { g, t } = grown('ulme', 40); t.name = 'Chinesische Ulme'; t.pest = { kind: 'blattlaus', n: 20 }; t.wetTicks = 30; const s = stateLines(g).map((x) => x.text).join(' '); expect(s).not.toMatch(/(Auf|Bei|An|an) Chinesische/); });
});
describe('Durchspielen', () => {
  it('jede neue Stufe wird genau einmal gemeldet, mit neuen Samen', () => {
    const { g, t } = withTree('ulme'); play(g, t, 'moyogi', 40); const l = g.news.map((n) => n.text).filter((x) => /^Stufe \d+ erreicht/.test(x)); expect(levelOf(g.xp)).toBeGreaterThan(3);
    expect(new Set(l).size).toBe(l.length); expect(l.length).toBeGreaterThan(1); expect(g.flags.stufe).toBe(levelOf(g.xp));
  });
  it('ein alter Spielstand meldet nicht rückwirkend', () => { const g = newGame(0, 1); g.xp = 900; delete g.flags.stufe; checkTasks(g); expect(g.news).toEqual([]); g.xp = 1e4; checkTasks(g); expect(g.news.length).toBe(1); });
  it('die Kältekiste meldet sich nach einem Tag', () => { const g = newGame(0, 1); g.seeds.ahorn = 1; expect(A.toColdbox(g, 'ahorn').ok).toBe(true); for (let i = 0; i < 100; i++) step(g); expect(g.news.filter((n) => n.text.startsWith('Kältekiste')).length).toBe(1); });
  it('zu dicker Stamm: kein Tipp, der Biegen am Stamm verlangt', () => {
    const { g, t } = withTree('ulme', 8); play(g, t, 'chokkan', 80); t.style = 'shakan'; for (const s of t.segs) if (s.g === 0) s.t = 30; expect(scoreForm(t).tip).toMatch(/zum Biegen zu dick.*Chokkan/); 
  }, 30000);
  it('Umtopfen im Spätsommer: der Ficus wird nicht nach draußen geschickt', () => {
    const { g, t } = grown('ficus', 20); while (seasonOf(g.tick) !== 'winter') step(g); t.water = 60; const r = A.repot(g, t, t.pot, { akadama: 5, bims: 3, lava: 2 }, 0.2); expect(r.ok, r.msg).toBe(true); expect(r.msg).toMatch(/am Fenster/);
  });
  it('geschwächt nach langer Abwesenheit: das Zeichen am Baum sagt es', () => { const { g, t } = grown('ulme', 40); t.health = 15; t.water = 80; t.critical = false; expect(needs(g, t)?.text).toMatch(/geschwächt/); t.water = 0; expect(needs(g, t)?.text).toMatch(/dringend/); });
});
