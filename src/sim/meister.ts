import { FERT, ITEM, SPECIES, WIRE, type Loc, type SoilMix, type StyleId } from '../config/balance';
import * as A from './actions';
import { bestLoc, potAge, repotDue } from './care';
import { measure } from './form';
import { step } from './game';
import { childrenMap, layout } from './growth';
import * as Shop from './laden';
import { seasonOf, ticks } from './time';
import type { Game, Seg, Tree } from './types';

/**
 * Ein geduldiger Spieler für die Prüfung der Stile. Er entscheidet nur, was als Nächstes zu tun ist.
 * Ausgeführt wird das über dieselben Aktionen wie im Spiel, im Browser-Test sogar mit der echten Maus.
 */
export type Move =
  | { do: 'giessen' } | { do: 'duengen' } | { do: 'wischen' } | { do: 'paste' } | { do: 'platz'; loc: Exclude<Loc, 'tokonoma'> } | { do: 'stil'; style: StyleId }
  | { do: 'kaufen'; id: string } | { do: 'umtopfen'; pot: string; mix: SoilMix; cut: number }
  | { do: 'schneiden'; seg: number } | { do: 'draht'; seg: number; gauge: 1 | 2 | 3 } | { do: 'biegen'; seg: number; d: number; turn: number } | { do: 'drahtab'; seg: number };

const SAFE = WIRE.calm - 0.04;
const gaugeFor = (s: Seg): 1 | 2 | 3 => (s.t <= WIRE.holds[1]! ? 1 : s.t <= WIRE.holds[2]! ? 2 : 3);
const trunkSide = (t: Tree) => (t.seed & 1 ? 1 : -1);
/** Gewünschter Winkel eines Stammstücks gegen die Senkrechte. at ist die Lage am Stamm, 0 bis 1. */
function want(style: StyleId, i: number, at: number, side: number): number {
  switch (style) {
    case 'chokkan': case 'hokidachi': return 0;
    case 'moyogi': return side * (at < 0.3 ? 0.42 : at < 0.68 ? -0.48 : 0.34);
    case 'shakan': return side * 0.56;
    case 'fukinagashi': return side * 0.62;
    case 'kengai': return side * Math.min(2.6, i === 0 ? 0.3 : 0.7 + i * 0.72);
  }
}
/** Kauft fehlendes Material im Laden, wenn es da ist und das Geld reicht. */
function need(g: Game, id: string): Move | null { return Shop.shopOffer(g).items.some((i) => i.id === id) && Shop.stockOf(g, id) > 0 && g.mon >= ITEM[id]!.price ? { do: 'kaufen', id } : null; }

