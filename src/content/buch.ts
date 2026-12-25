import { DAYS_PER_SEASON, DAYS_PER_YEAR, FERT, GOOD_DAY, PHASE_DAYS, REPOT, SHOP, SPECIES, SPECIES_IDS, STRESS, STYLES, STYLE_IDS, WATER, WILT, WIRE, type SpeciesId, type StyleId } from '../config/balance';
/** Das Buch im Spiel. Alle Zahlen kommen aus balance.ts. Zu jeder Seite gehören ein oder zwei Bilder aus ui/bilder.ts. */
export interface Pic { id: string; cap: string; ok?: boolean }
export interface Page { id: string; title: string; jp?: string; text: string[]; pics: Pic[] }
const n = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
/** Tage, bis ein mittlerer Baum von voll auf „möchte Wasser“ sinkt. */
const lasts = (s: 'fruehling' | 'sommer' | 'winter') => Math.round((WATER.overflow - WATER.low) / WATER.lossPerDay[s]);
const cold = SPECIES_IDS.filter((s) => SPECIES[s].cold).map((s) => SPECIES[s].name), join = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0]!);
/** Welche Arten sich für einen Stil eignen, mit der Simulation geprüft (scripts/stile.ts). */
export const STYLE_FOR: Record<StyleId, SpeciesId[]> = { chokkan: ['ginkgo', 'ulme', 'kiefer'], moyogi: ['ficus', 'ulme', 'ahorn', 'kiefer'], shakan: ['ulme', 'wacholder', 'kiefer'], hokidachi: ['ulme', 'ginkgo', 'kiefer'], fukinagashi: ['wacholder', 'kiefer', 'ulme'], kengai: ['wacholder', 'kiefer', 'ficus'] };
const HOW: Record<StyleId, string[]> = {
  chokkan: ['1. Wähle den Stil, sobald er eine Jungpflanze ist. Neue Triebe folgen dann der Linie.', '2. Steht der Stamm schief, drahte ihn und zieh ihn gerade, solange er dünn ist.', '3. Lass Äste rechts und links stehen, unten lange, oben kurze. Der unterste sitzt im unteren Drittel.', '4. Drahte die Äste waagerecht und kürze alles, was über die Form hinauswächst.'],
  moyogi: ['1. Drahte den jungen Stamm und biege ihn erst sanft zur einen, weiter oben zur anderen Seite.', '2. Die Spitze soll am Ende wieder über dem Fuß stehen.', '3. Lass Äste an den Außenseiten der Bögen stehen und nimm die innen weg.', '4. Halte das Laub mit kleinen Schnitten dicht.'],
  shakan: ['1. Drahte den jungen Stamm und neige ihn als Ganzes zur Seite. Er soll dabei recht gerade bleiben.', '2. Lass auf der Gegenseite unten einen kräftigen Ast stehen. Er hält die Balance.', '3. Die Spitze bleibt klar neben dem Fuß.', '4. Kürze lange Triebe, damit die Krone ruhig wirkt.'],
  hokidachi: ['1. Der Stamm bleibt gerade. Nimm unten alle Äste weg, bis das untere Drittel frei ist.', '2. Lass oben viele Äste stehen, rechts und links gleich viele.', '3. Drahte sie schräg nach oben, wie die Reiser eines Besens.', '4. Kürze oft und wenig. So wird die Krone rund und fein.'],
  fukinagashi: ['1. Neige den jungen Stamm mit Draht in die Windrichtung.', '2. Entferne die Äste auf der Windseite. Lieber über mehrere Wochen als alle auf einmal.', '3. Drahte die übrigen Äste so, dass alle in dieselbe Richtung zeigen.', '4. Neue Triebe gegen den Wind nimmst du früh weg.'],
  kengai: ['1. Topfe den jungen Baum in eine hohe Schale.', '2. Drahte den Stamm, solange er dünn ist, und biege ihn in mehreren Etappen über den Rand. Zwischendurch darf er ausruhen.', '3. Die Spitze soll am Ende tiefer liegen als der Schalenrand.', '4. Halte die Äste flach wie kleine Wolken und kürze, was nach oben schießt.'],
};
export const CHAPTERS: { title: string; pages: Page[] }[] = [
  { title: 'Der Anfang', pages: [
    { id: 'zeit', title: 'Wie die Zeit vergeht', jp: 'Toki', text: [
      'Tage und Stunden sind hier immer echte Tage und Stunden. Steht irgendwo „in 2 Tagen“, dann meint das übermorgen.',
      `Nur die Jahreszeiten laufen schneller: Eine Jahreszeit dauert ${n(DAYS_PER_SEASON)} echte Tage, ein ganzes Jahr ${DAYS_PER_YEAR} echte Tage. So alt werden auch deine Bäume.`,
      'Die Zeit läuft weiter, wenn das Spiel zu ist. Oben links steht, wie lange die Jahreszeit noch dauert.',
      'Fährst du länger weg, hilft im Haus der Knopf „Urlaub nehmen“. Dann gießt ein Gärtner, und das Wachstum macht Pause.' ], pics: [{ id: 'jahr', cap: `Ein Jahr im Spiel, ${DAYS_PER_YEAR} echte Tage` }] },
    { id: 'topf', title: 'Den Topf vorbereiten', text: [
      '1. Nimm in der Werkstatt einen Topf aus dem rechten Regal und stell ihn auf den Tisch.', '2. Leg das Netz über das Loch im Boden, damit die Erde nicht herausrieselt.',
      `3. Füll Erde ein, ${REPOT.soilParts - 1} Schaufeln. Du mischst selbst aus Akadama, Bims und Lava. Rechts steht, was deine Art mag.`, '4. Leg den Samen auf die Erde und deck ihn mit einer Schaufel zu.', '5. Gieß ihn an, bis unten Wasser herausläuft.',
      'Etwas verkehrt? Mit „Topf leeren“ kommt alles zurück ins Lager.' ], pics: [{ id: 'schichten', cap: 'Netz, Erde, Samen, dünn bedeckt' }, { id: 'mischungen', cap: 'Viel Akadama bleibt länger feucht, viel Lava trocknet schneller' }] },
    { id: 'phasen', title: 'Vom Samen zum Baum', text: [
      `Nach etwa ${PHASE_DAYS.keimling} Tag keimt der Samen, nach etwa ${PHASE_DAYS.jung} Tagen ist er eine Jungpflanze. Ab dann verträgt er Dünger, Draht und Schere.`,
      `Nach etwa ${PHASE_DAYS.ausbildung} Tagen beginnt die Gestaltung. Reif ist er je nach Art nach ${Math.min(...SPECIES_IDS.map((s) => SPECIES[s].mature))} bis ${Math.max(...SPECIES_IDS.map((s) => SPECIES[s].mature))} Tagen guter Pflege, alt nach etwa ${PHASE_DAYS.alt}.`,
      'Schlechte Pflege bremst ihn. Ständiges Klicken macht ihn nicht schneller.' ], pics: [{ id: 'phasen', cap: 'Keimling, Jungpflanze, in Ausbildung, reif' }] },
    { id: 'gutertag', title: 'Was ist ein guter Tag?', text: [
      `Ein guter Tag sind 24 echte Stunden am Stück, in denen alles stimmt: Das Wasser war nie unter ${GOOD_DAY.water} und stand nicht länger als ${Math.round(WATER.wetGraceDays * 24)} Stunden über ${GOOD_DAY.wet}. Der Stress lag unter ${GOOD_DAY.stress}, die Gesundheit über ${GOOD_DAY.health}, und der Standort hat gepasst.`,
      `Für jeden guten Tag bekommst du ${GOOD_DAY.xp} Erfahrung und ${GOOD_DAY.mon} Mon. Der Baum wächst an solchen Tagen am besten.`,
      'In der Baum-Ansicht siehst du, ob der Tag bisher gut ist und was sonst fehlt. Ein weniger guter Tag ist nicht schlimm. Morgen ist ein neuer.' ], pics: [{ id: 'guttag', cap: 'Feuchte Erde, guter Platz, viel Ruhe', ok: true }, { id: 'schlechttag', cap: 'Zu trocken: Die Blätter hängen', ok: false }] },
  ] },
  { title: 'Pflege', pages: [
    { id: 'giessen', title: 'Gießen', jp: 'Mizuyari', text: [
      'Nimm die Kanne, halte sie über den Topf und drück die Maustaste. Die Kanne kippt, und Wasser kommt aus der Brause. Hör auf, wenn unten Wasser herausläuft.',
      `Gieß wieder, wenn die Erde oben trocken und hell ist. Das ist unter ${WATER.low} Wasser. Im Sommer reicht ein Guss etwa ${lasts('sommer')} Tage, im Frühling und Herbst etwa ${lasts('fruehling')}, im Winter etwa ${lasts('winter')}. Flache Schalen trocknen schneller.`,
      `Steht die Erde lange über ${WATER.wet}, bekommen die Wurzeln keine Luft, und die Blätter werden gelb. Dann gieß erst wieder, wenn sie abgetrocknet ist.` ], pics: [{ id: 'kanne', cap: 'Bis es unten herausläuft', ok: true }, { id: 'nass', cap: 'Dauernd nass: gelbe Blätter', ok: false }] },
    { id: 'finger', title: 'Fingerprobe', text: [
      'Nimm in der Baum-Ansicht den Finger und klick auf die Erde. In der Werkstatt reicht die leere Hand.', `Trocken heißt: jetzt gießen. Leicht feucht heißt: noch warten. Nass heißt: über ${WATER.overflow} Wasser, die Kanne bleibt stehen.`, 'Auch die Farbe verrät es. Helle Erde ist trocken, dunkle ist nass.' ], pics: [{ id: 'finger', cap: 'Trocken, leicht feucht, nass' }] },
    { id: 'duengen', title: 'Düngen', jp: 'Hiryo', text: [
      `Ab der Jungpflanze braucht er vom Frühling bis zum Herbst Dünger. Eine Gabe hält etwa ${Math.round(FERT.gift / FERT.lossPerDay)} Tage.`, 'Im Winter ruhen die Bäume im Freien und bekommen nichts. Dünger zur falschen Zeit macht ihm Stress.',
      `Nach dem Umtopfen warte ${FERT.afterRepotDays} Tage. Steigt der Dünger über ${FERT.burn}, werden die Blattränder braun.` ], pics: [{ id: 'duenger', cap: 'Kleine Stücke auf der Erde', ok: true }, { id: 'verbrannt', cap: 'Zu viel: braune Ränder', ok: false }] },
    { id: 'standort', title: 'Standort und Winter', text: [
      'Ficus steht das ganze Jahr warm am Fenster. Die Ulme fühlt sich drinnen und draußen wohl. Alle anderen Arten gehören nach draußen und brauchen den kalten Winter.', 'Im Sommer hilft Halbschatten vielen Laubbäumen. Im Winter schützt der Winterschutz ihre Wurzeln vor hartem Frost.',
      'Verlieren Laubbäume im Herbst ihr Laub, ist das ganz normal. In der Baum-Ansicht steht, wie gut der Platz gerade passt.' ], pics: [{ id: 'herbst', cap: 'Herbst: Das Laub färbt sich' }, { id: 'winter', cap: 'Winter: Er ruht nur' }] },
    { id: 'stress', title: 'Stress und Ruhe', text: [
      `Jeder Eingriff kostet Kraft: Triebe kürzen ${STRESS.pflegeschnitt}, Draht ${STRESS.draht}, ein ganzer Ast ${STRESS.gestaltung}, Umtopfen etwa ${STRESS.umtopfen}. Zur falschen Jahreszeit ist es anderthalbmal so viel.`,
      `Jeden Tag erholt er sich um etwa ${STRESS.decayPerDay}. Über ${STRESS.warn} wächst er langsamer, über ${STRESS.harm} leidet seine Gesundheit.`, 'Darum: wenig auf einmal, dann ein paar Tage Pause.' ], pics: [{ id: 'ruhe', cap: 'Ein Eingriff, dann Ruhe', ok: true }, { id: 'stress', cap: 'Alles auf einmal: Er wird kahl', ok: false }] },
    { id: 'schaedlinge', title: 'Schädlinge', text: ['Blattläuse und Spinnmilben kommen vor allem zu gestressten Bäumen.', 'Nimm das weiche Tuch und fahr mit gedrückter Maustaste über das Laub, bis alles sauber ist. Pflanzenseife wirkt sofort.'], pics: [{ id: 'laus', cap: 'Kleine Punkte im Laub', ok: false }, { id: 'sauber', cap: 'Abgewischt', ok: true }] },
    { id: 'rettung', title: 'Wenn es ihm schlecht geht', text: [
      `Ohne Wasser hängen erst die Blätter. Ist die Erde ${WILT.brownDays} Tage ganz trocken, werden sie braun. Nach ${WILT.criticalDays} Tagen ist er sehr schwach.`, 'Auch dann hilft noch die Rettungspflege in der Baum-Ansicht. Halte ihn leicht feucht, gib keinen Dünger und lass ihn in Ruhe.', `Erst nach ${WILT.deathDays} trockenen Tagen stirbt er. Sein silbernes Holz bleibt dann als Erinnerung.` ], pics: [{ id: 'welk', cap: 'Welk, aber zu retten' }, { id: 'totholz', cap: 'Totholz bleibt als Erinnerung' }] },
  ] },
  { title: 'Technik', pages: [
    { id: 'schneiden', title: 'Schneiden', jp: 'Sentei', text: [
      'Zeig mit der Schere auf einen Trieb. Rot wird, was wegfällt.', 'Der Erhaltungsschnitt kürzt junge Triebe. Dort verzweigt sich der Baum, und das Laub wird dichter. Das geht immer.', 'Der Gestaltungsschnitt nimmt ganze Äste weg. Laubbäume schneidet man dafür im späten Winter, Nadelbäume im Herbst, Ficus in der warmen Zeit. An einem dicken Stamm bleibt die Stelle danach frei.',
      'Auf große Schnitte gehört Wundpaste. Jeden Schnitt kannst du 10 Sekunden lang zurücknehmen.' ], pics: [{ id: 'schnitt', cap: 'Rot fällt weg' }, { id: 'dicht', cap: 'Danach wird das Laub dichter', ok: true }] },
    { id: 'drahten', title: 'Drahten', jp: 'Harigane-kake', text: [
      `Welcher Draht? Bis Aststärke ${WIRE.holds[1]} reicht 1 mm, bis ${WIRE.holds[2]} nimmst du 2 mm, bis ${WIRE.holds[3]} dann 4 mm. Die Stärke steht am Ast, wenn du darauf zeigst. Ist der Draht zu dünn, federt der Ast zurück.`,
      'Klick auf den Ast, dann liegt der Draht. Zieh ihn danach mit gedrückter Maustaste in die neue Richtung. Mit „Zur Seite drehen“ schwenkst du ihn nach vorn oder hinten.', `Nach etwa ${WIRE.setDays} Tagen hält der Ast von allein. Nimm den Draht dann ab. Ab ${WIRE.warnDays} Tagen wird es Zeit, ab etwa ${WIRE.biteDays} Tagen wächst er ein und hinterlässt Narben. In der warmen Zeit geht das schneller.` ], pics: [{ id: 'draht', cap: 'Der Draht liegt in Windungen', ok: true }, { id: 'narbe', cap: 'Zu lange dran: Narben', ok: false }] },
    { id: 'biegen', title: 'Biegen ohne Bruch', text: [
      'Beim Biegen spannt sich der Ast wie ein Bogen. Die Anzeige am Ast sagt dir, wie sehr.', 'Grün: Das Holz gibt gut nach.', 'Gelb: Es knackt. Der Ast ist kurz vor dem Brechen. Beweg die Maus ein Stück zurück in Richtung der alten Form.', 'Rot: Hör auf. Wer jetzt noch weiterbiegt, bricht den Ast.', 'Biege lieber zweimal ein wenig als einmal zu viel. Dünne, junge Äste geben am meisten nach.' ], pics: [{ id: 'biegen', cap: 'Grün, gelb, rot' }, { id: 'bruch', cap: 'Bei Rot weitergebogen', ok: false }] },
    { id: 'umtopfen', title: 'Umtopfen', jp: 'Uekae', text: [
      `Etwa alle ${REPOT.dueDays} Tage braucht er frische Erde, junge Bäume öfter, alte seltener. Am besten im späten Winter oder frühen Frühling, bevor die Blätter kommen. Beim Ficus geht es auch im Sommer.`, `Nimm in der Werkstatt eine Schale aus dem Regal und klick damit auf den Baum. Kürze höchstens ein Drittel der Wurzeln. Du brauchst ${REPOT.soilParts} Teile Erde.`, `Danach braucht er ${REPOT.restDays} Tage Ruhe.`, 'Im tiefen Topf wird der Stamm schnell dick. In einer flachen Schale bleibt er fast, wie er ist. Lass ihm also Zeit im Anzuchttopf.' ], pics: [{ id: 'wurzel', cap: 'Höchstens ein Drittel', ok: true }, { id: 'topfgroesse', cap: 'Tief: Er wird dick. Flach: Er bleibt schlank' }] },
    { id: 'erde', title: 'Die richtige Erde', text: ['Akadama ist gebrannter Lehm und speichert Wasser. Bims bringt Luft an die Wurzeln. Lava lässt Wasser ablaufen.', 'Laubbäume mögen mehr Akadama, Kiefern mehr Bims. Passt die Mischung zur Art, wächst er etwas besser.', 'Wer viel Lava nimmt, muss öfter gießen.'], pics: [{ id: 'erden', cap: 'Akadama, Bims, Lava' }, { id: 'mischungen', cap: 'So sieht man die Mischung im Topf' }] },
    { id: 'kaelte', title: 'Kältephase', jp: 'Teion shori', text: [`Samen von ${join(cold)} warten in der Natur den Winter ab.`, 'Nimm sie aus dem Regal und leg sie in die Kältekiste. Nach etwa einem Tag liegen sie fertig daneben, und du kannst sie säen.'], pics: [{ id: 'kiste', cap: 'Die Kältekiste in der Werkstatt' }] },
    { id: 'totholz', title: 'Jin und Shari', text: ['Jin ist ein toter, silbern gebleichter Ast. Shari ist ein Streifen totes Holz am Stamm.', 'Mit der Jin-Zange machst du ab der Ausbildung aus einem kräftigen Ast ein Jin. Das lässt sich nicht zurücknehmen. Am Wacholder sieht es besonders schön aus.'], pics: [{ id: 'jin', cap: 'Ein silberner Ast am Wacholder' }] },
  ] },
  { title: 'Haus und Laden', pages: [
    { id: 'laden', title: 'Mon, Laden und Lager', text: [
      'Mon bekommst du für gute Tage, neue Wachstumsphasen, Aufgaben und Besucher in der Tokonoma.', 'Herr Tanuma schenkt dir einen Samen Ficus und einen Samen Ulme. Danach kosten Samen Mon.', `Seine Ware ist begrenzt. Alle ${n(SHOP.turnDays)} Tage füllt er die Regale neu. Nichts ist für immer verpasst: Alles kommt regelmäßig wieder.`, 'Gekauftes liegt im Lager und in der Werkstatt. Klick Herrn Tanuma ruhig einmal an.' ], pics: [{ id: 'haendler', cap: 'Herr Tanuma' }] },
    { id: 'deko', title: 'Schmücken', text: ['Deko ist nur schön. Sie macht Bäume weder gesünder noch schneller.', 'Klick im Haus, in der Tokonoma oder am Baum auf „Schmücken“. Wähl ein Teil und klick auf den Platz. Du kannst es später verschieben, spiegeln oder zurücklegen.'], pics: [{ id: 'deko', cap: 'Moos, Laterne und ein kleiner Frosch' }] },
    { id: 'ausstellung', title: 'Die Tokonoma', jp: 'Tokonoma', text: ['Reife Bäume dürfen in die Nische. Dort besuchen sie jeden Tag Leute und lassen ein paar Mon da. Je schöner die Form, desto mehr.', 'Gieß ihn dort weiter. Baumarten für draußen fühlen sich drinnen nur kurze Zeit wohl.', 'Die Form hat fünf Blüten. Sie zählt Stil, Aufbau, dichtes Laub und Pflege. Ein kleiner, junger Baum bekommt noch wenige, auch wenn seine Linie schon stimmt.'], pics: [{ id: 'nische', cap: 'Baum, Rollbild und eine kleine Pflanze' }] },
  ] },
  { title: 'Die Stile', pages: STYLE_IDS.map((s) => ({ id: 'stil_' + s, title: STYLES[s].name, jp: STYLES[s].de, text: [STYLES[s].text, ...HOW[s], `Gut geeignet: ${join(STYLE_FOR[s].map((x) => SPECIES[x].name))}.`], pics: [{ id: 'stil_' + s, cap: `${STYLES[s].name}, ${STYLES[s].de}`, ok: true }, { id: 'linie_' + s, cap: 'Die Hilfslinie in der Werkstatt' }] })) },
  { title: 'Die Arten', pages: SPECIES_IDS.map((s) => { const p = SPECIES[s]; return { id: 'art_' + s, title: p.name, jp: `${p.jp}, ${p.latin}`, text: [p.text, `Reif nach etwa ${p.mature} Tagen guter Pflege. ${p.cold ? 'Der Samen braucht vorher Kälte.' : 'Der Samen kann gleich in die Erde.'}`, `Erde: ${p.soil.akadama} Teile Akadama, ${p.soil.bims} Bims, ${p.soil.lava} Lava.`, p.level > 1 ? `Samen gibt es ab Stufe ${p.level}.` : 'Samen gibt es von Anfang an.'], pics: [{ id: 'art_' + s, cap: `${p.name}, reif` }] }; }) },
  { title: 'Wörter', pages: [
    { id: 'woerter', title: 'Kleine Wortkunde', text: ['Bonsai: Baum in der Schale', 'Engawa: Veranda am Haus', 'Tokonoma: Nische für Schönes', 'Kura: Lagerhaus', 'Shoji: Schiebetür mit Papier', 'Noren: Stoffvorhang am Eingang', 'Nebari: sichtbare Wurzeln am Stammfuß', 'Mon: alte Münze mit Loch', 'Tsukubai: Wasserbecken im Garten'], pics: [{ id: 'woerter', cap: 'Laterne, Wasserbecken, Rollbild' }] },
  ] },
];
export const PAGES = CHAPTERS.flatMap((c) => c.pages);
export const pageById = (id: string) => PAGES.find((p) => p.id === id);
