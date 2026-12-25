import { SPECIES, WIRE, type SpeciesId } from '../config/balance';
import { layout, type Node } from '../sim/growth';
import { clamp, hash } from '../sim/rng';
import { yearPos } from '../sim/time';
import type { Seg, Tree } from '../sim/types';
import { BARK, BLOSSOM, BROWNED, DEADWOOD, LEAF, MOSS, WIRE_COL, YELLOWED } from './palette';
import { Buf, type Col } from './pixel';
import { potSize } from './pot';

export interface TreeView { scale: number; tick: number; wind: number; time: number; hot?: Set<number> | null; pick?: number | null; ghost?: boolean }
/** Laubmenge und Färbung über das Jahr. */
export function leafState(sp: SpeciesId, tick: number): { amount: number; autumn: number; fresh: number; blossom: number; fall: number } {
  const y = yearPos(tick) * 4;
  if (SPECIES[sp].evergreen) return { amount: 1, autumn: 0, fresh: y < 0.9 ? 1 - Math.abs(y - 0.45) / 0.45 : 0, blossom: 0, fall: 0 };
  const cherry = sp === 'kirsche', out = cherry ? 0.45 : 0.08;
  const amount = y < out ? 0 : y < out + 0.45 ? (y - out) / 0.45 : y < 2.62 ? 1 : y < 2.98 ? 1 - (y - 2.62) / 0.36 : 0;
  return { amount, autumn: clamp((y - 2.02) / 0.42, 0, 1), fresh: clamp(1.15 - y, 0, 1), blossom: cherry ? clamp(1 - Math.abs(y - 0.32) / 0.38, 0, 1) * (y < 0.72 ? 1 : 0) : 0, fall: y > 2.5 && y < 3 ? 1 : cherry && y > 0.4 && y < 0.8 ? 1 : 0 };
}

type Stamp = [number, number, number][];
const L: Record<SpeciesId | 'bluete', Stamp[]> = {
  ficus: [[[0, 0, 0], [1, 0, 1], [2, 0, 0], [1, 1, -1], [0, 1, -1]], [[0, 0, 1], [1, 0, 0], [1, 1, 0], [2, 1, -1]], [[0, 0, 0], [0, 1, 0], [1, 1, -1], [-1, 0, 1]]],
  ulme: [[[0, 0, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, -1]], [[0, 0, 0], [1, 1, -1]]],
  wacholder: [[[0, 0, 0], [0, -1, 1], [1, 0, -1]], [[0, 0, 0], [0, -1, 0], [0, -2, 1]], [[0, 0, 0], [1, -1, 1], [1, 0, 0], [-1, 0, -1]]],
  ahorn: [[[0, 0, 0], [-1, 0, 0], [1, 0, 0], [0, -1, 1], [-1, 1, -1], [1, 1, -1]], [[0, 0, 0], [-1, -1, 0], [1, -1, 1], [0, 1, -1]], [[0, 0, 0], [-1, 0, 0], [1, 0, 1], [0, 1, 0]]],
  ginkgo: [[[-1, -1, 0], [0, -1, 1], [1, -1, 0], [0, 0, 0], [0, 1, -2]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], [1, -1, 0]], [[0, -1, 1], [1, -1, 0], [0, 0, 0], [1, 0, 0]]],
  kiefer: [[[0, 0, -1], [-1, -1, 0], [-2, -2, 0], [0, -1, 1], [0, -2, 0], [1, -1, 0], [2, -2, 1]], [[0, 0, -1], [-1, -1, 0], [-2, -1, 0], [0, -1, 0], [1, -2, 1], [1, -1, 0], [2, -1, 0]], [[0, 0, -1], [0, -1, 0], [-1, -2, 1], [1, -1, 0], [2, -2, 0], [-2, 0, -1]]],
  kirsche: [[[0, 0, 0], [1, 0, 1], [0, 1, -1]], [[0, 0, 1], [1, 1, 0], [0, 1, -1], [-1, 0, 0]], [[0, 0, 0], [0, 1, 0]]],
  bluete: [[[0, 0, -2], [-1, 0, 0], [1, 0, 0], [0, -1, 1], [0, 1, 0]], [[0, 0, 0], [1, 0, 1], [0, 1, -1], [1, 1, 0]], [[0, 0, 1], [1, 0, 0]]],
};
const PAD: Record<SpeciesId, { r: number; flat: number; n: number; lift: number }> = {
  ficus: { r: 6.4, flat: 0.72, n: 1, lift: 0.35 }, ulme: { r: 5.8, flat: 0.7, n: 1.5, lift: 0.3 }, wacholder: { r: 5.6, flat: 0.66, n: 1.35, lift: 0.4 }, ahorn: { r: 6.6, flat: 0.52, n: 0.9, lift: 0.2 },
  ginkgo: { r: 5.8, flat: 0.86, n: 0.95, lift: 0.25 }, kiefer: { r: 5.8, flat: 0.5, n: 0.8, lift: 0.5 }, kirsche: { r: 6.2, flat: 0.74, n: 1.05, lift: 0.3 },
};
interface Dot { x: number; y: number; light: number; st: number; k: number; id: number }
interface Cluster { x: number; y: number; z: number; rx: number; ry: number; id: number; leaf: number; seg: Seg; n: Node; grp: number }
interface Geo { pos: Map<number, Node>; chains: { segs: Seg[]; z: number; grp: number }[]; clusters: Cluster[]; groups: { id: number; z: number; dots: Dot[]; cl: Cluster[] }[]; height: number; minY: number }
const cache = new WeakMap<Tree, { key: string; geo: Geo }>();

