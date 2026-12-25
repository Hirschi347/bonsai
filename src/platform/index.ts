/** Einzige Stelle, die weiß, ob das Spiel im Browser oder in der App läuft. */
export interface Platform {
  app: boolean;
  load(): Promise<(string | null)[]>; save(text: string): Promise<void>;
  exportFile(name: string, text: string): Promise<string>;
  /** Öffnet den Brief, wenn der Code dazu auf diesem Rechner liegt. */ letter(sealed: string): Promise<string | null>;
  widget(on: boolean): Promise<void>; widgetReset(): Promise<void>; autostart(on: boolean): Promise<void>; notify(title: string, body: string): Promise<void>;
  /** Befehle aus dem Widget */ onCommand(f: (c: { cmd: 'water' | 'open' | 'toggle'; tree: number }) => void): Promise<void>;
  onVisible(f: (visible: boolean) => void): Promise<void>;
}
/** Nur im Browser mit ?dev=1 oder in der Entwickler-Version. In der normalen Fassung ist das immer false und fällt beim Bauen weg. */
export const DEV_ON = __DEV_TOOLS__ && (__DEV_BUILD__ || new URLSearchParams(location.search).has('dev'));
/** Beim Entwickeln wird ein eigener Test-Spielstand benutzt, der echte bleibt unberührt. */
const KEY = DEV_ON ? 'papas-bonsai-test' : 'papas-bonsai';
const browser: Platform = {
  app: false,
  async load() { return [KEY, KEY + '.1', KEY + '.2', KEY + '.3'].map((k) => localStorage.getItem(k)); },
  async save(text) {
    const last = Number(localStorage.getItem(KEY + '.t') ?? 0), old = localStorage.getItem(KEY);
    try {
      if (old && Date.now() - last > 6 * 3600e3) { for (const i of [3, 2]) { const v = localStorage.getItem(`${KEY}.${i - 1}`); if (v) localStorage.setItem(`${KEY}.${i}`, v); } localStorage.setItem(KEY + '.1', old); localStorage.setItem(KEY + '.t', String(Date.now())); }
      localStorage.setItem(KEY, text);
    } catch { for (const i of [3, 2, 1]) localStorage.removeItem(`${KEY}.${i}`); localStorage.setItem(KEY, text); }
  },
  async exportFile(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'Im Download-Ordner gespeichert.'; },
  async letter() { return null; },
  async widget() {}, async widgetReset() {}, async autostart() {}, async notify() {},
  async onCommand(f) { new BroadcastChannel(KEY).onmessage = (e: MessageEvent<{ cmd: 'water' | 'open' | 'toggle'; tree: number }>) => { if (e.data.cmd) f(e.data); }; },
  async onVisible(f) { document.addEventListener('visibilitychange', () => f(!document.hidden)); },
};
export const isApp = '__TAURI_INTERNALS__' in globalThis;
async function tauri(): Promise<Platform> {
  const { invoke } = await import('@tauri-apps/api/core'), { listen } = await import('@tauri-apps/api/event');
  return {
    app: true,
    load: () => invoke<(string | null)[]>('load_state'), save: (text) => invoke('save_state', { text }),
    exportFile: (name, text) => invoke<string>('export_state', { name, text }),
    letter: (sealed) => invoke<string | null>('open_letter', { sealed }),
    widget: (on) => invoke('set_widget', { on }), widgetReset: () => invoke('reset_widget'), autostart: (on) => invoke('set_autostart', { on }), notify: (title, body) => invoke('notify', { title, body }),
    async onCommand(f) { await listen<{ cmd: 'water' | 'open' | 'toggle'; tree: number }>('widget-command', (e) => f(e.payload)); },
    async onVisible(f) { document.addEventListener('visibilitychange', () => f(!document.hidden)); await listen<boolean>('main-visible', (e) => f(e.payload)); },
  };
}
export const getPlatform = (): Promise<Platform> => (isApp ? tauri() : Promise.resolve(browser));
export const CHANNEL = KEY;
