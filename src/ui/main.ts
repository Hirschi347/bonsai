import './style.css';
import sealed from '../content/brief.enc?raw';
import { WILLKOMMEN } from '../content/willkommen';
import { merchantSays } from '../content/haendler';
import { ITEM, SPECIES, STRESS, TICK_MS, WATER, WIRE, type Loc, type SpeciesId, type StyleId } from '../config/balance';
import * as A from '../sim/actions';
import { LOC_NAMES, say } from '../sim/care';
import { backToStore, moveDeko, placePot, placeRoom } from '../sim/deko';
import { styleGuide } from '../sim/form';
import { advance, newGame } from '../sim/game';
import * as Shop from '../sim/laden';
import { checkTasks } from '../sim/progress';
import { loadBest, parse, serialize } from '../sim/save';
import { days, seasonOf } from '../sim/time';
import type { DecoZone, Game, RoomDeco, Tree } from '../sim/types';
import { DEV_ON, getPlatform, type Platform } from '../platform';
import { Sound } from '../audio/sound';
import { bigScale, decoArea, decoFrom, decoPos, drawWare, hitDeco, houseSpots, lagerSpots, merchantAt, render, setFuss, setRand, shopLeft, shopSpots, toko, treeBase, weather, WORK, workCount, workSpots, type Cat, type Room, type Spot } from '../render/rooms';
import { drawDeko } from '../render/deko';
import { Buf, hex } from '../render/pixel';
import { drawAfterDrip, drawDrain, drawPour } from '../render/pour';
import { drawPot, drawPotDeco, potDecoAt, potRim, potSize } from '../render/pot';
import { fromSnap } from '../render/snap';
import { drawCan, drawHand } from '../render/tools';
import { drawTree, geometry, pickSeg } from '../render/tree';
import { flip, nextId } from './buchansicht';
import { $, btn, delegate, esc } from './dom';
import { toolIcon, icon, iconUrl } from './icons';
import { decoPanel, expoPanel, housePanel, lookModal, needs, shopPanel, storePanel, tasksModal, topBar, treePanel, workPanel } from './panels';
import { openRepot } from './repot';
import { applyPrep, counts, isPot, isSeed, isSoil, isWire, seedOf, wareName, wareText, why } from './werk';

let plat!: Platform, g!: Game, offset = 0, room: Room = 'haus', cur: number | null = null, usePaste = true, storePick: string | null = null, storeCat: Cat = 'pflege', shopCat: Cat = 'samen', bendMode: 'biegen' | 'drehen' = 'biegen';
let W = 480, H = 270, scale = 3, dirty = false, lastSave = 0, visible = true, lastPanel = '', hourFix: number | null = null;
/** Was gerade in der Hand ist: Werkzeug, Material, Topf, Samen oder ein Deko-Teil. */
let hand: string | null = null, page = 0, decoOn = false, decoSel: number | null = null, decoFlip = false, decoDrag: { n: number; dx: number; dy: number } | null = null;
let mouse = { x: 0, y: 0, cx: 0, cy: 0, down: false, in: false }, press: { x: number; y: number; id: string | null } | null = null, hot: Set<number> | null = null, pick: number | null = null, spot: Spot | null = null;
let bendTree: Tree | null = null, drag: { id: number; a0: number; x0: number; want: number; d: number; sign: number; mode: 'biegen' | 'drehen'; zone: A.Tension } | null = null;
const pour = { tilt: 0, flow: false, end: -9, drain: 0, x: 0, y: 0, key: false }; let wipe = 0, felt: { at: number } | null = null, fall: { kind: string; at: number } | null = null, react = -99, modalOpen = false, lastFull = 0;
let undo: { until: number; state: string } | null = null;
const snd = new Sound(), cv = $<HTMLCanvasElement>('#game'), ctx = cv.getContext('2d')!;
const now = () => Date.now() + offset, tree = () => g.trees.find((t) => t.id === cur), hour = () => { if (hourFix !== null) return hourFix; const d = new Date(now()); return d.getHours() + d.getMinutes() / 60; }, sec = () => performance.now() / 1000;

/* ---------- Speichern ---------- */
let saving: Promise<void> = Promise.resolve();
function save(): Promise<void> { dirty = false; lastSave = performance.now(); const text = serialize(g); saving = saving.catch(() => undefined).then(() => plat.save(text)).catch((e: unknown) => { console.error(e); toast('Speichern hat nicht geklappt. Bitte exportiere deinen Stand in den Einstellungen.'); }); return saving; }
const touch = () => { dirty = true; refresh(true); };
/** Nach jeder anderen Handlung ist der letzte Schnitt endgültig. Sonst nähme Rückgängig auch Einkäufe zurück. */
const noUndo = () => { if (!undo) return; undo = null; document.querySelector('#toasts [data-do="undo"]')?.closest('.toast')?.remove(); };

/* ---------- Meldungen ---------- */
function toast(text: string, o: { ms?: number; act?: string; label?: string } = {}): HTMLElement {
  const e = document.createElement('div'); e.className = 'toast paper'; e.innerHTML = `<span style="flex:1">${esc(text)}</span>${o.act ? btn(o.act, o.label ?? 'OK') : ''}`; $('#toasts').append(e); while ($('#toasts').children.length > 3) $('#toasts').firstElementChild!.remove(); setTimeout(() => e.remove(), o.ms ?? 5500); return e;
}
const result = (r: A.Result) => { if (r.ok) noUndo(); if (r.msg) toast(r.msg); touch(); return r.ok; };
function modal(html: string, cls = ''): HTMLElement { const m = $('#modal'); m.innerHTML = `<div class="paper ${cls}"><button class="close" data-do="close" aria-label="Schließen">${icon('zu', 16)}</button>${html}</div>`; m.classList.add('on'); modalOpen = true; tip(''); snd.play('papier'); (m.querySelector<HTMLElement>('button.main:not(:disabled)') ?? m.querySelector<HTMLElement>('.close'))?.focus({ preventScroll: true }); return m; }
let onClose: (() => void) | null = null;
function closeModal(): void { $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; modalOpen = false; const f = onClose; onClose = null; f?.(); refresh(true); }

/* ---------- Einführung und Hinweise ---------- */
const HINTS: { id: string; when: () => boolean; text: string; page?: string; /** Um diesen Baum geht es */ who?: (t: Tree) => boolean }[] = [
  { id: 'keim', when: () => g.trees.some((t) => t.phase === 1 && !t.dead), text: 'Es keimt. Jetzt braucht der Keimling nur Wasser und Licht. Du kannst das Spiel ruhig schließen, die Zeit läuft weiter.', page: 'zeit' },
  { id: 'jung', when: () => g.trees.some((t) => t.phase === 2 && !t.dead), text: 'Eine Jungpflanze verträgt nun Dünger. Außerdem lässt sich ihr Stamm jetzt sanft drahten.', page: 'duengen' },
  { id: 'nass', when: () => g.trees.some((t) => t.wetTicks > 24 && !t.dead), text: 'Die Erde bleibt sehr nass. Lass sie erst abtrocknen, dann bekommen die Wurzeln wieder Luft.', page: 'giessen', who: (t) => t.wetTicks > 24 && !t.dead },
  { id: 'gestalten', when: () => g.trees.some((t) => t.phase === 3 && !t.dead), text: 'Jetzt beginnt die Gestaltung. In der Werkstatt kannst du schneiden, drahten und einen Stil wählen.', page: 'schneiden' },
  { id: 'wild', when: () => g.trees.some((t) => !t.dead && t.segs.filter((s) => s.shoot).length > 5), text: 'Ein paar lange Triebe wachsen aus der Form. Kürze sie mit der Schere, dann wird das Laub dichter.', page: 'schneiden', who: (t) => !t.dead && t.segs.filter((s) => s.shoot).length > 5 },
  { id: 'draht', when: () => g.trees.some((t) => t.segs.some((s) => s.w && s.w.set >= 1)), text: 'Der gedrahtete Ast hält seine Form. Nimm den Draht in den nächsten Tagen ab, bevor er einwächst.', page: 'drahten', who: (t) => t.segs.some((s) => s.w && s.w.set >= 1) },
  { id: 'umtopfen', when: () => g.trees.some((t) => needs(g, t)?.icon === 'umtopfen'), text: 'Es ist eine gute Zeit zum Umtopfen. Frische Erde gibt ihm neue Kraft.', page: 'umtopfen', who: (t) => needs(g, t)?.icon === 'umtopfen' },
  { id: 'herbst', when: () => seasonOf(g.tick) === 'herbst' && g.trees.some((t) => t.phase >= 2 && !SPECIES[t.species].evergreen), text: 'Im Herbst färbt sich das Laub und fällt. Das ist normal, im Frühling treibt er neu aus.', page: 'standort' },
  { id: 'kalt', when: () => Object.keys(g.seeds).some((s) => SPECIES[s as SpeciesId].cold && g.seeds[s as SpeciesId]), text: 'Dieser Samen braucht erst Kälte. Nimm ihn in der Werkstatt aus dem Regal und leg ihn in die Kältekiste.', page: 'kaelte' },
  { id: 'krank', when: () => g.trees.some((t) => t.critical && !t.dead), text: 'Einem deiner Bäume geht es nicht gut. Mit einer Rettungspflege kann er sich erholen.', page: 'rettung', who: (t) => t.critical && !t.dead },
  { id: 'reif', when: () => g.trees.some((t) => t.phase === 4 && !t.dead), text: 'Ein Baum ist reif. Stell ihn in die Tokonoma, dann kommen Besucher.', page: 'ausstellung', who: (t) => t.phase === 4 && !t.dead },
];
const anySeed = () => Object.values(g.seeds).some((n) => (n ?? 0) > 0);
function hint(): void {
  const e = $('#hint'); let h = '';
  if (g.intro === 1) h = !anySeed() && !g.prep?.seed ? (room === 'laden' ? 'Herr Tanuma schenkt dir einen Samen Ficus und einen Samen Ulme. Klick im Regal darauf.' : 'Geh in den Laden. Dort warten zwei geschenkte Samen auf dich.')
    : room !== 'werkstatt' ? (room === 'laden' && (Shop.giftLeft(g, 'ficus') || Shop.giftLeft(g, 'ulme')) ? 'Der zweite Samen gehört auch dir. Danach geht es in die Werkstatt.' : 'Geh in die Werkstatt und bereite einen Topf vor.') : ['Nimm rechts im Regal einen Topf und klick damit auf den Tisch.', 'Nimm das Netz und leg es in den Topf.', 'Nimm einen Sack Erde und klick in den Topf. Misch, wie es die Art mag.', 'Nimm den Samen und leg ihn in den Topf.', 'Noch eine Schaufel Erde über den Samen.', 'Nimm links die Kanne, halte sie über den Topf und drück die Maustaste, bis unten Wasser herausläuft.'][['topf', 'netz', 'erde', 'samen', 'decken', 'fertig'].indexOf(A.prepStep(g))]!;
  else if (g.intro === 2) h = tree() ? 'Nimm die Kanne, halte sie über den Topf und drück die Maustaste, bis unten Wasser herausläuft.' : 'Klick im Haus auf deinen Topf und gieß ihn.';
  else if (g.intro === 3) h = tree() ? (room === 'werkstatt' ? 'Mach nun die Fingerprobe: Leg die Kanne zurück (Esc) und klick mit der leeren Hand auf die Erde.' : 'Mach nun die Fingerprobe: Nimm links den Finger und klick auf die Erde.') : 'Klick auf deinen Topf für die Fingerprobe.';
  else if (g.intro === 4) h = 'Das war schon alles. In etwa einem Tag keimt der Samen. Alles Weitere erfährst du, wenn es so weit ist.';
  else if (g.intro >= 5) { const x = HINTS.find((q) => !g.seen.includes(q.id) && q.when()); if (x) { const w = x.who && g.trees.length > 1 ? g.trees.find(x.who) : undefined; h = `${w ? `<b>${esc(w.name.replace(/\|/g, ' '))}.</b> ` : ''}${x.text}|${x.id}|${x.page ?? ''}`; } }
  const [text, id, pg] = h.split('|'), html = text && !modalOpen && !decoOn ? `<p>${text}</p>${id ? `<div class="wrap">${btn(`seen:${id}`, 'Verstanden')}${pg ? btn(`page:${pg}`, 'Im Buch nachlesen') : ''}</div>` : g.intro === 4 ? btn('introdone', 'Schön', { main: true }) : ''}` : '';
  setHtml(e, html); e.classList.toggle('on', !!html); $('#toasts').classList.toggle('mitte', room === 'werkstatt' && !tree()); $('#toasts').style.top = html ? `${e.offsetTop + e.offsetHeight + 8}px` : '';
}
/** Der persönliche Brief ist verschlüsselt. Ohne passenden Code steht hier ein Willkommensgruß. */
let brief = WILLKOMMEN;
function letter(): void { modal(`${esc(brief.trim())}\n\n${btn('close', 'Danke', { main: true })}`, 'letter'); if (g.intro === 0) onClose = () => { g.intro = 1; touch(); goTo('haus'); }; }

