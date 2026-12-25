import {
  FERT, ITEM, MON, REPOT, SPECIES, STRESS, WATER, WILT, WIRE, XP, type Loc, type SoilMix, type SpeciesId, type StyleId,
} from '../config/balance';
import { addStress, locFit, LOC_NAMES, say, snap } from './care';
import { childrenMap, layout, trunkLen } from './growth';
import { makeTree } from './game';
import { checkTasks, levelOf, livingTrees, slotsOf } from './progress';
import { clamp } from './rng';
import { days, isEarlySpring, isLateWinter, seasonOf, ticks } from './time';
import type { Game, Seg, Tree } from './types';

export interface Result { ok: boolean; msg: string }
const yes = (msg: string): Result => ({ ok: true, msg }), no = (msg: string): Result => ({ ok: false, msg });
export const count = (g: Game, id: string) => g.items[id] ?? 0;
export function give(g: Game, id: string, n = 1): void { g.items[id] = Math.max(0, count(g, id) + n); }
/** Erfahrung für Eingriffe gibt es nur alle paar Tage, damit Klicken nie mehr bringt als Pflege. */
function reward(g: Game, t: Tree, key: string): void {
  const last = t.reward[key];
  if (last === undefined || g.tick - last >= ticks(XP.eingriffPauseDays)) { t.reward[key] = g.tick; g.xp += XP.eingriff; }
}

