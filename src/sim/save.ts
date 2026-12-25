import { DEKO } from '../config/deko';
import { ITEM, SPECIES } from '../config/balance';
import { freshDay, newGame, SAVE_VERSION } from './game';
import type { Game, Tree } from './types';

type Raw = Record<string, unknown>;
const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Jede Migration hebt den Stand um genau eine Version an. */
const MIGRATIONS: Record<number, (r: Raw) => void> = {
  // v1 kannte nur eine Düngung ohne Schalen-Namen und noch keine Kältekiste.
  1: (r) => { r.coldbox = []; for (const t of (r.trees as Raw[]) ?? []) { if (!t.pot) t.pot = 'anzucht'; if (!t.soil) t.soil = { akadama: 5, bims: 3, lava: 2 }; } },
  // v2 hatte nur einen Ausstellungsplatz.
  2: (r) => { const e = r.exhibit as Raw | undefined; if (e && !Array.isArray(e.slots)) { r.exhibit = { ...e, slots: [e.tree ?? null, null, null] }; } },
  // v3 kannte nur feste Dekoplätze, eine einzige Lautstärke und unbegrenzte Gratis-Samen.
  3: (r) => {
    const items = (obj(r.items) ? r.items : (r.items = {})) as Record<string, number>, seeds = (obj(r.seeds) ? r.seeds : {}) as Record<string, number>, trees = (Array.isArray(r.trees) ? r.trees : []) as Raw[];
    const deko: Raw[] = [], add = (id: unknown, zone: string, x: number, y: number) => { if (typeof id === 'string' && DEKO.some((d) => d.id === id)) deko.push({ n: deko.length + 1, id, zone, x, y, flip: false }); };
    const spots = [[0.12, 0.2], [0.46, 0.15], [0.9, 0.2], [0.24, 0.8], [0.62, 0.7], [0.82, 0.95]];
    if (Array.isArray(r.garden)) r.garden.forEach((id, i) => { const p = spots[i] ?? [0.5, 0.5]; const own = DEKO.find((d) => d.id === id); if (own?.zone === 'garten') add(id, 'garten', p[0]!, p[1]!); else if (typeof id === 'string') items[id] = (items[id] ?? 0) + 1; });
    const e = (obj(r.exhibit) ? r.exhibit : {}) as Raw;
    // Rollbilder zählten im Lager weiter mit, obwohl sie hingen.
    if (typeof e.scroll === 'string') { add(e.scroll, 'toko', 0.1, 0.2); if ((items[e.scroll] ?? 0) > 0) items[e.scroll]!--; }
    r.deko = deko; r.nextDeko = deko.length + 1;
    let n = 1; for (const t of trees) { t.deko = [t.moss, t.stone].flatMap((id, i) => (typeof id === 'string' && DEKO.some((d) => d.id === id) ? [{ n: n++, id, x: i ? 0.55 : -0.5, y: 0.2, flip: false }] : [])); }
    // Wer schon Samen oder Bäume dieser Art hat, hat sein Geschenk bekommen.
    r.gifts = Object.fromEntries(['ficus', 'ulme'].filter((s) => (seeds[s] ?? 0) > 0 || trees.some((t) => t.species === s)).map((s) => [s, 1]));
    items.netz = Math.max(4, items.netz ?? 0); items.tuch = 1; items.drahtschere = 1;
    const s = (obj(r.settings) ? r.settings : {}) as Raw, v = num(s.volume, 0.5); r.settings = { ...s, volMusic: v, volSound: v, volAmbient: v, ambient: s.sound ?? true };
  },
};

function fill<T extends object>(base: T, raw: Raw): T {
  const out = { ...base } as Record<string, unknown>;
  for (const k of Object.keys(base)) {
    const b = (base as Record<string, unknown>)[k], v = raw[k];
    if (v === undefined) continue;
    if (typeof b === 'number') out[k] = num(v, b);
    else if (obj(b) && k !== 'items' && k !== 'seeds' && k !== 'tasks' && k !== 'flags' && k !== 'reward' && k !== 'gifts' && k !== 'sold') out[k] = obj(v) ? fill(b, v) : b;
    else if (Array.isArray(b)) out[k] = Array.isArray(v) ? v : b;
    else if (b === null || v === null || typeof v === typeof b) out[k] = v;
  }
  return out as T;
}
export const serialize = (g: Game): string => JSON.stringify(g);

