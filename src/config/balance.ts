import { DEKO } from './deko';
/** Alle Stellschrauben des Spiels an einem Ort. Zeiten in echten Tagen, wenn nicht anders gesagt. */
export const TICK_MS = 30 * 60 * 1000;
export const TICKS_PER_DAY = 48;
export const DAYS_PER_SEASON = 3.5;
export const DAYS_PER_YEAR = 14;
/** Das Skelett wächst alle 12 Ticks (6 Stunden). */
export const GROW_EVERY = 12;

export type Season = 'fruehling' | 'sommer' | 'herbst' | 'winter';
export type Loc = 'fenster' | 'sonne' | 'halbschatten' | 'winterschutz' | 'tokonoma';
export type SpeciesId = 'ficus' | 'ulme' | 'wacholder' | 'ahorn' | 'ginkgo' | 'kiefer' | 'kirsche';
export type StyleId = 'chokkan' | 'moyogi' | 'shakan' | 'hokidachi' | 'fukinagashi' | 'kengai';
export type SoilMix = { akadama: number; bims: number; lava: number };

export const WATER = {
  lossPerDay: { fruehling: 15, sommer: 22.5, herbst: 15, winter: 9 } as Record<Season, number>,
  low: 35, high: 80, wet: 90,
  /** Ab hier läuft Wasser unten aus der Schale. */
  overflow: 85,
  /** So viel Wasser kommt pro Sekunde aus der Brause. */
  perSecond: 24,
  /** Frisch gesät ist die Erde noch trocken. */
  sown: 8,
  loc: { fenster: 1, sonne: 1.1, halbschatten: 0.9, winterschutz: 0.85, tokonoma: 0.95 } as Record<Loc, number>,
  wetGraceDays: 0.6, rootDamagePerDay: 30, rootHealPerDay: 7,
};
export const WILT = { brownDays: 3, criticalDays: 7, deathDays: 14, rescueDays: 4 };
export const FERT = { gift: 60, lossPerDay: 12, burn: 88, afterRepotDays: 2, low: 12 };
export const STRESS = {
  pflegeschnitt: 8, gestaltung: 25, draht: 15, umtopfen: 35, jin: 20, bruch: 30,
  wrongSeason: 1.5, decayPerDay: 8, warn: 60, harm: 80,
};
export const HEALTH = { upPerDay: 7, downPerDay: 11 };
export const WIRE = {
  setDays: 5, warnDays: 7, biteDays: 9, scarPerDay: 0.14, springBack: 0.85,
  /** Belastung beim Biegen: bis calm grün, darüber gelb, ab danger rot, ab 1 bricht das Holz. */
  calm: 0.62, danger: 0.84,
  /** Bis zu dieser Aststärke (Pixel) hält der Draht. */
  holds: [0, 3, 6, 11], ageFactor: { fruehling: 1.2, sommer: 1.2, herbst: 0.95, winter: 0.8 } as Record<Season, number>,
};
export const REPOT = { dueDays: 28, youngFactor: 0.65, oldFactor: 1.45, restDays: 2, soilParts: 10, maxCut: 1 / 3 };
/** Ein guter Tag: 24 echte Stunden, in denen alles hier durchgehend stimmt. */
export const GOOD_DAY = { water: 20, wet: 90, stress: 60, health: 60, fit: 0.6, xp: 4, mon: 1 };
/** So oft füllt der Händler seine Regale neu. */
export const SHOP = { turnDays: 3.5, perZone: 4, pots: 3 };
export const PEST = { base: 0.004, stressed: 0.035, stressFrom: 40 };
export const GROW_SEASON: Record<Season, number> = { fruehling: 1.5, sommer: 1.2, herbst: 0.7, winter: 0.12 };
/** Phasengrenzen in „Reifetagen“; die Reife (index 4) hängt von der Art ab. */
export const PHASE_DAYS = { keimling: 1, jung: 7, ausbildung: 21, alt: 180 };
export const MAX_CARE_RATE = 1.06;
export const MAX_SEGS = 320;

