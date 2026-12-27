/** The plates of the example world, engraved line by line when it is made rather than shipped as pictures. */
import { fbm, noise } from '../map/raster.ts';
import { rng } from '../model/id.ts';
type C = CanvasRenderingContext2D;
const INK = '#33220f';
const sheet = (w: number, h: number): [HTMLCanvasElement, C] => {
  const k = document.createElement('canvas'); k.width = w; k.height = h; const c = k.getContext('2d')!;
  const g = c.createRadialGradient(w / 2, h / 2, h * .2, w / 2, h / 2, Math.hypot(w, h) * .56); g.addColorStop(0, '#f0e4c6'); g.addColorStop(1, '#dcc89c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const r = rng(w * 7 + h); for (let i = 0; i < w * h / 900; i++) { c.fillStyle = `rgba(90,60,25,${r() * .09})`; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  c.strokeStyle = c.fillStyle = INK; c.lineCap = 'round'; c.lineJoin = 'round'; return [k, c];
};
/** A line whose weight swells with the darkness beneath it, the way a graver cuts. */
function cut(c: C, x0: number, y0: number, x1: number, y1: number, tone: (x: number, y: number) => number, max = 2.6, wob = 1.2, seed = 1) {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5)), nx = -(y1 - y0) / Math.hypot(x1 - x0, y1 - y0), ny = (x1 - x0) / Math.hypot(x1 - x0, y1 - y0);
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const t = i / n, w = (noise(i / 9, seed * 3.1, seed) - .5) * 2 * wob, x = x0 + (x1 - x0) * t + nx * w, y = y0 + (y1 - y0) * t + ny * w, d = tone(x, y);
    if (d > .04) { c.lineWidth = Math.min(max, .35 + d * max); c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); }
    px = x; py = y;
  }
}
const within = (c: C, p: Path2D, f: () => void) => { c.save(); c.clip(p); f(); c.restore(); };
const hatch = (c: C, box: [number, number, number, number], ang: number, gap: number, tone: (x: number, y: number) => number, max = 2.2, seed = 1) => {
  const [x, y, w, h] = box, cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2, a = Math.cos(ang), b = Math.sin(ang);
  for (let d = -R, i = 0; d < R; d += gap, i++) cut(c, cx - b * d - a * R, cy + a * d - b * R, cx - b * d + a * R, cy + a * d + b * R, tone, max, .9, seed + i);
};
const plateMark = (c: C, w: number, h: number, m = 34) => { c.lineWidth = 1.1; c.strokeRect(m, m, w - m * 2, h - m * 2); c.lineWidth = 3; c.strokeRect(m - 8, m - 8, w - m * 2 + 16, h - m * 2 + 16); };
const title = (c: C, w: number, y: number, t: string, sub = '') => { c.textAlign = 'center'; c.fillStyle = INK; c.font = "42px 'Fell Great', serif"; c.fillText(t, w / 2, y); if (sub) { c.font = 'italic 25px Fell, serif'; c.fillText(sub, w / 2, y + 36); } };

