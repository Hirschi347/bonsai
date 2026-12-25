import { ITEM, ITEMS, REPOT, SPECIES, type SoilMix } from '../config/balance';
import { count, repot, repotSeasonOk, SOILS } from '../sim/actions';
import { hash } from '../sim/rng';
import type { Game, Tree } from '../sim/types';
import { Buf, hex, ramp } from '../render/pixel';
import { drawPot, potRim, potSize } from '../render/pot';
import { drawDrain, drawPour } from '../render/pour';
import { drawCan } from '../render/tools';
import { planks, WOOD_L } from '../render/props';
import { drawTree, geometry } from '../render/tree';
import { SOIL } from '../render/palette';
import { btn } from './dom';
import { icon } from './icons';
import type { Sound } from '../audio/sound';

const W = 220, H = 190, STEPS = ['Herausnehmen', 'Auskämmen', 'Wurzeln kürzen', 'Schale wählen', 'Erde mischen', 'Einsetzen', 'Angießen'];
/** Kleines Minispiel in sieben ruhigen Schritten. */
export function openRepot(g: Game, t: Tree, box: HTMLElement, snd: Sound, first: string | null, done: (msg: string | null) => void): void {
  let step = 0, lift = 0, comb = 0, cut = 0.2, pot = first ?? t.pot, pour = 0, tilt = 0, holding = false, last = 0, raf = 0, drop = 0, prevX = 0;
  const mix: SoilMix = { ...SPECIES[t.species].soil }, want = SPECIES[t.species].soil;
  box.innerHTML = `<div class="paper" style="width:min(720px,94vw)"><button class="close" data-r="zu" aria-label="Schließen">${icon('zu', 18)}</button><h2>Umtopfen</h2><div class="steps">${STEPS.map(() => '<i></i>').join('')}</div><canvas class="px" width="${W}" height="${H}" style="width:min(660px,86vw,54vh)"></canvas><div id="rs" style="min-height:8.5em;padding-top:8px"></div></div>`;
  box.classList.add('on');
  const cv = box.querySelector('canvas')!, cx2 = cv.getContext('2d')!, side = box.querySelector<HTMLElement>('#rs')!, b = new Buf(W, H);
  const roots = Array.from({ length: 74 }, (_, i) => ({ a: 0.25 + hash(t.seed, i, 1) * 2.65, l: 0.75 + hash(t.seed, i, 2) * 0.85, w: hash(t.seed, i, 3), c: hash(t.seed, i, 4) }));
  const go = (n: number) => { step = n; holding = false; snd.play(n === 5 ? 'erde' : 'holz'); ui(); };
  const sum = () => mix.akadama + mix.bims + mix.lava;
  const ui = () => {
    box.querySelectorAll('.steps i').forEach((e, i) => e.classList.toggle('on', i <= step));
    const next = (l = 'Weiter', off = false) => `<p>${btn('', l, { main: true, off }).replace('data-do=""', 'data-r="weiter"')}</p>`;
    const T = [
      `<p>Fass den Baum am Stammfuß und zieh ihn langsam nach oben.</p>${repotSeasonOk(g, t) ? '' : '<p class="dim">Am besten topft man im frühen Frühling um. Jetzt kostet es ihn mehr Kraft.</p>'}${SOILS.reduce((n, k) => n + count(g, k), 0) < REPOT.soilParts ? `<p class="dim">Du brauchst später ${REPOT.soilParts} Teile Erde und hast nur ${SOILS.reduce((n, k) => n + count(g, k), 0)}. Der Händler hat welche.</p>` : ''}${next('Für mich herausheben')}`,
      `<p>Fahr mit der Maus über den Ballen. So lösen sich alte Erde und verfilzte Wurzeln.</p>${next(comb >= 1 ? 'Weiter' : 'Für mich auskämmen')}`,
      `<p>Zieh die Linie. Du nimmst gerade <b id="cs">${Math.round(cut * 100)}</b> Prozent weg. <span id="cw"></span></p><input type="range" id="cut" min="0" max="60" value="${Math.round(cut * 100)}" aria-label="Wurzelschnitt in Prozent">${next('Schneiden')}`,
      `<div class="wrap">${[t.pot, ...ITEMS.filter((i) => i.pot && i.id !== t.pot && (count(g, i.id) > 0 || i.id === 'becher')).map((i) => i.id)].map((id) => `<button data-r="pot:${id}" aria-pressed="${pot === id}" style="${pot === id ? 'background:#c9d3a8' : ''}">${icon(id, 40)}<br><small>${ITEM[id]!.name}</small></button>`).join('')}</div><p>${ITEM[pot]!.text} <span class="dim">${(ITEM[pot]!.pot!.thick >= 1 ? 'Der Stamm wird hier schnell dicker.' : ITEM[pot]!.pot!.thick > 0.5 ? 'Der Stamm wird hier noch langsam dicker.' : 'Der Stamm wird hier kaum noch dicker.')}</span></p>${next()}`,
      `<p>${REPOT.soilParts} Teile füllen die Schale. ${SPECIES[t.species].name} mag etwa ${want.akadama} Akadama, ${want.bims} Bims, ${want.lava} Lava.</p><div class="wrap">${(['akadama', 'bims', 'lava'] as const).map((k) => `<div class="card">${icon(k, 32)}<span>${ITEM[k]!.name}<br><small>${count(g, k)} im Lager</small></span><button data-r="less:${k}" aria-label="weniger ${ITEM[k]!.name}">−</button><b>${mix[k]}</b><button data-r="more:${k}" aria-label="mehr ${ITEM[k]!.name}">+</button></div>`).join('')}</div><p>${sum() === REPOT.soilParts ? (['akadama', 'bims', 'lava'] as const).some((k) => mix[k] > count(g, k)) ? 'So viel davon ist nicht im Lager. Nimm eine andere Mischung oder kauf Erde beim Händler.' : 'Eine gute Menge.' : sum() < REPOT.soilParts ? `Noch ${REPOT.soilParts - sum()} Teile.` : `${sum() - REPOT.soilParts} Teile zu viel.`}</p>${next('Mischen', sum() !== REPOT.soilParts || SOILS.some((k) => mix[k] > count(g, k)))}`,
      `<p>Setz ihn etwas hinter die Mitte und schieb die Erde mit einem Stäbchen zwischen die Wurzeln.</p>${next('Einsetzen')}`,
      `<p>Halte gedrückt und gieß, bis das Wasser unten klar herausläuft.</p>${next('Für mich angießen')}`,
    ];
    side.innerHTML = T[step]!; cutText();
  };
  const cutText = () => { const e = side.querySelector('#cw'); if (e) { side.querySelector('#cs')!.textContent = String(Math.round(cut * 100)); e.textContent = cut > REPOT.maxCut ? 'Das ist mehr als ein Drittel und würde ihn sehr schwächen.' : cut < 0.08 ? 'Ein wenig mehr regt neue Feinwurzeln an.' : 'Das verträgt er gut.'; } };
  const finish = () => { const r = repot(g, t, pot, mix, cut); close(r.ok ? r.msg : r.msg); };
  const close = (m: string | null) => { cancelAnimationFrame(raf); snd.pouring(false, true); removeEventListener('pointerup', up); box.classList.remove('on'); box.innerHTML = ''; done(m); };
  const up = () => { holding = false; if (step === 0 && lift < 1) lift = Math.min(lift, 0.4); };
  addEventListener('pointerup', up);
  box.onclick = (e) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-r]'); if (!el || el.disabled) return; const [a, k] = el.dataset.r!.split(':');
    if (a === 'zu') return close(null);
    if (a === 'pot') { pot = k!; snd.play('holz'); ui(); }
    if (a === 'more' || a === 'less') { const q = k as keyof SoilMix; mix[q] = Math.max(0, Math.min(10, mix[q] + (a === 'more' ? 1 : -1))); snd.play('erde'); ui(); }
    if (a === 'weiter') { if (step === 0) lift = 1; if (step === 1) comb = 1; if (step === 2) snd.play('schere'); if (step === 5) drop = 0.01; else if (step === 6) finish(); else go(step + 1); }
  };
  side.oninput = (e) => { const el = e.target as HTMLInputElement; if (el.id === 'cut') { cut = Number(el.value) / 100; cutText(); } };
  const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  let sy = 0;
  cv.onpointerdown = (e) => { holding = true; const p = at(e); sy = p.y; prevX = p.x; if (step === 2) setCut(p.y); };
  cv.onpointermove = (e) => { const p = at(e); if (step === 0 && holding) { lift = Math.max(0, Math.min(1, (sy - p.y) / 55)); if (lift >= 1) go(1); } if (step === 1) { comb = Math.min(1, comb + Math.abs(p.x - prevX) / 900); prevX = p.x; if (Math.random() < 0.04) snd.play('erde'); if (comb >= 1 && side.querySelector('.main')?.textContent !== 'Weiter') ui(); } if (step === 2 && holding) setCut(p.y); };
  const ballTop = 104, ballH = 48;
  const setCut = (y: number) => { cut = Math.max(0, Math.min(0.6, 1 - (y - ballTop) / (ballH + 14))); (side.querySelector('#cut') as HTMLInputElement).value = String(Math.round(cut * 100)); cutText(); };
  const frame = (now: number) => {
    // Hat etwas anderes das Fenster geschlossen, zum Beispiel ein Klick im Widget, hört auch das Umtopfen auf.
    if (!cv.isConnected) { snd.pouring(false, true); removeEventListener('pointerup', up); box.onclick = null; return; }
    raf = requestAnimationFrame(frame); if (now - last < 50) return; const dt = Math.min(0.1, (now - last) / 1000); last = now;
    b.gradient(0, 0, W, 150, ramp('d9caa6 e8dcc0'), 0.9); planks(b, 0, 150, W, 40, WOOD_L, 11, 2);
    const k = Math.min(0.8, 82 / (geometry(t).height + 14)), cx = W / 2, view = { scale: k, tick: g.tick, wind: 0, time: 0 };
    const kept = step >= 3 ? 1 - cut : 1, bw = Math.min(40, potSize(t.pot, 0.8).w * 0.48);
    const ball = (top: number) => {
      const loose = comb; for (const r of roots) { const len = r.l * (0.45 + loose * 0.75) * ballH; let x = cx + (r.w - 0.5) * bw * 1.5, y = top; for (let q = 0; q < len; q++) { x += Math.cos(r.a) * 0.75 + Math.sin(q * 0.22 + r.c * 9) * 0.45 * (1 - loose * 0.5); y += 0.35 + Math.sin(r.a) * 0.6; if (y - top > (ballH + 14) * kept) break; const red = step === 2 && y - top > (ballH + 14) * (1 - cut); b.set(x, y, red ? hex('#c4574a') : ramp('6b4a34 9c7a54 c9a87c e6d3aa')[Math.floor(r.c * 3.9)]!); } }
      const dirt = 1 - comb * 0.72; b.ellipse(cx, top + ballH * 0.32 * dirt, bw * (0.6 + dirt * 0.42), ballH * 0.56 * dirt, (x, y, u, v) => (y < top || hash(x, y, 8) > 0.42 + dirt * 0.6 || u * u + v * v > 0.8 + hash(x, y) * 0.2 ? 0 : SOIL.damp[Math.min(3, Math.floor(hash(x >> 1, y >> 1, 3) * 3.6))]!));
    };
    if (step === 0) { const ps = potSize(t.pot, 0.8), top = 162 - ps.h - potRim(ps.w) + 2, y = top - lift * 60; if (lift > 0.02) { ball(y + 1); } drawTree(b, t, cx, y, view); const clip = new Buf(W, H); drawPot(clip, cx, top, t.pot, 0.8, { empty: lift > 0.25, water: t.water, seed: t.seed }); if (lift > 0.02) { for (let yy = 0; yy < top + 1; yy++) for (let x = 0; x < W; x++) clip.set(x, yy, 0); } b.blit(clip, 0, 0); if (lift <= 0.02) drawTree(b, t, cx, y, view); }
    else if (step <= 4) { if (step >= 3) drawPot(b, step === 3 ? 176 : 176, 168 - potSize(pot, 0.62).h, pot, 0.62, { empty: step === 3, water: 45, seed: 4 }); const x = cx; void x; ball(ballTop); drawTree(b, t, cx, ballTop, view); if (step === 2) { const y = ballTop + (ballH + 14) * (1 - cut); for (let i = 30; i < W - 30; i += 6) b.rect(i, y, 4, 1, hex('#a8322c')); const y3 = ballTop + (ballH + 14) * (1 - REPOT.maxCut); for (let i = 30; i < W - 30; i += 8) b.rect(i, y3, 2, 1, hex('#48633f')); } }
    else { const ps = potSize(pot, 0.8), top = 162 - ps.h - potRim(ps.w) + 2, y = step === 5 ? top - 50 * (1 - drop) : top; if (step === 5 && drop < 1) ball(y); drawPot(b, cx, top, pot, 0.8, { water: step === 5 ? 40 : 40 + pour * 50, seed: t.seed, empty: step === 5 && drop < 0.6 }); drawTree(b, t, cx, y, view); if (step === 5 && drop > 0) { drop = Math.min(1, drop + dt * 1.6); if (drop >= 1) go(6); }
      if (step === 6) { tilt = Math.max(0, Math.min(1, tilt + (holding ? dt / 0.35 : -dt / 0.3))); const flow = holding && tilt > 0.85, cy = top; if (flow) pour += dt / 2.4; snd.pouring(flow, false, pour); if (flow) drawPour(b, cx + 24, cy - 26, cx, cy, ps.w, 1, -1, now / 1000); drawCan(b, cx + 24, cy - 26, tilt, true); if (pour > 0.75) drawDrain(b, cx, top, pot, 0.8, Math.min(1, (pour - 0.75) * 5), now / 1000); if (pour >= 1.1) { finish(); return; } } }
    cx2.putImageData(new ImageData(new Uint8ClampedArray(b.data.buffer as ArrayBuffer), W, H), 0, 0);
  };
  ui(); raf = requestAnimationFrame(frame);
}
