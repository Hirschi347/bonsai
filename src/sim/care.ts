import {
  FERT, GOOD_DAY, GROW_EVERY, HEALTH, ITEM, MAX_CARE_RATE, MON, PEST, PHASE_DAYS, REPOT, SPECIES, STRESS, TICKS_PER_DAY, WATER, WILT, WIRE, XP,
  type Loc, type Season, type SoilMix,
} from '../config/balance';
import { growTree, sprout } from './growth';
import { clamp, rand } from './rng';
import { days, gameYears, seasonOf, seasonPos, ticks } from './time';
import type { Game, Phase, Today, Tree } from './types';

const DT = 1 / TICKS_PER_DAY;
export const LOC_NAMES: Record<Loc, string> = { fenster: 'Drinnen am Fenster', sonne: 'Veranda, Sonne', halbschatten: 'Veranda, Halbschatten', winterschutz: 'Winterschutz', tokonoma: 'Tokonoma' };

export function say(t: Tree, tick: number, text: string): void {
  t.diary.push({ tick, text });
  if (t.diary.length > 140) t.diary.splice(1, 1);
}
export function news(g: Game, text: string, kind: 'gut' | 'info' | 'hilfe', tree?: number): void {
  g.news.push(tree === undefined ? { tick: g.tick, text, kind } : { tick: g.tick, text, kind, tree });
  if (g.news.length > 40) g.news.shift();
}

/** Wie gut passt der Platz? 1 ist ideal. */
export function locFit(t: Pick<Tree, 'species' | 'ripe'>, loc: Loc, s: Season): { fit: number; text: string } {
  const sp = SPECIES[t.species];
  if (loc === 'tokonoma') return { fit: 0.8, text: 'Für die Ausstellung in Ordnung, auf Dauer fehlt hier Licht.' };
  if (!sp.outdoor) {
    if (loc === 'fenster') return { fit: 1, text: 'Hell und warm, genau richtig.' };
    if (s === 'sommer') return { fit: loc === 'halbschatten' ? 1 : loc === 'sonne' ? 0.85 : 0.5, text: 'Im Sommer tut ihm frische Luft gut. Vor dem Herbst muss er wieder rein.' };
    if (s === 'winter') return { fit: 0.1, text: 'Viel zu kalt. Er ist ein Tropenbaum und gehört ans Fenster.' };
    return { fit: 0.55, text: 'Die Nächte sind ihm zu kühl. Am Fenster steht er besser.' };
  }
  if (loc === 'fenster') {
    if (sp.indoor) return { fit: s === 'winter' ? 0.9 : 1, text: 'Hell und geschützt, das passt.' };
    return s === 'winter' ? { fit: 0.25, text: 'Er braucht die kalte Winterruhe. Drinnen kommt er nicht zur Ruhe.' } : { fit: 0.45, text: 'Er ist ein Freilandbaum und möchte nach draußen.' };
  }
  if (loc === 'winterschutz') return s === 'winter' ? { fit: 1, text: 'Kühl, aber vor hartem Frost geschützt. Ideal für die Winterruhe.' } : { fit: 0.5, text: 'Jetzt ist es hier zu dunkel. Stell ihn auf die Veranda.' };
  if (s === 'winter') return { fit: 0.8, text: 'Die Kälte braucht er. Bei hartem Frost sind die Wurzeln im Winterschutz sicherer.' };
  if (t.species === 'kiefer' || t.species === 'wacholder') return loc === 'sonne' ? { fit: 1, text: 'Volle Sonne, so mag er es.' } : { fit: 0.75, text: 'Er kommt zurecht, hätte aber gern mehr Sonne.' };
  if (s === 'sommer') return loc === 'halbschatten' ? { fit: 1, text: 'Vor der Mittagssonne geschützt, sehr gut.' } : { fit: t.species === 'ahorn' ? 0.65 : 0.85, text: 'Die Mittagssonne ist kräftig. Halbschatten wäre im Sommer besser.' };
  return loc === 'sonne' ? { fit: 1, text: 'Viel Licht für kräftiges Wachstum.' } : { fit: 0.92, text: 'Ein guter, ruhiger Platz.' };
}
export function bestLoc(t: Tree, s: Season): Loc {
  return (['fenster', 'sonne', 'halbschatten', 'winterschutz'] as Loc[]).reduce((a, b) => (locFit(t, b, s).fit > locFit(t, a, s).fit ? b : a));
}
const soilNorm = (m: SoilMix) => { const n = m.akadama + m.bims + m.lava || 1; return { a: m.akadama / n, b: m.bims / n, l: m.lava / n }; };
export function soilMatch(t: Tree): number {
  const x = soilNorm(t.soil), y = soilNorm(SPECIES[t.species].soil);
  return 1 - (Math.abs(x.a - y.a) + Math.abs(x.b - y.b) + Math.abs(x.l - y.l)) / 2;
}
/** Umtopf-Intervall in Ticks */
export function repotDue(t: Tree): number {
  const f = t.phase <= 2 ? REPOT.youngFactor : t.phase >= 5 ? REPOT.oldFactor : 1;
  return ticks(REPOT.dueDays * f) - 0;
}
export const potAge = (t: Tree, tick: number) => tick - t.repotTick;