/** The steeple of St Osk standing out of the flats under a low moon. */
export function steeple(): HTMLCanvasElement {
  const W = 1500, H = 1060, [k, c] = sheet(W, H), m = 62, L = m, R = W - m, T = m, B = H - 150, hz = 640, mx = 1050, my = 235, mr = 74;
  const frame = new Path2D(); frame.rect(L, T, R - L, B - T);
  within(c, frame, () => {
    // night sky: level lines, open around the moon, broken by long clouds
    for (let y = T; y < hz; y += 6.2) cut(c, L, y, R, y, (x, yy) => { const d = Math.hypot(x - mx, yy - my); if (d < mr + 3) return 0; const cl = fbm(x / 420 + 3, yy / 74, 5, 4), glow = Math.max(0, 1 - (d - mr) / 420); return Math.max(0, .74 - glow * .66 - Math.max(0, cl - .5) * 3.4 - (yy - T) / (hz - T) * .25); }, 3.1, 1, y);
    for (let i = -80; i < 160; i++) cut(c, L + i * 16, T, L + i * 16 - 340, hz, (x, y) => { const d = Math.hypot(x - mx, y - my), cl = fbm(x / 420 + 3, y / 74, 5, 4); return d < 340 ? 0 : Math.max(0, .42 - (y - T) / 620 - Math.max(0, cl - .47) * 3); }, 1.9, 1, i);
    c.lineWidth = 1.6; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.stroke();
    const moon = new Path2D(); moon.arc(mx, my, mr, 0, 7); within(c, moon, () => hatch(c, [mx - mr, my - mr, mr * 2, mr * 2], .5, 5, (x, y) => Math.max(0, fbm(x / 44, y / 44, 8, 3) - .53) * 2.4 + Math.max(0, (mx - 34 - x) / 90) * .5, 1.5, 4));
    // wet flats and pools
    for (let y = hz + 4, i = 0; y < B; y += 5 + i * .16, i++) cut(c, L, y, R, y, (x, yy) => { const f = (yy - hz) / (B - hz), pool = fbm(x / (190 + f * 260), yy / (22 + f * 34), 21, 4), path = Math.max(0, 1 - Math.abs(x - mx + (yy - hz) * .3) / (60 + f * 150)); return pool > .52 ? Math.max(0, .16 - path * .16) : .3 + f * .5 - path * .3; }, 3.3, 1.7, i + 90);
    // the drowned roofs far off
    const r = rng(12);
    for (let i = 0; i < 26; i++) { const x = L + 40 + i * 54 + r() * 26, w = 18 + r() * 34, h = 6 + r() * 26; if (Math.abs(x - 505) < 170) continue; const p = new Path2D(); p.moveTo(x, hz + 5); p.lineTo(x, hz - h); if (r() < .6) p.lineTo(x + w / 2, hz - h - 10 * r() - 5); p.lineTo(x + w, hz - h * (.6 + r() * .5)); p.lineTo(x + w, hz + 5); c.fillStyle = '#e6d6b0'; c.fill(p); within(c, p, () => hatch(c, [x, hz - 60, w, 66], 1.57, 3.4, () => .55, 2, i)); c.lineWidth = 1.2; c.stroke(p); }
    // steeple
    const X = 505, base = hz + 92, lean = -.055; c.save(); c.translate(X, base); c.rotate(lean);
    const part = (pts: [number, number][], dark: number, ang = 1.57, gap = 4.4) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); c.fillStyle = '#ecdfbd'; c.fill(p); const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), bx: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; within(c, p, () => { hatch(c, bx, ang, gap, (x, y) => dark + (fbm(x / 26, y / 26, 3, 3) - .5) * .5, 2.5, 7); if (dark > .5) hatch(c, bx, ang + .8, gap * 1.4, () => dark - .42, 1.8, 9); }); c.lineWidth = 2; c.stroke(p); };
    part([[-74, 20], [-66, -250], [6, -250], [6, 20]], .72); part([[6, 20], [6, -250], [66, -250], [76, 20]], .2);
    part([[-76, -250], [-76, -266], [8, -266], [8, -250]], .5); part([[8, -250], [8, -266], [76, -266], [76, -250]], .1);
    part([[-62, -266], [3, -506], [8, -266]], .78, 1.8); part([[8, -266], [3, -506], [62, -266]], .24, 1.35);
    for (const [x, y, w, h] of [[-42, -186, 26, 62], [24, -186, 26, 62], [-40, -72, 22, 44], [26, -72, 22, 44]]) { const p = new Path2D(); p.moveTo(x, y + h); p.lineTo(x, y + 12); p.quadraticCurveTo(x, y - 6, x + w / 2, y - 14); p.quadraticCurveTo(x + w, y - 6, x + w, y + 12); p.lineTo(x + w, y + h); p.closePath(); c.fillStyle = INK; c.fill(p); c.strokeStyle = '#ecdfbd'; c.lineWidth = 1.4; for (let q = y + 6; q < y + h; q += 9) { c.beginPath(); c.moveTo(x + 2, q); c.lineTo(x + w - 2, q + 3); c.stroke(); } c.strokeStyle = INK; }
    c.lineWidth = 3; c.beginPath(); c.moveTo(3, -506); c.lineTo(3, -556); c.moveTo(-13, -538); c.lineTo(19, -538); c.stroke();
    // weed along the tide line
    for (let i = 0; i < 90; i++) { const x = -78 + r() * 158, y = -36 - r() * 26; c.lineWidth = 1 + r() * 1.6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + r() * 8 - 4, y + 16, x + r() * 12 - 6, y + 22 + r() * 34); c.stroke(); }
    c.restore();
    // broken reflection
    for (let i = 0; i < 34; i++) { const y = base + 24 + i * 5.4, w = 74 * (1 - i / 60) * (.6 + r() * .5), x = X + i * 1.4 + (r() - .5) * 16; c.lineWidth = 2.6 - i * .045; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w * (.3 + r() * .6), y); c.stroke(); }
    // one small figure with a lantern, for the scale of it
    const fx = 812, fy = hz + 152; c.fillStyle = INK; c.beginPath(); c.moveTo(fx - 11, fy); c.quadraticCurveTo(fx - 11, fy - 34, fx - 3, fy - 46); c.lineTo(fx + 5, fy - 46); c.quadraticCurveTo(fx + 12, fy - 30, fx + 12, fy); c.closePath(); c.fill(); c.beginPath(); c.arc(fx + 1, fy - 53, 6.5, 0, 7); c.fill(); c.beginPath(); c.ellipse(fx + 1, fy - 57, 12, 3, 0, 0, 7); c.fill(); c.lineWidth = 2; c.beginPath(); c.moveTo(fx + 8, fy - 36); c.lineTo(fx + 25, fy - 30); c.lineTo(fx + 25, fy - 22); c.stroke(); c.fillStyle = '#f5ecd2'; c.beginPath(); c.arc(fx + 25, fy - 16, 6, 0, 7); c.fill(); c.lineWidth = 1.4; c.stroke();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; c.lineWidth = .9; c.beginPath(); c.moveTo(fx + 25 + Math.cos(a) * 10, fy - 16 + Math.sin(a) * 10); c.lineTo(fx + 25 + Math.cos(a) * (15 + (i % 2) * 6), fy - 16 + Math.sin(a) * (15 + (i % 2) * 6)); c.stroke(); }
    for (let i = 0; i < 9; i++) { c.lineWidth = 2 - i * .15; c.beginPath(); c.moveTo(fx - 16 + r() * 8, fy + 6 + i * 6); c.lineTo(fx + 12 + r() * 14, fy + 6 + i * 6); c.stroke(); }
  });
  c.lineWidth = 2; c.stroke(frame); plateMark(c, W, H, 30); title(c, W, H - 92, 'St Osk’s Steeple', 'at the second low water, looking toward Ennish'); return k;
}