function build(t: Tree): Geo {
  const pos = layout(t), pad = PAD[t.species], map = new Map(t.segs.map((s) => [s.id, s]));
  const grp = new Map<number, number>(), chains: Geo['chains'] = [], chainOf = new Map<number, Geo['chains'][0]>();
  let height = 0, minY = 0;
  for (const s of t.segs) {
    const p = map.get(s.p), n = pos.get(s.id)!; height = Math.max(height, n.y); minY = Math.min(minY, n.y);
    grp.set(s.id, s.g === 0 ? 0 : p && p.g > 0 ? grp.get(p.id)! : s.id);
    const c = p && p.g === s.g ? chainOf.get(p.id) : undefined;
    if (c && c.segs[c.segs.length - 1] === p) { c.segs.push(s); chainOf.set(s.id, c); } else { const nc = { segs: [s], z: 0, grp: grp.get(s.id)! }; chains.push(nc); chainOf.set(s.id, nc); }
  }
  const young = clamp(0.4 + t.ripe / 34, 0.4, 1), clusters: Cluster[] = [];
  for (const s of t.segs) {
    if (s.leaf < 0.08 || s.jin) continue;
    const n = pos.get(s.id)!, parts = s.l > 5 && s.g > 0 ? [1, 0.45] : [1];
    for (const f of parts) {
      const r = pad.r * young * (0.5 + 0.62 * s.leaf) * (s.shoot ? 0.5 : s.g === 0 && t.ripe > 20 ? 1.15 : 1) * (0.88 + hash(s.id, t.seed & 255) * 0.3);
      clusters.push({ x: n.x0 + (n.x - n.x0) * f, y: n.y0 + (n.y - n.y0) * f + r * pad.lift, z: n.z0 + (n.z - n.z0) * f, rx: r * 1.22, ry: Math.max(1, r * pad.flat), id: s.id * 3 + (f < 1 ? 1 : 0), leaf: s.leaf, seg: s, n, grp: grp.get(s.id)! });
    }
  }
  const gm = new Map<number, Cluster[]>();
  for (const c of clusters) { const a = gm.get(c.grp); if (a) a.push(c); else gm.set(c.grp, [c]); }
  const groups = [...gm].map(([id, cl]) => {
    const dots: Dot[] = [];
    for (const c of cl) {
      const n = Math.ceil(c.rx * c.ry * 0.62 * pad.n * (0.5 + 0.6 * c.leaf)) + 2;
      for (let i = 0; i < n; i++) {
        const a = hash(c.id, i, t.seed) * 6.283, q = Math.sqrt(hash(c.id, i, 91)) * 1.04, u = Math.cos(a) * q, v = Math.sin(a) * q;
        const x = c.x + u * c.rx, y = c.y + v * c.ry;
        let light = -0.42 * u + 0.78 * v + (hash(c.id, i, 17) - 0.5) * 0.42;
        for (const o of cl) if (o !== c && o.y > c.y + 1) { const ox = (x - o.x) / o.rx, oy = (y - o.y + o.ry * 0.9) / (o.ry * 1.3); if (ox * ox + oy * oy < 1) { light -= 0.42; break; } }
        dots.push({ x, y, light, st: Math.floor(hash(c.id, i, 33) * 3), k: hash(c.id, i, 55), id: c.id });
      }
    }
    dots.sort((a, b) => a.light - b.light || a.y - b.y);
    return { id, z: id === 0 ? 1 : cl.reduce((s, c) => s + c.z, 0) / cl.length, dots, cl };
  });
  const gz = new Map(groups.map((g) => [g.id, g.z]));
  for (const c of chains) c.z = c.grp === 0 ? 0 : (gz.get(c.grp) ?? 0.5);
  return { pos, chains, clusters, groups, height, minY };
}
function geometryKey(t: Tree): string {
  let cs = 0; for (const s of t.segs) cs = (cs * 31 + s.a * 997 + s.y * 131 + s.l * 17 + s.leaf * 7 + (s.w ? 3 : 0) + s.id) % 1e9;
  return `${cs.toFixed(3)}|${t.rot.toFixed(3)}|${t.segs.length}|${Math.floor(t.ripe * 2)}`;
}
export function geometry(t: Tree): Geo {
  const key = geometryKey(t);
  const hit = cache.get(t); if (hit?.key === key) return hit.geo;
  const geo = build(t); cache.set(t, { key, geo }); return geo;
}