export interface Species {
  id: SpeciesId; name: string; jp: string; latin: string; level: number;
  indoor: boolean; outdoor: boolean; evergreen: boolean; cold: boolean;
  mature: number; water: number; flex: number; soil: SoilMix;
  height: number; spread: number; girth: number; curve: number;
  branchAngle: number; branchTip: number; clear: number; node: number;
  forgiving: number; price: number; text: string;
  /** So viele Samen schenkt der Händler insgesamt. */ gift?: number;
}
const S = (s: Species) => s;
export const SPECIES: Record<SpeciesId, Species> = {
  ficus: S({ id: 'ficus', name: 'Ficus', jp: 'Gajumaru', latin: 'Ficus microcarpa', level: 1, indoor: true, outdoor: false, evergreen: true, cold: false,
    mature: 68, water: 0.95, flex: 1.05, soil: { akadama: 5, bims: 3, lava: 2 }, height: 92, spread: 50, girth: 18, curve: 0.42, branchAngle: 1.2, branchTip: 1.4, clear: 0.2, node: 10, forgiving: 0.5, price: 8, gift: 1,
    text: 'Ein warmer Zimmergenosse, der Gießfehler verzeiht. Im Alter lässt er Luftwurzeln herab. Er mag keinen Frost und keine kalte Zugluft.' }),
  ulme: S({ id: 'ulme', name: 'Chinesische Ulme', jp: 'Nire-keyaki', latin: 'Ulmus parvifolia', level: 1, indoor: true, outdoor: true, evergreen: false, cold: false,
    mature: 66, water: 1, flex: 1, soil: { akadama: 6, bims: 2, lava: 2 }, height: 96, spread: 54, girth: 16, curve: 0.45, branchAngle: 1.1, branchTip: 1.15, clear: 0.2, node: 8.5, forgiving: 0.8, price: 8, gift: 1,
    text: 'Wächst schnell und bildet feine Zweige. Sie steht drinnen am hellen Fenster oder draußen und verzeiht auch einen kräftigen Schnitt.' }),
  wacholder: S({ id: 'wacholder', name: 'Wacholder', jp: 'Shimpaku', latin: 'Juniperus chinensis', level: 3, indoor: false, outdoor: true, evergreen: true, cold: false,
    mature: 72, water: 0.9, flex: 1.5, soil: { akadama: 4, bims: 3, lava: 3 }, height: 86, spread: 50, girth: 16, curve: 0.72, branchAngle: 1.5, branchTip: 1.6, clear: 0.18, node: 9, forgiving: 0.9, price: 18,
    text: 'Sein Holz lässt sich weit biegen. Abgestorbene Äste bleiben silbern stehen: Jin heißt der tote Ast, Shari der tote Streifen am Stamm. Er muss immer draußen stehen.' }),
  ahorn: S({ id: 'ahorn', name: 'Fächerahorn', jp: 'Momiji', latin: 'Acer palmatum', level: 5, indoor: false, outdoor: true, evergreen: false, cold: true,
    mature: 74, water: 1.1, flex: 0.85, soil: { akadama: 7, bims: 2, lava: 1 }, height: 98, spread: 62, girth: 15, curve: 0.4, branchAngle: 1.15, branchTip: 1.4, clear: 0.2, node: 8.5, forgiving: 1, price: 30,
    text: 'Im Herbst leuchtet er rot. Im Sommer schützt ihn Halbschatten vor braunen Blatträndern. Sein Samen keimt erst nach einer Kältephase.' }),
  ginkgo: S({ id: 'ginkgo', name: 'Ginkgo', jp: 'Icho', latin: 'Ginkgo biloba', level: 7, indoor: false, outdoor: true, evergreen: false, cold: true,
    mature: 70, water: 0.95, flex: 0.7, soil: { akadama: 5, bims: 3, lava: 2 }, height: 104, spread: 42, girth: 15, curve: 0.2, branchAngle: 0.8, branchTip: 0.7, clear: 0.2, node: 8.5, forgiving: 0.6, price: 40,
    text: 'Eine uralte Baumart, sehr robust. Die fächerförmigen Blätter werden im Herbst golden und fallen oft fast alle auf einmal.' }),
  kiefer: S({ id: 'kiefer', name: 'Schwarzkiefer', jp: 'Kuromatsu', latin: 'Pinus thunbergii', level: 9, indoor: false, outdoor: true, evergreen: true, cold: true,
    mature: 84, water: 0.8, flex: 1.1, soil: { akadama: 3, bims: 4, lava: 3 }, height: 94, spread: 58, girth: 19, curve: 0.55, branchAngle: 1.45, branchTip: 1.5, clear: 0.22, node: 9.5, forgiving: 1, price: 60,
    text: 'Langsam und edel. Sie will volle Sonne und eher trockene Erde. Im Frühling zupft man die Kerzen, das sind die neuen Triebe, damit sie dicht und kompakt bleibt.' }),
  kirsche: S({ id: 'kirsche', name: 'Kirsche', jp: 'Sakura', latin: 'Prunus serrulata', level: 12, indoor: false, outdoor: true, evergreen: false, cold: true,
    mature: 78, water: 1.1, flex: 0.75, soil: { akadama: 6, bims: 2, lava: 2 }, height: 96, spread: 60, girth: 15, curve: 0.5, branchAngle: 1.05, branchTip: 1.25, clear: 0.2, node: 8.5, forgiving: 1.3, price: 90,
    text: 'Empfindlich, aber im Frühling voller Blüten. Schneide sie erst nach der Blüte oder im späten Winter und versorge jede Wunde mit Paste.' }),
};
export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[];

