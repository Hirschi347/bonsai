import { dekoBuf } from '../render/deko';
import { Buf, hex, ramp } from '../render/pixel';
import { drawItem } from '../render/props';
import { drawWare } from '../render/rooms';
import { drawCan, drawHand } from '../render/tools';
import { ITEM } from '../config/balance';
/** Pixel-Symbole als Bilddaten für HTML. Vergrößert wird nur ganzzahlig. */
interface Img { url: string; w: number; h: number }
const imgs = new Map<string, Img>();
export function bufUrl(b: Buf): string { const c = document.createElement('canvas'); c.width = b.w; c.height = b.h; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.data.buffer as ArrayBuffer), b.w, b.h), 0, 0); return c.toDataURL(); }
const D = hex('#2b2326'), draw: Record<string, (b: Buf) => void> = {
  wasser: (b) => { for (let y = 0; y < 13; y++) { const w = y < 7 ? y * 0.62 : 4.3 - (y - 8) * (y - 8) * 0.17; for (let x = -Math.round(w); x <= w; x++) b.set(8 + x, 1 + y, ramp('2a5870 4589a0 86c0c8')[x > w - 2 || y > 10 ? 0 : x < -w + 2.6 && y > 5 ? 2 : 1]!); } },
  naehr: (b) => { const g = ramp('3b602a 5d8638 a3bd58'); b.rect(7, 7, 2, 7, g[0]!); b.ellipse(5, 6, 3.6, 2.6, g[1]!); b.ellipse(11, 4, 3.6, 2.6, g[2]!); b.rect(3, 14, 11, 1, ramp('6b4a34')[0]!); },
  stress: (b) => { for (let i = 0; i < 14; i++) { b.rect(1 + i, 8 + Math.round(Math.sin(i * 1.1) * 4), 2, 2, hex('#b5662c')); } },
  gesundheit: (b) => { b.sprite(2, 3, ['..rrr..rrr..', '.rhhrrrrrrr.', 'rhhrrrrrrrrr', 'rhrrrrrrrrrr', 'rrrrrrrrrrrd', '.rrrrrrrrrd.', '..rrrrrrrd..', '...rrrrrd...', '....rrrd....', '.....rd.....'], { r: hex('#a8322c'), h: hex('#e28a76'), d: hex('#6d1f1f') }); },
  mon: (b) => { b.ellipse(8, 8, 7, 7, hex('#7a5520')); b.ellipse(7.6, 7.6, 6, 6, hex('#d0a045')); b.ellipse(7.2, 7, 4.6, 4.6, hex('#e8c46c')); b.rect(6, 6, 4, 4, hex('#5a3a1a')); },
  haus: (b) => { for (let i = 0; i < 7; i++) b.rect(8 - i - 1, 1 + i, 2 * i + 2, 1, hex(i % 2 ? '#8f3a34' : '#a8322c')); b.rect(3, 8, 10, 7, hex('#ebe0c2')); b.rect(7, 8, 2, 7, hex('#8e6a4a')); b.frame(3, 8, 10, 7, hex('#553a2c')); },
  werkstatt: (b) => { const w = ramp('553a2c 936b4b c9a87c'); b.rect(1, 9, 14, 2, w[2]!); b.rect(1, 11, 14, 1, w[0]!); b.rect(2, 12, 2, 3, w[1]!); b.rect(12, 12, 2, 3, w[1]!); b.rect(5, 5, 6, 4, hex('#ad673f')); b.rect(4, 4, 8, 1, hex('#d08a5a')); b.rect(7, 1, 1, 3, hex('#5d8638')); b.rect(8, 1, 2, 1, hex('#8bab4e')); b.rect(5, 2, 2, 1, hex('#8bab4e')); },
  ausstellung: (b) => { b.rect(3, 1, 10, 1, D); b.rect(4, 2, 8, 11, hex('#34483f')); b.rect(5, 4, 6, 7, hex('#f7f0dc')); b.rect(3, 13, 10, 2, hex('#553a2c')); b.rect(7, 6, 3, 1, D); b.rect(6, 7, 5, 1, D); },
  lager: (b) => { b.rect(1, 2, 14, 13, hex('#553a2c')); b.rect(2, 3, 12, 5, hex('#241a1c')); b.rect(2, 9, 12, 5, hex('#241a1c')); b.rect(4, 5, 4, 3, hex('#ad673f')); b.rect(10, 4, 3, 4, hex('#739475')); b.rect(4, 11, 3, 3, hex('#cdb583')); b.rect(9, 12, 4, 2, hex('#6a97b5')); },
  laden: (b) => { b.rect(1, 2, 14, 1, D); for (let i = 0; i < 3; i++) b.rect(2 + i * 4, 3, 4 - 1, 9, hex(i % 2 ? '#7d3230' : '#a04a42')); b.ellipse(7.5, 7, 2, 2, hex('#ebe0c2')); },
  buch: (b) => { b.rect(2, 2, 12, 12, hex('#304566')); b.rect(3, 12, 11, 2, hex('#ebe0c2')); b.rect(5, 4, 5, 6, hex('#ebe0c2')); b.rect(7, 5, 1, 4, D); b.rect(2, 2, 1, 12, hex('#1c2a46')); },
  aufgaben: (b) => { b.rect(3, 1, 10, 14, hex('#ebe0c2')); b.frame(3, 1, 10, 14, hex('#8e6a4a')); for (const y of [4, 7, 10]) { b.rect(5, y, 1, 1, hex('#a8322c')); b.rect(7, y, 4, 1, D); } },
  einstellungen: (b) => { b.ellipse(8, 8, 6, 6, hex('#777064')); for (const [x, y] of [[7, 0], [7, 14], [0, 7], [14, 7], [2, 2], [12, 2], [2, 12], [12, 12]] as const) b.rect(x, y, 2, 2, hex('#777064')); b.ellipse(8, 8, 2.4, 2.4, hex('#ebe0c2')); },
  sonne: (b) => { b.ellipse(8, 8, 4.4, 4.4, hex('#d9a045')); b.ellipse(7.4, 7.4, 2.8, 2.8, hex('#f3cf78')); for (const [x, y] of [[7, 0], [7, 14], [0, 7], [14, 7], [2, 2], [12, 2], [2, 12], [12, 12]] as const) b.rect(x, y, 2, 2, hex('#d9a045')); },
  umtopfen: (b) => { b.rect(3, 8, 10, 2, hex('#d08a5a')); b.rect(4, 10, 8, 5, hex('#ad673f')); b.rect(10, 10, 2, 5, hex('#7d4326')); b.rect(7, 1, 2, 4, hex('#a8322c')); b.rect(5, 4, 6, 1, hex('#a8322c')); b.rect(6, 5, 4, 1, hex('#a8322c')); b.rect(7, 6, 2, 1, hex('#a8322c')); },
  bluete: (b) => { const p = ramp('c47a93 efb9c2 fff1ec'); for (let i = 0; i < 5; i++) { const a = -1.57 + (i * 6.283) / 5; b.ellipse(8 + Math.cos(a) * 4, 8 + Math.sin(a) * 4, 2.9, 2.9, (_x, _y, u, v) => p[u + v > 0.5 ? 0 : 1]!); } b.ellipse(8, 8, 1.7, 1.7, hex('#d9a045')); },
  halb: (b) => { draw.bluete!(b); for (let y = 0; y < 16; y++) for (let x = 8; x < 16; x++) if (b.get(x, y)) b.set(x, y, hex('#cbb997')); },
  leer: (b) => { draw.bluete!(b); for (let i = 0; i < 256; i++) if (b.data[i]) b.data[i] = hex('#cbb997'); },
  zu: (b) => { b.line(3, 3, 12, 12, D); b.line(4, 3, 13, 12, D); b.line(12, 3, 3, 12, D); b.line(13, 3, 4, 12, D); },
  ja: (b) => { for (let i = 0; i < 5; i++) b.rect(2 + i, 7 + i, 2, 3, hex('#48633f')); for (let i = 0; i < 8; i++) b.rect(6 + i, 11 - i, 2, 3, hex('#48633f')); },
  warnung: (b) => { for (let i = 0; i < 13; i++) b.rect(8 - i / 2, 1 + i, i + 1, 1, hex('#d9a045')); b.rect(7, 5, 2, 5, D); b.rect(7, 11, 2, 2, D); },
};
function crop(big: Buf): Buf { let x0 = big.w, y0 = big.h, x1 = 0, y1 = 0; for (let y = 0; y < big.h; y++) for (let x = 0; x < big.w; x++) if (big.get(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const n = new Buf(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) n.set(x - x0, y - y0, big.get(x, y)); return n; }
/** Das Bild eines Gegenstands, eng zugeschnitten. */
export function wareBuf(id: string): Buf { const s = id.replace('kalt_', 'samen_'), it = ITEM[s]; if (it?.kind === 'deko') return dekoBuf(s); const b = new Buf(140, 140); if (s === 'finger') drawHand(b, 60, 60); else if (s === 'kanne') drawCan(b, 20, 60, 0, true, 0.66); else if (it?.pot || s.startsWith('samen_')) { if (it?.pot) drawItem(b, s, 70, 100); else drawWare(b, s, 70, 100); } else drawItem(b, s, 70, 100); return crop(b); }
function img(id: string): Img { let u = imgs.get(id); if (u) return u; let b: Buf; if (draw[id]) { b = new Buf(16, 16); draw[id]!(b); } else b = wareBuf(id); u = { url: bufUrl(b), w: b.w, h: b.h }; imgs.set(id, u); return u; }
export const iconUrl = (id: string): string => img(id).url;
/** Symbole der Werkzeugleiste. Alle haben gleich große Pixel und fast dieselbe Höhe, damit Kanne, Hand und Dose zueinander passen. */
export function toolIcon(id: string): string {
  const key = `leiste_${id}`; let u = imgs.get(key);
  if (!u) { let b: Buf; if (id === 'kanne') { const c = new Buf(140, 140); drawCan(c, 20, 60, 0, true, 0.62); b = crop(c); } else b = wareBuf(id); u = { url: bufUrl(b), w: b.w, h: b.h }; imgs.set(key, u); }
  return `<span class="wz"><img src="${u.url}" width="${u.w * 2}" height="${u.h * 2}" alt=""></span>`;
}
/** Passt das Bild in ein Quadrat von size Pixeln ein, mit ganzer Vergrößerung. Zu Großes wird nur verkleinert, wenn es sein muss. */
export function icon(id: string, size = 32): string { const u = img(id), m = Math.floor(size / Math.max(u.w, u.h)), k = m >= 1 ? m : size / Math.max(u.w, u.h); return `<img class="ic" src="${u.url}" width="${Math.round(u.w * k)}" height="${Math.round(u.h * k)}" style="margin:0 ${Math.max(0, Math.round((size - u.w * k) / 2))}px" alt="">`; }