function barkTone(sp: SpeciesId, s: number, u: number, age: number, seed: number): number {
  const a = 0.25 + age * 0.75, S = Math.floor(s), U = Math.floor((u + 1) * 4);
  switch (sp) {
    case 'ficus': return S % 5 === 0 && hash(S, U, seed) < 0.4 ? -0.6 * a : hash(S >> 1, U >> 1, seed) < 0.12 ? 0.6 : 0;
    case 'ulme': return hash(S >> 1, U >> 1, seed) < 0.24 * a ? 0.95 : hash(S >> 1, U, seed + 3) < 0.16 ? -0.6 : 0;
    case 'wacholder': return (hash(U, S >> 3, seed) - 0.5) * 2 * a;
    case 'ahorn': return hash(U, S >> 4, seed) < 0.22 ? -0.45 * a : 0;
    case 'ginkgo': return (hash(U, S >> 2, seed) - 0.42) * 1.7 * a;
    case 'kiefer': { const off = (S >> 2) % 2, plate = (U + off * 2) % 3 === 0 || S % 5 === 0; return plate ? -1.15 * a : hash(S >> 2, U >> 1, seed) * 0.8 * a; }
    case 'kirsche': return S % 4 === 0 && hash(S, seed) < 0.75 ? (hash(S, U >> 1, seed) < 0.7 ? 0.95 * a : -0.5) : 0;
  }
}

