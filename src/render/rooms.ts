import type { Season } from '../config/balance';
import { ITEM, ITEMS, SPECIES_IDS, type SpeciesId } from '../config/balance';
import { clamp, hash } from '../sim/rng';
import { seasonOf, seasonPos } from '../sim/time';
import type { DecoZone, Game, Prep, Tree } from '../sim/types';
import { shopOffer, stockOf } from '../sim/laden';
import { drawDeko, dekoBox } from './deko';
import { drawToolIcon } from './tools';
import { daylight, Light, type Lamp, type RGB } from './light';
import { MOSS } from './palette';
import { Buf, hex, ramp, type Col } from './pixel';
import { drawCutaway, drawPot, drawPotDeco, potRim, potSize } from './pot';
import { beam, drawItem, drawRolled, INK, lantern, noren, PAPER, planks, plaster, shoji, table, tatami, WOOD, WOOD_L } from './props';
import { drawTree, geometry, type TreeView } from './tree';

export type Room = 'haus' | 'werkstatt' | 'ausstellung' | 'lager' | 'laden' | 'baum';
export interface Spot { id: string; x: number; y: number; w: number; h: number; tree?: number; label: string }
export interface Weather { rain: boolean; snow: boolean }
export function weather(seed: number, tick: number): Weather {
  const d = Math.floor(tick / 24), s = seasonOf(tick), r = hash(seed, d, 404);
  return { rain: s !== 'winter' && r < (s === 'herbst' ? 0.24 : 0.16), snow: s === 'winter' && r < 0.4 };
}
export const SKY: Record<Season, Col[]> = { fruehling: ramp('8fb8c8 b3cfd0 d9e0cf f1e4cf'), sommer: ramp('6fa9c4 98c4cc c8dfcf eee8cc'), herbst: ramp('8aa3b0 b3b8ae dcc9a8 f0d6a8'), winter: ramp('93a4b4 b2bfc6 d0d5d3 e6e2d8') };
const GREENS: Record<Season, Col[]> = { fruehling: ramp('3c5a33 5e7f3c 8ca54d c0c96e'), sommer: ramp('26452f 3f6638 648745 98ad58'), herbst: ramp('7a3320 b3552a d98a3c f0bf63'), winter: ramp('4a4440 6d655c 948b7e bdb5a6') };
const EVERGREEN = ramp('1c3430 2c4d3b 43683f 6c8a50');

function blobTree(b: Buf, x: number, y: number, r: number, pal: Col[], seed: number, bare: boolean): void {
  const tr = ramp('33282a 57423a 7a5d4a');
  for (let j = 0; j < r * 1.7; j++) { const w = 1 + Math.round(2.2 * (1 - j / (r * 1.7)) * (r / 24)); b.rect(x - w + Math.sin(j * 0.09 + seed) * 2.5, y - j, w * 2, 1, tr[1]!); b.set(x - w + Math.sin(j * 0.09 + seed) * 2.5, y - j, tr[2]!); }
  if (bare) { for (let i = 0; i < 26; i++) { const a = -Math.PI * (0.08 + 0.84 * hash(seed, i, 1)), l = r * (0.5 + 0.7 * hash(seed, i, 2)), sy = y - r * (0.8 + hash(seed, i, 3) * 0.8); b.line(x, sy, x + Math.cos(a) * l * 0.6, sy + Math.sin(a) * l * 0.4, tr[1]!); b.line(x + Math.cos(a) * l * 0.6, sy + Math.sin(a) * l * 0.4, x + Math.cos(a) * l, sy + Math.sin(a) * l * 0.8, tr[1]!); } return; }
  const cl = Array.from({ length: 11 }, (_, i) => ({ x: x + (hash(seed, i, 5) - 0.5) * r * 2.1, y: y - r * (1.05 + hash(seed, i, 6) * 0.95), r: r * (0.34 + hash(seed, i, 7) * 0.26) })).sort((a, c) => c.y - a.y);
  for (const c of cl) { b.ellipse(c.x, c.y, c.r * 1.3, c.r * 0.72, (px, py, u, v) => (u * u + v * v > 0.7 && hash(px, py) < 0.4 ? 0 : pal[clamp(Math.round(1.2 - v * 1.35 - u * 0.5 + (hash(px >> 1, py, seed) - 0.5) * 1.5), 0, 3)]!)); }
}
function garden(b: Buf, x0: number, w: number, ground: number, bottom: number, season: Season, pos: number): Lamp[] {
  const snow = season === 'winter' && pos > 0.12 && pos < 0.9, lamps: Lamp[] = [], sub = new Buf(w, bottom);
  sub.gradient(0, 0, w, ground, SKY[season], 0.9);
  const hills = season === 'winter' ? ramp('a9b6bd 94a2a6') : ramp('93aeb0 7c9a94');
  for (let i = 0; i < w; i++) { const h1 = 30 + Math.sin(i * 0.013 + 1) * 13 + Math.sin(i * 0.045) * 4, h2 = 17 + Math.sin(i * 0.021 + 4) * 9 + Math.sin(i * 0.09) * 2; sub.rect(i, ground - 26 - h1, 1, h1 + 4, hills[0]!); if (snow && h1 > 36) sub.rect(i, ground - 26 - h1, 1, 3, PAPER[2]!); sub.rect(i, ground - 24 - h2, 1, h2 + 4, hills[1]!); }
  // Bambuszaun
  const bam = ramp('6b5a34 96824a bfaa66 dbcb8c');
  for (let i = 0; i < w; i++) { const k = i % 5; sub.rect(i, ground - 27, 1, 27, bam[k === 0 ? 0 : k === 1 ? 3 : k === 4 ? 1 : 2]!); if ((i * 7) % 5 < 2) sub.set(i, ground - 12 - (Math.floor(i / 5) % 3) * 4, bam[0]!); }
  for (const yy of [ground - 23, ground - 8]) { sub.rect(0, yy, w, 2, bam[1]!); sub.rect(0, yy + 2, w, 1, bam[0]!); for (let i = 3; i < w; i += 20) sub.rect(i, yy, 2, 3, INK); }
  if (snow) for (let i = 0; i < w; i++) sub.rect(i, ground - 28 - Math.round(hash(i >> 2) * 1.4), 1, 2, PAPER[2]!);
  // Bäume dahinter
  blobTree(sub, Math.round(w * 0.16), ground + 3, 40, GREENS[season], 5, season === 'winter');
  blobTree(sub, Math.round(w * 0.88), ground + 4, 46, EVERGREEN, 9, false);
  blobTree(sub, Math.round(w * 0.58), ground + 1, 27, season === 'fruehling' ? ramp('a45a78 d38ba0 efb9c2 fbe3df') : GREENS[season], 14, season === 'winter');
  for (let i = 0; i < 7; i++) { const bx = hash(i, 71) * w; sub.ellipse(bx, ground - 1, 9 + hash(i, 72) * 8, 6 + hash(i, 73) * 4, (px, py, u, v) => (v > 0.3 ? 0 : EVERGREEN[clamp(Math.round(1.1 - v - u * 0.5 + (hash(px, py, i) - 0.5) * 1.5), 0, 3)]!)); }
  // Kies mit geharkten Wellen
  const gr = snow ? ramp('b9c4cb d3dadb e9ebe6 f8f7f0') : ramp('a49c88 bdb59f d3cbb5 e4deca'), stones = [[0.3, 0.42, 26], [0.72, 0.5, 31], [0.52, 0.86, 18]].map(([fx, fy, r]) => [w * fx!, ground + (bottom - ground) * fy!, r!] as const);
  for (let y = ground; y < bottom; y++) for (let x = 0; x < w; x++) {
    let d = 1e9; for (const s of stones) d = Math.min(d, Math.hypot(x - s[0], (y - s[1]) * 2.4) - s[2]);
    const wave = d < 17 ? Math.floor(d) % 4 : Math.floor((y - ground) * 1.0 + Math.sin(x * 0.04) * 1.5 + 100) % 4;
    sub.set(x, y, gr[snow && hash(x >> 2, y) > 0.3 ? 2 : wave === 0 ? 0 : wave === 1 ? 3 : hash(x, y) < 0.18 ? 1 : 2]!);
  }
  for (const s of stones) { sub.ellipse(s[0], s[1], s[2] * 0.96, s[2] * 0.42, (px, py, u, v) => (snow && v < 0.2 ? PAPER[2]! : MOSS.moos![clamp(Math.round(1.5 - v * 1.1 - u * 0.4 + (hash(px, py) - 0.5) * 1.6), 0, 3)]!)); sub.ellipse(s[0] - s[2] * 0.25, s[1] - 5, s[2] * 0.36, s[2] * 0.36, (px, py, u, v) => ramp('3d434a 5c646a 838a8a adb2a8')[clamp(Math.round(1.5 - v * 1.3 - u * 0.8 + (hash(px, py, 9) - 0.5)), 0, 3)]!); }
  for (let y = 0; y < bottom; y++) for (let x = 0; x < w; x++) b.set(x0 + x, y, sub.data[y * w + x]!);
  return lamps;
}

