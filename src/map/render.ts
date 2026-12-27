import type { MapDoc, MapLabel, MapPath, Stamp } from '../model/types.ts';
import { CELL, coast, noise, smoothLine, smoothRing, unpack, type Grid } from './raster.ts';
import { stampOps } from './stamps.ts';
import { loadImage } from '../store/world.ts';
import vellum from '../assets/textures/vellum.webp';

export const INK = '#3a2817';
export const WASHES: { id: number; name: string; hex: string }[] = [
  { id: 1, name: 'Meadow', hex: '#b9bd7e' }, { id: 2, name: 'Forest', hex: '#93a26c' }, { id: 3, name: 'Desert', hex: '#e2bd77' }, { id: 4, name: 'Snow', hex: '#f3efe2' }, { id: 5, name: 'Marsh', hex: '#a3ac8c' }, { id: 6, name: 'Highland', hex: '#c9ab84' }, { id: 7, name: 'Farmland', hex: '#dcc886' }, { id: 8, name: 'Waste', hex: '#b69a8c' },
];
export const SEAS = [['#c9cdb4', 'Faded green'], ['#b7c5c1', 'Pale blue'], ['#8fa9a8', 'Deep blue'], ['#e3d3aa', 'Bare parchment'], ['#c8b98f', 'Umber']] as const;
export const GROUNDS = [['#ecdcb4', 'Parchment'], ['#e4d3a4', 'Straw'], ['#ded7b8', 'Grey-green'], ['#e8d0a8', 'Clay']] as const;
export const FACES: Record<MapLabel['font'], { css: string; name: string }> = { fell: { css: "'Fell Great', serif", name: 'Roman' }, italic: { css: "italic SIZE Fell, serif", name: 'Italic' }, caps: { css: "'Fell SC', serif", name: 'Small capitals' }, black: { css: 'Blackletter, serif', name: 'Blackletter' } };
const face = (f: MapLabel['font'], s: number) => (f === 'italic' ? `italic ${s}px Fell, serif` : `${s}px ${FACES[f].css}`);

let paper: HTMLImageElement | null = null;
export async function ready(): Promise<void> {
  paper ??= await loadImage(vellum);
  await Promise.all(['20px "Fell Great"', 'italic 20px Fell', '20px Fell', '20px "Fell SC"', '20px Blackletter', '20px Garamond', 'italic 20px Garamond'].map((f) => document.fonts.load(f)));
}
type C = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function landPath(g: Grid): Path2D { const p = new Path2D(); for (const r of coast(g)) smoothRing(p, r); return p; }