/** Wasserverbrauch pro Tick. Simulation und Prognose nutzen beide genau diese Funktion. */
export function waterLoss(t: Tree, tick: number): number {
  const sp = SPECIES[t.species], s = seasonOf(tick), soil = soilNorm(t.soil);
  const hold = 1.2 - 0.4 * soil.a + 0.12 * soil.l;
  const overdue = potAge(t, tick) > repotDue(t) ? 1.15 : 1;
  const size = t.phase <= 1 ? 0.85 : 1;
  let loss = WATER.lossPerDay[s] * (ITEM[t.pot]?.pot?.dry ?? 1) * WATER.loc[t.loc] * sp.water * hold * overdue * size;
  if (t.water > WATER.wet) loss *= 1 + soil.l + soil.b * 0.5;
  return loss * DT;
}
export function forecastWater(t: Tree, tick: number, vacation = false, limit = WATER.low): number {
  if (vacation || t.dead) return Infinity;
  const c = { ...t };
  let n = 0;
  while (c.water > limit && n < TICKS_PER_DAY * 30) { c.water = Math.max(0, c.water - waterLoss(c, tick + n)); n++; }
  return n;
}
export function addStress(t: Tree, tick: number, n: number, text: string): void {
  t.stress = clamp(t.stress + n, 0, 100);
  t.stressLog.push({ tick, text, n: Math.round(n) });
  if (t.stressLog.length > 6) t.stressLog.shift();
}

export function phaseFor(t: Tree): Phase {
  const r = t.ripe, m = SPECIES[t.species].mature;
  return r < PHASE_DAYS.keimling ? 0 : r < PHASE_DAYS.jung ? 1 : r < PHASE_DAYS.ausbildung ? 2 : r < m ? 3 : r < PHASE_DAYS.alt ? 4 : 5;
}
export function careRate(t: Tree, tick: number): number {
  const s = seasonOf(tick), w = t.water;
  if (t.dead || t.critical || t.dryTicks > ticks(WILT.brownDays)) return 0;
  const water = w <= 0 ? 0.1 : w < 20 ? 0.6 : w < WATER.low ? 0.9 : w <= WATER.wet ? 1.02 : 0.85;
  const fert = s === 'winter' ? 1 : t.phase < 2 ? 1 : t.fert < FERT.low ? 0.93 : 1.03;
  const loc = 0.6 + 0.4 * locFit(t, t.loc, s).fit;
  const stress = t.stress > STRESS.warn ? 0.7 : 1;
  const root = potAge(t, tick) > repotDue(t) * 1.6 ? 0.92 : 1;
  const soil = 0.95 + 0.06 * soilMatch(t);
  return Math.min(MAX_CARE_RATE, water * fert * loc * stress * root * soil * (0.45 + 0.55 * Math.min(1, t.health / 80)));
}

