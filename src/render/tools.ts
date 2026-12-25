import { hash } from '../sim/rng';
import { MOSS } from './palette';
import { Buf, hex, ramp, type Col } from './pixel';
/** Werkzeuge und Pflegemittel. Alle teilen dieselben Rampen, dieselbe dunkle Kontur und das Licht von links oben. */
const INK = hex('#2b2326'), STEEL = ramp('2c2f36 555b63 8b9297 c9cfcd f1f3ee'), COP = ramp('4a2a1c 7d4526 b06a38 d99a58 f4cd90'), REDS = ramp('5a1c1c 8f2b27 bd4334 dd7458'), WOODS = ramp('3a2823 6b4c38 9a7450 c9a87c'), PAP = ramp('b9a888 d8c8a4 f1e7cd'), SOILS: Record<string, Col[]> = { akadama: ramp('8a4a24 b06a34 d1904e'), bims: ramp('a49a84 cfc7b4 f0ece0'), lava: ramp('2e1f22 5a3834 85584c') };
const clampI = (v: number, n: number) => Math.max(0, Math.min(n, Math.round(v)));

/* ---------- Gießkanne ---------- */
/** Kännchen aus Kupfer mit langem Hals und feiner Brause. (u, v) mit u zur Brause hin und v nach oben, Nullpunkt an der Brause. */
function canAt(u: number, v: number): Col {
  // Brause: flache Scheibe, leicht nach oben gerichtet
  const bu = (u + 1) * 0.55 + v * 0.835, bv = -(u + 1) * 0.835 + v * 0.55; // entlang der Halsrichtung und quer dazu
  if (bu > -1.4 && bu <= 1.4 && Math.abs(bv) <= 4.6) return bu > 0.5 ? (Math.abs(Math.round(bv)) % 2 ? COP[1]! : COP[4]!) : COP[bv > 0 ? 3 : 2]!;
  if (bu > -3.6 && bu <= -1.2 && Math.abs(bv) <= 1.6 + (bu + 3.6) * 0.8) return COP[bv > 0.4 ? 3 : bv < -1.4 ? 0 : 2]!;
  // Hals: lange Linie zum Bauch
  const x0 = -34, y0 = -23, q = Math.max(0, Math.min(1, ((u + 2) * (x0 + 2) + (v + 2) * (y0 + 2)) / ((x0 + 2) ** 2 + (y0 + 2) ** 2))), dx = u - (-2 + (x0 + 2) * q), dy = v - (-2 + (y0 + 2) * q), dist = Math.hypot(dx, dy), th = 1.05 + q * 1.15;
  const bx = u + 45, by = v + 21, body = Math.abs(bx) <= 12.6 && by >= -9 && by <= 9 && !(Math.abs(bx) > 11 && Math.abs(by) > 7.6);
  if (body) { const f = bx / 12.6; let t = 2.4 - f * f * 1.5 + (f < -0.2 && f > -0.62 ? 1.3 : 0) - (f > 0.7 ? 0.6 : 0); if (by > 7.4) t += 0.9; else if (by > 6.2) t -= 1; if (by < -7.6) t -= 1.1; if (Math.abs(by + 3.5) < 0.6) t -= 0.7; return COP[clampI(t, 4)]!; }
  if (by > 9 && by <= 10.6 && bx > -10.6 && bx < 2) return by > 9.8 ? COP[3]! : INK;
  if (dist <= th) return COP[dy > 0.3 ? 4 : dy < -0.9 ? 1 : 2]!;
  // Strebe zwischen Bauch und Hals
  if (Math.abs(v - (-12.6 - (u + 33) * -0.02)) < 0.7 && u > -33 && u < -19) return COP[1]!;
  // Bügel vom Rand über den Bauch nach hinten
  const hx = (u + 46) / 13.4, hy = (v + 12) / 13.6, hr = Math.hypot(hx, hy); if (hy > -0.12 && hr > 0.87 && hr <= 1.03) return COP[hr > 0.965 ? 4 : 1]!;
  return 0;
}
export const CAN = { w: 60, tilt: 1.02 };
/** (x, y) ist die Brause. right: Der Bauch liegt rechts davon. tilt 0 steht aufrecht, 1 ist ganz geneigt. */
const cans = new Map<string, Buf>();
export function drawCan(b: Buf, x: number, y: number, tilt: number, right: boolean, k = 1): void {
  // Die Kanne zu berechnen dauert länger als der ganze Raum. Darum gibt es 24 fertige Neigungen.
  const step = Math.round(tilt * 24), key = `${step}|${right}|${k}`, m = Math.ceil(66 * k) + 1; let hit = cans.get(key);
  if (!hit) {
    hit = new Buf(2 * m + 1, 2 * m + 1); const a = (step / 24) * CAN.tilt, c = Math.cos(a), s = Math.sin(a), R = 66 * k, row = 2 * m + 1, cell = new Uint32Array(row * row);
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) { const px = (right ? -i : i) / k, py = -j / k; cell[(j + m) * row + i + m] = canAt(px * c - py * s, px * s + py * c); }
    const at = (i: number, j: number) => cell[(j + m) * row + i + m] ?? 0;
    for (let j = -Math.floor(R); j <= R; j++) for (let i = -Math.floor(R); i <= R; i++) { const q = at(i, j); if (q) hit.set(m + i, m + j, q); else if (at(i + 1, j) || at(i - 1, j) || at(i, j + 1) || at(i, j - 1)) hit.set(m + i, m + j, INK); }
    if (cans.size > 80) cans.clear(); cans.set(key, hit);
  }
  b.blit(hit, Math.round(x) - m, Math.round(y) - m);
}

