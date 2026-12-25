/** Mulberry32 mit speicherbarem Zustand. */
export interface HasRng { rng: number }
export function rand(o: HasRng): number {
  o.rng = (o.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(o.rng ^ (o.rng >>> 15), 1 | o.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (o: HasRng, a: number, b: number) => a + rand(o) * (b - a);
/** Zustandsloser Hash für stabile Muster. */
export function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
