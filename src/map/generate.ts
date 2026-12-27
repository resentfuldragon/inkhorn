import type { MapDoc, MapLabel, MapPath, Stamp, StampKind } from '../model/types.ts';
import { rng, uid } from '../model/id.ts';
import { makeName, seaName, VOICES } from '../model/names.ts';
import { blank, CELL, fbm, pack, type Grid } from './raster.ts';

export type Shape = 'continent' | 'island' | 'isles' | 'coast' | 'gulf';
export const SHAPES: [Shape, string][] = [['continent', 'A continent'], ['island', 'One large island'], ['isles', 'Scattered isles'], ['coast', 'A stretch of coast'], ['gulf', 'Lands round a gulf']];
export interface Wish { shape: Shape; seed: number; land: number; mountains: number; woods: number; towns: number; names: boolean; voice: string }

/** Raises a landmass out of noise, then lets height and damp decide where everything else belongs. */
export function generate(m: Pick<MapDoc, 'w' | 'h'>, o: Wish): Partial<MapDoc> {
  const { w, h } = m, r = rng(o.seed), g = blank(w, h), S = o.seed % 9973, H = new Float32Array(g.v.length), damp = (x: number, y: number) => fbm(x / 330 + 40, y / 330, S + 300, 4);
  const pull = (u: number, v: number): number => {
    const d = Math.hypot((u - .5) * 1.080, (v - .5) * 1.050) * 2, edge = Math.max(Math.abs(u - .5), Math.abs(v - .5)) * 2;
    switch (o.shape) {
      case 'continent': return .3 - Math.max(0, d - .3) * .72 - Math.max(0, edge - .8) * 1.800;
      case 'island': return .38 - d * .78 - Math.max(0, edge - .72) * 1.800;
      case 'isles': return .02 - Math.max(0, edge - .78) * 1.500;
      case 'coast': return .42 - (u * .8 + Math.sin(v * 5 + S) * .06) * 1.020;
      case 'gulf': return -.24 + Math.max(0, d - .3) * .72 - Math.max(0, .5 - v) * .1;
    }
  };
  const f = o.shape === 'isles' ? 210 : 380;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const X = x * CELL, Y = y * CELL, qx = fbm(X / 260, Y / 260, S + 50, 3) * 130, qy = fbm(X / 260 + 9, Y / 260, S + 70, 3) * 130; H[y * g.w + x] = fbm((X + qx) / f, (Y + qy) / f, S, 6) - .5 + pull(X / w, Y / h) * (o.shape === 'isles' ? 1 : .8); }
  // choose sea level so that about the asked-for share is dry
  const share = { continent: .5, island: .34, isles: .2, coast: .5, gulf: .56 }[o.shape] * (.55 + o.land * .9), sorted = Float32Array.from(H).sort(), sea = sorted[Math.floor(sorted.length * (1 - Math.min(.86, share)))];
  for (let i = 0; i < H.length; i++) g.v[i] = Math.max(0, Math.min(255, 127.5 + (H[i] - sea) * 2600));
  dropSpecks(g, 26);
  const top = sorted[Math.floor(sorted.length * .985)], up = (x: number, y: number) => { const i = Math.min(g.h - 1, Math.max(0, Math.round(y / CELL))) * g.w + Math.min(g.w - 1, Math.max(0, Math.round(x / CELL))); return g.v[i] > 127 ? Math.min(1.200, (H[i] - sea) / (top - sea)) : -1; };
  const inland = (x: number, y: number, d: number) => [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]].every(([a, b]) => up(x + a, y + b) >= 0);
  const ridge = (x: number, y: number) => 1 - Math.abs(fbm(x / 300, y / 300, S + 700, 4) - .5) * 7;
  const high = (x: number, y: number) => { const u = up(x, y); return u < 0 ? -1 : Math.max(0, ridge(x, y)) * .74 + u * .46; };

  const t = blank(w, h), cold = r() * .16, hot = .74 + r() * .2;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const X = x * CELL, Y = y * CELL; if (up(X, Y) < 0) continue;
    const k = Y / h + (fbm(X / 170, Y / 170, S + 90, 3) - .5) * .3, dm = damp(X, Y), hi = high(X, Y);
    t.v[y * g.w + x] = k < cold + .02 ? 4 : hi > .93 - o.mountains * .2 ? 6 : k > hot && dm < .52 ? 3 : dm > .6 && hi < .3 ? 5 : dm > .5 ? 1 : dm > .43 ? 7 : 0;
  }
  const stamps: Stamp[] = [], taken: { x: number; y: number; d: number }[] = [];
  const free = (x: number, y: number, d: number) => x > 40 && y > 60 && x < w - 40 && y < h - 40 && taken.every((q) => (q.x - x) ** 2 + ((q.y - y) * 1.350) ** 2 > ((q.d + d) / 2) ** 2);
  const put = (k: StampKind, x: number, y: number, s: number, d: number) => { stamps.push({ id: uid(6), k, x, y, s, seed: Math.floor(r() * 9999) }); taken.push({ x, y, d }); };
  for (let i = 0; i < 2600 * (.3 + o.mountains * 1.300); i++) { const x = r() * w, y = r() * h, a = high(x, y); if (a > .84 - o.mountains * .14 && inland(x, y, 26) && free(x, y, 46)) put(a > 1.080 && r() < .35 ? 'peak' : 'mountain', x, y, .62 + a * .24 + r() * .1, 46); }
  if (o.mountains > .5 && r() < .4) { const p = stamps.find((q) => q.k === 'peak'); if (p) p.k = 'volcano'; }
  for (let i = 0; i < 700; i++) { const x = r() * w, y = r() * h, a = high(x, y); if (a > .6 && a < .84 && inland(x, y, 20) && free(x, y, 52)) put('hill', x, y, .6 + r() * .15, 50); }

  // rivers run from the heights to the sea, always to the lowest neighbour not yet visited
  const paths: MapPath[] = [], wet = new Set<number>(), want = Math.round(3 + share * 9);
  const springs = stamps.filter((q) => q.k !== 'hill').sort(() => r() - .5);
  for (const sp of springs) {
    if (paths.length >= want) break;
    let x = Math.round(sp.x / CELL), y = Math.round((sp.y + 8) / CELL); const pts: number[] = [], seen = new Set<number>(); let ok = false;
    for (let n = 0; n < 420; n++) {
      const i = y * g.w + x; seen.add(i); if (n % 3 === 0) pts.push(x * CELL + (r() - .5) * 9, y * CELL + (r() - .5) * 9);
      if (g.v[i] < 110 || wet.has(i)) { pts.push(x * CELL, y * CELL); ok = true; break; }
      let bi = -1, bv = Infinity;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue; const j = b * g.w + a; if (!seen.has(j) && H[j] + Math.hypot(dx, dy) * -.0008 < bv) { bv = H[j] + Math.hypot(dx, dy) * -.0008; bi = j; } }
      if (bi < 0) break; x = bi % g.w; y = Math.floor(bi / g.w);
    }
    if (ok && pts.length > 16) { paths.push({ id: uid(6), k: 'river', pts, w: 2.600 + pts.length / 34 }); for (const j of seen) wet.add(j); for (let i = 0; i < pts.length; i += 6) taken.push({ x: pts[i], y: pts[i + 1], d: 12 }); }
  }

  const V = VOICES.find((v) => v.id === o.voice) ?? VOICES[0], labels: MapLabel[] = [], used = new Set<string>();
  const name = () => { let n = ''; do n = makeName(V, 'place', r); while (used.has(n)); used.add(n); return n; };
  const lab = (text: string, x: number, y: number, size: number, font: MapLabel['font'], z: Partial<MapLabel> = {}): MapLabel => ({ id: uid(6), text, x, y, size, font, color: '#3a2817', arc: 0, rot: 0, track: 0, ...z });
  const mouths = paths.map((p) => ({ x: p.pts[p.pts.length - 6] ?? p.pts[0], y: p.pts[p.pts.length - 5] ?? p.pts[1] }));
  const towns: Stamp[] = [], N = Math.round(o.towns * 15 * (.5 + share));
  for (let i = 0; i < 4000 && towns.length < N; i++) {
    const c = i < mouths.length * 3 ? mouths[i % mouths.length] : null, x = c ? c.x + (r() - .5) * 46 : r() * w, y = c ? c.y + (r() - .5) * 46 : r() * h;
    if (up(x, y) < 0 || !inland(x, y, 15) || !free(x, y, 40) || towns.some((q) => Math.hypot(q.x - x, q.y - y) < 150)) continue;
    const k: StampKind = towns.length < 2 ? 'city' : c && r() < .5 ? 'port' : (['town', 'village', 'village', 'castle', 'town', 'tower', 'temple', 'ruin'] as const)[Math.floor(r() * 8)];
    put(k, x, y, k === 'city' ? .62 : .58, 44); towns.push(stamps[stamps.length - 1]);
    if (o.names) { labels.push(lab(name(), x, y + 19, k === 'city' ? 25 : 19, k === 'city' ? 'fell' : 'italic')); taken.push({ x, y: y + 18, d: 58 }); }
  }
  for (let i = 0; i < 9000 * o.woods; i++) { const x = r() * w, y = r() * h, d = damp(x, y); if (d > .6 - o.woods * .15 && high(x, y) < .8 && inland(x, y, 12) && free(x, y, 15)) { const k = y / h; put(k < .4 + (r() - .5) * .2 ? 'pine' : k > .86 && d < .56 ? 'palm' : 'oak', x, y, .56 + r() * .1, 15); } }
  for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h, q = t.v[Math.round(y / CELL) * g.w + Math.round(x / CELL)]; if ((q === 3 || q === 5) && inland(x, y, 24) && free(x, y, 70)) put(q === 3 ? 'dune' : 'marsh', x, y, .62, 60); }
  // the widest water gets the sea's name, and something swimming in it
  const open = (x: number, y: number) => { let d = 0; for (; d < 400; d += 20) for (let a = 0; a < 12; a++) if (up(x + Math.cos(a / 1.910) * d, y + Math.sin(a / 1.910) * d) >= 0) return d; return d; };
  const spots: { x: number; y: number; d: number }[] = [];
  for (let i = 0; i < 260; i++) { const x = 170 + r() * (w - 340), y = 110 + r() * (h - 220), d = open(x, y) + r(); if (d > 85) spots.push({ x, y, d }); }
  spots.sort((a, b) => b.d - a.d);
  const sea1 = spots[0], away = (p: { x: number; y: number }, n: number, ...q: ({ x: number; y: number } | undefined)[]) => q.every((z) => !z || Math.hypot(z.x - p.x, z.y - p.y) > n);
  if (sea1 && o.names) labels.push(lab(seaName(V, r), sea1.x, sea1.y, 36, 'italic', { color: '#4b5a55', track: 6, arc: 12 }));
  const s2 = spots.find((p) => away(p, 330, sea1)), s3 = spots.find((p) => away(p, 280, sea1, s2)), s4 = spots.find((p) => away(p, 220, sea1, s2, s3));
  if (s2) stamps.push({ id: uid(6), k: 'ship', x: s2.x, y: s2.y, s: .9, seed: 1 });
  if (s3) stamps.push({ id: uid(6), k: r() < .6 ? 'serpent' : 'whale', x: s3.x, y: s3.y, s: .85, seed: 1 });
  const land = o.names ? name() : '';
  return { land: pack(g), terrain: pack(t), stamps, paths, labels, compass: s4 ? { x: Math.min(w - 130, Math.max(130, s4.x)), y: Math.min(h - 130, Math.max(130, s4.y)), s: .95 } : null, title: o.names ? { x: 0, y: 0, text: land, sub: 'and the parts adjacent' } : null, scalebar: null };
}
/** Fills in ponds and washes away crumbs smaller than n cells. */
function dropSpecks(g: Grid, n: number) {
  const seen = new Uint8Array(g.v.length), st: number[] = [];
  for (let i = 0; i < g.v.length; i++) {
    if (seen[i]) continue;
    const on = g.v[i] > 127, all: number[] = []; st.push(i); seen[i] = 1; let rim = false;
    while (st.length) { const j = st.pop()!; all.push(j); const x = j % g.w, y = (j - x) / g.w; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= g.w || Y >= g.h) { rim = true; continue; } const k = Y * g.w + X; if (!seen[k] && g.v[k] > 127 === on) { seen[k] = 1; st.push(k); } } }
    if (all.length < n && !(rim && !on)) for (const j of all) g.v[j] = on ? 0 : 255;
  }
}
/** Puts the title in whichever corner covers the least drawing. */
export function placeTitle(m: MapDoc, bw: number, bh: number): { x: number; y: number } {
  const corners = [[36, 36], [m.w - bw - 36, 36], [36, m.h - bh - 36], [m.w - bw - 36, m.h - bh - 36]], hits = corners.map(([x, y]) => m.stamps.filter((s) => s.x > x - 20 && s.x < x + bw + 20 && s.y > y - 10 && s.y < y + bh + 50).length + m.labels.filter((s) => s.x > x - 90 && s.x < x + bw + 90 && s.y > y - 20 && s.y < y + bh + 20).length * 4 + (m.compass && m.compass.x > x - 90 && m.compass.x < x + bw + 90 && m.compass.y > y - 90 && m.compass.y < y + bh + 90 ? 30 : 0));
  const [x, y] = corners[hits.indexOf(Math.min(...hits))];
  return { x: x + bw / 2, y: y + 52 };
}
