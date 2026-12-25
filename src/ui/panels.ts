import { DAYS_PER_YEAR, FERT, GOOD_DAY, ITEM, ITEMS, levelXp, SPECIES, SPECIES_IDS, STYLE_IDS, STYLES, TICKS_PER_DAY, WATER, WIRE, type Loc } from '../config/balance';
import * as A from '../sim/actions';
import { dayRules, forecastWater, locFit, LOC_NAMES, potAge, repotDue } from '../sim/care';
import { scoreForm, type Form } from '../sim/form';
import { ZONE_MAX, POT_DECO_MAX } from '../sim/deko';
import { backIn, giftLeft, needsHelp, needsSoil, nextTurn, stockOf, turnOf } from '../sim/laden';
import { levelOf, livingTrees, slotsOf, TASKS } from '../sim/progress';
import { days, fmtDur, fmtSpan, SEASON_NAMES, seasonLeft, seasonOf, ticks, untilSeason } from '../sim/time';
import { PHASE_NAMES, type Game, type Tree } from '../sim/types';
import { btn, esc } from './dom';
import { icon } from './icons';
import { CATS, inCat, offersIn, ownedIn, type Cat, type Room } from '../render/rooms';
import { DEKO } from '../config/deko';
import { dryWord, isSeed, prepText, seedOf, STEPS, stepNo, wareName, wareText } from './werk';

const bar = (v: number, col: string, marks: number[] = []) => `<div class="bar" role="meter" aria-valuenow="${Math.round(v)}"><i style="width:${Math.max(0, Math.min(100, v)).toFixed(0)}%;background:${col}"></i>${marks.map((m) => `<u style="left:${m}%"></u>`).join('')}</div>`;
const stat = (ic: string, name: string, val: string, b: string, text: string) => `<div class="stat"><div class="row">${icon(ic, 32)}<span class="g">${name}</span><span>${val}</span></div>${b}<small>${text}</small></div>`;
const fmtDays = (d: number) => (d < 1 ? 'heute' : d < 2 ? 'vor 1 Tag' : `vor ${Math.floor(d)} Tagen`);
/** Gefällt der Baum von einer anderen Seite deutlich besser, rät der Tipp zum Drehen statt zum Drahten. */
function turnedTip(t: Tree, f: Form): Form {
  if (t.phase < 2 || f.blooms >= 4) return f;
  let best = f.blooms, side = 0;
  for (let i = 1; i < 16; i++) { const j = i % 2 ? (i + 1) / 2 : -i / 2, b = scoreForm({ ...t, rot: t.rot + (j * Math.PI) / 8 }).blooms; if (b > best) { best = b; side = j; } }
  return best >= f.blooms + 1 ? { ...f, tip: `Von einer anderen Seite gefällt er besser. Dreh ihn ${Math.abs(side)}-mal nach ${side > 0 ? 'rechts' : 'links'}.` } : f;
}
const forms = new WeakMap<Tree, { k: string; f: Form }>();
export function formOf(t: Tree): Form { const k = [t.segs.length, t.style, t.rot, t.segs.reduce((n, s) => n + s.a * 1.37 + s.y * 0.73 + s.l + s.t + s.dens + s.scar + (s.w ? 1 : 0), 0).toFixed(2), t.health > 60, t.pot, t.phase].join(); const h = forms.get(t); if (h?.k === k) return h.f; const f = turnedTip(t, scoreForm(t)); forms.set(t, { k, f }); return f; }
export const blooms = (n: number, s = 20) => `<span role="img" aria-label="${String(n).replace('.', ',')} von 5 Blüten">${[1, 2, 3, 4, 5].map((i) => icon(n >= i ? 'bluete' : n >= i - 0.5 ? 'halb' : 'leer', s)).join('')}</span>`;