/* ---------- Topf vorbereiten und säen ---------- */
export type Soil = keyof SoilMix;
export const SOILS: Soil[] = ['akadama', 'bims', 'lava'];
/** Die letzte Schicht kommt erst über den Samen. */
export const FILL = REPOT.soilParts - 1;
export const mixOf = (l: Soil[]): SoilMix => ({ akadama: l.filter((x) => x === 'akadama').length, bims: l.filter((x) => x === 'bims').length, lava: l.filter((x) => x === 'lava').length });
export const POT_NAME = (id: string) => ITEM[id]!.name;
export function prepPot(g: Game, pot: string): Result {
  if (!ITEM[pot]?.pot) return no('Darin lässt sich nichts säen.');
  if (livingTrees(g).length >= slotsOf(g)) return no('Gerade ist kein Platz frei. Mit der nächsten Stufe kommt einer dazu.');
  if (pot !== 'becher' && !count(g, pot)) return no('Dieser Topf ist gerade nicht im Lager.');
  if (g.prep && (g.prep.net || g.prep.layers.length)) return no('Auf dem Tisch steht schon ein angefangener Topf. Leere ihn erst.');
  if (g.prep && g.prep.pot !== 'becher') give(g, g.prep.pot, 1);
  if (pot !== 'becher') give(g, pot, -1);
  g.prep = { pot, net: false, layers: [], seed: null };
  return yes('Der Topf steht auf dem Tisch. Unten ist ein Loch, da gehört ein Netz darüber.');
}
export function prepNet(g: Game): Result {
  const p = g.prep; if (!p) return no('Stell zuerst einen Topf auf den Tisch.');
  if (p.net) return no('Das Netz liegt schon.');
  if (p.layers.length) return no('Das Netz muss unter die Erde. Leere den Topf und fang noch einmal an.');
  if (!count(g, 'netz')) return no('Die Netze sind alle. Der Händler hat welche.');
  give(g, 'netz', -1); p.net = true; return yes('Das Netz liegt über dem Loch. Jetzt kommt die Erde.');
}
export function prepSoil(g: Game, kind: Soil): Result {
  const p = g.prep; if (!p) return no('Stell zuerst einen Topf auf den Tisch.');
  if (!p.net) return no('Leg erst das Netz über das Loch, sonst rieselt die Erde unten heraus.');
  if (!count(g, kind)) return no(`${ITEM[kind]!.name} ist leer. Der Händler hat mehr.`);
  if (!p.seed && p.layers.length >= FILL) return no('Der Topf ist voll genug. Jetzt kommt der Samen hinein.');
  if (p.layers.length >= REPOT.soilParts) return no('Der Samen ist schon bedeckt.');
  give(g, kind, -1); p.layers.push(kind);
  return yes(p.seed ? 'Der Samen ist dünn bedeckt.' : p.layers.length >= FILL ? 'Der Topf ist gefüllt. Jetzt kommt der Samen hinein.' : `Noch ${FILL - p.layers.length === 1 ? 'eine Schaufel' : `${FILL - p.layers.length} Schaufeln`}.`);
}
export function prepUndo(g: Game): Result {
  const p = g.prep; if (!p?.layers.length || p.seed) return no('Hier lässt sich nichts herausnehmen.');
  give(g, p.layers.pop()!, 1); return yes('Eine Schaufel Erde ist wieder im Sack.');
}
export function prepSeed(g: Game, species: SpeciesId): Result {
  const p = g.prep, sp = SPECIES[species]; if (!p) return no('Stell zuerst einen Topf auf den Tisch.');
  if (p.seed) return no('Hier liegt schon ein Samen.');
  if (!p.net) return no('Leg erst das Netz über das Loch.');
  if (p.layers.length < FILL) return no(`Es fehlt noch Erde: ${FILL - p.layers.length === 1 ? 'eine Schaufel' : `${FILL - p.layers.length} Schaufeln`}.`);
  if (sp.cold) {
    const i = g.coldbox.findIndex((c) => c.species === species && c.ticks >= ticks(1));
    if (i < 0) return no('Dieser Samen braucht erst etwa einen Tag in der Kältekiste. In der Natur wäre das der Winter.');
    g.coldbox.splice(i, 1);
  } else { if (!g.seeds[species]) return no('Von dieser Art ist kein Samen da.'); g.seeds[species]!--; }
  p.seed = species; return yes('Der Samen liegt auf der Erde. Deck ihn mit einer Schaufel Erde zu.');
}
/** Leert den Topf. Alles kommt ins Lager zurück. */
export function prepEmpty(g: Game): Result {
  const p = g.prep; if (!p) return no('Auf dem Tisch steht kein Topf.');
  for (const l of p.layers) give(g, l, 1); if (p.net) give(g, 'netz', 1); if (p.pot !== 'becher') give(g, p.pot, 1);
  if (p.seed) { if (SPECIES[p.seed].cold) g.coldbox.push({ species: p.seed, ticks: ticks(1) }); else g.seeds[p.seed] = (g.seeds[p.seed] ?? 0) + 1; }
  g.prep = null; return yes('Alles ist wieder an seinem Platz.');
}
export type PrepStep = 'topf' | 'netz' | 'erde' | 'samen' | 'decken' | 'fertig';
export const prepStep = (g: Game): PrepStep => { const p = g.prep; return !p ? 'topf' : !p.net ? 'netz' : p.seed ? (p.layers.length < REPOT.soilParts ? 'decken' : 'fertig') : p.layers.length < FILL ? 'erde' : 'samen'; };
/** Ist alles im Topf, wird daraus ein Baum. Angegossen wird danach mit der Kanne. */
export function sow(g: Game, name = ''): Result & { tree?: Tree } {
  const p = g.prep, step = prepStep(g);
  if (!p || !p.seed || step !== 'fertig') return no({ topf: 'Stell zuerst einen Topf auf den Tisch.', netz: 'Es fehlt noch das Netz über dem Loch.', erde: 'Es fehlt noch Erde.', samen: 'Es fehlt noch der Samen.', decken: 'Deck den Samen noch dünn mit Erde zu.', fertig: '' }[step]);
  if (livingTrees(g).length >= slotsOf(g)) return no('Gerade ist kein Platz frei. Mit der nächsten Stufe kommt einer dazu.');
  const sp = SPECIES[p.seed], t = makeTree(g, p.seed, p.pot);
  if (name.trim()) t.name = name.trim().slice(0, 24);
  t.soil = mixOf(p.layers); t.loc = t.homeLoc = sp.indoor ? 'fenster' : 'halbschatten'; g.prep = null;
  say(t, g.tick, `${sp.name} gesät. Jetzt schön feucht halten.`); g.trees.push(t); checkTasks(g);
  return { ...yes('Der Samen liegt gut. Jetzt fehlt nur noch Wasser.'), tree: t };
}
export function toColdbox(g: Game, species: SpeciesId): Result {
  if (!SPECIES[species].cold) return no('Dieser Samen braucht keine Kälte. Du kannst ihn gleich säen.');
  if (!g.seeds[species]) return no('Von dieser Art ist kein Samen da.');
  if (g.coldbox.length >= 6) return no('Die Kältekiste ist voll.');
  g.seeds[species]!--; g.coldbox.push({ species, ticks: 0 });
  return yes('Der Samen ruht jetzt kühl und feucht. Nach etwa einem Tag kannst du ihn säen.');
}