/* Der Wind läuft in einer Schleife. Jedes ihrer Bilder wird pro Baum nur einmal gezeichnet und gilt, bis sich am Baum etwas ändert. */
const BREEZE = 16, LOOP = (2 * Math.PI) / 1.3;
interface Sprite { x: number; y: number; buf: Buf }
const sprites = new WeakMap<Tree, { sig: string; frames: (Sprite | undefined)[] }>();
let scratch = new Buf(1, 1);
function signature(t: Tree, b: Buf, cx: number, cy: number, v: TreeView): string {
  let a = 0; for (const s of t.segs) a = (a * 31 + s.t * 911 + (s.scar + s.wound * 3) * 577 + (s.paste ? 5 : 0) + (s.jin ? 11 : 0) + (s.tip ? 23 : 0) + (s.w ? 47 : 0) + (s.shoot ? 91 : 0)) % 1e9;
  return [geometryKey(t), a.toFixed(3), v.scale, v.tick, v.wind, cx, cy, b.w, b.h, t.phase, t.ripe, t.dead, t.water <= 0 ? 2 : t.water < 15 ? 1 : 0, t.dryTicks, t.health, t.fert > 88, t.rootDamage, t.oldMoss, t.pot, t.pest ? t.pest.kind + t.pest.n : '', v.hot ? [...v.hot].join() : ''].join('|');
}
/** Zeichnet den Baum. (cx, cy) ist der Fuß des Stamms. */
export function drawTree(b: Buf, t: Tree, cx: number, cy: number, v: TreeView): Geo {
  const geo = geometry(t); if (!t.segs.length) return geo;
  const sig = signature(t, b, cx, cy, v), i = v.wind ? Math.floor(((v.time / LOOP) % 1) * BREEZE) : 0; let hit = sprites.get(t); if (hit?.sig !== sig) sprites.set(t, (hit = { sig, frames: [] }));
  let sp = hit.frames[i];
  if (!sp) {
    if (scratch.w !== b.w || scratch.h !== b.h) scratch = new Buf(b.w, b.h); else scratch.clear();
    paintTree(scratch, t, cx, cy, { ...v, time: (i / BREEZE) * LOOP });
    const d = scratch.data, w = b.w; let x0 = w, y0 = b.h, x1 = -1, y1 = -1;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < w; x++) if (d[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    const buf = new Buf(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1)); if (x1 >= 0) for (let y = 0; y < buf.h; y++) buf.data.set(d.subarray((y + y0) * w + x0, (y + y0) * w + x0 + buf.w), y * buf.w);
    sp = hit.frames[i] = { x: x0, y: y0, buf };
  }
  b.blit(sp.buf, sp.x, sp.y);
  if (v.pick !== null && v.pick !== undefined) { const n = geo.pos.get(v.pick); if (n) { const x = cx + n.x0 * v.scale, y = cy - n.y0 * v.scale; for (let j = -4; j <= 4; j++) { b.set(x + j, y - j, 0xffffffff); b.set(x + j, y - j + 1, 0xff201820); } } }
  return geo;
}
/** Holz und Laub, Bildpunkt für Bildpunkt. */
function paintTree(b: Buf, t: Tree, cx: number, cy: number, v: TreeView): Geo {
  const geo = geometry(t), k = v.scale, sp = t.species, bark = BARK[sp], age = clamp(t.ripe / 120, 0, 1), st = leafState(sp, v.tick);
  if (!t.segs.length) return geo;
  const H = Math.max(30, geo.height);
  const droop = t.dead ? 0 : t.water <= 0 ? 1 : t.water < 15 ? 0.4 : 0;
  const dry = clamp((t.dryTicks / 48 - 1.5) / 5, 0, 1), sick = clamp((55 - t.health) / 45, 0, 1), burn = t.fert > 88 ? 0.35 : 0, root = clamp(t.rootDamage / 90, 0, 1);
  const amount = t.dead ? 0 : clamp(st.amount * (1 - dry * 0.8) * (1 - sick * 0.35), 0, 1);
  const sway = (y: number, x: number) => (v.wind ? Math.sin(v.time * 1.3 + y * 0.02 + x * 0.015 + t.seed % 7) * v.wind * Math.pow(Math.max(0, y) / H, 1.6) * 2.2 : 0);
  const X = (x: number, y: number) => cx + (x + sway(y, x)) * k, Y = (y: number) => cy - y * k;
  const hot = v.hot ?? null, HOT = 0xff3b4be0 >>> 0, HOT2 = 0xff8a9af5 >>> 0;

  const wood = (segs: Seg[], back: boolean) => {
    const first = segs[0]!, pn = geo.pos.get(first.id)!, trunk = first.g === 0;
    // Stützpunkte mit weicher Kurve
    const px = [pn.x0], py = [pn.y0], pr = [first.t * (trunk ? 1.08 : 0.98)], who: Seg[] = [first];
    for (const s of segs) { const n = geo.pos.get(s.id)!; px.push(n.x); py.push(n.y); pr.push(s === segs[segs.length - 1] ? s.t * (s.tip || t.dead ? 0.55 : 0.8) : s.t * 0.95); who.push(s); }
    let arc = 0;
    for (let i = 1; i < px.length; i++) {
      const s = who[i]!, x0 = px[Math.max(0, i - 2)]!, y0 = py[Math.max(0, i - 2)]!, x1 = px[i - 1]!, y1 = py[i - 1]!, x2 = px[i]!, y2 = py[i]!, x3 = px[Math.min(px.length - 1, i + 1)]!, y3 = py[Math.min(px.length - 1, i + 1)]!;
      const len = Math.max(0.5, Math.hypot(x2 - x1, y2 - y1) * k), steps = Math.ceil(len * 3.2);
      const pal = s.jin || t.dead ? DEADWOOD : bark, red = hot?.has(s.id);
      for (let j = 0; j <= steps; j++) {
        const q = j / steps, q2 = q * q, q3 = q2 * q;
        const cr = (a: number, bb: number, c: number, d: number) => 0.5 * (2 * bb + (c - a) * q + (2 * a - 5 * bb + 4 * c - d) * q2 + (3 * bb - a - 3 * c + d) * q3);
        const dc = (a: number, bb: number, c: number, d: number) => 0.5 * (c - a + 2 * (2 * a - 5 * bb + 4 * c - d) * q + 3 * (3 * bb - a - 3 * c + d) * q2);
        const wx = cr(x0, x1, x2, x3), wy = cr(y0, y1, y2, y3); let dx = dc(x0, x1, x2, x3), dy = -dc(y0, y1, y2, y3); const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        const al = arc + len * q; let r = (pr[i - 1]! + (pr[i]! - pr[i - 1]!) * q) * k * 0.5;
        if (trunk) r *= 1 + 0.75 * Math.exp(-al / (2.2 + first.t * k * 0.28)) * clamp(t.ripe / 30, 0.2, 1);
        let nx = -dy, ny = dx;
        // Am Fuß steht der Stamm flach auf der Erde, auch wenn er schräg wächst
        if (trunk && first.p < 0 && nx > 0.2) { const w = clamp(1.25 - al / (first.t * k * 0.9), 0, 1); ny *= 1 - w; const l = Math.hypot(nx, ny); nx /= l; ny /= l; }
        const X0 = X(wx, wy), Y0 = Y(wy), m = Math.max(0, r);
        const wireOn = s.w && k > 0.5 && ((al + 100) % 4.2) < 1.5, scarOn = s.scar > 0.06 && k > 0.5 && !s.w && ((al + 100) % 4.2) < 0.6 + s.scar;
        if (m < 0.72) { b.set(Math.round(X0), Math.round(Y0), red ? HOT : wireOn ? WIRE_COL[2]! : pal[back ? 1 : m < 0.4 ? 1 : 2]!); continue; }
        for (let o = -m; o <= m + 0.01; o += 0.4) {
          const u = o / m, ln = -(nx * u * 0.62 + ny * u * 0.62) + Math.sqrt(Math.max(0, 1 - u * u)) * 0.42;
          let tone = 1.45 + ln * 2.3 + barkTone(sp, al / Math.max(0.5, k), u, age, t.seed & 63) * (m > 1.6 ? 1 : 0.3) - (back ? 1 : 0);
          if (Math.abs(u) > 0.86 && m > 1.4) tone -= nx * u + ny * u > 0 ? 1.3 : 0.1;
          if (al < 1.5 && !trunk) tone -= 0.8;
          let c = pal[clamp(Math.round(tone), 0, 4)]!;
          if (scarOn) c = pal[0]!; else if (wireOn && Math.abs(((al + 100 + u * 1.3) % 4.2) - 0.75) < 0.8) c = WIRE_COL[clamp(Math.round(1.2 + ln * 1.6), 0, 2)]!;
          if (trunk && sp === 'wacholder' && t.phase >= 5 && u > -0.35 + 0.2 * Math.sin(al * 0.12) && u < 0.2 + 0.25 * Math.sin(al * 0.09 + 1)) c = DEADWOOD[clamp(Math.round(tone + 0.6), 1, 4)]!;
          if (trunk && t.oldMoss > 0.15 && al < t.oldMoss * 16 * k && hash(Math.floor(al), Math.floor(u * 4), 5) < 0.55 * (1 - al / (17 * k)) + 0.1) c = MOSS.moos![clamp(Math.round(tone - 0.6), 0, 3)]!;
          if (red) c = tone > 2 ? HOT2 : HOT;
          b.set(Math.round(X0 + nx * o), Math.round(Y0 + ny * o), c);
        }
      }
      arc += len;
      if (s.wound > 0.05 && k > 0.5) { const n = geo.pos.get(s.id)!, r = Math.max(1, s.t * 0.34 * k); b.ellipse(X(n.x, n.y), Y(n.y), r, r, (_x, _y, u, w) => (u * u + w * w > 0.55 ? bark[1]! : s.paste ? bark[0]! : DEADWOOD[u + w < 0 ? 4 : 3]!)); }
    }
  };
  const small = k < 0.62;
  const ramps = LEAF[sp];
  const palFor = (c: number, d: Dot): Col[] => {
    const r = hash(c, 7, t.seed);
    if (d.k < dry * 1.3 || d.k < burn) return BROWNED;
    if (d.k < Math.max(root, sick * 0.7)) return YELLOWED;
    if (st.autumn > 0 && ramps.herbst.length) { const a = st.autumn * 1.5 - r * 0.45 - d.k * 0.04; if (a > 0.72 && ramps.herbst[1] && r > (sp === 'ahorn' ? 0.1 : 0.45)) return ramps.herbst[1]; if (a > 0.16) return ramps.herbst[0]!; }
    if (st.fresh > r) return ramps.fruehling;
    return SPECIES[sp].evergreen && yearPos(v.tick) > 0.78 ? ramps.winter : ramps.sommer;
  };
  const foliage = (g: Geo['groups'][0], back: boolean) => {
    const cm = new Map(g.cl.map((c) => [c.id, c]));
    // Feine Zweige tragen das Laub und zeichnen im Winter die Silhouette
    if (amount < 0.8) for (const c of g.cl) {
      if (t.ripe < 9) break;
      if (!c.seg.tip && hash(c.id, 2, t.seed) > 0.22) continue;
      const n = c.n, x = X(c.x, c.y), y = Y(c.y - c.ry * 0.5), base = Math.atan2(-(n.y - n.y0), n.x - n.x0);
      for (let i = 0; i < 3; i++) {
        if (hash(c.id, i, 12) > (c.seg.tip ? 0.72 : 0.4)) continue;
        const a = base + (i - 1) * 0.62 + (hash(c.id, i, 3) - 0.5) * 0.5 - 0.12, l = c.rx * k * (0.55 + hash(c.id, i, 4) * 0.55), mx = x + Math.cos(a) * l * 0.6, my = y + Math.sin(a) * l * 0.6;
        const col = (t.dead ? DEADWOOD : bark)[back ? 2 : hash(c.id, i, 14) < 0.5 ? 2 : 1]!;
        b.line(x, y, mx, my, col); if (k > 0.4) { b.line(mx, my, mx + Math.cos(a - 0.5) * l * 0.5, my + Math.sin(a - 0.5) * l * 0.5, col); if (i === 1) b.line(mx, my, mx + Math.cos(a + 0.45) * l * 0.45, my + Math.sin(a + 0.45) * l * 0.45, col); }
      }
    }
    const off = (c: Cluster) => { const w = v.wind ? Math.round(Math.sin(v.time * 2.6 + c.id * 1.7) * 0.62 * v.wind) * (small ? 0 : 1) : 0; return { x: X(c.x, c.y) + w, y: Y(c.y - droop * c.rx * 0.55) }; };
    const o = new Map(g.cl.map((c) => [c.id, off(c)]));
    const fill = (pal: (c: Cluster) => Col, f: number) => { for (const c of g.cl) { if (c.seg.shoot) continue; const q = o.get(c.id)!; b.ellipse(Math.round(q.x), Math.round(q.y + c.ry * k * 0.12), Math.max(1, c.rx * k * f), Math.max(0.8, c.ry * k * f), (x, y, u, w) => (u * u + w * w > 0.62 && hash(x - Math.round(q.x), y - Math.round(q.y), c.id) < 0.45 ? 0 : pal(c))); } };
    if (amount > 0.72 && sp !== 'kiefer') fill((c) => (hot?.has(c.seg.id) ? HOT : palFor(c.id, { x: 0, y: 0, light: 0, st: 0, k: 0.99, id: c.id })[0]!), 0.86);
    else if (amount > 0.72) fill((c) => (hot?.has(c.seg.id) ? HOT : palFor(c.id, { x: 0, y: 0, light: 0, st: 0, k: 0.99, id: c.id })[0]!), 0.62);
    const stamp = (d: Dot, set: Stamp[], pal: Col[], add: number) => {
      const c = cm.get(d.id)!, q = o.get(d.id)!, x = Math.round(q.x + (d.x - c.x) * k), y = Math.round(q.y - (d.y - c.y) * k), tone = 2 + d.light * 2 + add - (back ? 0.7 : 0), red = hot?.has(c.seg.id);
      const s = set[d.st]!, n = small ? (sp === 'kiefer' ? 3 : 2) : s.length;
      for (let i = 0; i < n; i++) { const e = s[i]!; b.set(x + e[0], y + e[1] + (droop && i > 1 ? 1 : 0), red ? (tone > 2 ? HOT2 : HOT) : pal[clamp(Math.round(tone + e[2] * 0.7), 0, 4)]!); }
    };
    for (const d of g.dots) if (hash(d.id, Math.floor(d.k * 999), 71) < amount * (small ? 0.75 : 1)) stamp(d, L[sp], palFor(d.id, d), 0);
    if (st.blossom > 0 && t.phase >= 3 && !t.dead) for (const d of g.dots) if (d.k < st.blossom * 0.95 && dry < 0.3) stamp(d, L.bluete, BLOSSOM, 0.85);
    if (t.pest && !small) for (const d of g.dots) if (d.k * 900 < t.pest.n) { const c = cm.get(d.id)!, q = o.get(d.id)!; const x = q.x + (d.x - c.x) * k, y = q.y - (d.y - c.y) * k; b.set(x, y, t.pest.kind === 'blattlaus' ? 0xff2a2220 : 0xff2f3fc8); b.set(x + 1, y, t.pest!.kind === 'blattlaus' ? 0xff4a3a34 : 0xff5a6ae0); }
  };
  const order = [...geo.groups.filter((g) => g.id !== 0)].sort((a, c) => a.z - c.z);
  const grpChains = (id: number) => geo.chains.filter((c) => c.grp === id).sort((a, c) => c.segs[0]!.g - a.segs[0]!.g);
  const drawn = new Set<number>([0]);
  for (const g of order) if (g.z < 0) { for (const c of grpChains(g.id)) wood(c.segs, true); foliage(g, true); drawn.add(g.id); }
  // Oberflächenwurzeln (Nebari)
  const base = t.segs[0]!.t;
  if (t.ripe > 25 && k > 0.35) for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1, l = Math.min(potSize(t.pot, k).w * 0.4 - base * k * 0.42, base * k * (0.5 + hash(t.seed, i, 8) * 0.55) * clamp(t.ripe / 70, 0.3, 1.2)), dy = (i - 2) * 0.5;
    for (let q = 0; q <= l; q += 0.5) { const r = Math.max(0.5, base * k * 0.13 * (1 - q / l)); for (let o = -r; o <= r; o += 0.5) b.set(Math.round(cx + side * (base * k * 0.42 + q)), Math.round(cy + dy + o + q * 0.05), (t.dead ? DEADWOOD : bark)[clamp(Math.round(2.4 - o - side * 0.5), 0, 4)]!); }
  }
  const trunks = geo.chains.filter((c) => c.grp === 0).sort((a, c) => c.segs[0]!.id - a.segs[0]!.id);
  for (const c of trunks) wood(c.segs, false);
  if (sp === 'ficus' && t.phase >= 4 && k > 0.35) for (const c of geo.chains) if (c.segs[0]!.g === 1 && c.segs.length > 2 && hash(c.grp, 5, t.seed) < 0.24 + age * 0.4) { const n = geo.pos.get(c.segs[1]!.id)!; if (n.y < H * 0.6) for (let y = Y(n.y); y < cy; y++) b.set(Math.round(X(n.x, n.y) + Math.sin(y * 0.13 + c.grp) * 1.2), y, bark[(y | 0) % 4 === 0 ? 1 : 2]!); }
  for (const c of geo.chains) if (c.grp !== 0 && !geo.groups.some((g) => g.id === c.grp)) wood(c.segs, false);
  const top = geo.groups.find((g) => g.id === 0);
  for (const g of order) if (!drawn.has(g.id)) { for (const c of grpChains(g.id)) wood(c.segs, false); foliage(g, false); }
  if (top) foliage(top, false);
  return geo;
}
/** Liegt das Ende dieses Stücks von vorn gesehen noch im Stamm? */
function insideTrunk(t: Tree, geo: Geo, s: Seg): boolean {
  const e = geo.pos.get(s.id)!;
  return t.segs.some((x) => { if (x.g !== 0) return false; const n = geo.pos.get(x.id)!; if (e.z - n.z > x.t * 0.5 + 1.2) return false; const dx = n.x - n.x0, dy = n.y - n.y0, q = clamp(((e.x - n.x0) * dx + (e.y - n.y0) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(e.x - n.x0 - dx * q, e.y - n.y0 - dy * q) < x.t * 0.5 + 1.2; });
}
/** Nächstes Holzsegment zu einem Punkt, für Schere und Draht. */
export function pickSeg(t: Tree, x: number, y: number, k: number, maxDist = 9, ok: (s: Seg) => boolean = () => true, wire = false): Seg | null {
  const geo = geometry(t); let best: Seg | null = null, bd = maxDist;
  for (const s of t.segs) {
    if (!ok(s)) continue;
    const n = geo.pos.get(s.id)!, dx = n.x - n.x0, dy = n.y - n.y0, q = clamp(((x / k - n.x0) * dx + (y / k - n.y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const d = Math.hypot(x / k - n.x0 - dx * q, y / k - n.y0 - dy * q) * k - s.t * 0.5 * k + (n.z < 0 ? 1.2 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  // Steckt das erste Stück eines Hauptastes im dicken Stamm, zählt sein erstes sichtbares Stück für den ganzen Ast.
  // Wilde Triebe und feine Zweige bleiben einzeln wählbar. Beim Drahten und Biegen bleibt es beim Stück, das schon Draht trägt.
  while (best?.g === 1) { const q: Seg = best, p = t.segs.find((s) => s.id === q.p); if (!p || p.g !== 1 || p.shoot !== q.shoot || !ok(p) || (wire && q.w && !p.w) || !insideTrunk(t, geo, p)) break; best = p; }
  return best;
}
export const wireWarn = (s: Seg) => !!s.w && s.w.age > WIRE.warnDays;
