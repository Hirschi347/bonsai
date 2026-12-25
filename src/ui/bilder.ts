import TREES from '../content/buchbaeume.json';
import { WIRE, type SpeciesId, type StyleId } from '../config/balance';
import { styleGuide } from '../sim/form';
import { makeTree, newGame } from '../sim/game';
import { hash } from '../sim/rng';
import type { Prep, Tree } from '../sim/types';
import { drawDeko } from '../render/deko';
import { Buf, hex, ramp } from '../render/pixel';
import { drawCutaway, drawPot, drawPotDeco, potRim, potSize } from '../render/pot';
import { drawDrain, drawPour } from '../render/pour';
import { INK, planks, scroll, table, WOOD, WOOD_L } from '../render/props';
import { counter, drawKiste, merchant } from '../render/rooms';
import { fromSnap } from '../render/snap';
import { drawCan, drawHand, drawToolIcon } from '../render/tools';
import { drawTree, geometry } from '../render/tree';
/** Bilder für das Buch. Sie entstehen mit denselben Zeichnungen wie das Spiel. */
export const PW = 168, PH = 108;
type Snapped = Omit<Tree['snaps'][0], never> & { sp: SpeciesId; seed: number };
const game = newGame(0, 1), SUMMER = 5 * 48, D = 48;
function tree(id: string, o: Partial<Tree> = {}): Tree { const s = (TREES as unknown as Record<string, Snapped>)[id]!; const t = makeTree(game, s.sp, s.pot); t.seed = s.seed; return { ...fromSnap(t, s), ...o }; }
const PAPER_BG = ramp('e4d3ab ecdfbf f3e9cf');
function ground(b: Buf, y: number): void { b.gradient(0, 0, PW, y, PAPER_BG, 0.95); planks(b, 0, y, PW, PH - y, WOOD_L, 9, 4); b.rect(0, y, PW, 1, WOOD_L[5]!); }
interface Put { k?: number; tick?: number; hot?: Set<number>; empty?: boolean }
/** Stellt einen Baum mit dem Topfboden auf y. */
function put(b: Buf, t: Tree, x: number, y: number, o: Put = {}): { top: number; k: number } {
  const geo = geometry(t), fall = Math.max(0, -geo.minY), k = o.k ?? Math.min(1, (y - 8) / (geo.height + potSize(t.pot, 1).h + 14)), ps = potSize(t.pot, k), top = Math.round(y - ps.h - potRim(ps.w) - Math.max(0, fall * k - ps.h));
  drawPot(b, x, top, t.pot, k, { water: t.water, seed: t.seed, fert: t.fert > 45 }); drawPotDeco(b, x, top, t.pot, k, t.deko); drawTree(b, t, x, top, { scale: k, tick: o.tick ?? SUMMER, wind: 0, time: 0, hot: o.hot ?? null }); return { top, k };
}
const both = (b: Buf) => { for (let y = 8; y < PH - 8; y += 3) b.set(PW / 2, y, WOOD_L[2]!); };
const branches = (t: Tree) => t.segs.filter((s) => s.g === 1 && t.segs.find((p) => p.id === s.p)?.g === 0);
const below = (t: Tree, id: number) => { const out = new Set([id]); for (let more = true; more;) { more = false; for (const s of t.segs) if (out.has(s.p) && !out.has(s.id)) { out.add(s.id); more = true; } } return out; };
const wire = (t: Tree, id: number, scar = 0): void => { let s = t.segs.find((x) => x.id === id); while (s) { if (scar) s.scar = scar; else s.w = { g: 2, age: 1, d: 0, dy: 0, set: 0 }; const c: Tree['segs'][0] = s; s = t.segs.find((x) => x.p === c.id && x.g === c.g); } };
const prep = (pot: string, l: Prep['layers'], seed = true): Prep => ({ pot, net: true, layers: l, seed: seed ? 'ficus' : null });
const gauge = (b: Buf, x: number, y: number, v: number) => { b.rect(x - 1, y - 1, 38, 7, INK); for (let i = 0; i < 36; i++) b.rect(x + i, y, 1, 5, hex(i / 36 < WIRE.calm ? '#6f9a48' : i / 36 < WIRE.danger ? '#e0b03c' : '#b8372c')); const p = x + Math.round(v * 35); b.rect(p - 1, y - 3, 3, 10, INK); b.rect(p, y - 2, 1, 8, hex('#fbf5e2')); };
/** Ein einzelner gebogener Ast, groß gezeigt. */
function bough(b: Buf, x: number, y: number, bend: number, col = '3e2a20 6b4a34 94694a b98c62', o: { wire?: boolean; broken?: boolean } = {}): void {
  const p = ramp(col); let X = x, Y = y, a = 0.12; const n = 44; b.rect(x - 7, y - 26, 9, 46, p[1]!); b.rect(x - 7, y - 26, 3, 46, p[2]!); b.rect(x + 1, y - 26, 1, 46, p[0]!);
  for (let i = 0; i < n; i++) { if (o.broken && i === 15) { for (const [q, w] of [[0, -4], [2, -1], [1, 2], [3, 4]] as const) b.rect(X + q, Y + w, 3, 1, hex('#ecd9a8')); a = 1.15; X += 3; Y += 5; } const th = 3.4 - i * 0.05; a += o.broken ? (i > 15 ? 0.004 : bend * 0.6) : bend; for (let q = -th; q <= th; q++) b.set(X - Math.sin(a) * q, Y + Math.cos(a) * q, p[q < -1 ? 3 : q < 1.2 ? 2 : q < 2.4 ? 1 : 0]!); if (o.wire && i % 6 < 2) for (let q = -th - 1; q <= th + 1; q++) b.set(X - Math.sin(a) * q + (q * 0.4), Y + Math.cos(a) * q, ramp('8a4a2a d08a50 f0c08a')[q < 0 ? 2 : 1]!); X += Math.cos(a); Y += Math.sin(a); if (i > 26 && i % 5 === 0) for (const w of [-1, 1]) b.ellipse(X + w * 2, Y - 5 + w * 3, 5, 3, (_x, _y, u, v) => ramp('355a28 5d8638 8bab4e')[u + v < -0.3 ? 2 : u + v < 0.5 ? 1 : 0]!); }
}
const P: Record<string, (b: Buf) => void> = {
  jahr: (b) => { ground(b, 88); ([[0.75, 'Frühling'], [5, ''], [8.9, ''], [12.5, '']] as const).forEach(([d], i) => { put(b, tree('art_ahorn'), 22 + i * 41, 100, { k: 0.4, tick: d * D }); if (i) b.sprite(40 + (i - 1) * 41, 96, ['x..', 'xx.', 'xxx', 'xx.', 'x..'], { x: hex('#a8322c') }); }); },
  schichten: (b) => { ground(b, 80); drawCutaway(b, 84, 100, prep('anzucht', ['lava', 'lava', 'bims', 'akadama', 'bims', 'akadama', 'akadama', 'akadama', 'bims', 'akadama']), null); },
  mischungen: (b) => { ground(b, 80); both(b); drawCutaway(b, 42, 98, prep('becher', ['akadama', 'akadama', 'akadama', 'bims', 'akadama', 'akadama', 'akadama', 'lava', 'akadama', 'akadama']), null); drawCutaway(b, 126, 98, prep('becher', ['lava', 'lava', 'bims', 'lava', 'lava', 'akadama', 'lava', 'lava', 'bims', 'lava']), null); },
  phasen: (b) => { ground(b, 88); ['keim', 'jung', 'ausb', 'art_ulme'].forEach((id, i) => put(b, tree(id), [18, 50, 88, 137][i]!, 101, { k: [0.55, 0.62, 0.68, 0.68][i]! })); },
  guttag: (b) => { ground(b, 84); put(b, tree('art_ficus', { water: 62 }), 84, 101); }, schlechttag: (b) => { ground(b, 84); put(b, tree('art_ficus', { water: 0, dryTicks: 2.8 * D, health: 45 }), 84, 101); },
  kanne: (b) => { ground(b, 84); const t = tree('jung', { water: 88 }), k = 1, top = 60; drawPot(b, 60, top, t.pot, k, { water: 90, seed: 3 }); drawTree(b, t, 60, top, { scale: k, tick: SUMMER, wind: 0, time: 0 }); drawPour(b, 84, 36, 62, top, potSize(t.pot, k).w, 1, -1, 1.3); drawCan(b, 84, 36, 1, true); drawDrain(b, 60, top, t.pot, k, 1, 0.4); },
  nass: (b) => { ground(b, 84); put(b, tree('art_ulme', { water: 98, wetTicks: 200, rootDamage: 70, health: 50 }), 84, 101); },
  finger: (b) => { ground(b, 84); [8, 55, 97].forEach((w, i) => { const x = 28 + i * 56; drawPot(b, x, 66, 'anzucht', 0.95, { water: w, seed: 4 }); drawHand(b, x + 2, 67); }); },
  duenger: (b) => { ground(b, 84); put(b, tree('jung', { fert: 60, water: 60 }), 64, 101, { k: 1 }); drawToolIcon(b, 'duenger', 128, 100); }, verbrannt: (b) => { ground(b, 84); put(b, tree('art_ulme', { fert: 98, health: 55 }), 84, 101); },
  herbst: (b) => { ground(b, 84); put(b, tree('art_ahorn'), 84, 101, { tick: 8.8 * D }); }, winter: (b) => { ground(b, 84); put(b, tree('art_ahorn'), 84, 101, { tick: 12 * D }); for (let i = 0; i < 46; i++) b.set(hash(i, 1) * PW, hash(i, 2) * 82, hex('#ffffff')); },
  ruhe: (b) => { ground(b, 84); put(b, tree('art_ulme'), 84, 101); }, stress: (b) => { ground(b, 84); const t = tree('art_ulme', { stress: 95, health: 40 }); t.segs = t.segs.filter((s) => s.g < 2 || hash(s.id, 3) > 0.55); const ids = new Set(t.segs.map((s) => s.id)); t.segs = t.segs.filter((s) => s.p === -1 || ids.has(s.p)); for (const s of t.segs) s.leaf *= hash(s.id, 9) > 0.7 ? 1 : 0; branches(t).slice(0, 3).forEach((s) => wire(t, s.id)); put(b, t, 84, 101); },
  laus: (b) => { ground(b, 84); put(b, tree('art_ulme', { pest: { kind: 'blattlaus', n: 100 } }), 84, 101); }, sauber: (b) => { ground(b, 84); put(b, tree('art_ulme'), 70, 101); drawToolIcon(b, 'tuch', 142, 100); },
  welk: (b) => { ground(b, 84); put(b, tree('art_ulme', { water: 0, dryTicks: 5 * D, health: 28 }), 84, 101); }, totholz: (b) => { ground(b, 84); put(b, tree('art_wacholder', { dead: true, health: 0, water: 0 }), 84, 101); },
  schnitt: (b) => { ground(b, 84); const t = tree('art_ulme'), s = branches(t).sort((x, y) => below(t, y.id).size - below(t, x.id).size)[1]!; put(b, t, 72, 101, { hot: below(t, s.id) }); drawToolIcon(b, 'schere', 146, 100); }, dicht: (b) => { ground(b, 84); put(b, tree('stil_hokidachi'), 84, 101); },
  draht: (b) => { ground(b, 84); bough(b, 34, 48, 0.012, undefined, { wire: true }); drawToolIcon(b, 'draht2', 134, 100); }, narbe: (b) => { ground(b, 84); bough(b, 34, 48, 0.012); const X = 36; for (let i = 0; i < 6; i++) { b.line(X + i * 6, 45 + i * 2, X + i * 6 + 3, 54 + i * 2, hex('#3e2a20')); b.line(X + i * 6 + 1, 45 + i * 2, X + i * 6 + 4, 54 + i * 2, hex('#e0b98a')); } drawToolIcon(b, 'drahtschere', 134, 100); },
  biegen: (b) => { ground(b, 96); [0.35, 0.72, 0.92].forEach((v, i) => { const s = new Buf(60, 96); bough(s, 9, 40, [0.006, 0.018, 0.028][i]!, undefined, { wire: true }); b.blit(s, i * 56, 0); gauge(b, 11 + i * 56, 82, v); }); }, bruch: (b) => { ground(b, 96); bough(b, 44, 40, 0.028, undefined, { broken: true }); gauge(b, 66, 84, 1); },
  wurzel: (b) => { ground(b, 96); const t = tree('ausb'), top = 52; drawTree(b, t, 84, top, { scale: 0.58, tick: SUMMER, wind: 0, time: 0 }); for (let i = 0; i < 60; i++) { let x = 84 + (hash(i, 1) - 0.5) * 30, y = top; const len = 22 + hash(i, 2) * 20; for (let q = 0; q < len; q++) { x += (hash(i, 3) - 0.5) * 1.5 + Math.sin(q * 0.3 + i) * 0.3; y += 0.95; b.set(x, y, y > 80 ? hex('#c4574a') : ramp('6b4a34 9c7a54 c9a87c')[i % 3]!); } } for (let x = 40; x < 128; x += 6) b.rect(x, 80, 4, 1, hex('#a8322c')); },
  topfgroesse: (b) => { ground(b, 84); both(b); put(b, tree('art_ulme', { pot: 'anzucht' }), 42, 101, { k: 0.62 }); const t = tree('art_ulme', { pot: 'flach_grau' }); for (const s of t.segs) s.t *= 0.62; put(b, t, 126, 101, { k: 0.62 }); },
  erden: (b) => { ground(b, 70); (['akadama', 'bims', 'lava'] as const).forEach((id, i) => { const x = 30 + i * 54; drawToolIcon(b, id, x, 74); const c = { akadama: ramp('8a4a24 a9622f c4803f dba565'), bims: ramp('a49a84 c3baa4 ddd6c4 f3efe3'), lava: ramp('2e1f22 4a2f2e 6b423c 8f6052') }[id]; for (let q = 0; q < 60; q++) { const u = (hash(q, i, 1) - 0.5) * 38, v = hash(q, i, 2) * (1 - Math.abs(u) / 20) * 14; b.rect(x + u, 96 - v, 3, 2, c[Math.floor(hash(q, i, 3) * 4)]!); } }); },
  kiste: (b) => { ground(b, 84); drawKiste(b, 66, 98, 4); drawToolIcon(b, 'samen_ahorn', 116, 98); drawToolIcon(b, 'samen_kirsche', 138, 98); }, jin: (b) => { ground(b, 84); const t = tree('art_wacholder'), s = branches(t)[1]!, set = below(t, s.id); t.segs = t.segs.filter((x) => !set.has(x.id) || x.g === 1); for (const x of t.segs) if (set.has(x.id)) { x.jin = true; x.leaf = 0; } put(b, t, 84, 101); },
  haendler: (b) => { b.gradient(0, 0, PW, PH, PAPER_BG, 0.95); const s = new Buf(480, 270); counter(s, 480, 270); merchant(b, 84, 62, 1, 0.5); planks(b, 0, 88, PW, 20, WOOD, 20, 3); b.rect(0, 86, PW, 3, WOOD_L[3]!); b.rect(0, 86, PW, 1, WOOD_L[5]!); drawDeko(b, 'daruma', 140, 86); drawToolIcon(b, 'akadama', 24, 86); },
  deko: (b) => { ground(b, 84); put(b, tree('ausb', { deko: [{ n: 1, id: 'moos', x: -0.6, y: 0.3, flip: false }, { n: 2, id: 'minilaterne', x: 0.68, y: 0, flip: false }, { n: 3, id: 'frosch', x: -0.75, y: 0.6, flip: false }], pot: 'tokoname' }), 84, 102, { k: 1 }); },
  nische: (b) => { b.clear(hex('#9a9a72')); for (let i = 0; i < 700; i++) b.set(hash(i, 1) * PW, hash(i, 2) * 92, hex(i % 2 ? '#8f8f68' : '#a6a67e')); planks(b, 0, 92, PW, 16, WOOD_L, 16, 2); scroll(b, 16, 8, 34, 68, 'rolle_berg'); const th = table(b, 108, 98, 56, 'tisch_nuss'); put(b, tree('stil_moyogi'), 108, 98 - th, { k: 0.62 }); drawDeko(b, 'gras', 38, 99); },
  woerter: (b) => { ground(b, 84); scroll(b, 14, 6, 34, 68, 'rolle_mond'); drawDeko(b, 'laterne', 84, 102); drawDeko(b, 'tsukubai', 134, 102); },
};
function line(b: Buf, st: StyleId): void {
  ground(b, 84); const t = tree('stil_' + st), k = 0.7, ps = potSize(t.pot, k), top = 101 - ps.h - potRim(ps.w); drawPot(b, 84, top, t.pot, k, { water: 60, seed: 2 }); drawTree(b, { ...t, segs: t.segs.filter((s) => s.g === 0).map((s) => ({ ...s, leaf: 0 })) }, 84, top, { scale: k, tick: 12 * D, wind: 0, time: 0 });
  const g = styleGuide(st, Math.max(50, geometry(t).height), t.seed & 1 ? 1 : -1); for (let i = 1; i < g.length; i++) for (let j = 0; j < 6; j++) { const f = j / 6, x = 84 + (g[i - 1]![0] + (g[i]![0] - g[i - 1]![0]) * f) * k, y = top - (g[i - 1]![1] + (g[i]![1] - g[i - 1]![1]) * f) * k; b.rect(x - 1, y - 1, 3, 3, hex('#a8322c')); b.set(x, y, hex('#fbf5e2')); }
}
export function picture(id: string): Buf {
  const b = new Buf(PW, PH); if (P[id]) P[id]!(b); else if (id.startsWith('linie_')) line(b, id.slice(6) as StyleId);
  else if (id in TREES) { ground(b, 84); put(b, tree(id), 84, 101, id === 'stil_kengai' ? { k: 0.72 } : {}); } else throw new Error('Bild fehlt: ' + id);
  b.frame(0, 0, PW, PH, WOOD[2]!); return b;
}
export const hasPicture = (id: string) => !!P[id] || id in TREES || (id.startsWith('linie_') && `stil_${id.slice(6)}` in TREES);

