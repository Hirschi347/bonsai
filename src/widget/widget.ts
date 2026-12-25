import './widget.css';
import { WATER } from '../config/balance';
import { forecastWater } from '../sim/care';
import { advance } from '../sim/game';
import { loadBest } from '../sim/save';
import { fmtSpan } from '../sim/time';
import type { Game, Tree } from '../sim/types';
import { CHANNEL, isApp } from '../platform';
import { Buf } from '../render/pixel';
import { drawPot, drawPotDeco, potRim, potSize, soilStep } from '../render/pot';
import { seedSign } from '../render/rooms';
import { drawTree, geometry } from '../render/tree';
import { needs } from '../ui/panels';
import { iconUrl } from '../ui/icons';
import { seasonOf } from '../sim/time';
import { BASE, H, W, backdrop, badge, drift, front } from './scene';

/** Das Widget rechnet nur mit und schreibt nie. Gegossen wird im Hauptprozess des Spiels. */
const b = new Buf(W, H), cv = document.querySelector<HTMLCanvasElement>('#c')!, ctx = cv.getContext('2d')!, $ = (s: string) => document.querySelector<HTMLElement>(s)!;
cv.width = W; cv.height = H;
let g: Game | null = null, raw = '', send: (cmd: 'water' | 'open', tree: number) => void = () => {}, move: ((dx: number, dy: number, end: boolean) => void) | null = null;
export function choose(q: Game): Tree | null {
  const live = q.trees.filter((t) => !t.dead); const fixed = live.find((t) => t.id === q.settings.widgetTree); if (fixed) return fixed;
  return live.sort((x, y) => (needs(q, y) ? 1 : 0) - (needs(q, x) ? 1 : 0) || forecastWater(x, q.tick) - forecastWater(y, q.tick))[0] ?? null;
}
async function load(): Promise<void> {
  let t: (string | null)[]; if (isApp) { const { invoke } = await import('@tauri-apps/api/core'); t = await invoke<(string | null)[]>('load_state'); } else t = [localStorage.getItem(CHANNEL)];
  if (t[0] && t[0] === raw) return; raw = t[0] ?? ''; frameKey = ''; g = loadBest(t, Date.now(), 1).game;
}
const icons = new Map<string, HTMLImageElement>();
/** Eine kurze Windbewegung, vor und zurück abgespielt. So muss der Baum nur neu gezeichnet werden, wenn sich etwas ändert. */
const FRAMES = 8; let frames: (Buf | undefined)[] = [], frameKey = '', beat = 0;
let back: Buf | null = null, backKey = '';
function draw(): void {
  if (!g) return; advance(g, Date.now()); const t = choose(g), now = new Date(), hour = now.getHours() + now.getMinutes() / 60, season = seasonOf(g.tick), btn = $('#water') as HTMLButtonElement;
  const bk = `${season}|${Math.floor(hour * 4)}`; if (bk !== backKey || !back) { backKey = bk; back = backdrop(season, hour); front(back); }
  b.data.set(back.data); drift(b, season, hour, g.settings.calm ? 5 : beat); if (g.settings.calm) beat = 0; else beat++;
  const show = () => ctx.putImageData(new ImageData(new Uint8ClampedArray(b.data.buffer as ArrayBuffer), W, H), 0, 0);
  if (!t) { const ps = potSize('anzucht', 0.7); drawPot(b, 55, BASE - ps.h - potRim(ps.w), 'anzucht', 0.7, {}); show(); cv.title = 'Klick öffnet das Spiel'; $('#name').textContent = 'Noch kein Baum'; $('#next').textContent = 'Klick öffnet das Spiel'; $('.bar').hidden = true; btn.hidden = true; return; }
  const key = `${t.id}|${g.tick}|${raw.length}|${soilStep(t.water)}|${t.segs.length}|${t.deko.length}|${t.rot}|${t.pot}`; if (key !== frameKey) { frameKey = key; frames = []; }
  const c = g.settings.calm ? 0 : beat % (2 * FRAMES - 2), f = c < FRAMES ? c : 2 * FRAMES - 2 - c;
  let img = frames[f];
  if (!img) {
    img = frames[f] = new Buf(W, H);
    const geo = geometry(t), need = geo.height + 14, k = Math.min(0.8, 58 / Math.max(need, 40), 50 / Math.max(30, ...[...geo.pos.values()].map((n) => Math.abs(n.x) + 9))), ps = potSize(t.pot, k), low = Math.max(0, -geo.minY * k - ps.h), top = BASE - ps.h - potRim(ps.w) - Math.round(low);
    drawPot(img, 55, top, t.pot, k, { water: t.water, oldMoss: t.oldMoss, seed: t.seed }); drawPotDeco(img, 55, top, t.pot, k, t.deko); if (t.segs.length) drawTree(img, t, 55, top, { scale: k, tick: g.tick, wind: 0.7, time: f * 0.5 }); else seedSign(img, 55, top, k, t.species);
  }
  b.blit(img, 0, 0); const n = needs(g, t); if (n) badge(b); show();
  if (n) { let im = icons.get(n.icon); if (!im) { im = new Image(); im.src = iconUrl(n.icon); icons.set(n.icon, im); } if (im.complete && im.width) { const q = Math.min(1, 14 / Math.max(im.width, im.height)), w = Math.round(im.width * q), h = Math.round(im.height * q); ctx.imageSmoothingEnabled = false; ctx.drawImage(im, 95 - (w >> 1), 13 - (h >> 1), w, h); } }
  cv.title = n ? n.text : 'Klick öffnet das Spiel, Ziehen verschiebt'; const thirsty = !g.vacation && t.water < WATER.low;
  $('#name').textContent = t.name; $('.bar').hidden = false; $('#fill').style.width = `${Math.round(t.water)}%`; $('#fill').classList.toggle('durst', thirsty);
  $('#next').textContent = g.vacation ? 'Der Gärtner gießt' : thirsty ? 'Hat Durst' : `Gießen in ${fmtSpan(forecastWater(t, g.tick))}`;
  btn.hidden = t.water >= WATER.overflow - 3; btn.classList.toggle('jetzt', thirsty); btn.disabled = false; btn.onclick = () => { send('water', t.id); btn.disabled = true; };
}
/** Ziehen verschiebt das Fenster, ein kurzer Klick öffnet das Spiel. */
let start: { x: number; y: number; moved: boolean } | null = null;
cv.onpointerdown = (e) => { start = { x: e.screenX, y: e.screenY, moved: false }; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = (e) => { if (!start) return; const dx = e.screenX - start.x, dy = e.screenY - start.y; if (!start.moved && Math.hypot(dx, dy) < 5) return; start.moved = true; move?.(dx, dy, false); };
cv.onpointerup = (e) => { if (!start) return; if (start.moved) move?.(e.screenX - start.x, e.screenY - start.y, true); else send('open', g ? (choose(g)?.id ?? 0) : 0); start = null; };
async function boot(): Promise<void> {
  if (isApp) {
    const { invoke } = await import('@tauri-apps/api/core'), { listen } = await import('@tauri-apps/api/event');
    send = (cmd, tree) => { void invoke('widget_command', { cmd, tree }); };
    const mode = await invoke<string>('widget_mode');
    if (mode === 'selbst') move = (_x, _y, end) => { void invoke('drag_widget', { end }); };
    else if (mode === 'layer') move = (dx, dy, end) => { void invoke('move_widget', { dx: Math.round(dx), dy: Math.round(dy), end }); };
    else { const { getCurrentWindow } = await import('@tauri-apps/api/window'); let going = false; move = (_x, _y, end) => { if (end) going = false; else if (!going) { going = true; start = null; void getCurrentWindow().startDragging().finally(() => { going = false; }); } }; }
    await listen('state-changed', () => { void load().then(draw); });
  } else { const ch = new BroadcastChannel(CHANNEL); send = (cmd, tree) => ch.postMessage({ cmd, tree }); addEventListener('storage', () => { void load().then(draw); }); }
  await load(); draw(); setInterval(draw, 500);
}
void boot();