/** Cut-paper profiles, the cheap portraits of the age. */
export interface Face { brow: number; nose: number; tip: number; chin: number; jaw: number; hair: 'bun' | 'crop' | 'queue' | 'cap' | 'plait' | 'bald'; collar: 'high' | 'open' | 'shawl' | 'robe'; age: number; left?: boolean }
export function profile(f: Face, name: string): HTMLCanvasElement {
  const W = 640, H = 780, [k, c] = sheet(W, H), cx = W / 2, cy = 356; c.save(); c.beginPath(); c.ellipse(cx, cy, 232, 288, 0, 0, 7); c.fillStyle = '#f3ead3'; c.fill(); c.lineWidth = 2; c.stroke(); c.clip();
  if (f.left) { c.translate(W, 0); c.scale(-1, 1); }
  c.translate(cx - 14, cy - 20); c.fillStyle = '#241a12';
  const p = new Path2D(), n = f.nose, t = f.tip, ch = f.chin, a = f.age;
  // forehead, brow, nose, lips, chin, throat; then down the front of the coat, and back up the nape
  p.moveTo(-8, -150); p.bezierCurveTo(44, -152, 78, -122, 84, -82); p.bezierCurveTo(86, -66, 86 + f.brow, -56, 85 + f.brow, -48); p.bezierCurveTo(82, -40, 82, -34, 85, -28);
  p.bezierCurveTo(90 + n * .4, -8, 96 + n, 4 + t, 99 + n, 15 + t); p.bezierCurveTo(100 + n, 24 + t, 92 + n * .4, 27, 85, 28); p.bezierCurveTo(84, 34, 86, 38, 92 - a * 5, 43); p.bezierCurveTo(98 - a * 7, 47, 94 - a * 6, 53, 84, 54); p.bezierCurveTo(90 - a * 4, 57, 94 - a * 6, 63, 88 - a * 3, 69); p.bezierCurveTo(80, 74, 80, 80, 83 + ch * .5, 86); p.bezierCurveTo(88 + ch, 98, 80 + ch, 112, 62 + ch * .5, 115); p.bezierCurveTo(44, 118, 24 + f.jaw, 118, 14 + f.jaw, 114);
  p.bezierCurveTo(12, 136, 14, 152, 20, 170); p.bezierCurveTo(70, 190, 116, 214, 134, 300); p.lineTo(140, 380); p.lineTo(-230, 380); p.bezierCurveTo(-218, 280, -176, 206, -92, 184); p.bezierCurveTo(-76, 166, -74, 130, -84, 92); p.bezierCurveTo(-112, 52, -122, -20, -104, -74); p.bezierCurveTo(-88, -124, -54, -148, -8, -150); p.closePath(); c.fill(p);
  const blob = (x: number, y: number, rx: number, ry: number, ro = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, ro, 0, 7); c.fill(); };
  const hair = new Path2D();
  if (f.hair !== 'bald') { hair.moveTo(74, -112); hair.bezierCurveTo(52, -176, -36, -184, -86, -138); hair.bezierCurveTo(-130, -96, -134, -16, -104, 46); hair.lineTo(-40, 40); hair.lineTo(10, -90); hair.closePath(); c.fill(hair); }
  if (f.hair === 'bun') { blob(-122, -84, 44, 40, .5); blob(-96, -112, 26, 20, .6); } if (f.hair === 'queue') { blob(-108, 66, 20, 26, .3); c.beginPath(); c.moveTo(-118, 80); c.quadraticCurveTo(-150, 150, -128, 214); c.lineTo(-104, 208); c.quadraticCurveTo(-112, 150, -94, 84); c.fill(); c.beginPath(); c.moveTo(-108, 84); c.lineTo(-148, 66); c.lineTo(-146, 102); c.lineTo(-108, 88); c.lineTo(-76, 108); c.lineTo(-78, 70); c.fill(); }
  if (f.hair === 'plait') for (let i = 0; i < 9; i++) blob(-108 - Math.sin(i / 2.6) * 15, 50 + i * 23, 17 - i * .7, 16, i % 2 ? .6 : -.6);
  if (f.hair === 'cap') { c.beginPath(); c.moveTo(86, -98); c.bezierCurveTo(70, -196, -70, -214, -128, -128); c.bezierCurveTo(-154, -82, -146, -18, -120, 32); c.bezierCurveTo(-106, 48, -92, 40, -86, 20); c.bezierCurveTo(-82, -40, -20, -86, 86, -98); c.fill(); for (let i = 0; i < 9; i++) blob(88 - i * 21, -101 + i * i * 1.45 + 4, 13, 8, .3); }
  if (f.hair === 'crop') for (let i = 0; i < 15; i++) { const q = -2.95 + i * .19; blob(-22 + Math.cos(q) * 102, -56 + Math.sin(q) * 106, 14, 12, q); }
  if (f.collar === 'high') { c.beginPath(); c.moveTo(-96, 186); c.lineTo(-88, 116); c.lineTo(26, 142); c.lineTo(44, 182); c.fill(); for (let i = 0; i < 4; i++) blob(40 + i * 8, 170 + i * 17, 20 - i * 2, 11, .5); } if (f.collar === 'shawl') { c.beginPath(); c.moveTo(-122, 206); c.quadraticCurveTo(-94, 138, -20, 150); c.quadraticCurveTo(44, 156, 74, 208); c.fill(); for (let i = 0; i < 26; i++) { c.lineWidth = 3; c.beginPath(); c.moveTo(-210 + i * 14, 262); c.lineTo(-214 + i * 14, 300); c.stroke(); } } if (f.collar === 'robe') { c.beginPath(); c.moveTo(-152, 236); c.quadraticCurveTo(-138, 92, -84, 76); c.lineTo(-52, 170); c.lineTo(64, 210); c.fill(); } if (f.collar === 'open') { c.beginPath(); c.moveTo(-100, 192); c.lineTo(-84, 136); c.lineTo(-20, 180); c.fill(); c.beginPath(); c.moveTo(20, 172); c.lineTo(56, 150); c.lineTo(74, 208); c.fill(); }
  c.fillStyle = '#241a12'; if (a > .6 && f.hair !== 'cap') { c.strokeStyle = '#f3ead3'; c.lineWidth = 1.4; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-20, -40, 60 + i * 8, -2.7, -1.5 + i * .03); c.stroke(); } c.strokeStyle = INK; }
  c.restore(); c.lineWidth = 1.2; c.beginPath(); c.ellipse(cx, cy, 244, 300, 0, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.ellipse(cx, cy, 252, 308, 0, 0, 7); c.stroke(); c.textAlign = 'center'; c.fillStyle = INK; c.font = 'italic 34px Fell, serif'; c.fillText(name, cx, H - 48); return k;
}