export function water(g: Game, t: Tree, amount: number): { drained: boolean } {
  if (t.dead) return { drained: false };
  const was = t.water;
  t.water = clamp(t.water + amount, 0, 100);
  g.flags.gegossen = 1;
  return { drained: t.water >= WATER.overflow && (amount > 0 || was >= WATER.overflow) };
}
/** Gießt genau bis zum Ablaufen, für den Knopf im Widget. */
export const waterFull = (g: Game, t: Tree) => (t.water < WATER.overflow ? water(g, t, WATER.overflow - t.water) : { drained: true });

export function feel(g: Game, t: Tree): 'trocken' | 'leicht feucht' | 'nass' {
  g.flags.probe = 1; checkTasks(g);
  return soilFeel(t);
}
export const soilFeel = (t: Tree) => (t.water < WATER.low ? 'trocken' : t.water <= WATER.overflow ? 'leicht feucht' : 'nass');

export function fertAdvice(g: Game, t: Tree): string | null {
  const s = seasonOf(g.tick), sp = SPECIES[t.species];
  if (t.phase < 2) return 'Keimlinge leben noch vom Samen. Dünger kommt ab der Jungpflanze.';
  if (t.critical || t.rescueUntil > g.tick || t.health < 45 || t.water <= 0) return 'Ein kranker Baum verträgt keinen Dünger. Erst Wasser und Ruhe.';
  if (g.tick - t.repotTick < ticks(FERT.afterRepotDays) && t.reward.umgetopft !== undefined) return 'Er ist frisch umgetopft. Dünger würde die feinen Wurzeln verbrennen.';
  if (s === 'winter' && sp.outdoor) return 'Im Winter ruht er und kann den Dünger nicht nutzen.';
  if (t.fert > 45) return 'Er hat noch genug. Zu viel Dünger macht braune Blattränder.';
  return null;
}
export function fertilize(g: Game, t: Tree): Result {
  if (t.dead) return no('Totholz braucht keinen Dünger.');
  if (t.phase < 2) return no(fertAdvice(g, t)!);
  if (!count(g, 'duenger')) return no('Der Dünger ist leer. Der Händler hat welchen.');
  const bad = fertAdvice(g, t);
  give(g, 'duenger', -1);
  t.fert = Math.min(100, t.fert + FERT.gift);
  if (bad) { addStress(t, g.tick, 14, 'zur falschen Zeit gedüngt'); return yes(bad); }
  return yes('Der Dünger liegt auf der Erde und wirkt mit jedem Gießen.');
}