export const STYLES: Record<StyleId, { name: string; de: string; text: string }> = {
  chokkan: { name: 'Chokkan', de: 'streng aufrecht', text: 'Ein gerader Stamm, der sich gleichmäßig verjüngt. Wirkt ruhig und würdevoll.' },
  moyogi: { name: 'Moyogi', de: 'frei aufrecht', text: 'Der Stamm schwingt in einer sanften S-Kurve, die Spitze steht wieder über dem Fuß. Gut für den Anfang.' },
  shakan: { name: 'Shakan', de: 'geneigt', text: 'Der Stamm lehnt sich zur Seite, als stünde er am Hang. Ein kräftiger Ast hält die Balance.' },
  hokidachi: { name: 'Hokidachi', de: 'Besenform', text: 'Gerader Stamm, darüber fächern sich die Äste zu einer runden Krone auf. Schön für Ulme und Ginkgo.' },
  fukinagashi: { name: 'Fukinagashi', de: 'windgepeitscht', text: 'Alle Äste zeigen in eine Richtung, als wehe ständig ein starker Wind.' },
  kengai: { name: 'Kengai', de: 'Kaskade', text: 'Der Baum fällt wie an einer Felswand unter den Schalenrand. Dafür braucht er eine hohe Schale.' },
};
export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

export const levelXp = (level: number) => 14 * (level - 1) * level;
export const SLOTS = [0, 2, 3, 4, 5, 6, 7, 7, 8, 9, 10, 11, 12];
export const XP = { phase: [0, 5, 12, 20, 45, 60], eingriff: 6, eingriffPauseDays: 3, wertung: 12 };
export const MON = { phase: [0, 4, 10, 18, 40, 60], start: 30, visitorBase: 2, visitorPerBloom: 2 };

