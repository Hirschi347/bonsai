import { DAYS_PER_SEASON, REPOT, SHOP, SPECIES, TICKS_PER_DAY, WATER, WIRE, type Season } from '../config/balance';
import { fertAdvice, repotSeasonOk } from '../sim/actions';
import { bestLoc, LOC_NAMES, locFit, potAge, repotDue } from '../sim/care';
import { giftLeft, needsHelp, needsSoil } from '../sim/laden';
import { livingTrees } from '../sim/progress';
import { days, fmtDur, isLateWinter, seasonOf, untilSeason } from '../sim/time';
import type { Game, Tree } from '../sim/types';
/** Alles, was Herr Tanuma sagt. Er macht nie Vorwürfe. Zahlen kommen aus balance.ts. */
export interface Line { id: string; text: string }
const L = (pre: string, l: string[]): Line[] => l.map((text, i) => ({ id: pre + i, text }));
const zahl = (n: number) => String(n).replace('.', ',');
export const TIME: Record<'morgen' | 'tag' | 'abend' | 'nacht', Line[]> = {
  morgen: L('zm', ['Guten Morgen! Der Tee ist noch heiß, komm rein.', 'So früh schon wach? Die Bäume mögen den Morgen auch am liebsten.', 'Guten Morgen. Ich habe gerade erst den Vorhang herausgehängt.']),
  tag: L('zt', ['Guten Tag! Sieh dich in Ruhe um.', 'Ah, Besuch! Ich staube nur schnell die Schalen ab.', 'Schön, dich zu sehen. Das Regal ist frisch eingeräumt.']),
  abend: L('za', ['Guten Abend. Um diese Zeit wird es hier gemütlich.', 'Guten Abend! Ich zünde gerade die Laterne an.', 'Ein ruhiger Abend, nicht wahr? Setz dich, wenn du magst.']),
  nacht: L('zn', ['So spät noch auf? Ich schlafe auch nie, wenn der Mond so scheint.', 'Psst, die Katze schläft schon. Aber der Laden ist offen.', 'Gute Nacht sagt man hier erst nach dem letzten Tee.']),
};
export const SEASON_LINES: Record<Season, Line[]> = {
  fruehling: L('sf', ['Der Frühling ist da, und alles will auf einmal wachsen.', 'Riechst du das? Frische Erde. Umtopfzeit!', 'Im Frühling verkaufe ich mehr Erde als Tee.']),
  sommer: L('ss', ['Heiß heute. Die flachen Schalen trocknen jetzt schnell aus.', 'Hörst du die Zikaden? Die üben seit Tagen dasselbe Lied.', 'Im Sommer stelle ich meine Bäume mittags in den Halbschatten.']),
  herbst: L('sh', ['Der Herbst malt gerade die Ahorne an.', 'Wenn das Laub fällt, ist das kein Abschied, nur eine Pause.', 'Im Herbst schneide ich meine Nadelbäume.']),
  winter: L('sw', ['Kalt draußen. Die Bäume schlafen jetzt, und das ist gut so.', 'Im Winter lese ich Bücher über den Frühling.', 'Schnee auf einer Kiefer, dafür lohnt sich kalte Füße haben.']),
};
export const AWAY: Record<'erst' | 'kurz' | 'tage' | 'lang', Line[]> = {
  erst: L('ae', ['Willkommen! Ich bin Tanuma. Hier gibt es alles, was ein Baum braucht, und einiges, was nur schön ist.']),
  kurz: L('ak', ['Schon wieder da? Das freut mich.', 'Hast du etwas vergessen? Das passiert mir auch ständig.']),
  tage: L('at', ['Da bist du ja. Ich habe dir einen Platz am Ofen freigehalten.', 'Ein paar Tage sind schnell vorbei. Schön, dass du hereinschaust.']),
  lang: L('al', ['Was für eine schöne Überraschung! Bäume haben Zeit, und ich auch.', 'Lange nicht gesehen, umso schöner. Der Tee ist gleich fertig.']),
};
export const TIPS: Line[] = L('t', [
  'Steck den Finger in die Erde, bevor du zur Kanne greifst. Der Finger weiß es besser als der Kalender.',
  'Gieß langsam und bis es unten herausläuft. Ein kleiner Schluck macht nur die Oberfläche nass.',
  `Über ${WATER.wet} Wasser sollte die Erde nicht lange stehen. Wurzeln wollen auch atmen.`,
  'Akadama speichert Wasser, Bims bringt Luft, Lava lässt ablaufen. Mehr Geheimnis ist da nicht.',
  'Lass junge Bäume lange im tiefen Topf. Dort wird der Stamm dick. Die schöne Schale kommt später.',
  `Draht hält einen Ast nach etwa ${WIRE.setDays} Tagen in Form. Danach darf er ab.`,
  `Lass Draht nie länger als ${WIRE.biteDays} Tage dran, sonst sieht man es dem Ast noch lange an.`,
  'Wird die Anzeige beim Biegen gelb, dann geh mit der Maus etwas zurück. Der Ast sagt dir, was er mag.',
  'Dicker Ast, dicker Draht. Ist der Draht zu dünn, federt der Ast zurück.',
  'Auf große Schnitte gehört Wundpaste. Das heilt schneller und sauberer.',
  'Kürzt du einen jungen Trieb, wachsen danach zwei. So wird das Laub dicht.',
  `Nimm beim Umtopfen höchstens ${Math.round(REPOT.maxCut * 100)} Prozent der Wurzeln weg. Der Rest muss den Baum ja tragen.`,
  'Nach dem Umtopfen will ein Baum seine Ruhe. Das kennt man von Umzügen.',
  'Im Winter brauchen Bäume im Freien keinen Dünger. Sie schlafen.',
  'Dreh den Baum ab und zu. Jede Seite hat etwas zu erzählen, eine davon ist die Vorderseite.',
  'Viele kleine Eingriffe sind besser als einer, der alles auf einmal will.',
  'Wer einen Ficus nach draußen in den Frost stellt, hat bald keinen Ficus mehr.',
  `Ahorn, Ginkgo, Kiefer und Kirsche wollen als Samen erst Kälte. Ein Tag in der Kiste reicht.`,
  'Weniger Laub, mehr Form. Ein Vogel sollte durch die Krone fliegen können, sagt man.',
  'Eine Kaskade braucht eine hohe Schale. Sonst kippt sie, und das sieht nur beim Reiher elegant aus.',
  `Mein Regal wird alle ${zahl(SHOP.turnDays)} Tage neu gefüllt. Was heute fehlt, kommt wieder.`,
  'Deko macht einen Baum nicht gesünder. Aber den Menschen davor vielleicht.',
  `Eine Jahreszeit dauert hier ${zahl(DAYS_PER_SEASON)} echte Tage. Man muss den Frühling also nicht lange vermissen.`,
]);
export const STORIES: Line[] = L('g', [
  'Mein Großvater goss jeden Morgen einen leeren Topf. Nach drei Wochen kam ein Ahorn. Er hat nie gesagt, dass er davon wusste.',
  'Einmal wollte ein Kunde den ältesten Baum kaufen. Ich habe ihm eine Eichel gegeben und gesagt: fast fertig.',
  'Die Katze hat neulich in einer Schale geschlafen. Drei Leute wollten sie kaufen, samt Schale.',
  'Es gibt eine Kiefer in den Bergen, die wächst waagerecht. Der Wind hat sie erzogen, nicht der Mensch.',
  'Ich hatte mal eine Schnecke, die jeden Abend um dieselbe Laterne kroch. Pünktlicher als der Postbote.',
  'Früher trug man Bäume in Körben ins Tal. Sie hatten nur eine Handvoll Erde und wurden trotzdem hundert Jahre alt.',
  'Ein Meister wurde gefragt, wann sein Baum fertig ist. Er hat gelacht und weitergeschnitten.',
  'Mein erster Bonsai ist eingegangen. Mein zweiter auch. Der dritte steht dort drüben und tut so, als wäre nichts gewesen.',
  'Diese Schale mit dem goldenen Riss ist mir heruntergefallen. Jetzt ist sie schöner als vorher.',
  'Kaeru heißt Frosch und auch zurückkehren. Darum verkaufe ich Reisenden gern Frösche.',
  'Der Daruma auf dem Tresen hat nur ein Auge. Ich habe mir etwas gewünscht. Es dauert noch.',
  'Ein Kind hat mal gefragt, ob die Bäume wissen, dass sie klein sind. Ich denke seitdem darüber nach.',
  'Im letzten Winter fiel der Schnee so leise, dass ich ihn erst beim Teekochen bemerkt habe.',
  'Der Bambusbrunnen im Garten macht alle paar Minuten Klack. Er soll Wildschweine erschrecken. Mich erschreckt er auch.',
  'Mein Vater sagte: Kauf nie eine Schale ohne Baum im Kopf. Ich habe siebenundvierzig leere Schalen.',
  'Ein Freund wollte jahrelang mit Bonsai anfangen. Heute hat er drei und redet mit allen.',
]);
/** Hinweise, die zum eigenen Stand passen. */
export function stateLines(g: Game): Line[] {
  const out: Line[] = [], add = (id: string, text: string) => out.push({ id, text }), s = seasonOf(g.tick), live = livingTrees(g);
  if (needsHelp(g) || needsSoil(g)) add('x_hilfe', 'Kein Baum, kein Samen, kein Geld? Das kommt vor. Ich habe da noch etwas für dich.');
  if (giftLeft(g, 'ficus') || giftLeft(g, 'ulme')) add('x_geschenk', 'Für den Anfang schenke ich dir einen Samen Ficus und einen Samen Ulme. Nimm sie dir ruhig aus dem Regal.');
  const each = (id: string, f: (t: Tree) => string | null) => { for (const t of live) { const x = f(t); if (x) add(`x_${id}_${t.id}`, x); } };
  each('not', (t) => (t.critical ? `${t.name} klingt sehr müde. Eine Rettungspflege hilft: leicht feucht, schattig, viel Ruhe.` : null));
  each('durst', (t) => (!g.vacation && t.water < WATER.low ? `${t.name} hat Durst, glaube ich. Ein gründlicher Guss, bis es unten herausläuft, dann ist alles gut.` : null));
  each('nass', (t) => (t.wetTicks > 20 ? `${t.name} steht ziemlich nass. Lass die Kanne ein paar Tage stehen.` : null));
  each('draht', (t) => { const age = Math.max(0, ...t.segs.map((q) => q.w?.age ?? 0)); return age > WIRE.warnDays ? `${t.name} trägt den Draht schon lange. Nimm ihn bald ab, sonst wächst er ein.` : t.segs.some((q) => q.w && q.w.set >= 1) ? `${t.name} hat einen gedrahteten Ast, der jetzt von allein hält. Du kannst den Draht abnehmen.` : null; });
  each('laus', (t) => (t.pest ? `${t.name} hat kleine Gäste im Laub. Ein weiches Tuch genügt, Pflanzenseife geht schneller.` : null));
  each('topf', (t) => (t.phase >= 2 && potAge(t, g.tick) > repotDue(t) ? (repotSeasonOk(g, t) ? `${t.name} möchte neue Erde, und die Zeit passt gerade.` : `${t.name} braucht bald neue Erde. Warte bis zum frühen Frühling, das sind noch etwa ${fmtDur(untilSeason(g.tick, 'fruehling'))}.`) : null));
  each('platz', (t) => (!g.vacation && locFit(t, t.loc, s).fit < 0.6 ? `${t.name} steht gerade nicht gut. Probier es mal hier: ${LOC_NAMES[bestLoc(t, s)]}.` : null));
  each('ruhe', (t) => (t.stress > 60 ? `${t.name} hatte viel Aufregung. Lass ihn ein paar Tage einfach nur stehen.` : null));
  each('futter', (t) => (t.phase >= 2 && t.fert < 12 && !fertAdvice(g, t) ? `${t.name} könnte etwas Dünger vertragen. Einmal reicht für etwa 5 Tage.` : null));
  each('form', (t) => (t.phase >= 3 && !t.style ? `Weißt du schon, was aus ${t.name} werden soll? Such dir einen Stil aus, dann zeigt dir eine Linie den Weg.` : null));
  each('reif', (t) => (t.phase >= 4 && !g.exhibit.slots.includes(t.id) ? `${t.name} ist reif für die Tokonoma. Besucher lassen dort gern ein paar Mon da.` : null));
  each('schnitt', (t) => (t.phase >= 3 && !SPECIES[t.species].evergreen && isLateWinter(g.tick) ? `Jetzt im späten Winter kannst du ${t.name} gut in Form schneiden, wenn du magst.` : null));
  if (g.coldbox.some((c) => c.ticks >= TICKS_PER_DAY)) add('x_kiste', 'In deiner Kältekiste ist ein Samen fertig. Er möchte jetzt in die Erde.');
  if (live.length && live.every((t) => t.phase < 2)) add('x_warten', 'Aus einem Samen wird nicht über Nacht ein Baum. Etwa eine Woche, dann hast du eine Jungpflanze.');
  if (live.length && !out.some((l) => /not|durst|nass|draht|laus|platz/.test(l.id))) add('x_gut', live.length === 1 ? `${live[0]!.name} geht es gut. Man sieht, dass sich jemand kümmert.` : 'Deinen Bäumen geht es gut. Man sieht, dass sich jemand kümmert.');
  return out;
}
export const allLines = (): Line[] => [...Object.values(TIME).flat(), ...Object.values(SEASON_LINES).flat(), ...Object.values(AWAY).flat(), ...TIPS, ...STORIES];
/** Der nächste Satz. Er merkt sich, was er schon erzählt hat, und sagt nie zweimal hintereinander dasselbe. */
export function merchantSays(g: Game, hour: number, rnd: () => number): Line {
  const m = g.merchant, away = days(g.tick - m.tick), first = !m.last, pick = (l: Line[]) => { const f = l.filter((x) => x.id !== m.last), n = f.filter((x) => !m.seen.includes(x.id)), q = n.length ? n : f.length ? f : l; return q[Math.floor(rnd() * q.length)]!; };
  let line: Line;
  if (first) line = AWAY.erst[0]!;
  else if (away >= 0.25) { const a = pick(away > 7 ? AWAY.lang : away > 1 ? AWAY.tage : AWAY.kurz), t = pick(TIME[hour < 5 || hour >= 22 ? 'nacht' : hour < 11 ? 'morgen' : hour < 18 ? 'tag' : 'abend']), s = pick(SEASON_LINES[seasonOf(g.tick)]), r = rnd(); line = away > 1 ? { id: a.id, text: `${a.text} ${r < 0.5 ? s.text : ''}`.trim() } : r < 0.6 ? t : s; }
  else { const st = stateLines(g).filter((x) => x.id !== m.last && !m.seen.slice(-8).includes(x.id)), r = rnd(); line = st.length && (st[0]!.id === 'x_geschenk' || st[0]!.id === 'x_hilfe' || r < 0.55) ? st[0]! : r < 0.8 ? pick(TIPS) : pick(STORIES); }
  if (line.id === m.last) line = pick(TIPS);
  m.last = line.id; m.tick = g.tick; m.seen.push(line.id); if (m.seen.length > 45) m.seen.splice(0, m.seen.length - 45); return line;
}