export function needs(g: Game, t: Tree): { icon: string; text: string } | null {
  if (t.dead) return null;
  if (t.critical) return { icon: 'gesundheit', text: 'braucht Rettungspflege' };
  if (t.water < WATER.low) return { icon: 'wasser', text: t.water <= 0 ? 'braucht dringend Wasser' : 'möchte Wasser' };
  if (t.health < 40) return { icon: 'gesundheit', text: 'ist geschwächt und braucht Ruhe' };
  if (t.segs.some((s) => s.w && s.w.age > WIRE.warnDays)) return { icon: 'warnung', text: 'Draht sollte bald ab' };
  if (t.pest) return { icon: 'tuch', text: 'hat Schädlinge' };
  if (!g.vacation && locFit(t, t.loc, seasonOf(g.tick)).fit < 0.6) return { icon: 'haus', text: 'steht nicht gut' };
  if (t.wetTicks > 20) return { icon: 'warnung', text: 'steht zu nass' };
  if (t.fert < FERT.low && !A.fertAdvice(g, t)) return { icon: 'naehr', text: 'verträgt Dünger' };
  if (potAge(t, g.tick) > repotDue(t) && t.phase >= 2 && A.repotSeasonOk(g, t)) return { icon: 'umtopfen', text: 'möchte neue Erde' };
  return null;
}
export function waterText(g: Game, t: Tree): string {
  if (g.vacation) return 'Der Gärtner gießt für dich.';
  if (t.water < WATER.low) return t.water <= 0 ? 'Die Erde ist ganz trocken. Ein gründlicher Guss hilft ihm.' : 'Jetzt ist ein guter Moment zum Gießen.';
  return `Wieder gießen in etwa ${fmtSpan(forecastWater(t, g.tick))}.`;
}
function healthText(g: Game, t: Tree): string {
  if (t.critical) return t.rescueUntil > g.tick ? 'Die Rettungspflege läuft. Halte ihn leicht feucht und lass ihn in Ruhe.' : 'Er ist sehr schwach. Beginne eine Rettungspflege.';
  if (t.water <= 0) return 'Wasser hilft ihm jetzt am meisten.';
  if (t.rootDamage > 20) return 'Die Wurzeln brauchen Luft. Gieß erst wieder, wenn die Erde trocken ist.';
  if (locFit(t, t.loc, seasonOf(g.tick)).fit < 0.6) return 'Ein besserer Platz hilft ihm jetzt am meisten.';
  if (t.pest) return 'Wisch die Schädlinge ab.';
  if (t.stress > 60) return 'Ruhe hilft ihm. Warte mit weiteren Eingriffen.';
  if (t.fert > FERT.burn) return 'Er hat zu viel Dünger. Das gibt sich in ein paar Tagen.';
  if (t.water < WATER.low) return 'Er möchte bald Wasser.';
  return t.health > 85 ? 'Ihm geht es sehr gut.' : 'Er erholt sich. Halte ihn einfach gut versorgt.';
}
function fertText(g: Game, t: Tree): string {
  const bad = A.fertAdvice(g, t), s = seasonOf(g.tick);
  if (t.phase < 2) return bad!;
  if (s === 'winter' && SPECIES[t.species].outdoor) return `Winterruhe. Wieder in etwa ${fmtSpan(untilSeason(g.tick, 'fruehling'))}.`;
  if (g.tick - t.repotTick < ticks(2) && t.reward.umgetopft !== undefined) return `Frisch umgetopft. Wieder in etwa ${fmtSpan(t.repotTick + ticks(2) - g.tick)}.`;
  return t.fert > 14 ? `Nächste Gabe in etwa ${fmtSpan(((t.fert - 12) / FERT.lossPerDay) * 48)}.` : bad ?? 'Jetzt ist ein guter Zeitpunkt.';
}
function repotText(g: Game, t: Tree): string {
  if (t.phase < 2) return 'Er wurzelt noch.';
  const left = repotDue(t) - potAge(t, g.tick);
  if (left > 0) return `Neue Erde braucht er erst in etwa ${fmtSpan(left)}.`;
  return A.repotSeasonOk(g, t) ? 'Jetzt passt es gut. Das Wasser versickert schon langsamer.' : `Fällig. Am besten im frühen Frühling, in etwa ${fmtSpan(untilSeason(g.tick, 'fruehling'))}.`;
}