export type ItemKind = 'schale' | 'erde' | 'pflege' | 'draht' | 'werkzeug' | 'deko' | 'tisch';
/** Wohin eine Deko gehört. */
export type Zone = 'baum' | 'toko' | 'haus' | 'garten';
/** Steht sie, hängt sie an der Wand oder unter der Decke? */
export type Mount = 'boden' | 'wand' | 'decke';
export type PotShape = 'rechteck' | 'oval' | 'rund' | 'hoch' | 'trommel' | 'muschel' | 'sechseck' | 'anzucht' | 'becher';
export interface Item {
  id: string; name: string; kind: ItemKind; price: number; level: number; text: string;
  pot?: { shape: PotShape; w: number; h: number; glaze: string; thick: number; dry: number };
  /** Immer im Laden, statt im wechselnden Angebot. */
  always?: boolean; pack?: number;
  /** Stück im Laden je Lieferung. */ stock: number;
  zone?: Zone; mount?: Mount; season?: Season; /** Breite und Höhe des Bildes in Pixeln */ size?: [number, number];
  /** Bewegt sich leicht oder klingt leise. */ lively?: boolean; sound?: 'glocke' | 'bambus' | 'wasser';
}
const pot = (id: string, name: string, price: number, level: number, shape: PotShape, w: number, h: number, glaze: string, thick: number, dry: number, text: string): Item =>
  ({ id, name, kind: 'schale', price, level, text, stock: 1, pot: { shape, w, h, glaze, thick, dry } });
