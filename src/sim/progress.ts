import { levelXp, MON, SLOTS, SPECIES_IDS, SPECIES, TICKS_PER_DAY, DAYS_PER_YEAR } from '../config/balance';
import { news } from './care';
import { scoreForm } from './form';
import { layout } from './growth';
import { ticks } from './time';
import type { Game, Tree } from './types';

export function levelOf(xp: number): number { let l = 1; while (l < 30 && xp >= levelXp(l + 1)) l++; return l; }
export const slotsOf = (g: Game) => SLOTS[Math.min(12, levelOf(g.xp))]!;
export const livingTrees = (g: Game) => g.trees.filter((t) => !t.dead);

export interface Task { id: string; name: string; text: string; mon: number; xp: number; done: (g: Game) => boolean }
const some = (g: Game, f: (t: Tree) => boolean) => g.trees.some((t) => !t.dead && f(t));
export const TASKS: Task[] = [
  { id: 'keim', name: 'Das erste Grün', text: 'Bring einen Samen zum Keimen.', mon: 10, xp: 5, done: (g) => some(g, (t) => t.phase >= 1) },
  { id: 'probe', name: 'Finger in die Erde', text: 'Mach die Fingerprobe.', mon: 5, xp: 3, done: (g) => !!g.flags.probe },
  { id: 'jung', name: 'Aus dem Gröbsten raus', text: 'Zieh eine Jungpflanze groß.', mon: 15, xp: 8, done: (g) => some(g, (t) => t.phase >= 2) },
  { id: 'schnitt', name: 'Der erste Schnitt', text: 'Kürze einen jungen Trieb.', mon: 10, xp: 6, done: (g) => !!g.flags.schnitt },
  { id: 'umtopfen', name: 'Neue Erde', text: 'Topfe einen Baum um.', mon: 15, xp: 8, done: (g) => !!g.flags.umtopfen },
  { id: 'draht', name: 'Erster Draht ohne Narben', text: 'Nimm einen Draht ab, sobald der Ast hält und bevor er einwächst.', mon: 25, xp: 15, done: (g) => !!g.flags.drahtGut },
  { id: 'jahr', name: 'Ein Jahr ohne Welken', text: 'Ein Baum lebt ein ganzes Jahr, also 14 echte Tage, ohne auszutrocknen.', mon: 30, xp: 20, done: (g) => some(g, (t) => t.phase >= 1 && g.tick - Math.max(t.sown, t.lastWilt) >= ticks(DAYS_PER_YEAR)) },
  { id: 'reif', name: 'Geduld', text: 'Begleite einen Baum bis zur Reife.', mon: 50, xp: 30, done: (g) => some(g, (t) => t.phase >= 4) },
  { id: 'ausstellung', name: 'Ehrenplatz', text: 'Stell einen reifen Baum in die Tokonoma.', mon: 20, xp: 15, done: (g) => g.exhibit.slots.some((x) => x !== null) },
  { id: 'form4', name: 'Vier Blüten', text: 'Erreiche 4 Blüten in der Formwertung.', mon: 45, xp: 30, done: (g) => some(g, (t) => t.bestForm >= 4) },
  { id: 'arten3', name: 'Kleiner Garten', text: 'Pflege drei verschiedene Arten.', mon: 25, xp: 15, done: (g) => new Set(livingTrees(g).map((t) => t.species)).size >= 3 },
  { id: 'herbstrot', name: 'Ein Ahorn im Herbstrot', text: 'Erlebe das rote Laub an einem gesunden Ahorn.', mon: 35, xp: 25, done: (g) => !!g.flags.herbst_ahorn },
  { id: 'gold', name: 'Goldene Fächer', text: 'Erlebe einen gesunden Ginkgo im Herbst.', mon: 35, xp: 25, done: (g) => !!g.flags.herbst_ginkgo },
  { id: 'kaskade', name: 'Eine Kaskade gestalten', text: 'Lass einen Baum unter den Schalenrand fallen.', mon: 50, xp: 35, done: (g) => some(g, (t) => t.phase >= 3 && (t.style === 'kengai' || t.style === null) && [...layout(t).values()].some((n) => n.y < -18)) },
  { id: 'rettung', name: 'Zurück ins Leben', text: 'Päpple einen sehr schwachen Baum wieder auf.', mon: 30, xp: 20, done: (g) => !!g.flags.rettung },
  { id: 'sakura', name: 'Hanami', text: 'Sieh deine Kirsche blühen.', mon: 60, xp: 40, done: (g) => !!g.flags.bluete },
  { id: 'alt', name: 'Ein alter Freund', text: 'Pflege einen Baum, bis er alt ist.', mon: 100, xp: 80, done: (g) => some(g, (t) => t.phase >= 5) },
  { id: 'alle', name: 'Alle sieben', text: 'Hab jede Baumart einmal gezogen.', mon: 120, xp: 80, done: (g) => SPECIES_IDS.every((s) => g.trees.some((t) => t.species === s && t.phase >= 2)) },
];
export function checkTasks(g: Game): void {
  for (const t of TASKS) if (!g.tasks[t.id] && t.done(g)) {
    g.tasks[t.id] = g.tick || 1; g.mon += t.mon; g.xp += t.xp;
    news(g, `Aufgabe geschafft: ${t.name}. +${t.mon} Mon`, 'gut');
  }
  checkLevel(g);
}
/** Meldet jede neue Stufe genau einmal, egal woher die Erfahrung kam. */
function checkLevel(g: Game): void {
  const now = levelOf(g.xp), before = g.flags.stufe ?? now; g.flags.stufe = Math.max(before, now); if (now <= before) return;
  const sp = SPECIES_IDS.filter((s) => SPECIES[s].level > before && SPECIES[s].level <= now).map((s) => SPECIES[s].name), room = SLOTS[Math.min(12, now)]! > SLOTS[Math.min(12, before)]!;
  news(g, `Stufe ${now} erreicht.${sp.length ? ` Neu im Laden: Samen für ${sp.join(' und ')}.` : ''}${room ? ` Platz für ${slotsOf(g)} Bäume.` : ''}`, 'gut');
}

/** Täglicher Abgleich für Wertung und Besucher. */
export function stepDay(g: Game): void {
  if (!g.vacation) {
    for (const t of livingTrees(g)) {
      if (g.tick % (TICKS_PER_DAY * 2)) continue;
      const f = scoreForm(t).blooms;
      if (f > t.bestForm) {
        for (let b = Math.floor(t.bestForm) + 1; b <= f; b++) g.xp += 12;
        t.bestForm = f;
      }
    }
    for (const id of g.exhibit.slots) {
      const t = g.trees.find((x) => x.id === id);
      if (!t || t.dead || t.health < 50) continue;
      const m = Math.round(MON.visitorBase + scoreForm(t).blooms * MON.visitorPerBloom);
      g.mon += m; g.exhibit.visitors += 1 + Math.floor(m / 4);
    }
  }
  checkTasks(g);
}
