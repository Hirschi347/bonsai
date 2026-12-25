import type { Loc, SoilMix, SpeciesId, StyleId } from '../config/balance';

export interface Wire { g: number; /** Alter in gewichteten Tagen */ age: number; /** Biegung in rad */ d: number; /** seitliche Drehung in rad */ dy: number; set: number }
/** Ein Stück Holz. Winkel sind relativ zum Elternsegment, damit sich Teilbäume mitbiegen. */
export interface Seg {
  id: number; p: number; a: number; y: number; l: number; t: number;
  /** 0 Stamm, 1 Ast, 2 Zweig, 3 Feinzweig */ g: number;
  tip: boolean; /** Länge, die diese Triebkette noch wachsen will */ goal: number;
  leaf: number; dens: number; buds: number;
  w?: Wire; scar: number; wound: number; paste?: boolean; jin?: boolean; shoot?: boolean;
}
export type Phase = 0 | 1 | 2 | 3 | 4 | 5;
export const PHASE_NAMES = ['Samen', 'Keimling', 'Jungpflanze', 'Bonsai in Ausbildung', 'Reifer Bonsai', 'Alter Bonsai'];
export interface Diary { tick: number; text: string }
export interface Snap { tick: number; ripe: number; h: number; rot: number; pot: string; /** p,a,y,l,t,g,leaf je Segment, gerundet */ s: number[] }
export interface Tree {
  id: number; species: SpeciesId; seed: number; rng: number; name: string;
  sown: number; ripe: number; phase: Phase; loc: Loc; homeLoc: Loc; style: StyleId | null; rot: number;
  water: number; wetTicks: number; rootDamage: number; dryTicks: number; lastWilt: number;
  fert: number; stress: number; stressLog: { tick: number; text: string; n: number }[];
  health: number; critical: boolean; rescueUntil: number; dead: boolean; diedAt: number;
  pot: string; soil: SoilMix; repotTick: number; restUntil: number;
  pest: null | { kind: 'blattlaus' | 'spinnmilbe'; n: number };
  heightGoal: number; segs: Seg[]; nextId: number; lastPrune: number;
  /** Deko auf der Erde in der Schale */ deko: PotDeco[]; oldMoss: number;
  /** Was seit Mitternacht des laufenden Tages war, dazu die Zahl guter Tage */ today: Today; goodDays: number; lastDay: string;
  diary: Diary[]; snaps: Snap[]; reward: Record<string, number>; bestForm: number;
}
/** Beobachtung eines Tages: tiefster Wasserstand, längste Nässe, höchster Stress, tiefste Gesundheit, schlechtester Platz */
export interface Today { low: number; wet: number; stress: number; health: number; fit: number; ticks: number }
/** x von -1 bis 1 über die Breite der Schale, y von -1 (hinten) bis 1 (vorn) */
export interface PotDeco { n: number; id: string; x: number; y: number; flip: boolean }
export type DecoZone = 'haus' | 'garten' | 'toko';
/** x und y als Anteil der erlaubten Fläche, damit alles bei jeder Fenstergröße am Platz bleibt */
export interface RoomDeco { n: number; id: string; zone: DecoZone; x: number; y: number; flip: boolean }
/** Der Topf, der gerade auf dem Arbeitstisch vorbereitet wird */
export interface Prep { pot: string; net: boolean; layers: (keyof SoilMix)[]; seed: SpeciesId | null }
export interface ColdSeed { species: SpeciesId; ticks: number }
export interface Settings {
  /** Lautstärken 0 bis 1 und ihre Schalter */
  volMusic: number; volSound: number; volAmbient: number; music: boolean; sound: boolean; ambient: boolean; fontScale: number; widget: boolean; widgetTree: number | null;
  autostart: boolean; notify: boolean; lastNotifyDay: string; calm: boolean;
}
export interface Game {
  version: number; seed: number; rng: number;
  /** Letzte gesehene echte Uhrzeit */ lastReal: number; /** Bis hierhin war schon gerechnet, bevor die Uhr zurücksprang. Sonst 0. */ peak: number;
  /** Vergangene Spielzeit in ms */ simMs: number; tick: number;
  trees: Tree[]; nextTree: number; seeds: Partial<Record<SpeciesId, number>>; coldbox: ColdSeed[];
  items: Record<string, number>; mon: number; xp: number;
  tasks: Record<string, number>; flags: Record<string, number>;
  exhibit: { slots: (number | null)[]; table: string | null; visitors: number };
  deko: RoomDeco[]; nextDeko: number; prep: Prep | null;
  /** Abgeholte Gratis-Samen je Art */ gifts: Partial<Record<SpeciesId, number>>;
  /** Verkaufte Stücke der laufenden Lieferung */ stock: { turn: number; sold: Record<string, number> };
  /** Der Händler merkt sich, was er zuletzt gesagt hat */ merchant: { last: string; seen: string[]; tick: number };
  vacation: boolean;
  news: { tick: number; tree?: number; text: string; kind: 'gut' | 'info' | 'hilfe' }[];
  seen: string[]; intro: number; settings: Settings;
}
