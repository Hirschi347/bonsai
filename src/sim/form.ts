import { STYLES, WIRE, type StyleId } from '../config/balance';
import { childrenMap, layout, type Node } from './growth';
import { clamp } from './rng';
import type { Seg, Tree } from './types';

export interface Form { blooms: number; good: string; tip: string; parts: Record<string, number>; styles: Record<StyleId, number>; nearest: StyleId | null }
/** Trapez: 0 bis a, voll zwischen b und c, 0 ab d. */
const band = (v: number, a: number, b: number, c: number, d: number) => (v <= a || v >= d ? 0 : v < b ? (v - a) / (b - a) : v > c ? (d - v) / (d - c) : 1);
const upTo = (v: number, full: number, zero: number) => clamp((zero - v) / (zero - full), 0, 1);
const from = (v: number, zero: number, full: number) => clamp((v - zero) / (full - zero), 0, 1);
const DEG = 180 / Math.PI;

export interface Branch { id: number; at: number; h: number; dx: number; dy: number; flat: number; len: number; mass: number; ang: number }
export interface Shape { len: number; dev: number; turns: number; lean: number; tipX: number; tipY: number; /** Tiefster Punkt des Stamms und seine Lage */ lowX: number; lowY: number; minY: number; branches: Branch[]; left: number; right: number; steep: number; clear: number; mass: number; shoots: number; topY: number; cx: number }
/** Misst, was man von vorn sieht: Linie des Stamms, Richtung und Länge der Äste, Verteilung des Laubs. */
export function measure(t: Tree, pos: Map<number, Node> = layout(t)): Shape {
  const kids = childrenMap(t.segs), trunk = t.segs.filter((s) => s.g === 0), pts: [number, number][] = [[0, 0], ...trunk.map((s) => { const n = pos.get(s.id)!; return [n.x, n.y] as [number, number]; })];
  const [tipX, tipY] = pts[pts.length - 1]!, [lowX, lowY] = pts.slice(1).reduce((a, b) => (b[1] < a[1] ? b : a), pts[pts.length - 1]!), chord = Math.max(1, Math.hypot(tipX, tipY)), len = trunk.reduce((n, s) => n + s.l, 0);
  // Abweichung von der geraden Linie zwischen Fuß und Spitze
  const off = pts.map(([x, y]) => (x * tipY - y * tipX) / chord / Math.max(20, len)), dev = Math.max(...off.map(Math.abs));
  // Richtungswechsel der Linie, kleine Wackler zählen nicht
  let turns = 0, dir = 0, a0 = 0; const ang = trunk.map((s) => { const n = pos.get(s.id)!; return Math.atan2(n.x - n.x0, n.y - n.y0); });
  ang.forEach((a, i) => { if (!i) { a0 = a; return; } const d = a - a0; if (Math.abs(d) > 0.2) { const g = Math.sign(d); if (dir && g !== dir) turns++; dir = g; a0 = a; } else if (dir && Math.sign(d) === dir) a0 = a; });
  let at = 0, left = 0, right = 0, minY = 0, topY = 1, mass = 0, shoots = 0, mx = 0; const branches: Branch[] = [];
  for (const s of trunk) {
    at += s.l;
    for (const b of kids.get(s.id) ?? []) {
      if (b.g === 0 || b.jin) continue;
      let l = 0, m = 0, c: Seg | undefined = b, end = pos.get(b.id)!; const q = [b]; while (q.length) { const x = q.pop()!; m += x.leaf * x.l; for (const k of kids.get(x.id) ?? []) q.push(k); }
      while (c) { l += c.l; end = pos.get(c.id)!; c = (kids.get(c.id) ?? []).find((k) => k.g === 1); }
      const n0 = pos.get(b.id)!, dx = end.x - n0.x0, dy = end.y - n0.y0, dz = end.z - n0.z0;
      branches.push({ id: b.id, at: at / Math.max(1, len), h: n0.y0, dx, dy, flat: Math.abs(dx) / Math.max(1, Math.hypot(dx, dy, dz)), len: l, mass: m, ang: Math.atan2(Math.hypot(dx, dz), dy) * DEG });
      if (dx < 0) left += m * Math.abs(dx); else right += m * dx;
    }
  }
  for (const s of t.segs) { const n = pos.get(s.id)!, m = s.leaf * s.l; minY = Math.min(minY, n.y); topY = Math.max(topY, n.y); mass += m; mx += m * n.x; if (s.shoot) shoots += s.l; }
  const wsum = branches.reduce((n, b) => n + b.len, 0) || 1, big = branches.filter((b) => b.len > 8);
  return { len, dev, turns, lean: Math.atan2(tipX, Math.max(0.1, tipY)) * DEG, tipX, tipY, lowX, lowY, minY, branches, left, right, steep: branches.reduce((n, b) => n + b.ang * b.len, 0) / wsum, clear: big.length ? Math.min(...big.map((b) => b.at)) : 1, mass, shoots, topY, cx: mass ? mx / mass : 0 };
}
/** Wie gut passt die Linie zu jedem Stil? Die Bereiche schließen sich gegenseitig aus. */
export function styleScores(m: Shape): Record<StyleId, number> {
  const all = m.left + m.right || 1, less = Math.min(m.left, m.right) / all, lean = Math.abs(m.lean), lee = m.lean >= 0 ? m.right / all : m.left / all, up = from(m.tipY, 8, 20);
  const flat = from(m.steep, 38, 52);
  return {
    chokkan: upTo(m.dev, 0.035, 0.07) * upTo(m.clear, 0.27, 0.35) * upTo(lean, 5, 13) * (0.35 + 0.65 * flat) * (0.4 + 0.6 * from(less, 0.08, 0.26)) * up,
    moyogi: band(m.dev, 0.045, 0.075, 0.24, 0.36) * (m.turns >= 1 ? 1 : 0.45) * upTo(lean, 12, 24) * up,
    shakan: band(lean, 13, 21, 48, 62) * upTo(m.dev, 0.11, 0.2) * (0.1 + 0.9 * from(less, 0.07, 0.13)) * up,
    hokidachi: upTo(m.dev, 0.035, 0.075) * upTo(lean, 6, 14) * from(m.clear, 0.27, 0.33) * upTo(m.steep, 46, 58) * (0.4 + 0.6 * from(less, 0.1, 0.3)) * up,
    fukinagashi: band(lean, 9, 17, 62, 76) * from(lee, 0.87, 0.95) * up,
    // Bei der Kaskade zählt, wie tief der Stamm fällt. Dreht sich nur das Ende wieder etwas hoch, bleibt es eine Kaskade.
    kengai: from(-m.lowY, 0, 14) * from(Math.abs(m.lowX), 8, 20) * (1 - 0.45 * from(m.tipY - m.lowY, 12, 40)),
  };
}
const EMPTY: Record<StyleId, number> = { chokkan: 0, moyogi: 0, shakan: 0, hokidachi: 0, fukinagashi: 0, kengai: 0 };
/** Bewertet die sichtbare Form. Ohne gewählten Stil zählt eine ruhige, gepflegte Erscheinung. */
export function scoreForm(t: Tree, as: StyleId | null = t.style): Form {
  if (t.segs.length < 12 || t.phase < 2) return { blooms: 0, good: 'Er wächst gerade erst los.', tip: 'Lass ihm Zeit, bis der Stamm kräftiger ist.', parts: {}, styles: EMPTY, nearest: null };
  const m = measure(t), styles = styleScores(m), trunk = t.segs.filter((s) => s.g === 0), first = trunk[0]!, last = trunk[trunk.length - 1]!;
  const nearest = (Object.keys(styles) as StyleId[]).reduce((a, b) => (styles[b] > styles[a] ? b : a)), st = as ?? nearest;
  let scars = 0, wires = 0, dens = 0, dn = 0; for (const s of t.segs) { scars += s.scar * s.t; if (s.w) wires++; if (s.g >= 1 && !s.shoot && !s.jin) { dens += s.dens; dn++; } }
  const lower = m.branches.filter((b) => b.at < 0.6), upper = m.branches.filter((b) => b.at >= 0.6), avg = (a: Branch[]) => (a.length ? a.reduce((n, b) => n + b.len, 0) / a.length : 0);
  const all = m.left + m.right || 1, less = Math.min(m.left, m.right) / all, lean = Math.abs(m.lean);
  const order = lower.length && upper.length ? clamp(0.45 + 0.75 * (avg(lower) / Math.max(1, avg(upper)) - 0.75), 0.3, 1) : 0.45;
  const parts: Record<string, number> = {
    // Freie Formen werden nicht bestraft, brauchen aber eine erkennbare Linie.
    Stil: as ? styles[st] : Math.max(0.72, styles[nearest]),
    Verjüngung: clamp((1 - last.t / first.t) * 1.2, 0, 1) * clamp(first.t / (Math.max(30, m.len) * 0.1), 0.35, 1),
    Aststaffelung: clamp(m.branches.length / (st === 'fukinagashi' || st === 'kengai' ? 3 : 5), 0.2, 1) * (st === 'hokidachi' || st === 'kengai' || st === 'fukinagashi' ? 0.95 : order),
    Balance: st === 'fukinagashi' || st === 'kengai' ? 0.92 : st === 'shakan' ? 0.55 + 0.45 * from(less, 0.05, 0.22) : 0.35 + 0.65 * upTo(Math.abs(m.cx - (lean > 14 ? m.tipX * 0.5 : 0)), 5, 26),
    // Wilde Triebe und kahle Polster senken den Wert, regelmäßiges Kürzen hebt ihn.
    Pflegezustand: upTo(m.shoots / Math.max(80, m.len + m.mass), 0.04, 0.24) * (0.2 + 0.8 * from(dn ? dens / dn : 0, 0.7215, 0.744)) * (t.health > 60 ? 1 : 0.6),
    Rinde: clamp(1 - scars / 14 - wires * 0.008, 0.2, 1),
  };
  const weights: Record<string, number> = { Stil: 1.7, Verjüngung: 0.8, Aststaffelung: 0.8, Balance: 0.7, Pflegezustand: 1.9, Rinde: 0.5 };
  // Gewichtetes geometrisches Mittel: Eine große Schwäche lässt sich nicht einfach wegrechnen.
  let sum = 0, w = 0; for (const k in parts) { sum += Math.log(Math.max(0.03, parts[k]!)) * weights[k]!; w += weights[k]!; }
  const size = clamp(t.segs.length / 60, 0.45, 1) * (t.phase >= 3 ? 1 : 0.7), need = st === 'fukinagashi' || st === 'kengai' ? 3 : 5, rel = (k: string) => (k === 'Balance' && (st === 'fukinagashi' || st === 'kengai') ? 0.5 : parts[k]!);
  const keys = Object.keys(parts), best = keys.reduce((a, b) => (rel(b) > rel(a) ? b : a));
  // Getadelt wird nur, was wirklich fehlt und sich ändern lässt. Balance und Staffelung haben bei manchen Stilen einen festen Wert.
  const weak = keys.filter((k) => parts[k]! < 0.92 && !(k === 'Balance' && (st === 'fukinagashi' || st === 'kengai')) && !(k === 'Stil' && !as)), worst = weak.length ? weak.reduce((a, b) => (parts[b]! < parts[a]! ? b : a)) : null;
  const GOOD: Record<string, string> = {
    Stil: `Die Linie passt schön zu ${STYLES[st].name} (${STYLES[st].de}).`, Verjüngung: 'Der Stamm verjüngt sich schön nach oben.', Aststaffelung: 'Unten kräftige, oben feinere Äste. Das wirkt natürlich.',
    Balance: 'Die Krone steht ruhig über dem Fuß.', Pflegezustand: 'Die Laubpolster sind gepflegt.', Rinde: 'Die Rinde ist makellos.',
  };
  const wood = t.segs.filter((s) => s.g === 0), stiff = wood.filter((s) => s.t <= WIRE.holds[3]!).length < wood.length * 0.4;
  const few = m.branches.length < need, young = 'Er ist noch klein. Lass ihn wachsen, dann bildet er neue Äste.', deep = t.pot === 'anzucht' || st === 'kengai';
  const TIP: Record<string, string> = {
    Stil: !as ? '' : stiff && trunkWork(st, m) ? (nearest !== st ? `Sein Stamm ist zum Biegen zu dick geworden. Zu ihm passt jetzt ${STYLES[nearest].name} besser.` : 'Sein Stamm ist zum Biegen zu dick geworden. Ein jüngerer Baum macht es dir mit diesem Stil leichter.')  : wood[0]!.t > WIRE.holds[3]! ? styleTip(st, m).replace('vom Fuß an', 'dort, wo er noch dünn genug ist,') : styleTip(st, m), Verjüngung: deep ? 'Der Stamm wird mit der Zeit unten kräftiger. Lass ihn wachsen.' : 'In einem tiefen Anzuchttopf wird der Stamm unten kräftiger.', Aststaffelung: few || !lower.length || !upper.length ? young : 'Kürze die oberen Äste, damit die unteren länger wirken.',
    Balance: st === 'shakan' ? `Nach ${m.left < m.right ? 'links' : 'rechts'} fehlt etwas Gegengewicht. Lass dort stehen, was wächst.` : m.cx > 0 ? 'Rechts ist er schwerer. Kürze dort etwas.' : 'Links ist er schwerer. Kürze dort etwas.', Pflegezustand: t.health <= 60 ? 'Er ist geschwächt. Erst Wasser und Ruhe, dann die Schere.' : m.shoots > 20 ? 'Kürze die langen wilden Triebe, dann wird das Laub dichter.' : 'Kürze regelmäßig ein paar Spitzen, dann verzweigt er sich feiner.', Rinde: wires ? 'Nimm Draht rechtzeitig ab und versorge Schnitte mit Paste.' : 'Die Narben verwachsen mit der Zeit. Nimm Draht künftig früher ab.',
  };
  // Ein kleiner Baum braucht zuerst Zeit. Schneiden würde ihn nur noch kleiner machen.
  const blooms = Math.round(clamp(Math.exp(sum / w) * 5.35 * size, 0, 5) * 2) / 2, done = blooms >= 5 && !!as && m.shoots <= 20;
  const tip = done ? 'So ist er schön. Lass ihn in Ruhe wachsen.' : worst === 'Stil' ? TIP.Stil! : size < 0.9 && worst !== 'Pflegezustand' ? young : worst ? TIP[worst]! : as ? 'So ist er schön. Lass ihn in Ruhe wachsen.' : `Er erinnert an ${STYLES[nearest].name}. Wähl diesen Stil, dann hilft dir eine Linie.`;
  return { blooms, good: GOOD[best]!, tip, parts, styles, nearest };
}
/** Geht es beim nächsten Schritt zum Stil um den Stamm? Ist er dick, lässt sich daran nichts mehr ändern. */
function trunkWork(st: StyleId, m: Shape): boolean {
  const lean = Math.abs(m.lean);
  switch (st) { case 'chokkan': return m.dev > 0.035 || lean > 5; case 'moyogi': return true; case 'shakan': return lean < 21 || lean > 48 || m.dev > 0.11; case 'hokidachi': return m.dev > 0.035 || lean > 6; case 'fukinagashi': return lean < 17 || lean > 62; case 'kengai': return m.lowY > 10 || m.tipY <= m.lowY + 8; }
}
/** Sagt genau, was für den Zielstil noch fehlt. Die Grenzen sind dieselben wie in styleScores. */
export function styleTip(st: StyleId, m: Shape): string {
  const lean = Math.abs(m.lean), all = m.left + m.right || 1, side = m.lean >= 0 ? 'rechts' : 'links', other = m.lean >= 0 ? 'links' : 'rechts', leer = m.left < m.right ? 'links' : 'rechts', voll = m.left < m.right ? 'rechts' : 'links';
  switch (st) {
    case 'chokkan': return m.dev > 0.035 ? 'Der Stamm hat noch einen Bogen. Bieg ihn mit Draht gerade.' : lean > 5 ? 'Der Stamm steht noch schief. Richte ihn mit Draht auf.' : m.clear > 0.27 ? 'Ihm fehlt ein tiefer Ast im unteren Drittel. Ein junger Stamm treibt dort noch aus, ein alter nicht mehr. Dann passt ein anderer Stil besser.' : m.steep < 52 ? 'Die Äste stehen zu steil. Bieg sie mit Draht flacher.' : `Nach ${leer} fehlen Äste. Kürze die volle Seite, das ist ${voll}.`;
    case 'moyogi': return lean > 12 ? 'Die Spitze soll wieder über dem Fuß stehen. Bieg den oberen Stamm zurück.' : m.dev < 0.075 ? 'Der Stamm ist noch zu gerade. Bieg ihn in eine sanfte S-Kurve.' : m.dev > 0.24 ? 'Der Bogen ist sehr stark. Bieg ihn etwas sanfter.' : 'Der Bogen geht nur in eine Richtung. Bieg den oberen Teil zur anderen Seite.';
    case 'shakan': return lean < 21 ? 'Neig den Stamm vom Fuß an stärker zur Seite.' : lean > 48 ? 'Er liegt fast. Richte ihn wieder etwas auf.' : m.dev > 0.11 ? 'Die geneigte Linie ist noch zu krumm. Bieg sie ruhiger.' : `Nach ${leer} fehlt ein Ast für die Balance. Lass dort stehen, was wächst, oder dreh mit Draht vorsichtig einen Ast nach ${leer}.`;
    case 'hokidachi': return m.dev > 0.035 || lean > 6 ? 'Der Stamm soll ganz gerade stehen. Bieg ihn mit Draht auf.' : m.clear < 0.33 ? 'Entferne die untersten Äste, das untere Drittel des Stamms bleibt frei.' : m.steep > 46 ? 'Bieg die Äste steiler nach oben, wie bei einem Besen.' : `Nach ${leer} fehlen Äste. Kürze die volle Seite, das ist ${voll}.`;
    case 'fukinagashi': return lean < 17 ? 'Neig den Stamm stärker zur Seite, als drückte ihn der Wind.' : lean > 62 ? 'Er liegt fast. Richte ihn wieder etwas auf.' : `Der Wind weht nach ${side}. Entferne Äste nach ${other} oder dreh sie mit Draht herum. ${Math.round((100 * (m.lean >= 0 ? m.right : m.left)) / all)} Prozent zeigen schon richtig.`;
    case 'kengai': return m.lowY > 10 ? 'Bieg den Stamm Stück für Stück nach unten, über mehrere Runden Draht.' : m.tipY > m.lowY + 8 ? 'Die Spitze wächst wieder nach oben. Kürze sie oder bieg sie mit Draht nach unten.' : 'Die Spitze soll noch tiefer unter den Schalenrand fallen.';
  }
}

/** Hilfslinie für einen Stil in Werkstatt-Pixeln (x nach rechts, y nach oben). */
export function styleGuide(style: StyleId, h: number, side: number): [number, number][] {
  const c: Record<StyleId, [number, number][]> = {
    chokkan: [[0, 0], [0, 0.35], [0, 0.7], [0, 1]],
    moyogi: [[0, 0], [0.13, 0.22], [-0.08, 0.5], [0.07, 0.76], [0, 1]],
    shakan: [[0, 0], [0.16, 0.28], [0.34, 0.6], [0.5, 0.9]],
    hokidachi: [[0, 0], [0, 0.4], [0, 0.55], [0, 1]],
    fukinagashi: [[0, 0], [0.14, 0.26], [0.34, 0.54], [0.56, 0.78]],
    kengai: [[0, 0], [0.16, 0.24], [0.42, 0.22], [0.58, -0.1], [0.66, -0.5]],
  };
  return c[style].map(([x, y]) => [x * h * side, y * h]);
}