interface Back { buf: Buf; lamps: Lamp[]; amb: (x: number, y: number) => RGB; night: number; lightKey: string; /** Was im Regal steht. Gehört zum Bild und wird mit ihm aufgehoben. */ spots?: Spot[] }
/** So breit ist das Feld rechts in Bildpunkten des Spiels. In kleinen Fenstern braucht es für die Schrift mehr Platz, dann rücken die Räume zusammen. */
export let RAND = 112;
/** So hoch ist die Leiste unten im Bild. Regale enden darüber. */
let FUSS = 0; export const setFuss = (n: number): void => { FUSS = n; };
export const setRand = (n: number) => { RAND = Math.max(112, Math.ceil(n)); };
export const dims = (w: number, h: number) => {
  const aw = w - RAND, inW = Math.round(aw * 0.4), ground = Math.round(h * 0.36);
  return { aw, inW, ground, deck: h - 112 };
};
/** Plätze im Haus: Die Bäume stehen hinten an Fenster und Garten. Erst wenn es eng wird, kommt vorn eine zweite Reihe dazu. */
const ZONE = (w: number, h: number) => { const { inW, aw } = dims(w, h), out = aw - inW; return { fenster: [10, inW - 24], halbschatten: [inW + 10, out * 0.33], sonne: [inW + 14 + out * 0.35, out * 0.36], winterschutz: [inW + 12 + out * 0.73, out * 0.27 - 32] } as Record<string, [number, number]>; };
const NAMES: Record<string, string> = { fenster: 'Fenster', halbschatten: 'Halbschatten', sonne: 'Sonne', winterschutz: 'Winterschutz' };
const perRow = (zw: number) => Math.max(1, Math.floor(zw / 40));
export const secondRow = (g: Game, w: number, h: number) => Object.entries(ZONE(w, h)).some(([l, [, zw]]) => g.trees.filter((t) => t.loc === l).length > perRow(zw));
export function houseSpots(g: Game, w: number, h: number): Spot[] {
  const spots: Spot[] = [], front: Spot[] = [];
  for (const [loc, [zx, zw]] of Object.entries(ZONE(w, h))) {
    const here = g.trees.filter((t) => t.loc === loc), n0 = perRow(zw), back = here.length > n0 ? Math.ceil(here.length / 2) : here.length;
    here.forEach((t, i) => { const isBack = i < back, n = isBack ? back : here.length - back, k = isBack ? i : i - back, sw = zw / n; (isBack ? spots : front).push({ id: 'tree', tree: t.id, x: Math.round(zx + sw * (k + (here.length > n0 ? (isBack ? 0.4 : 0.62) : 0.5))), y: isBack ? h - 106 : h - 54, w: Math.min(56, sw), h: 72, label: `${t.name}, ${NAMES[loc]}` }); });
  }
  return [...spots, ...front];
}
/* ---------- Deko in den Räumen ---------- */
/** Erlaubte Fläche für ein Teil: x von bis, y in ein oder zwei Streifen. Nie über Bäumen, Knöpfen oder Hinweisen. */
export function decoArea(zone: DecoZone, id: string, w: number, h: number): { x0: number; x1: number; ys: [number, number][] } {
  const it = ITEM[id]!, [iw, ih] = it.size!, hw = Math.ceil(iw / 2), d = dims(w, h);
  if (zone === 'haus') { const top = Math.round(h * 0.1) + 6; return { x0: 3 + hw, x1: d.inW - 8 - hw, ys: it.mount === 'decke' ? [[top, top]] : it.mount === 'wand' ? [[top + 3, Math.max(top + 4, d.deck - 40 - ih)]] : [[h - 66, h - 34]] }; }
  if (zone === 'garten') return { x0: d.inW + 8 + hw, x1: Math.max(d.inW + 9 + hw, d.aw - 4 - hw), ys: [[d.ground + 14, d.deck - 3], [h - 62, h - 34]] };
  const t = toko(w, h); return it.mount === 'wand' ? { x0: t.x + 2 + hw, x1: t.x + t.w - 2 - hw, ys: [[32, Math.max(33, t.floor - 12 - ih)]] } : { x0: 6 + hw, x1: d.aw - 6 - hw, ys: [[t.floor + 3, t.floor + 8], [h - 52, h - 34]] };
}
/** Anteil 0 bis 1 in Bildpunkte. In der Tokonoma bleibt die hintere Reihe in der Nische. */
export function decoPos(q: { zone: DecoZone; id: string; x: number; y: number }, w: number, h: number): { x: number; y: number } {
  const a = decoArea(q.zone, q.id, w, h), all = a.ys.reduce((n, [p, r]) => n + r - p, 0) || 1; let v = q.y * all, y = a.ys[0]![0], row = 0;
  for (const [i, [p, r]] of a.ys.entries()) { row = i; if (v <= r - p || i === a.ys.length - 1) { y = p + Math.min(v, r - p); break; } v -= r - p; }
  let x = a.x0 + q.x * (a.x1 - a.x0); if (q.zone === 'toko' && row === 0 && ITEM[q.id]!.mount === 'boden') { const t = toko(w, h), hw = ITEM[q.id]!.size![0] / 2 + 2; x = Math.max(t.x + hw, Math.min(t.x + t.w - hw, x)); }
  return { x: Math.round(x), y: Math.round(y) };
}
/** Umgekehrt: aus einem Punkt im Bild der nächste erlaubte Platz. */
export function decoFrom(zone: DecoZone, id: string, px: number, py: number, w: number, h: number): { x: number; y: number } {
  const a = decoArea(zone, id, w, h), all = a.ys.reduce((n, [p, r]) => n + r - p, 0) || 1; let best = 0, bd = 1e9, sum = 0;
  for (const [p, r] of a.ys) { const y = Math.max(p, Math.min(r, py)), d = Math.abs(y - py); if (d < bd) { bd = d; best = sum + (y - p); } sum += r - p; }
  return { x: Math.max(0, Math.min(1, (px - a.x0) / Math.max(1, a.x1 - a.x0))), y: best / all };
}
export function hitDeco(g: Game, zone: DecoZone[], px: number, py: number, w: number, h: number): number | null {
  const l = g.deko.filter((d) => zone.includes(d.zone)).map((d) => ({ d, p: decoPos(d, w, h) })).sort((a, b) => a.p.y - b.p.y);
  for (const { d, p } of l.reverse()) { const q = dekoBox(d.id, p.x, p.y); if (px >= q.x - 1 && px <= q.x + q.w && py >= q.y - 1 && py <= q.y + q.h) return d.n; } return null;
}
/** Liegendes wie Matten zuerst, dann von hinten nach vorn. */
const FLAT = ['teppich', 'trittsteine', 'koi'];
function drawRoomDeco(b: Buf, g: Game, zones: DecoZone[], s: Scene, night: number, lamps: Lamp[]): void {
  const l = g.deko.filter((d) => zones.includes(d.zone)).map((d) => ({ d, p: decoPos(d, s.w, s.h), f: FLAT.includes(d.id) ? 0 : 1 })).sort((a, c) => a.f - c.f || a.p.y - c.p.y);
  for (const { d, p } of l) {
    const it = ITEM[d.id]!; if (it.mount === 'boden' && !FLAT.includes(d.id) && d.zone !== 'toko') for (let i = -(it.size![0] >> 1) + 1; i < it.size![0] >> 1; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { const c = b.get(p.x + i, p.y - 1 + j); if (c) b.set(p.x + i, p.y - 1 + j, darker(c)); }
    drawDeko(b, d.id, p.x, p.y, { flip: d.flip, time: s.calm ? 0 : s.time, night, mark: s.decoHot === d.n });
    if (it.lively && /lampe|laterne/.test(d.id)) lamps.push({ x: p.x, y: it.mount === 'decke' ? p.y + 16 : p.y - it.size![1] * 0.55, r: 48, power: 0.85 });
  }
}
const darker = (c: Col): Col => (0xff000000 | (((c >> 16) & 255) * 0.72) << 16 | (((c >> 8) & 255) * 0.72) << 8 | ((c & 255) * 0.72)) >>> 0;

function hausBack(b: Buf, g: Game, tick: number, hour: number, two: boolean): Back {
  const { w, h } = b, d = dims(w, h), season = seasonOf(tick), day = daylight(hour), lamps: Lamp[] = []; garden(b, d.inW, w - d.inW, d.ground, d.deck + 4, season, seasonPos(tick)); void g;
  // Engawa
  planks(b, d.inW, d.deck, w - d.inW, h - d.deck, WOOD_L, 11, 3); b.rect(d.inW, d.deck, w - d.inW, 1, WOOD_L[5]!); b.rect(d.inW, d.deck - 1, w - d.inW, 1, WOOD_L[0]!);
  // Innenraum
  plaster(b, 0, 0, d.inW, d.deck); tatami(b, 0, d.deck, d.inW, h - d.deck);
  const wx = 14, ww = d.inW - 30, wy = Math.round(h * 0.17), wh = d.deck - wy - 12;
  shoji(b, wx, wy, ww, wh, 6, 5);
  // Rundes Fenster mit Blick in den Garten
  const cx = wx + ww * 0.5, cy = wy + wh * 0.45, r = Math.min(ww * 0.3, wh * 0.36);
  b.ellipse(cx, cy, r + 3, r + 3, WOOD[1]!); b.ellipse(cx, cy, r + 2, r + 2, WOOD[3]!);
  const view = new Buf(b.w, b.h); view.data.set(b.data); b.ellipse(cx, cy, r, r, (x, y) => view.get(d.inW + Math.round((w - d.inW) * 0.05) + (x - wx), y + Math.round(d.ground - cy - 2)) || PAPER[1]!);
  // Die Lampe im Zimmer hellt den Garten hinter dem Fenster nicht auf
  if (day.night > 0.05) for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) { const c = b.get(x, y); b.set(x, y, ((0xff000000 | (((c >> 16) & 255) * Math.min(1, day.out[2])) << 16 | (((c >> 8) & 255) * Math.min(1, day.out[1])) << 8 | ((c & 255) * Math.min(1, day.out[0]))) >>> 0)); }
  b.rect(cx - 0.5, cy - r, 1, r * 2, WOOD[1]!); b.rect(cx - r, cy, r * 2, 1, WOOD[1]!);
  beam(b, 0, Math.round(h * 0.1), d.inW, 6); beam(b, 0, d.deck - 5, d.inW, 5);
  b.gradient(0, 0, d.inW, Math.round(h * 0.1), ramp('8f7f66 b5a283'), 1);
  // Dach, Pfosten und Bambusrollo
  b.rect(d.inW, 0, w - d.inW, 14, WOOD[1]!); for (let x = d.inW; x < w; x += 16) { b.rect(x + 5, 0, 5, 14, WOOD[2]!); b.rect(x + 5, 0, 1, 14, WOOD[3]!); } beam(b, d.inW, 14, w - d.inW, 7);
  const out = d.aw - d.inW, hx = d.inW + 10, hw = Math.round(out * 0.33), blind = ramp('7a6638 a18a50 c4ae70');
  for (let y = 21; y < Math.round(h * 0.33); y++) for (let x = hx; x < hx + hw; x++) b.set(x, y, blind[y % 3 === 0 ? 0 : (x - hx) % 24 < 1 ? 0 : hash(x >> 4, y) > 0.6 ? 2 : 1]!); b.rect(hx, Math.round(h * 0.33), hw, 2, WOOD[1]!);
  // Winterschutz: verglaste Kiste
  const gx = Math.round(d.inW + 16 + out * 0.73), gw = d.aw - gx - 4, gy = h - 172, gb = two ? h - 38 : h - 88;
  for (let y = gy; y < gb; y++) for (let x = gx; x < gx + gw; x++) if ((x + y) % 61 < 2) b.set(x, y, PAPER[1]!);
  for (const x of [gx, gx + gw - 4]) beam(b, x, gy, 4, gb - gy, WOOD_L); beam(b, gx - 2, gy - 4, gw + 4, 5, WOOD_L); b.rect(gx + 4, gy + 40, gw - 8, 1, WOOD_L[1]!);
  beam(b, d.inW - 4, 0, 9, h, WOOD); beam(b, Math.round(d.inW + 11 + out * 0.345), 21, 6, d.deck - 18, WOOD);
  // Bänke
  const bench = (x: number, y: number, bw: number) => { b.rect(x, y, bw, 5, WOOD_L[3]!); b.rect(x, y, bw, 1, WOOD_L[5]!); b.rect(x, y + 4, bw, 1, WOOD_L[0]!); for (const lx of [x + 4, x + bw - 8]) { b.rect(lx, y + 5, 4, 11, WOOD_L[1]!); b.rect(lx, y + 5, 1, 11, WOOD_L[3]!); } for (let i = 0; i < bw; i++) if (hash(i >> 1, y) < 0.8) b.set(x + i, y + 16, WOOD_L[1]!); };
  for (const y of two ? [h - 95, h - 43] : [h - 95]) { bench(8, y, d.inW - 22); bench(d.inW + 10, y, Math.round(out * 0.33)); bench(Math.round(d.inW + 19 + out * 0.35), y, Math.round(out * 0.355)); bench(gx + 4, y, gw - 8); }
  lantern(b, d.inW + Math.round(out * 0.34) + 24, 29); lantern(b, Math.round(d.inW * 0.9), Math.round(h * 0.1) + 14, 0.9);
  lamps.push({ x: d.inW + Math.round(out * 0.34) + 24, y: 38, r: 150, power: 0.75 }, { x: d.inW * 0.55, y: h * 0.36, r: 170, power: 0.95 });
  const inn: RGB = [Math.max(0.62, day.out[0]), Math.max(0.56, day.out[1]), Math.max(0.6, day.out[2])];
  return { buf: b, lamps, amb: (x) => (x < d.inW + 5 ? inn : day.out), night: day.night, lightKey: '' };
}
/** Regale der Werkstatt. Zeilen sind die Oberkanten der Bretter. */
export const WORK = { left: { x: 8, w: 92, y0: 30, rows: [82, 119, 153, 195] }, right: (w: number) => ({ x: w - RAND - 98, w: 92, y0: 30, rows: [66, 101, 136, 195] }) };
const POTS = ITEMS.filter((i) => i.kind === 'schale').map((i) => i.id);
export const potList = (g: Game) => POTS.filter((id) => id === 'becher' || (g.items[id] ?? 0) > 0);
/** Alles, was in den Regalen steht und in die Hand genommen werden kann. */
export function workSpots(g: Game, page: number, w: number): Spot[] {
  const L = WORK.left, R = WORK.right(w), out: Spot[] = [], row = (r: { x: number; w: number }, y: number, h: number, ids: string[], pad = 0) => ids.forEach((id, i) => { const cw = (r.w - 6 - pad * 2) / Math.max(ids.length, 1); out.push({ id, x: Math.round(r.x + 3 + pad + cw * (i + 0.5)), y, w: Math.min(cw, 60), h, label: '' }); });
  row(L, L.rows[0]!, 44, ['kanne']); row(L, L.rows[1]!, 30, ['schere', 'zange', 'jinzange', 'drahtschere']); row(L, L.rows[2]!, 26, ['draht1', 'draht2', 'draht3']); row(L, L.rows[3]!, 30, ['paste', 'duenger', 'spray', 'tuch']);
  const pots = potList(g), n = Math.max(1, Math.ceil(pots.length / 3)), at = ((page % n) + n) % n; row(R, R.rows[0]!, 30, pots.slice(at * 3, at * 3 + 3), n > 1 ? 7 : 0);
  if (n > 1) { out.push({ id: 'pots:-1', x: R.x + 5, y: R.rows[0]! - 8, w: 9, h: 16, label: '' }, { id: 'pots:1', x: R.x + R.w - 5, y: R.rows[0]! - 8, w: 9, h: 16, label: '' }); }
  row(R, R.rows[1]!, 24, ['akadama', 'bims', 'lava', 'netz']); row(R, R.rows[2]!, 24, SPECIES_IDS.filter((s) => (g.seeds[s] ?? 0) > 0).map((s) => 'samen_' + s));
  out.push({ id: 'kiste', x: R.x + 27, y: R.rows[3]!, w: 48, h: 36, label: '' }); [...new Set(g.coldbox.filter((c) => c.ticks >= 48).map((c) => c.species))].slice(0, 2).forEach((s, i) => out.push({ id: 'kalt_' + s, x: R.x + 62 + i * 17, y: R.rows[3]!, w: 16, h: 24, label: '' })); return out;
}
/** Wie viel davon da ist. Werkzeug zählt nicht herunter. */
export const workCount = (g: Game, id: string): number => (id === 'kiste' || id.startsWith('pots:') || id === 'becher' ? 1 : id.startsWith('samen_') ? g.seeds[id.slice(6) as SpeciesId] ?? 0 : id.startsWith('kalt_') ? g.coldbox.filter((c) => c.species === id.slice(5) && c.ticks >= 48).length : g.items[id] ?? 0);
const DIGIT = ['###,#.#,#.#,#.#,###', '.#.,##.,.#.,.#.,###', '###,..#,###,#..,###', '###,..#,.##,..#,###', '#.#,#.#,###,..#,..#', '###,#..,###,..#,###', '###,#..,###,#.#,###', '###,..#,.#.,.#.,.#.', '###,#.#,###,#.#,###', '###,#.#,###,..#,###'].map((x) => x.split(','));
/** Kleines Papierschild mit einer Zahl. */
export function tag(b: Buf, x: number, y: number, n: number): void { const t = String(n), w = t.length * 4 + 1; b.rect(x - (w >> 1) - 1, y - 1, w + 2, 9, WOOD[0]!); b.rect(x - (w >> 1), y, w, 7, PAPER[2]!); [...t].forEach((c, i) => DIGIT[+c]!.forEach((r, j) => { for (let k = 0; k < 3; k++) if (r[k] === '#') b.set(x - (w >> 1) + 1 + i * 4 + k, y + 1 + j, INK); })); }
export function drawKiste(b: Buf, x: number, y: number, full: number): void { const ice = ramp('4b6a72 6f929a a5c4c6 dcecea'); b.rect(x - 24, y - 24, 48, 24, ice[1]!); b.frame(x - 24, y - 24, 48, 24, ice[0]!); b.rect(x - 22, y - 22, 1, 20, ice[2]!); b.rect(x - 26, y - 30, 52, 7, ice[2]!); b.rect(x - 26, y - 30, 52, 1, ice[3]!); b.rect(x - 26, y - 24, 52, 1, ice[0]!); b.rect(x - 4, y - 25, 8, 4, WOOD[1]!); for (const [i, j] of [[0, -4], [0, 4], [-4, 0], [4, 0], [-3, -3], [3, 3], [-3, 3], [3, -3], [0, 0], [0, -2], [0, 2], [-2, 0], [2, 0]] as const) b.set(x - 11 + i, y - 11 + j, ice[3]!); for (let i = 0; i < Math.min(6, full); i++) b.rect(x + 3 + (i % 3) * 6, y - 17 + Math.floor(i / 3) * 8, 4, 6, PAPER[2]!); }
/** Ein Gegenstand im Regal oder in der Hand. */
export function drawWare(b: Buf, id: string, x: number, y: number): void { const s = id.replace('kalt_', 'samen_'), it = ITEM[s]; if (s.startsWith('samen_')) drawToolIcon(b, s, x, y); else if (it?.pot) { const k = Math.min(0.62, 27 / it.pot.w), ps = potSize(id, k); drawPot(b, x, y - ps.h - potRim(ps.w), id, k, { empty: true, seed: 3 }); } else drawItem(b, id, x, y); }
function drawShelfItem(b: Buf, id: string, x: number, y: number, hot: boolean, ghost: boolean): void {
  const t = new Buf(76, 64), X = 38, Y = 58; drawWare(t, id, X, Y); const dy = hot ? -3 : 0; if (hot) b.rect(x - 8, y - 1, 16, 1, WOOD[0]!);
  for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) { const c = t.data[j * t.w + i]!, px = x - X + i, py = y - Y + j + dy; if (c) { if (!ghost) b.set(px, py, c); else if ((i + j) % 2 === 0) b.set(px, py, WOOD[3]!); } else if (hot && (t.get(i - 1, j) || t.get(i + 1, j) || t.get(i, j - 1) || t.get(i, j + 1))) b.set(px, py, PAPER[2]!); }
}
function drawWork(b: Buf, g: Game, s: Scene): void {
  const q = s.work!; for (const p of workSpots(g, q.page, s.w)) {
    const n = workCount(g, p.id), hot = q.hot === p.id; if (p.id === 'kiste') { if (hot) b.rect(p.x - 27, p.y - 32, 54, 32, PAPER[2]!); drawKiste(b, p.x, p.y - (hot ? 1 : 0), g.coldbox.filter((c) => c.ticks < 48).length); continue; }
    if (p.id.startsWith('pots:')) { const d = p.id.endsWith('-1') ? -1 : 1, c = hot ? PAPER[2]! : WOOD[5]!; for (let i = 0; i < 5; i++) b.rect(p.x + (d < 0 ? -2 + i : 2 - i), p.y - 6 - i, 1, 1 + i * 2, c); continue; }
    const inHand = q.hand === p.id && (ITEM[p.id]?.kind === 'werkzeug' || n <= 1); if (!inHand) drawShelfItem(b, p.id, p.x, p.y, hot && !q.hand, n < 1);
    if (n > 0 && ITEM[p.id]?.kind !== 'werkzeug' && p.id !== 'becher') tag(b, p.x, p.y - 2, n);
  }
}
function werkstattBack(b: Buf, _g: Game, tick: number, hour: number): Back {
  const { w, h } = b, day = daylight(hour), bench = h - 74;
  plaster(b, 0, 0, w, bench, 7); planks(b, 0, bench - 46, w, 46, WOOD, 15, 7); beam(b, 0, bench - 50, w, 5); 
  beam(b, 0, 0, w, 10);
  const ww = Math.min(168, w - RAND - 212), wx = Math.round((w - RAND) / 2 - ww / 2), wy = 20, wh = Math.round(h * 0.44);
  const sub = new Buf(ww * 2, h); garden(sub, 0, ww * 2, wy + wh - 18, h, seasonOf(tick), seasonPos(tick)); b.rect(wx - 4, wy - 4, ww + 8, wh + 8, WOOD[1]!); for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) b.set(wx + x, wy + y, sub.get(x + 30, y + wy));
  for (let i = 0; i <= 3; i++) b.rect(wx + Math.round((i * ww) / 3) - 1, wy, 2, wh, WOOD[2]!); b.rect(wx, wy + Math.round(wh * 0.5), ww, 2, WOOD[2]!); b.frame(wx - 4, wy - 4, ww + 8, wh + 8, WOOD[3]!); b.rect(wx - 6, wy + wh + 3, ww + 12, 4, WOOD_L[4]!);
  for (const r of [WORK.left, WORK.right(w)]) { b.rect(r.x, r.y0, r.w, bench - r.y0, WOOD[1]!); for (let y = r.y0; y < bench; y++) for (let i = 3; i < r.w - 3; i++) if (hash(i >> 2, y >> 3, 6) < 0.1) b.set(r.x + i, y, WOOD[0]!); for (const y of r.rows) if (y < bench - 4) { b.rect(r.x, y, r.w, 4, WOOD[3]!); b.rect(r.x, y, r.w, 1, WOOD[5]!); b.rect(r.x, y + 3, r.w, 1, WOOD[0]!); } beam(b, r.x - 3, r.y0 - 4, 5, bench - r.y0 + 4, WOOD); beam(b, r.x + r.w - 2, r.y0 - 4, 5, bench - r.y0 + 4, WOOD); beam(b, r.x - 5, r.y0 - 6, r.w + 10, 6, WOOD); }
  // Arbeitstisch
  b.rect(0, bench, w, h - bench, WOOD[2]!); planks(b, 0, bench, w, 34, WOOD_L, 12, 5); b.rect(0, bench, w, 1, WOOD_L[5]!); b.rect(0, bench + 34, w, 3, WOOD[0]!); planks(b, 0, bench + 37, w, h - bench - 37, WOOD, 11, 2);
  lantern(b, wx + 14, 24);
  return { buf: b, lamps: [{ x: wx + 14, y: 36, r: 230 }, { x: 60, y: h * 0.4, r: 170, power: 0.7 }, { x: w - 160, y: h * 0.5, r: 150, power: 0.7 }], amb: (x, y) => (x > wx && x < wx + ww && y > wy && y < wy + wh ? day.out : [Math.max(0.66, day.out[0]), Math.max(0.6, day.out[1]), Math.max(0.6, day.out[2])]), night: day.night, lightKey: '' };
}
export const toko = (w: number, h: number) => { const cx = Math.round((w - RAND) * 0.5); return { cx, x: cx - 92, w: 184, floor: h - 74, slots: [{ x: cx + 22, y: h - 78 }, { x: cx - 134, y: h - 40 }, { x: cx + 136, y: h - 40 }] }; };
function ausstellungBack(b: Buf, _g: Game, _tick: number, hour: number): Back {
  const { w, h } = b, day = daylight(hour), t = toko(w, h), fl = h - 62;
  plaster(b, 0, 0, w, fl, 5); tatami(b, 0, fl, w, h - fl);
  shoji(b, -40, 34, t.x + 4, fl - 40, 4, 6); shoji(b, t.x + t.w + 36, 34, w, fl - 40, 9, 6);
  // Nische
  const niche = ramp('7a7a5c 8c8b69 9d9b77 aeab86'); for (let y = 20; y < t.floor; y++) for (let x = t.x; x < t.x + t.w; x++) { const r = hash(x, y, 2), e = Math.min(x - t.x, t.x + t.w - x, (y - 20) * 1.2); b.set(x, y, niche[clamp((e < 12 ? 0 : 1) + (e < 26 && r < 0.5 ? 0 : 1) + (r > 0.93 ? 1 : r < 0.05 ? -1 : 0), 0, 3)]!); }
  b.rect(t.x, t.floor, t.w, 12, WOOD[3]!); planks(b, t.x, t.floor, t.w, 9, WOOD.slice(1), 9, 4); b.rect(t.x, t.floor, t.w, 1, WOOD[5]!); beam(b, t.x - 8, t.floor + 9, t.w + 16, 7);
  beam(b, 0, 14, w, 8); beam(b, 0, 28, t.x, 4); beam(b, t.x + t.w, 28, w, 4); beam(b, 0, fl - 4, t.x - 4, 4); beam(b, t.x + t.w + 8, fl - 4, w, 4);
  // Tokobashira, der besondere Pfosten
  beam(b, t.x - 8, 14, 9, h - 72); for (let y = 22; y < h - 60; y++) { const o = Math.round(Math.sin(y * 0.07) * 1.6); b.rect(t.x + t.w + o, y, 10, 1, WOOD[3]!); b.set(t.x + t.w + o, y, WOOD[5]!); b.rect(t.x + t.w + 8 + o, y, 2, 1, WOOD[1]!); if (y % 37 === 5) b.ellipse(t.x + t.w + 4 + o, y, 2, 1.4, WOOD[1]!); }
  b.gradient(0, 0, w, 14, ramp('54402f 6d5540'), 1);
  for (const s of t.slots.slice(1)) { table(b, s.x, h - 22, 52, 'tisch_nuss'); }
  lantern(b, t.x - 34, 44); lantern(b, t.x + t.w + 46, 44);
  const inn: RGB = [Math.max(0.6, day.out[0]), Math.max(0.55, day.out[1]), Math.max(0.58, day.out[2])];
  return { buf: b, lamps: [{ x: t.x - 34, y: 56, r: 170 }, { x: t.x + t.w + 46, y: 56, r: 170 }, { x: t.cx, y: h * 0.5, r: 150, power: 0.85 }], amb: () => inn, night: day.night, lightKey: '' };
}
/** Verteilt Ware von links nach rechts auf die Bretter. */
function shelves(b: Buf, x: number, w: number, ids: string[], n: number, y0: number, y1: number): Spot[] {
  const spots: Spot[] = [], step = (y1 - y0) / n, wide = (id: string) => { const it = ITEM[id]; return Math.max(24, id.startsWith('rolle_') ? 30 : it?.size?.[0] ?? (it?.pot ? 42 : 26)) + 6; };
  b.rect(x, y0 - 6, w, y1 - y0 + 6, WOOD[1]!); for (let y = y0; y < y1; y++) for (let i = 4; i < w - 4; i++) if (hash(i >> 2, y >> 3, 6) < 0.12) b.set(x + i, y, WOOD[0]!);
  const rows: string[][] = Array.from({ length: n }, () => []), total = ids.reduce((k, id) => k + wide(id), 0), cap = Math.max(w - 14, 1), aim = Math.min(cap, Math.max(total / n, cap * 0.55)); let r = 0, used = 0;
  for (const id of ids) { if (used + wide(id) > cap || (used > 0 && used + wide(id) * 0.5 > aim && r < n - 1)) { if (r < n - 1) { r++; used = 0; } } rows[r]!.push(id); used += wide(id); }
  rows.forEach((l, k) => { const y = Math.round(y0 + step * (k + 1)) - 4; b.rect(x, y, w, 4, WOOD[3]!); b.rect(x, y, w, 1, WOOD[5]!); b.rect(x, y + 3, w, 1, WOOD[0]!); const sum = l.reduce((a, id) => a + wide(id), 0), f = Math.min(1, cap / Math.max(1, sum)), gap = Math.max(0, (cap - sum * f) / (l.length + 1)); let at = x + 7 + gap; for (const id of l) { const cw = wide(id) * f; spots.push({ id, x: Math.round(at + cw / 2), y, w: cw, h: step - 6, label: '' }); at += cw + gap; } });
  beam(b, x - 4, y0 - 10, 6, y1 - y0 + 16, WOOD); beam(b, x + w - 2, y0 - 10, 6, y1 - y0 + 16, WOOD); beam(b, x - 6, y0 - 12, w + 12, 6, WOOD); return spots;
}
const stand = (b: Buf, id: string, x: number, y: number, hot: boolean) => { if (hot) b.rect(x - 14, y - 1, 28, 1, PAPER[2]!); if (id.startsWith('rolle_')) drawRolled(b, id, x, y - (hot ? 2 : 0)); else if (id.startsWith('samen_')) drawToolIcon(b, id, x, y - (hot ? 2 : 0)); else drawItem(b, id, x, y - (hot ? 2 : 0)); };
export const lagerSpots: { spots: Spot[] } = { spots: [] };
/** Rubriken für Lager und Laden. */
export type Cat = 'pflege' | 'schalen' | 'samen' | 'baum' | 'toko' | 'haus' | 'garten';
export const CATS: [Cat, string][] = [['samen', 'Samen'], ['pflege', 'Pflege'], ['schalen', 'Schalen'], ['baum', 'Am Baum'], ['toko', 'Tokonoma'], ['haus', 'Haus'], ['garten', 'Garten']];
export const inCat = (id: string, c: Cat): boolean => { if (id.startsWith('samen_')) return c === 'samen'; const it = ITEM[id]!; return it.kind === 'deko' ? it.zone === c : it.kind === 'schale' ? c === 'schalen' : it.kind === 'tisch' ? c === 'toko' : c === 'pflege'; };
export const ownedIn = (g: Game, c: Cat): string[] => (c === 'samen' ? SPECIES_IDS.filter((s) => (g.seeds[s] ?? 0) > 0).map((s) => 'samen_' + s) : ITEMS.filter((i) => (g.items[i.id] ?? 0) > 0 && inCat(i.id, c)).map((i) => i.id));
export const offersIn = (g: Game, c: Cat): string[] => (c === 'samen' ? shopOffer(g).seeds.map((s) => 'samen_' + s) : shopOffer(g).items.filter((i) => inCat(i.id, c)).map((i) => i.id));
function lagerBack(b: Buf, g: Game, _t: number, hour: number, cat: Cat): Back {
  const { w, h } = b, day = daylight(hour); plaster(b, 0, 0, w, h - 34, 9); planks(b, 0, h - 34, w, 34, WOOD, 12, 8); beam(b, 0, 0, w, 10); for (let x = 30; x < w; x += 90) beam(b, x, 10, 7, h - 44);
  const spots = shelves(b, 22, w - RAND - 48, ownedIn(g, cat), 3, 34, h - Math.max(36, FUSS + 6)); lantern(b, w - RAND - 22, 24, 1, 15);
  return { buf: b, lamps: [{ x: w - 134, y: 36, r: 300 }, { x: w * 0.3, y: h * 0.5, r: 240, power: 0.7 }], amb: () => [Math.max(0.7, day.out[0]), Math.max(0.64, day.out[1]), Math.max(0.62, day.out[2])], night: Math.max(0.12, day.night), lightKey: '', spots };
}
/** Bei den Samen ist das Regal halb leer, darum steht dort auch die Pflegeware. */
const onShelf = (g: Game, c: Cat) => (c === 'samen' ? [...offersIn(g, c), ...offersIn(g, 'pflege')].slice(0, 13) : offersIn(g, c));
export const shopSpots: { spots: Spot[] } = { spots: [] };
function ladenBack(b: Buf, g: Game, _t: number, hour: number, cat: Cat): Back {
  const { w, h } = b, day = daylight(hour), aw = w - RAND; plaster(b, 0, 0, w, h - 40, 12); planks(b, 0, h - 40, w, 40, WOOD_L, 12, 11); beam(b, 0, 0, w, 10);
  const sw = Math.round(aw * 0.46); const spots = shelves(b, aw - sw - 12, sw, onShelf(g, cat), 3, 36, h - Math.max(38, FUSS + 6));
  noren(b, 14, 20, Math.round(aw * 0.42), 34, 5, '5a2424 7d3230 a04a42');
  lantern(b, Math.round(aw * 0.455), 24, 1.1);
  return { buf: b, lamps: [{ x: aw * 0.455, y: 40, r: 260 }, { x: aw * 0.24, y: h * 0.55, r: 190, power: 0.85 }], amb: () => [Math.max(0.7, day.out[0]), Math.max(0.62, day.out[1]), Math.max(0.6, day.out[2])], night: Math.max(0.1, day.night), lightKey: '', spots };
}
/** Linke Kante des Ladenregals */
export const shopLeft = (w: number) => { const aw = w - RAND; return aw - Math.round(aw * 0.46) - 18; };
export const merchantAt = (w: number, h: number) => ({ x: Math.round((w - RAND) * 0.24), y: h - 96 });
/** Der Händler Herr Tanuma: eigene Figur mit Strohhut, Brille und Weste. */
export function merchant(b: Buf, x: number, y: number, time: number, react = 9): void {
  const nod = react < 0.9 ? Math.round(Math.sin((react / 0.9) * Math.PI) * 4) : 0, br = Math.round(Math.sin(time * 1.1) * 0.6), skin = ramp('8a5a44 b98061 d9a783 edc7a4'), vest = ramp('2f3b34 46574a 627764'), shirt = ramp('9a8c78 c4b69c e2d6bd'), hat = ramp('7a5f30 a8874a cfb06c e8d196'), hair = ramp('a39f9c d4d0c8 f2efe6');
  y += br;
  // Eine Hand grüßt, wenn man ihn anspricht
  if (react < 1.8) { const w = Math.round(Math.sin(react * 11) * 2); for (let j = 0; j < 17; j++) b.rect(x + 20 + (j >> 2) - 2, y + 14 - j, 7, 1, shirt[j % 5 === 0 ? 0 : 1]!); b.ellipse(x + 26 + w, y - 6, 3.6, 4, (_x, _y, u, v) => skin[clamp(Math.round(2 - u - v), 0, 3)]!); for (const i of [-3, -1, 1, 3]) b.rect(x + 26 + w + i, y - 12 + Math.abs(i >> 1), 1, 4, skin[2]!); }
  b.ellipse(x, y + 24, 25, 31, (_x, _y, u, v) => (v > 0.75 ? 0 : (Math.abs(u) > 0.62 ? shirt : vest)[clamp(Math.round(1.2 - u * 0.9 - v * 0.4), 0, 2)]!));
  for (let i = 0; i < 17; i++) { b.set(x - 6 + i * 0.35, y - 4 + i, shirt[2]!); b.set(x - 5 + i * 0.35, y - 4 + i, shirt[1]!); b.set(x + 6 - i * 0.35, y - 4 + i, shirt[2]!); }
  y += nod;
  b.ellipse(x, y - 17, 11.5, 13, (px, py, u, v) => skin[clamp(Math.round(2.2 - u * 1.1 - v * 0.7 + (hash(px, py) > 0.97 ? -1 : 0)), 0, 3)]!);
  b.ellipse(x - 12, y - 15, 2, 3, skin[2]!); b.ellipse(x + 12, y - 15, 2, 3, skin[1]!);
  for (let i = -8; i <= 8; i++) { const l = 13 - Math.abs(i) * 0.75; for (let j = 0; j < l; j++) b.set(x + i + (hash(i, 4) < 0.4 && j > l - 3 ? 1 : 0), y - 9 + j, hair[i > 4 ? 0 : (i + j) % 4 === 0 ? 0 : i < -2 ? 2 : 1]!); }
  b.rect(x - 5, y - 9, 10, 1, hair[0]!); if (react < 3 && Math.sin(react * 14) > 0) b.rect(x - 2, y - 7, 5, 2, ramp('5a2a24')[0]!); else b.rect(x - 2, y - 7, 5, 1, skin[0]!);
  const blink = time % 5 < 0.18; for (const s of [-1, 1]) { b.ellipse(x + s * 5, y - 17, 3.4, 3.2, (_x, _y, u, v) => (u * u + v * v > 0.52 ? INK : hex('#f1e6cf'))); b.rect(x + s * 5 - 1, y - (blink ? 17 : 18), 2, blink ? 1 : 2, INK); b.rect(x + s * 5 - 3, y - 23, 6, 1, hair[1]!); } b.rect(x - 1, y - 18, 2, 1, INK); b.rect(x - 1, y - 14, 3, 3, skin[1]!); b.rect(x - 1, y - 14, 2, 2, skin[3]!);
  for (let j = 0; j < 12; j++) { const hw = Math.round(3 + j * 1.95); for (let i = -hw; i <= hw; i++) b.set(x + i, y - 38 + j, hat[clamp(Math.round(2.2 - (i / hw) * 1.1 + ((i * 2 + j) % 5 === 0 ? -0.9 : 0)), 0, 3)]!); } b.rect(x - 24, y - 26, 49, 1, hat[0]!);
}
export function counter(b: Buf, w: number, h: number): void {
  const aw = w - RAND, cw = Math.round(aw * 0.47), y = h - 70; planks(b, 6, y + 6, cw, 58, WOOD, 58, 3); for (let i = 0; i < 5; i++) b.rect(6 + Math.round((i * cw) / 5), y + 6, 2, 58, WOOD[0]!); b.rect(2, y, cw + 8, 7, WOOD_L[3]!); b.rect(2, y, cw + 8, 1, WOOD_L[5]!); b.rect(2, y + 6, cw + 8, 1, WOOD_L[0]!);
  b.rect(16, y - 8, 22, 8, WOOD[3]!); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) b.rect(18 + i * 3 + (r ? i % 2 : 0), y - 6 + r * 3, 2, 2, WOOD[5]!); drawDeko(b, 'daruma', cw - 14, y);
}
function baumBack(b: Buf, _g: Game, tick: number, hour: number, t: Tree | undefined): Back {
  const { w, h } = b, day = daylight(hour), sill = h - 74, inside = !t || t.loc === 'fenster' || t.loc === 'tokonoma';
  const lamps: Lamp[] = [];
  if (inside) {
    plaster(b, 0, 0, w, sill, 21); shoji(b, -30, 24, Math.round(w * 0.3), sill - 24, 4, 7); const x = Math.round(w * 0.3), ww = Math.round(w * 0.42); const sub = new Buf(ww, h); garden(sub, 0, ww, Math.round(h * 0.55), h, seasonOf(tick), seasonPos(tick)); soften(sub);
    b.rect(x - 5, 20, ww + 10, sill - 20, WOOD[2]!); for (let y = 25; y < sill; y++) for (let i = 0; i < ww; i++) b.set(x + i, y, sub.get(i, y)); for (const f of [0.5]) b.rect(x + ww * f - 1, 25, 3, sill - 25, WOOD[2]!); shoji(b, x + ww + 5, 24, w, sill - 24, 8, 7); beam(b, 0, 12, w, 9);
  } else {
    garden(b, 0, w, Math.round(h * 0.52), h, seasonOf(tick), seasonPos(tick)); soften(b); beam(b, 0, 0, w, 11);
    if (t.loc === 'halbschatten') { const blind = ramp('7a6638 a18a50 c4ae70'); for (let y = 11; y < 42; y++) for (let x = 0; x < w; x++) b.set(x, y, blind[y % 3 === 0 ? 0 : x % 40 === 0 ? 0 : hash(x >> 4, y) > 0.6 ? 2 : 1]!); b.rect(0, 42, w, 2, WOOD[1]!); }
    if (t.loc === 'winterschutz') { for (let y = 11; y < sill; y++) for (let x = 0; x < w; x++) if ((x + y) % 60 < 5) b.set(x, y, PAPER[2]!); for (let x = 40; x < w; x += 130) beam(b, x, 11, 5, sill - 11, WOOD_L); }
    lantern(b, 34, 52, 1, t.loc === 'halbschatten' ? 8 : 41); lamps.push({ x: 34, y: 62, r: 190, power: 0.8 });
  }
  planks(b, 0, sill, w, h - sill, WOOD_L, 12, 6); b.rect(0, sill, w, 1, WOOD_L[5]!); b.rect(0, sill - 1, w, 1, WOOD_L[0]!);
  lamps.push({ x: (w - RAND) / 2, y: h * 0.45, r: 170, power: 0.9 });
  const inn: RGB = [Math.max(0.64, day.out[0]), Math.max(0.58, day.out[1]), Math.max(0.62, day.out[2])], mid: RGB = [Math.max(0.5, day.out[0]), Math.max(0.52, day.out[1]), Math.max(0.72, day.out[2])];
  return { buf: b, lamps, amb: () => (inside ? inn : mid), night: day.night, lightKey: '' };
}
/** Legt hellen Dunst über den Hintergrund, damit der Baum davor klar steht. */
function soften(b: Buf): void {
  const haze = hex('#e9e2cc'); for (let i = 0; i < b.data.length; i++) { const c = b.data[i]!; if (!c) continue; const m = (s: number) => Math.round((((c >> s) & 255) * 0.5 + ((haze >> s) & 255) * 0.5) / 12) * 12; b.data[i] = (0xff000000 | (Math.min(255, m(16)) << 16) | (Math.min(255, m(8)) << 8) | Math.min(255, m(0))) >>> 0; }
}

