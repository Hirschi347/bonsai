import PROBEN from './proben.json';
import { PIECES, type Instr, type Note, type PieceId } from './musik';
/** Spielt kurze Aufnahmen aus public/toene, die Musik daraus und die Umgebung. Quellen stehen in CREDITS.md. */
export type SoundName = 'schere' | 'holz' | 'tuer' | 'erde' | 'knack' | 'bruch' | 'gut' | 'draht' | 'papier' | 'muenze' | 'tropfen' | 'finger_trocken' | 'finger_feucht' | 'finger_nass' | 'glocke' | 'bambus' | 'wasser';
type Bus = 'music' | 'sound' | 'ambient';
const FILES = Object.keys(PROBEN), MIDI = Object.fromEntries(Object.entries(PROBEN as Record<string, { midi?: number }>).filter(([, v]) => v.midi).map(([k, v]) => [k, v.midi!]));
const variants = (n: string) => FILES.filter((f) => f.replace(/\d+$/, '') === n);
/** Eigenes Lesen der Dateien, damit es in jeder Web-Ansicht ohne Zusatzpakete geht: PCM, 16 Bit. */
export function parseWav(buf: ArrayBuffer): { rate: number; data: Float32Array } {
  const v = new DataView(buf); let p = 12, rate = 24000, ch = 1, data = new Float32Array(0);
  while (p + 8 <= v.byteLength) { const id = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3)), n = v.getUint32(p + 4, true); if (id === 'fmt ') { ch = v.getUint16(p + 10, true); rate = v.getUint32(p + 12, true); } if (id === 'data') { const k = Math.floor(Math.min(n, v.byteLength - p - 8) / 2 / ch); data = new Float32Array(k); for (let i = 0; i < k; i++) data[i] = v.getInt16(p + 8 + i * 2 * ch, true) / 32768; } p += 8 + n + (n & 1); }
  return { rate, data };
}
/** Der Ton mit der nächsten Tonhöhe, etwas schneller oder langsamer abgespielt. */
export function pickNote(i: Instr, m?: number): { file: string; rate: number } {
  if (m === undefined) return { file: i, rate: 1 };
  const f = variants(i).sort((a, b) => Math.abs(MIDI[a]! - m) - Math.abs(MIDI[b]! - m))[0]!; return { file: f, rate: 2 ** ((m - MIDI[f]!) / 12) };
}
/** Hängt eine Note an einen Ausgang. Auch die technische Prüfung der Musik nutzt genau das. */
export function voice(c: BaseAudioContext, out: AudioNode, buf: AudioBuffer, rate: number, n: Note, at: number): AudioBufferSourceNode {
  const s = c.createBufferSource(), a = c.createGain(); s.buffer = buf; s.playbackRate.value = rate; const len = Math.min(n.d ?? 99, buf.duration / rate);
  if (n.i === 'floete') { a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(n.g, at + 0.18); a.gain.setValueAtTime(n.g, Math.max(at + 0.2, at + len - 0.9)); a.gain.linearRampToValueAtTime(0, at + len); } else a.gain.setValueAtTime(n.g, at);
  s.connect(a).connect(out); s.start(at); s.stop(at + len + 0.02); return s;
}
export class Sound {
  volMusic = 0.5; volSound = 0.6; volAmbient = 0.5; music = true; sound = true; ambientOn = true;
  private c: AudioContext | null = null; private bus!: Record<Bus, GainNode>; private bufs = new Map<string, AudioBuffer>(); private noise!: AudioBuffer; private last = new Map<string, string>();
  private loops = new Map<string, GainNode>(); private pour: { g: GainNode; dry: GainNode; wet: GainNode } | null = null; private pourOn = false; private nextBird = 0; private nextDeco = 0; private paused = false;
  private piece: PieceId | null = null; private want: PieceId | null = null; private fade: GainNode | null = null; private base = 0; private cursor = 0; private pos: Record<PieceId, number> = { laden: 0, tokonoma: 0 }; private startAt = 0;
  /** Wird kurz nach dem Start gerufen, solange niemand wartet. So stockt der erste Klick nicht. */
  prepare(): void {
    if (this.c) return; try { this.c = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.c; this.bus = { music: c.createGain(), sound: c.createGain(), ambient: c.createGain() }; const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 6; lim.connect(c.destination); for (const b of Object.values(this.bus)) { b.gain.value = 0; b.connect(lim); }
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.setVolume(); void this.load(); setInterval(() => this.beat(), 300);
  }
  private async load(): Promise<void> { for (let i = 0; i < FILES.length; i += 6) await Promise.all(FILES.slice(i, i + 6).map(async (f) => { try { const w = parseWav(await (await fetch(`/toene/${f}.wav`)).arrayBuffer()); if (!w.data.length) return; const b = this.c!.createBuffer(1, w.data.length, w.rate); b.getChannelData(0).set(w.data); this.bufs.set(f, b); } catch (e) { console.warn('Ton fehlt:', f, e); } })); }
  get ready(): number { return this.bufs.size; }
  get state(): { ctx: string; piece: PieceId | null; pos: number; gains: Record<Bus, number>; pouring: boolean } { return { ctx: this.c?.state ?? 'aus', piece: this.piece, pos: this.piece && this.c ? this.where() : 0, gains: { music: this.bus?.music.gain.value ?? 0, sound: this.bus?.sound.gain.value ?? 0, ambient: this.bus?.ambient.gain.value ?? 0 }, pouring: this.pourOn }; }
  /** Töne sind erst nach dem ersten Klick erlaubt. */
  start(): void { this.prepare(); if (this.c?.state === 'suspended' && !this.paused) void this.c.resume(); }
  setVolume(): void { if (!this.c) return; const t = this.c.currentTime, f = (on: boolean, v: number) => (on ? v * v * 1.6 : 0); this.bus.music.gain.setTargetAtTime(f(this.music, this.volMusic), t, 0.08); this.bus.sound.gain.setTargetAtTime(f(this.sound, this.volSound), t, 0.05); this.bus.ambient.gain.setTargetAtTime(f(this.ambientOn, this.volAmbient), t, 0.08); }
  async pause(p: boolean): Promise<void> { this.paused = p; if (p) this.pouring(false, true); if (this.c) await (p ? this.c.suspend() : this.c.resume()); }
  private raw(file: string, at: number, g: number, rate = 1, out: AudioNode = this.bus.sound): void { const b = this.bufs.get(file); if (b) voice(this.c!, out, b, rate, { t: 0, i: 'koto', g }, at); }
  /** Spielt genau eine Aufnahme, zum Anhören. */
  file(f: string): void { if (this.c) this.raw(f, this.c.currentTime + 0.01, 0.8); }
  /** Nie zweimal hintereinander dieselbe Fassung. */
  private vary(n: string): string { const l = variants(n), f = l.length > 1 ? l.filter((x) => x !== this.last.get(n)) : l, p = f[Math.floor(Math.random() * f.length)]!; this.last.set(n, p); return p; }
  play(n: SoundName): void {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime + 0.005, r = 0.97 + Math.random() * 0.06;
    if (n === 'gut') [62, 69, 74].forEach((m, i) => { const q = pickNote('koto', m); this.raw(q.file, t + i * 0.14, 0.34, q.rate); });
    else if (n === 'muenze') { this.raw('holz2', t, 0.4, 1.2); this.raw('glocke2', t + 0.05, 0.22, 1.5); }
    else if (n === 'glocke') this.raw(this.vary('glocke'), t, 0.3, r, this.bus.ambient); else if (n === 'bambus') this.raw('bambus', t, 0.5, r, this.bus.ambient);
    else if (n === 'wasser') for (let i = 0; i < 4; i++) this.raw(this.vary('tropfen'), t + i * 0.23 + Math.random() * 0.1, 0.22, r * 0.9, this.bus.ambient);
    else this.raw(this.vary(n), t, { finger_trocken: 0.85, finger_feucht: 0.85, finger_nass: 0.8 }[n as string] ?? 0.8, r);
  }
  /** Läuft, solange Wasser fließt. wet mischt den Klang von trockener zu nasser Erde. */
  pouring(on: boolean, quiet = false, wet = 0): void {
    if (!this.c) return; const c = this.c, t = c.currentTime;
    if (on && !this.pour) {
      const a = this.bufs.get('giessen_trocken'), b = this.bufs.get('giessen_nass'); if (!a || !b) return;
      const g = c.createGain(), dry = c.createGain(), wt = c.createGain(); g.gain.value = 0; for (const [q, o] of [[a, dry], [b, wt]] as const) { const s = c.createBufferSource(); s.buffer = q; s.loop = true; s.connect(o).connect(g); s.start(0, Math.random() * q.duration); } g.connect(this.bus.sound); this.pour = { g, dry, wet: wt };
    }
    if (!this.pour) return; const w = Math.max(0, Math.min(1, wet));
    if (on) { this.pour.dry.gain.setTargetAtTime(Math.cos(w * 1.57), t, 0.15); this.pour.wet.gain.setTargetAtTime(Math.sin(w * 1.57), t, 0.15); }
    if (on !== this.pourOn) { this.pour.g.gain.setTargetAtTime(on ? 0.75 : 0, t, on ? 0.16 : 0.07); if (!on && !quiet) [0.16, 0.42, 0.78].forEach((d, i) => this.raw(this.vary('tropfen'), t + d + Math.random() * 0.05, 0.5 - i * 0.13, 0.95 + Math.random() * 0.1)); }
    this.pourOn = on;
  }
  private loop(id: string, level: number, make: (g: GainNode) => void): void { const c = this.c!; let g = this.loops.get(id); if (!g) { if (level <= 0) return; g = c.createGain(); g.gain.value = 0; g.connect(this.bus.ambient); make(g); this.loops.set(id, g); } g.gain.setTargetAtTime(level, c.currentTime, 1.2); }
  /** Umgebung je nach Raum, Wetter und Zeit. Wird etwa einmal pro Sekunde gerufen. */
  ambient(o: { outside: number; rain: boolean; summer: boolean; night: boolean; winter: boolean; deco: string[] }): void {
    if (!this.c || this.c.state !== 'running') return; const c = this.c, t = c.currentTime;
    const nz = (f: number, q: number, type: BiquadFilterType, lfo: number, depth: number) => (g: GainNode) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = lfo; lg.gain.value = depth; l.connect(lg).connect(b.frequency); l.start(); s.connect(b).connect(g); s.start(); };
    this.loop('wind', (o.winter ? 0.14 : 0.09) * o.outside, nz(330, 1.1, 'bandpass', 0.11, 170));
    this.loop('regen', o.rain ? 0.16 * (0.35 + 0.65 * o.outside) : 0, nz(5200, 0.4, 'bandpass', 0.3, 500));
    this.loop('zikaden', o.summer && !o.rain && !this.piece ? 0.03 * o.outside : 0, (g) => { const am = c.createGain(); am.gain.value = 0.5; const l = c.createOscillator(); l.type = 'sine'; l.frequency.value = 23; const lg = c.createGain(); lg.gain.value = 0.45; l.connect(lg).connect(am.gain); l.start(); const sl = c.createOscillator(), sg = c.createGain(); sl.frequency.value = 0.16; sg.gain.value = 0.35; const slow = c.createGain(); slow.gain.value = 0.6; sl.connect(sg).connect(slow.gain); sl.start(); for (const f of [4150, 4420, 5030]) { const s = c.createOscillator(); s.type = 'triangle'; s.frequency.value = f; s.connect(am); s.start(); } am.connect(slow).connect(g); });
    if (t > this.nextBird) { this.nextBird = t + 6 + Math.random() * 14; if (!o.night && !o.rain && !o.winter && o.outside > 0.5 && !this.piece) this.bird(t); }
    if (o.deco.length && t > this.nextDeco) { if (this.nextDeco) this.play(o.deco[Math.floor(Math.random() * o.deco.length)] as SoundName); this.nextDeco = t + 9 + Math.random() * 16; }
  }
  private bird(t: number): void { const c = this.c!, f = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) { const o = c.createOscillator(), a = c.createGain(), at = t + i * 0.16; o.frequency.setValueAtTime(f * (1 + (i % 2) * 0.12), at); o.frequency.exponentialRampToValueAtTime(f * (1.25 - (i % 3) * 0.15), at + 0.1); a.gain.setValueAtTime(0.0001, at); a.gain.exponentialRampToValueAtTime(0.03, at + 0.025); a.gain.exponentialRampToValueAtTime(0.0001, at + 0.11); o.connect(a).connect(this.bus.ambient); o.start(at); o.stop(at + 0.15); } }
  /* ---------- Musik ---------- */
  private where(): number { return (((this.c!.currentTime - this.base) % PIECES[this.piece!].length) + PIECES[this.piece!].length) % PIECES[this.piece!].length; }
  /** Wechselt weich: Das alte Stück ist ganz still, bevor das neue beginnt. */
  playMusic(id: PieceId | null): void { this.want = id; this.beat(); }
  private beat(): void {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime;
    if (this.piece && this.piece !== this.want) { this.pos[this.piece] = this.where(); const f = this.fade!; f.gain.cancelScheduledValues(t); f.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => f.disconnect(), 2600); this.piece = null; this.startAt = t + 1.9; }
    if (!this.piece && this.want && t >= this.startAt && this.bufs.size >= FILES.length * 0.9) {
      this.piece = this.want; const p = PIECES[this.piece], from = this.pos[this.piece]; this.fade = c.createGain(); this.fade.gain.setValueAtTime(0, t); this.fade.gain.linearRampToValueAtTime(1, t + 1.6); this.fade.connect(this.bus.music); this.base = t + 0.15 - from; const k = p.notes.findIndex((n) => n.t >= from); this.cursor = k < 0 ? p.notes.length : k;
    }
    if (!this.piece) return; const p = PIECES[this.piece];
    for (;;) { const n = p.notes[this.cursor % p.notes.length]!, at = this.base + n.t + Math.floor(this.cursor / p.notes.length) * p.length; if (at > t + 2.2) break; this.cursor++; if (at < t - 0.05) continue; const q = pickNote(n.i, n.m), b = this.bufs.get(q.file); if (b) voice(c, this.fade!, b, q.rate, n, Math.max(t, at)); }
  }
}
