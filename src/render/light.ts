import type { Buf } from './pixel';
import { bayer } from './pixel';
export type RGB = [number, number, number];
/** Umgebungslicht nach echter Uhrzeit. */
export function daylight(hour: number): { out: RGB; night: number } {
  const keys: [number, RGB, number][] = [[0, [0.4, 0.46, 0.72], 1], [5, [0.44, 0.48, 0.72], 1], [6.5, [0.88, 0.72, 0.72], 0.45], [8.5, [1, 0.97, 0.92], 0], [16.5, [1, 0.98, 0.93], 0], [18.5, [1, 0.8, 0.62], 0.25], [20, [0.66, 0.56, 0.72], 0.7], [21.5, [0.44, 0.48, 0.74], 1], [24, [0.4, 0.46, 0.72], 1]];
  let i = 0; while (i < keys.length - 2 && hour >= keys[i + 1]![0]) i++;
  const a = keys[i]!, b = keys[i + 1]!, f = Math.min(1, Math.max(0, (hour - a[0]) / (b[0] - a[0])));
  const m = (x: number, y: number) => x + (y - x) * f;
  return { out: [m(a[1][0], b[1][0]), m(a[1][1], b[1][1]), m(a[1][2], b[1][2])], night: m(a[2], b[2]) };
}
export interface Lamp { x: number; y: number; r: number; power?: number }
/** Lichtkarte aus Umgebungslicht und Laternen, in gerasterten Stufen. */
export class Light {
  private key = ''; private map = new Uint16Array(0); private table: RGB[] = [];
  apply(b: Buf, key: string, amb: (x: number, y: number) => RGB, lamps: Lamp[], night: number): void {
    const k = `${key}|${b.w}x${b.h}`;
    if (k !== this.key) {
      this.key = k; this.map = new Uint16Array(b.w * b.h); this.table = []; const seen = new Map<number, number>();
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
        const a = amb(x, y); let g = 0;
        if (night > 0.05) for (const l of lamps) { const d = Math.hypot(x - l.x, (y - l.y) * 1.15) / l.r; if (d < 1) g = Math.max(g, (1 - d) * (l.power ?? 1)); }
        const s = Math.floor(g * 7 + bayer(x, y) * 0.95) / 7 * night, q = (v: number) => Math.min(20, Math.round(v * 16));
        const r = q(Math.min(1.12, a[0] + s * 0.78)), gr = q(Math.min(1.02, a[1] + s * 0.56)), bl = q(Math.min(1, a[2] + s * 0.18)), id = (r << 10) | (gr << 5) | bl;
        let i = seen.get(id); if (i === undefined) { i = this.table.length; this.table.push([r / 16, gr / 16, bl / 16]); seen.set(id, i); }
        this.map[y * b.w + x] = i;
      }
    }
    if (this.table.length === 1 && this.table[0]!.every((v) => v === 1)) return;
    const d = b.data, m = this.map, t = this.table;
    for (let i = 0; i < d.length; i++) { const c = d[i]!, k3 = t[m[i]!]!; const r = (c & 255) * k3[0], g = ((c >> 8) & 255) * k3[1], bl = ((c >> 16) & 255) * k3[2]; d[i] = (0xff000000 | ((bl > 255 ? 255 : bl) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r)) >>> 0; }
  }
}
