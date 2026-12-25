import { clamp, hash } from '../sim/rng';
import { ramp, type Buf } from './pixel';
import { potRim, potSize } from './pot';
const C = ramp('5f97aa 9cc7ce e2f2ee');
/** Feine Strahlen aus der Brause. (x, y) ist die Brause, flow 0 bis 1 die Menge, dir die Richtung des Halses. */
export function drawPour(b: Buf, x: number, y: number, cx: number, cy: number, w: number, flow: number, dir: number, time: number): void {
  const n = Math.round(46 * flow), reach = w * 0.36;
  for (let i = 0; i < n; i++) {
    const q = (hash(i, 3) + time * (1.5 + hash(i, 5) * 0.4)) % 1, off = (hash(i, 4) - 0.5) * 9, x0 = x + dir * 1 + off * 0.35, y0 = y + 1 + Math.abs(off) * 0.25, x1 = clamp(x0 + dir * (7 + hash(i, 6) * 5) + off * 0.9, cx - reach, cx + reach), h = Math.max(6, cy - y0);
    const X = x0 + (x1 - x0) * q, Y = y0 + h * (0.28 * q + 0.72 * q * q) - Math.sin(q * 3.14) * 3; b.rect(X, Y, 1, q > 0.35 ? 3 : 2, C[i % 3]!);
    if (q > 0.93) { b.set(X - 2, cy - 2, C[2]!); b.set(X + 2, cy - 1, C[1]!); }
  }
}
/** Einzelne Tropfen, die nach dem Loslassen noch fallen. since ist die Zeit seit dem Loslassen. */
export function drawAfterDrip(b: Buf, x: number, y: number, cy: number, since: number): void { for (const d of [0.05, 0.28, 0.62]) { const q = (since - d) / 0.42; if (q > 0 && q < 1) b.rect(x, y + 2 + (cy - y - 2) * q * q, 1, 2, C[1]!); else if (q >= 1 && q < 1.35) { b.set(x - 2, cy - 1, C[2]!); b.set(x + 2, cy - 1, C[1]!); } } }
/** Wasser, das unten aus der Schale läuft, dazu eine kleine Pfütze. */
export function drawDrain(b: Buf, cx: number, top: number, pot: string, k: number, amount: number, time: number): void {
  if (amount <= 0) return; const ps = potSize(pot, k), base = top + ps.h + potRim(ps.w);
  b.ellipse(cx, base + 1, ps.w * 0.5 * (0.55 + 0.45 * amount), 2.4, (_x, _y, u, v) => (u * u + v * v > 0.7 ? C[0]! : v < -0.2 ? C[2]! : C[1]!));
  for (let i = 0; i < Math.round(9 * amount); i++) { const q = (hash(i, 7) + time * 1.6) % 1; b.rect(cx + (hash(i, 8) - 0.5) * ps.w * 0.72, base - 4 + q * 5, 1, 2, C[1 + (i % 2)]!); }
}
