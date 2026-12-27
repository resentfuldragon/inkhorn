/** Little drawings for maps. Each is built from strokes with a shaky hand, a dozen variants to a kind. */
import type { StampKind } from '../model/types.ts';
import { rng } from '../model/id.ts';

export interface Op { p: Path2D; fill?: 'paper' | 'ink' | 'roof' | 'leaf' | 'shade' | 'water'; lw?: number }
type R = () => number;
type Pt = [number, number];
const VAR = 12;
export const STAMPS: { group: string; items: [StampKind, string][] }[] = [
  { group: 'Land', items: [['mountain', 'Mountain'], ['peak', 'High peak'], ['volcano', 'Volcano'], ['hill', 'Hills'], ['rock', 'Rocks'], ['dune', 'Dunes']] },
  { group: 'Growth', items: [['oak', 'Broadleaf wood'], ['pine', 'Pine wood'], ['palm', 'Palms'], ['marsh', 'Marsh']] },
  { group: 'Dwellings', items: [['village', 'Village'], ['town', 'Town'], ['city', 'City'], ['castle', 'Castle'], ['tower', 'Tower'], ['port', 'Harbour'], ['temple', 'Temple'], ['camp', 'Camp'], ['mine', 'Mine'], ['bridge', 'Bridge'], ['ruin', 'Ruin'], ['stones', 'Standing stones']] },
  { group: 'At sea', items: [['ship', 'Ship'], ['serpent', 'Sea serpent'], ['whale', 'Whale']] },
];
export const SPREAD: Partial<Record<StampKind, number>> = { mountain: .62, peak: .7, hill: .7, oak: .42, pine: .36, palm: .6, marsh: .8, dune: .9, rock: .8 };

const line = (pts: Pt[], r: R, j = 1.2, close = false) => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => {
    if (!i) { p.moveTo(x, y); return; }
    const [a, b] = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(x - a, y - b) / 11));
    for (let k = 1; k <= n; k++) { const t = k / n, e = k === n ? 0 : j; p.lineTo(a + (x - a) * t + (r() - .5) * 2 * e, b + (y - b) * t + (r() - .5) * 2 * e); }
  });
  if (close) p.closePath();
  return p;
};
const lines = (ls: Pt[][], r: R, j = .7) => { const p = new Path2D(); for (const l of ls) p.addPath(line(l, r, j)); return p; };
const curve = (d: string) => new Path2D(d);

