import { ITEM, WATER, type PotShape } from '../config/balance';
import { hash } from '../sim/rng';
import { GLAZE, MOSS, SOIL } from './palette';
import { dekoBuf } from './deko';
import { bayer, mix, ramp, type Buf, type Col } from './pixel';
import type { Prep, PotDeco } from '../sim/types';

/** Halbe Breite je Zeile, f läuft von 0 (Rand) bis 1 (Boden). */
const profile: Record<PotShape, (f: number) => number> = {
  rechteck: (f) => 1 - 0.09 * f, oval: (f) => 1 - 0.3 * f * f * f - 0.04 * f, rund: (f) => Math.sqrt(1 - 0.62 * f * f * f), hoch: (f) => 0.94 - 0.16 * f + 0.03 * Math.sin(f * 5),
  trommel: (f) => 0.93 + 0.09 * Math.sin(f * Math.PI), muschel: (f) => 1 - 0.55 * f * f, sechseck: (f) => 1 - 0.13 * f, anzucht: (f) => 1 - 0.22 * f, becher: (f) => 1 - 0.28 * f,
};
export const potSize = (id: string, s: number) => { const p = (ITEM[id] ?? ITEM.anzucht!).pot!; return { w: Math.max(9, Math.round(p.w * s)), h: Math.max(4, Math.round(p.h * s)) }; };
/** Halbe Höhe der Öffnung. Etwas von oben gesehen, damit die Erde gut zu erkennen ist. */
export const potRim = (w: number) => Math.max(1, Math.round(w * 0.085));
/** Farbe der Erde in Stufen: hell und trocken, mittel und leicht feucht, dunkel und nass. */
const soils = new Map<number, Col[]>();
export const soilStep = (water: number) => (water < 12 ? 0 : water < 24 ? 1 : water < WATER.low ? 2 : water < 52 ? 3 : water < 70 ? 4 : water <= WATER.overflow ? 5 : water < 93 ? 6 : 7);
export function soilPal(step: number): Col[] { let p = soils.get(step); if (!p) { const [a, b, f] = ([[SOIL.dry, SOIL.damp, 0], [SOIL.dry, SOIL.damp, 0.14], [SOIL.dry, SOIL.damp, 0.32], [SOIL.dry, SOIL.damp, 0.68], [SOIL.dry, SOIL.damp, 0.86], [SOIL.damp, SOIL.wet, 0.1], [SOIL.damp, SOIL.wet, 0.7], [SOIL.damp, SOIL.wet, 1]] as [Col[], Col[], number][])[step]!; p = a.map((c, i) => mix(c, b[i]!, f)); soils.set(step, p); } return p; }
/** Zeichnet Schale und Erde. (cx, top) ist die Mitte der Öffnung, dort steht der Baum. */
export function drawPot(b: Buf, cx: number, top: number, id: string, s: number, o: { water?: number; oldMoss?: number; seed?: number; empty?: boolean; fert?: boolean; roots?: boolean } = {}): { bottom: number; w: number } {
  const it = ITEM[id] ?? ITEM.anzucht!, p = it.pot!, g = GLAZE[p.glaze] ?? GLAZE.ton!, { w, h } = potSize(id, s), hw = w / 2, seed = o.seed ?? 1;
  cx = Math.round(cx); top = Math.round(top);
  const ry = potRim(w), boxy = p.shape === 'rechteck' || p.shape === 'sechseck', rimH = s > 0.7 ? 3 : 2, prof = profile[p.shape];
  const foot = p.shape === 'anzucht' || p.shape === 'becher' ? 0 : s > 0.7 ? 3 : 1;
  const edge = (x: number) => (boxy ? ry : Math.round(ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / hw) ** 2))));
  // Körper
  for (let y = 0; y < h - foot; y++) {
    const f = y / Math.max(1, h - foot - 1), half = Math.round(hw * prof(f));
    for (let x = -half; x <= half; x++) {
      const u = x / Math.max(1, half), yy = top + y + (boxy ? ry : edge(cx + x));
      let v = boxy ? 0.56 - (p.shape === 'sechseck' ? (u < -0.42 ? -0.14 : u > 0.42 ? 0.3 : 0) : u * 0.1) - f * 0.16 : 0.66 - 0.42 * u * u - u * 0.26 - f * 0.14;
      if (!boxy && u < -0.38 && u > -0.6 && f > 0.15 && f < 0.6 && p.glaze !== 'rotton' && p.glaze !== 'ton') v += 0.28;
      if (y < rimH) v += 0.14; else if (y === rimH) v -= 0.3;
      v += (hash(x + 99, y, seed) - 0.5) * (p.glaze === 'antik' || p.glaze === 'ton' ? 0.16 : 0.07);
      if (p.glaze === 'moos' && y > rimH && f < 0.45 + 0.25 * hash(x >> 2, 3)) v += 0.16;
      if (p.shape === 'trommel' && s > 0.7 && (y === rimH + 2 || y === h - foot - 4) && x % 5 === 0) v += 0.4;
      if (p.shape === 'rechteck' && s > 0.7 && h > 14 && y > rimH + 2 && y < h - foot - 2 && (y === rimH + 3 || y === h - foot - 3 || Math.abs(Math.abs(x) - (half - 4)) < 0.6) && Math.abs(x) <= half - 4) v -= 0.2;
      if (x === -half) v += boxy ? 0.12 : 0; if (x === half || y === h - foot - 1) v -= 0.22;
      const q = v * 4 + (bayer(cx + x, yy) - 0.5) * 0.55;
      b.set(cx + x, yy, g[Math.max(0, Math.min(4, Math.round(q)))]!);
    }
  }
  if (foot) for (const side of [-1, 1]) { const fw = Math.max(3, Math.round(w * 0.13)), bx = cx + side * Math.round(hw * prof(1) * 0.72) - (fw >> 1); b.rect(bx, top + h - foot + ry, fw, foot, g[1]!); b.rect(bx, top + h - foot + ry, 1, foot, g[2]!); b.rect(bx, top + h - 1 + ry, fw, 1, g[0]!); }
  // Öffnung mit Erde
  const wet = o.water ?? 50, at = (x: number, y: number) => soilPal(soilStep(wet <= 0 ? 0 : wet + (hash((x - cx) >> 2, (y - top) >> 1, seed + 5) - 0.5) * 16));
  for (let y = -ry; y <= ry; y++) {
    const half = boxy ? Math.round(hw - (y < 0 ? Math.abs(y) * 0.6 : 0)) : Math.round(hw * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.35)) ** 2)));
    for (let x = -half; x <= half; x++) {
      const rim = Math.abs(x) >= half - (s > 0.7 ? 1 : 0) || y === ry || (y === -ry && s > 0.5);
      if (rim) { b.set(cx + x, top + y, g[y === ry ? 4 : 3]!); continue; }
      if (o.empty) { b.set(cx + x, top + y, g[0]!); continue; }
      b.set(cx + x, top + y, at(cx + x, top + y)[Math.min(3, Math.floor(hash(x, y, seed) * 3.4 + (y < 0 ? 0 : 0.4)))]!);
    }
  }
  if (!o.empty) {
    // Leicht gewölbte Erde, Moos und Steine
    const mw = hw * 0.62, mh = Math.max(1, ry * 0.9);
    b.ellipse(cx, top - 0.3, mw, mh, (x, y, u, v) => at(x, y)[v < -0.35 && u < 0.4 ? 3 : Math.min(3, Math.floor(hash(x - cx, y - top, seed + 1) * 3.2))]!);
    if (wet > WATER.overflow && s > 0.6) for (let i = 0; i < 9; i++) { const x = cx + Math.round((hash(seed, i, 45) - 0.5) * w * 0.74), y = top + Math.round((hash(seed, i, 46) - 0.5) * ry * 1.1); b.rect(x, y, 2, 1, ramp('9db4b8')[0]!); }
    if (o.oldMoss && o.oldMoss > 0.2) for (let i = 0; i < 4; i++) { const mx = cx + (hash(seed, i, 5) - 0.5) * w * 0.82, my = top + (hash(seed, i, 6) - 0.4) * ry, r = (2 + hash(seed, i, 7) * 3.4) * Math.max(0.55, s); b.ellipse(mx, my - 0.4, r * 1.5, Math.max(1, r * 0.6), (x, y, u, v) => (Math.abs(x - cx) > hw - 2 ? 0 : MOSS.moos![Math.max(0, Math.min(3, Math.round(1.7 - v * 1.3 - u * 0.6 + (hash(x, y, 3) - 0.5) * 1.3)))]!)); }
    if (o.fert && s > 0.6) for (let i = 0; i < 4; i++) { const x = cx + Math.round((hash(seed, i, 15) - 0.5) * w * 0.7), y = top + Math.round((hash(seed, i, 16) - 0.3) * ry); b.rect(x, y, 3, 2, ramp('6b5426')[0]!); b.rect(x, y, 2, 1, ramp('9c8040')[0]!); }
    if (o.roots) for (let i = 0; i < 3; i++) { const x = cx + Math.round((hash(seed, i, 25) - 0.5) * w * 0.7); b.line(x, top + ry, x + (i % 2 ? 2 : -2), top + ry + 3, ramp('a98a60')[0]!); }
  }
  return { bottom: top + h + ry, w };
}
/** Platz eines Deko-Teils auf der Erde, in Bildpunkten. */
export const potDecoAt = (cx: number, top: number, id: string, k: number, d: { x: number; y: number }) => { const { w } = potSize(id, k), ry = potRim(w); return { x: Math.round(cx + d.x * w * 0.4), y: Math.round(top + d.y * (ry - 1) + 1) }; };
/** Deko auf der Erde. Sie wird vor dem Baum gezeichnet, verdeckt ihn also nie. */
export function drawPotDeco(b: Buf, cx: number, top: number, id: string, k: number, list: PotDeco[], o: { time?: number; night?: number; hot?: number | null } = {}): void {
  for (const d of [...list].sort((a, c) => a.y - c.y)) {
    const s = dekoBuf(d.id, o.time ?? 0, o.night ?? 0), p = potDecoAt(cx, top, id, k, d), q = Math.min(1, k), w = Math.max(3, Math.round(s.w * q)), h = Math.max(2, Math.round(s.h * q)), x0 = p.x - (w >> 1), y0 = p.y - h + 1;
    const at = (i: number, j: number) => { const u = Math.floor(((d.flip ? w - 1 - i : i) + 0.5) / q), v = Math.floor((j + 0.5) / q); return i < 0 || j < 0 || i >= w || j >= h ? 0 : s.get(u, v); };
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) { const c = at(i, j); if (c) b.set(x0 + i, y0 + j, c); else if (o.hot === d.n && (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) b.set(x0 + i, y0 + j, 0xffdcf0f7); }
  }
}
const NET = ramp('46602c 6c8a42 a9c07a');
const GRAIN: Record<string, Col[]> = { akadama: ramp('8a4a24 a9622f c4803f dba565'), bims: ramp('a49a84 c3baa4 ddd6c4 f3efe3'), lava: ramp('2e1f22 4a2f2e 6b423c 8f6052') };
export const CUT = { scale: 1.7 };
/** Aufgeschnittener Topf für den Arbeitstisch: Man sieht Netz, Schichten und Samen. fall lässt gerade Körner rieseln. */
/** Das Netz schwebt als ganzes Gitter in den Topf: erst schräg zu sehen, dann flach auf dem Boden. */
function drawNet(b: Buf, cx: number, y: number, t: number): void {
  const H = 9 - 7 * t, sway = Math.sin(t * 9) * 3 * (1 - t), rows = Math.max(2, Math.round(H));
  for (let j = 0; j < rows; j++) for (let x = -11; x <= 11; x++) {
    const edge = j === 0 || j === rows - 1 || Math.abs(x) === 11; if (!edge && x % 3 !== 0 && j % 3 !== 0) continue;
    b.set(Math.round(cx + sway + x + (rows / 2 - j) * 0.7 * (1 - t)), Math.round(y - rows + j + Math.sin(x * 0.4 + t * 8) * 1.4 * (1 - t)), NET[edge ? 2 : j % 3 === 0 ? 1 : 0]!);
  }
}
export function drawCutaway(b: Buf, cx: number, base: number, p: Prep, fall: { kind: string; t: number } | null): { top: number; w: number; h: number; soil: number } {
  const it = ITEM[p.pot]!.pot!, k = Math.min(CUT.scale, 118 / it.w, 66 / it.h), w = Math.round(it.w * k), h = Math.max(20, Math.round(it.h * k)), hw = w / 2, g = GLAZE[it.glaze] ?? GLAZE.ton!, prof = profile[it.shape], wall = 4, top = base - h, floor = base - 6, depth = floor - top - 4, ry = potRim(w);
  // Hintere Innenwand und Rand
  for (let y = -ry; y < 0; y++) { const m = Math.round(hw * Math.sqrt(1 - (y / (ry + 0.4)) ** 2)); for (let x = -m; x <= m; x++) b.set(cx + x, top + y, Math.abs(x) >= m - 2 || y === -ry ? g[3]! : g[0]!); }
  for (let y = 0; y < h; y++) { const m = Math.round(hw * prof(y / (h - 1))); for (let x = -m; x <= m; x++) { const side = Math.abs(x) > m - wall, bottom = y >= h - 6, hole = bottom && Math.abs(x) < 6; b.set(cx + x, top + y, hole ? (Math.abs(x) === 5 ? g[0]! : 0xff1c1a24) : side || bottom ? g[Math.max(0, Math.min(4, (x < 0 ? 3 : 1) + (y < 3 ? 1 : 0) + (hash(x, y) > 0.9 ? -1 : 0)))]! : g[y < 4 ? 0 : 0]!); } }
  for (let y = 2; y < h - 6; y++) { const m = Math.round(hw * prof(y / (h - 1))) - wall; for (let x = -m; x <= m; x++) b.set(cx + x, top + y, mix(g[0]!, 0xff1c1a24, 0.45)); }
  const netT = fall?.kind === 'netz' ? fall.t / 0.55 : 1;
  if (p.net && netT >= 1) for (let x = -11; x <= 11; x++) { b.set(cx + x, floor - 1, NET[x % 2 ? 0 : 2]!); if (x % 2 === 0) b.set(cx + x, floor - 2, NET[1]!); }
  const lh = depth / 10, seedAt = 9; let soil = floor - (p.net ? 2 : 0);
  const layer = (i: number, kind: string) => { const y1 = floor - (p.net ? 2 : 0) - Math.round(i * lh), y0 = floor - (p.net ? 2 : 0) - Math.round((i + 1) * lh); for (let y = y0 - 1; y < y1; y++) { const m = Math.round(hw * prof(Math.max(0, y - top) / (h - 1))) - wall; for (let x = -m; x <= m; x++) { if (y < y0 && Math.sin(x * 0.35 + i * 2) < 0.2) continue; b.set(cx + x, y, GRAIN[kind]![Math.min(3, Math.floor(hash((x + 90) >> 1, y >> 1, i + 3) * 3.4 + (hash(x, y, i) > 0.75 ? 0.8 : 0)))]!); } } soil = y0; };
  p.layers.slice(0, seedAt).forEach((l, i) => layer(i, l));
  if (p.seed) { b.ellipse(cx, soil - 1.5, 3, 2, 0xff2a4a7a); b.set(cx - 1, soil - 2, 0xff7aa0d0); }
  if (p.layers[seedAt]) { layer(seedAt, p.layers[seedAt]); b.ellipse(cx, soil + lh * 0.8, 3, 2, 0xff2a4a7a); }
  if (p.net && netT < 1) drawNet(b, cx, top - 30 + (floor - 1 - (top - 30)) * netT * netT, netT);
  if (fall && fall.kind !== 'netz' && fall.t < 0.7) for (let i = 0; i < 40; i++) { const q = fall.t * 2.4 - hash(i, 2) * 0.7; if (q > 0 && q < 1) b.rect(cx + (hash(i, 1) - 0.5) * 26 * (0.6 + q * 0.6), top - 26 + (soil - top + 26) * q * q, 2, 2, GRAIN[fall.kind]?.[i % 4] ?? NET[1]!); }
  return { top, w, h, soil };
}
