import { ITEM } from '../config/balance';
import { hash } from '../sim/rng';
import { Buf, hex, ramp, type Col } from './pixel';
import { drawPot, potRim } from './pot';
import { drawDeko } from './deko';
import { drawCan, drawToolIcon, isTool } from './tools';

export const WOOD = ramp('241a1c 3a2823 553a2c 73503a 936b4b b48b62');
export const WOOD_L = ramp('4a342a 6b4c38 8e6a4a ae8860 c9a87c dfc49a');
export const PLASTER = ramp('b5a283 cbb997 dccdac e8dcc0');
export const TATAMI = ramp('8a8452 a09a60 b4ae70 c5bf82');
export const PAPER = ramp('d8c8a4 ebe0c2 f7f0dc');
export const INK = hex('#2b2326'), RED = hex('#a8322c');

export function planks(b: Buf, x: number, y: number, w: number, h: number, pal: Col[], ph = 9, seed = 1): void {
  for (let j = 0; j < h; j++) { const row = Math.floor(j / ph), e = j % ph;
    for (let i = 0; i < w; i++) {
      const joint = (i + Math.floor(hash(row, seed) * 90)) % 96 === 0, grain = hash((i + row * 37) >> 4, j, seed);
      const base = 2 + (hash(row, seed, 4) > 0.55 ? 1 : 0);
      b.set(x + i, y + j, e === 0 ? pal[0]! : joint ? pal[1]! : e === 1 ? pal[Math.min(pal.length - 1, base + 1)]! : pal[grain < 0.2 ? base - 1 : base]!);
    } }
}
export function beam(b: Buf, x: number, y: number, w: number, h: number, pal = WOOD): void {
  b.rect(x, y, w, h, pal[2]!); if (h > w) { b.rect(x, y, 1, h, pal[4]!); b.rect(x + 1, y, 1, h, pal[3]!); b.rect(x + w - 1, y, 1, h, pal[0]!); b.rect(x + w - 2, y, 1, h, pal[1]!); for (let j = 0; j < h; j++) if (hash(j >> 3, x) < 0.25) b.set(x + 2 + Math.floor(hash(x, j >> 3) * (w - 4)), y + j, pal[1]!); }
  else { b.rect(x, y, w, 1, pal[4]!); b.rect(x, y + 1, w, 1, pal[3]!); b.rect(x, y + h - 1, w, 1, pal[0]!); if (h > 4) b.rect(x, y + h - 2, w, 1, pal[1]!); for (let i = 0; i < w; i++) if (h > 4 && hash(i >> 4, y) < 0.3) b.set(x + i, y + 2 + Math.floor(hash(y, i >> 4) * (h - 4)), pal[1]!); }
}
export function plaster(b: Buf, x: number, y: number, w: number, h: number, seed = 1): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = hash(x + i, y + j, seed), f = j / h; b.set(x + i, y + j, PLASTER[r < 0.03 ? 1 : f < 0.12 && r < 0.6 - f * 5 ? 1 : r > 0.96 ? 3 : 2]!); }
}
export function shoji(b: Buf, x: number, y: number, w: number, h: number, cols: number, rows: number): void {
  b.rect(x, y, w, h, WOOD[1]!); b.frame(x, y, w, h, WOOD[3]!);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x0 = x + 2 + Math.round((c * (w - 3)) / cols), x1 = x + 2 + Math.round(((c + 1) * (w - 3)) / cols) - 1, y0 = y + 2 + Math.round((r * (h - 3)) / rows), y1 = y + 2 + Math.round(((r + 1) * (h - 3)) / rows) - 1;
    b.rect(x0, y0, x1 - x0, y1 - y0, PAPER[2]!); b.rect(x0, y0, x1 - x0, 1, PAPER[1]!); b.rect(x0, y0, 1, y1 - y0, PAPER[1]!); if (hash(c, r, x) < 0.2) b.rect(x0 + 1, y0 + 1, x1 - x0 - 1, y1 - y0 - 1, PAPER[1]!);
  }
}
export function tatami(b: Buf, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = hash((x + i) >> 2, y + j); b.set(x + i, y + j, TATAMI[(j % 2 ? 1 : 2) + (r > 0.85 ? 1 : r < 0.1 ? -1 : 0)]!); }
  const cloth = ramp('2e3a34 45564a'); for (const f of [0, 0.42, 1]) { const yy = y + Math.round(f * (h - 3)); b.rect(x, yy, w, 3, cloth[0]!); b.rect(x, yy, w, 1, cloth[1]!); }
  for (let i = 1; i < Math.ceil(w / 110); i++) for (let j = 3; j < h; j++) { const xx = x + i * 110 - Math.round((j - h / 2) * 0.35); if (xx + 3 <= x + w) b.rect(xx, y + j, 3, 1, cloth[0]!); }
}
export function lantern(b: Buf, x: number, y: number, s = 1, cord = 8): void {
  const p = ramp('9a4a26 d98f45 f3c676 fdeaa8'), w = Math.round(9 * s), h = Math.round(13 * s);
  b.rect(x, y - cord, 1, cord, INK); b.rect(x - (w >> 1) + 1, y, w - 2, 2, WOOD[1]!);
  for (let j = 0; j < h; j++) { const hw = Math.round((w / 2) * Math.sqrt(1 - ((j - h / 2) / (h / 2 + 1.5)) ** 2) + 0.4); for (let i = -hw; i <= hw; i++) b.set(x + i, y + 2 + j, p[j % 3 === 2 ? 1 : Math.abs(i) >= hw ? 1 : i < -hw / 3 || i > hw / 2 ? 2 : 3]!); }
  b.rect(x - (w >> 1) + 1, y + 2 + h, w - 2, 2, WOOD[1]!); b.rect(x, y + h + 4, 1, 3, RED);
}
export function noren(b: Buf, x: number, y: number, w: number, h: number, n: number, col = '22304a 304566 47608a', time = 0): void {
  const p = ramp(col); b.rect(x - 3, y - 2, w + 6, 2, WOOD_L[1]!); const pw = Math.floor(w / n);
  for (let k = 0; k < n; k++) for (let i = 0; i < pw - 1; i++) { const sw = Math.round(Math.sin(time * 0.9 + k * 0.8) * 1.2), hh = h + (Math.sin(i * 0.5 + k) > 0.6 ? -1 : 0); for (let j = 0; j < hh; j++) { const f = Math.sin((i / pw) * 7 + k * 2); b.set(x + k * pw + i + Math.round((sw * j) / h), y + j, p[f > 0.55 ? 2 : f < -0.6 ? 0 : 1]!); } }
  // Wappen: drei Blätter
  const cx = x + Math.floor(w / 2), cy = y + Math.floor(h * 0.48), c = PAPER[1]!; for (const [dx, dy] of [[0, -3], [-3, 2], [3, 2]] as const) b.ellipse(cx + dx, cy + dy, 2.3, 2.3, c);
}
/** Rollbild. */
export function scroll(b: Buf, x: number, y: number, w: number, h: number, id: string): void {
  const cloth = ramp({ rolle_mond: '2b2f4a 3e4568', rolle_kreis: '4a3a34 69544a', rolle_kranich: '5a2a2c 7a3f3c', rolle_karpfen: '20414a 386270', rolle_bambus: '3a4426 57643a' }[id] ?? '34483f 4b6356');
  b.rect(x + (w >> 1) - 5, y - 4, 1, 4, INK); b.rect(x + (w >> 1) + 5, y - 4, 1, 4, INK);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) b.set(x + i, y + j, cloth[(i + j) % 6 === 0 && (i - j + 600) % 6 === 0 ? 1 : 0]!);
  b.rect(x - 2, y + h, w + 4, 3, WOOD[0]!); b.rect(x - 2, y + h, w + 4, 1, WOOD[3]!); b.rect(x - 1, y - 2, w + 2, 2, WOOD[1]!);
  const px = x + 4, py = y + Math.round(h * 0.17), pw = w - 8, ph = Math.round(h * 0.66); b.rect(px, py, pw, ph, PAPER[2]!); for (let i = 0; i < pw * ph * 0.05; i++) b.set(px + hash(i, 1) * pw, py + hash(i, 2) * ph, PAPER[1]!);
  const ink = ramp('2b2a30 5d5b60 938e8c c4bba8'), cx = px + (pw >> 1);
  if (id === 'rolle_mond') { b.ellipse(cx + 3, py + ph * 0.3, pw * 0.27, pw * 0.27, ramp('e8cf8f')[0]!); for (let i = 0; i < 16; i++) { const gx = px + 2 + hash(i, 5) * (pw - 4), l = 9 + hash(i, 6) * ph * 0.35; for (let j = 0; j < l; j++) b.set(gx + ((j * j) / 90) * (i % 2 ? 1 : -1), py + ph - 1 - j, ink[j > l - 4 ? 2 : 1]!); } }
  else if (id === 'rolle_kreis') { const r = pw * 0.36; for (let a = 0.5; a < 6.05; a += 0.03) { const t = 1.9 - a * 0.22; for (let q = -t; q <= t; q += 0.5) if (hash(Math.floor(a * 20), Math.floor(q * 2)) > a * 0.07) b.set(cx + Math.cos(a - 1.2) * (r + q), py + ph * 0.42 + Math.sin(a - 1.2) * (r + q), ink[a > 4.6 ? 1 : 0]!); } }
  else if (id === 'rolle_kranich') { for (let i = 0; i < 4; i++) b.rect(px + 2 + i * 3, py + ph * 0.7 + i * 4, pw - 8 - i, 2, ink[3]!); for (const [dx, dy, f] of [[-3, 0.22, false], [2, 0.45, true]] as const) b.sprite(cx + dx - 6, py + ph * dy, ['k.........k', '.kw.....wk.', '..www.www..', '...wwwww...', '....www....', '.....wk....', '......kr...'], { k: ink[0]!, w: ink[2]!, r: RED }, f); }
  else if (id === 'rolle_karpfen') { for (let i = 0; i < 9; i++) { const gx = px + 3 + i * ((pw - 6) / 8); for (let j = 0; j < ph; j++) if (hash(i, j >> 2, 3) < 0.55) b.set(gx + Math.sin(j * 0.16 + i) * 1.3, py + j, ink[3]!); } const col = ramp('6d1f1f b8472e e08a5a'); for (let q = 0; q < 26; q++) { const a = -1.9 + q * 0.075, X = cx - 4 + Math.cos(a) * 11, Y = py + ph * 0.56 + Math.sin(a) * 15, m = q < 3 ? 1.6 : q > 21 ? 1.2 + (q - 21) * 0.7 : 3 - Math.abs(q - 9) * 0.12; for (let o = -m; o <= m; o += 0.5) b.set(X + Math.cos(a) * o, Y + Math.sin(a) * o, (q + Math.round(o)) % 3 === 0 ? col[2]! : o > m * 0.4 ? PAPER[1]! : col[1]!); } for (let i = 0; i < 16; i++) b.set(cx + (hash(i, 7) - 0.5) * pw * 0.8, py + ph - 3 - hash(i, 8) * 8, ink[2]!); }
  else if (id === 'rolle_bambus') { const clip = (x: number, y: number, c: Col) => { if (x >= px && x < px + pw && y >= py && y < py + ph) b.set(x, y, c); }; for (const [dx, l, c] of [[-7, 0.95, 1], [0, 1, 0], [7, 0.8, 2]] as const) for (let j = 0; j < ph * l; j++) { const X = cx - 4 + dx * 0.9 + ((j * j) / 420) * 1.6; if (j % 11 !== 10) { clip(X, py + ph - 1 - j, ink[c]!); clip(X + 1, py + ph - 1 - j, ink[c]!); } if (j > 14 && j % 7 === 3) for (let q = 1; q < 7; q++) { const lx = X + (j % 2 ? q : -q), ly = py + ph - 1 - j + q * 0.6; clip(lx, ly, ink[c]!); if (q > 1 && q < 5) clip(lx, ly + 1, ink[c]!); } } }
  else { for (let i = 0; i < pw; i++) { const m1 = Math.abs(i - pw * 0.6) * 1.1 + hash(i >> 1, 3) * 2, m2 = Math.abs(i - pw * 0.25) * 0.8 + hash(i >> 1, 4) * 2; for (let j = 0; j < 16; j++) if (j >= m1) b.set(px + i, py + ph * 0.3 + j, ink[j < m1 + 3 ? 0 : (i + j) % 2 ? 2 : 3]!); for (let j = 0; j < 9; j++) if (j >= m2) b.set(px + i, py + ph * 0.62 + j, ink[j < m2 + 2 ? 1 : 3]!); } }
  b.rect(px + pw - 5, py + ph - 7, 3, 4, RED);
}
export function table(b: Buf, cx: number, y: number, w: number, id: string | null): number {
  if (!id) return 0;
  const p = id === 'tisch_wurzel' ? WOOD_L : WOOD, h = id === 'tisch_hoch' ? 34 : id === 'tisch_wurzel' ? 5 : 12; w = Math.round(id === 'tisch_hoch' ? Math.max(30, w * 0.7) : w * 1.12);
  const x = cx - (w >> 1), top = y - h;
  if (id === 'tisch_wurzel') { for (let i = 0; i < w; i++) { const e = Math.round(hash(i >> 2, 8) * 2); for (let j = e; j < h; j++) b.set(x + i, top + j, p[j === e ? 5 : j > h - 2 ? 1 : 2 + (hash(i >> 3, j) > 0.6 ? 1 : 0)]!); } return h; }
  b.rect(x, top, w, 3, p[3]!); b.rect(x, top, w, 1, p[5]!); b.rect(x, top + 2, w, 1, p[1]!); b.rect(x + 2, top + 3, w - 4, 2, p[2]!);
  for (const lx of [x + 2, x + w - 5]) { b.rect(lx, top + 5, 3, h - 5, p[2]!); b.rect(lx, top + 5, 1, h - 5, p[4]!); b.rect(lx - (lx === x + 2 ? 1 : -1), y - 2, 4, 2, p[2]!); }
  for (let i = 5; i < w - 5; i += 4) b.rect(x + i, top + 5, 2, 1, p[1]!);
  return h;
}
export function sack(b: Buf, x: number, y: number, col: string): void {
  const p = ramp('8a7350 b09768 cdb583 e2cf9f'), c = ramp(col);
  for (let j = 0; j < 17; j++) { const hw = j < 4 ? 5 + (j === 2 ? -1 : 0) : 8 + (j > 6 && j < 15 ? 1 : 0); for (let i = -hw; i <= hw; i++) b.set(x + i, y - 17 + j, p[i > hw - 3 ? 0 : i < -hw + 3 ? 3 : hash(i, j, 4) < 0.15 ? 1 : 2]!); }
  b.rect(x - 5, y - 15, 11, 1, RED); b.rect(x - 5, y - 11, 11, 7, c[0]!); for (let i = 0; i < 14; i++) b.set(x - 5 + hash(i, 1) * 11, y - 11 + hash(i, 2) * 7, c[1]!);
}
/** Zusammengerolltes Rollbild fürs Regal. */
export function drawRolled(b: Buf, id: string, x: number, y: number): void {
  const c = ramp({ rolle_mond: '2b2f4a 3e4568', rolle_kreis: '4a3a34 69544a', rolle_kranich: '5a2a2c 7a3f3c', rolle_karpfen: '20414a 386270', rolle_bambus: '3a4426 57643a' }[id] ?? '34483f 4b6356');
  b.rect(x - 11, y - 7, 22, 7, PAPER[1]!); b.rect(x - 11, y - 7, 22, 1, PAPER[2]!); b.rect(x - 8, y - 7, 16, 7, c[0]!); b.rect(x - 8, y - 7, 16, 2, c[1]!); b.rect(x - 1, y - 7, 2, 7, RED); b.rect(x - 13, y - 5, 2, 4, WOOD[1]!); b.rect(x + 11, y - 5, 2, 4, WOOD[1]!);
}
/** Zeichnet einen Gegenstand mit Unterkante y. */
export function drawItem(b: Buf, id: string, x: number, y: number): void {
  x = Math.round(x); y = Math.round(y); const it = ITEM[id]; if (!it) return;
  if (it.pot) { const s = Math.min(0.62, 40 / it.pot.w), h = Math.round(it.pot.h * s) + potRim(it.pot.w * s); drawPot(b, x, y - h, id, s, { empty: true, seed: 3 }); return; }
  if (id === 'kanne') { drawCan(b, x - 22, y - 32, 0, true, 1); return; }
  if (it.kind === 'deko') { const up = it.mount !== 'boden'; drawDeko(b, id, x, up ? y - it.size![1] : y); return; }
  if (isTool(id)) { drawToolIcon(b, id, x, y); return; }
  if (it.kind === 'tisch') table(b, x, y, 24, id);
}