export function parse(text: string, now: number): Game | null {
  try {
    const r = JSON.parse(text) as unknown;
    if (!obj(r) || !Array.isArray(r.trees) || typeof r.tick !== 'number' || !Number.isFinite(r.tick) || r.tick < 0) return null;
    let v = num(r.version, 1);
    if (v > SAVE_VERSION) return null;
    while (v < SAVE_VERSION) { MIGRATIONS[v]?.(r); v++; }
    const base = newGame(now, num(r.seed, 1)), g = fill(base, r);
    g.version = SAVE_VERSION;
    const { trees } = r as { trees: unknown[] };
    g.trees = trees.filter((t): t is Raw => obj(t) && typeof t.species === 'string' && t.species in SPECIES).map((t) => {
      const seed = num(t.seed, 7);
      const blank: Tree = {
        id: 0, species: t.species as Tree['species'], seed, rng: seed, name: SPECIES[t.species as Tree['species']].name, sown: 0, ripe: 0, phase: 0, loc: 'fenster', homeLoc: 'fenster', style: null, rot: 0,
        water: 60, wetTicks: 0, rootDamage: 0, dryTicks: 0, lastWilt: 0, fert: 0, stress: 0, stressLog: [], health: 80, critical: false, rescueUntil: 0, dead: false, diedAt: 0,
        pot: 'anzucht', soil: { akadama: 5, bims: 3, lava: 2 }, repotTick: 0, restUntil: 0, pest: null, heightGoal: 90, segs: [], nextId: 1, lastPrune: 0,
        deko: [], oldMoss: 0, today: freshDay(), goodDays: 0, lastDay: '', diary: [], snaps: [], reward: {}, bestForm: 0,
      };
      const f = fill(blank, t);
      f.pest = obj(t.pest) ? (t.pest as unknown as Tree['pest']) : null;
      f.reward = obj(t.reward) ? (t.reward as Record<string, number>) : {};
      if (!ITEM[f.pot]?.pot) f.pot = 'anzucht';
      f.deko = f.deko.filter((d) => obj(d) && ITEM[d.id]?.zone === 'baum' && [d.x, d.y, d.n].every(Number.isFinite));
      for (const q of f.segs) if (q.w && !Number.isFinite(q.w.dy)) q.w.dy = 0;
      const ok = new Set([-1]);
      f.segs = f.segs.filter((s) => { const good = obj(s) && ['id', 'p', 'a', 'y', 'l', 't', 'g'].every((k) => Number.isFinite((s as unknown as Raw)[k])) && ok.has(s.p); if (good) ok.add(s.id); return good; });
      f.nextId = Math.max(f.nextId, ...f.segs.map((s) => s.id + 1));
      if (f.phase > 0 && !f.segs.length) { f.phase = 0; f.ripe = 0; }
      return f;
    });
    g.nextTree = Math.max(g.nextTree, 1, ...g.trees.map((t) => t.id + 1));
    g.deko = g.deko.filter((d) => obj(d) && !!ITEM[d.id]?.zone && ['haus', 'garten', 'toko'].includes(d.zone) && [d.x, d.y, d.n].every(Number.isFinite));
    g.nextDeko = Math.max(g.nextDeko, 1, ...g.deko.map((d) => d.n + 1), ...g.trees.flatMap((t) => t.deko.map((d) => d.n + 1)));
    const pr = g.prep as unknown; g.prep = obj(pr) && typeof pr.pot === 'string' && !!ITEM[pr.pot]?.pot && Array.isArray(pr.layers) ? g.prep : null;
    for (const k of ['items', 'seeds', 'tasks', 'flags', 'gifts'] as const) if (!obj(g[k])) (g as unknown as Raw)[k] = {};
    // Mengen sind immer Zahlen. Anderes stammt aus einer kaputten oder fremden Datei.
    for (const k of ['items', 'seeds', 'gifts'] as const) for (const [id, n] of Object.entries(g[k])) if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) delete (g[k] as Record<string, unknown>)[id];
    return g;
  } catch { return null; }
}
/** Nimmt den ersten lesbaren Stand: Hauptdatei, danach die Backups. */
export function loadBest(texts: (string | null | undefined)[], now: number, seed: number): { game: Game; from: number } {
  for (let i = 0; i < texts.length; i++) { const t = texts[i]; const g = t ? parse(t, now) : null; if (g) return { game: g, from: i }; }
  return { game: newGame(now, seed), from: -1 };
}