export interface Scene { room: Room; w: number; h: number; hour: number; time: number; tree?: Tree; still?: Tree; view?: Partial<TreeView>; calm?: boolean; hover?: Spot | null; guide?: [number, number][] | null; cat?: Cat; decoHot?: number | null; potHot?: number | null; react?: number; work?: { page: number; hot: string | null; hand: string | null; fall: { kind: string; t: number } | null; prep: Prep | null } | null; fx?: (b: Buf) => void }
const backs = new Map<string, Back>(); const light = new Light();
/** Kleines Holzschild mit dem Bild der Art, solange noch nichts gekeimt ist. */
export function seedSign(b: Buf, x: number, top: number, k: number, s: Tree['species']): void {
  const X = Math.round(x + potSize('anzucht', k).w * 0.2), H = Math.round(22 * k), w = Math.round(13 * k), h = Math.round(11 * k), y = top - H + 2; b.rect(X - 1, y + h, 3, H - h, INK); b.rect(X, y + h, 1, H - h - 1, WOOD_L[3]!);
  b.rect(X - (w >> 1) - 1, y, w + 2, h, INK); b.rect(X - (w >> 1), y - 1, w, h + 2, INK); b.rect(X - (w >> 1), y, w, h, PAPER[2]!); b.rect(X - (w >> 1), y + h - 1, w, 1, PAPER[1]!); const c = LEAF_SIGN[s] ?? LEAF_SIGN.ulme!; b.ellipse(X, y + h * 0.4, w * 0.26, h * 0.26, c[1]!); b.set(X - 1, Math.round(y + h * 0.3), c[2]!); b.rect(X, y + Math.round(h * 0.6), 1, Math.max(1, Math.round(h * 0.25)), WOOD[4]!);
}
const LEAF_SIGN: Record<string, ReturnType<typeof ramp>> = { ulme: ramp('4f7a35 7ba04a a8c46a'), ficus: ramp('2f6b3c 4c9150 86bb6c'), wacholder: ramp('35645a 55877a 8ab3a0'), kiefer: ramp('2c5a44 3f7a58 78a67c'), ahorn: ramp('9a3326 c8553a e58a5a'), ginkgo: ramp('b58a22 dcb23c f2d878'), kirsche: ramp('b8667e e39bb0 f8d2da') };
let out = new Buf(1, 1);
export const treeBase = (w: number, h: number, room: Room, t: Tree, k: number) => { const cx = Math.round((w - RAND) / 2), stand = room === 'werkstatt' ? h - 64 : h - 62, low = geometry(t).minY < -20 ? Math.min(46, -geometry(t).minY * k * 0.8) : 0; const ps = potSize(t.pot, k); return { cx, cy: Math.round(stand - low - ps.h - potRim(ps.w)), stand, low }; };
/** Größe, in der der Baum ganz ins Bild passt. */
export const bigScale = (h: number, t: Tree) => { const g = geometry(t), need = Math.max(70, g.height + 16) + 42; return h - 98 >= need * 1.5 && t.phase < 3 ? 1.5 : h - 98 >= need ? 1 : Math.max(0.6, (h - 98) / need); };

