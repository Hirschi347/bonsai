import { DEKO } from '../config/deko';
import { ITEM, ITEMS, REPOT, SHOP, SPECIES, SPECIES_IDS, type Item, type SpeciesId, type Zone } from '../config/balance';
import { levelOf, livingTrees } from './progress';
import { hash } from './rng';
import { SEASONS, ticks } from './time';
import type { Game } from './types';

const SEED_STOCK = 2, SOILS = ['akadama', 'bims', 'lava'] as const;
export const seedId = (s: SpeciesId) => 'samen_' + s;
export const turnOf = (g: Game) => Math.floor(g.tick / ticks(SHOP.turnDays));
export const nextTurn = (g: Game) => ticks(SHOP.turnDays) - (g.tick % ticks(SHOP.turnDays));
/** Mischt eine Liste einmal je Spielstand. Danach wandert ein Fenster darüber, so kommt alles regelmäßig wieder. */
const shuffled = <T extends { id: string }>(l: T[], seed: number) => l.map((i, k) => ({ i, r: hash(seed, k, 811) })).sort((a, b) => a.r - b.r).map((x) => x.i);
const windowOf = <T>(l: T[], turn: number, n: number): T[] => (l.length <= n ? l : Array.from({ length: n }, (_, k) => l[(turn * n + k) % l.length]!));
export const ZONES: Zone[] = ['baum', 'toko', 'haus', 'garten'];
const pool = (g: Game, z: Zone) => shuffled(DEKO.filter((d) => d.zone === z && !d.season), g.seed);
/** Mit jeder Jahreszeit im Spiel kommt eine neue Lieferung. */
export function shopOffer(g: Game, turn = turnOf(g)): { items: Item[]; seeds: SpeciesId[]; nextIn: number } {
  const lvl = levelOf(g.xp), season = SEASONS[turn % 4]!;
  const pots = shuffled(ITEMS.filter((i) => i.kind === 'schale' && !i.always && i.price > 0 && i.level <= lvl), g.seed), tables = ITEMS.filter((i) => i.kind === 'tisch' && i.level <= lvl);
  return {
    items: [...ITEMS.filter((i) => i.always && i.level <= lvl), ...windowOf(pots, turn, SHOP.pots), ...windowOf(tables, turn, 1), ...ZONES.flatMap((z) => windowOf(pool(g, z), turn, SHOP.perZone)), ...DEKO.filter((d) => d.season === season)],
    seeds: SPECIES_IDS.filter((s) => SPECIES[s].level <= lvl), nextIn: nextTurn(g),
  };
}
/** In wie vielen Ticks liegt dieses Stück wieder im Laden? 0 heißt: jetzt. */
export function backIn(g: Game, id: string): number {
  const now = turnOf(g); for (let k = 0; k < 40; k++) if (shopOffer(g, now + k).items.some((i) => i.id === id)) return k === 0 ? 0 : nextTurn(g) + ticks(SHOP.turnDays) * (k - 1);
  return Infinity;
}
const sold = (g: Game, id: string) => (g.stock.turn === turnOf(g) ? g.stock.sold[id] ?? 0 : 0);
export const stockOf = (g: Game, id: string): number => Math.max(0, (id.startsWith('samen_') ? SEED_STOCK : ITEM[id]!.stock) - sold(g, id));
function take(g: Game, id: string): void { const turn = turnOf(g); if (g.stock.turn !== turn) g.stock = { turn, sold: {} }; g.stock.sold[id] = (g.stock.sold[id] ?? 0) + 1; }
export interface Result { ok: boolean; msg: string }
const yes = (msg: string): Result => ({ ok: true, msg }), no = (msg: string): Result => ({ ok: false, msg });
export function buy(g: Game, id: string): Result {
  const it = ITEM[id]; if (!it) return no('Das gibt es nicht.');
  if (it.level > levelOf(g.xp)) return no(`Das gibt es ab Stufe ${it.level}.`);
  if (it.kind === 'werkzeug' && g.items[id]) return no('Das hast du schon.');
  if (!shopOffer(g).items.some((i) => i.id === id)) return no('Das ist gerade nicht im Laden.');
  if (!stockOf(g, id)) return no('Davon ist nichts mehr da. Die nächste Lieferung bringt neue Ware.');
  if (g.mon < it.price) return no('Dafür reichen die Mon noch nicht.');
  g.mon -= it.price; take(g, id); g.items[id] = (g.items[id] ?? 0) + (it.pack ?? 1);
  return yes(`${it.name} liegt jetzt im Lager.`);
}
export const giftLeft = (g: Game, s: SpeciesId) => (g.gifts[s] ?? 0) < (SPECIES[s].gift ?? 0);
export function buySeed(g: Game, s: SpeciesId): Result {
  const sp = SPECIES[s]; if (sp.level > levelOf(g.xp)) return no(`Diese Samen gibt es ab Stufe ${sp.level}.`);
  if (giftLeft(g, s)) { g.gifts[s] = (g.gifts[s] ?? 0) + 1; g.seeds[s] = (g.seeds[s] ?? 0) + 1; return yes(`Ein Samen ${sp.name}, geschenkt. Er liegt in der Werkstatt.`); }
  if (!stockOf(g, seedId(s))) return no('Davon ist kein Samen mehr da. Die nächste Lieferung bringt neue.');
  if (g.mon < sp.price) return no('Dafür reichen die Mon noch nicht.');
  g.mon -= sp.price; take(g, seedId(s)); g.seeds[s] = (g.seeds[s] ?? 0) + 1; return yes(`Ein Samen ${sp.name}, gut verpackt.`);
}
/** Hilfe gegen Festsitzen: nur ohne lebenden Baum, ohne Samen, ohne offenes Geschenk und mit zu wenig Mon. */
export function needsHelp(g: Game): boolean {
  if (livingTrees(g).length || g.coldbox.length || g.prep?.seed || Object.values(g.seeds).some((n) => (n ?? 0) > 0)) return false;
  if (SPECIES_IDS.some((s) => giftLeft(g, s))) return false;
  return g.mon < Math.min(...SPECIES_IDS.filter((s) => SPECIES[s].level <= levelOf(g.xp)).map((s) => SPECIES[s].price));
}
const soilLeft = (g: Game) => SOILS.reduce((n, k) => n + (g.items[k] ?? 0), 0) + (g.prep?.layers.length ?? 0);
/** Was zum Säen noch fehlt: Erde, Netz oder ein Topf. */
const lacking = (g: Game) => ({ soil: soilLeft(g) < REPOT.soilParts, net: !g.items.netz && !g.prep?.net, pot: !g.prep && !ITEMS.some((i) => i.pot && (g.items[i.id] ?? 0) > 0) });
/** Ein Samen ohne Erde, Netz oder Topf hilft nicht weiter, wenn auch das Geld fehlt. */
export const needsSoil = (g: Game): boolean => { const l = lacking(g), cost = (l.soil ? ITEM.akadama!.price * Math.ceil((REPOT.soilParts - soilLeft(g)) / (ITEM.akadama!.pack ?? 1)) : 0) + (l.net ? ITEM.netz!.price : 0) + (l.pot ? ITEM.anzucht!.price : 0); return !livingTrees(g).length && cost > g.mon; };
function fillUp(g: Game): void { const l = lacking(g); if (l.soil) g.items.akadama = (g.items.akadama ?? 0) + REPOT.soilParts - soilLeft(g); if (l.net) g.items.netz = 1; if (l.pot) g.items.anzucht = 1; }
export function help(g: Game): Result {
  if (!needsHelp(g) && needsSoil(g)) { fillUp(g); return yes('Der Händler legt dir bereit, was zum Säen fehlt: „Das habe ich übrig.“'); }
  if (!needsHelp(g)) return no('Gerade brauchst du keine Hilfe, du hast alles, was du brauchst.');
  g.seeds.ulme = (g.seeds.ulme ?? 0) + 1;
  // Ohne Erde, Netz und Topf nützt der schönste Samen nichts.
  fillUp(g);
  return yes('Der Händler schenkt dir einen Samen: „Jeder fängt einmal neu an.“ Er liegt in der Werkstatt.');
}
