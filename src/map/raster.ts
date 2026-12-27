/** The painted part of a map: how much land is at each point, and what covers it. */
export const CELL = 6;
export interface Grid { w: number; h: number; v: Uint8Array }
export const gridSize = (W: number, H: number) => ({ w: Math.ceil(W / CELL) + 1, h: Math.ceil(H / CELL) + 1 });
export const blank = (W: number, H: number): Grid => { const s = gridSize(W, H); return { ...s, v: new Uint8Array(s.w * s.h) }; };

export function pack(g: Grid): string {
  const out: number[] = [];
  for (let i = 0; i < g.v.length;) {
    let n = 1;
    while (n < 255 && i + n < g.v.length && g.v[i + n] === g.v[i]) n++;
    out.push(n, g.v[i]);
    i += n;
  }
  let s = '';
  for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.slice(i, i + 8192));
  return btoa(s);
}
export function unpack(s: string | undefined, W: number, H: number): Grid {
  const g = blank(W, H);
  if (!s) return g;
  const b = atob(s);
  for (let i = 0, p = 0; i + 1 < b.length && p < g.v.length; i += 2) { const n = b.charCodeAt(i); g.v.fill(b.charCodeAt(i + 1), p, p + n); p += n; }
  return g;
}

const h2 = (x: number, y: number, s: number) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise in 0..1. */
export function noise(x: number, y: number, seed = 0): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j, seed) * (1 - a) + h2(i + 1, j, seed) * a) * (1 - b) + (h2(i, j + 1, seed) * (1 - a) + h2(i + 1, j + 1, seed) * a) * b;
}
export function fbm(x: number, y: number, seed: number, oct = 5): number {
  let n = 0, a = .5, t = 0;
  for (let o = 0; o < oct; o++) { n += noise(x, y, seed + o * 17) * a; t += a; x *= 2.030; y *= 2.030; a *= .5; }
  return n / t;
}

/** One dab of the land brush. The edge wanders with the noise, so strokes come out as coast rather than as circles. */
export function dabLand(g: Grid, px: number, py: number, r: number, raise: boolean, rough: number) {
  const R = r * 1.35 + CELL * 2, x0 = Math.max(0, Math.floor((px - R) / CELL)), x1 = Math.min(g.w - 1, Math.ceil((px + R) / CELL)), y0 = Math.max(0, Math.floor((py - R) / CELL)), y1 = Math.min(g.h - 1, Math.ceil((py + R) / CELL));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const X = x * CELL, Y = y * CELL, n = (fbm(X / 34, Y / 34, 5, 3) - .5) * 1.5 * rough;
    const d = Math.hypot(X - px, Y - py) - r * (1 + n), t = Math.max(0, Math.min(1, .5 - d / (CELL * 2.4)));
    const i = y * g.w + x;
    g.v[i] = raise ? Math.max(g.v[i], t * 255) : Math.min(g.v[i], (1 - t) * 255);
  }
}
export function dabWash(g: Grid, px: number, py: number, r: number, id: number) {
  const x0 = Math.max(0, Math.floor((px - r * 1.3) / CELL)), x1 = Math.min(g.w - 1, Math.ceil((px + r * 1.3) / CELL)), y0 = Math.max(0, Math.floor((py - r * 1.3) / CELL)), y1 = Math.min(g.h - 1, Math.ceil((py + r * 1.3) / CELL));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x * CELL, Y = y * CELL; if (Math.hypot(X - px, Y - py) < r * (.75 + fbm(X / 26, Y / 26, 9, 2) * .55)) g.v[y * g.w + x] = id; }
}

