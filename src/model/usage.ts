import { plain } from './text.ts';
const STOP = new Set('a about above after again against all almost along already also although always am an and another any are around as asked at away back be because been before behind being below between both but by came can could did do does done down each else even ever every felt few for from get give go going gone got had has have having he her here hers herself him himself his how however i if in into is it its itself just knew know last left less let like little long looked made make many may me might mine more most much must my myself near never next no nor not nothing now of off on once one only or other our ours out over own perhaps put quite rather re said same saw say see seem seemed she should since so some something still such take than that the their theirs them themselves then there these they thing things think this those though thought through to told too took toward towards turned two under until up upon us very was way we well went were what when where which while who whom whose why will with within without would yet you your yours yourself d ll m s t ve don didn doesn wasn weren couldn wouldn shouldn isn aren hadn hasn haven won'.split(' '));
const W = /[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu;
export function wordCounts(bodies: string[], small: boolean): [string, number][] {
  const c = new Map<string, number>();
  for (const b of bodies) for (const m of plain(b).toLowerCase().matchAll(W)) { const x = m[0].replace(/’/g, "'"); if (x.length > 1 && (small || (!STOP.has(x) && !STOP.has(x.replace(/'\w+$/, ''))))) c.set(x, (c.get(x) ?? 0) + 1); }
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
/** Phrases of three to six words that turn up at least three times. A phrase is dropped when a longer one accounts for it. */
export function phrases(bodies: string[]): [string, number][] {
  const c = new Map<string, number>();
  for (const b of bodies) for (const line of plain(b).toLowerCase().split(/[.!?;:\n“”"—()]+/)) { const t = [...line.matchAll(W)].map((m) => m[0]); for (let n = 3; n <= 6; n++) for (let i = 0; i + n <= t.length; i++) { const s = t.slice(i, i + n); if (s.some((x) => !STOP.has(x) && x.length > 2)) { const k = s.join(' '); c.set(k, (c.get(k) ?? 0) + 1); } } }
  const out = [...c].filter((x) => x[1] >= 3).sort((a, b) => b[0].length - a[0].length), keep: [string, number][] = [];
  for (const [p, n] of out) if (!keep.some(([q, m]) => m >= n && ` ${q} `.includes(` ${p} `))) keep.push([p, n]);
  return keep.sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
}
/** Capitalised names used mid-sentence that nobody has made a page for. */
export function strangers(bodies: string[], known: Set<string>): { name: string; n: number; near: string }[] {
  const c = new Map<string, { n: number; near: string }>();
  for (const b of bodies) { const t = plain(b); for (const m of t.matchAll(/(?<=[\p{Ll},;]\s)(\p{Lu}[\p{Ll}’']{2,}(?:\s(?:of the |of |the )?\p{Lu}[\p{Ll}’']+)*)/gu)) { const x = m[1].replace(/[’']s?$/, ''), i = m.index; const o = c.get(x) ?? { n: 0, near: t.slice(Math.max(0, i - 40), i + x.length + 40).replace(/\n/g, ' ') }; o.n++; c.set(x, o); } }
  return [...c].filter(([x]) => { const l = x.toLowerCase(); return !known.has(l) && ![...known].some((k) => k.split(/\s+/).includes(l) || l.includes(k)); }).map(([name, o]) => ({ name, ...o })).sort((a, b) => b.n - a.n);
}
