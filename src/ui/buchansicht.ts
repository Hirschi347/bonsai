import { CHAPTERS, PAGES, pageById, type Page } from '../content/buch';
import { btn, esc } from './dom';
import { bufUrl, icon } from './icons';
import { PH, picture, PW } from './bilder';
/** Das Buch zum Blättern: links Text, rechts Bilder. Seite 0 ist das Inhaltsverzeichnis. */
const urls = new Map<string, string>(), url = (id: string) => { let u = urls.get(id); if (!u) { u = bufUrl(picture(id)); urls.set(id, u); } return u; };
export let bookPage = 0;
export const pageIndex = (id: string) => PAGES.findIndex((p) => p.id === id) + 1;
const chapterOf = (i: number) => CHAPTERS.findIndex((c) => c.pages.includes(PAGES[i - 1]!));
const toc = (from: number, to: number) => CHAPTERS.slice(from, to).map((c) => `<h3>${c.title}</h3>${c.pages.map((p) => btn('page:' + p.id, `<span>${p.title}</span><i></i><span>${pageIndex(p.id) * 2}</span>`, { link: true })).join('')}`).join('');
const pics = (p: Page) => p.pics.map((q) => `<figure${q.ok === undefined ? '' : ` class="${q.ok ? 'gut' : 'schlecht'}"`}><img src="${url(q.id)}" width="${PW}" height="${PH}" alt="${esc(q.cap)}"><figcaption>${q.ok === undefined ? '' : icon(q.ok ? 'ja' : 'zu', 16)}${esc(q.cap)}</figcaption></figure>`).join('');
const left = (i: number) => { if (!i) return `<h2>Inhalt</h2>${toc(0, 3)}`; const p = PAGES[i - 1]!; return `<h2>${p.title}</h2>${p.jp ? `<p class="jp">${p.jp}</p>` : ''}${p.text.map((x) => `<p>${esc(x)}</p>`).join('')}`; };
const right = (i: number) => (i ? pics(PAGES[i - 1]!) : toc(3, CHAPTERS.length));
export function bookHtml(id: string): string {
  bookPage = id === 'inhalt' ? 0 : pageById(id) ? pageIndex(id) : 0;
  return `<div class="buch" data-page="${bookPage}"><div class="reiter">${btn('page:inhalt', 'Inhalt', { pressed: !bookPage })}${CHAPTERS.map((c, i) => btn('page:' + c.pages[0]!.id, c.title, { pressed: bookPage > 0 && chapterOf(bookPage) === i })).join('')}</div>
  <div class="seiten"><section class="seite links" tabindex="0">${left(bookPage)}</section><section class="seite rechts" tabindex="0">${right(bookPage)}</section></div>
  <div class="blaettern">${btn('turn:-1', 'Zurück', { off: !bookPage })}<span>${bookPage ? `Seite ${bookPage * 2} von ${PAGES.length * 2 + 1}` : 'Das kleine Bonsai-Buch'}</span>${btn('turn:1', 'Weiter', { off: bookPage >= PAGES.length })}</div></div>`;
}
/** Blättert mit einer Papierseite, die sich über den Falz legt. */
export function flip(box: HTMLElement, id: string, calm: boolean): void {
  const old = box.querySelector<HTMLElement>('.seiten'), from = bookPage, close = box.querySelector('.close')!.outerHTML, before = old ? { l: old.querySelector('.links')!.innerHTML, r: old.querySelector('.rechts')!.innerHTML } : null; const html = bookHtml(id), fwd = bookPage > from; box.innerHTML = close + html;
  if (calm || !before || from === bookPage || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const s = box.querySelector<HTMLElement>('.seiten')!, L = s.querySelector<HTMLElement>('.links')!, R = s.querySelector<HTMLElement>('.rechts')!, e = document.createElement('div'); e.className = `blatt ${fwd ? 'vor' : 'rueck'}`; e.setAttribute('aria-hidden', 'true');
  e.innerHTML = fwd ? `<div class="seite rechts">${before.r}</div><div class="seite links hinten">${L.innerHTML}</div>` : `<div class="seite links">${before.l}</div><div class="seite rechts hinten">${R.innerHTML}</div>`; const keep = fwd ? L : R, now = keep.innerHTML; keep.innerHTML = fwd ? before.l : before.r; s.append(e); let done = false; const end = () => { if (done) return; done = true; keep.innerHTML = now; e.remove(); }; e.addEventListener('animationend', end); setTimeout(end, 900);
}
export const nextId = (d: number): string => { const i = Math.max(0, Math.min(PAGES.length, bookPage + d)); return i ? PAGES[i - 1]!.id : 'inhalt'; };