export interface Live { land?: Grid; terrain?: Grid }
/** Sea, shore and washes. `base`, when given, is an imported picture and replaces them all. */
export function drawGround(c: C, m: MapDoc, live: Live = {}, base?: CanvasImageSource) {
  const { w, h } = m;
  c.save();
  c.beginPath(); c.rect(0, 0, w, h); c.clip();
  if (base) { c.drawImage(base, 0, 0, w, h); c.restore(); return; }
  c.fillStyle = m.sea; c.fillRect(0, 0, w, h);
  const land = live.land ?? unpack(m.land, w, h), path = landPath(land);
  if (m.rhumb) {
    const o = m.compass ?? { x: w * .5, y: h * .5 };
    c.strokeStyle = '#7a4a2a'; c.lineWidth = .8;
    for (let i = 0; i < 32; i++) { c.globalAlpha = i % 4 ? .16 : .34; c.beginPath(); c.moveTo(o.x, o.y); c.lineTo(o.x + Math.cos((i / 16) * Math.PI) * 4000, o.y + Math.sin((i / 16) * Math.PI) * 4000); c.stroke(); }
    c.globalAlpha = 1;
  }
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (m.ripples) for (const [d, a] of [[31, .2], [21.500, .32], [13.500, .46], [7, .62]]) {
    c.strokeStyle = mix(m.sea, INK, a * .75); c.lineWidth = 2 * d + 1.300; c.stroke(path);
    c.strokeStyle = m.sea; c.lineWidth = 2 * d - 1.300; c.stroke(path);
  }
  c.save();
  c.clip(path);
  c.fillStyle = m.ground; c.fillRect(0, 0, w, h);
  const t = live.terrain ?? (m.terrain ? unpack(m.terrain, w, h) : null);
  if (t) { c.globalAlpha = .82; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(washes(t), -CELL / 2, -CELL / 2, t.w * CELL, t.h * CELL); c.globalAlpha = 1; }
  c.strokeStyle = '#7a5227'; c.globalAlpha = .1; c.lineWidth = 34; c.stroke(path); c.globalAlpha = .14; c.lineWidth = 15; c.stroke(path);
  c.restore();
  c.strokeStyle = INK; c.lineWidth = 2.300; c.stroke(path);
  if (paper) { c.globalCompositeOperation = 'multiply'; c.globalAlpha = .85; for (let y = 0; y < h; y += 1024) for (let x = 0; x < w; x += 1024) c.drawImage(paper as CanvasImageSource, x, y); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
  const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .42, w / 2, h / 2, Math.hypot(w, h) * .56);
  v.addColorStop(0, '#6b3f1500'); v.addColorStop(1, '#6b3f1552'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  c.restore();
}
function washes(t: Grid): HTMLCanvasElement {
  const k = document.createElement('canvas'); k.width = t.w; k.height = t.h;
  const x = k.getContext('2d')!, d = x.createImageData(t.w, t.h), col = new Map(WASHES.map((z) => [z.id, [1, 3, 5].map((i) => parseInt(z.hex.slice(i, i + 2), 16))]));
  for (let i = 0; i < t.v.length; i++) { const q = col.get(t.v[i]); if (q) { const n = (noise((i % t.w) / 3, Math.floor(i / t.w) / 3, 2) - .5) * 12; d.data.set([q[0] + n, q[1] + n, q[2] + n, 235], i * 4); } }
  x.putImageData(d, 0, 0);
  // two soft passes, so colours pool and bleed like wash rather than showing the grid
  const b = document.createElement('canvas'); b.width = t.w; b.height = t.h; const y = b.getContext('2d')!; y.filter = 'blur(1.6px)'; y.drawImage(k, 0, 0);
  return b;
}
export function mix(a: string, b: string, t: number): string {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(' ')})`;
}

export function drawStamp(c: C, s: Stamp, ground: string) {
  c.save();
  c.translate(s.x, s.y); c.scale(s.s, s.s);
  c.lineJoin = c.lineCap = 'round';
  for (const o of stampOps(s.k, s.seed)) {
    if (o.fill) { c.fillStyle = { paper: mix(ground, '#ffffff', .05), ink: INK, roof: '#b1624a', leaf: '#a7ac78', shade: '#6b482433', water: '#9db0ab' }[o.fill]; c.fill(o.p); }
    if (o.lw !== 0) { c.strokeStyle = INK; c.lineWidth = o.lw ?? 1.200; c.stroke(o.p); }
  }
  c.restore();
}
export function drawPath(c: C, p: MapPath) {
  if (p.pts.length < 4) return;
  c.save(); c.lineJoin = c.lineCap = 'round';
  const k = p.w, q = new Path2D(); smoothLine(q, p.pts);
  const st = (col: string, w: number, dash: number[] = [], cap: CanvasLineCap = 'round') => { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash); c.lineCap = cap; c.stroke(q); };
  if (p.k === 'river') {
    // widens from source to mouth
    const n = p.pts.length / 2;
    for (const [col, add] of [[INK, 1.500], ['#a9bab2', 0]] as const) for (let i = 0; i < n - 1; i++) {
      const t = (i + 1) / n, a = i ? [(p.pts[2 * i - 2] + p.pts[2 * i]) / 2, (p.pts[2 * i - 1] + p.pts[2 * i + 1]) / 2] : [p.pts[0], p.pts[1]], b = i === n - 2 ? [p.pts[2 * n - 2], p.pts[2 * n - 1]] : [(p.pts[2 * i] + p.pts[2 * i + 2]) / 2, (p.pts[2 * i + 1] + p.pts[2 * i + 3]) / 2];
      c.strokeStyle = col; c.lineWidth = Math.max(.7, k * (.25 + t) + add); c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(p.pts[2 * i], p.pts[2 * i + 1], b[0], b[1]); c.stroke();
    }
  } else if (p.k === 'road') { st(INK, k + 1.600); st('#e9d6a6', k); }
  else if (p.k === 'track') st(p.color ?? '#5b3b20', Math.max(1.200, k * .6), [k * 2.200, k * 2], 'butt');
  else if (p.k === 'border') { c.globalAlpha = .3; st(p.color ?? '#9c2f20', k * 3.200); c.globalAlpha = 1; st(p.color ?? '#9c2f20', k * .75, [k * 3.500, k * 1.800, .1, k * 1.800]); }
  else if (p.k === 'wall') { st(INK, k * 1.500); st(INK, k * 3, [k * 1.500, k * 3.500], 'butt'); }
  else st(p.color ?? '#5b4a35', Math.max(1, k * .5), [k * 1.200, k * 2.400]);
  c.restore();
}
export function labelWidth(c: C, l: MapLabel): number { c.font = face(l.font, l.size); return [...l.text].reduce((n, ch) => n + c.measureText(ch).width + l.track, -l.track); }
export function drawLabel(c: C, l: MapLabel) {
  c.save(); c.translate(l.x, l.y); c.rotate((l.rot * Math.PI) / 180);
  c.font = face(l.font, l.size); c.fillStyle = l.color; c.strokeStyle = '#f0e2bf'; c.lineWidth = Math.max(3, l.size * .16); c.lineJoin = 'round'; c.textBaseline = 'middle';
  const ch = [...l.text], total = labelWidth(c, l);
  const put = (paint: (s: string) => void) => {
    let x = -total / 2;
    for (const s of ch) {
      const w = c.measureText(s).width, m = x + w / 2;
      c.save();
      if (Math.abs(l.arc) > 1) { const R = total / ((l.arc * Math.PI) / 180), a = m / R; c.translate(Math.sin(a) * R, R - Math.cos(a) * R); c.rotate(a); c.translate(-w / 2, 0); } else c.translate(x, 0);
      paint(s); c.restore(); x += w + l.track;
    }
  };
  c.globalAlpha = .72; put((s) => c.strokeText(s, 0, 0)); c.globalAlpha = 1; put((s) => c.fillText(s, 0, 0));
  c.restore();
}
function drawCompass(c: C, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = INK; c.lineJoin = 'round';
  for (const [r, w] of [[56, 1.600], [51, .8], [30, .8]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); if (r === 56) { c.fillStyle = '#efdfb6d0'; c.fill(); } c.stroke(); }
  for (let i = 0; i < 64; i++) { c.save(); c.rotate((i / 32) * Math.PI); c.lineWidth = i % 8 ? .7 : 1.400; c.beginPath(); c.moveTo(0, -51); c.lineTo(0, -56); c.stroke(); c.restore(); }
  for (const [n, off, len, wd] of [[4, 22.500, 38, 5], [4, 67.500, 38, 5], [4, 45, 46, 8], [4, 0, 66, 11]]) for (let i = 0; i < n; i++) {
    c.save(); c.rotate((i * Math.PI) / 2 + (off * Math.PI) / 180);
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.lineTo(k * wd, -wd); c.lineTo(0, -len); c.closePath(); c.fillStyle = k < 0 ? '#f3e6c4' : off === 0 ? '#9c2f20' : INK; c.fill(); c.lineWidth = 1; c.stroke(); }
    c.restore();
  }
  c.fillStyle = INK; c.font = "19px 'Fell Great', serif"; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('N', 0, -77); c.fillText('S', 0, 78); c.fillText('E', 78, 1); c.fillText('W', -79, 1);
  c.restore();
}
export const nice = (n: number) => { const p = 10 ** Math.floor(Math.log10(n || 1)); return [1, 2, 5, 10].map((k) => k * p).reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); };
function drawScale(c: C, m: MapDoc) {
  const { x, y } = m.scalebar!, per = m.scale.units / m.scale.px, u = nice((260 * per) / 4), seg = u / per;
  c.save(); c.translate(x, y); c.strokeStyle = INK; c.lineWidth = 1.300;
  for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#f3e6c4' : INK; c.beginPath(); c.rect(i * seg, 0, seg, 8); c.fill(); c.stroke(); }
  c.fillStyle = INK; c.font = '17px Garamond, serif'; c.textAlign = 'center';
  for (let i = 0; i <= 4; i++) c.fillText(String(+(u * i).toFixed(2)), i * seg, 26);
  c.font = 'italic 18px Fell, serif'; c.fillText(`Scale of ${m.scale.unit}`, seg * 2, -9);
  c.restore();
}
export function titleBox(c: C, m: MapDoc) { const t = m.title!; c.font = "46px 'Fell Great', serif"; const a = c.measureText(t.text).width; c.font = 'italic 22px Fell, serif'; const w = Math.max(a, c.measureText(t.sub).width, 150) + 84; return { x: t.x - w / 2, y: t.y - 52, w, h: t.sub ? 116 : 92 }; }
function drawTitle(c: C, m: MapDoc) {
  const t = m.title!, b = titleBox(c, m);
  c.save(); c.translate(b.x, b.y); c.strokeStyle = INK; c.fillStyle = '#f1e3be'; c.lineJoin = 'round';
  const k = 15, sh = (i: number) => { const p = new Path2D(); p.moveTo(k + i, i); p.lineTo(b.w - k - i, i); p.quadraticCurveTo(b.w - k - i, k + i, b.w - i, k + i); p.lineTo(b.w - i, b.h - k - i); p.quadraticCurveTo(b.w - k - i, b.h - k - i, b.w - k - i, b.h - i); p.lineTo(k + i, b.h - i); p.quadraticCurveTo(k + i, b.h - k - i, i, b.h - k - i); p.lineTo(i, k + i); p.quadraticCurveTo(k + i, k + i, k + i, i); p.closePath(); return p; };
  c.shadowColor = '#3a200c55'; c.shadowBlur = 9; c.shadowOffsetY = 3; c.fill(sh(0)); c.shadowColor = 'transparent';
  c.lineWidth = 2; c.stroke(sh(0)); c.lineWidth = .9; c.stroke(sh(5));
  c.fillStyle = INK; c.textAlign = 'center'; c.font = "46px 'Fell Great', serif"; c.fillText(t.text, b.w / 2, 60);
  if (t.sub) { c.fillStyle = '#8f2818'; c.font = 'italic 22px Fell, serif'; c.fillText(t.sub, b.w / 2, 91); }
  c.restore();
}
function drawFrame(c: C, w: number, h: number) {
  c.save(); c.strokeStyle = INK; const o = 11, i = 25;
  c.fillStyle = '#efdfb6'; c.beginPath(); c.rect(0, 0, w, h); c.rect(i, i, w - 2 * i, h - 2 * i); c.fill('evenodd');
  c.lineWidth = 2.200; c.strokeRect(o - 5, o - 5, w - 2 * o + 10, h - 2 * o + 10); c.lineWidth = 1; c.strokeRect(i, i, w - 2 * i, h - 2 * i); c.strokeRect(o, o, w - 2 * o, h - 2 * o);
  c.fillStyle = INK;
  const bar = (n: number, len: number, put: (a: number, s: number) => void) => { const s = len / n; for (let q = 0; q < n; q += 2) put(q * s, s); };
  const nx = Math.round((w - 2 * i) / 74) * 2 + 1, ny = Math.round((h - 2 * i) / 74) * 2 + 1;
  bar(nx, w - 2 * i, (a, s) => { c.fillRect(i + a, o + 3, s, i - o - 7); c.fillRect(i + a, h - i + 4, s, i - o - 7); }); bar(ny, h - 2 * i, (a, s) => { c.fillRect(o + 3, i + a, i - o - 7, s); c.fillRect(w - i + 4, i + a, i - o - 7, s); });
  c.restore();
}
/** Everything drawn in ink on top of the ground. */
export function drawInk(c: C, m: MapDoc) {
  c.save(); c.beginPath(); c.rect(0, 0, m.w, m.h); c.clip();
  if (m.grid) {
    const s = Math.max(12, m.grid.s); c.strokeStyle = INK; c.globalAlpha = .26; c.lineWidth = 1; c.beginPath();
    if (m.grid.k === 'square') { for (let x = 0; x <= m.w; x += s) { c.moveTo(x, 0); c.lineTo(x, m.h); } for (let y = 0; y <= m.h; y += s) { c.moveTo(0, y); c.lineTo(m.w, y); } }
    else { const R = s / Math.sqrt(3); for (let j = 0, y = 0; y < m.h + s; j++, y += R * 1.500) for (let x = j % 2 ? s / 2 : 0; x < m.w + s; x += s) for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI - Math.PI / 2, b = ((k + 1) / 3) * Math.PI - Math.PI / 2; c.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R); c.lineTo(x + Math.cos(b) * R, y + Math.sin(b) * R); } }
    c.stroke(); c.globalAlpha = 1;
  }
  for (const k of ['border', 'river', 'track', 'road', 'wall', 'sealane'] as const) for (const p of m.paths) if (p.k === k) drawPath(c, p);
  for (const s of [...m.stamps].sort((a, b) => a.y - b.y)) drawStamp(c, s, m.ground);
  for (const l of m.labels) drawLabel(c, l);
  if (m.compass) drawCompass(c, m.compass.x, m.compass.y, m.compass.s);
  if (m.scalebar) drawScale(c, m);
  if (m.frame && !m.base) drawFrame(c, m.w, m.h);
  if (m.title) drawTitle(c, m);
  c.restore();
}
/** Pins, tinted regions and routes, for exported pictures. (In the editor these are live elements.) */
export function drawMarks(c: C, m: MapDoc, secrets = false) {
  c.save(); c.lineJoin = c.lineCap = 'round';
  for (const r of m.regions) { c.beginPath(); for (let i = 0; i < r.pts.length; i += 2) i ? c.lineTo(r.pts[i], r.pts[i + 1]) : c.moveTo(r.pts[i], r.pts[i + 1]); c.closePath(); c.fillStyle = r.color; c.globalAlpha = .2; c.fill(); c.globalAlpha = .85; c.strokeStyle = r.color; c.lineWidth = 2; c.setLineDash([9, 5]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
  for (const r of m.routes) { c.beginPath(); for (let i = 0; i < r.pts.length; i += 2) i ? c.lineTo(r.pts[i], r.pts[i + 1]) : c.moveTo(r.pts[i], r.pts[i + 1]); c.strokeStyle = r.color; c.lineWidth = 3; c.setLineDash([2, 9]); c.stroke(); c.setLineDash([]); }
  for (const p of m.pins) if (secrets || !p.secret) { c.save(); c.translate(p.x, p.y); c.fillStyle = p.color; c.strokeStyle = '#17130d'; c.lineWidth = 1.500; const q = new Path2D(PIN); c.fill(q); c.stroke(q); c.stroke(new Path2D(p.map ? PINSUB : PINSIGN)); c.fillStyle = '#17130d'; c.beginPath(); c.arc(0, 0, 3, 0, 7); c.fill(); c.font = '18px Fell, serif'; c.textAlign = 'center'; c.strokeStyle = '#f0e6c8'; c.lineWidth = 4; c.strokeText(p.name, 0, 19); c.fillStyle = INK; c.fillText(p.name, 0, 19); c.restore(); }
  c.restore();
}
/** A place is marked with a small painted shield standing on its spot, as on sixteenth-century maps. */
export const PIN = 'M-10-33.500H10V-22C10-14.500 5-10.500 0-7.500C-5-10.500-10-14.500-10-22z';
export const PINSIGN = 'M-10-28.500H10', PINSUB = 'M-10-28.500H10M0-28.500V-8';
export async function paint(m: MapDoc, scale: number, base?: string, marks = false): Promise<HTMLCanvasElement> {
  await ready();
  const k = document.createElement('canvas'); k.width = Math.round(m.w * scale); k.height = Math.round(m.h * scale);
  const c = k.getContext('2d')!; c.scale(scale, scale);
  drawGround(c, m, {}, base ? await loadImage(base) : undefined);
  drawInk(c, m);
  if (marks) drawMarks(c, m);
  return k;
}
export const toBlob = (k: HTMLCanvasElement, type = 'image/png', q?: number) => new Promise<Blob>((ok, no) => k.toBlob((b) => (b ? ok(b) : no(new Error('The picture was too large to make.'))), type, q));
