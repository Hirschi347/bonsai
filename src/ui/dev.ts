/** Tempo-Regler für die Entwicklung. Gibt es nur im Browser mit ?dev=1 und in der Entwickler-Version. In der normalen Fassung fällt diese Datei ganz weg. */
import { ITEM, ITEMS, levelXp, SPECIES, SPECIES_IDS, STYLES, type SpeciesId } from '../config/balance';
import * as A from '../sim/actions';
import * as Shop from '../sim/laden';
import { locFit, waterLoss } from '../sim/care';
import { scoreForm } from '../sim/form';
import { makeTree, step } from '../sim/game';
import { tend } from '../sim/gardener';
import { nextMove, perform } from '../sim/meister';
import { levelOf } from '../sim/progress';
import { days, fmtDur, SEASON_NAMES, seasonLeft, seasonOf, yearPos } from '../sim/time';
import { PHASE_NAMES, type Game, type RoomDeco, type Tree } from '../sim/types';
import type { Room } from '../render/rooms';
import type { Sound, SoundName } from '../audio/sound';
import { PIECES, type PieceId } from '../audio/musik';
import PROBEN from '../audio/proben.json';
export interface Geo { id: number; g: number; t: number; w: boolean; x: number; y: number; x0: number; y0: number; x1: number; y1: number; back: boolean; pick: number | undefined; branch: number | undefined; wire: number | undefined }
export interface DevApi {
  get: () => Game; set: (g: Game) => void; skip: (days: number, quiet?: boolean) => void; warp: (ms: number) => void; beat: () => void; now: () => number; go: (r: Room, id?: number | null) => void; hour: (h: number | null) => void; refresh: () => void; cur: () => Tree | undefined; fresh: () => void; modal: (html: string, cls?: string) => HTMLElement; snd: Sound;
  stats: () => { fps: number; ms: number; max: number };
  ui: () => { room: Room; cur: number | null; hand: string | null; tilt: number; flow: boolean; W: number; H: number; bend: { d: number; want: number } | null }; spots: () => { id: string; x: number; y: number }[]; at: (x: number, y: number) => { x: number; y: number }; deco: () => (RoomDeco & { p: { x: number; y: number } })[]; geo: (id: number) => Geo[]; aim: (tree: number, seg: number, kind: 'schnitt' | 'ast' | 'draht') => { x: number; y: number } | null;
}
const SPEEDS: [string, number][] = [['Pause', 0], ['1×', 1], ['60×', 60], ['1.000×', 1000], ['10.000×', 10000], ['1 Tag/s', 86400]];
const n2 = (v: number) => v.toFixed(2).replace('.', ',');
export function devtools(d: DevApi): void {
  const css = document.createElement('style'); css.textContent = `#tempo{position:fixed;left:12px;bottom:12px;z-index:30;width:300px;max-height:calc(100vh - 90px);overflow:auto;background:#fffdf4;border:2px solid #2a3b5c;padding:8px 10px;font-size:13px;line-height:1.4}#tempo button{padding:1px 7px;font-size:13px;margin:1px}#tempo summary{cursor:pointer;font-weight:700}#tempo table{width:100%;border-collapse:collapse}#tempo td{padding:0 4px;border-bottom:1px solid #e6dcc0;user-select:text}#tempo td:last-child{text-align:right}#tempo select{font-size:13px;padding:1px;width:auto;max-width:170px}#tempo:not([open]){width:auto}#tempo[open]{left:140px}#ts{pointer-events:none}.klang{columns:3;column-gap:14px}.klang button{display:block;width:100%;margin:0 0 4px;text-align:left}`; document.head.append(css);
  const e = document.createElement('details'); e.id = 'tempo'; e.className = 'dev'; e.innerHTML = `<summary>Tempo-Regler <span id="ts"></span></summary><div id="tb">${SPEEDS.map(([l, v]) => `<button data-v="${v}">${l}</button>`).join('')}</div>
  <div><button data-j="h">+1 Stunde</button><button data-j="d">+1 Tag</button><button data-j="s">+1 Jahreszeit</button><button data-j="p">bis zur nächsten Phase</button></div><label><input type="checkbox" id="tc"> beim Vorspulen pflegen</label>
  <div><button data-g="mon">+100 Mon</button><button data-g="xp">+1 Stufe</button><select id="ti">${SPECIES_IDS.map((s) => `<option value="samen_${s}">Samen ${SPECIES[s].name}</option>`).join('')}${ITEMS.map((i) => `<option value="${i.id}">${i.name}</option>`).join('')}</select><button data-g="item">geben</button><button data-g="alles">alles je 5</button></div>
  <table id="tw"></table><div><button data-g="klang">Klänge anhören</button><button data-g="reset">Test-Spielstand zurücksetzen</button></div><small>Eigener Test-Spielstand. Der echte bleibt unberührt.</small>`; document.body.append(e);
  let speed = 1, last = performance.now(), cared = d.get().tick; const q = <T extends HTMLElement>(s: string) => e.querySelector<T>(s)!, care = () => q<HTMLInputElement>('#tc').checked;
  const look = () => { if (care() && d.get().tick - cared >= 12) { cared = d.get().tick; for (const t of d.get().trees) tend(d.get(), t); } };
  const jump = (n: number) => { const step = care() ? 0.25 : n; for (let left = n; left > 0; left -= step) { d.skip(Math.min(step, left), true); look(); } };
  const show = () => {
    const g = d.get(), t = d.cur(); const head = `${SPEEDS.find((s) => s[1] === speed)![0]}, Tag ${Math.floor(days(g.tick)) + 1}, ${SEASON_NAMES[seasonOf(g.tick)]}`; if (q('#ts').textContent !== head) q('#ts').textContent = head; e.querySelectorAll<HTMLElement>('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === speed))); if (!e.open) return;
    const z = d.stats(), rows: [string, string][] = [['Bilder pro Sekunde', `${z.fps} (in Ruhe etwa 10)`], ['Rechenzeit pro Bild', `${n2(z.ms)} ms, höchstens ${n2(z.max)}`], ['Spielzeit', `${Math.floor(days(g.tick))} Tage ${(g.tick % 48) / 2} h`], ['Uhr', new Date(d.now()).toLocaleString('de-DE')], ['Jahreszeit', `${SEASON_NAMES[seasonOf(g.tick)]}, noch ${fmtDur(seasonLeft(g.tick))}`], ['Jahr', n2(days(g.tick) / 14 - yearPos(g.tick)) + ' + ' + n2(yearPos(g.tick))], ['Stufe, Erfahrung, Mon', `${levelOf(g.xp)}, ${g.xp}, ${g.mon}`]];
    if (t) { const f = scoreForm(t); rows.push(['Baum', `${t.name} (${SPECIES[t.species].name})`], ['Phase, Reifetage', `${PHASE_NAMES[t.phase]}, ${n2(t.ripe)}`], ['Wasser', `${n2(t.water)}, −${n2(waterLoss(t, g.tick) * 48)}/Tag`], ['Dünger', n2(t.fert)], ['Stress', n2(t.stress)], ['Gesundheit', n2(t.health)], ['Wurzelschaden, nass', `${n2(t.rootDamage)}, ${t.wetTicks / 2} h`], ['trocken', `${t.dryTicks / 2} h`], ['Standort', `${t.loc}, passt ${n2(locFit(t, t.loc, seasonOf(g.tick)).fit)}`], ['Teile, Drähte, Triebe', `${t.segs.length}, ${t.segs.filter((s) => s.w).length}, ${t.segs.filter((s) => s.shoot).length}`], ['Blüten', `${f.blooms} (${t.style ? STYLES[t.style].name : 'frei'}, nah an ${f.nearest ?? 'nichts'})`], ['Gute Tage', String(t.goodDays)]); for (const [k, v] of Object.entries(f.parts)) rows.push([`Form: ${k}`, n2(v)]); }
    q('#tw').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  };
  const LEN: Record<string, () => void> = { h: () => jump(1 / 24), d: () => jump(1), s: () => jump(3.5), p: () => { const t = d.cur(); if (!t) return; const p = t.phase; for (let i = 0; i < 900 && !t.dead; i++) { jump(0.25); if (d.cur()!.phase > p) break; } } };
  e.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; const g = d.get(); if (b.dataset.v !== undefined) { speed = Number(b.dataset.v); last = performance.now(); } if (b.dataset.j) { LEN[b.dataset.j]!(); d.beat(); }
    switch (b.dataset.g) {
      case 'mon': g.mon += 100; break; case 'xp': g.xp = levelXp(levelOf(g.xp) + 1); break; case 'alles': for (const i of ITEMS) g.items[i.id] = Math.max(5, g.items[i.id] ?? 0); break;
      case 'item': { const id = q<HTMLSelectElement>('#ti').value; if (id.startsWith('samen_')) { const s = id.slice(6) as SpeciesId; g.seeds[s] = (g.seeds[s] ?? 0) + 1; } else g.items[id] = (g.items[id] ?? 0) + (ITEM[id]!.pack ?? 1); break; }
      case 'klang': sounds(d); break; case 'reset': d.fresh(); break;
    }
    d.refresh(); show();
  });
  // Bei 1× läuft die echte Uhr, sonst wird die Zeit dazwischen geschoben.
  setInterval(() => { const t = performance.now(), dt = t - last; last = t; if (speed !== 1) { d.warp(dt * (speed - 1)); if (speed) { d.beat(); look(); } } show(); }, 100);
  Object.assign(window, { bonsai: { ...d, A, Shop, tend, nextMove, perform, makeTree, step, speed: (v: number) => { speed = v; last = performance.now(); } } }); show();
}
/** Eine Seite, auf der man jedes Geräusch und beide Musikstücke anhören kann. */
function sounds(d: DevApi): void {
  const EV: SoundName[] = ['schere', 'holz', 'tuer', 'erde', 'knack', 'bruch', 'gut', 'draht', 'papier', 'muenze', 'tropfen', 'finger_trocken', 'finger_feucht', 'finger_nass', 'glocke', 'bambus', 'wasser'];
  const m = d.modal(`<h2>Klänge</h2><p id="kl">Klick auf einen Klang.</p><h3>Musik</h3><div class="wrap">${Object.values(PIECES).map((p) => `<button data-m="${p.id}">${p.name} (${Math.floor(p.length / 60)}:${String(Math.round(p.length % 60)).padStart(2, '0')})</button>`).join('')}<button data-m="">Stopp</button></div><h3>Gießen</h3><div class="wrap"><button data-p="0">auf trockener Erde</button><button data-p="1">auf nasser Erde</button><button data-p="">Stopp mit Tropfen</button></div><h3>So klingt es im Spiel</h3><div class="wrap">${EV.map((n) => `<button data-e="${n}">${n}</button>`).join('')}</div><h3>Einzelne Aufnahmen</h3><div class="klang">${Object.keys(PROBEN).map((f) => `<button data-f="${f}">${f}</button>`).join('')}</div>`);
  m.querySelector('.paper')!.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; d.snd.start(); if (b.dataset.m !== undefined) d.snd.playMusic((b.dataset.m || null) as PieceId | null); if (b.dataset.p !== undefined) d.snd.pouring(b.dataset.p !== '', false, Number(b.dataset.p)); if (b.dataset.e) d.snd.play(b.dataset.e as SoundName); if (b.dataset.f) d.snd.file(b.dataset.f);
    m.querySelector('#kl')!.textContent = `Zuletzt: ${b.textContent}. ${d.snd.ready} von ${Object.keys(PROBEN).length} Aufnahmen geladen, Ton ist ${d.snd.state.ctx === 'running' ? 'an' : 'aus'}.`;
  });
}