/* ---------- Schneiden ---------- */
export function subtree(t: Tree, id: number): Set<number> {
  const kids = childrenMap(t.segs), out = new Set<number>(), q = [id];
  while (q.length) { const x = q.pop()!; out.add(x); for (const k of kids.get(x) ?? []) q.push(k.id); }
  return out;
}
/** Ab dieser Stammdicke treibt eine Schnittstelle nicht mehr nach. */
const OLD_WOOD = 6;
/** Altes, dickes Stammholz treibt an der Schnittstelle nicht neu aus. So bleibt der Stamm dort frei. */
const oldWood = (t: Tree, s: Seg): boolean => { const p = t.segs.find((x) => x.id === s.p); return s.g === 1 && !!p && p.g === 0 && p.t > OLD_WOOD; };
export interface CutPlan { ids: Set<number>; kind: 'pflege' | 'gestaltung'; stress: number; wrong: boolean; big: boolean; title: string; text: string; allowed: boolean }
export function planCut(g: Game, t: Tree, segId: number): CutPlan | null {
  const s = t.segs.find((x) => x.id === segId);
  if (!s || t.dead) return null;
  const ids = subtree(t, segId), sp = SPECIES[t.species], season = seasonOf(g.tick);
  const trunkCut = s.g === 0;
  const kind = !trunkCut && (s.g >= 2 || (s.t < 2.6 && ids.size <= 9)) ? 'pflege' : 'gestaltung';
  let wrong = false, when = '';
  if (kind === 'gestaltung') {
    if (sp.evergreen && sp.outdoor) { wrong = season !== 'herbst'; when = 'Nadelbäume schneidet man am besten im Herbst.'; }
    else if (!sp.evergreen) { wrong = !isLateWinter(g.tick); when = 'Laubbäume schneidet man am besten im späten Winter.'; }
    else { wrong = season === 'winter'; when = 'Ficus schneidet man, wenn er kräftig wächst.'; }
  }
  const first = t.segs.find((x) => x.p === -1)!;
  const kept = t.segs.length - ids.size;
  const allowed = s.id !== first.id && t.phase >= 2 && kept >= 3;
  const big = s.t >= 2.4;
  const stress = (kind === 'pflege' ? STRESS.pflegeschnitt : STRESS.gestaltung) * (wrong ? STRESS.wrongSeason : 1);
  // Im Frühling treibt die Kiefer Kerzen. Sie zu zupfen ist ihr Erhaltungsschnitt.
  const candle = t.species === 'kiefer' && !!s.shoot && season === 'fruehling';
  const title = candle ? 'Kerze zupfen' : kind === 'pflege' ? 'Erhaltungsschnitt' : trunkCut ? 'Stammschnitt' : 'Gestaltungsschnitt';
  const text = !allowed ? (t.phase < 2 ? 'Er ist noch zu jung für die Schere.' : 'Hier würde zu wenig vom Baum übrig bleiben.')
    : candle ? 'Jetzt ist die beste Zeit dafür. So bleibt die Kiefer dicht und kompakt.' : kind === 'pflege' ? (oldWood(t, s) ? 'An so altem Holz treibt nichts nach. Die Stelle bleibt frei.' : 'Hier verzweigt er sich danach, das Laub wird dichter.')
      : `${trunkCut ? 'Darunter wächst eine neue Spitze.' : oldWood(t, s) ? 'Der ganze Ast kommt weg, die Stelle bleibt frei.' : 'Der ganze Ast kommt weg.'} ${wrong ? when + ' Jetzt kostet es ihn mehr Kraft.' : 'Die Zeit ist gut dafür.'}`;
  return { ids, kind, stress, wrong, big, title, text, allowed };
}
export function cut(g: Game, t: Tree, segId: number, paste: boolean): Result {
  const plan = planCut(g, t, segId);
  if (!plan) return no('Hier gibt es nichts zu schneiden.');
  if (!plan.allowed) return no(plan.text);
  const s = t.segs.find((x) => x.id === segId)!, parent = t.segs.find((x) => x.id === s.p)!;
  const usePaste = paste && plan.big && count(g, 'paste') > 0;
  if (usePaste) give(g, 'paste', -1);
  t.segs = t.segs.filter((x) => !plan.ids.has(x.id));
  // Knospen, die schon da sind, bleiben: Nach einem Stammschnitt wächst daraus die neue Spitze.
  const bare = oldWood(t, s);
  parent.buds = bare ? parent.buds : Math.min(3, parent.buds + (s.g === 0 ? 2 : s.shoot ? 1 : 2));
  parent.dens = Math.min(1, parent.dens + 0.14);
  for (const x of t.segs) if (x.p === parent.id || x.id === parent.p) x.dens = Math.min(1, x.dens + 0.08);
  if (plan.big) { parent.wound = Math.min(1, s.t / 5) * (count(g, 'zange') ? 0.5 : 1); parent.paste = usePaste; }
  if (s.g === 0) t.heightGoal = Math.max(24, trunkLen(t) * 1.22 + 5);
  t.lastPrune = g.tick;
  addStress(t, g.tick, plan.stress, plan.kind === 'pflege' ? 'Triebe gekürzt' : 'Ast entfernt');
  if (plan.kind === 'gestaltung' || t.diary[t.diary.length - 1]?.text !== 'Triebe gekürzt.') say(t, g.tick, plan.kind === 'pflege' ? 'Triebe gekürzt.' : `${plan.title}.${usePaste ? ' Die Wunde ist mit Paste versorgt.' : ''}`);
  if (plan.kind === 'gestaltung') snap(t, g.tick);
  g.flags.schnitt = 1; if (!plan.wrong) reward(g, t, plan.kind); checkTasks(g);
  return yes(plan.big && !usePaste ? 'Geschnitten. Mit Wundpaste würde die Stelle schneller heilen.' : 'Geschnitten.');
}
export function paste(g: Game, t: Tree): Result {
  const w = t.segs.filter((s) => s.wound > 0.05 && !s.paste);
  if (!w.length) return no('Es gibt keine offene Wunde.');
  if (!count(g, 'paste')) return no('Die Wundpaste ist leer. Der Händler hat welche.');
  give(g, 'paste', -1); for (const s of w) s.paste = true;
  return yes('Die Wunden sind verschlossen.');
}
export function jin(g: Game, t: Tree, segId: number): Result {
  const s = t.segs.find((x) => x.id === segId);
  if (!s || s.g === 0) return no('Wähle einen Ast, keinen Stamm.');
  if (!count(g, 'jinzange')) return no('Dafür brauchst du eine Jin-Zange.');
  if (t.phase < 3) return no('Dafür ist er noch zu jung.');
  if (s.g > 1) return no('Der Zweig ist zu fein. Nimm einen kräftigeren Ast.');
  const ids = subtree(t, segId);
  // Der Ast wird entlaubt und behält nur sein Hauptholz.
  t.segs = t.segs.filter((x) => !ids.has(x.id) || x.g === 1);
  for (const x of t.segs) if (ids.has(x.id)) { x.jin = true; x.leaf = 0; x.tip = false; x.goal = 0; x.buds = 0; delete x.w; }
  addStress(t, g.tick, STRESS.jin, 'Jin gestaltet'); say(t, g.tick, 'Ein Ast wurde zu Jin, silbernem Totholz.');
  return yes('Der Ast ist jetzt Jin. Er bleibt silbern stehen.');
}