/* ---------- Räume ---------- */
const NAV: [Room, string, string][] = [['haus', 'Haus', 'haus'], ['werkstatt', 'Werkstatt', 'werkstatt'], ['ausstellung', 'Tokonoma', 'ausstellung'], ['lager', 'Lager', 'lager'], ['laden', 'Laden', 'laden']];
let doorTimer = 0;
function goTo(r: Room, id: number | null = null, then?: () => void): void {
  const set = () => { if (r !== room || id !== cur) noUndo(); room = r; cur = id; letGo(); decoOn = false; decoSel = null; bubble(''); drag = null; bendTree = null; spann(null); lastPanel = ''; $('#panel').scrollTop = 0; music(); then?.(); if (r === 'laden' && (!g.merchant.last || days(g.tick - g.merchant.tick) >= 0.25)) talk(); refresh(true); };
  // Wer es sich unterwegs anders überlegt, landet dort, wo er zuletzt hingeklickt hat.
  clearTimeout(doorTimer); const open = () => $('#doors').classList.remove('zu');
  if (r === room && id === cur) { open(); return set(); }
  if (g.settings.calm || (r === 'baum' && room === 'haus')) { open(); snd.play('holz'); return set(); }
  snd.play('tuer'); $('#doors').classList.add('zu'); doorTimer = window.setTimeout(() => { set(); doorTimer = window.setTimeout(open, 60); }, 250);
}
const music = () => snd.playMusic(room === 'laden' ? 'laden' : room === 'ausstellung' ? 'tokonoma' : null);
/** Werkzeuge in der Baum-Ansicht. In der Werkstatt stehen sie im Regal. */
const TOOLS: [string, string, (t: Tree) => boolean][] = [['kanne', 'Gießen', () => true], ['finger', 'Fingerprobe', () => true], ['duenger', 'Düngen', (t) => t.phase >= 2], ['tuch', 'Abwischen', (t) => !!t.pest], ['spray', 'Seife', (t) => !!t.pest && !!g.items.spray]];
function options(): string {
  if (decoOn || !hand) return ''; const t = tree(), back = btn('back', 'Zurücklegen'), n = counts(hand) ? ` (${workCount(g, hand)})` : '', w = (x: string) => `<div class="wrap"><b>${wareName(hand!)}${n}</b><small>${x}</small>${back}</div>`;
  if (hand === 'kanne') return w('Über den Topf halten und die Maustaste drücken.'); if (hand === 'finger') return w('Klick auf die Erde.'); if (hand === 'tuch') return w('Mit gedrückter Maustaste über das Laub fahren.');
  if (hand === 'schere' || hand === 'zange') return `<div class="wrap"><b>${wareName(hand)}</b><small>Rot wird, was wegfällt.</small>${btn('paste1', `Wundpaste ${usePaste ? 'an' : 'aus'} (${g.items.paste ?? 0})`, { pressed: usePaste })}${back}</div>`;
  if (isWire(hand)) return `<div class="wrap"><b>${wareName(hand)}${n}</b>${btn('mode:biegen', 'Hoch und runter biegen', { pressed: bendMode === 'biegen' })}${btn('mode:drehen', 'Zur Seite drehen', { pressed: bendMode === 'drehen' })}${back}</div>`;
  if (hand === 'drahtschere') return w('Klick auf einen Ast mit Draht.'); if (hand === 'jinzange') return w('Klick auf den Ast, der zu Totholz werden soll. Das bleibt so.');
  return w(isSeed(hand) && SPECIES[seedOf(hand)].cold && hand.startsWith('samen_') ? 'Leg ihn in die Kältekiste.' : t ? 'Klick auf den Baum.' : isPot(hand) ? 'Klick auf den Tisch.' : 'Klick auf den Topf.');
}
const setHtml = (e: HTMLElement, html: string) => { if (e.dataset.h !== html) { e.dataset.h = html; e.innerHTML = html; } };
function refresh(force = false): void {
  if (!g) return; const p = $('#panel'); let t = tree(); if (room === 'baum' && !t) room = 'haus'; if (!t) cur = null; t = tree();
  document.documentElement.style.setProperty('--fs', String(g.settings.fontScale));
  setHtml($('#top'), topBar(g)); fitTop();
  setHtml($('#nav'), NAV.map(([r, n, i]) => btn(`go:${r}`, `${icon(i, 32)}<span>${n}</span>`, { cur: room === r || (room === 'baum' && r === 'haus') })).join(''));
  setHtml($('#tools'), t && !t.dead && room === 'baum' && !decoOn ? TOOLS.filter((x) => x[2](t)).map(([id, n]) => btn(`hand:${id}`, `${toolIcon(id)}${n}`, { pressed: hand === id })).join('') : '');
  setHtml($('#opts'), options()); hint();
  const html = decoOn ? decoPanel(g, room, t, hand, decoSel) : room === 'haus' ? housePanel(g) : t && (room === 'baum' || room === 'werkstatt') ? (room === 'werkstatt' ? `<p>${btn('werkauswahl', 'Neuen Topf vorbereiten')}</p>` : '') + treePanel(g, t, room) : room === 'werkstatt' ? workPanel(g, hand) : room === 'ausstellung' ? expoPanel(g) : room === 'lager' ? storePanel(g, storeCat, storePick) : shopPanel(g, shopCat);
  const f = document.activeElement; if (html !== lastPanel && performance.now() - panelPress > 600 && (force || !(f && p.contains(f) && /INPUT|SELECT/.test(f.tagName)))) { const y = p.scrollTop, n = $<HTMLInputElement>('#sowname')?.value || sowName, fd = f && p.contains(f) ? (f as HTMLElement).dataset.do : undefined; lastPanel = html; p.innerHTML = html; p.scrollTop = y; if (n && $('#sowname')) $<HTMLInputElement>('#sowname').value = n; if (fd) [...p.querySelectorAll<HTMLElement>('[data-do]')].find((q) => q.dataset.do === fd)?.focus({ preventScroll: true }); }
}

/** Solange eine Taste im Feld gedrückt ist, bleibt es stehen. Sonst verschwände der Knopf unter der Maus, und der Klick ginge verloren. */
let panelPress = -1e9, sowName = '';
$('#panel').addEventListener('pointerdown', () => { panelPress = performance.now(); }, true);
// Mit dem Klick ist das Drücken vorbei, das Feld darf sofort neu gezeichnet werden.
$('#panel').addEventListener('click', () => { panelPress = -1e9; }, true);
addEventListener('pointerup', () => { if (panelPress > 0) setTimeout(() => { panelPress = -1e9; if (g) refresh(true); }, 0); });

/* ---------- In die Hand nehmen und zurücklegen ---------- */
function letGo(): void { if (pour.flow) stopPour(); hand = null; hot = null; pick = null; felt = null; tip(''); }
function take(id: string): void { letGo(); hand = id; decoSel = null; decoFlip = false; snd.play(id === 'finger' ? 'papier' : isSoil(id) ? 'erde' : 'holz'); refresh(true); }
function putBack(): void { if (!hand) return; letGo(); snd.play('holz'); refresh(true); }
function talk(): void { const l = merchantSays(g, hour(), Math.random); react = sec(); bubble(l.text); snd.play('papier'); if (l.id === 'x_hilfe') { const r = Shop.help(g); if (r.ok) toast(r.msg, { ms: 9000 }); } dirty = true; refresh(); }
let bubbleT = 0;
function bubble(text: string): void { const e = $('#bubble'); clearTimeout(bubbleT); e.classList.toggle('on', !!text); if (!text) return; e.textContent = text; const m = merchantAt(W, H), f = innerWidth / W, x = Math.max(12, Math.min((m.x + 8) * f, (shopLeft(W) - 6) * f - e.offsetWidth)); e.style.left = `${x}px`; e.style.setProperty('--spitze', `${Math.max(14, (m.x + 8) * f + 34 - x)}px`); e.style.top = `${(m.y - 46) * f}px`; bubbleT = window.setTimeout(() => e.classList.remove('on'), 5000 + text.length * 70); }

