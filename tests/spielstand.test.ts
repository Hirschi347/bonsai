import { describe, expect, it } from 'vitest';
import { advance, SAVE_VERSION } from '../src/sim/game';
import { loadBest, parse, serialize } from '../src/sim/save';
import { DAY, grown } from './helpers';
describe('Spielstand', () => {
  it('überlebt Speichern und Laden unverändert und läuft gleich weiter', () => {
    const { g } = grown('ahorn', 35); g.lastReal = 0; const h = parse(serialize(g), 0)!; expect(h).toEqual(g); advance(g, 10 * DAY); advance(h, 10 * DAY); expect(h).toEqual(g);
  });
  it('beschädigte Datei: Backup, sonst neues Spiel', () => {
    const { g } = grown('ulme', 10), ok = serialize(g);
    expect(loadBest([ok.slice(0, 500), ok], 0, 1).from).toBe(1);
    for (const bad of ['', '{', 'null', '[]', '{"trees":5}', '{"trees":[],"tick":"x"}', '\u0000']) { const r = loadBest([bad, null], 7, 1); expect(r.from).toBe(-1); expect(r.game.items.kanne).toBe(1); }
  });
  it('kaputte Teile im Stand werden repariert', () => {
    const { g } = grown('ulme', 30), r = JSON.parse(serialize(g)); r.trees[0].water = 'nass'; r.trees[0].pot = 'gibtsnicht'; r.trees[0].segs[3].p = 9999; r.items = null; r.settings = 4; r.trees.push({ species: 'palme' }, 5);
    const h = parse(JSON.stringify(r), 0)!; expect(h.trees.length).toBe(1); expect(h.trees[0]!.water).toBe(60); expect(h.trees[0]!.pot).toBe('anzucht'); expect(() => advance(h, 5 * DAY)).not.toThrow();
  });
  it('alte Versionen werden angehoben, neuere nicht überschrieben', () => {
    const { g } = grown('ficus', 10);
    const v1 = JSON.parse(serialize(g)); v1.version = 1; delete v1.coldbox; delete v1.trees[0].pot; delete v1.trees[0].soil; delete v1.garden; v1.exhibit = { tree: null, scroll: null };
    const h = parse(JSON.stringify(v1), 0)!; expect(h.version).toBe(SAVE_VERSION); expect(h.coldbox).toEqual([]); expect(h.exhibit.slots).toEqual([null, null, null]); expect(h.trees[0]!.pot).toBe('anzucht'); advance(h, 3 * DAY); expect(h.trees[0]!.ripe).toBeGreaterThan(0);
    expect(parse(JSON.stringify({ ...v1, version: 99 }), 0)).toBeNull();
  });
});
