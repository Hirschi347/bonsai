import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, GOOD_DAY, ITEMS, SPECIES_IDS, STYLE_IDS, WIRE } from '../src/config/balance';
import { DEKO } from '../src/config/deko';
import { PIECES } from '../src/audio/musik';
import PROBEN from '../src/audio/proben.json';
import { CHAPTERS, PAGES, STYLE_FOR } from '../src/content/buch';
import { allLines, merchantSays } from '../src/content/haendler';
import { rand } from '../src/sim/rng';
import { newGame } from '../src/sim/game';
import { hasPicture } from '../src/ui/bilder';
import { grown } from './helpers';
const rng = (seed: number) => { const o = { rng: seed }; return () => rand(o); };
const root = resolve(import.meta.dirname, '..'), files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));

describe('Herr Tanuma', () => {
  it('kennt mindestens 40 verschiedene Texte', () => { const l = allLines(); expect(new Set(l.map((x) => x.text)).size).toBeGreaterThanOrEqual(40); expect(new Set(l.map((x) => x.id)).size).toBe(l.length); });
  it('sagt nie zweimal hintereinander dasselbe', () => { const { g } = grown('ulme', 20), r = rng(4); let last = ''; const all = new Set<string>(); for (let i = 0; i < 3000; i++) { if (i % 50 === 0) g.tick += 24; const l = merchantSays(g, (i * 7) % 24, r); expect(l.text).not.toBe(last); last = l.text; all.add(l.text); } expect(all.size).toBeGreaterThanOrEqual(40); });
  it('grüßt nach langer Zeit ohne Vorwurf und passt den Rat an den eigenen Stand an', () => {
    const { g, t } = grown('ulme', 20), r = rng(9); merchantSays(g, 10, r); g.tick += 10 * 48; t.water = 0; t.dryTicks = 300; const said = Array.from({ length: 25 }, () => merchantSays(g, 10, r).text); expect(said.join(' ')).toContain(t.name);
    for (const l of [...allLines().map((x) => x.text), ...said]) expect(l).not.toMatch(/endlich|vernachlässig|schuld|hättest|vergessen hast|zu lange/i);
  });
  it('begrüßt ein neues Spiel mit dem Geschenk-Hinweis', () => { const g = newGame(0, 1), r = rng(1); const said = Array.from({ length: 6 }, () => merchantSays(g, 9, r).id); expect(said).toContain('x_geschenk'); });
});
describe('Anleitung', () => {
  it('jede Seite hat ein bis zwei eigene Bilder', () => { for (const q of PAGES) { expect(q.pics.length, q.id).toBeGreaterThanOrEqual(1); expect(q.pics.length, q.id).toBeLessThanOrEqual(2); for (const x of q.pics) expect(hasPicture(x.id), x.id).toBe(true); } });
  it('jeder Stil hat mindestens zwei Arten und eine Schritt-für-Schritt-Seite', () => { for (const s of STYLE_IDS) { expect(STYLE_FOR[s].length).toBeGreaterThanOrEqual(2); expect(PAGES.find((q) => q.id === 'stil_' + s)!.text.filter((x) => /^\d\./.test(x)).length).toBeGreaterThanOrEqual(4); } for (const s of SPECIES_IDS) expect(PAGES.some((q) => q.id === 'art_' + s)).toBe(true); });
  it('kurze Sätze, kein „Spieltag“, keine Platzhalter', () => { for (const q of PAGES) for (const x of q.text) { expect(x).not.toMatch(/spieltag|TODO|undefined|NaN|lorem/i); if (q.id !== 'woerter') for (const s of x.split(/[.!?:](?:\s|$)/)) expect(s.split(/\s+/).length, `${q.id}: ${s}`).toBeLessThanOrEqual(24); } });
  it('die Zahlen stimmen mit den Spielregeln überein', () => { const T = (id: string) => PAGES.find((q) => q.id === id)!.text.join(' '); expect(T('zeit')).toContain(`${DAYS_PER_YEAR} echte Tage`); expect(T('zeit')).toContain('3,5'); expect(T('drahten')).toContain(`Nach etwa ${WIRE.setDays} Tagen`); expect(T('drahten')).toContain(`Ab ${WIRE.warnDays} Tagen`); expect(T('gutertag')).toMatch(/24/); expect(T('gutertag')).toContain(String(GOOD_DAY.stress)); });
  it('hat ein Inhaltsverzeichnis mit allen Kapiteln', () => { expect(CHAPTERS.length).toBeGreaterThanOrEqual(5); expect(CHAPTERS.flatMap((c) => c.pages).length).toBe(PAGES.length); });
  it('das Wort „Spieltag“ steht nirgends im Spiel', () => { for (const f of files(join(root, 'src')).filter((x) => /\.(ts|md|css)$/.test(x))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/spieltag/i); });
});
describe('Klänge', () => {
  it('beide Musikstücke dauern mindestens zwei Minuten, sind nie länger als zehn Sekunden still und enden vor der Schleife', () => {
    const ring = (n: { t: number; d?: number }) => n.t + (n.d ?? 0) + 4; // Saiten klingen etwa vier Sekunden nach
    for (const q of Object.values(PIECES)) { expect(q.length).toBeGreaterThanOrEqual(120); expect(q.notes.at(-1)!.t).toBeLessThan(q.length); let end = ring(q.notes[0]!); for (const n of q.notes) { expect(n.t - end, `${q.id} bei ${n.t}`).toBeLessThan(10); end = Math.max(end, ring(n)); } expect(q.length + q.notes[0]!.t - end).toBeLessThan(10); }
  });
  it('alle Aufnahmen sind da, sauber und ohne Übersteuern', () => { for (const f of Object.keys(PROBEN)) expect(existsSync(join(root, 'public/toene', f + '.wav')), f).toBe(true); expect(execFileSync('node', [join(root, 'scripts/toene-pruefen.cjs')], { encoding: 'utf8' })).toContain('Alle Klangdateien sind sauber.'); });
  it('Gießen, Finger, Schneiden und Knacken haben mehrere Fassungen', () => { const n = (p: string) => Object.keys(PROBEN).filter((k) => k.startsWith(p)).length; for (const p of ['finger_trocken', 'finger_feucht', 'finger_nass', 'schere', 'tropfen']) expect(n(p), p).toBeGreaterThanOrEqual(3); });
  it('jede Aufnahme hat eine Quelle in CREDITS.md', () => { const c = readFileSync(join(root, 'CREDITS.md'), 'utf8'); for (const k of new Set(Object.keys(PROBEN).map((x) => x.replace(/\d+$/, '')))) expect(c, k).toContain('`' + k); });
});
describe('Normale Fassung', () => {
  const build = (dev: boolean) => { const d = mkdtempSync(join(tmpdir(), 'bonsai-bau-')); execFileSync('npx', ['vite', 'build', '--outDir', d, '--emptyOutDir', '--logLevel', 'error'], { cwd: root, env: { ...process.env, NODE_ENV: 'production', BONSAI_DEV: dev ? '1' : '' } }); const text = files(d).filter((f) => /\.(js|html|css)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n'); rmSync(d, { recursive: true }); return text; };
  it('enthält keinen Tempo-Regler und keinen Test-Spielstand', () => { const t = build(false); expect(t).toContain('Bonsai'); for (const w of ['Tempo-Regler', 'papas-bonsai-test', 'id="tempo"', 'Test-Spielstand', '10.000×', 'bis zur nächsten Phase']) expect(t.includes(w), w).toBe(false); });
  it('der persönliche Brief steht nur verschlüsselt darin', () => { const p = join(root, 'src/content/brief.md'), t = build(false); expect(t).toContain('Willkommen in deinem kleinen Garten'); expect(t).toContain(readFileSync(join(root, 'src/content/brief.enc'), 'utf8').trim()); if (existsSync(p)) for (const z of readFileSync(p, 'utf8').split('\n').map((x) => x.trim()).filter((x) => x.length > 7)) expect(t.includes(z), 'Klartext gefunden').toBe(false); });
  it('die Entwickler-Fassung enthält ihn', () => { const t = build(true); for (const w of ['Tempo-Regler', 'papas-bonsai-test', '10.000×']) expect(t.includes(w), w).toBe(true); });
});
it('jede Deko hat Preis, Größe, Text und Platz', () => { expect(DEKO.length).toBeGreaterThanOrEqual(60); for (const i of DEKO) { expect(i.price).toBeGreaterThan(0); expect(i.size).toBeTruthy(); expect(i.zone).toBeTruthy(); expect(i.text.length).toBeGreaterThan(8); } expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length); });
