import { Buf, hex, mix, ramp, type Col } from '../render/pixel';
import { hash } from '../sim/rng';
import { INK, PAPER, WOOD, WOOD_L } from '../render/props';
import { SKY } from '../render/rooms';
import { daylight } from '../render/light';
import type { Season } from '../config/balance';

/** Bühne des Widgets: ein rundes Fenster mit Blick in den Garten, davor ein Brett für den Baum, darunter das Schild. */
export const W = 110, H = 138, BASE = 90;
const CX = 55, CY = 46, R = 40;
const HILL: Record<Season, Col[]> = { fruehling: ramp('9db9a8 7fa080 5f8562'), sommer: ramp('8db39a 6a9870 4c7a50'), herbst: ramp('c2ad88 b98a5c 94683f'), winter: ramp('b9c6cc d3dcde eef0ec') };
const tint = (c: Col, [r, g, b]: [number, number, number]): Col => (0xff000000 | (Math.min(255, Math.round(((c >> 16) & 255) * b)) << 16) | (Math.min(255, Math.round(((c >> 8) & 255) * g)) << 8) | Math.min(255, Math.round((c & 255) * r))) >>> 0;
const inside = (x: number, y: number) => (x - CX) ** 2 + (y - CY) ** 2 <= (R + 0.5) ** 2;

export function backdrop(season: Season, hour: number): Buf {
  const b = new Buf(W, H), day = daylight(hour), land = HILL[season];
  b.gradient(CX - R, CY - R, 2 * R + 1, R + 26, SKY[season], 0.9);
  if (day.night > 0.6) { for (let i = 0; i < 16; i++) b.set(CX - R + hash(i, 3) * 2 * R, CY - R + hash(i, 4) * 40, PAPER[2]!); b.ellipse(CX + 21, CY - 21, 6, 6, PAPER[2]!); b.ellipse(CX + 24, CY - 23, 5, 5, SKY[season][0]!); }
  else { b.ellipse(CX + 21, CY - 19, 6, 6, hex('#f3cf78')); b.ellipse(CX + 21, CY - 19, 4, 4, hex('#fbe6ac')); }
  for (let x = CX - R; x <= CX + R; x++) {
    const h1 = 13 + Math.sin(x * 0.075 + 1) * 7, h2 = 6 + Math.sin(x * 0.11 + 4) * 4;
    b.rect(x, CY + 20 - h1, 1, 40, land[0]!); b.rect(x, CY + 21 - h2, 1, 40, land[1]!);
    b.rect(x, CY + 23 + Math.round(hash(x >> 1, 8) * 2), 1, 40, land[2]!);
  }
  for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (!b.data[i]) continue; if (!inside(x, y)) b.data[i] = 0; else if (y < CY + 40) { const c = b.data[i]!; b.data[i] = day.night > 0.6 && c === PAPER[2] ? c : tint(c, day.out); } }
  // Holzrahmen
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - CX, y - CY); if (d <= R - 0.5 || d > R + 5.5) continue; const l = (x - CX + (y - CY) * 1.4) / (R * 1.7); b.set(x, y, d > R + 4.5 || d <= R + 0.5 ? INK : WOOD[l < -0.45 ? 5 : l < 0.35 ? 4 : 3]!); }
  return b;
}

/** Brett und Schild. Das Brett liegt vor dem Fenster, der Topf steht darauf. */
export function front(b: Buf): void {
  b.rect(3, BASE - 2, W - 6, 8, INK); b.rect(4, BASE - 1, W - 8, 2, WOOD_L[4]!); b.rect(4, BASE + 1, W - 8, 4, WOOD_L[2]!); b.rect(4, BASE + 4, W - 8, 1, WOOD_L[1]!);
  for (let x = 6; x < W - 6; x++) if (hash(x >> 2, 5) < 0.3) b.set(x, BASE + 2, WOOD_L[1]!);
  for (const x of [16, W - 18]) { b.rect(x, BASE + 6, 2, 4, hex('#8e6a4a')); }
  const y = BASE + 9, h = H - y; b.rect(1, y + 1, W - 2, h - 2, INK); b.rect(2, y, W - 4, h, INK); b.rect(2, y + 1, W - 4, h - 2, WOOD_L[1]!); b.rect(2, y + 1, W - 4, 1, WOOD_L[3]!);
  b.rect(4, y + 3, W - 8, h - 6, PAPER[1]!); b.rect(4, y + 3, W - 8, 1, PAPER[0]!); b.rect(4, y + 4, 1, h - 7, PAPER[0]!);
}

/** Was gerade durch die Luft schwebt: Blüten, Laub, Schnee oder abends Glühwürmchen. */
export function drift(b: Buf, season: Season, hour: number, beat: number): void {
  const night = daylight(hour).night > 0.6; if (season === 'sommer' && !night) return;
  const cols: Record<Season, Col[]> = { fruehling: ramp('efb9c2 fbe3df'), sommer: ramp('f3e58a c9d86a'), herbst: ramp('d98a3c b3552a'), winter: ramp('ffffff e4ebee') };
  for (let i = 0; i < (season === 'winter' ? 14 : 6); i++) {
    const p = (beat * (season === 'sommer' ? 0.004 : 0.012 + hash(i, 1) * 0.01) + hash(i, 2)) % 1, x = Math.round(CX - R + ((hash(i, 6) + p * 0.25 + Math.sin(beat * 0.2 + i) * 0.02) % 1) * 2 * R), y = Math.round(CY - R + p * 2 * R);
    if (season === 'sommer' && (beat + i * 3) % 7 < 3) continue;
    if (!inside(x, y) || !inside(x + 1, y)) continue; const c = cols[season][i & 1]!; b.set(x, y, c); if (season !== 'sommer' && season !== 'winter') b.set(x + 1, y + (beat + i) % 2, mix(c, INK, 0.1));
  }
}

/** Rundes Täfelchen für den nächsten Handgriff. */
export function badge(b: Buf): void { b.ellipse(95, 13, 11.7, 11.7, INK); b.ellipse(95, 13, 10.6, 10.6, WOOD_L[3]!); b.ellipse(95, 13, 9.4, 9.4, PAPER[2]!); }