const CASES: number[][] = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];
/** Traces the shoreline as closed rings, by marching squares with land kept on the left. */
export function coast(g: Grid): number[][] {
  const W = g.w + 2, H = g.h + 2, at = (x: number, y: number) => (x < 1 || y < 1 || x > g.w || y > g.h ? 0 : g.v[(y - 1) * g.w + x - 1]);
  const next = new Map<number, number>();
  // edges: even = horizontal from node (x,y) to (x+1,y), odd = vertical from (x,y) to (x,y+1)
  const E = (x: number, y: number, side: number) => (side === 0 ? 2 * (y * W + x) : side === 1 ? 2 * (y * W + x + 1) + 1 : side === 2 ? 2 * ((y + 1) * W + x) : 2 * (y * W + x) + 1);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const c = CASES[(at(x, y) > 127 ? 1 : 0) | (at(x + 1, y) > 127 ? 2 : 0) | (at(x + 1, y + 1) > 127 ? 4 : 0) | (at(x, y + 1) > 127 ? 8 : 0)];
    for (let k = 0; k < c.length; k += 2) next.set(E(x, y, c[k]), E(x, y, c[k + 1]));
  }
  const pt = (e: number): [number, number] => {
    const n = e >> 1, x = n % W, y = (n - x) / W, a = at(x, y), v = e & 1, b = v ? at(x, y + 1) : at(x + 1, y), t = a === b ? .5 : (127.5 - a) / (b - a);
    return [(x - 1 + (v ? 0 : t)) * CELL, (y - 1 + (v ? t : 0)) * CELL];
  };
  const rings: number[][] = [];
  while (next.size) {
    const s = next.keys().next().value!;
    const ring: number[] = [];
    for (let e: number | undefined = s; e !== undefined && next.has(e);) { const n: number = next.get(e)!; next.delete(e); const [x, y] = pt(e); const j = 2.600; ring.push(x + (noise(x / 9, y / 9, 3) - .5) * j, y + (noise(x / 9, y / 9, 4) - .5) * j); e = n; }
    if (ring.length >= 10) rings.push(ring);
  }
  return rings;
}
export function smoothRing(p: Path2D, r: number[]) {
  const n = r.length / 2;
  p.moveTo((r[0] + r[2 * n - 2]) / 2, (r[1] + r[2 * n - 1]) / 2);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; p.quadraticCurveTo(r[2 * i], r[2 * i + 1], (r[2 * i] + r[2 * j]) / 2, (r[2 * i + 1] + r[2 * j + 1]) / 2); }
  p.closePath();
}
export function smoothLine(p: Path2D | CanvasRenderingContext2D, r: number[]) {
  const n = r.length / 2;
  p.moveTo(r[0], r[1]);
  for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(r[2 * i], r[2 * i + 1], (r[2 * i] + r[2 * i + 2]) / 2, (r[2 * i + 1] + r[2 * i + 3]) / 2);
  p.lineTo(r[2 * n - 2], r[2 * n - 1]);
}
export function svgLine(r: number[], close = false): string {
  let d = '';
  for (let i = 0; i < r.length; i += 2) d += `${i ? 'L' : 'M'}${r[i].toFixed(1)} ${r[i + 1].toFixed(1)}`;
  return d + (close ? 'z' : '');
}
/** Ramer–Douglas–Peucker, to thin a freehand line to the points that matter. */
export function simplify(p: number[], tol: number): number[] {
  const n = p.length / 2;
  if (n < 3) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const st: [number, number][] = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop()!, ax = p[2 * a], ay = p[2 * a + 1], dx = p[2 * b] - ax, dy = p[2 * b + 1] - ay, L = Math.hypot(dx, dy) || 1;
    let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) { const d = L < 2 ? Math.hypot(p[2 * i] - ax, p[2 * i + 1] - ay) : Math.abs((p[2 * i] - ax) * dy - (p[2 * i + 1] - ay) * dx) / L; if (d > m) { m = d; k = i; } }
    if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[2 * i], p[2 * i + 1]);
  return out;
}
export function lengthOf(p: number[]): number { let n = 0; for (let i = 2; i < p.length; i += 2) n += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return n; }
export function centre(p: number[]): [number, number] {
  let a = 0, x = 0, y = 0;
  for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n, c = p[i] * p[j + 1] - p[j] * p[i + 1]; a += c; x += (p[i] + p[j]) * c; y += (p[i + 1] + p[j + 1]) * c; }
  return Math.abs(a) < 1 ? [p[0], p[1]] : [x / (3 * a), y / (3 * a)];
}
