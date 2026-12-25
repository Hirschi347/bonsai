import { GROW_EVERY, GROW_SEASON, ITEM, MAX_SEGS, SPECIES, TICKS_PER_DAY } from '../config/balance';
import { clamp, rand, range } from './rng';
import { days, seasonOf } from './time';
import type { Seg, Tree } from './types';

export const childrenMap = (segs: Seg[]): Map<number, Seg[]> => {
  const m = new Map<number, Seg[]>();
  for (const s of segs) { const c = m.get(s.p); if (c) c.push(s); else m.set(s.p, [s]); }
  return m;
};
export const byId = (segs: Seg[]) => new Map(segs.map((s) => [s.id, s]));

export interface Node { x: number; y: number; z: number; x0: number; y0: number; z0: number; a: number; yaw: number }
/** Berechnet die Lage aller Segmente. y zeigt nach oben, Einheit ist ein Werkstatt-Pixel. */
export function layout(t: Tree, rot = t.rot): Map<number, Node> {
  const out = new Map<number, Node>();
  for (const s of t.segs) {
    const p = out.get(s.p);
    const a = (p?.a ?? 0) + s.a, yaw = (p?.yaw ?? 0) + s.y;
    const x0 = p?.x ?? 0, y0 = p?.y ?? 0, z0 = p?.z ?? 0, h = Math.sin(a) * s.l;
    out.set(s.id, { x0, y0, z0, x: x0 + h * Math.cos(yaw + rot), y: y0 + Math.cos(a) * s.l, z: z0 + h * Math.sin(yaw + rot), a, yaw });
  }
  return out;
}
export const trunkOf = (t: Tree) => t.segs.filter((s) => s.g === 0);
export const trunkLen = (t: Tree) => trunkOf(t).reduce((n, s) => n + s.l, 0);

export function newSeg(t: Tree, s: Partial<Seg> & { p: number; g: number }): Seg {
  const seg: Seg = { id: t.nextId++, a: 0, y: 0, l: 0.6, t: 0.8, tip: true, goal: 0, leaf: 0.15, dens: 0.72, buds: 0, scar: 0, wound: 0, ...s };
  t.segs.push(seg);
  return seg;
}
export function sprout(t: Tree): void {
  if (t.segs.length) return;
  newSeg(t, { p: -1, g: 0, l: 4, t: 1.2, a: range(t, -0.12, 0.12), leaf: 0.5 });
}

/** So stark lenkt ein gewählter Stil neue Triebe. Die Form selbst macht der Spieler mit Schere und Draht. */
const PULL = 0.22;
/** Wohin der Stamm von sich aus wachsen möchte. */
function trunkAim(t: Tree, i: number): number {
  const sp = SPECIES[t.species], ph = (t.seed % 628) / 100, side = t.seed & 1 ? 1 : -1;
  const wave = Math.sin(i * 1.15 + ph * 0.5) * sp.curve * (1 - i * 0.035) * side;
  const goal = { chokkan: 0, hokidachi: 0, moyogi: wave, shakan: side * 0.5, fukinagashi: side * 0.5, kengai: side * 1.6 }[t.style ?? 'moyogi'];
  return wave + (goal - wave) * PULL;
}

function addBranch(t: Tree, on: Seg, onAbs: number, idx: number, hf: number): void {
  const sp = SPECIES[t.species], k = idx + (t.seed % 2);
  const yaw = [0, Math.PI, 0.5 * Math.PI, Math.PI, 0, -0.5 * Math.PI][k % 6]! + range(t, -0.4, 0.4);
  let ang = sp.branchAngle * (1 - 0.5 * hf) + range(t, -0.14, 0.14);
  if (t.style === 'hokidachi') ang += (0.62 * (1 - 0.4 * hf) - ang) * PULL;
  const goal = sp.spread * (1 - 0.7 * hf) * range(t, 0.82, 1.14);
  // Der Ast soll absolut in Richtung yaw zeigen; bei hängendem Stamm wächst er wieder nach oben.
  newSeg(t, { p: on.id, g: 1, a: ang - onAbs, y: yaw, goal, t: 0.9 });
}