export function snap(t: Tree, tick: number): void {
  const r = (v: number, k: number) => Math.round(v * k) / k + 0, idx = new Map(t.segs.map((s, i) => [s.id, i]));
  t.snaps.push({ tick, ripe: r(t.ripe, 10), h: Math.round(t.health), rot: r(t.rot, 100), pot: t.pot,
    s: t.segs.flatMap((s) => [idx.get(s.p) ?? -1, r(s.a, 100), r(s.y, 100), r(s.l, 10), r(s.t, 10), s.g + (s.jin ? 10 : 0), r(s.leaf, 20)]) });
  if (t.snaps.length > 56) t.snaps = t.snaps.filter((_, i) => i % 2 === 0 || i > 40);
}

const PHASE_TEXT = ['', 'Der Samen ist gekeimt. Zwei kleine Blätter schauen heraus.', 'Aus dem Keimling ist eine Jungpflanze geworden.', 'Der Stamm ist kräftig genug: Jetzt beginnt die Gestaltung.', 'Der Baum ist reif und darf in die Ausstellung.', 'Ein alter Bonsai mit tiefer Rinde und Moos am Fuß.'];

/** Was heute einem guten Tag im Weg steht. Leer heißt: bisher alles gut. */
/** Die fünf Bedingungen für einen guten Tag. Baum-Ansicht und Tageswechsel nutzen dieselbe Liste. */
export function dayRules(d: Today): { ok: boolean; rule: string; gap: string }[] {
  return [
    { ok: d.low >= GOOD_DAY.water, rule: `Wasser nie unter ${GOOD_DAY.water}`, gap: 'Die Erde war zu trocken.' },
    { ok: d.wet <= ticks(WATER.wetGraceDays), rule: `Höchstens ${Math.round(WATER.wetGraceDays * 24)} Stunden über ${GOOD_DAY.wet}`, gap: 'Die Erde war zu lange nass.' },
    { ok: d.stress < GOOD_DAY.stress, rule: `Stress unter ${GOOD_DAY.stress}`, gap: 'Er hatte zu viel Stress.' },
    { ok: d.health > GOOD_DAY.health, rule: `Gesundheit über ${GOOD_DAY.health}`, gap: 'Er ist noch nicht gesund genug.' },
    { ok: d.fit >= GOOD_DAY.fit, rule: 'Ein Standort, der ihm passt', gap: 'Der Standort passte nicht.' },
  ];
}
export const dayGaps = (d: Today): string[] => dayRules(d).filter((r) => !r.ok).map((r) => r.gap);
function stepToday(g: Game, t: Tree, fit: number): void {
  const d = t.today;
  d.low = Math.min(d.low, t.water); d.wet = Math.max(d.wet, t.water > GOOD_DAY.wet ? t.wetTicks : 0); d.stress = Math.max(d.stress, t.stress);
  d.health = Math.min(d.health, t.health); d.fit = Math.min(d.fit, fit); d.ticks++;
  if (g.tick % TICKS_PER_DAY !== 0) return;
  // Nur volle Tage zählen; wer mittags sät, beginnt am nächsten Tag.
  if (t.phase >= 1 && d.ticks >= TICKS_PER_DAY) {
    const gaps = dayGaps(d);
    if (!gaps.length) { t.goodDays++; g.xp += GOOD_DAY.xp; g.mon += GOOD_DAY.mon; }
    t.lastDay = gaps[0] ?? 'gut';
  }
  t.today = { low: t.water, wet: 0, stress: t.stress, health: t.health, fit, ticks: 0 };
}

function stepWilt(g: Game, t: Tree): void {
  if (t.water <= 0) t.dryTicks++;
  else t.dryTicks = Math.max(0, t.dryTicks - (t.rescueUntil > g.tick ? 6 : 1));
  if (t.water <= 0) t.lastWilt = g.tick;
  if (!t.critical && t.dryTicks >= ticks(WILT.criticalDays)) {
    t.critical = true;
    say(t, g.tick, 'Er ist sehr schwach. Eine Rettungspflege kann ihm helfen.');
    news(g, `${t.name} ist sehr schwach. Mit etwas Wasser und einer Rettungspflege kann er sich erholen.`, 'hilfe', t.id);
  }
  if (t.dryTicks >= ticks(WILT.deathDays)) {
    t.dead = true; t.diedAt = g.tick; t.pest = null; t.health = 0;
    for (const s of t.segs) { s.leaf = 0; delete s.w; }
    if (t.loc === 'tokonoma') { g.exhibit.slots = g.exhibit.slots.map((x) => (x === t.id ? null : x)); t.loc = t.homeLoc; }
    say(t, g.tick, 'Der Baum hat seine Zeit beendet. Sein silbernes Holz bleibt als Erinnerung.');
    news(g, `${t.name} ist zu Totholz geworden. Du kannst ihn als Erinnerung behalten.`, 'info', t.id);
  }
}

