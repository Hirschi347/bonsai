/** Kleiner Pixelpuffer. Alles im Spiel wird hier ohne Kantenglättung gezeichnet. */
export type Col = number;
export const hex = (s: string): Col => {
  const n = parseInt(s.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};
export const ramp = (s: string): Col[] => s.split(' ').map((x) => hex('#' + x));
export function mix(a: Col, b: Col, f: number): Col {
  const g = 1 - f;
  const r = (a & 255) * g + (b & 255) * f, gr = ((a >> 8) & 255) * g + ((b >> 8) & 255) * f, bl = ((a >> 16) & 255) * g + ((b >> 16) & 255) * f;
  return (0xff000000 | (Math.round(bl) << 16) | (Math.round(gr) << 8) | Math.round(r)) >>> 0;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x: number, y: number) => BAYER[(x & 3) + (y & 3) * 4]!;
export class Buf {
  data: Uint32Array;
  constructor(public w: number, public h: number) { this.data = new Uint32Array(w * h); }
  clear(c: Col = 0) { this.data.fill(c); }
  set(x: number, y: number, c: Col) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = c; }
  get(x: number, y: number): Col { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[(y | 0) * this.w + (x | 0)]!; }
  rect(x: number, y: number, w: number, h: number, c: Col) {
    x = Math.round(x); y = Math.round(y); const x1 = Math.min(this.w, x + Math.round(w)), y1 = Math.min(this.h, y + Math.round(h));
    for (let j = Math.max(0, y); j < y1; j++) this.data.fill(c, j * this.w + Math.max(0, x), Math.max(j * this.w + Math.max(0, x), j * this.w + x1));
  }
  frame(x: number, y: number, w: number, h: number, c: Col) { this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c); this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c); }
  line(x0: number, y0: number, x1: number, y1: number, c: Col) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let n = 0; n < 4000; n++) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Col | ((x: number, y: number, u: number, v: number) => Col)) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v > 1) continue;
      const k = typeof c === 'number' ? c : c(x, y, u, v); if (k) this.set(x, y, k);
    }
  }
  /** Verlauf mit geordnetem Rastern zwischen festen Farbtönen. */
  gradient(x: number, y: number, w: number, h: number, cols: Col[], soft = 0.8) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) { const f = (j / Math.max(1, h)) * (cols.length - 1), i = Math.floor(f), r = f - i;
      for (let k = 0; k < w; k++) this.set(x + k, y + j, r > 0.5 + (bayer(x + k, y + j) - 0.5) * soft ? cols[Math.min(cols.length - 1, i + 1)]! : cols[i]!); }
  }
  blit(b: Buf, dx: number, dy: number) {
    dx = Math.round(dx); dy = Math.round(dy);
    for (let y = Math.max(0, -dy); y < b.h && y + dy < this.h; y++) for (let x = Math.max(0, -dx); x < b.w && x + dx < this.w; x++) { const c = b.data[y * b.w + x]!; if (c) this.data[(y + dy) * this.w + x + dx] = c; }
  }
  /** Zeichnet ein Muster aus Textzeilen; Leerzeichen und Punkt sind durchsichtig. */
  sprite(x: number, y: number, rows: string[], pal: Record<string, Col>, flip = false) {
    x = Math.round(x); y = Math.round(y);
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[flip ? r.length - 1 - i : i]!]; if (c) this.set(x + i, y + j, c); } });
  }
}