/* ---------- Hand für die Fingerprobe ---------- */
const HAND = ['.....kk.........', '....khhk........', '....khmk........', '....khmk........', '....khmk........', '....khmkkk......', '....khmkhmkkk...', '....khmkhmkhmkk.', '.kk.khmkhmkhmkhk', 'khhkkhmmhmmhmkmk', 'khmmkhmmmmmmmmmk', '.khmmhmmmmmmmmdk', '..khmmmmmmmmmmdk', '...khmmmmmmmmdk.', '....kmmmmmmmddk.', '....kddddddddk..', '....kbbbbbbbbk..', '....kbcbcbcbbk..'];
export function drawHand(b: Buf, x: number, y: number, press = 0, down = true): void { // (x, y) ist die Fingerspitze
  const p: Record<string, Col> = { k: INK, h: hex('#f0cba8'), m: hex('#dca884'), d: hex('#b57f60'), b: hex('#2a456b'), c: hex('#6a97b5') }, r = down ? [...HAND].reverse() : HAND; b.sprite(x - 5, down ? y - 17 + press : y, r, p);
}

/* ---------- Kleine Symbole und Regalware ---------- */
const TOOLS = ['akadama', 'bims', 'lava', 'netz', 'duenger', 'paste', 'spray', 'draht1', 'draht2', 'draht3', 'tuch', 'drahtschere', 'schere', 'zange', 'jinzange', 'samen'];
export const isTool = (id: string) => TOOLS.includes(id) || id.startsWith('samen_');
const outline = (b: Buf) => { const o = b.data.slice(); for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { if (o[y * b.w + x]) continue; const g = (i: number, j: number) => (i < 0 || j < 0 || i >= b.w || j >= b.h ? 0 : o[j * b.w + i]!); if (g(x + 1, y) || g(x - 1, y) || g(x, y + 1) || g(x, y - 1)) b.set(x, y, INK); } };
const memo = new Map<string, Buf>();
function toolBuf(id: string): Buf {
  const hit = memo.get(id); if (hit) return hit; const b = new Buf(26, 28), x = 13, y = 27;
  if (id in SOILS) { // Offener Jutesack, man sieht die Körner
    const j = ramp('7d6540 a78d5c c9b07c e6d3a4'), g = SOILS[id]!; for (let i = 0; i < 17; i++) { const m = i < 2 ? 7.5 : 8.4 + Math.sin(i * 0.2) * 1.6; for (let q = -Math.round(m); q <= m; q++) b.set(x + q, y - 17 + i, j[clampI(2 - (q / m) * 1.3 + ((q + i) % 3 === 0 ? 0.35 : 0) - (i > 14 ? 1 : 0), 3)]!); }
    b.ellipse(x, y - 17, 8, 3.6, (px, py) => g[Math.min(2, Math.floor(hash(px >> 1, py >> 1, 4) * 3))]!); for (let q = -8; q <= 8; q++) b.set(x + q, y - 15 + Math.round(Math.sqrt(1 - (q / 8.6) ** 2) * 1.6), j[3]!); b.rect(x - 4, y - 10, 8, 6, PAP[2]!); b.rect(x - 3, y - 9, 6, 4, g[1]!); b.set(x - 2, y - 8, g[2]!); b.set(x + 1, y - 7, g[0]!); }
  else if (id === 'netz') { for (let k = 0; k < 3; k++) { const Y = y - 3 - k * 4, X = x - 12 + k; for (let j = 0; j < 7; j++) for (let i = 0; i < 18; i++) { const o = Math.round((6 - j) * 0.5); if (i % 3 === 0 || j % 3 === 0) b.set(X + i + o, Y - 6 + j, i < 2 || j < 1 ? hex('#a9c07a') : hex(k % 2 ? '#5f7f45' : '#789a55')); } } }
  else if (id === 'duenger') { for (let j = 0; j < 14; j++) for (let i = -8; i <= 8; i++) b.set(x + i, y - 14 + j, WOODS[clampI(2 - (i / 8) * 1.1 - (j % 7 === 6 ? 1 : 0), 3)]!); b.rect(x - 9, y - 17, 19, 3, WOODS[2]!); b.rect(x - 9, y - 17, 19, 1, WOODS[3]!); b.rect(x - 5, y - 11, 10, 8, PAP[2]!); b.sprite(x - 3, y - 10, ['..g..g', '.gG.gg', '.ggGg.', '..gg..', '..g...'], { g: MOSS.moos![1]!, G: MOSS.moos![3]! }); for (const [i, j] of [[-6, 18], [-2, 19], [3, 18], [6, 19]] as const) b.rect(x + i, y - j, 3, 2, hex('#8a6a2c')); }
  else if (id === 'paste') { const g = ramp('2f4a44 4a6d62 74988a b0ccbd'); for (let j = 0; j < 10; j++) for (let i = -8; i <= 8; i++) b.set(x + i, y - 10 + j, g[clampI(2 - (i / 8) * 1.2, 3)]!); b.rect(x - 9, y - 14, 19, 4, WOODS[1]!); b.rect(x - 9, y - 14, 19, 1, WOODS[3]!); b.rect(x - 5, y - 8, 11, 6, PAP[2]!); b.rect(x - 3, y - 6, 7, 1, REDS[2]!); b.rect(x - 3, y - 4, 5, 1, WOODS[1]!); b.line(x + 5, y - 15, x + 10, y - 25, WOODS[3]!); b.line(x + 6, y - 15, x + 11, y - 25, WOODS[1]!); }
  else if (id === 'spray') { const g = ramp('5f8a86 86b0a8 b4d5cb e2f1ea'); for (let j = 0; j < 15; j++) { const m = j < 3 ? 3 + j : 6; for (let i = -m; i <= m; i++) b.set(x + i, y - 15 + j, j > 6 || i === -m ? g[clampI(2.2 - (i / 6) * 1.2 - (j > 6 ? 0.8 : 0), 3)]! : g[3]!); } b.rect(x - 2, y - 18, 5, 3, STEEL[2]!); b.rect(x - 7, y - 23, 11, 5, REDS[2]!); b.rect(x - 7, y - 23, 11, 1, REDS[3]!); b.rect(x - 9, y - 22, 2, 2, STEEL[3]!); b.line(x + 3, y - 18, x + 6, y - 14, REDS[1]!); b.line(x + 4, y - 18, x + 7, y - 14, REDS[1]!); }
  else if (id.startsWith('draht') && id !== 'drahtschere') { const n = +id[5]!, th = [2.2, 3.4, 5][n - 1]!, step = [1.1, 1.9, 2.6][n - 1]!; b.ellipse(x, y - 9, 10, 9, (px, py) => { const d = Math.hypot((px - x) / 10, (py - y + 9) / 9) * 10; if (d < 10 - th - 1.2) return 0; const ring = ((10 - d) % step) / step, a = Math.atan2(py - y + 9, px - x); return COP[clampI(2.6 - Math.sin(a) * 1.2 - Math.cos(a) * 0.6 - (ring > 0.62 ? 1.6 : 0), 4)]!; }); for (const a of [0.5, 2.6, 4.7]) b.rect(x + Math.cos(a) * 8.4 - 1, y - 9 + Math.sin(a) * 7.4 - 1, 3, 3, WOODS[1]!); b.line(x + 8, y - 14, x + 11, y - 20, COP[3]!); if (n > 1) b.line(x + 9, y - 14, x + 12, y - 20, COP[1]!); }
  else if (id === 'tuch') { const g = ramp('2a456b 416a92 6a97b5 b3cedb'); for (let j = 0; j < 11; j++) for (let i = -10; i <= 9; i++) { const wv = Math.sin(i * 0.5) * 1.4; b.set(x + i, y - 11 + j + Math.round(wv * (j > 7 ? 1 : 0.3)), g[clampI(1.6 + Math.sin(i * 0.5 + 1) * 0.9 - (j > 5 && j < 8 ? 1 : 0), 3)]!); } for (let i = -8; i < 9; i += 4) { b.set(x + i, y - 9, g[3]!); b.set(x + i + 2, y - 5, g[3]!); } b.rect(x - 10, y - 12, 13, 2, g[3]!); }
  else if (id === 'schere') { // Schwarze Bonsaischere mit großen Griffen
    for (let i = 0; i < 12; i++) { b.rect(x - 1.6 + i * 0.12, y - 26 + i, 2, 1, i < 2 ? STEEL[4]! : STEEL[3]!); b.rect(x + 1 - i * 0.05, y - 25 + i, 1, 1, STEEL[1]!); } b.rect(x - 1, y - 15, 3, 3, STEEL[2]!); b.set(x, y - 14, STEEL[4]!); for (const s of [-1, 1]) for (let a = 0; a < 6.3; a += 0.06) { const X = x + s * 4.6 + Math.cos(a) * 4.2, Y = y - 6.6 + Math.sin(a) * 6; b.set(Math.round(X), Math.round(Y), STEEL[Math.sin(a) < -0.3 ? 2 : 1]!); b.set(Math.round(X + 0.7), Math.round(Y), STEEL[Math.cos(a) < 0 ? 2 : 1]!); } }
  else if (id === 'drahtschere' || id === 'zange' || id === 'jinzange') { const grip = id === 'zange' ? REDS : id === 'drahtschere' ? ramp('1f3a36 345e56 4f8a7c 86b9a8') : STEEL.slice(0, 4);
    if (id === 'zange') { b.ellipse(x - 3, y - 20, 3.4, 5.4, (_x, _y, u, v) => STEEL[clampI(2.6 - u - v * 0.6, 4)]!); b.ellipse(x + 4, y - 20, 3.4, 5.4, (_x, _y, u, v) => STEEL[clampI(1.9 - u - v * 0.6, 4)]!); b.ellipse(x + 0.5, y - 22, 1.7, 3.4, 0xff000000); for (let j = -26; j < -18; j++) for (let i = -1; i < 3; i++) if (b.get(x + i, y + j) === 0xff000000) b.set(x + i, y + j, 0); }
    else if (id === 'jinzange') { for (let i = 0; i < 9; i++) { b.rect(x - 2 - i * 0.12, y - 26 + i, 2, 1, STEEL[3]!); b.rect(x + 1 + i * 0.12, y - 26 + i, 2, 1, STEEL[1]!); if (i % 2) { b.set(x, y - 26 + i, STEEL[4]!); } } b.rect(x - 3, y - 17, 7, 2, STEEL[2]!); }
    else { for (let i = 0; i < 6; i++) { b.rect(x - 3 + i * 0.5, y - 22 + i, 3, 1, STEEL[3]!); b.rect(x + 1 + (5 - i) * 0.3 - 0.4, y - 22 + i, 3, 1, STEEL[1]!); } }
    b.ellipse(x + 0.5, y - 14.5, 2.6, 2.2, (_x, _y, u, v) => STEEL[clampI(2.4 - u - v, 4)]!); for (let i = 0; i < 13; i++) { const o = 1.4 + Math.sin((i / 12) * 2.3) * 4; b.rect(x - o - 1, y - 13 + i, 3, 1, grip[clampI(3 - i * 0.02, 3)]!); b.rect(x - o + 1, y - 13 + i, 1, 1, grip[1]!); b.rect(x + o - 0.4, y - 13 + i, 3, 1, grip[1]!); b.rect(x + o - 0.4, y - 13 + i, 1, 1, grip[2]!); } }
  else { // Samentütchen, die Farbe verrät die Art
    const c = ramp({ samen_ficus: '2f6b3f 86b85c', samen_ulme: '4a7437 a4bf62', samen_wacholder: '1c4238 4c8150', samen_ahorn: '8a2422 dc4f35', samen_ginkgo: '94701c efc93f', samen_kiefer: '183c34 44764a', samen_kirsche: '8f4a68 e6a6b6' }[id] ?? '4a7437 a4bf62'); b.rect(x - 7, y - 19, 14, 19, PAP[2]!); b.rect(x + 5, y - 19, 2, 19, PAP[1]!); b.rect(x - 7, y - 19, 14, 4, c[0]!); b.rect(x - 7, y - 16, 14, 1, PAP[0]!); b.ellipse(x - 0.5, y - 9, 4, 4, (_x, _y, u, v) => c[u + v < 0.3 ? 1 : 0]!); b.rect(x - 1, y - 5, 1, 3, WOODS[1]!); b.rect(x - 4, y - 2, 7, 1, WOODS[2]!); }
  outline(b); memo.set(id, b); return b;
}
/** Zeichnet ein Werkzeug mit der Unterkante y. */
export function drawToolIcon(b: Buf, id: string, x: number, y: number): void { b.blit(toolBuf(id), Math.round(x) - 13, Math.round(y) - 27); }