/** `skip`: Teile, die heute nicht zu treffen waren. Dann ist eben ein anderer Trieb dran. */
export function nextMove(g: Game, t: Tree, style: StyleId, skip: number[] = []): Move | null {
  if (t.dead) return null;
  if (t.water < 42) return { do: 'giessen' };
  if (t.pest) return { do: 'wischen' };
  const loc = bestLoc(t, seasonOf(g.tick)) as Exclude<Loc, 'tokonoma'>; if (t.loc !== 'tokonoma' && t.loc !== loc && t.restUntil < g.tick) return { do: 'platz', loc };
  if (t.fert < FERT.low + 4 && !A.fertAdvice(g, t)) { if (g.items.duenger) return { do: 'duengen' }; const b = need(g, 'duenger'); if (b) return b; }
  if (t.phase < 2) return null;
  if (t.style !== style) return { do: 'stil', style };
  // Fertiger Draht kommt sofort ab, bevor er einwächst.
  const done = A.wiredRoots(t).find((s) => A.chain(t, s.id).filter((x) => x.w).every((x) => x.w!.set >= 1) || s.w!.age > WIRE.warnDays); if (done) return { do: 'drahtab', seg: done.id };
  if (t.segs.some((s) => s.wound > 0.3 && !s.paste) && g.items.paste) return { do: 'paste' };
  // Frisch gedrahtetes Holz sofort biegen, solange es noch weich ist.
  const b = shape(g, t, style, true, skip); if (b) return b;
  if (t.stress > 28) return null;
  const pot = style === 'kengai' && t.phase >= 3 ? (g.items.kaskade_ton ? 'kaskade_ton' : g.items.kaskade_gruen ? 'kaskade_gruen' : t.pot) : t.pot;
  if (style === 'kengai' && !ITEM[t.pot]!.pot!.shape.startsWith('hoch') && pot === t.pot && t.phase >= 3) { const b = need(g, 'kaskade_ton') ?? need(g, 'kaskade_gruen'); if (b) return b; }
  if ((potAge(t, g.tick) > repotDue(t) * 0.85 || (pot !== t.pot && t.ripe > 40)) && A.repotSeasonOk(g, t) && !t.segs.some((s) => s.w)) {
    const mix = SPECIES[t.species].soil; for (const k of A.SOILS) if (A.count(g, k) < mix[k]) return need(g, k);
    return { do: 'umtopfen', pot, mix, cut: 0.25 };
  }
  return shape(g, t, style, false, skip);
}
const wireFor = (g: Game, s: Seg): Move | null => { const gauge = gaugeFor(s); for (let n = gauge; n <= 3; n++) if (g.items['draht' + n]) return { do: 'draht', seg: s.id, gauge: n as 1 }; for (let n = gauge; n <= 3; n++) { const b = need(g, 'draht' + n); if (b) return b; } return null; };
/** Größte Biegung in die gewünschte Richtung, die noch im grünen Bereich liegt. */
function fit(t: Tree, seg: number, d: number, turn: number): { d: number; turn: number } { let f = 1; while (f > 0.02 && A.strain(t, seg, d * f, turn * f) > SAFE) f *= 0.88; return f > 0.02 ? { d: d * f, turn: turn * f } : { d: 0, turn: 0 }; }

/** Lohnt sich Draht hier? Zu steifes Holz gibt kaum nach, dann bleibt der Ast besser in Ruhe. */
function worth(t: Tree, seg: number, d: number, turn = 0): boolean {
  const c = A.chain(t, seg), had = c.map((s) => s.w); c.forEach((s) => { s.w ??= { g: 3, age: 0, d: 0, dy: 0, set: 0 }; });
  const f = fit(t, seg, d, turn); c.forEach((s, i) => { if (!had[i]) delete s.w; }); return Math.hypot(f.d, f.turn) > 0.16;
}
/** Eine Biegung verteilt sich auf bis zu drei Abschnitte. Der erste bekommt nur einen Teil davon. */
const lever = (t: Tree, seg: number) => [1, 1 / 0.6, 2][Math.min(3, A.chain(t, seg).length) - 1]!;

