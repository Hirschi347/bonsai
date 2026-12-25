import { MON, START_ITEMS, TICK_MS, TICKS_PER_DAY, type SpeciesId, SPECIES, WATER } from '../config/balance';
import { news, stepTree } from './care';
import { stepDay } from './progress';
import { hash } from './rng';
import type { Game, Today, Tree } from './types';

export const SAVE_VERSION = 4;
export function newGame(now: number, seed: number): Game {
  return {
    version: SAVE_VERSION, seed, rng: seed, lastReal: now, peak: 0, simMs: 0, tick: 0,
    trees: [], nextTree: 1, seeds: {}, coldbox: [], items: { ...START_ITEMS }, mon: MON.start, xp: 0,
    tasks: {}, flags: { stufe: 1 }, exhibit: { slots: [null, null, null], table: 'tisch_nuss', visitors: 0 },
    deko: [], nextDeko: 1, prep: null, gifts: {}, stock: { turn: 0, sold: {} }, merchant: { last: '', seen: [], tick: 0 }, vacation: false, news: [], seen: [], intro: 0,
    settings: { volMusic: 0.5, volSound: 0.6, volAmbient: 0.5, music: true, sound: true, ambient: true, fontScale: 1, widget: false, widgetTree: null, autostart: false, notify: true, lastNotifyDay: '', calm: false },
  };
}
export const freshDay = (): Today => ({ low: 100, wet: 0, stress: 0, health: 100, fit: 1, ticks: 0 });
export function makeTree(g: Game, species: SpeciesId, pot: string): Tree {
  const id = g.nextTree++, seed = Math.floor(hash(g.seed, id, 77) * 2 ** 31), sp = SPECIES[species];
  return {
    id, species, seed, rng: seed, name: sp.name, sown: g.tick, ripe: 0, phase: 0,
    loc: 'fenster', homeLoc: 'fenster', style: null, rot: 0,
    water: WATER.sown, wetTicks: 0, rootDamage: 0, dryTicks: 0, lastWilt: g.tick, fert: 0, stress: 0, stressLog: [], health: 90,
    critical: false, rescueUntil: 0, dead: false, diedAt: 0, pot, soil: { akadama: 5, bims: 3, lava: 2 }, repotTick: g.tick, restUntil: 0, pest: null,
    heightGoal: sp.height * (0.9 + hash(seed, 1) * 0.2), segs: [], nextId: 1, lastPrune: g.tick,
    deko: [], oldMoss: 0, today: freshDay(), goodDays: 0, lastDay: '', diary: [], snaps: [], reward: {}, bestForm: 0,
  };
}
export function step(g: Game): void {
  g.tick++;
  for (const c of g.coldbox) if (++c.ticks === TICKS_PER_DAY) news(g, `Kältekiste: Der Samen für ${SPECIES[c.species].name} hatte genug Kälte. Du kannst ihn jetzt säen.`, 'gut');
  for (const t of g.trees) stepTree(g, t);
  if (g.tick % TICKS_PER_DAY === 0) stepDay(g);
}
/** Rechnet bis zur echten Uhrzeit nach. Feste Ticks, daher ist die Stückelung egal. */
export function advance(g: Game, now: number): number {
  let dt = Number.isFinite(now) ? now - g.lastReal : 0;
  // Springt die Uhr zurück und später wieder vor, war niemand so lange weg. Gezählt wird nur, was über den alten Stand hinausgeht.
  if (dt < 0) g.peak = Math.max(g.peak, g.lastReal);
  else if (g.peak && dt > TICKS_PER_DAY * TICK_MS) dt = Math.max(0, now - g.peak);
  if (now >= g.peak) g.peak = 0;
  if (Number.isFinite(now)) g.lastReal = now;
  if (!(dt > 0)) return 0;
  g.simMs += dt;
  const target = Math.floor(g.simMs / TICK_MS), n = target - g.tick;
  // Mehr als drei Jahre am Stück ist eine falsch gestellte Uhr, keine Abwesenheit.
  if (n > TICKS_PER_DAY * 1100) { g.simMs -= dt; return 0; }
  for (let i = 0; i < n; i++) step(g);
  return n;
}
