import { describe, expect, it } from 'vitest';
import { geometry, pickSeg } from '../src/render/tree';
import { grown } from './helpers';
import { cut } from '../src/sim/actions';
import { scoreForm } from '../src/sim/form';
import { formOf } from '../src/ui/panels';
describe('Mit der Maus treffen', () => {
  it('jeder sichtbare Ast lässt sich direkt am Stamm abschneiden', () => {
    for (const seed of [3, 9]) { const { t } = grown('ulme', 90, seed); const roots = t.segs.filter((s) => s.g === 1 && t.segs.find((p) => p.id === s.p)?.g === 0); let n = 0;
      for (const s of roots) { const kids = t.segs.filter((x) => x.p === s.id && x.g === 1); if (!kids.length) continue; n++; let hit = false; const r0 = t.rot; for (let r = 0; r < 16 && !hit; r++) { t.rot = r0 + (r * Math.PI) / 8; const p = geometry(t).pos.get(s.id)!; for (let y = -24; y <= 24 && !hit; y++) for (let x = -24; x <= 24 && !hit; x++) hit = pickSeg(t, p.x + x, p.y + y, 1)?.id === s.id; } t.rot = r0; expect(hit, `Ast ${s.id}`).toBe(true); } expect(n).toBeGreaterThan(4); }
  });
});
describe('Wilde Triebe', () => {
  it('jeder Trieb, der aus dem Stamm herausschaut, lässt sich einzeln treffen', () => {
    let n = 0; const miss: number[] = [];
    for (const sp of ['ulme', 'wacholder'] as const) { const { t } = grown(sp, 90, 7); for (const s of t.segs.filter((x) => x.g > 1 && x.l > 4)) { let hit = false; const r0 = t.rot; for (let r = 0; r < 16 && !hit; r++) { t.rot = r0 + (r * Math.PI) / 8; const p = geometry(t).pos.get(s.id)!; for (const f of [0.5, 0.75, 1]) if (pickSeg(t, p.x0 + (p.x - p.x0) * f, p.y0 + (p.y - p.y0) * f, 1)?.id === s.id) hit = true; } t.rot = r0; n++; if (!hit) miss.push(s.id); } }
    expect(n).toBeGreaterThan(30); expect(miss.length / n).toBeLessThan(0.1);
  });
});
describe('Altes Holz', () => {
  it('ein am dicken Stamm entfernter Ast treibt dort nicht sofort nach, am jungen Stamm schon', () => {
    const buds = (days: number) => { const { g, t } = grown('ulme', days, 5), s = t.segs.find((x) => x.g === 1 && t.segs.find((p) => p.id === x.p)?.g === 0 && (days < 30 || t.segs.find((p) => p.id === x.p)!.t > 7))!, p = t.segs.find((x) => x.id === s.p)!; expect(cut(g, t, s.id, true).ok).toBe(true); return p.buds; };
    expect(buds(90)).toBe(0); expect(buds(25)).toBeGreaterThan(0);
  });
});
describe('Gekappter alter Stamm', () => {
  it('bekommt wieder eine Spitze, auch wenn der Ast am Stumpf gleich mit wegkommt', () => {
    const { g, t } = grown('ulme', 90, 5), by = (id: number) => t.segs.find((x) => x.id === id), top = t.segs.filter((x) => x.g === 0 && (by(x.p)?.t ?? 0) > 6.5 && t.segs.some((k) => k.g === 1 && k.p === x.p)).at(-1)!, stumpf = by(top.p)!; expect(cut(g, t, top.id, true).ok).toBe(true); const n = stumpf.buds; expect(n).toBeGreaterThan(0);
    const ast = t.segs.find((x) => x.g === 1 && x.p === stumpf.id)!; expect(cut(g, t, ast.id, true).ok).toBe(true); expect(stumpf.buds).toBe(n);
  });
});
describe('Draht am äußeren Stück', () => {
  it('beim Biegen springt die Auswahl nie auf ein Stück ohne Draht', () => {
    const { t } = grown('ulme', 90, 7); let n = 0; for (const s of t.segs.filter((x) => x.g === 1 && t.segs.find((p) => p.id === x.p)?.g === 1)) { s.w = { g: 3, age: 0, set: 0 } as never; for (let r = 0; r < 16; r++) { t.rot = (r * Math.PI) / 8; const p = geometry(t).pos.get(s.id)!, x = (p.x + p.x0) / 2, y = (p.y + p.y0) / 2, eng = pickSeg(t, x, y, 1, 10, (q) => q.g <= 1, true), frei = pickSeg(t, x, y, 1, 10, (q) => q.g <= 1); if (frei?.id === s.id) expect(eng?.id).toBe(s.id); if (eng?.id === s.id && frei?.id !== s.id) n++; } s.w = null as never; }
    expect(n).toBeGreaterThan(0);
  });
});
describe('Vorderseite', () => {
  it('steht der Baum verdreht da, rät der Tipp zum Drehen, und danach stimmt die Bewertung wieder', () => {
    const { t } = grown('ulme', 90, 5); t.style = 'moyogi';
    // Ein Stamm mit S-Kurve in einer Ebene: von vorn geschwungen, von der Seite gerade
    const trunk = t.segs.filter((x) => x.g === 0), n = trunk.length; trunk.forEach((x, i) => { x.y = 0; x.a = i === 0 ? -0.35 : i === Math.floor(n * 0.25) ? 0.8 : i === Math.floor(n * 0.6) ? -0.7 : 0; });
    const all = Array.from({ length: 16 }, (_, i) => scoreForm({ ...t, rot: (i * Math.PI) / 8 }).blooms), max = Math.max(...all), low = all.indexOf(Math.min(...all));
    if (max < all[low]! + 1) throw new Error('Testbaum sieht von allen Seiten gleich aus');
    t.rot = (low * Math.PI) / 8; const m = /Dreh ihn (\d+)-mal nach (rechts|links)/.exec(formOf(t).tip); expect(m).not.toBeNull();
    t.rot += (Number(m![1]) * (m![2] === 'rechts' ? 1 : -1) * Math.PI) / 8; expect(formOf(t).blooms).toBe(max);
  });
});
