import { ITEM, REPOT, SPECIES, SPECIES_IDS, WIRE, type SpeciesId } from '../config/balance';
import * as A from '../sim/actions';
import { livingTrees } from '../sim/progress';
import { fmtDur, ticks } from '../sim/time';
import type { Game, Tree } from '../sim/types';
import { workCount } from '../render/rooms';
/** Was man in der Werkstatt in die Hand nehmen kann, wofür es da ist und warum es gerade nicht passt. */
export const seedOf = (id: string) => id.replace(/^(samen|kalt)_/, '') as SpeciesId;
export const isSeed = (id: string) => /^(samen|kalt)_/.test(id);
export const isPot = (id: string) => !!ITEM[id]?.pot;
export const isSoil = (id: string): id is A.Soil => (A.SOILS as string[]).includes(id);
export const isWire = (id: string) => /^draht[123]$/.test(id);
export const wareName = (id: string): string => (id === 'finger' ? 'Fingerprobe' : id === 'kiste' ? 'Kältekiste' : id === 'pots:-1' ? 'Vorherige Töpfe' : id === 'pots:1' ? 'Weitere Töpfe' : isSeed(id) ? `Samen: ${SPECIES[seedOf(id)].name}` : ITEM[id]!.name);
const DOES: Record<string, string> = {
  finger: 'Fühlt, wie feucht die Erde ist.', kanne: 'Zum Gießen. Über den Topf halten und die Maustaste gedrückt lassen.', schere: 'Kürzt Triebe und schneidet Äste ab.', zange: 'Schneidet wie die Schere. Große Wunden heilen mit ihr doppelt so schnell.', jinzange: 'Macht aus einem Ast silbernes Totholz.', drahtschere: 'Nimmt Draht wieder ab.',
  draht1: `Für dünne Äste bis Stärke ${WIRE.holds[1]}.`, draht2: `Für mittlere Äste bis Stärke ${WIRE.holds[2]}.`, draht3: `Für dicke Äste und junge Stämme bis Stärke ${WIRE.holds[3]}.`, tuch: 'Wischt Blattläuse und Spinnmilben ab.',
};
export function wareText(g: Game, id: string): string {
  if (id === 'kiste') { const wait = g.coldbox.filter((c) => c.ticks < ticks(1)).sort((a, b) => b.ticks - a.ticks)[0]; return `Hier ruhen Samen, die Kälte brauchen, etwa einen Tag lang.${wait ? ` ${SPECIES[wait.species].name} ist in etwa ${fmtDur(ticks(1) - wait.ticks).replace('Tage', 'Tagen')} fertig.` : ''}`; }
  if (id.startsWith('kalt_')) return 'Hatte genug Kälte und kann jetzt in die Erde.';
  if (isSeed(id)) return SPECIES[seedOf(id)].cold ? 'Braucht erst etwa einen Tag in der Kältekiste.' : 'Kann gleich in den vorbereiteten Topf.';
  if (isPot(id)) return ITEM[id]!.text; return DOES[id] ?? ITEM[id]?.text ?? '';
}
export const counts = (id: string) => !id.startsWith('pots:') && id !== 'kiste' && id !== 'becher' && id !== 'finger' && ITEM[id]?.kind !== 'werkzeug';
/** Probiert eine Handlung an einer Kopie aus, ohne etwas zu verändern. */
const dry = (g: Game, f: (c: Game) => A.Result): A.Result => f({ ...g, items: { ...g.items }, seeds: { ...g.seeds }, coldbox: g.coldbox.map((c) => ({ ...c })), prep: g.prep && { ...g.prep, layers: [...g.prep.layers] } });
export const applyPrep = (g: Game, id: string): A.Result => (isPot(id) ? A.prepPot(g, id) : id === 'netz' ? A.prepNet(g) : isSoil(id) ? A.prepSoil(g, id) : isSeed(id) ? A.prepSeed(g, seedOf(id)) : { ok: false, msg: 'Dafür brauchst du erst einen Baum auf dem Tisch.' });
/** Warum passt das hier gerade nicht? null heißt: Es passt. */
export function why(g: Game, t: Tree | undefined, id: string): string | null {
  if (id !== 'finger' && workCount(g, id) < 1) return isSeed(id) ? 'Von dieser Art ist kein Samen da.' : `${ITEM[id]!.name}: davon ist nichts mehr da. Der Händler hilft weiter.`;
  if (!t) { if (id === 'kanne') { const s = A.prepStep(g); return s === 'fertig' ? null : { topf: 'Hier gibt es noch nichts zu gießen. Stell zuerst einen Topf auf den Tisch.', netz: 'Es fehlt noch das Netz über dem Loch.', erde: 'Es fehlt noch Erde.', samen: 'Es fehlt noch der Samen.', decken: 'Deck den Samen noch dünn mit Erde zu.' }[s]; } if (id === 'finger') return g.prep ? 'Frische Erde aus dem Sack ist trocken.' : 'Hier gibt es noch nichts zu fühlen.'; const r = dry(g, (c) => applyPrep(c, id)); return r.ok ? null : r.msg; }
  if (id === 'kanne') return t.dead ? 'Totholz braucht kein Wasser.' : null; if (id === 'finger') return null; if (t.dead) return 'Totholz bleibt, wie es ist.';
  if (isPot(id)) return t.phase < 2 ? 'Seine Wurzeln sind noch zu zart zum Umtopfen. Warte bis zur Jungpflanze.' : null;
  if (isSoil(id) || id === 'netz') return 'Frische Erde bekommt er beim Umtopfen. Nimm dafür eine Schale in die Hand.';
  if (isSeed(id)) return `Hier steht schon ${t.name}. Klick rechts auf „Neuen Topf vorbereiten“.`;
  if (id === 'duenger') return A.fertAdvice(g, t);
  if (id === 'tuch' || id === 'spray') return t.pest ? null : 'Er hat gerade keine Schädlinge.';
  if (id === 'paste') return t.segs.some((s) => s.wound > 0.05 && !s.paste) ? null : 'Es gibt keine offene Wunde.';
  if (id === 'schere' || id === 'zange') return t.phase < 2 ? 'Er ist noch zu jung für die Schere.' : null;
  if (isWire(id)) return t.phase < 2 ? 'Erst muss der Stamm etwas kräftiger werden.' : null;
  if (id === 'drahtschere') return t.segs.some((s) => s.w) ? null : 'An diesem Baum ist kein Draht.';
  if (id === 'jinzange') return t.phase < 3 ? 'Dafür ist er noch zu jung.' : null; return null;
}
/** Wie schnell eine Mischung trocknet, in Worten. Die Formel ist dieselbe wie in care.ts. */
export function dryWord(l: A.Soil[]): string { if (!l.length) return ''; const m = A.mixOf(l), n = l.length, h = 1.2 - (0.4 * m.akadama) / n + (0.12 * m.lava) / n; return h < 1.0 ? 'Diese Mischung bleibt lange feucht.' : h < 1.1 ? 'Diese Mischung trocknet mittelschnell.' : 'Diese Mischung trocknet schnell.'; }
export function prepText(g: Game): string {
  switch (A.prepStep(g)) {
    case 'topf': return livingTrees(g).length && !SPECIES_IDS.some((s) => g.seeds[s]) && !g.coldbox.length ? 'Du hast gerade keinen Samen. Beim Händler gibt es welche.' : 'Nimm einen Topf aus dem rechten Regal und stell ihn auf den Tisch.';
    case 'netz': return 'Leg das Netz über das Loch im Topfboden.'; case 'erde': return `Füll Erde ein. Noch ${A.FILL - g.prep!.layers.length} von ${A.FILL} Schaufeln.`;
    case 'samen': return 'Leg den Samen auf die Erde.'; case 'decken': return 'Deck den Samen mit einer Schaufel Erde zu.'; case 'fertig': return 'Alles bereit. Nimm die Kanne und gieß ihn an, bis unten Wasser herausläuft.';
  }
}
export const STEPS = ['Topf auf den Tisch', 'Netz über das Loch', `Erde mischen, ${REPOT.soilParts - 1} Schaufeln`, 'Samen hineinlegen', 'Dünn bedecken', 'Angießen'];
export const stepNo = (g: Game) => ['topf', 'netz', 'erde', 'samen', 'decken', 'fertig'].indexOf(A.prepStep(g));