/** Ein Wachstumsschritt von 6 Stunden. rate enthält bereits die Pflegequalität. */
export function growTree(t: Tree, tick: number, rate: number): void {
  if (!t.segs.length || rate <= 0) return;
  const sp = SPECIES[t.species], season = seasonOf(tick), dt = GROW_EVERY / TICKS_PER_DAY;
  const tropical = !sp.outdoor;
  const v = dt * rate * (tropical ? 0.55 + 0.5 * GROW_SEASON[season] : GROW_SEASON[season]);
  const potThick = ITEM[t.pot]?.pot?.thick ?? 1;
  const kids = childrenMap(t.segs), map = byId(t.segs);
  const abs = new Map<number, number>(), dist = new Map<number, number>(), idx = new Map<number, number>();
  for (const s of t.segs) {
    const same = map.get(s.p)?.g === s.g;
    abs.set(s.id, (abs.get(s.p) ?? 0) + s.a);
    dist.set(s.id, (same ? dist.get(s.p)! : 0) + s.l);
    idx.set(s.id, same ? idx.get(s.p)! + 1 : 0);
  }
  const room = () => t.segs.length < MAX_SEGS;
  const tl = trunkLen(t);
  const deciduousRest = !sp.evergreen && season === 'winter';

  for (const s of [...t.segs]) {
    if (s.jin) continue;
    const i = idx.get(s.id)!, A = abs.get(s.id)!;
    // Längenwachstum an den Spitzen
    if (s.tip) {
      if (s.g === 0) {
        const left = t.heightGoal * (t.style === 'kengai' ? 1.3 : 1) - tl;
        if (left > 0.3) s.l += Math.max(0.05, left / 26) * v;
        const node = sp.node * Math.max(0.45, 1 - i * 0.045) * (0.9 + ((t.seed >> (i % 8)) & 3) * 0.07);
        if (s.l >= node && left > 2 && room()) {
          s.tip = false;
          newSeg(t, { p: s.id, g: 0, a: clamp(trunkAim(t, i + 1) - A, -0.75, 0.75) + range(t, -0.05, 0.05), t: Math.max(0.8, s.t * 0.7), leaf: 0.4 });
          const hf = tl / t.heightGoal;
          if (hf > sp.clear) {
            addBranch(t, s, A, i, hf);
            if (rand(t) < 0.45) addBranch(t, s, A, i + 1, Math.min(0.95, hf + 0.05));
          }
        }
      } else if (s.goal > 0) {
        const dl = Math.min(s.goal, Math.max(0.25, s.goal / (s.shoot ? 9 : 15)) * v);
        s.l += dl; s.goal -= dl;
        const node = s.shoot ? 8 : s.g === 1 ? 7 : 5.5;
        if (s.l >= node && s.goal > 1.5 && room()) {
          s.tip = false;
          const aim = s.shoot ? 0.35 * Math.sign(A || 1) : sp.branchTip;
          const next = newSeg(t, { p: s.id, g: s.g, a: clamp((aim * (A < 0 ? -1 : 1) - A) * 0.3, -0.28, 0.28) + range(t, -0.2, 0.2), y: range(t, -0.22, 0.22), goal: s.goal, t: 0.8, ...(s.shoot ? { shoot: true } : {}) });
          s.goal = 0;
          if (s.g < 3 && !s.shoot && (s.g === 1 ? i >= 1 : rand(t) < 0.35)) {
            const sd = (i + s.id) % 2 ? 1 : -1;
            newSeg(t, { p: s.id, g: s.g + 1, a: range(t, -0.4, -0.05) * Math.sign(A || 1), y: sd * range(t, 0.6, 1.1), goal: (next.goal + 9) * 0.42 * range(t, 0.8, 1.25), t: 0.7 });
          }
        }
      } else if (t.phase >= 3 && !deciduousRest && !s.shoot && room() && rand(t) < 0.045 * v * (days(tick - t.lastPrune) > 6 ? 1 : 0.15)) {
        // Ohne Schnitt schießen lange Triebe aus der Form.
        s.tip = false;
        newSeg(t, { p: s.id, g: Math.min(3, s.g + 1), a: range(t, -0.7, -0.2) * Math.sign(A || 1), y: range(t, -0.5, 0.5), goal: range(t, 14, 26), t: 0.7, shoot: true });
      }
    }
    // Knospen nach einem Schnitt treiben aus und verzweigen
    if (s.buds > 0 && !deciduousRest && room() && rand(t) < 0.3 * v) {
      s.buds--;
      const sd = s.buds % 2 ? 1 : -1;
      if (s.g === 0 && !t.segs.some((x) => x.g === 0 && x.tip)) {
        newSeg(t, { p: s.id, g: 0, a: clamp(trunkAim(t, i + 1) - A, -0.6, 0.6), t: Math.max(1, s.t * 0.5) });
      } else if (s.g === 0) {
        // Am Stamm treibt höchstens ein neuer Ast je Stelle, und er wächst nach außen.
        if ((kids.get(s.id) ?? []).filter((k) => k.g > 0).length < 2) newSeg(t, { p: s.id, g: 1, a: sp.branchAngle * range(t, 0.6, 0.85) - A, y: (sd > 0 ? 0 : Math.PI) + range(t, -0.6, 0.6), goal: sp.spread * 0.45, t: 0.7 });
      } else newSeg(t, { p: s.id, g: Math.min(3, s.g + 1), a: range(t, -0.35, 0.25), y: sd * range(t, 0.4, 0.95), goal: range(t, 6, 12), t: 0.7 });
    }
    // Laub sitzt außen und am Licht, innen wird es kahl
    const c = kids.get(s.id), outer = !c?.some((k) => k.g === s.g) || s.goal > 0;
    const want = s.g === 0 ? (t.ripe < 16 || outer ? 0.8 : 0) : s.g === 1 ? (outer || i >= 2 ? s.dens : t.ripe < 25 ? 0.4 : 0) : s.shoot ? 0.38 : s.dens;
    s.leaf += clamp(want - s.leaf, -0.12, 0.09) * clamp(v * 2.2, 0, 1);
    // Wunden schließen sich
    if (s.wound > 0) {
      const heal = dt / (s.paste ? 9 : 22);
      s.wound = Math.max(0, s.wound - heal);
      if (!s.paste && s.wound > 0.4) s.scar = Math.min(0.5, s.scar + dt * 0.015);
    }
  }

  // Dickenwachstum: Jeder Abschnitt trägt, was über ihm wächst.
  const beyond = new Map<number, number>();
  for (let i = t.segs.length - 1; i >= 0; i--) {
    const s = t.segs[i]!;
    const b = (beyond.get(s.id) ?? 0) + s.l;
    beyond.set(s.id, b);
    beyond.set(s.p, (beyond.get(s.p) ?? 0) + b);
  }
  const total = beyond.get(t.segs[0]!.id) ?? 1, age = clamp(t.ripe / sp.mature, 0, 1);
  const old = 1 + clamp((t.ripe - sp.mature) / 160, 0, 0.3);
  const m2 = byId(t.segs);
  for (const s of t.segs) {
    if (s.jin) continue;
    const b = beyond.get(s.id)!, share = b / total;
    let goal: number, tau: number;
    if (s.g === 0) {
      goal = sp.girth * old * (0.13 + 0.87 * Math.pow(share, 0.62)) * (0.06 + 0.94 * Math.pow(age, 0.85)) * (0.72 + 0.28 * Math.min(1.4, potThick));
      tau = 9 / clamp(potThick, 0.3, 1.6);
    } else {
      goal = 0.8 + sp.girth * 0.3 * Math.sqrt(b / (b + 90)) * old;
      tau = 14;
    }
    const parent = m2.get(s.p);
    if (parent) goal = Math.min(goal, parent.t * 0.96);
    if (goal > s.t) s.t += (goal - s.t) * clamp(v / tau, 0, 1);
  }
}