export function render(g: Game, s: Scene): Buf {
  const { w, h, room } = s; if (out.w !== w || out.h !== h) { out = new Buf(w, h); backs.clear(); }
  const hb = Math.floor(s.hour * 4) / 4, sp = Math.floor(seasonPos(g.tick) * 8), cat = s.cat ?? 'pflege', two = room === 'haus' && secondRow(g, w, h), key = [room, RAND, seasonOf(g.tick), sp, hb, two, room === 'lager' ? cat + ownedIn(g, cat).join() : '', room === 'laden' ? cat + onShelf(g, cat).join() : '', room === 'baum' ? s.tree?.loc : '', room === 'lager' || room === 'laden' ? Math.round(FUSS) : ''].join('|');
  let bk = backs.get(key);
  if (!bk) { if (backs.size > 8) backs.clear(); const b = new Buf(w, h); bk = room === 'haus' ? hausBack(b, g, g.tick, hb, two) : room === 'werkstatt' ? werkstattBack(b, g, g.tick, hb) : room === 'ausstellung' ? ausstellungBack(b, g, g.tick, hb) : room === 'lager' ? lagerBack(b, g, g.tick, hb, cat) : room === 'laden' ? ladenBack(b, g, g.tick, hb, cat) : baumBack(b, g, g.tick, hb, s.tree); bk.lightKey = key; backs.set(key, bk); }
  if (room === 'lager') lagerSpots.spots = bk.spots!; else if (room === 'laden') shopSpots.spots = bk.spots!;
  const b = out, lamps = [...bk.lamps]; b.data.set(bk.buf.data); let lightKey = bk.lightKey;
  const wind = s.calm ? 0 : 1, tv = (scale: number, x: Partial<TreeView> = {}): TreeView => ({ scale, tick: g.tick, wind, time: s.time, ...x });
  const put = (t: Tree, x: number, base: number, k: number, x2: Partial<TreeView> = {}) => { const ps = potSize(t.pot, k), top = base - ps.h - potRim(ps.w); drawPot(b, x, top, t.pot, k, { water: t.water, oldMoss: t.oldMoss, seed: t.seed, fert: t.fert > 25, roots: g.tick - t.repotTick > 28 * 48 }); drawPotDeco(b, x, top, t.pot, k, t.deko, { time: s.calm ? 0 : s.time, night: bk.night, hot: s.potHot ?? null }); if (t.segs.length) drawTree(b, t, x, top, tv(k, x2)); else seedSign(b, x, top, k, t.species); return top; };
  const deco = (z: DecoZone[]) => { drawRoomDeco(b, g, z, s, bk.night, lamps); lightKey += g.deko.filter((d) => z.includes(d.zone) && /lampe|laterne/.test(d.id)).map((d) => [d.id, d.x.toFixed(3), d.y.toFixed(3)].join()).join(';'); };
  if (room === 'haus') {
    deco(['garten', 'haus']); drawWeather(b, g, s, dims(w, h));
    for (const p of houseSpots(g, w, h)) { const t = g.trees.find((q) => q.id === p.tree)!; if (s.hover?.tree === p.tree) b.ellipse(p.x, p.y + 11, 24, 3, PAPER[2]!); put(t, p.x, p.y + 12, t.phase < 2 ? 0.62 : 0.5); }
  } else if (room === 'ausstellung') {
    const tk = toko(w, h); deco(['toko']); [1, 2, 0].forEach((i) => { const id = g.exhibit.slots[i], q = tk.slots[i]!, t = g.trees.find((x) => x.id === id); if (i === 0) { const kn = t ? 0.86 : 0, low = t && geometry(t).minY < -18, th = table(b, q.x, tk.floor + 5, t ? potSize(t.pot, kn).w : 70, low ? 'tisch_hoch' : g.exhibit.table); if (t) put(t, q.x, tk.floor + 5 - th, Math.min(kn, (tk.floor - 30 - th) / (geometry(t).height + 34))); } else if (t) put(t, q.x, h - 34, 0.62); });
  } else if (room === 'laden') { const m = merchantAt(w, h); merchant(b, m.x, m.y, s.calm ? 0 : s.time, s.react); counter(b, w, h); for (const p of shopSpots.spots) { const n = stockOf(g, p.id); if (n) { stand(b, p.id, p.x, p.y, s.hover?.id === p.id); if (n > 1) tag(b, p.x + Math.min(12, p.w / 2 - 4), p.y - 3, n); } else { b.rect(p.x - 9, p.y - 7, 18, 6, PAPER[1]!); b.rect(p.x - 6, p.y - 4, 12, 1, INK); } } }
  else if (room === 'lager') for (const p of lagerSpots.spots) stand(b, p.id, p.x, p.y, s.hover?.id === p.id);
  if (room === 'werkstatt' && s.work) drawWork(b, g, s);
  if (room === 'werkstatt' && !s.tree) { const cx = Math.round((w - RAND) / 2), y = h - 56; b.ellipse(cx, y + 3, 72, 8, WOOD[0]!); b.ellipse(cx, y, 72, 8, (_x, _y, u, v) => WOOD[u * u + v * v > 0.86 ? 5 : u * u + v * v > 0.6 ? 3 : 4]!); if (s.work?.prep) drawCutaway(b, cx, y + 1, s.work.prep, s.work.fall); }
  if ((room === 'werkstatt' || room === 'baum') && s.tree) {
    const t = s.tree, still = s.still ?? t, k = bigScale(h, still), q = treeBase(w, h, room, still, k); // Beim Biegen bleibt der Topf ruhig stehen.
    const pw = potSize(t.pot, k).w;
    if (room === 'werkstatt') { b.ellipse(q.cx, q.stand + 5, pw * 0.5 + 15, 8, WOOD[0]!); b.ellipse(q.cx, q.stand + 2, pw * 0.5 + 15, 8, (_x, _y, u, v) => WOOD[u * u + v * v > 0.84 ? 5 : u * u + v * v > 0.6 ? 3 : 4]!); }
    else b.ellipse(q.cx + 4, q.stand + 2, pw * 0.56, 4, WOOD_L[1]!);
    if (q.low) { const sw = Math.max(34, pw * 0.8); b.rect(q.cx - sw / 2, q.stand - q.low, sw, 5, WOOD[4]!); for (const lx of [-sw / 2 + 2, sw / 2 - 5]) b.rect(q.cx + lx, q.stand - q.low + 5, 3, q.low - 2, WOOD[2]!); }
    put(t, q.cx, q.stand - q.low, k, s.view);
    if (s.guide) { const gp = s.guide; for (let i = 1; i < gp.length; i++) { const n = 6; for (let j = 0; j < n; j++) { const f = j / n, x = q.cx + (gp[i - 1]![0] + (gp[i]![0] - gp[i - 1]![0]) * f) * k, y = q.cy - (gp[i - 1]![1] + (gp[i]![1] - gp[i - 1]![1]) * f) * k; b.rect(x - 1, y - 1, 3, 3, WOOD[1]!); b.rect(x, y, 1, 1, PAPER[2]!); b.set(x - 1, y, PAPER[2]!); b.set(x, y - 1, PAPER[2]!); } } }
    if (room === 'baum' && t.loc !== 'fenster' && t.loc !== 'tokonoma') drawWeather(b, g, s, { inW: -5, ground: Math.round(h * 0.52), deck: h - 74 });
  }
  light.apply(b, lightKey, bk.amb, lamps, bk.night);
  // Was die Hand hält, liegt über dem Raumlicht. So bleibt die Kanne auch abends kupfern.
  s.fx?.(b);
  return b;
}
function drawWeather(b: Buf, g: Game, s: Scene, d: { inW: number; ground: number; deck: number }): void {
  if (s.calm) return; const we = weather(g.seed, g.tick), season = seasonOf(g.tick), x0 = d.inW + 5, w = s.w - x0, H = d.deck;
  if (we.rain) for (let i = 0; i < 70; i++) { const f = (hash(i, 1) + s.time * 1.5) % 1, x = x0 + hash(i, 2) * w, y = 20 + f * (H - 20); b.line(x, y, x - 1, y + 4, i % 2 ? 0xffd8d0c0 : 0xffc0b8a4); }
  else if (we.snow) for (let i = 0; i < 60; i++) { const f = (hash(i, 1) + s.time * 0.07 * (1 + hash(i, 5))) % 1; b.set(x0 + ((hash(i, 2) * w + Math.sin(s.time * 0.7 + i) * 5 + w) % w), 20 + f * (H - 20), 0xffffffff); }
  else {
    const pal = season === 'fruehling' ? ramp('efb9c2 fbe3df') : season === 'herbst' ? ramp('b5402a e0913c') : null;
    if (pal) for (let i = 0; i < 9; i++) { const f = (hash(i, 1) + s.time * 0.035 * (1 + hash(i, 5))) % 1; const x = x0 + ((hash(i, 2) * w + f * 60 + Math.sin(s.time * 0.9 + i) * 7) % w), y = 20 + f * (H - 20); b.set(x, y, pal[i % 2]!); if (Math.sin(s.time * 2 + i) > 0) b.set(x + 1, y, pal[0]!); }
    if (season === 'sommer' && (s.hour > 19.5 || s.hour < 5)) for (let i = 0; i < 10; i++) if (Math.sin(s.time * 0.8 + i * 2.1) > 0.2) b.rect(x0 + hash(i, 2) * w + Math.sin(s.time * 0.3 + i) * 10, d.ground - 10 + hash(i, 3) * 40 + Math.cos(s.time * 0.4 + i) * 5, 2, 1, 0xff9afcf0);
  }
}