function shape(g: Game, t: Tree, style: StyleId, bendOnly = false, skip: number[] = []): Move | null {
  const pos = layout(t, 0), trunk = t.segs.filter((s) => s.g === 0), len = trunk.reduce((n, s) => n + s.l, 0), side = trunkSide(t), kids = childrenMap(t.segs);
  const cut = (id: number): Move | null => { if (bendOnly || skip.includes(id)) return null; const p = A.planCut(g, t, id); return p?.allowed && t.stress + p.stress < 62 ? { do: 'schneiden', seg: id } : null; };
  let at = 0; const goals = trunk.map((s, i) => { const g0 = want(style, i, (at + s.l / 2) / Math.max(len, t.heightGoal * 0.8), side); at += s.l; return g0; });
  const shoots = t.segs.filter((s) => s.shoot && !t.segs.some((p) => p.id === s.p && p.shoot));
  if (shoots.length > 2 && t.stress < 24) for (const s of shoots) { const c = cut(s.id); if (c) return c; }
  // 1. Stamm: erst drahten, dann von unten nach oben biegen
  for (let i = 0; i < trunk.length; i++) {
    const s = trunk[i]!, off = goals[i]! - pos.get(s.id)!.a; if (Math.abs(off) < 0.13 || s.l < 4) continue;
    if (s.w) { if (s.t > WIRE.holds[s.w.g]! || s.w.set > 0.3) continue; const b = fit(t, s.id, off * lever(t, s.id), 0); if (Math.abs(b.d) > 0.08) return { do: 'biegen', seg: s.id, ...b }; continue; }
    if (bendOnly || Math.abs(off) < 0.24 || s.t > WIRE.holds[3]! || trunk.slice(i).some((x) => x.w) || t.segs.some((x) => x.w && x.g === 0) || !worth(t, s.id, off * lever(t, s.id))) continue;
    const w = wireFor(g, s); if (w) return w;
  }
  const m = measure(t, layout(t, 0));
  // 2. Lange wilde Triebe kürzen
  if (t.stress < 24) for (const s of shoots) { const c = cut(s.id); if (c) return c; }
  if (t.phase < 3) return null;
  // Neuer Draht kostet Kraft. Warten schon wilde Triebe auf die Schere, ruht er erst aus.
  if (!bendOnly && shoots.length > 2) return null;
  // 3. Äste, die nicht zum Stil passen
  const lee = side, wires = t.segs.filter((s) => s.w && s.g === 1).length;
  for (const b of [...m.branches].sort((a, c) => a.at - c.at)) {
    const s = t.segs.find((x) => x.id === b.id)!, n = pos.get(s.id)!, sg = Math.sin(n.a) < 0 ? -1 : 1, dirX = Math.cos(n.yaw) * sg, clearTo = style === 'hokidachi' ? 0.345 : 0.12;
    // Knospen, die noch im Stamm stecken, sieht man nicht. Erst schneiden, wenn der Ast heraus ist.
    if (b.at < clearTo && b.len > trunk[0]!.t * 0.5 + 4 && len > t.heightGoal * 0.55 && m.branches.length > 3) { const c = cut(s.id); if (c) return c; }
    if (style === 'fukinagashi' && b.len > 7) {
      if (dirX * lee < -0.35 && m.branches.length > 3) { const c = cut(s.id); if (c) return c; }
      if (Math.abs(dirX) <= 0.8 && dirX * lee > -0.35 && wires < 14) { const yaw = Math.atan2(Math.sin(n.yaw), Math.cos(n.yaw)), goal = lee * sg > 0 ? 0 : Math.sign(yaw || 1) * Math.PI, turn = goal - yaw; if (!s.w) { if (!bendOnly && s.t < 6 && worth(t, s.id, 0, turn)) { const w = wireFor(g, s); if (w) return w; } } else if (s.w.set < 0.3) { const f = fit(t, s.id, 0, turn); if (Math.abs(f.turn) > 0.1) return { do: 'biegen', seg: s.id, ...f }; } }
    }
    const goalAng = style === 'hokidachi' ? 0.62 : style === 'chokkan' ? 1.25 : 0;
    // Besenform: Es zählt, was man sieht, also der ganze Ast bis zur Spitze. Stehen alle zu flach, kommen auch die leicht hängenden dran.
    const flach = style === 'hokidachi' && (m.steep > 45 || s.w) ? (42 - b.ang) / 57.3 : 0;
    if (goalAng && b.len > 9) { const ang = Math.abs(n.a), off = flach ? Math.min(goalAng - ang, flach) : goalAng - ang; if ((style === 'hokidachi' ? off < (s.w ? -0.08 : flach ? -0.12 : -0.24) : off > (s.w ? 0.12 : 0.36)) && wires < 20) { if (!s.w) { if (!bendOnly && s.t < 6 && worth(t, s.id, off * lever(t, s.id) * Math.sign(n.a || 1))) { const w = wireFor(g, s); if (w) return w; } } else if (s.w.set < 0.3) { const f = fit(t, s.id, off * lever(t, s.id) * Math.sign(n.a || 1), 0); if (Math.abs(f.d) > 0.12) return { do: 'biegen', seg: s.id, ...f }; } } }
  }
  // Geneigter Baum ohne Gegengewicht: einen Ast mit Draht auf die leere Seite drehen
  const leer = (side > 0 ? m.left : m.right) / (m.left + m.right || 1);
  if (style === 'shakan' && leer < 0.18) {
    const l = m.branches.filter((b) => b.at > 0.2 && b.len > 7).map((b) => { const s = t.segs.find((x) => x.id === b.id)!, n = pos.get(s.id)!, sg = Math.sin(n.a) < 0 ? -1 : 1, yaw = Math.atan2(Math.sin(n.yaw), Math.cos(n.yaw)), goal = side * sg < 0 ? 0 : Math.sign(yaw || 1) * Math.PI; return { s, turn: goal - yaw }; }).filter((x) => Math.abs(x.turn) > 0.3 && Math.abs(x.turn) < 2.2);
    for (const { s, turn } of l.filter((x) => x.s.w && x.s.w.set < 0.3)) { const f = fit(t, s.id, 0, turn); if (Math.abs(f.turn) > 0.1) return { do: 'biegen', seg: s.id, ...f }; }
    if (!bendOnly && wires < 4) for (const { s, turn } of l.filter((x) => !x.s.w && x.s.t < 6).sort((a, c) => Math.abs(a.turn) - Math.abs(c.turn))) if (!skip.includes(s.id) && worth(t, s.id, 0, turn)) { const w = wireFor(g, s); if (w) return w; }
  }
  if (bendOnly) return null;
  // 4. Obere Äste kürzer halten als die unteren
  if (!['hokidachi', 'kengai', 'fukinagashi'].includes(style) && t.stress < 14) {
    const lower = m.branches.filter((b) => b.at < 0.6), avg = lower.reduce((n, b) => n + b.len, 0) / Math.max(1, lower.length);
    for (const b of m.branches) if (b.at >= 0.6 && b.len > Math.max(12, avg * 0.8)) { const c = A.chain(t, b.id), k = c[Math.max(1, Math.floor(c.length * 0.6))]; if (k && k.id !== b.id) { const x = cut(k.id); if (x) return x; } }
  }
  // 5. Feinschnitt: jeden zweiten Tag eine Spitze, das macht das Laub dichter
  if (t.stress < 12 && g.tick - t.lastPrune >= ticks(2)) {
    const tips = t.segs.filter((s) => s.tip && !skip.includes(s.id) && s.g >= 1 && !s.w && s.goal <= 0 && s.l > 2 && !(kids.get(s.id)?.length) && (t.segs.find((p) => p.id === s.p)?.dens ?? 1) < 0.98);
    const s = tips[Math.floor(g.tick / 96) % Math.max(1, tips.length)]; if (s) return cut(s.id);
  }
  return null;
}
/** Führt einen Zug mit den normalen Aktionen des Spiels aus. */
export function perform(g: Game, t: Tree, m: Move): boolean {
  switch (m.do) {
    case 'giessen': A.waterFull(g, t); return true;
    case 'duengen': return A.fertilize(g, t).ok;
    case 'wischen': return A.wipePest(t, 100);
    case 'paste': return A.paste(g, t).ok;
    case 'platz': return A.moveTo(g, t, m.loc).ok;
    case 'stil': return A.setStyle(g, t, m.style).ok;
    case 'kaufen': return Shop.buy(g, m.id).ok;
    case 'umtopfen': return A.repot(g, t, m.pot, m.mix, m.cut).ok;
    case 'schneiden': return A.cut(g, t, m.seg, true).ok;
    case 'draht': return A.wireOn(g, t, m.seg, m.gauge).ok;
    case 'biegen': return A.bend(g, t, m.seg, m.d, m.turn).ok;
    case 'drahtab': return A.wireOff(g, t, m.seg).ok;
  }
}
/** Spielt eine Zeit lang: alle sechs Stunden schaut jemand vorbei. */
export function play(g: Game, t: Tree, style: StyleId, daysN: number, log?: (m: Move) => void): void {
  for (let i = 0; i < daysN * 48; i++) {
    step(g); g.simMs += 30 * 60000; if (g.tick % 12) continue;
    for (let k = 0; k < 24; k++) { const m = nextMove(g, t, style); if (!m) break; log?.(m); if (!perform(g, t, m)) break; }
  }
}