/* ---------- Aktionen aus HTML ---------- */
function act(a: string, x: string): void {
  snd.start(); const t = tree(), S = g.settings;
  switch (a) {
    case 'close': closeModal(); break;
    case 'go': if (modalOpen) closeModal(); goTo(x as Room, x === 'werkstatt' && (room === 'baum' && t && !t.dead) ? t.id : null); break;
    case 'tree': if (modalOpen) closeModal(); goTo('baum', Number(x)); break;
    case 'work': goTo('werkstatt', Number(x)); break; case 'werk': goTo('werkstatt', cur); break; case 'ansehen': goTo('baum', cur); break; case 'werkauswahl': case 'sowroom': goTo('werkstatt'); break;
    case 'hand': if (hand === x) putBack(); else take(x); break; case 'back': putBack(); break;
    case 'prepempty': if (result(A.prepEmpty(g))) snd.play('erde'); break; case 'prepundo': if (result(A.prepUndo(g))) snd.play('erde'); break;
    case 'umtopfen': if (t) repotNow(t, null); break;
    case 'mode': bendMode = x as 'biegen'; refresh(true); break; case 'paste1': usePaste = !usePaste; refresh(true); break;
    case 'rot': if (t) { t.rot = (t.rot + Number(x) * (Math.PI / 8)) % (Math.PI * 2); snd.play('holz'); touch(); } break;
    case 'undo': if (undo && performance.now() <= undo.until) { const u = JSON.parse(undo.state) as { id: number; tree: Tree; rest: Partial<Game> }, i = g.trees.findIndex((q) => q.id === u.id); if (i >= 0) g.trees[i] = u.tree; Object.assign(g, u.rest); undo = null; snip.at = -1e9; hot = null; $('#toasts').innerHTML = ''; toast('Der Schnitt ist zurückgenommen.'); touch(); } break;
    case 'rescue': if (t) result(A.rescue(g, t)); break; case 'loc': if (t) { result(A.moveTo(g, t, x as Exclude<Loc, 'tokonoma'>)); snd.play('holz'); } break;
    case 'expo': if (t) { if (t.loc === 'tokonoma') { A.unexhibit(g, t.id); toast(`${t.name} steht wieder am alten Platz: ${LOC_NAMES[t.loc]}.`); touch(); } else { const free = [0, 1, 2].find((i) => g.exhibit.slots[i] === null && A.slotOpen(g, i)) ?? 0; if (result(A.exhibit(g, t, free))) goTo('ausstellung'); } } break;
    case 'farewell': modal(`<h2>Abschied</h2><p>Möchtest du ${esc(t?.name ?? '')} unter dem alten Ahorn im Garten beisetzen? Sein Tagebuch geht dann mit ihm. Schale und Schmuck kommen zurück ins Lager.</p><div class="wrap">${btn('farewell2', 'Ja, im Garten')}${btn('close', 'Ich behalte ihn', { main: true })}</div>`); break;
    case 'farewell2': if (t?.dead) { letGo(); if (t.pot !== 'becher') g.items[t.pot] = (g.items[t.pot] ?? 0) + 1; for (const d of [...t.deko]) backToStore(g, d.n, t); A.unexhibit(g, t.id); g.trees = g.trees.filter((q) => q !== t); cur = null; room = 'haus'; closeModal(); touch(); } break;
    case 'diary': if (t) diary(t); break;
    case 'schmuck': letGo(); decoOn = !decoOn; decoSel = null; snd.play('holz'); refresh(true); break;
    case 'decoflip': { const d = selDeco(); if (hand) decoFlip = !decoFlip; else if (d) { d.flip = !d.flip; snd.play('holz'); touch(); } break; }
    case 'decoback': if (decoSel !== null) { const id = backToStore(g, decoSel, room === 'baum' ? t : undefined); decoSel = null; if (id) toast(`${ITEM[id]!.name} liegt wieder im Lager.`); snd.play('holz'); touch(); } break;
    case 'place': { const z = ITEM[x]!.zone; if (z === 'baum') { const q = g.trees.find((k) => !k.dead); if (!q) { toast('Dafür brauchst du erst einen Baum.'); break; } goTo('baum', q.id, () => { decoOn = true; hand = x; }); } else goTo(z === 'toko' ? 'ausstellung' : 'haus', null, () => { decoOn = true; hand = x; }); break; }
    case 'vacation': if (g.vacation) { g.vacation = false; toast('Willkommen zurück. Der Gärtner sagt, alle waren brav.'); touch(); } else modal(`<h2>Urlaub</h2><p>Ein Gärtner aus der Nachbarschaft schaut nach deinen Bäumen. Er hält das Wasser stabil. Das Wachstum macht so lange Pause.</p>${btn('vac2', 'Gärtner bitten', { main: true })}`); break;
    case 'vac2': g.vacation = true; closeModal(); toast('Der Gärtner passt auf. Gute Reise!'); touch(); break;
    case 'lcat': storeCat = x as Cat; storePick = null; snd.play('holz'); refresh(true); break; case 'lpick': storePick = x; refresh(true); break; case 'scat': shopCat = x as Cat; snd.play('holz'); refresh(true); break;
    case 'look': modal(lookModal(g, x), 'look'); break;
    case 'buy': case 'seed': { const r = a === 'buy' ? Shop.buy(g, x) : Shop.buySeed(g, x as SpeciesId); if (r.ok) { snd.play('muenze'); react = sec(); } if (modalOpen) closeModal(); result(r); void save(); break; }
    case 'help': if (result(Shop.help(g))) react = sec(); break;
    case 'tasks': modal(tasksModal(g)); break; case 'book': book('inhalt'); break; case 'turn': book(nextId(Number(x))); break;
    case 'page': { const h = HINTS.find((q) => q.page === x && !g.seen.includes(q.id) && q.when()); if (h && !modalOpen) { g.seen.push(h.id); dirty = true; } book(x); break; }
    case 'seen': g.seen.push(x); touch(); break; case 'introdone': g.intro = 5; touch(); break;
    case 'settings': settings(); break; case 'letter': letter(); break;
    case 'export': void save().then(() => plat.exportFile(`bonsai-${new Date().toISOString().slice(0, 10)}.json`, serialize(g))).then((m) => toast(m, { ms: 9000 })).catch((e: unknown) => toast(String(e))); break;
    case 'import': $<HTMLInputElement>('#impfile').click(); break;
    case 'reset': modal(`<h2>Ganz neu anfangen?</h2><p>Alle Bäume und Einträge verschwinden. Exportiere vorher deinen Stand, wenn du ihn behalten willst.</p><div class="wrap">${btn('reset2', 'Ja, neu anfangen')}${btn('close', 'Nein, zurück', { main: true })}</div>`); break;
    case 'reset2': fresh(S); break;
    case 'widgetreset': void plat.widgetReset(); toast('Das Widget steht wieder oben rechts.'); break;
  }
}
function fresh(S = g.settings): void { noUndo(); letGo(); g = newGame(now(), Math.floor(Math.random() * 2 ** 31)); g.settings = S; if (modalOpen) closeModal(); void save(); goTo('haus'); letter(); }
function book(id: string): void { const m = $('#modal'), box = m.querySelector<HTMLElement>('.bookbox'); if (!box) { modal('', 'bookbox'); flip(m.querySelector<HTMLElement>('.bookbox')!, id, true); } else { flip(box, id, g.settings.calm); snd.play('papier'); } m.querySelector<HTMLElement>('[data-do="turn:1"]')?.focus({ preventScroll: true }); }
function settings(): void {
  const s = g.settings, chk = (id: string, l: string, v: boolean, off = false) => `<label class="row"><input type="checkbox" data-set="${id}"${v ? ' checked' : ''}${off ? ' disabled' : ''}> ${l}</label>`, vol = (id: string, on: string, l: string, v: number, o: boolean) => `${chk(on, l, o)}<input type="range" data-set="${id}" min="0" max="100" value="${Math.round(v * 100)}" aria-label="Lautstärke ${l}">`;
  modal(`<h2>Einstellungen</h2><div class="list set"><h3>Ton</h3><div class="vol">${vol('volMusic', 'music', 'Musik', s.volMusic, s.music)}${vol('volSound', 'sound', 'Geräusche', s.volSound, s.sound)}${vol('volAmbient', 'ambient', 'Umgebung', s.volAmbient, s.ambient)}</div><p class="dim">Musik spielt im Laden und in der Tokonoma. Sonst hörst du Wind, Vögel und Regen.</p>
  <h3>Anzeige</h3><label>Schriftgröße<input type="range" data-set="fontScale" min="85" max="140" step="5" value="${s.fontScale * 100}"></label>${chk('calm', 'Weniger Bewegung', s.calm)}
  <h3>Widget und Hinweise</h3>${plat.app ? '' : '<p class="dim">Widget, Autostart und Meldungen gibt es nur in der installierten App.</p>'}${chk('widget', 'Kleines Fenster auf dem Desktop zeigen', s.widget, !plat.app)}<label>Baum im Widget<select data-set="widgetTree"><option value="">Wer als Nächstes etwas braucht</option>${g.trees.filter((t) => !t.dead).map((t) => `<option value="${t.id}"${s.widgetTree === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>${chk('autostart', 'Beim Anmelden im Hintergrund starten', s.autostart, !plat.app)}${chk('notify', 'Höchstens einmal am Tag sanft ans Gießen erinnern', s.notify, !plat.app)}${plat.app ? btn('widgetreset', 'Widget-Position zurücksetzen') : ''}
  <h3>Spielstand</h3><div class="wrap">${btn('export', 'Exportieren')}${btn('import', 'Importieren')}${btn('letter', 'Brief lesen')}${btn('reset', 'Neu anfangen')}</div><input type="file" id="impfile" accept=".json,application/json" hidden></div>`);
}
/** Tagebuch mit Zeitraffer aus den gespeicherten Bildern. */
function diary(t: Tree): void {
  const m = modal(`<div class="row" style="align-items:flex-start;gap:20px;flex-wrap:wrap"><div><h2>Tagebuch: ${esc(t.name)}</h2><canvas class="px" id="lapse" width="170" height="160" style="width:340px"></canvas><p id="lt" class="dim"></p><input type="range" id="lr" min="0" max="${Math.max(0, t.snaps.length - 1)}" value="0" aria-label="Zeitpunkt"><p>${btn('', 'Abspielen', { main: true }).replace('data-do=""', 'id="lp"')}</p></div><div class="g" style="flex:1;min-width:250px;max-height:62vh;overflow:auto">${[...t.diary].reverse().map((d) => `<p><small>Tag ${Math.floor(days(d.tick - t.sown)) + 1}</small><br>${esc(d.text)}</p>`).join('')}</div></div>`);
  const c = m.querySelector<HTMLCanvasElement>('#lapse')!, r = m.querySelector<HTMLInputElement>('#lr')!, b = new Buf(170, 160); let timer = 0;
  const show = () => { const s = t.snaps[Number(r.value)]; b.clear(hex('#e8dcc0')); b.rect(0, 140, 170, 20, hex('#ae8860')); b.rect(0, 140, 170, 1, hex('#dfc49a')); if (s) { const f = fromSnap(t, s), k = Math.min(1, 104 / (geometry(f).height + 14)), ps = potSize(s.pot, k), top = 150 - ps.h - potRim(ps.w) - (geometry(f).minY < -20 ? 30 : 0); drawPot(b, 85, top, s.pot, k, { seed: t.seed }); drawTree(b, f, 85, top, { scale: k, tick: s.tick, wind: 0, time: 0 }); } $('#lt').textContent = s ? `Tag ${Math.floor(days(s.tick - t.sown)) + 1}, ${{ fruehling: 'Frühling', sommer: 'Sommer', herbst: 'Herbst', winter: 'Winter' }[seasonOf(s.tick)]}` : 'Das erste Bild entsteht, sobald er keimt.'; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(b.data.buffer as ArrayBuffer), 170, 160), 0, 0); };
  r.oninput = show; const play = () => { clearInterval(timer); r.value = '0'; show(); timer = window.setInterval(() => { if (!c.isConnected || Number(r.value) >= t.snaps.length - 1) { clearInterval(timer); return; } r.value = String(Number(r.value) + 1); show(); }, 260); };
  $('#lp').onclick = play; r.value = r.max; show();
}
function repotNow(t: Tree, pot: string | null): void { const no = why(g, t, pot ?? 'anzucht'); if (no && t.phase < 2) { toast(no); return; } letGo(); modalOpen = true; tip(''); openRepot(g, t, $('#modal'), snd, pot, (m) => { modalOpen = false; if (m) { toast(m); snd.play('gut'); void save(); } touch(); }); }

/* ---------- Lage im Bild ---------- */
const base = (t: Tree) => { const k = bigScale(H, t); return { k, ...treeBase(W, H, room, t, k) }; };
const rel = (t: Tree) => { const q = base(t); return { x: mouse.x - q.cx, y: q.cy - mouse.y, k: q.k, cx: q.cx, cy: q.cy }; };
const potOf = (t: Tree) => { const q = base(t), ps = potSize(t.pot, q.k); return { ...q, w: ps.w, h: ps.h }; };
const overSoil = (t: Tree) => { const q = potOf(t); return Math.abs(mouse.x - q.cx) < q.w / 2 + 4 && mouse.y > q.cy - 14 && mouse.y < q.cy + q.h * 0.6; };
/** Gießen geht in der ganzen Säule über dem Topf, nicht nur knapp über der Erde. */
const overPour = (t: Tree) => { const q = potOf(t); return mouse.in && Math.abs(mouse.x - q.cx) <= q.w / 2 + 14 && mouse.y < q.cy + q.h; };
/** Mitte der Werkstatt zwischen den Regalen: der Baum oder der Topf auf dem Tisch. */
const overTable = () => { const l = WORK.left, r = WORK.right(W); return mouse.in && mouse.x > l.x + l.w + 6 && mouse.x < r.x - 6 && mouse.y > 24 && mouse.y < H - 34; };
const work = () => (room === 'werkstatt' ? { page, hot: spot?.id ?? null, hand, fall: fall ? { kind: fall.kind, t: sec() - fall.at } : null, prep: g.prep } : null);
function hitSpot(l: Spot[], pad = 14): Spot | null { return [...l].reverse().find((s) => Math.abs(mouse.x - s.x) <= Math.max(pad, s.w / 2) && mouse.y <= s.y + (pad < 14 ? 4 : 12) && mouse.y >= s.y - s.h) ?? null; }
const zonesOf = (r: Room): DecoZone[] => (r === 'haus' ? ['garten', 'haus'] : r === 'ausstellung' ? ['toko'] : []);
const selDeco = () => (decoSel === null ? undefined : room === 'baum' ? tree()?.deko.find((d) => d.n === decoSel) : g.deko.find((d) => d.n === decoSel));
function hitPotDeco(t: Tree): number | null { const q = potOf(t); let best: number | null = null; for (const d of [...t.deko].sort((a, b) => a.y - b.y)) { const p = potDecoAt(q.cx, q.cy, t.pot, q.k, d), [w, h] = ITEM[d.id]!.size!, k = Math.min(1, q.k); if (Math.abs(mouse.x - p.x) <= (w * k) / 2 + 1 && mouse.y <= p.y + 2 && mouse.y >= p.y - h * k - 1) best = d.n; } return best; }
const potSpot = (t: Tree) => { const q = potOf(t), ry = potRim(q.w); return { x: (mouse.x - q.cx) / (q.w * 0.4), y: (mouse.y - q.cy - 1) / Math.max(1, ry - 1) }; };
/** Der Platz in den Räumen, der zur Maus gehört. Außerhalb der Zone gibt es keinen. */
function roomSpot(id: string, px: number, py: number): { zone: DecoZone; x: number; y: number } | null { const z = ITEM[id]!.zone as DecoZone, it = ITEM[id]!, a = decoArea(z, id, W, H), wide = 26; if (px < a.x0 - wide || px > a.x1 + wide) return null; return { zone: z, ...decoFrom(z, id, px, it.mount === 'boden' ? py : py, W, H) }; }

function tip(html: string): void {
  const e = $('#tip'); if (!html) { e.style.display = 'none'; return; } e.innerHTML = html; e.style.display = 'block'; const w = e.offsetWidth, hh = e.offsetHeight, wood = hand && ['schere', 'zange', 'jinzange', 'draht1', 'draht2', 'draht3'].includes(hand) && !spot;
  // Beim Schneiden und Drahten steht der Text seitlich, damit der gemeinte Trieb frei bleibt.
  const x = hand === 'kanne' && !spot && tree() ? ((potOf(tree()!).cx - potOf(tree()!).w / 2) * innerWidth) / W - w - 26 : wood ? (mouse.cx > innerWidth * 0.38 ? mouse.cx - w - 60 : mouse.cx + 60) : mouse.cx + 20, y = wood ? mouse.cy - hh - 40 : mouse.cy - hh - 14; e.style.left = Math.max(8, Math.min(innerWidth - w - 10, x)) + 'px'; e.style.top = Math.max(60, Math.min(innerHeight - hh - 10, y)) + 'px';
}
/** Spannung beim Biegen: grün, gelb, rot und dazu in Worten, direkt am Ast. */
function spann(v: { st: number; x: number; y: number } | null): void {
  const e = $('#spann'); if (!v) { e.style.display = 'none'; return; } const z = A.tension(v.st), T = { gut: ['Alles gut', 'Das Holz gibt gut nach.'], warnung: ['Es knackt!', 'Zu stark gebogen, etwas zurückbiegen.'], gefahr: ['Kurz vor dem Bruch!', 'Nicht weiter. Bieg ihn zurück.'], bruch: ['Gebrochen', ''] }[z];
  e.className = `paper ${z}`; e.innerHTML = `<div class="sk"><i style="width:${WIRE.calm * 100}%;background:#6f9a48"></i><i style="width:${(WIRE.danger - WIRE.calm) * 100}%;background:#e0b03c"></i><i style="flex:1;background:#b8372c"></i><u style="left:${Math.min(100, v.st * 100)}%"></u></div><b>${T[0]}</b><br>${T[1]}`; e.dataset.zone = z;
  e.style.display = 'block'; const f = innerWidth / W; e.style.left = `${Math.max(8, Math.min(innerWidth - e.offsetWidth - 10, v.x * f - e.offsetWidth / 2))}px`; e.style.top = `${Math.max(60, v.y * f - e.offsetHeight - 46)}px`;
}
const BRANCH = (q: Tree['segs'][0]) => q.g <= 1 && !q.jin;
function hover(): void {
  const t = tree(); spot = null; let html = '', cursor = 'default'; hot = null; pick = null;
  if (!mouse.in || modalOpen) { tip(''); return; }
  if (decoOn) { const n = room === 'baum' ? (t ? hitPotDeco(t) : null) : hitDeco(g, zonesOf(room), mouse.x, mouse.y, W, H); cv.style.cursor = hand ? 'none' : n !== null ? 'grab' : 'default'; const d = n !== null && !hand ? (room === 'baum' ? t!.deko : g.deko).find((q) => q.n === n) : null; tip(d ? ITEM[d.id]!.name : ''); return; }
  if (room === 'haus') { spot = hitSpot(houseSpots(g, W, H)); if (spot) { cursor = 'pointer'; const q = g.trees.find((k) => k.id === spot!.tree)!, n = needs(g, q); html = `<b>${esc(q.name)}</b>${n ? `<small>${n.text}</small>` : ''}`; } }
  else if (room === 'lager') { spot = hitSpot(lagerSpots.spots, 10); if (spot) { cursor = 'pointer'; html = `<b>${wareName(spot.id)}</b><small>${wareText(g, spot.id)}</small>`; } }
  else if (room === 'laden') { const m = merchantAt(W, H); if (Math.abs(mouse.x - m.x) < 34 && mouse.y > m.y - 46 && mouse.y < m.y + 26) { spot = { id: 'tanuma', x: m.x, y: m.y, w: 60, h: 60, label: '' }; cursor = 'pointer'; html = 'Herr Tanuma'; } else { spot = hitSpot(shopSpots.spots, 10); if (spot) { cursor = 'pointer'; const s = isSeed(spot.id) ? seedOf(spot.id) : null; html = `<b>${wareName(spot.id)}</b><small>${s && Shop.giftLeft(g, s) ? 'Einer ist geschenkt' : `${s ? SPECIES[s].price : ITEM[spot.id]!.price} Mon, noch ${Shop.stockOf(g, spot.id)} da`}</small>`; } } }
  else if (room === 'ausstellung') { const q = toko(W, H).slots, i = q.findIndex((s, k) => g.exhibit.slots[k] && Math.abs(mouse.x - s.x) < 44 && mouse.y < s.y + 40 && mouse.y > s.y - 110); if (i >= 0) { const id = g.exhibit.slots[i]!; spot = { id: 'tree', tree: id, x: 0, y: 0, w: 0, h: 0, label: '' }; cursor = 'pointer'; html = esc(g.trees.find((k) => k.id === id)?.name ?? ''); } }
  else {
    if (room === 'werkstatt') { spot = hitSpot(workSpots(g, page, W), 9); if (spot) { cursor = 'pointer'; const n = workCount(g, spot.id); html = `<b>${wareName(spot.id)}${counts(spot.id) ? `, ${n}` : ''}</b><small>${wareText(g, spot.id)}${counts(spot.id) && !n ? (bound(tree(), spot.id) ? ' Zum Nachbiegen kannst du ihn nehmen.' : ' Gerade ist nichts davon da.') : ''}</small>`; if (hand && isSeed(hand) && spot.id === 'kiste') html = SPECIES[seedOf(hand)].cold ? '<b>Kältekiste</b><small>Klick legt den Samen hinein.</small>' : '<b>Kältekiste</b><small>Dieser Samen braucht keine Kälte.</small>'; } }
    if (!spot && t && hand && !drag) { const seg = woodTip(t); if (seg) html = seg; cursor = 'crosshair'; }
    const aim = room === 'werkstatt' ? overTable() : t ? Math.abs(rel(t).x) < 90 : false;
    if (!spot && hand && aim && !html) { const no = why(g, t, hand); if (no) html = `<small>${esc(no)}</small>`; }
    if (!spot && !hand && t && room === 'werkstatt' && overSoil(t)) { cursor = 'pointer'; html = '<small>Klick für die Fingerprobe</small>'; }
    if (!spot && hand === 'kanne' && t && mouse.down && !overPour(t) && !pour.key) html = '<small>Halte die Kanne über den Topf.</small>';
  }
  cv.style.cursor = hand === 'kanne' || hand === 'finger' ? (spot ? 'pointer' : 'none') : cursor; if (!felt && !(hand === 'kanne' && pour.flow)) tip(html);
}
/** Freundlicher Rat, wenn ein weiterer Eingriff zu viel wäre. */
const rest = (t: Tree, more: number) => (t.stress + more > STRESS.warn ? `<small class="red">${t.stress > STRESS.warn ? 'Er braucht gerade Ruhe. Warte lieber ein paar Tage.' : 'Danach braucht er ein paar Tage Ruhe.'}</small>` : '');
/** Vorschau am Holz für Schere, Draht und Jin-Zange. */
function woodTip(t: Tree): string {
  const r = rel(t); if (t.dead) return '';
  if (hand === 'schere' || hand === 'zange') { const s = pickSeg(t, r.x, r.y, r.k); if (!s) return ''; const p = A.planCut(g, t, s.id)!; hot = p.ids; pick = s.id; return `<b>${p.title}</b><small>${p.text}${p.allowed ? ` Stress +${Math.round(p.stress)}` : ''}</small>${p.allowed ? rest(t, p.stress) : ''}`; }
  if (isWire(hand!)) { const s = pickSeg(t, r.x, r.y, r.k, 10, BRANCH, true), n = Number(hand![5]); if (!s) return ''; hot = new Set(A.chain(t, s.id).map((q) => q.id)); const need = s.t <= WIRE.holds[1]! ? '1 mm' : s.t <= WIRE.holds[2]! ? '2 mm' : '4 mm', th = `Aststärke ${s.t.toFixed(1).replace('.', ',')}`; return s.w ? (s.w.set > 0.9 ? `<b>${th}</b><small>Der Ast ist schon fest. Der Draht darf ab.</small>` : `<b>${th}</b><small>Ziehen, um zu biegen</small>`) : s.t > WIRE.holds[3]! ? `<b>${th}</b><small>So dickes Holz lässt sich nicht mehr biegen.</small>` : s.t > WIRE.holds[n]! ? `<b>${th}</b><small>Dieser Draht ist zu dünn. Nimm ${need}.</small>` : `<b>${th}</b><small>Klick legt den Draht an. Stress +${STRESS.draht}</small>${rest(t, STRESS.draht)}`; }
  if (hand === 'drahtschere') { const s = pickSeg(t, r.x, r.y, r.k, 10, (q) => !!q.w); if (!s) return ''; hot = new Set(A.chain(t, s.id).map((q) => q.id)); return `<b>Draht abnehmen</b><small>Zu etwa ${Math.round(s.w!.set * 100)} Prozent fest</small>`; }
  if (hand === 'jinzange') { const s = pickSeg(t, r.x, r.y, r.k, 10, (q) => q.g === 1 && !q.jin); if (!s || t.phase < 3) return ''; hot = A.subtree(t, s.id); return '<b>Wird zu Jin</b><small>Das Laub fällt ab, der Ast bleibt für immer silbern.</small>'; }
  return '';
}
/** Liegt dieser Draht schon am Baum, darf man ihn auch bei leerem Vorrat in die Hand nehmen, um weiterzubiegen. */
const bound = (t: Tree | undefined, id: string) => isWire(id) && !!t && !t.dead && t.segs.some((s) => s.w?.g === Number(id[5]));
function setMouse(e: PointerEvent): void { const r = cv.getBoundingClientRect(); mouse = { ...mouse, cx: e.clientX, cy: e.clientY, x: Math.floor(((e.clientX - r.left) / r.width) * W), y: Math.floor(((e.clientY - r.top) / r.height) * H), in: e.target === cv || (mouse.down && document.elementFromPoint(e.clientX, e.clientY) === cv) }; }

/* ---------- Eingaben auf dem Bild ---------- */
/** Benutzt, was in der Hand ist, auf dem Baum oder Topf in der Mitte. */
function use(): void {
  const t = tree(); if (!hand || hand === 'kanne') { if (hand === 'kanne' && !t && room === 'werkstatt') startSown(); return; } const id = hand;
  if (!t) {
    if (room !== 'werkstatt') return; const r = applyPrep(g, id); if (!r.ok) { toast(r.msg); return; } snd.play(isSoil(id) ? 'erde' : id === 'netz' ? 'papier' : 'holz'); if (isSoil(id) || id === 'netz') fall = { kind: id, at: sec() };
    // Erde bleibt in der Hand, alles andere ist verbraucht oder steht auf dem Tisch.
    if (!isSoil(id) || workCount(g, id) < 1 || ['samen', 'fertig'].includes(A.prepStep(g))) letGo(); touch(); return;
  }
  if (id === 'finger') { if (overSoil(t)) probe(t); return; }
  const no = why(g, t, id);
  if (isPot(id)) { if (no) toast(no); else repotNow(t, id); return; }
  if (id === 'duenger') { if (result(A.fertilize(g, t))) snd.play('erde'); /* Eine Gabe reicht. So düngt kein zweiter Klick aus Versehen nach. */ letGo(); refresh(true); return; }
  if (no) { toast(no); return; }
  if (id === 'paste') { if (result(A.paste(g, t))) snd.play('erde'); letGo(); refresh(true); } else if (id === 'spray') { if (result(A.spray(g, t))) snd.play('gut'); letGo(); refresh(true); }
}
function probe(t: Tree): void { const f = A.feel(g, t); felt = { at: performance.now() }; tip(`<b>Die Erde ist ${f}.</b><small>${f === 'trocken' ? 'Jetzt ist ein guter Moment zum Gießen.' : f === 'nass' ? 'Lass die Kanne noch stehen.' : 'Das passt gerade gut.'}</small>`); snd.play(f === 'trocken' ? 'finger_trocken' : f === 'nass' ? 'finger_nass' : 'finger_feucht'); if (g.intro === 3) g.intro = 4; touch(); }
/** Alles ist im Topf: Mit dem ersten Guss wird daraus ein Baum. */
function startSown(): boolean { const no = why(g, undefined, 'kanne'); if (no) { toast(no); return false; } const n = $<HTMLInputElement>('#sowname')?.value ?? '', r = A.sow(g, n); if (!r.ok) { toast(r.msg); return false; } sowName = ''; cur = r.tree!.id; if (g.intro === 1) g.intro = 2; lastPanel = ''; touch(); return true; }
/** Ein Doppelklick an derselben Stelle ist ein Versehen und schneidet nur einmal. */
let snip = { at: -1e9, x: 0, y: 0 };
cv.addEventListener('pointerdown', (e) => {
  if (!g) return; if (e.button === 2) { putBack(); return; } if (e.button) return; snd.start(); setMouse(e); mouse.down = true; (document.activeElement as HTMLElement | null)?.blur?.(); hover(); const t = tree();
  if (decoOn) return decoDown(t);
  if (spot?.id === 'tanuma') { talk(); return; } if (spot?.tree) return goTo('baum', spot.tree);
  if (spot && room === 'lager') { storePick = spot.id; refresh(true); return; } if (spot && room === 'laden') { act('look', spot.id); return; }
  if (spot && room === 'werkstatt') {
    if (spot.id.startsWith('pots:')) { page += spot.id.endsWith('-1') ? -1 : 1; snd.play('holz'); return; }
    if (spot.id === 'kiste') { if (hand && isSeed(hand)) { if (result(A.toColdbox(g, seedOf(hand)))) snd.play('holz'); letGo(); refresh(true); } else toast(wareText(g, 'kiste')); return; }
    if (hand === spot.id) { putBack(); return; } if (workCount(g, spot.id) < 1 && !bound(t, spot.id)) { toast(why(g, t, spot.id) ?? ''); return; } take(spot.id); press = { x: mouse.x, y: mouse.y, id: spot.id }; return;
  }
  if (!t) { if (room === 'werkstatt' && hand && overTable()) use(); return; }
  if (!hand) { if (room === 'werkstatt' && overSoil(t)) probe(t); return; }
  if (t.dead) { toast(why(g, t, hand) ?? ''); return; }
  if (hand === 'schere' || hand === 'zange' || hand === 'jinzange') { const at = performance.now(), twice = at - snip.at < 450 && Math.hypot(mouse.x - snip.x, mouse.y - snip.y) < 4; snip = { at, x: mouse.x, y: mouse.y }; if (twice) return; }
  if (hand === 'schere' || hand === 'zange') { if (pick !== null) doCut(t, pick); else if (why(g, t, hand)) toast(why(g, t, hand)!); return; }
  if (isWire(hand)) {
    const r = rel(t), s = pickSeg(t, r.x, r.y, r.k, 10, BRANCH, true), n = Number(hand[5]) as 1 | 2 | 3; if (!s) { const no = why(g, t, hand); if (no && overTable()) toast(no); return; } if (!s.w) { if (result(A.wireOn(g, t, s.id, n))) snd.play('draht'); else return; }
    const can = A.bendable(t, s.id); if (!can.ok) { toast(can.msg); return; } const p = geometry(t).pos.get(s.id)!; drag = { id: s.id, a0: angle(t, p.x0, p.y0), x0: mouse.x, want: 0, d: 0, sign: Math.cos(p.yaw + t.rot) < 0 ? -1 : 1, mode: bendMode, zone: 'gut' }; tip(''); cv.setPointerCapture(e.pointerId); return;
  }
  if (hand === 'drahtschere') { const r = rel(t), s = pickSeg(t, r.x, r.y, r.k, 10, (q) => !!q.w); if (s) { if (result(A.wireOff(g, t, s.id))) snd.play('draht'); } else if (why(g, t, hand)) toast(why(g, t, hand)!); hot = null; return; }
  if (hand === 'jinzange') { const r = rel(t), s = pickSeg(t, r.x, r.y, r.k, 10, (q) => q.g === 1 && !q.jin); if (why(g, t, hand)) toast(why(g, t, hand)!); else if (s && result(A.jin(g, t, s.id))) snd.play('knack'); hot = null; return; }
  if (hand !== 'kanne' && hand !== 'tuch' && (room === 'werkstatt' ? overTable() : Math.abs(rel(t).x) < 90)) use(); else if (hand === 'tuch' && !t.pest) toast(why(g, t, 'tuch')!);
});
// Aus der Leiste lässt sich ein Werkzeug auch direkt auf den Baum ziehen.
let taken = false;
$('#tools').addEventListener('pointerdown', (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do^="hand:"]'); if (!el || e.button) return; snd.start(); const id = el.dataset.do!.slice(5); taken = hand !== id; if (taken) { take(id); mouse.down = true; press = { x: -99, y: -99, id }; } });
$('#tools').addEventListener('click', (e) => { if (taken && e.detail) { taken = false; e.stopImmediatePropagation(); } }, true);
function decoDown(t: Tree | undefined): void {
  if (hand) {
    let r: { n: number } | string; if (room === 'baum') { if (!t || !overSoil(t)) { toast('Klick auf die Erde in der Schale.'); return; } const p = potSpot(t); r = placePot(g, t, hand, p.x, p.y, decoFlip); } else { const q = roomSpot(hand, mouse.x, mouse.y); if (!q) { toast('Hier passt es nicht hin. Der gepunktete Rahmen zeigt dir, wo es geht.'); return; } r = placeRoom(g, hand, q.zone, q.x, q.y, decoFlip); }
    if (typeof r === 'string') { toast(r); return; } const id = hand; snd.play(ITEM[id]!.sound ?? 'holz'); if (!g.items[id]) letGo(); decoSel = r.n; touch(); return;
  }
  const n = room === 'baum' ? (t ? hitPotDeco(t) : null) : hitDeco(g, zonesOf(room), mouse.x, mouse.y, W, H); decoSel = n; const d = selDeco();
  if (d) { const p = 'zone' in d ? decoPos(d as RoomDeco, W, H) : potDecoAt(potOf(t!).cx, potOf(t!).cy, t!.pot, potOf(t!).k, d); decoDrag = { n: d.n, dx: p.x - mouse.x, dy: p.y - mouse.y }; if (ITEM[d.id]!.sound) snd.play(ITEM[d.id]!.sound!); } refresh(true);
}
const angle = (t: Tree, x0: number, y0: number) => { const r = rel(t); return Math.atan2(r.x / r.k - x0, r.y / r.k - y0); };
addEventListener('pointermove', (e) => {
  if (!g) return; const px = mouse.x, py = mouse.y, was = mouse.in; setMouse(e);
  // Sind zwei Tasten im Spiel, meldet der Browser das Loslassen der linken nur hier.
  if (mouse.down && e.pointerType === 'mouse' && !(e.buttons & 1)) release();
  if (!mouse.in && !mouse.down) { if (was) { spot = null; hot = null; if (!drag) tip(''); } return; } const t = tree();
  if (decoDrag) { const d = selDeco(); if (d && 'zone' in d) { const q = roomSpot(d.id, mouse.x + decoDrag.dx, mouse.y + decoDrag.dy); if (q) moveDeko(d, q.x, q.y); } else if (d && t) { mouse.x += decoDrag.dx; mouse.y += decoDrag.dy; const p = potSpot(t); mouse.x -= decoDrag.dx; mouse.y -= decoDrag.dy; moveDeko(d, p.x, p.y); } dirty = true; return; }
  if (drag && t) { if (drag.mode === 'drehen') drag.want = Math.max(-Math.PI, Math.min(Math.PI, (mouse.x - drag.x0) / 26)); else { const n = geometry(t).pos.get(drag.id)!; let d = angle(t, n.x0, n.y0) - drag.a0; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; drag.want = Math.max(-2, Math.min(2, d)) * drag.sign; } return; }
  if (hand === 'tuch' && mouse.down && t?.pest) { wipe += Math.hypot(mouse.x - px, mouse.y - py); if (wipe > 12) { const c = A.wipePest(t, wipe * 0.12); wipe = 0; if (c) { say(t, g.tick, 'Schädlinge abgewischt.'); toast('Alles sauber. Er kann wieder durchatmen.'); letGo(); snd.play('gut'); touch(); } } }
  hover();
});
function release(): void {
  if (!g) return; const t = tree(), was = press; mouse.down = false; pour.key = false; press = null; if (pour.flow) stopPour();
  if (decoDrag) { decoDrag = null; void save(); refresh(true); }
  if (was?.id && hand === was.id && was.id !== 'kanne' && was.id !== 'tuch' && mouse.in && Math.hypot(mouse.x - was.x, mouse.y - was.y) > 10 && !spot && (room === 'werkstatt' ? overTable() : true) && !['schere', 'zange', 'jinzange', 'drahtschere', 'draht1', 'draht2', 'draht3'].includes(was.id)) use();
  if (drag && t) { const d = drag; endDrag(); if (Math.abs(d.d) > 0.03) { snd.play('draht'); result(d.mode === 'drehen' ? A.bend(g, t, d.id, 0, d.d) : A.bend(g, t, d.id, d.d)); } }
}
const endDrag = () => { drag = null; bendTree = null; spann(null); tip(''); };
addEventListener('pointerup', (e) => { if (e.button === 0 || (mouse.down && !(e.buttons & 1))) release(); }); addEventListener('pointercancel', release); addEventListener('blur', release);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
function doCut(t: Tree, id: number): void {
  const { mon, xp, items, tasks, flags, news } = g, state = JSON.stringify({ id: t.id, tree: t, rest: { mon, xp, items, tasks, flags, news } }), r = A.cut(g, t, id, usePaste);
  if (r.ok) { snd.play('schere'); undo = { until: performance.now() + 10000, state }; $('#toasts').innerHTML = ''; toast(r.msg, { ms: 10000, act: 'undo', label: 'Rückgängig' }); touch(); hover(); } else toast(r.msg);
}
addEventListener('keydown', (e) => {
  if (!g) return; if (e.key === 'Escape') { if (!modalOpen && (e.target as HTMLElement).tagName === 'INPUT') { (e.target as HTMLElement).blur(); return; } if (modalOpen) $('#modal .close')?.click(); else if (drag) endDrag(); else if (hand) putBack(); else if (decoOn) act('schmuck', ''); else if (room === 'baum') goTo('haus'); return; }
  if (modalOpen && $('.buch') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { act('turn', e.key === 'ArrowRight' ? '1' : '-1'); return; }
  if (/INPUT|SELECT|BUTTON/.test((e.target as HTMLElement).tagName)) return; const n = Number(e.key); if (n >= 1 && n <= 5 && !modalOpen) goTo(NAV[n - 1]![0]); if (e.key === ' ' && hand === 'kanne' && !e.repeat) { pour.key = true; }
});
addEventListener('keyup', (e) => { if (e.key === ' ' && pour.key) release(); });
for (const id of ['#panel', '#top', '#nav', '#tools', '#opts', '#toasts', '#hint', '#modal']) delegate($(id), act);
document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement, t = tree(), s = g.settings; if (!el.id && !el.dataset.set && !el.dataset.slot) return;
  if (el.id === 'name' && t) { t.name = el.value.trim() || SPECIES[t.species].name; touch(); }
  if (el.id === 'style' && t) result(A.setStyle(g, t, (el.value || null) as StyleId | null));
  if (el.id === 'table') { g.exhibit.table = el.value || null; snd.play('holz'); touch(); }
  if (el.dataset.slot) { const i = Number(el.dataset.slot), id = Number(el.value), q = g.trees.find((k) => k.id === id); if (q) result(A.exhibit(g, q, i)); else { const old = g.exhibit.slots[i]; if (old) A.unexhibit(g, old); touch(); } snd.play('holz'); el.blur(); refresh(true); }
  if (el.id === 'impfile' && el.files?.[0]) void el.files[0].text().then((x) => { el.value = ''; const n = parse(x, now()); if (!n) { toast('Diese Datei konnte ich nicht lesen. Dein jetziger Stand bleibt, wie er ist.'); return; } noUndo(); letGo(); g = n; /* Die Sicherung geht dort weiter, wo sie aufgehört hat. Die Zeit dazwischen war niemand da. */ g.lastReal = now(); g.peak = 0; closeModal(); cur = null; room = 'haus'; void save(); applySettings(); refresh(true); toast('Der Spielstand ist geladen.'); });
  if (el.dataset.set) { const k = el.dataset.set; if (k === 'widgetTree') s.widgetTree = el.value ? Number(el.value) : null; else if (el.type === 'checkbox') (s as unknown as Record<string, boolean>)[k] = el.checked; if (k === 'widget') void save().then(() => plat.widget(s.widget)).catch((x) => toast(String(x))); if (k === 'autostart') void plat.autostart(s.autostart).catch((x) => toast(String(x))); applySettings(); touch(); }
});
document.addEventListener('input', (e) => { const el = e.target as HTMLInputElement, k = el.dataset.set; if (el.id === 'sowname') sowName = el.value; if (el.type === 'range' && (k === 'volMusic' || k === 'volSound' || k === 'volAmbient' || k === 'fontScale')) { g.settings[k] = Number(el.value) / 100; applySettings(); dirty = true; refresh(); } });
function applySettings(): void { const s = g.settings; Object.assign(snd, { volMusic: s.volMusic, volSound: s.volSound, volAmbient: s.volAmbient, music: s.music, sound: s.sound, ambientOn: s.ambient }); snd.setVolume(); }

/* ---------- Gießen und Biegen, Bild für Bild ---------- */
function stopPour(): void { noUndo(); pour.flow = false; pour.end = sec(); snd.pouring(false); const t = tree(); if (g.intro === 2 && t && t.water > 60) g.intro = 3; if (t) say2(t); void save(); refresh(true); }
/** Ein Guss gehört nur dann ins Tagebuch, wenn der Baum schon lange trocken war. */
const say2 = (t: Tree) => { if (t.dryTicks > 48) say(t, g.tick, 'Nach langer Trockenheit gründlich gegossen.'); };
function pourStep(dt: number): void {
  let t = tree(); const held = hand === 'kanne' && !modalOpen && !spot && (mouse.down || pour.key);
  if (held && !t && room === 'werkstatt' && g.prep && overTable() && A.prepStep(g) === 'fertig' && startSown()) t = tree();
  const want = held && !!t && !t.dead && (overPour(t) || pour.key);
  pour.tilt = Math.max(0, Math.min(1, pour.tilt + (want ? dt / 0.32 : -dt / 0.3)));
  if (want && t && pour.tilt > 0.85) {
    if (!pour.flow) pour.flow = true; const full = A.water(g, t, WATER.perSecond * dt).drained; dirty = true; pour.drain = full ? Math.min(1, pour.drain + dt * 2) : 0; snd.pouring(true, false, t.water / 80); const wv = document.querySelector('#wv'); if (wv) wv.textContent = String(Math.round(t.water)); const bar = document.querySelector<HTMLElement>('#wb i'); if (bar) bar.style.width = `${t.water}%`; if (sec() - lastFull > 0.4) { lastFull = sec(); refresh(); }
    tip(full ? '<b>Es läuft unten heraus.</b><small>Das reicht ihm.</small>' : '');
  } else { if (pour.flow) { stopPour(); tip(''); } pour.drain = Math.max(0, pour.drain - dt * 0.7); }
}
/** Der Ast folgt der Hand in ruhigem Tempo. In Gelb und Rot steigt die Spannung nur langsam, auch bei kurzen Ästen. So bleibt gut eine Sekunde Zeit zum Zurückbiegen. */
function bendStep(dt: number): void {
  const t = tree(); if (!drag || !t) return; const D = drag, at = (d: number) => (D.mode === 'drehen' ? A.strain(t, D.id, 0, d) : A.strain(t, D.id, d));
  // In kleinen Schritten, damit auch bei ruckelndem Bild kein Bereich übersprungen wird.
  for (let left = dt; left > 0;) { const way = D.want - D.d; if (Math.abs(way) < 0.001) break; const s0 = at(D.d), h = Math.sign(way) * Math.min(Math.abs(way), 0.03), more = at(D.d + h) - s0, slow = s0 >= WIRE.danger ? 0.16 : s0 >= WIRE.calm ? 0.3 : 0, cost = more > 0 && slow ? Math.max(more / slow, Math.abs(h) / 3.2) : Math.abs(h) / 3.2, part = Math.min(1, left / cost); D.d += h * part; left -= cost * part; if (part < 1) break; }
  const st = at(D.d), z = A.tension(st);
  if (z !== D.zone) { if ((z === 'warnung' && D.zone === 'gut') || z === 'gefahr') snd.play('knack'); D.zone = z; }
  if (z === 'bruch') { endDrag(); const r = A.snapBranch(g, t, D.id); snd.play('bruch'); result(r); return; }
  bendTree = { ...t, segs: structuredClone(t.segs) }; if (D.mode === 'drehen') A.applyBend(bendTree, D.id, 0, D.d); else A.applyBend(bendTree, D.id, D.d); hot = null; const q = base(t), n = geometry(bendTree).pos.get(D.id)!; spann({ st, x: q.cx + n.x * q.k, y: q.cy - n.y * q.k });
}

/* ---------- Schleife ---------- */
function resize(): void { const d = devicePixelRatio || 1, pw = innerWidth * d, ph = innerHeight * d; scale = Math.max(1, Math.floor(Math.min(pw / 420, ph / 236))); W = Math.ceil(pw / scale); H = Math.ceil(ph / scale); cv.width = W; cv.height = H; cv.style.width = (W * scale) / d + 'px'; cv.style.height = (H * scale) / d + 'px'; const feld = Math.max(300, (112 * scale) / d); setRand((feld * d) / scale); document.documentElement.style.setProperty('--pw', feld + 'px'); fitTop(); }
/** Passt die Kopfleiste nicht neben das Feld, lässt sie erst Beiwerk weg und wird dann kleiner. Zahnrad und Buch bleiben immer erreichbar. */
function fitTop(): void { const e = $('#top'); e.classList.remove('eng', 'enger'); const zu = () => e.offsetWidth > 0 && e.offsetLeft + e.offsetWidth > innerWidth - parseFloat(document.documentElement.style.getPropertyValue('--pw')) - 4; if (zu()) e.classList.add('eng'); if (zu()) e.classList.add('enger'); setFuss(((innerHeight - $('#nav').getBoundingClientRect().top) * (devicePixelRatio || 1)) / scale); }
let lastDraw = 0;
/** Nur für den Tempo-Regler: Zeitpunkt und Rechenzeit der letzten Bilder. */
const drawn: [number, number][] = [];
function frame(ms: number): void {
  requestAnimationFrame(frame); if (!visible) return; const s = ms / 1000, busy = drag || mouse.down || pour.tilt > 0 || pour.drain > 0 || s - pour.end < 1.3 || hand || decoDrag || felt || (fall && s - fall.at < 0.8) || s - react < 3; if (ms - lastDraw < (busy ? 10 : g.settings.calm ? 200 : 95)) return; const dt = Math.min(0.2, (ms - lastDraw) / 1000), began = __DEV_TOOLS__ ? performance.now() : 0; lastDraw = ms;
  pourStep(dt); bendStep(dt); if (felt && ms - felt.at > 2600) { felt = null; tip(''); hover(); }
  const t = tree(), shown = t && (room === 'baum' || room === 'werkstatt') ? (bendTree ?? t) : undefined, guide = shown?.style && room === 'werkstatt' ? styleGuide(shown.style, Math.max(50, geometry(shown).height), shown.seed & 1 ? 1 : -1) : null;
  const b = render(g, { room, w: W, h: H, hour: hour(), time: s, tree: shown, still: t, view: { hot, pick: hand === 'schere' || hand === 'zange' ? pick : null }, calm: g.settings.calm, hover: spot, guide, cat: room === 'laden' ? shopCat : storeCat, decoHot: decoOn ? decoSel : null, potHot: decoOn ? decoSel : null, react: s - react, work: work(), fx: (q) => overlay(q, t, s) });
  ctx.putImageData(new ImageData(new Uint8ClampedArray(b.data.buffer as ArrayBuffer), W, H), 0, 0);
  if (room === 'haus' && !decoOn) marks(s);
  if (__DEV_TOOLS__) { drawn.push([ms, performance.now() - began]); if (drawn.length > 120) drawn.shift(); }
}
/** Alles, was die Hand hält, dazu Wasser und Tropfen. */
function overlay(q: Buf, t: Tree | undefined, s: number): void {
  if (t && (room === 'baum' || room === 'werkstatt')) {
    const p = potOf(t); if (pour.drain > 0) drawDrain(q, p.cx, p.cy, t.pot, p.k, pour.drain, s);
    if (hand === 'kanne' && (mouse.in || pour.key || pour.tilt > 0)) { const over = overPour(t) || pour.key, x = pour.key && !mouse.in ? p.cx + p.w * 0.25 : mouse.x, y = over ? Math.min(mouse.y, p.cy - 24) : mouse.y; pour.x = x; pour.y = y; if (pour.flow) drawPour(q, x, y, p.cx, p.cy, p.w, 1, -1, s); else if (s - pour.end < 1.3) drawAfterDrip(q, x, y, p.cy, s - pour.end); if (!spot) drawCan(q, x, y, pour.tilt, true); }
  } else if (hand === 'kanne' && mouse.in && !spot) drawCan(q, mouse.x, mouse.y, 0, true);
  if (!mouse.in || !hand) { if (felt && t && mouse.in) drawHand(q, mouse.x, Math.min(mouse.y, potOf(t).cy + 2), press0(s)); return; }
  if (decoOn && room !== 'baum') places(q, hand);
  if (decoOn) { if (room === 'baum' && t) { const p = potOf(t), v = potSpot(t), ok = overSoil(t), c = (n: number) => Math.max(-1, Math.min(1, n)); if (ok) drawPotDeco(q, p.cx, p.cy, t.pot, p.k, [{ n: -1, id: hand, x: c(v.x), y: c(v.y), flip: decoFlip }], { hot: -1 }); else drawDeko(q, hand, mouse.x, mouse.y, { flip: decoFlip, ghost: true }); } else { const r = roomSpot(hand, mouse.x, mouse.y); if (r) { const v = decoPos({ ...r, id: hand }, W, H); drawDeko(q, hand, v.x, v.y, { flip: decoFlip, mark: true }); } else drawDeko(q, hand, mouse.x, mouse.y, { flip: decoFlip, ghost: true }); } return; }
  if (hand === 'finger') { if (!spot) drawHand(q, mouse.x, t && overSoil(t) ? Math.min(mouse.y, potOf(t).cy + 4) : mouse.y, press0(s)); } else if (hand !== 'kanne' && !drag) drawWare(q, hand, mouse.x + 17, mouse.y + 26);
}
/** Gepunktete Rahmen zeigen, wo das Teil in der Hand stehen oder hängen darf. */
function places(q: Buf, id: string): void { const it = ITEM[id]!, z = it.zone as DecoZone, a = decoArea(z, id, W, H), [w, h] = it.size!, up = it.mount === 'boden' ? 0 : h; for (const [y0, y1] of a.ys) { const l = Math.round(a.x0 - w / 2), r = Math.round(a.x1 + w / 2), t = y0 - 2, b = y1 + up + 2; for (let x = l; x <= r; x++) if (x % 6 < 3) { q.set(x, t, PALE); q.set(x, b, PALE); } for (let y = t; y <= b; y++) if (y % 6 < 3) { q.set(l, y, PALE); q.set(r, y, PALE); } } }
const PALE = hex('#fbf5e2');
const press0 = (s: number) => { const a = felt ? s - felt.at / 1000 : 9; return a < 0.5 ? Math.round(Math.sin((a / 0.5) * Math.PI) * 4) : 0; };
const imgs = new Map<string, HTMLImageElement>();
/** Kleine Symbole über Bäumen, die etwas brauchen. Sie liegen immer ganz oben, auch über Deko. */
function marks(time: number): void {
  for (const s of houseSpots(g, W, H)) { const t = g.trees.find((q) => q.id === s.tree)!, n = needs(g, t); if (!n) continue; let im = imgs.get(n.icon); if (!im) { im = new Image(); im.src = iconUrl(n.icon); imgs.set(n.icon, im); } if (!im.complete) continue; const y = Math.max(24, Math.round(s.y - 14 - geometry(t).height * 0.5 - 20 + (g.settings.calm ? 0 : Math.sin(time * 1.2 + t.id) * 1.4))), x = s.x - 10, k = Math.min(1, 16 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k); ctx.fillStyle = '#3a2823'; ctx.fillRect(x, y, 20, 20); ctx.fillRect(x + 8, y + 20, 4, 2); ctx.fillStyle = '#f1e7cd'; ctx.fillRect(x + 1, y + 1, 18, 18); ctx.imageSmoothingEnabled = false; ctx.drawImage(im, x + 10 - (w >> 1), y + 10 - (h >> 1), w, h); }
}
let idle = 0, toldGame: Game | null = null, told: Game['news'][number] | null = null;
/** Zeigt jede neue Nachricht genau einmal, egal ob sie von selbst oder durch eine Handlung entstand. */
function tell(): void {
  const l = g.news, last = l[l.length - 1] ?? null, old = told, same = g === toldGame; toldGame = g; told = last; if (!same || !last || last === old) return;
  const i = old ? l.findLastIndex((x) => x.tick === old.tick && x.text === old.text) : -1, fresh = i >= 0 || !old ? l.slice(i + 1) : l.filter((x) => x.tick > old.tick);
  fresh.slice(-3).forEach((x) => toast(x.text, { ms: 9000 })); if (fresh.some((x) => x.kind === 'gut')) snd.play('gut');
}
function second(force = false): void {
  // Im Hintergrund reicht ein Blick pro Minute.
  if (!visible && !force && ++idle % 60) return;
  if (advance(g, now())) { checkTasks(g); dirty = true; notifyMaybe(); }
  tell();
  refresh(); if (dirty && performance.now() - lastSave > 2000) void save();
  const we = weather(g.seed, g.tick), h = hour(), deco = room === 'haus' ? g.deko.filter((d) => d.zone !== 'toko').map((d) => ITEM[d.id]!.sound).filter((x) => x !== undefined) : []; snd.ambient({ outside: room === 'haus' ? 1 : room === 'baum' && tree()?.loc !== 'fenster' ? 1 : 0.3, rain: we.rain, summer: seasonOf(g.tick) === 'sommer', night: h > 20.5 || h < 5.5, winter: seasonOf(g.tick) === 'winter', deco });
}
function notifyMaybe(): void { const s = g.settings, day = new Date(now()).toDateString(); if (!plat.app || !s.notify || g.vacation || s.lastNotifyDay === day) return; const t = g.trees.find((q) => !q.dead && q.water < WATER.low); if (!t) return; s.lastNotifyDay = day; void plat.notify('Bonsai', `${t.name} freut sich über etwas Wasser.`).catch(() => undefined); }
async function boot(): Promise<void> {
  plat = await getPlatform(); brief = (await plat.letter(sealed.trim()).catch(() => null)) ?? WILLKOMMEN; let texts: (string | null)[] = []; try { texts = await plat.load(); } catch (e) { console.error(e); }
  const r = loadBest(texts, now(), Math.floor(Math.random() * 2 ** 31)); g = r.game; const before = g.tick; advance(g, now());
  if (r.from > 0) toast('Der letzte Stand war beschädigt. Ich habe ein Backup geladen.', { ms: 12000 }); else if (r.from < 0 && texts.some(Boolean)) toast('Der Spielstand war nicht lesbar. Es beginnt ein neues Spiel.', { ms: 12000 });
  resize(); addEventListener('resize', () => { if (mouse.down) release(); resize(); bubble(''); }); applySettings(); refresh(true); requestAnimationFrame(frame); setInterval(() => second(), 1000);
  // Den Ton vorbereiten, solange noch niemand klickt. Sonst stockt der erste Klick.
  setTimeout(() => { snd.prepare(); music(); }, 300);
  if (g.tick - before > 24) {
    const lost = g.trees.filter((t) => t.dead && t.diedAt > before), alive = g.trees.some((t) => !t.dead), w = g.trees.map((t) => ({ t, n: needs(g, t) })).filter((x) => x.n).sort((a, b) => a.t.health - b.t.health);
    const text = w.length ? `${w.length > 1 ? `${w.length} Bäume brauchen dich. Zuerst: ` : ''}${w[0]!.t.name} ${w[0]!.n!.text}.` : alive ? (lost.length ? '' : 'Allen Bäumen geht es gut.') : '';
    toast(`Schön, dass du da bist. ${text}`.trim(), { ms: 9000 });
    if (lost.length) toast(`Du warst lange weg. ${lost.map((t) => t.name).join(', ')}: Hier ist nur silbernes Totholz geblieben. Du kannst es als Erinnerung behalten.${alive ? '' : ' Und jeder darf neu anfangen.'}`, { ms: 15000 });
    for (const x of g.news.filter((q) => q.tick > before && q.kind !== 'info' && !g.trees.some((t) => t.dead && t.id === q.tree)).slice(-2)) toast(x.text, { ms: 12000 });
  }
  tell(); if (g.intro === 0) letter();
  await plat.onCommand((c) => { if (c.cmd === 'toggle') { g.settings.widget = !g.settings.widget; void save().then(() => plat.widget(g.settings.widget)); return; } const t = g.trees.find((q) => q.id === c.tree); if (!t) return; second(true); if (c.cmd === 'water') { A.waterFull(g, t); void save(); refresh(true); } else { if (modalOpen && $('#modal .close')) closeModal(); goTo('baum', t.id); } });
  await plat.onVisible((v) => { visible = v; void snd.pause(!v); if (!v) { release(); void save(); } else second(true); });
  addEventListener('beforeunload', () => { void save(); });
  if (plat.app && g.settings.widget) void plat.widget(true).catch(() => undefined);
  await save();
  if (__DEV_TOOLS__ && DEV_ON) { const { devtools } = await import('./dev'); devtools({ get: () => g, set: (n) => { g = n; }, skip: (d, quiet) => { offset += d * 48 * TICK_MS; if (quiet) { advance(g, now()); checkTasks(g); dirty = true; return; } second(true); refresh(true); }, warp: (ms) => { offset += ms; }, beat: () => second(true), now, go: goTo, hour: (h) => { hourFix = h; }, refresh: () => { lastPanel = ''; dirty = true; refresh(true); }, cur: () => tree() ?? g.trees[0], fresh: () => fresh(newGame(0, 1).settings), modal, snd,
    stats: () => { const l = drawn.filter((x) => x[0] > performance.now() - 1000); return { fps: l.length, ms: l.reduce((a, x) => a + x[1], 0) / Math.max(1, l.length), max: Math.max(0, ...l.map((x) => x[1])) }; },
    ui: () => ({ room, cur, hand, tilt: pour.tilt, flow: pour.flow, W, H, bend: drag ? { d: drag.d, want: drag.want } : null }),
    spots: () => { const r = cv.getBoundingClientRect(), f = r.width / W; return (room === 'werkstatt' ? workSpots(g, page, W) : room === 'laden' ? shopSpots.spots : room === 'lager' ? lagerSpots.spots : room === 'haus' ? houseSpots(g, W, H) : []).map((s) => ({ id: s.tree ? `tree:${s.tree}` : s.id, x: r.left + s.x * f, y: r.top + (s.y - Math.min(8, s.h / 2)) * f })); },
    at: (x, y) => { const r = cv.getBoundingClientRect(), f = r.width / W; return { x: r.left + x * f, y: r.top + y * f }; }, deco: () => g.deko.map((d) => ({ ...d, p: decoPos(d, W, H) })),
    // Sucht für die Tests einen Bildpunkt, an dem die Maus genau diesen Ast trifft.
    aim: (id, seg, kind) => { const t = g.trees.find((q) => q.id === id)!, q = base(t), r = cv.getBoundingClientRect(), f = r.width / W, n = geometry(t).pos.get(seg); if (!n) return null; const ok = kind === 'schnitt' ? undefined : kind === 'draht' ? (z: Tree['segs'][0]) => !!z.w : BRANCH, mx = Math.floor(q.cx + ((n.x + n.x0) / 2) * q.k), my = Math.floor(q.cy - ((n.y + n.y0) / 2) * q.k); let best: { x: number; y: number } | null = null, bd = 1e9; for (let j = -24; j <= 24; j++) for (let i = -24; i <= 24; i++) { const d = i * i + j * j, X = mx + i, Y = my + j; if (d < bd && Y > 60 && Y < H - 60 && pickSeg(t, X - q.cx, q.cy - Y, q.k, kind === 'schnitt' ? 9 : 10, ok, kind === 'ast')?.id === seg) { bd = d; best = { x: r.left + (X + 0.5) * f, y: r.top + (Y + 0.5) * f }; } } return best; },
    geo: (id) => { const t = g.trees.find((q) => q.id === id)!, q = base(t), r = cv.getBoundingClientRect(), f = r.width / W; return t.segs.map((s) => { const n = geometry(t).pos.get(s.id)!, sx = Math.floor(q.cx + ((n.x + n.x0) / 2) * q.k + 1e-6), sy = Math.floor(q.cy - ((n.y + n.y0) / 2) * q.k + 1e-6); return { id: s.id, g: s.g, t: s.t, w: !!s.w, x: r.left + (sx + 0.5) * f, y: r.top + (sy + 0.5) * f, x0: r.left + (q.cx + n.x0 * q.k) * f, y0: r.top + (q.cy - n.y0 * q.k) * f, x1: r.left + (q.cx + n.x * q.k) * f, y1: r.top + (q.cy - n.y * q.k) * f, back: Math.cos(n.yaw + t.rot) < 0, pick: pickSeg(t, sx - q.cx, q.cy - sy, q.k)?.id, branch: pickSeg(t, sx - q.cx, q.cy - sy, q.k, 10, BRANCH, true)?.id, wire: pickSeg(t, sx - q.cx, q.cy - sy, q.k, 10, (z) => !!z.w)?.id }; }).concat([{ id: -1, g: -1, t: 0, w: false, x: r.left + q.cx * f, y: r.top + (q.cy + 2) * f, x0: 0, y0: 0, x1: 0, y1: 0, back: false, pick: -1, branch: -1, wire: -1 }]); } }); }
}
void boot();