function house(x: number, y: number, w: number, h: number, r: R, out: Op[], tall = false) {
  const g = w * .42, top = y - h - w * .3;
  out.push({ p: line([[x, y], [x, y - h], [x + g / 2, top], [x + g, y - h], [x + g, y]], r, .5, true), fill: 'paper', lw: 1.3 });
  out.push({ p: line([[x + g, y], [x + g, y - h], [x + w, y - h], [x + w, y]], r, .5, true), fill: 'paper', lw: 1.3 });
  out.push({ p: line([[x + g / 2, top], [x + g, y - h], [x + w, y - h], [x + w - g / 2, top]], r, .4, true), fill: 'roof', lw: 1.3 });
  if (tall) { out.push({ p: line([[x + g * .15, y - h], [x + g * .15, y - h * 2.300], [x + g / 2, y - h * 3.400], [x + g * .85, y - h * 2.300], [x + g * .85, y - h]], r, .4, true), fill: 'roof', lw: 1.3 }); out.push({ p: lines([[[x + g / 2, y - h * 3.400], [x + g / 2, y - h * 3.900]], [[x + g / 2 - 2, y - h * 3.700], [x + g / 2 + 2, y - h * 3.700]]], r, 0), lw: 1.1 }); }
  else out.push({ p: line([[x + g * .4, y], [x + g * .4, y - h * .5], [x + g * .62, y - h * .5], [x + g * .62, y]], r, .1), lw: .9 });
}
function tower(x: number, y: number, w: number, h: number, r: R, out: Op[], cone = false) {
  out.push({ p: line([[x - w / 2, y], [x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y]], r, .5, true), fill: 'paper', lw: 1.4 });
  if (cone) out.push({ p: line([[x - w * .66, y - h], [x, y - h - w * 1.500], [x + w * .66, y - h]], r, .4, true), fill: 'roof', lw: 1.4 });
  else { const b: Pt[] = [[x - w * .66, y - h + 1]]; for (let i = 0; i < 3; i++) { const a = x - w * .66 + (w * 1.320 * i) / 3, q = (w * 1.320) / 3; b.push([a, y - h - 6], [a + q * .55, y - h - 6], [a + q * .55, y - h - 3], [a + q, y - h - 3]); } b.push([x + w * .66, y - h + 1]); out.push({ p: line(b, r, 0, true), fill: 'paper', lw: 1.2 }); }
  out.push({ p: lines([[[x + w * .18, y - 2], [x + w * .18, y - h + 4]], [[x + w * .33, y - 2], [x + w * .33, y - h + 4]]], r, .3), lw: .7 });
  out.push({ p: lines([[[x - w * .15, y - h * .6], [x - w * .15, y - h * .6 - 5]]], r, 0), lw: 2 });
}
const DRAW: Record<StampKind, (r: R) => Op[]> = {
  mountain: (r) => {
    const h = 52 + r() * 18, px = (r() - .5) * 16, L = -46 - r() * 8, Rr = 44 + r() * 10, out: Op[] = [];
    const left: Pt[] = [[L, 0], [L * .62, -h * (.28 + r() * .1)], [L * .34, -h * (.6 + r() * .08)], [px, -h]], right: Pt[] = [[px, -h], [Rr * .3 + px * .5, -h * (.66 + r() * .1)], [Rr * .62, -h * (.3 + r() * .1)], [Rr, 0]];
    out.push({ p: line([...left, ...right.slice(1)], r, 1.5, true), fill: 'paper', lw: 0 });
    const ridge: Pt[] = [[px, -h], [px + 5, -h * .76], [px - 3, -h * .55], [px + 6 + r() * 4, -h * .32], [px + 1, -h * .1]];
    const sh = new Path2D(); sh.addPath(line([...right, [px + 8, 0], ...ridge.slice(1).reverse()], r, .8, true)); out.push({ p: sh, fill: 'shade', lw: 0 });
    out.push({ p: line([...left, ...right.slice(1)], r, 1.5), lw: 1.9 }, { p: line(ridge, r, 1), lw: 1.2 });
    const ht: Pt[][] = [];
    for (let i = 1; i < 9; i++) { const t = i / 9.500, x = px + (Rr - px) * t, y = -h * (1 - t) * .97, l = 9 + r() * 11; ht.push([[x - 1, y + 3], [x - 5 - r() * 3, y + 3 + l * (1 - t * .5)]]); }
    out.push({ p: lines(ht, r), lw: .95 }, { p: lines([[[L * .5, -h * .3], [L * .42, -h * .14]], [[L * .28, -h * .52], [L * .2, -h * .3]]], r), lw: .8 });
    return out;
  },
  peak: (r) => {
    const h = 84 + r() * 18, px = (r() - .5) * 12, out: Op[] = [], L = -42, Q = 42;
    const o: Pt[] = [[L, 0], [L * .66, -h * .3], [L * .42, -h * .44], [L * .22, -h * .76], [px, -h], [Q * .24, -h * .72], [Q * .4, -h * .48], [Q * .7, -h * .26], [Q, 0]];
    out.push({ p: line(o, r, 1.400, true), fill: 'paper', lw: 0 }, { p: line([[px, -h], [Q * .24, -h * .72], [Q * .4, -h * .48], [Q * .7, -h * .26], [Q, 0], [px + 6, 0], [px + 10, -h * .4], [px - 2, -h * .66]], r, .8, true), fill: 'shade', lw: 0 });
    out.push({ p: line(o, r, 1.400), lw: 2 }, { p: line([[L * .25, -h * .7], [L * .1, -h * .6], [px, -h * .72], [px + 5, -h * .58], [Q * .16, -h * .7], [Q * .26, -h * .64]], r, .4), lw: 1.200 });
    const ht: Pt[][] = []; for (let i = 0; i < 11; i++) { const t = .3 + i * .062, x = px + (Q - px) * t * .95, y = -h * (1 - t) * .9; ht.push([[x, y + 2], [x - 6, y + 13 + r() * 8]]); }
    out.push({ p: lines(ht, r), lw: .95 });
    return out;
  },
  volcano: (r) => {
    const out: Op[] = [], o: Pt[] = [[-50, 0], [-28, -30], [-13, -58], [-6, -55], [2, -59], [12, -56], [28, -28], [52, 0]];
    out.push({ p: line(o, r, 1.200, true), fill: 'paper', lw: 0 }, { p: line([[12, -56], [28, -28], [52, 0], [8, 0], [12, -20], [4, -40]], r, .8, true), fill: 'shade', lw: 0 }, { p: line(o, r, 1.200), lw: 1.900 });
    out.push({ p: curve('M-9-56C-6-50 6-50 9-56M0-52C-3-40 4-34 0-24M6-50C10-40 7-34 12-28'), lw: 1.200 }, { p: curve('M0-62C-9-70 7-76-2-84C-11-91 5-97 14-93C24-90 22-101 32-101M6-66C14-72 10-80 18-82'), lw: 1.200 });
    return out;
  },
  hill: (r) => { const out: Op[] = []; for (const [x, w, h, y] of [[-20 - r() * 8, 24, 20 + r() * 6, 0], [18 + r() * 8, 28, 24 + r() * 6, 0], [0, 25, 18, 8]] as const) { const p = new Path2D(); p.moveTo(x - w, y); p.bezierCurveTo(x - w * .6, y - h * 1.250, x + w * .5, y - h * 1.350, x + w, y); out.push({ p, fill: 'paper', lw: 1.500 }); const ht: Pt[][] = []; for (let i = 0; i < 4; i++) ht.push([[x + w * (.3 + i * .16), y - h * (.82 - i * .2)], [x + w * (.18 + i * .16), y - h * (.5 - i * .14)]]); out.push({ p: lines(ht, r, .4), lw: .85 }); } return out; },
  rock: (r) => { const out: Op[] = []; for (let i = 0; i < 4; i++) { const x = (i - 1.500) * 20 + r() * 6, y = (r() - .5) * 12, s = 8 + r() * 6; out.push({ p: line([[x - s, y], [x - s * .7, y - s], [x + s * .1, y - s * 1.400], [x + s * .8, y - s * .8], [x + s, y]], r, .5, true), fill: 'paper', lw: 1.300 }, { p: lines([[[x + s * .1, y - s * 1.400], [x + s * .2, y - s * .3]], [[x + s * .5, y - s * .8], [x + s * .5, y - 1]]], r, .3), lw: .8 }); } return out; },
  dune: (r) => { const p = new Path2D(); for (let i = 0; i < 4; i++) { const x = (i % 2 ? 16 : -20) + r() * 8, y = i * 11 - 22; p.moveTo(x - 26, y); p.quadraticCurveTo(x - 8, y - 13, x + 2, y - 7); p.quadraticCurveTo(x + 10, y - 1, x + 26, y); p.moveTo(x + 2, y - 7); p.quadraticCurveTo(x - 2, y - 2, x + 5, y); } return [{ p, lw: 1.200 }]; },
  oak: (r) => {
    const out: Op[] = [], w = 15 + r() * 4, h = 26 + r() * 6, cy = -h * .66;
    out.push({ p: line([[-2, 0], [-1.500, cy + 6], [1.500, cy + 6], [2.500, 0]], r, .3, true), fill: 'ink', lw: .8 });
    const p = new Path2D(), n = 9; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2 - 1.200, k = 1 + (r() - .5) * .16, x = Math.cos(a) * w * k, y = cy + Math.sin(a) * w * .84 * k; if (!i) p.moveTo(x, y); else { const b = ((i - .5) / n) * Math.PI * 2 - 1.200; p.quadraticCurveTo(Math.cos(b) * w * 1.360, cy + Math.sin(b) * w * 1.160, x, y); } } p.closePath();
    out.push({ p, fill: 'leaf', lw: 1.300 }); const ht: Pt[][] = []; for (let i = 0; i < 5; i++) ht.push([[w * (.1 + i * .16), cy + w * (.6 - i * .22)], [w * (.35 + i * .13), cy + w * (.4 - i * .22)]]); out.push({ p: lines(ht, r, .3), lw: .8 });
    return out;
  },
  pine: (r) => { const h = 32 + r() * 9, w = 10 + r() * 2.500, o: Pt[] = [[0, -h]]; for (let i = 1; i <= 3; i++) { const y = -h + (h * .86 * i) / 3; o.push([(w * i) / 3, y], [((w * i) / 3) * .55, y - 1.500]); } const b = o.slice(1).map(([x, y]): Pt => [-x, y]).reverse(); return [{ p: line([[0, 0], [0, -h * .2]], r, 0), lw: 2 }, { p: line([...o.slice(0, -1), [-(w * .98), -h * .14], ...b.slice(2)], r, .4, true), fill: 'leaf', lw: 1.200 }, { p: lines([[[2, -h * .72], [4, -h * .62]], [[2.500, -h * .5], [6, -h * .38]], [[3, -h * .3], [8, -h * .18]], [[0, -h * .42], [2, -h * .28]]], r, .2), lw: .8 }]; },
  palm: (r) => { const k = r() > .5 ? 1 : -1, p = new Path2D(`M0 0C${2 * k}-12 ${3 * k}-22 ${8 * k}-31M${3 * k} 0C${4 * k}-12 ${5 * k}-20 ${9 * k}-31`), f = new Path2D(), x = 8 * k, y = -32; for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI + (r() - .5) * .2, l = 15 + r() * 4; f.moveTo(x, y); f.quadraticCurveTo(x + Math.cos(a) * l * .6, y + Math.sin(a) * l * .8 - 4, x + Math.cos(a) * l, y + Math.sin(a) * l * .4 + 6); } return [{ p, lw: 1.200 }, { p: f, lw: 1.700 }]; },
  marsh: (r) => { const p = new Path2D(); for (let i = 0; i < 4; i++) { const x = (i % 2 ? 14 : -18) + r() * 8, y = i * 9 - 16; for (const [a, l] of [[-.45, 8], [-.18, 11], [.05, 13], [.28, 10], [.5, 7]]) { p.moveTo(x + a * 6, y); p.lineTo(x + a * 6 + Math.sin(a) * l, y - l); } p.moveTo(x - 13, y + 1); p.lineTo(x + 13, y + 1); p.moveTo(x - 7, y + 4); p.lineTo(x + 6, y + 4); } return [{ p, lw: 1 }]; },
  village: (r) => { const o: Op[] = []; house(-24, -5, 19, 8, r, o); house(4, -8, 20, 8, r, o); house(-10, 3, 22, 9, r, o); return o; },
  town: (r) => { const o: Op[] = []; house(-14, -14, 20, 9, r, o, true); house(-36, -8, 20, 9, r, o); house(10, -10, 22, 9, r, o); house(-24, 2, 22, 9, r, o); house(2, 4, 24, 10, r, o); return o; },
  city: (r) => { const o: Op[] = []; house(-10, -24, 24, 11, r, o, true); house(-34, -18, 21, 10, r, o); house(14, -19, 22, 10, r, o); house(-22, -10, 22, 10, r, o); house(4, -9, 23, 10, r, o); const w: Pt[] = [[-46, 6], [-46, -7]]; for (let x = -46; x < 46; x += 8) w.push([x + 4, -7], [x + 4, -4], [x + 8, -4], [x + 8, -7]); w.push([46, -7], [46, 6]); o.push({ p: line(w, r, .2, true), fill: 'paper', lw: 1.300 }); o.push({ p: curve('M-6 6V0C-6-6 6-6 6 0V6z'), fill: 'ink', lw: 1 }); tower(-46, 8, 12, 24, r, o, true); tower(46, 8, 12, 24, r, o, true); return o; },
  castle: (r) => { const o: Op[] = []; tower(0, -6, 20, 40, r, o, true); o.push({ p: line([[-26, 2], [-26, -18], [26, -18], [26, 2]], r, .5, true), fill: 'paper', lw: 1.400 }); tower(-27, 4, 13, 30, r, o); tower(27, 4, 13, 30, r, o); o.push({ p: curve('M-5 2V-5C-5-12 5-12 5-5V2z'), fill: 'ink', lw: 1 }); return o; },
  tower: (r) => { const o: Op[] = []; tower(0, 0, 15, 44, r, o, true); o.push({ p: lines([[[-16, 1], [16, 1]]], r, 1), lw: 1 }); return o; },
  port: (r) => { const o: Op[] = []; house(-28, -8, 20, 8, r, o); house(-6, -10, 21, 9, r, o); o.push({ p: curve('M26-30V-4M20-24H32M17-12C18-3 34-3 35-12M17-12l-3 4M17-12l4 2M35-12l3 4M35-12l-4 2'), lw: 1.700 }, { p: curve('M26-36a3 3 0 1 0 .1 0z'), lw: 1.400 }, { p: curve('M-32 2q5-4 10 0t10 0 10 0 10 0 10 0 10 0'), lw: 1.200 }); return o; },
  temple: (r) => { const o: Op[] = [{ p: line([[-28, 0], [-28, -4], [28, -4], [28, 0]], r, .3, true), fill: 'paper', lw: 1.300 }]; for (let i = 0; i < 5; i++) o.push({ p: line([[-23 + i * 11.500 - 2.500, -4], [-23 + i * 11.500 - 2.500, -24], [-23 + i * 11.500 + 2.500, -24], [-23 + i * 11.500 + 2.500, -4]], r, .2, true), fill: 'paper', lw: 1.100 }); o.push({ p: line([[-30, -24], [0, -40], [30, -24]], r, .4, true), fill: 'roof', lw: 1.400 }); return o; },
  camp: (r) => { const o: Op[] = []; for (const [x, y, s] of [[-16, -4, 13], [14, -6, 12], [0, 4, 15]]) o.push({ p: line([[x - s, y], [x, y - s * 1.300], [x + s, y]], r, .4, true), fill: 'paper', lw: 1.300 }, { p: line([[x - 3, y], [x, y - s * 1.300], [x + 3, y]], r, 0), lw: .9 }, { p: lines([[[x, y - s * 1.300], [x + 3, y - s * 1.550]], [[x, y - s * 1.300], [x - 3, y - s * 1.550]]], r, 0), lw: 1 }); return o; },
  mine: (r) => [{ p: line([[-26, 0], [-18, -20], [-2, -30], [16, -22], [26, 0]], r, 1.200, true), fill: 'paper', lw: 1.500 }, { p: curve('M-9 0V-13H9V0z'), fill: 'ink', lw: 1 }, { p: lines([[[-12, 0], [-12, -15], [12, -15], [12, 0]]], r, .3), lw: 2 }, { p: curve('M20-38L34-24M18-28C22-38 28-40 36-38'), lw: 1.600 }],
  bridge: (r) => [{ p: curve('M-30 0C-16-15 16-15 30 0V-7C16-22-16-22-30-7z'), fill: 'paper', lw: 1.300 }, { p: curve('M-20 0C-18-8-6-8-5-1M5-1C6-8 18-8 20 0'), lw: 1.200 }, { p: lines([[[-14, -14], [-14, -9]], [[0, -17], [0, -11]], [[14, -14], [14, -9]]], r, 0), lw: .8 }],
  ruin: (r) => { const o: Op[] = []; for (const [x, h] of [[-24, 18 + r() * 8], [-10, 28], [6, 12 + r() * 5], [21, 22]]) o.push({ p: line([[x - 4, 0], [x - 4, -h + 3], [x - 1, -h], [x + 1, -h + 4], [x + 4, -h + 1], [x + 4, 0]], r, .4, true), fill: 'paper', lw: 1.300 }, { p: lines([[[x + 1.500, -2], [x + 1.500, -h + 7]]], r, .2), lw: .7 }); o.push({ p: line([[-15, -28], [-4, -28], [-3, -24], [-14, -24]], r, .3, true), fill: 'paper', lw: 1.200 }, { p: lines([[[-32, 1], [30, 1]], [[-2, 4], [14, 4]]], r, .6), lw: 1 }); return o; },
  stones: (r) => { const o: Op[] = []; for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI, x = Math.cos(a) * 26, y = Math.sin(a) * 9; const h = 13 + r() * 6; o.push({ p: line([[x - 3.500, y], [x - 2.500, y - h], [x + 2.500, y - h + 1.500], [x + 3.500, y]], r, .4, true), fill: 'paper', lw: 1.200 }); } for (const x of [-13, 12]) o.push({ p: line([[x - 4, 6], [x - 3, -11], [x + 3, -10], [x + 4, 6]], r, .4, true), fill: 'paper', lw: 1.300 }); return o; },
  ship: () => [{ p: curve('M-27-11C-24 1-16 5 0 5C15 5 23 1 28-15L20-13V-9H-19V-13z'), fill: 'paper', lw: 1.600 }, { p: curve('M-22-5C-8-1 10-1 24-7M-20-1C-8 2 8 2 21-2'), lw: .8 }, { p: curve('M-11-10V-46M7-10V-52M28-15L40-22'), lw: 1.500 }, { p: curve('M-20-17C-14-21-14-33-18-41H-2C2-32 2-23-1-17zM-3-17C3-23 4-36-1-46H17C22-36 21-24 17-17z'), fill: 'paper', lw: 1.300 }, { p: curve('M-11-46q6-4 11 0M7-52q6-4 12 0'), lw: 1.200 }, { p: curve('M-38 9q6-4 12 0t12 0 12 0 12 0 12 0 12 0'), lw: 1 }],
  serpent: () => [{ p: curve('M-52 2C-50-14-34-16-31 2z'), fill: 'paper', lw: 1.500 }, { p: curve('M-23 2C-21-26 3-26 5 2H-3C-4-13-14-13-15 2z'), fill: 'paper', lw: 1.500 }, { p: curve('M14 2C14-18 18-36 32-39C42-41 49-34 47-31L37-29C28-28 25-14 25 2z'), fill: 'paper', lw: 1.500 }, { p: curve('M33-39C32-46 27-47 25-45M37-34h.6M47-31L52-28M17-14l-5-3M19-23l-6-3M-19-14l-5-4M-9-19l-1-6M1-13l5-4M20-8h5M21-15h5M23-22h5'), lw: 1.300 }, { p: curve('M-58 4q6-4 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0'), lw: 1 }],
  whale: () => [{ p: curve('M-34 2C-34-20-6-28 14-14C24-7 30-10 34-20C29-24 27-30 28-33C33-32 37-28 38-26C41-30 46-31 50-29C49-23 44-20 40-18C36-4 24 2 14 2z'), fill: 'paper', lw: 1.600 }, { p: curve('M-33-4C-24-3-18-5-15-9M-20-12h.5M-10 0C-8-6-2-8 3-7M-14-23C-16-32-22-35-27-32M-14-23C-13-33-8-37-3-33M-14-23V-36'), lw: 1.200 }, { p: curve('M-42 5q6-4 12 0t12 0 12 0 12 0 12 0 12 0'), lw: 1 }],
};
const cache = new Map<string, Op[]>();
export function stampOps(k: StampKind, seed: number): Op[] {
  const v = seed % VAR, key = `${k}${v}`;
  let o = cache.get(key);
  if (!o) cache.set(key, o = DRAW[k](rng(v * 977 + k.charCodeAt(0) * 31 + k.length)));
  return o;
}
