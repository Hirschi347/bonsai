/** Zwei eigene Stücke als Notenlisten. Gespielt werden sie zur Laufzeit aus einzelnen Saiten- und Flötentönen, darum gibt es keine Schnittstelle in der Schleife. */
export type Instr = 'koto' | 'kotovib' | 'shami' | 'floete' | 'trommel1' | 'trommel2' | 'rassel1' | 'rassel2';
/** t in Sekunden ab Anfang, m ist die Tonhöhe (MIDI), g die Lautstärke, d die Länge in Sekunden */
export interface Note { t: number; i: Instr; m?: number; g: number; d?: number }
export interface Piece { id: PieceId; name: string; length: number; notes: Note[] }
export type PieceId = 'laden' | 'tokonoma';

/* Laden: heiter, leicht wippend, Yo-Tonleiter D E G A H */
const BEAT = 60 / 94, BAR = BEAT * 4, YO = [50, 52, 55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79, 81];
/** Ein Zeichen je Achtel: 0-9 und a-d sind Töne der Leiter, Punkt ist Pause. Ein Takt hat acht Achtel. */
const TUNE: Record<string, string[]> = {
  A: ['7.89.8.7', '5.6.7...', '7.89.a.9', '8.7.8...', '7.89.8.7', '5.65.3..', '5.67.6.5', '5.......'],
  A2: ['7.89.8.7', '5.67.7..', 'a.a9.8.9', '8.7.8..7', '7.89.a.9', '8.75.6..', '5.67.6.5', '5...7.5.'],
  B: ['a..9a.b.', 'a.9.8...', '9..89.a.', '9.8.7...', '8..78.9.', '8.7.5.6.', '7.8.9.8.', '7.......'],
  B2: ['a..9a.b.', 'c.b.a...', 'b..ab.9.', 'a.9.8...', '8..78.9.', 'a.9.8.7.', '5.6.7.6.', '5.......'],
  C: ['5...7...', '8...7.5.', '6...8...', '9...8.7.', '5...7...', 'a...9.8.', '7...6...', '5.......'],
  I: ['5...3...', '5.6.5...', '5...3...', '5.6.7...'],
  R: ['........', '5.7.8...', '........', '8.7.5...', '........', '7.8.9...', '..8.7.5.', '5.......'],
};
const BASS = [[0, 3], [2, 5], [0, 3], [1, 4], [0, 3], [2, 5], [1, 4], [0, 3]];
function laden(): Piece {
  const notes: Note[] = [], form: [string, number][] = [['I', 0], ['A', 1], ['B', 1], ['A2', 2], ['C', 0], ['R', 0], ['B2', 2], ['A', 2], ['C', 1]]; let bar = 0;
  const at = (b: number, e: number) => b * BAR + Math.floor(e / 2) * BEAT + (e % 2 ? BEAT * 0.6 : 0), deg = (c: string) => YO['0123456789abcd'.indexOf(c)]!;
  form.forEach(([name, drums], part) => TUNE[name]!.forEach((line, k) => {
    const lead: Instr = name === 'C' || name === 'R' ? 'koto' : 'shami';
    [...line].forEach((c, e) => { if (c !== '.') { notes.push({ t: at(bar, e), i: lead, m: deg(c), g: (e % 4 === 0 ? 0.5 : 0.4) * (lead === 'koto' ? 0.95 : 1) }); if (e === 0 && k % 4 === 0 && name !== 'I') notes.push({ t: at(bar, e) + 0.02, i: 'koto', m: deg(c) - 12, g: 0.3 }); } });
    const [r, q] = BASS[k % 8]!; notes.push({ t: at(bar, 0), i: 'koto', m: YO[r!]!, g: 0.34 }, { t: at(bar, 4), i: 'koto', m: YO[q!]!, g: 0.27 }); if (part % 2 && name !== 'C') notes.push({ t: at(bar, 3), i: 'koto', m: YO[q! + 2]!, g: 0.16 }, { t: at(bar, 7), i: 'koto', m: YO[q! + 1]!, g: 0.15 });
    if (drums) { notes.push({ t: at(bar, 0), i: 'trommel1', g: 0.3 }, { t: at(bar, 5), i: 'trommel2', g: 0.17 }); for (const e of [2, 6]) notes.push({ t: at(bar, e), i: 'rassel1', g: 0.2 }); if (drums > 1) for (const e of [3, 7]) notes.push({ t: at(bar, e), i: 'rassel2', g: 0.12 }); }
    bar++;
  }));
  return { id: 'laden', name: 'Im Laden von Herrn Tanuma', length: bar * BAR, notes: notes.sort((a, b) => a.t - b.t) };
}
/* Tokonoma: frei atmend, viel Stille, D Es G A B */
function tokonoma(): Piece {
  const F = (t: number, m: number, d: number, g = 0.36): Note => ({ t, i: 'floete', m, d, g }), K = (t: number, m: number, g = 0.36): Note => ({ t, i: 'koto', m, g }), V = (t: number, m: number, g = 0.36): Note => ({ t, i: 'kotovib', m, g });
  const notes = [
    K(1, 50), F(6, 69, 4), F(10.2, 67, 2.4, 0.3), F(12.8, 62, 4.6), K(20, 57), K(21.6, 58, 0.26), V(30, 62), K(33.5, 50, 0.3),
    F(40, 74, 3.4, 0.3), F(43.6, 70, 2.2, 0.3), F(46, 69, 4.8), K(54, 55), K(55.1, 57, 0.28), K(56.6, 62, 0.3), V(67, 63, 0.32), K(70, 50, 0.34),
    F(78, 62, 4.4, 0.34), F(82.8, 63, 1.8, 0.28), F(84.8, 62, 4.2, 0.32), K(93, 69, 0.28), K(94.4, 67, 0.26), K(96.2, 62, 0.3), K(102.5, 55, 0.18), V(108, 57, 0.34), K(111, 45, 0.34),
    F(119, 67, 3.2, 0.34), F(122.4, 69, 2.2, 0.32), F(124.8, 70, 3.6, 0.32), F(128.8, 69, 4.8, 0.34), K(138, 50), K(139.6, 57, 0.26), K(141.4, 58, 0.24), K(143.6, 57, 0.26), K(149.5, 50, 0.18), V(155, 62, 0.32),
    F(164, 69, 3, 0.3), F(167.2, 67, 2.6, 0.28), F(170, 62, 5, 0.32), K(180, 50, 0.32), K(182.4, 45, 0.28), V(188.5, 57, 0.22), K(192.8, 50, 0.16),
  ];
  return { id: 'tokonoma', name: 'Stille in der Nische', length: 196, notes: notes.sort((a, b) => a.t - b.t) };
}
export const PIECES: Record<PieceId, Piece> = { laden: laden(), tokonoma: tokonoma() };