function stepPhase(g: Game, t: Tree): void {
  const p = phaseFor(t);
  if (p <= t.phase) return;
  t.phase = p;
  if (p >= 1) sprout(t);
  g.xp += XP.phase[p]!; g.mon += MON.phase[p]!;
  say(t, g.tick, PHASE_TEXT[p]!); snap(t, g.tick);
  news(g, `${t.name}: ${PHASE_TEXT[p]}`, 'gut', t.id);
}

export function stepTree(g: Game, t: Tree): void {
  if (t.dead) return;
  const tick = g.tick, s = seasonOf(tick), sp = SPECIES[t.species];
  if (g.vacation) {
    // Der Gärtner hält alles stabil, das Wachstum pausiert.
    t.water += clamp(65 - t.water, -1, 4);
    t.dryTicks = Math.max(0, t.dryTicks - 4); t.wetTicks = 0; t.repotTick++;
    t.stress = Math.max(0, t.stress - STRESS.decayPerDay * DT);
    if (t.critical && t.dryTicks === 0) { t.critical = false; t.health = Math.max(t.health, 36); }
    if (t.health < 80) t.health += HEALTH.upPerDay * DT * 0.5;
    if (t.fert > 0 && t.fert < 20 && s !== 'winter') t.fert = 20;
    t.today = { low: t.water, wet: 0, stress: t.stress, health: t.health, fit: 1, ticks: 0 };
    return;
  }
  t.water = Math.max(0, t.water - waterLoss(t, tick));
  t.fert = Math.max(0, t.fert - FERT.lossPerDay * DT);

  // Staunässe
  if (t.water > WATER.wet && tick - t.sown > ticks(1)) t.wetTicks++; else t.wetTicks = Math.max(0, t.wetTicks - 2);
  if (t.wetTicks > ticks(WATER.wetGraceDays)) {
    if (t.rootDamage === 0) say(t, tick, 'Die Erde ist seit Längerem sehr nass. Die Wurzeln brauchen Luft.');
    t.rootDamage = Math.min(100, t.rootDamage + WATER.rootDamagePerDay * DT * (sp.forgiving + 0.2) * (1.4 - soilNorm(t.soil).l));
  } else if (t.water < WATER.high) t.rootDamage = Math.max(0, t.rootDamage - WATER.rootHealPerDay * DT);

  stepWilt(g, t);
  if (t.dead) return;

  // Stress
  const fit = locFit(t, t.loc, s).fit;
  t.stress -= STRESS.decayPerDay * DT;
  if (t.water <= 5) t.stress += 14 * DT * sp.forgiving;
  if (t.fert > FERT.burn) t.stress += 16 * DT;
  if (fit < 0.5) t.stress += 15 * DT;
  if (t.pest) { t.pest.n = Math.min(100, t.pest.n + 7 * DT); t.stress += 11 * DT * (t.pest.n / 60); }
  if (t.restUntil > tick && t.loc === 'sonne') t.stress += 14 * DT;
  t.stress = clamp(t.stress, 0, 100);

  // Gesundheit folgt langsam einem Zielwert
  let goal = 100;
  if (t.water <= 0) goal -= 45 + days(t.dryTicks) * 8; else if (t.water < 20) goal -= 12 * sp.forgiving;
  goal -= t.rootDamage * 0.8 + (1 - fit) * 45;
  if (t.phase >= 2 && s !== 'winter' && t.fert < FERT.low) goal -= 8;
  if (t.fert > FERT.burn) goal -= 20;
  if (t.stress > STRESS.harm) goal -= 55; else if (t.stress > STRESS.warn) goal -= 15;
  if (t.pest) goal -= t.pest.n * 0.3;
  const rescue = t.rescueUntil > tick;
  if (t.critical) goal = rescue && t.water > 15 ? 70 : 12;
  goal = clamp(goal, 2, 100);
  t.health += clamp(goal - t.health, -HEALTH.downPerDay * DT * (sp.forgiving * 0.5 + 0.5), HEALTH.upPerDay * DT * (rescue ? 1.8 : 1));
  if (t.critical && t.health > 35 && t.dryTicks < ticks(1)) {
    t.critical = false; g.flags.rettung = 1;
    say(t, tick, 'Er hat sich erholt und treibt wieder aus.');
    news(g, `${t.name} hat sich erholt.`, 'gut', t.id);
  }

  // Schädlinge
  if (!t.pest && t.phase >= 2 && tick % TICKS_PER_DAY === 0) {
    const p = t.stress > PEST.stressFrom ? PEST.stressed : PEST.base;
    if (rand(t) < p * (s === 'winter' ? 0.3 : 1)) {
      t.pest = { kind: rand(t) < 0.5 ? 'blattlaus' : 'spinnmilbe', n: 15 };
      news(g, `${t.name} hat ${t.pest.kind === 'blattlaus' ? 'Blattläuse' : 'Spinnmilben'}. Wisch sie einfach ab.`, 'hilfe', t.id);
    }
  }

  // Reife und Wachstum
  const rate = careRate(t, tick);
  if (t.phase > 0 || t.water > 20) t.ripe += rate * DT;
  stepPhase(g, t);
  if (tick % GROW_EVERY === 0) growTree(t, tick, rate);
  if (t.phase >= 5) t.oldMoss = Math.min(1, t.oldMoss + DT / 30);

  // Draht
  let bite = false;
  for (const x of t.segs) if (x.w) {
    x.w.age += DT * WIRE.ageFactor[s];
    x.w.set = Math.min(1, x.w.set + DT / WIRE.setDays);
    if (x.w.age > WIRE.biteDays) { if (x.scar === 0) bite = true; x.scar = Math.min(1, x.scar + WIRE.scarPerDay * DT); }
  }
  if (bite && !t.reward['biss' + Math.floor(days(tick) / 9)]) {
    t.reward['biss' + Math.floor(days(tick) / 9)] = tick;
    say(t, tick, 'Der Draht wächst ein. Er sollte jetzt ab.');
    news(g, `${t.name}: Der Draht wächst ein. Nimm ihn bald ab.`, 'hilfe', t.id);
  }

  stepToday(g, t, fit);
  // Einmal am Tag
  if (tick % TICKS_PER_DAY === 0) {
    if (tick % (TICKS_PER_DAY * 3) === 0 && t.phase >= 1) snap(t, tick);
    if (!sp.evergreen && s === 'herbst' && seasonPos(tick) > 0.35 && t.phase >= 2) {
      const k = 'herbst' + Math.floor(gameYears(tick));
      if (!t.reward[k]) {
        t.reward[k] = tick;
        say(t, tick, t.species === 'ahorn' ? 'Sein Laub leuchtet rot.' : t.species === 'ginkgo' ? 'Seine Fächer sind golden geworden.' : 'Das Laub färbt sich.');
        if (t.health > 60) g.flags['herbst_' + t.species] = 1;
        if (!g.flags.laubfall) { g.flags.laubfall = 1; news(g, 'Laubbäume werfen im Herbst ihr Laub ab. Das ist normal: Sie ruhen bis zum Frühling.', 'info', t.id); }
      }
    }
    if (t.species === 'kirsche' && s === 'fruehling' && t.phase >= 3 && t.health > 60 && !t.reward['bluete' + Math.floor(gameYears(tick))]) {
      t.reward['bluete' + Math.floor(gameYears(tick))] = tick; g.flags.bluete = 1; say(t, tick, 'Sakura! Er steht in voller Blüte.');
    }
  }
}