/** Ist heute bisher ein guter Tag? Dazu, was dafür stimmen muss und was er bringt. */
export function dayText(g: Game, t: Tree): { ok: boolean | null; title: string; text: string; rules: { ok: boolean | null; rule: string }[] } {
  const d = t.today, rules = dayRules({ low: Math.min(d.low, t.water), wet: Math.max(d.wet, t.water > GOOD_DAY.wet ? t.wetTicks : 0), stress: Math.max(d.stress, t.stress), health: Math.min(d.health, t.health), fit: Math.min(d.fit, locFit(t, t.loc, seasonOf(g.tick)).fit), ticks: d.ticks });
  const left = TICKS_PER_DAY - (g.tick % TICKS_PER_DAY), full = d.ticks >= g.tick % TICKS_PER_DAY, brings = `Das bringt ${GOOD_DAY.xp} Erfahrung und ${GOOD_DAY.mon} Mon.`;
  if (t.phase < 1) return { ok: null, title: 'Er schläft noch', text: `Gute Tage zählen, sobald er gekeimt ist. ${brings}`, rules: rules.map((r) => ({ ok: null, rule: r.rule })) };
  if (!full) return { ok: null, title: 'Zählt ab dem nächsten Tag', text: `Der neue Tag beginnt in ${fmtSpan(left)}. ${brings}`, rules };
  return rules.some((r) => !r.ok) ? { ok: false, title: 'Heute noch kein guter Tag', text: `Ein neuer Tag beginnt in ${fmtSpan(left)}. ${brings}`, rules } : { ok: true, title: 'Bisher ein guter Tag', text: `Noch ${fmtDur(left)}, dann zählt er. ${brings}`, rules };
}
export function treePanel(g: Game, t: Tree, room: Room): string {
  const s = seasonOf(g.tick), sp = SPECIES[t.species], years = days((t.dead ? t.diedAt : g.tick) - t.sown) / DAYS_PER_YEAR, wired = A.wiredRoots(t);
  const head = `<div class="row"><input type="text" id="name" maxlength="24" value="${esc(t.name)}" aria-label="Name des Baums"></div><p class="dim">${sp.name}, ${sp.jp}<br>${t.dead ? 'Totholz' : PHASE_NAMES[t.phase]}, ${years.toFixed(1).replace('.', ',')} Jahre alt (${fmtDur((t.dead ? t.diedAt : g.tick) - t.sown)})</p>`;
  if (t.dead) return `${head}<p>Sein silbernes Holz erinnert an die gemeinsame Zeit. Du kannst es ausstellen oder behalten.</p><div class="wrap">${btn('diary', 'Tagebuch')}${btn('expo', 'Ausstellen')}${btn('farewell', 'Im Garten beisetzen')}</div>`;
  const fit = locFit(t, t.loc, s), f = formOf(t), stress = t.stress, scar = Math.max(0, ...wired.map((x) => x.w!.age)), day = dayText(g, t);
  const locs = (['fenster', 'halbschatten', 'sonne', 'winterschutz'] as Loc[]).map((l) => btn(`loc:${l}`, { fenster: 'Fenster', halbschatten: 'Halbschatten', sonne: 'Sonne', winterschutz: 'Winterschutz', tokonoma: '' }[l], { pressed: t.loc === l, off: t.loc === 'tokonoma' })).join('');
  const reason = [...t.stressLog].reverse().filter((x) => g.tick - x.tick < ticks(9)).map((x) => `${fmtDays(days(g.tick - x.tick))} ${esc(String(x.text))}`).filter((x, i, l) => l.indexOf(x) === i).slice(0, 2).join(', ');
  return `${head}
  ${t.critical && t.rescueUntil <= g.tick ? btn('rescue', 'Rettungspflege beginnen', { main: true }) : ''}
  ${stat('wasser', 'Wasser', `<b id="wv">${Math.round(t.water)}</b>`, bar(t.water, t.water < WATER.low ? '#b5862c' : t.water > WATER.wet ? '#2a4570' : '#4589a0', [WATER.low, WATER.high]).replace('class="bar"', 'class="bar" id="wb"'), waterText(g, t))}
  ${stat('naehr', 'Dünger', `${Math.round(t.fert)}`, bar(t.fert, t.fert > FERT.burn ? '#b5662c' : '#5d8638'), fertText(g, t))}
  ${stat('stress', 'Stress', `${Math.round(stress)}`, bar(stress, stress > 60 ? '#a8322c' : '#c08a3c', [60]), stress > 60 ? `Bitte Ruhe. ${reason}` : stress > 3 && reason ? reason : 'Er ist ganz ruhig.')}
  ${stat('gesundheit', 'Gesundheit', `${Math.round(t.health)}`, bar(t.health, t.health < 35 ? '#b0483c' : t.health < GOOD_DAY.health ? '#c9973f' : '#7c9a48', [GOOD_DAY.health]), healthText(g, t))}
  <h3>Standort</h3><p>${LOC_NAMES[t.loc]}. ${fit.text}</p><div class="wrap">${locs}</div>
  <h3>Guter Tag</h3><div class="card day${day.ok ? ' on' : ''}">${icon(day.ok ? 'ja' : day.ok === null ? 'sonne' : 'warnung', 32)}<div class="g"><b>${day.title}</b><br><small>Einen Tag lang muss alles stimmen:</small><ul class="regeln">${day.rules.map((r) => `<li${r.ok === false ? ' class="fehlt"' : ''}>${r.ok === null ? '<i></i>' : icon(r.ok ? 'ja' : 'zu', 16)}<span>${r.rule}</span></li>`).join('')}</ul><small>${day.text}${t.goodDays ? `<br>Gute Tage bisher: ${t.goodDays}` : ''}</small></div></div><p class="wrap">${btn('page:gutertag', 'Mehr dazu im Buch', { link: true })}</p>
  ${t.phase >= 2 ? `<h3>Umtopfen und Draht</h3><p>${repotText(g, t)}</p><p>${wired.length ? `Draht seit ${fmtSpan(Math.max(...wired.map((x) => (x.w!.set >= 1 ? x.w!.age / 1.1 : x.w!.set * WIRE.setDays))) * 48)}. ${scar > WIRE.biteDays ? 'Er wächst gerade ein. Nimm ihn bitte ab.' : scar > WIRE.warnDays ? 'Narbengefahr: Nimm ihn bald ab.' : wired.every((x) => x.w!.set >= 1) ? 'Der Ast hält jetzt, der Draht darf ab.' : 'Keine Narbengefahr.'}` : 'Kein Draht am Baum.'}</p>
  <h3>Form</h3><p>${blooms(f.blooms)}</p><p>${f.good}<br><span class="dim">${f.tip.startsWith('So ist er schön') ? '' : 'Tipp: '}${f.tip}</span></p><select id="style" aria-label="Zielstil"><option value="">Freie Form</option>${STYLE_IDS.map((x) => `<option value="${x}"${t.style === x ? ' selected' : ''}>${STYLES[x].name}, ${STYLES[x].de}</option>`).join('')}</select>${t.style ? `<p>${btn(`page:stil_${t.style}`, `So gelingt ${STYLES[t.style].name}`, { link: true })}</p>` : ''}` : ''}
  <h3>Mehr</h3><div class="wrap">${room === 'baum' ? btn('werk', 'In die Werkstatt', { main: true }) : btn('ansehen', 'Zurück an den Platz')}${room === 'werkstatt' && t.phase >= 2 ? btn('umtopfen', 'Umtopfen') : ''}${btn('rot:-1', 'Nach links drehen')}${btn('rot:1', 'Nach rechts drehen')}${btn('diary', 'Tagebuch')}${room === 'baum' ? btn('schmuck', 'Schmücken') : ''}${t.phase >= 4 || t.loc === 'tokonoma' ? btn('expo', t.loc === 'tokonoma' ? 'Aus der Ausstellung holen' : 'Ausstellen') : ''}</div>`;
}
export function housePanel(g: Game): string {
  const s = seasonOf(g.tick), live = livingTrees(g), free = slotsOf(g) - live.length;
  const list = g.trees.map((t) => { const n = needs(g, t); return `<button class="card" style="text-align:left;width:100%" data-do="tree:${t.id}">${icon(t.dead ? 'stein' : n?.icon ?? 'bluete', 32)}<span class="g">${esc(t.name)}<br><small>${t.dead ? 'Totholz' : n ? n.text : g.vacation ? 'Der Gärtner gießt' : `Wasser für ${fmtDur(forecastWater(t, g.tick))}`}</small></span></button>`; }).join('');
  return `<h2>Haus und Engawa</h2><p class="dim">${SEASON_NAMES[s]}, noch etwa ${fmtDur(seasonLeft(g.tick))}</p>
  ${g.vacation ? '<p class="card">Der Gärtner passt auf. Das Wachstum macht Pause.</p>' : ''}
  <h3>Deine Bäume</h3><div class="list">${list || '<p>Noch steht hier kein Baum. In der Werkstatt kannst du säen.</p>'}</div>
  <p class="dim">${free > 0 ? `${free === 1 ? 'Ein Platz ist' : `${free} Plätze sind`} noch frei.` : 'Alle Plätze sind belegt. Mit der nächsten Stufe kommt einer dazu.'}</p>
  <h3>Mehr</h3><div class="wrap">${btn('sowroom', 'Neu säen', { main: true, off: free < 1 })}${btn('schmuck', 'Schmücken')}${btn('vacation', g.vacation ? 'Ich bin zurück' : 'Urlaub nehmen')}</div>`;
}
/** Rechte Seite der Werkstatt, solange kein Baum auf dem Tisch steht. */
export function workPanel(g: Game, hand: string | null): string {
  const free = slotsOf(g) - livingTrees(g).length, no = stepNo(g), p = g.prep, m = A.mixOf(p?.layers ?? []);
  const own = SPECIES_IDS.filter((s) => (g.seeds[s] ?? 0) > 0 || g.coldbox.some((c) => c.species === s) || p?.seed === s), focus = p?.seed ? [p.seed] : hand && isSeed(hand) ? [seedOf(hand)] : own;
  const steps = STEPS.map((x, i) => `<div class="step${i < no ? ' done' : i === no ? ' now' : ''}">${icon(i < no ? 'ja' : i === no ? 'bluete' : 'leer', 16)}<span>${x}</span></div>`).join('');
  return `<h2>Werkstatt</h2>${free < 1 && !p ? '<p>Gerade ist kein Platz für einen neuen Baum frei. Mit der nächsten Stufe kommt einer dazu.</p>' : `<h3>Neuen Topf vorbereiten</h3><p><b>${prepText(g)}</b></p><div class="steps6">${steps}</div>
  ${p ? `<p>Im Topf: ${m.akadama} Akadama, ${m.bims} Bims, ${m.lava} Lava. ${dryWord(p.layers)}</p>${no === 5 ? `<label>Wie soll er heißen?<input type="text" id="sowname" maxlength="24" placeholder="${SPECIES[p.seed!].name}"></label>` : ''}<div class="wrap">${no === 2 || no === 3 ? btn('prepundo', 'Schaufel zurück', { off: !p.layers.length }) : ''}${btn('prepempty', 'Topf leeren')}</div>` : ''}
  <h3>Was die Art mag</h3>${focus.length ? focus.map((s) => { const q = SPECIES[s]; return `<p>${q.name}: ${[['akadama', 'Akadama'], ['bims', 'Bims'], ['lava', 'Lava']].map(([k, n]) => [q.soil[k as 'bims'], n] as const).filter((x) => x[0]).map(([v, n]) => `${v} ${v === 1 ? 'Teil' : 'Teile'} ${n}`).join(', ')}.${q.cold && !g.coldbox.some((c) => c.species === s && c.ticks >= TICKS_PER_DAY) && p?.seed !== s ? ' <span class="dim">Der Samen braucht vorher einen Tag Kälte.</span>' : ''}</p>`; }).join('') : `<p class="dim">Ohne Samen geht es nicht. ${giftLeft(g, 'ficus') || giftLeft(g, 'ulme') ? 'Herr Tanuma schenkt dir welche.' : 'Im Laden gibt es welche.'}</p>`}${focus.length ? '<p class="dim">Eine Schaufel davon kommt zuletzt, zum Zudecken.</p>' : ''}<p>${btn('page:topf', 'Im Buch nachlesen', { link: true })}</p>`}
  <h3>Baum auf den Drehteller</h3><div class="list">${livingTrees(g).map((t) => btn(`work:${t.id}`, `${esc(t.name)}<br><small>${PHASE_NAMES[t.phase]}</small>`)).join('') || '<p class="dim">Noch steht kein Baum im Haus.</p>'}</div>`;
}
export function expoPanel(g: Game): string {
  const own = (k: string) => ITEMS.filter((i) => i.kind === k && (g.items[i.id] ?? 0) > 0), opt = (id: string, name: string, cur: string | null) => `<option value="${id}"${cur === id ? ' selected' : ''}>${name}</option>`;
  const lvl = levelOf(g.xp), ready = g.trees.filter((t) => t.dead || t.phase >= 4);
  const slot = (i: number, name: string) => { if (i > 0 && lvl < i * 3 + 1) return `<p class="dim">${name}: ab Stufe ${i * 3 + 1}</p>`; const id = g.exhibit.slots[i]; return `<label>${name}<select data-slot="${i}"><option value="">leer</option>${ready.map((t) => opt(String(t.id), esc(t.name), id === null ? null : String(id))).join('')}</select></label>`; };
  const cur = g.trees.find((t) => t.id === g.exhibit.slots[0]);
  return `<h2>Tokonoma</h2><p class="dim">Die Nische für das Schönste im Haus.</p>${cur ? `<p>${esc(cur.name)}<br>${blooms(formOf(cur).blooms)}</p>` : ''}
  <div class="list">${slot(0, 'Ehrenplatz')}${slot(1, 'Platz links')}${slot(2, 'Platz rechts')}</div>${ready.length ? '' : '<p>Sobald ein Baum reif ist, kannst du ihn hier zeigen.</p>'}
  <h3>Einrichten</h3><div class="list"><label>Tischchen unter dem Baum<select id="table"><option value="">keins</option>${own('tisch').map((i) => opt(i.id, i.name, g.exhibit.table)).join('')}</select></label>${btn('schmuck', 'Rollbild und Schmuck aufstellen', { main: true })}</div>
  <h3>Besucher</h3><p>${g.exhibit.visitors ? `${g.exhibit.visitors} Menschen waren schon hier. Sie lassen jeden Tag ein paar Mon da.` : 'Noch war niemand hier.'}</p>${cur ? btn(`tree:${cur.id}`, cur.dead ? 'Ansehen' : 'Baum ansehen und gießen') : ''}`;
}
const tabs = (act: string, cur: Cat, n: (c: Cat) => number) => `<div class="tabs" role="tablist">${CATS.map(([c, name]) => btn(`${act}:${c}`, `${name}<small>${n(c)}</small>`, { pressed: c === cur })).join('')}</div>`;
export function storePanel(g: Game, cat: Cat, pick: string | null): string {
  const ids = ownedIn(g, cat), p = pick && ids.includes(pick) ? pick : null, it = p ? ITEM[p] : null;
  const use = !p ? '' : it?.kind === 'deko' ? btn(`place:${p}`, 'Aufstellen', { main: true }) : it?.kind === 'tisch' ? btn('go:ausstellung', 'In die Tokonoma', { main: true }) : btn('go:werkstatt', 'In die Werkstatt', { main: true });
  return `<h2>Lager, Kura</h2>${tabs('lcat', cat, (c) => ownedIn(g, c).length)}${p ? `<div class="card on">${icon(p, 64)}<div class="g"><b>${wareName(p)}</b><br><small>${wareText(g, p)}</small></div></div><p>${use}</p>` : `<p class="dim">${ids.length ? 'Klick auf einen Gegenstand, um mehr zu erfahren.' : 'Hier liegt noch nichts.'}</p>`}
  <div class="list">${ids.map((id) => `<button class="card" data-do="lpick:${id}" aria-pressed="${id === p}">${icon(id, 32)}<span class="g">${wareName(id)}</span><span>${isSeed(id) ? g.seeds[seedOf(id)] : ITEM[id]!.kind === 'werkzeug' ? '' : g.items[id]}</span></button>`).join('')}</div>`;
}
const priceOf = (g: Game, id: string) => (isSeed(id) ? (giftLeft(g, seedOf(id)) ? 0 : SPECIES[seedOf(id)].price) : ITEM[id]!.price);
const leftOf = (g: Game, id: string) => (isSeed(id) && giftLeft(g, seedOf(id)) ? 1 : ITEM[id]?.kind === 'werkzeug' && g.items[id] ? 0 : stockOf(g, id));
const priceText = (g: Game, id: string) => (isSeed(id) && giftLeft(g, seedOf(id)) ? 'Ein Samen ist ein Geschenk für dich' : `${priceOf(g, id)} Mon, ${stockText(g, id)}`);
export const stockText = (g: Game, id: string) => { const n = leftOf(g, id); return ITEM[id]?.kind === 'werkzeug' && g.items[id] ? 'hast du schon' : n ? `noch ${n} da` : `ausverkauft, neu in ${fmtSpan(nextTurn(g))}`; };
let backKey = '', backList: { id: string; t: number }[] = [];
export function shopPanel(g: Game, cat: Cat): string {
  const ids = offersIn(g, cat), key = [cat, turnOf(g), levelOf(g.xp), g.seed].join(); if (key !== backKey) { backKey = key; backList = ['samen', 'pflege'].includes(cat) ? [] : [...DEKO, ...ITEMS.filter((i) => i.kind === 'schale' && i.price > 0 && i.level <= levelOf(g.xp))].filter((i) => inCat(i.id, cat) && !ids.includes(i.id)).map((i) => ({ id: i.id, t: backIn(g, i.id) - nextTurn(g) })).sort((a, b) => a.t - b.t); }
  return `<h2>Laden</h2><p class="row">${icon('mon', 32)} <b>${g.mon} Mon</b></p><p class="dim">Neue Lieferung in ${fmtSpan(nextTurn(g))}.</p>${needsHelp(g) || needsSoil(g) ? btn('help', 'Herrn Tanuma um Hilfe bitten', { main: true }) : ''}${tabs('scat', cat, (c) => offersIn(g, c).length)}
  <div class="list">${ids.map((id) => `<div class="card${leftOf(g, id) ? '' : ' off'}">${icon(id, 48)}<div class="g">${isSeed(id) ? SPECIES[seedOf(id)].name : ITEM[id]!.name}${ITEM[id]?.pack ? `, ${ITEM[id]!.pack} Stück` : ''}<br><small>${priceText(g, id)}</small></div>${btn(`look:${id}`, 'Ansehen')}</div>`).join('') || '<p>Hier ist gerade nichts im Regal.</p>'}</div>
  ${backList.length ? `<h3>Kommt wieder</h3><p class="dim">${backList.map((x) => `${ITEM[x.id]!.name}: in ${fmtSpan(nextTurn(g) + x.t)}`).join('<br>')}</p>` : ''}`;
}
/** Vorschau vor dem Kauf, mit großem Bild. */
export function lookModal(g: Game, id: string): string {
  const it = ITEM[id], n = leftOf(g, id), price = priceOf(g, id), poor = g.mon < price, have = isSeed(id) ? g.seeds[seedOf(id)] ?? 0 : g.items[id] ?? 0;
  const where = it?.kind === 'deko' ? { baum: 'Passt in die Schale zu einem Baum.', toko: 'Passt in die Tokonoma.', haus: 'Passt ins Haus.', garten: 'Passt auf die Veranda und in den Garten.' }[it.zone!] : '';
  return `<h2>${isSeed(id) ? `Samen: ${SPECIES[seedOf(id)].name}` : it!.name}</h2><div class="preview">${icon(id, 260)}</div><p>${isSeed(id) ? SPECIES[seedOf(id)].text : it!.text} ${it?.pack ? `Eine Packung enthält ${it.pack} Stück.` : ''} ${where}</p>${isSeed(id) ? `<p class="dim">${wareText(g, id)}</p>` : ''}<p>${priceText(g, id)}. Du hast ${g.mon} Mon${have ? ` und davon schon ${have}` : ''}.</p><div class="wrap">${btn(`${isSeed(id) ? 'seed' : 'buy'}:${isSeed(id) ? seedOf(id) : id}`, price ? 'Kaufen' : 'Als Geschenk nehmen', { main: true, off: !n || poor })}${btn('close', 'Zurück')}</div>${poor && n ? '<p class="dim">Dafür reichen die Mon noch nicht. Gute Tage und Aufgaben bringen welche.</p>' : ''}`;
}
/** Seitenleiste beim Schmücken. */
export function decoPanel(g: Game, room: Room, t: Tree | undefined, hand: string | null, sel: number | null): string {
  const cats: Cat[] = room === 'haus' ? ['haus', 'garten'] : room === 'ausstellung' ? ['toko'] : ['baum'], placed = room === 'baum' ? t!.deko : g.deko.filter((d) => cats.includes(d.zone as Cat)), cur = placed.find((d) => d.n === sel);
  const store = cats.map((c) => { const ids = ownedIn(g, c).filter((id) => ITEM[id]!.kind === 'deko'), used = c === 'baum' ? t!.deko.length : g.deko.filter((d) => d.zone === c).length; return `<h3>${{ haus: 'Fürs Haus', garten: 'Für Veranda und Garten', toko: 'Für die Tokonoma', baum: 'Für die Schale' }[c as 'haus']} <small>${used} von ${c === 'baum' ? POT_DECO_MAX : ZONE_MAX}</small></h3><div class="grid">${ids.map((id) => `<button data-do="hand:${id}" aria-pressed="${hand === id}" title="${esc(ITEM[id]!.name)}">${icon(id, 64)}<small>${ITEM[id]!.name}${g.items[id]! > 1 ? ` (${g.items[id]})` : ''}</small></button>`).join('') || '<p class="dim" style="grid-column:1/-1">Nichts im Lager. Im Laden gibt es Neues.</p>'}</div>`; }).join('');
  return `<h2>Schmücken</h2>${btn('schmuck', 'Fertig', { main: true })}<p>${hand ? `<b>${ITEM[hand]!.name}</b>: Klick auf den Platz. Esc legt es zurück.` : cur ? `<b>${ITEM[cur.id]!.name}</b> ist ausgewählt. Zieh das Teil an einen anderen Platz.` : 'Wähl etwas aus dem Lager oder klick ein Teil an, das schon steht.'}</p>${cur && !hand ? `<div class="wrap">${btn('decoflip', 'Spiegeln')}${btn('decoback', 'Zurück ins Lager')}</div>` : hand ? `<div class="wrap">${btn('decoflip', 'Spiegeln')}</div>` : ''}${store}`;
}
export function topBar(g: Game): string {
  const l = levelOf(g.xp), a = levelXp(l), b = levelXp(l + 1), done = TASKS.filter((t) => g.tasks[t.id]).length;
  return `<span title="Eine Jahreszeit dauert 3,5 echte Tage"><b>${SEASON_NAMES[seasonOf(g.tick)]}</b> <small>noch ${fmtDur(seasonLeft(g.tick))}</small></span><span title="Erfahrung ${g.xp - a} von ${b - a}">Stufe ${l}</span><div class="xp">${bar(((g.xp - a) / (b - a)) * 100, '#7c9a48')}</div><span class="row" style="gap:4px" title="Mon">${icon('mon', 16)}${g.mon}</span>${btn('tasks', `${icon('aufgaben', 16)} ${done}/${TASKS.length}`, { title: 'Aufgaben' })}${btn('book', `${icon('buch', 16)} Buch`, { title: 'Bonsai-Buch' })}${btn('settings', icon('einstellungen', 16), { title: 'Einstellungen' })}`;
}
export const tasksModal = (g: Game) => `<h2>Aufgaben</h2><p class="dim">Alles in deinem Tempo. Nichts davon läuft ab.</p><div class="list" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">${TASKS.map((t) => `<div class="card${g.tasks[t.id] ? ' on' : ''}">${icon(g.tasks[t.id] ? 'bluete' : 'leer', 32)}<div class="g">${t.name}${g.tasks[t.id] ? ', geschafft' : ''}<br><small>${t.text} ${t.mon} Mon</small></div></div>`).join('')}</div>`;