/* ---------- Draht ---------- */
export function chain(t: Tree, id: number): Seg[] {
  const kids = childrenMap(t.segs), out: Seg[] = [];
  let s = t.segs.find((x) => x.id === id);
  while (s) { out.push(s); const c: Seg = s; s = (kids.get(c.id) ?? []).find((k) => k.g === c.g && !k.jin); }
  return out;
}
export function wireOn(g: Game, t: Tree, segId: number, gauge: 1 | 2 | 3): Result {
  const c = chain(t, segId);
  if (!c.length || t.dead) return no('Hier ist nichts zum Drahten.');
  if (t.phase < 2) return no('Erst muss der Stamm etwas kräftiger werden.');
  if (c[0]!.jin) return no('Totholz lässt sich nicht biegen.');
  if (c.some((s) => s.w)) return no('Hier liegt schon Draht.');
  if (!count(g, 'draht' + gauge)) return no('Von dieser Stärke ist kein Draht mehr da.');
  if (c[0]!.t > WIRE.holds[3]!) return no('So dickes Holz lässt sich nicht mehr biegen. Hier hilft nur die Schere.');
  give(g, 'draht' + gauge, -1);
  for (const s of c) s.w = { g: gauge, age: 0, d: 0, dy: 0, set: 0 };
  addStress(t, g.tick, STRESS.draht * (t.stress > STRESS.warn ? 1.2 : 1), 'gedrahtet');
  say(t, g.tick, `Draht angelegt (${ITEM['draht' + gauge]!.name}).`);
  g.flags.draht = 1;
  return yes(c[0]!.t > WIRE.holds[gauge]! ? 'Der Draht ist zu dünn für diesen Ast. Er wird nicht halten.' : 'Der Draht sitzt. Zieh jetzt am Ast, um ihn zu biegen.');
}
const SPREAD = [0.5, 0.3, 0.2];
export const bendLimit = (t: Tree, s: Seg) => SPECIES[t.species].flex * (1.05 - 0.055 * s.t) * (s.g === 0 ? 0.9 : 1);
const weight = (i: number, n: number) => (n === 1 ? 1 : n === 2 ? [0.6, 0.4][i]! : SPREAD[i]!);
/** Belastung für eine zusätzliche Biegung. turn dreht den Ast zur Seite. Ab 1 bricht das Holz. */
export function strain(t: Tree, segId: number, delta: number, turn = 0): number {
  const pos = turn || t.segs.some((s) => s.w?.dy) ? layout(t) : null;
  return chain(t, segId).slice(0, 3).reduce((m, s, i, a) => { const w = weight(i, a.length), side = pos ? ((s.w?.dy ?? 0) + turn * w) * Math.sin(pos.get(s.id)!.a) : 0; return Math.max(m, Math.hypot((s.w?.d ?? 0) + delta * w, side) / Math.max(0.12, bendLimit(t, s))); }, 0);
}
export type Tension = 'gut' | 'warnung' | 'gefahr' | 'bruch';
export const tension = (st: number): Tension => (st >= 1 ? 'bruch' : st >= WIRE.danger ? 'gefahr' : st >= WIRE.calm ? 'warnung' : 'gut');
export function applyBend(t: Tree, segId: number, delta: number, turn = 0): void {
  const c = chain(t, segId).slice(0, 3);
  c.forEach((s, i) => { const w = weight(i, c.length); s.a += delta * w; s.y += turn * w; if (s.w) { s.w.d += delta * w; s.w.dy += turn * w; } });
}
/** Biegt einen gedrahteten Ast. So sagt das Spiel vorher, warum es nicht geht. */
export function bendable(t: Tree, segId: number): Result {
  const s = t.segs.find((x) => x.id === segId);
  if (!s?.w) return no('Leg zuerst Draht an.');
  if (s.t > WIRE.holds[s.w.g]!) return no('Der Ast federt zurück. Der Draht ist zu dünn dafür.');
  return yes('');
}
export function bend(g: Game, t: Tree, segId: number, delta: number, turn = 0): Result & { broke?: boolean } {
  const can = bendable(t, segId); if (!can.ok) return can;
  if (strain(t, segId, delta, turn) >= 1) return snapBranch(g, t, segId);
  applyBend(t, segId, delta, turn);
  return yes(`So bleibt er stehen. In etwa ${WIRE.setDays} Tagen hält er die Form von allein.`);
}
/** Der Ast bricht. Das passiert nur, wer bei Rot weiterbiegt. */
export function snapBranch(g: Game, t: Tree, segId: number): Result & { broke: boolean } {
  const s = t.segs.find((x) => x.id === segId)!, ids = subtree(t, segId), parent = t.segs.find((x) => x.id === s.p);
  if (!parent || t.segs.length - ids.size < 3 || s.g === 0) {
    addStress(t, g.tick, STRESS.bruch, 'Stamm angeknackst'); s.scar = Math.min(1, s.scar + 0.4); s.wound = 0.8;
    say(t, g.tick, 'Der Stamm ist beim Biegen angeknackst. Er heilt mit der Zeit.');
    return { ...no('Das Holz ist angeknackst. Es heilt, bleibt aber als Narbe sichtbar.'), broke: true };
  }
  t.segs = t.segs.filter((x) => !ids.has(x.id)); parent.wound = 0.8; parent.buds = 2;
  addStress(t, g.tick, STRESS.bruch, 'Ast gebrochen'); say(t, g.tick, 'Ein Ast ist beim Biegen gebrochen. Aus den Knospen kommt ein neuer.');
  return { ...no('Der Ast ist gebrochen. Das passiert auch Meistern. Neue Knospen treiben bald aus.'), broke: true };
}
/** Nimmt den Draht ab. Ist der Ast noch nicht fest, federt er zum Teil zurück. */
export function wireOff(g: Game, t: Tree, segId: number): Result {
  let root = t.segs.find((x) => x.id === segId);
  if (!root?.w) return no('Hier liegt kein Draht.');
  for (;;) { const p = t.segs.find((x) => x.id === root!.p); if (p?.w && p.g === root.g) root = p; else break; }
  const c = chain(t, root.id).filter((s) => s.w);
  const set = Math.min(...c.map((s) => s.w!.set)), scar = c.some((s) => s.scar > 0.02 && s.w!.age > WIRE.biteDays);
  for (const s of c) { const back = (1 - s.w!.set) * WIRE.springBack; s.a -= s.w!.d * back; s.y -= s.w!.dy * back; delete s.w; }
  if (set >= 0.95 && !scar) { g.flags.drahtGut = 1; reward(g, t, 'draht'); }
  say(t, g.tick, scar ? 'Draht entfernt. Er hat Spuren hinterlassen.' : 'Draht entfernt.');
  checkTasks(g);
  return yes(scar ? 'Der Draht ist ab. Die Spuren verwachsen langsam ein wenig.' : set >= 0.95 ? 'Der Ast hält seine neue Form.' : `Der Ast federt zu etwa ${Math.round((1 - set) * 85)} Prozent zurück. Er war noch nicht fest.`);
}
export const wiredRoots = (t: Tree) => t.segs.filter((s) => s.w && !t.segs.some((p) => p.id === s.p && p.w && p.g === s.g));