/** The seal of the court that sits on the sand. */
export function seal(): HTMLCanvasElement {
  const S = 900, [k, c] = sheet(S, S), o = S / 2; const ring = (r: number, w: number) => { c.lineWidth = w; c.beginPath(); c.arc(o, o, r, 0, 7); c.stroke(); }; ring(390, 5); ring(376, 1.4); ring(284, 1.4); ring(272, 3.4);
  const text = 'THE · SEA · SHALL · ANSWER · ✦ · SIGILLVM · ASSISAE · REFLVXVS · ✦ · '; c.font = "46px 'Fell SC', serif"; c.textAlign = 'center'; const tw = [...text].map((x) => c.measureText(x).width), sum = tw.reduce((a, b) => a + b, 0); let a = -Math.PI * .84; [...text].forEach((ch, i) => { const da = (tw[i] / sum) * Math.PI * 2; a += da / 2; c.save(); c.translate(o + Math.cos(a) * 314, o + Math.sin(a) * 314); c.rotate(a + Math.PI / 2); c.fillText(ch, 0, 0); c.restore(); a += da / 2; });
  const inner = new Path2D(); inner.arc(o, o, 270, 0, 7);
  within(c, inner, () => {
    for (let i = 0; i < 12; i++) { const y = o + 96 + i * 17; c.lineWidth = 3.4 - i * .1; c.beginPath(); for (let x = o - 280; x <= o + 280; x += 6) { const yy = y + Math.sin(x / 26 + i * 1.7) * 6; if (x === o - 280) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke(); }
    hatch(c, [o - 270, o - 270, 540, 370], 0, 9, (x, y) => (y > o + 90 ? 0 : .22 + Math.max(0, (o - y) / 900)), 1.7, 3);
  });
  c.fillStyle = '#eee1c0'; c.strokeStyle = INK;
  const line = (pts: number[], w = 4, fill = false) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) if (i) c.lineTo(o + pts[i], o + pts[i + 1]); else c.moveTo(o + pts[i], o + pts[i + 1]); if (fill) { c.closePath(); c.fill(); } c.lineWidth = w; c.stroke(); };
  line([-9, 122, -7, -186, 7, -186, 9, 122], 4, true); line([-168, -128, 0, -152, 168, -128], 7); c.beginPath(); c.arc(o, o - 196, 15, 0, 7); c.fill(); c.stroke();
  for (const s of [-1, 1]) { const x = s * 164; line([x, -128, x - 58, 8], 2.4); line([x, -128, x + 58, 8], 2.4); c.beginPath(); c.moveTo(o + x - 66, o + 8); c.quadraticCurveTo(o + x, o + 66, o + x + 66, o + 8); c.closePath(); c.fill(); c.lineWidth = 4; c.stroke(); }
  // a house in one pan, a wave in the other
  line([-190, 6, -190, -28, -164, -52, -138, -28, -138, 6], 3, true); c.lineWidth = 4; c.beginPath(); c.moveTo(o + 124, o + 4); c.bezierCurveTo(o + 128, o - 44, o + 186, o - 54, o + 190, o - 20); c.bezierCurveTo(o + 176, o - 34, o + 158, o - 24, o + 168, o + 4); c.stroke(); return k;
}
/** The lantern eel, as a naturalist would have had it drawn. */
export function eel(): HTMLCanvasElement {
  const W = 1300, H = 820, [k, c] = sheet(W, H), spine: [number, number, number][] = [];
  for (let i = 0; i <= 160; i++) { const t = i / 160; spine.push([170 + t * 900 + Math.sin(t * 7.4) * 46, 390 + Math.sin(t * 8.6 + .5) * (150 - t * 26), 52 * Math.sin(Math.min(1, t * 3.4 + .34) * 1.5708) * (1 - t ** 2.6 * .97)]); }
  const edge = (s: number, q = 1) => spine.map(([x, y, r], i) => { const a = spine[Math.max(0, i - 1)], b = spine[Math.min(160, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - ((b[1] - a[1]) / l) * r * s * q, y + ((b[0] - a[0]) / l) * r * s * q]; }), up = edge(-1), dn = edge(1), fin = edge(-1, 1.62);
  c.lineWidth = 1; fin.forEach(([x, y], i) => { if (i > 38) { c.beginPath(); c.moveTo(...(up[i] as [number, number])); c.lineTo(x + 5, y); c.stroke(); } }); c.lineWidth = 1.8; c.beginPath(); fin.slice(38).forEach(([x, y], i) => (i ? c.lineTo(x + 5, y) : c.moveTo(...(up[38] as [number, number])))); c.stroke();
  const body = new Path2D(); body.moveTo(spine[0][0] - 34, spine[0][1] + 4); [...up, ...dn.reverse()].forEach(([x, y]) => body.lineTo(x, y)); body.closePath(); c.fillStyle = '#efe3c4'; c.fill(body);
  within(c, body, () => { for (let i = 0; i < 160; i++) { const [x, y, r] = spine[i], a = spine[Math.max(0, i - 1)], b = spine[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (const h of [0, .5]) cut(c, x - nx * r + h * 5, y - ny * r, x + nx * r * .55 + 7 + h * 5, y + ny * r * .55, (px, py) => { const q = ((px - x) * nx + (py - y) * ny) / r; return .72 - (q + 1) * .5 + (fbm(px / 22, py / 22, 6, 3) - .5) * .7; }, 2.8, .4, i); } });
  c.lineWidth = 2.6; c.stroke(body); c.fillStyle = '#f7efd8';
  for (let i = 14; i < 150; i += 9) { const [x, y, r] = spine[i]; c.beginPath(); c.arc(x, y + r * .2, 5.4 * (1 - i / 260), 0, 7); c.fill(); c.lineWidth = 1.6; c.stroke(); for (let j = 0; j < 8; j++) { const q = j * .785; c.lineWidth = .8; c.beginPath(); c.moveTo(x + Math.cos(q) * 8, y + r * .2 + Math.sin(q) * 8); c.lineTo(x + Math.cos(q) * 13, y + r * .2 + Math.sin(q) * 13); c.stroke(); } }
  const [hx, hy] = spine[3]; c.beginPath(); c.arc(hx + 6, hy - 14, 9, 0, 7); c.fill(); c.lineWidth = 2; c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(hx + 5, hy - 14, 4.6, 0, 7); c.fill(); c.lineWidth = 2.4; c.beginPath(); c.moveTo(hx - 48, hy + 8); c.quadraticCurveTo(hx - 12, hy + 20, hx + 20, hy + 12); c.stroke(); c.beginPath(); c.moveTo(hx + 62, hy - 6); c.quadraticCurveTo(hx + 76, hy + 12, hx + 62, hy + 28); c.stroke();
  c.font = 'italic 25px Fell, serif'; c.textAlign = 'left'; c.fillText('a', hx + 58, hy - 84); c.fillText('b', spine[86][0] + 8, spine[86][1] + 104); c.lineWidth = 1; c.beginPath(); c.moveTo(hx + 62, hy - 78); c.lineTo(hx + 68, hy - 20); c.moveTo(spine[86][0] + 12, spine[86][1] + 82); c.lineTo(spine[86][0], spine[86][1] + 24); c.stroke();
  plateMark(c, W, H); title(c, W, H - 106, 'The Lantern Eel', 'a. the gill   b. the lamps, drawn at half their brightness'); return k;
}