const it = (id: string, name: string, kind: ItemKind, price: number, level: number, text: string, extra: Partial<Item> = {}): Item => ({ id, name, kind, price, level, text, stock: { schale: 1, erde: 3, pflege: 2, draht: 3, werkzeug: 1, deko: 1, tisch: 1 }[kind], ...extra });
export const ITEMS: Item[] = [
  pot('becher', 'Tonbecher', 0, 1, 'becher', 30, 24, 'ton', 1.2, 1, 'Ein einfacher Becher aus Ton. Davon gibt es immer genug.'),
  { ...pot('anzucht', 'Anzuchttopf', 6, 1, 'anzucht', 46, 32, 'ton', 1.6, 0.9, 'Tief und geräumig. Hier wird der Stamm am schnellsten dick.'), always: true },
  pot('tokoname', 'Tokoname-Rechteck', 22, 1, 'rechteck', 72, 17, 'rotton', 0.6, 1.1, 'Unglasierter rotbrauner Ton aus Tokoname. Passt zu fast jedem Baum.'),
  pot('oval_blau', 'Ovale Schale, Meerblau', 30, 2, 'oval', 74, 15, 'blau', 0.45, 1.15, 'Blaue Glasur, sanfte Rundung. Schön zu Laubbäumen.'),
  pot('flach_grau', 'Flache Schale, Schiefer', 34, 3, 'rechteck', 84, 11, 'schiefer', 0.25, 1.3, 'Sehr flach und elegant. Trocknet schnell aus, der Stamm wird kaum noch dicker.'),
  pot('rund_seladon', 'Runde Schale, Seladon', 36, 3, 'rund', 56, 20, 'seladon', 0.6, 1.05, 'Graugrüne Glasur wie junges Bambusblatt.'),
  pot('kaskade_ton', 'Hohe Kaskadenschale', 38, 3, 'hoch', 40, 44, 'rotton', 0.7, 0.85, 'Hoch und schwer, damit eine Kaskade sicher steht.'),
  pot('trommel', 'Trommelschale', 42, 5, 'trommel', 58, 22, 'schwarz', 0.65, 1, 'Mit Nieten verziert wie eine Taiko-Trommel.'),
  pot('oval_creme', 'Ovale Schale, Reisweiß', 44, 5, 'oval', 80, 14, 'creme', 0.4, 1.2, 'Zarte helle Glasur. Lässt rotes Herbstlaub leuchten.'),
  pot('sechseck', 'Sechseckschale, Kobalt', 52, 6, 'sechseck', 60, 21, 'kobalt', 0.6, 1.05, 'Sechs Seiten, tiefes Blau.'),
  pot('kaskade_gruen', 'Hohe Schale, Moosgrün', 56, 7, 'hoch', 42, 48, 'moos', 0.7, 0.85, 'Für Kaskaden, mit dunkelgrüner Laufglasur.'),
  pot('muschel', 'Mondschale', 64, 8, 'muschel', 66, 18, 'schiefer', 0.45, 1.15, 'Unregelmäßig wie ein Stein mit einer Mulde. Gut für windgepeitschte Bäume.'),
  pot('antik', 'Alte Kowatari-Schale', 120, 10, 'rechteck', 80, 18, 'antik', 0.55, 1.05, 'Ein altes Stück mit Patina. Der Händler trennt sich nur ungern davon.'),
  it('akadama', 'Akadama', 'erde', 5, 1, 'Gebrannter Lehm aus Japan. Speichert Wasser.', { always: true, pack: 10 }),
  it('bims', 'Bims', 'erde', 5, 1, 'Leichtes, poröses Gestein. Bringt Luft an die Wurzeln.', { always: true, pack: 10 }),
  it('lava', 'Lava', 'erde', 5, 1, 'Raue Körner. Lässt Wasser gut ablaufen.', { always: true, pack: 10 }),
  it('netz', 'Abflussnetz', 'erde', 2, 1, 'Liegt über dem Loch im Topfboden, damit die Erde nicht herausrieselt.', { always: true, pack: 4 }),
  it('duenger', 'Rapskuchen-Dünger', 'pflege', 6, 1, 'Organisch und mild. Eine Gabe hält etwa 5 Tage.', { always: true, pack: 5 }),
  it('paste', 'Wundpaste', 'pflege', 5, 1, 'Verschließt große Schnitte, damit sie sauber heilen.', { always: true, pack: 3 }),
  it('spray', 'Pflanzenseife', 'pflege', 6, 1, 'Mild gegen Blattläuse und Spinnmilben.', { always: true, pack: 3 }),
  it('draht1', 'Aludraht 1 mm', 'draht', 4, 1, 'Für junge, dünne Triebe.', { always: true, pack: 4 }),
  it('draht2', 'Aludraht 2 mm', 'draht', 6, 2, 'Für mittlere Äste.', { always: true, pack: 4 }),
  it('draht3', 'Aludraht 4 mm', 'draht', 9, 3, 'Für kräftige Äste und junge Stämme.', { always: true, pack: 3 }),
  it('tuch', 'Weiches Tuch', 'werkzeug', 0, 1, 'Zum Abwischen von Blattläusen und Spinnmilben.'),
  it('drahtschere', 'Drahtschere', 'werkzeug', 0, 1, 'Knipst Draht vorsichtig vom Ast ab.'),
  it('schere', 'Bonsaischere', 'werkzeug', 0, 1, 'Für feine Triebe und Zweige.'),
  it('kanne', 'Gießkanne', 'werkzeug', 0, 1, 'Mit feiner Brause, damit die Erde nicht wegschwimmt.'),
  it('zange', 'Konkavzange', 'werkzeug', 40, 4, 'Schneidet Äste leicht nach innen. Große Wunden heilen doppelt so schnell.', { always: true }),
  it('jinzange', 'Jin-Zange', 'werkzeug', 55, 6, 'Schält die Rinde von einem Ast. So entsteht silbernes Totholz (Jin).', { always: true }),
  it('tisch_nuss', 'Tischchen aus Nussholz', 'tisch', 16, 1, 'Shoku. Hebt den ausgestellten Baum ein wenig an.'),
  it('tisch_hoch', 'Hoher Ständer', 'tisch', 30, 3, 'Schmal und hoch, gemacht für Kaskaden.'),
  it('tisch_wurzel', 'Wurzelholzplatte', 'tisch', 38, 6, 'Natürlich gewachsene Kante, kein Stück gleicht dem anderen.'),
  ...DEKO,
];
export const ITEM: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const START_ITEMS: Record<string, number> = {
  anzucht: 2, tokoname: 1, schere: 1, kanne: 1, tuch: 1, drahtschere: 1, akadama: 14, bims: 10, lava: 10, netz: 4, duenger: 4, paste: 1, moos: 1, rolle_berg: 1, tisch_nuss: 1,
};