/* ---------- Umtopfen ---------- */
export const repotSeasonOk = (g: Game, t: Tree) => isEarlySpring(g.tick) || isLateWinter(g.tick) || (!SPECIES[t.species].outdoor && ['fruehling', 'sommer'].includes(seasonOf(g.tick)));
export function repot(g: Game, t: Tree, pot: string, mix: SoilMix, cutShare: number): Result {
  if (t.dead) return no('Totholz bleibt, wo es ist.');
  if (t.phase < 2) return no('Seine Wurzeln sind noch zu zart. Warte bis zur Jungpflanze.');
  if (pot !== t.pot && pot !== 'becher' && !count(g, pot)) return no('Diese Schale ist gerade nicht im Lager.');
  const n = mix.akadama + mix.bims + mix.lava;
  if (n !== REPOT.soilParts) return no(`Die Mischung braucht genau ${REPOT.soilParts} Teile.`);
  const lack = SOILS.filter((k) => mix[k] > count(g, k));
  if (lack.length) return no(`Dafür fehlt Erde: ${lack.map((k) => `${mix[k] - count(g, k)} Teile ${ITEM[k]!.name}`).join(', ')}. Der Händler hat welche.`);
  for (const k of SOILS) give(g, k, -mix[k]);
  if (pot !== t.pot) { if (t.pot !== 'becher') give(g, t.pot, 1); if (pot !== 'becher') give(g, pot, -1); }
  const wrong = !repotSeasonOk(g, t), tooMuch = cutShare > REPOT.maxCut + 0.01;
  t.pot = pot; t.soil = { ...mix }; t.repotTick = g.tick; t.restUntil = g.tick + ticks(REPOT.restDays); t.reward.umgetopft = g.tick;
  t.wetTicks = 0; t.rootDamage = clamp(t.rootDamage * 0.4 + (tooMuch ? 35 : 0), 0, 100); t.water = 85; t.fert = Math.min(t.fert, 20);
  addStress(t, g.tick, STRESS.umtopfen * (wrong ? STRESS.wrongSeason : 1) * (tooMuch ? 1.4 : 0.8 + cutShare * 0.6), 'umgetopft');
  if (locFit(t, 'halbschatten', seasonOf(g.tick)).fit > 0.7 && t.loc === 'sonne') t.loc = t.homeLoc = 'halbschatten';
  say(t, g.tick, `Umgetopft: ${ITEM[pot]!.name}.`); snap(t, g.tick);
  g.flags.umtopfen = 1; if (!wrong && !tooMuch) reward(g, t, 'umtopfen'); checkTasks(g);
  return yes(tooMuch ? 'Umgetopft. Es waren viele Wurzeln auf einmal, er braucht jetzt besonders viel Ruhe.' : `Umgetopft. Zwei Tage Ruhe${ruheort(g, t)} tun ihm gut.`);
}

