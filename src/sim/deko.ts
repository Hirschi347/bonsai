import { ITEM } from '../config/balance';
import { clamp } from './rng';
import type { DecoZone, Game, PotDeco, RoomDeco, Tree } from './types';
/** Deko frei platzieren, verschieben, spiegeln und zurücklegen. Sie wirkt nirgends auf die Pflege. */
export const POT_DECO_MAX = 7, ZONE_MAX = 16;
const has = (g: Game, id: string) => (g.items[id] ?? 0) > 0;
export function placeRoom(g: Game, id: string, zone: DecoZone, x: number, y: number, flip = false): RoomDeco | string {
  if (ITEM[id]?.zone !== zone) return 'Das passt an einen anderen Ort.';
  if (!has(g, id)) return 'Davon ist nichts mehr im Lager.';
  if (g.deko.filter((d) => d.zone === zone).length >= ZONE_MAX) return 'Hier ist es schon sehr voll. Leg erst etwas zurück ins Lager.';
  g.items[id]!--; const d: RoomDeco = { n: g.nextDeko++, id, zone, x: clamp(x, 0, 1), y: clamp(y, 0, 1), flip }; g.deko.push(d); return d;
}
export function placePot(g: Game, t: Tree, id: string, x: number, y: number, flip = false): PotDeco | string {
  if (ITEM[id]?.zone !== 'baum') return 'Das ist zu groß für die Schale.';
  if (!has(g, id)) return 'Davon ist nichts mehr im Lager.';
  if (t.deko.length >= POT_DECO_MAX) return 'Mehr passt nicht auf die Erde. Leg erst etwas zurück ins Lager.';
  g.items[id]!--; const d: PotDeco = { n: g.nextDeko++, id, x: clamp(x, -1, 1), y: clamp(y, -1, 1), flip }; t.deko.push(d); return d;
}
export function moveDeko(d: RoomDeco | PotDeco, x: number, y: number): void { const lo = 'zone' in d ? 0 : -1; d.x = clamp(x, lo, 1); d.y = clamp(y, lo, 1); }
export function backToStore(g: Game, n: number, t?: Tree): string | null {
  const list: { n: number; id: string }[] = t ? t.deko : g.deko, i = list.findIndex((d) => d.n === n); if (i < 0) return null;
  const [d] = list.splice(i, 1); g.items[d!.id] = (g.items[d!.id] ?? 0) + 1; return d!.id;
}
