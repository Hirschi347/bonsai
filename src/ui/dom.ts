export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Klicks laufen über data-do="aktion:argument". */
export function delegate(root: HTMLElement, f: (action: string, arg: string, el: HTMLElement) => void): void {
  root.addEventListener('click', (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!el || (el as HTMLButtonElement).disabled) return; const [a, ...r] = el.dataset.do!.split(':'); f(a!, r.join(':'), el); });
}
export const btn = (act: string, label: string, o: { main?: boolean; off?: boolean; title?: string; pressed?: boolean; cur?: boolean; link?: boolean } = {}) =>
  `<button data-do="${act}"${o.main ? ' class="main"' : o.link ? ' class="link"' : ''}${o.off ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}${o.pressed === undefined ? '' : ` aria-pressed="${o.pressed}"`}${o.cur === undefined ? '' : ` aria-current="${o.cur}"`}>${label}</button>`;