/** Der ruhigste Platz, der zu Art und Jahreszeit passt. In der Sonne soll er sich nicht erholen. */
function ruheort(g: Game, t: Tree): string { const s = seasonOf(g.tick), ok = (l: Loc) => locFit(t, l, s).fit >= 0.7; return ok('halbschatten') ? ' im Halbschatten' : ok('winterschutz') ? ' im Winterschutz' : ok('fenster') ? ' am Fenster' : ''; }

/* ---------- Standort, Schädlinge, Rettung ---------- */
export function moveTo(g: Game, t: Tree, loc: Exclude<Loc, 'tokonoma'>): Result {
  if (t.loc === 'tokonoma') return no('Er steht in der Ausstellung. Hol ihn dort zuerst heraus.');
  t.loc = t.homeLoc = loc;
  return yes(`${LOC_NAMES[loc]}: ${locFit(t, loc, seasonOf(g.tick)).text}`);
}
export function wipePest(t: Tree, n: number): boolean {
  if (!t.pest) return true;
  t.pest.n -= n; if (t.pest.n <= 0) { t.pest = null; return true; } return false;
}
export function spray(g: Game, t: Tree): Result {
  if (!t.pest) return no('Er hat keine Schädlinge.');
  if (!count(g, 'spray')) return no('Die Pflanzenseife ist leer. Abwischen mit der Maus geht immer.');
  give(g, 'spray', -1); t.pest = null; say(t, g.tick, 'Schädlinge abgesprüht.');
  return yes('Sauber. Er kann wieder durchatmen.');
}
export function rescue(g: Game, t: Tree): Result {
  if (!t.critical) return no('Er braucht keine Rettungspflege.');
  if (t.rescueUntil > g.tick) return no('Die Rettungspflege läuft schon. Halte ihn leicht feucht.');
  t.rescueUntil = g.tick + ticks(WILT.rescueDays * 2);
  if (t.water < 45) t.water = 45;
  const best = locFit(t, 'halbschatten', seasonOf(g.tick)).fit > 0.7 ? 'halbschatten' : t.loc;
  if (t.loc !== 'tokonoma' && SPECIES[t.species].outdoor) t.loc = t.homeLoc = best;
  say(t, g.tick, 'Rettungspflege begonnen: leicht feucht, schattig, kein Dünger.');
  return yes('Er steht geschützt und bekommt feuchte Luft. Halte ihn einige Tage leicht feucht, mehr braucht er nicht.');
}

/* ---------- Ausstellung und Laden ---------- */
export const slotOpen = (g: Game, slot: number) => slot === 0 || levelOf(g.xp) >= slot * 3 + 1;
export function exhibit(g: Game, t: Tree, slot: number): Result {
  if (t.phase < 4 && !t.dead) return no('Ausgestellt werden reife Bäume. Er braucht noch etwas Zeit.');
  if (!slotOpen(g, slot)) return no(`Dieser Platz öffnet sich mit Stufe ${slot * 3 + 1}.`);
  const old = g.exhibit.slots[slot]; if (old !== null && old !== undefined) unexhibit(g, old);
  g.exhibit.slots = g.exhibit.slots.map((x) => (x === t.id ? null : x));
  g.exhibit.slots[slot] = t.id; t.loc = 'tokonoma';
  say(t, g.tick, 'In der Tokonoma ausgestellt.'); checkTasks(g);
  const place = ['auf dem Ehrenplatz', 'auf dem linken Platz', 'auf dem rechten Platz'][slot]!;
  return yes(t.dead ? `Sein silbernes Holz steht jetzt ${place}.` : `Er steht ${place}. Gieß ihn dort weiter wie gewohnt.`);
}
export function unexhibit(g: Game, id: number): void {
  g.exhibit.slots = g.exhibit.slots.map((x) => (x === id ? null : x));
  const t = g.trees.find((x) => x.id === id); if (t?.loc === 'tokonoma') t.loc = t.homeLoc;
}
export function setStyle(g: Game, t: Tree, s: StyleId | null): Result {
  if (t.phase < 2) return no('Den Stil wählst du, sobald er eine Jungpflanze ist.');
  t.style = s; if (s) say(t, g.tick, `Neues Ziel: ${s[0]!.toUpperCase() + s.slice(1)}.`);
  return yes(s === 'kengai' ? 'Die Hilfslinie zeigt dir den Weg. Nach unten wächst er nicht von allein, das machst du mit Draht.' : s ? 'Die Hilfslinie zeigt dir den Weg. Neue Triebe wachsen sanft in diese Richtung.' : 'Er darf frei wachsen.');
}
export const ageText = (g: Game, t: Tree) => days((t.dead ? t.diedAt : g.tick) - t.sown);
export const startMon = MON.start;
