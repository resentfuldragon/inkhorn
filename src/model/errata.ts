import type { Entry, Id, MNode, WDate, World } from './types.ts';
import { ageAt, cmpDate, fmtDate, isDate, toDay, toDayEnd } from './calendar.ts';
import { nodeTitle, plain, plural, readingOrder } from './text.ts';

/** A sentence made of words and links. */
export type Bit = string | { e: Id } | { n: Id; t: string } | { m: Id; t: string } | { tale: Id; t: string };
export interface Erratum { key: string; group: Group; sure: boolean; say: Bit[] }
export type Group = 'time' | 'kin' | 'place' | 'telling' | 'spelling' | 'loose';
export const GROUPS: [Group, string, string][] = [
  ['time', 'Dates', 'Lives, events and things that do not fit together in time'], ['kin', 'Families', 'Parents, children and their ages'],
  ['place', 'Being in two places', 'Who was where, and whether they could have got there'], ['telling', 'In the manuscript', 'Scenes against the dates of the world'],
  ['spelling', 'Names nearly right', 'Words in the manuscript one letter away from a name'], ['loose', 'Loose ends', 'Things that lead nowhere or appear twice'],
];

/** For each sort of entry: its first and last date, and how to say that the last comes too early. */
const SPANS: Record<string, [string, string, string, string]> = { character: ['born', 'died', 'died', 'being born'], event: ['start', 'end', 'ends', 'it begins'], place: ['founded', 'ruined', 'was ruined', 'it was founded'], faction: ['founded', 'ended', 'was dissolved', 'it was founded'] };
const list = (v: unknown): Id[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' && v ? [v] : []);

/** One letter changed, missing, added, or two swapped. */
export function nearly(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

export function errata(w: World): Erratum[] {
  const out: Erratum[] = [], cal = w.calendar, E = w.entries, all = Object.values(E);
  const add = (group: Group, sure: boolean, key: string, ...say: Bit[]) => {
    // an era written "o.B." already ends in a stop
    const last = say[say.length - 1]; if (typeof last === 'string') say[say.length - 1] = last.replace(/\.\.$/, '.');
    out.push({ key: `${group}:${key}`, group, sure, say });
  };
  const when = (e: Entry | undefined, f: string): WDate | null => { const v = e?.fields[f]; return isDate(v) ? v : null; };
  /** certainly earlier: the whole of a lies before any of b. "About" dates get a year's grace. */
  const before = (a: WDate | null, b: WDate | null) => !!a && !!b && (a.circa || b.circa ? a.y + 1 < b.y : toDayEnd(cal, a) < toDay(cal, b));
  const d = (x: WDate) => fmtDate(cal, x);

  // --- dates
  for (const e of all) {
    const s = SPANS[e.kind]; if (!s) continue;
    const a = when(e, s[0]), b = when(e, s[1]);
    if (before(b, a)) add('time', true, `span:${e.id}`, { e: e.id }, ` ${s[2]} in ${d(b!)}, before ${s[3]} in ${d(a!)}.`);
  }
  const alive = (group: Group, id: Id, on: WDate | null, to: WDate | null, key: string, what: Bit[]) => {
    const p = E[id]; if (!p || !on || !SPANS[p.kind]) return;
    const [f0, f1] = SPANS[p.kind], a = when(p, f0), b = when(p, f1);
    if (before(to ?? on, a)) add(group, true, `early:${key}:${id}`, { e: id }, group === 'telling' ? ' tells ' : ' takes part in ', ...what, `, in ${d(on)}, but ${p.kind === 'character' ? 'was not born' : 'did not exist'} until ${d(a!)}.`);
    else if (before(b, on)) add(group, true, `late:${key}:${id}`, { e: id }, group === 'telling' ? ' tells ' : ' takes part in ', ...what, `, in ${d(on)}, but ${p.kind === 'character' ? 'died' : 'ended'} in ${d(b!)}.`);
  };
  const events = all.filter((e) => e.kind === 'event');
  for (const e of events) {
    const on = when(e, 'start'), to = when(e, 'end');
    for (const p of [...list(e.fields.people), ...list(e.fields.sides)]) alive('time', p, on, to, e.id, [{ e: e.id }]);
    const at = E[String(e.fields.place ?? '')], made = when(at, 'founded');
    if (on && at && before(to ?? on, made)) add('time', false, `ground:${e.id}`, { e: e.id }, ` happens in ${d(on)} at `, { e: at.id }, `, which was not founded until ${d(made!)}.`);
  }
  for (const e of all) if (e.kind === 'item') {
    const made = when(e, 'made'), maker = E[String(e.fields.maker ?? '')], owner = E[String(e.fields.owner ?? '')];
    if (maker && made && before(made, when(maker, 'born'))) add('time', true, `maker:${e.id}`, { e: e.id }, ` was made in ${d(made)} by `, { e: maker.id }, `, who was not born until ${d(when(maker, 'born')!)}.`);
    else if (maker && made && before(when(maker, 'died'), made)) add('time', true, `maker:${e.id}`, { e: e.id }, ` was made in ${d(made)} by `, { e: maker.id }, `, who died in ${d(when(maker, 'died')!)}.`);
    if (owner && made && before(when(owner, 'died'), made)) add('time', true, `owner:${e.id}`, { e: e.id }, ` was made in ${d(made)}, but its owner `, { e: owner.id }, ` died in ${d(when(owner, 'died')!)}.`);
  }

  // --- families
  for (const r of Object.values(w.relations)) {
    const up = /^(parent|mother|father)$/i.test(r.label) || /^(child|son|daughter)$/i.test(r.back) ? [r.a, r.b] : /^(parent|mother|father)$/i.test(r.back) || /^(child|son|daughter)$/i.test(r.label) ? [r.b, r.a] : null;
    const [p, c] = up ? [E[up[0]], E[up[1]]] : [];
    if (p && c) {
      const pb = when(p, 'born'), cb = when(c, 'born'), pd = when(p, 'died');
      if (pb && cb && cmpDate(cal, cb, pb) < 0) add('kin', true, `older:${r.id}`, { e: c.id }, ` was born in ${d(cb)}, before their parent `, { e: p.id }, ` in ${d(pb)}.`);
      else if (pb && cb) { const a = ageAt(cal, pb, cb); if (a != null && a < 13) add('kin', false, `young:${r.id}`, { e: p.id }, ` was ${a} when their child `, { e: c.id }, ' was born.'); }
      if (pd && cb && cb.y > pd.y + 1) add('kin', true, `posthumous:${r.id}`, { e: c.id }, ` was born in ${d(cb)}, but their parent `, { e: p.id }, ` had died in ${d(pd)}.`);
    }
    if (/^(spouse|wife|husband|lover|betrothed)$/i.test(r.label)) { const a = E[r.a], b = E[r.b]; if (a && b) for (const [x, y] of [[a, b], [b, a]]) if (before(when(x, 'died'), when(y, 'born'))) add('kin', true, `never:${r.id}`, { e: x.id }, ' died before ', { e: y.id }, `, their ${r.label.toLowerCase()}, was born.`); }
  }

  // --- in two places
  const within = (a: Id, b: Id) => { for (let x: string | undefined = a, n = 0; x && n < 30; n++) { if (x === b) return true; x = E[x]?.fields.within as string | undefined; } return false; };
  const near = (a: Id, b: Id) => within(a, b) || within(b, a);
  const seen = new Map<Id, { day: number; end: number; place: Id; bit: Bit; key: string }[]>(), put = (p: Id, x: { day: number; end: number; place: Id; bit: Bit; key: string }) => (seen.get(p) ?? seen.set(p, []).get(p)!).push(x);
  for (const e of events) { const on = when(e, 'start'), to = when(e, 'end'), place = String(e.fields.place ?? ''); if (on?.d && !on.circa && E[place]) { const a = toDay(cal, on), z = to ? toDayEnd(cal, to) : a; if (z - a <= 2) for (const p of list(e.fields.people)) if (E[p]?.kind === 'character') put(p, { day: a, end: z, place, bit: { e: e.id }, key: e.id }); } }
  for (const n of Object.values(w.nodes)) if (n.when?.d && !n.when.circa && n.pov && n.place && E[n.place] && E[n.pov]) { const a = toDay(cal, n.when); put(n.pov, { day: a, end: a, place: n.place, bit: { n: n.id, t: nodeTitle(w, n) }, key: n.id }); }
  const road = roads(w);
  for (const [p, l] of seen) {
    l.sort((a, b) => a.day - b.day || a.end - b.end);
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i]; if (a.place === b.place || near(a.place, b.place)) continue;
      const days = road(a.place, b.place), gap = b.day - a.end;
      if (gap <= 0 && (days == null || days >= .5)) add('place', false, `two:${p}:${a.key}:${b.key}`, { e: p }, ' is at ', a.bit, ' in ', { e: a.place }, ' and at ', b.bit, ' in ', { e: b.place }, ' on the same day', ...(days ? [`, ${plural(Math.max(1, Math.round(days)), 'day')} apart by road`] : []), '.');
      else if (days != null && days > gap + 1) add('place', false, `road:${p}:${a.key}:${b.key}`, { e: p }, ' has ', plural(gap, 'day'), ' to get from ', { e: a.place }, ' (', a.bit, ') to ', { e: b.place }, ' (', b.bit, `). By the map it takes about ${Math.round(days)}.`);
    }
  }
  for (const e of all) if (e.kind === 'place' && e.fields.within) { let x = String(e.fields.within), n = 0; while (x && E[x] && x !== e.id && n++ < 40) x = String(E[x].fields.within ?? ''); if (x === e.id) add('place', true, `ring:${e.id}`, { e: e.id }, ' lies within itself, by way of the places around it.'); }

  // --- the manuscript
  for (const b of Object.values(w.books)) {
    let last: MNode | null = null;
    for (const { node: n } of readingOrder(w, b.id)) {
      if (n.skip) continue;
      if (n.when && n.pov) alive('telling', n.pov, n.when, n.when, n.id, [{ n: n.id, t: nodeTitle(w, n) }]);
      if (n.when && last?.when && before(n.when, last.when)) add('telling', false, `back:${n.id}`, { n: n.id, t: nodeTitle(w, n) }, ` is set in ${d(n.when)}, earlier than the scene before it, `, { n: last.id, t: nodeTitle(w, last) }, ` (${d(last.when)}).`);
      if (n.when) last = n;
    }
  }

  // --- names nearly right
  const known = new Set<string>(), parts = new Map<string, Id>();
  for (const e of all) for (const nm of [e.name, ...e.aliases]) for (const t of nm.split(/[^\p{L}]+/u)) if (t.length > 1) { known.add(t); if (t.length >= 5 && /^\p{Lu}/u.test(t) && !parts.has(t)) parts.set(t, e.id); }
  for (const t of Object.values(w.tongues)) for (const x of t.words) known.add(x.word);
  const caps = new Map<string, { n: Id; c: number }>(), low = new Set<string>();
  for (const n of Object.values(w.nodes)) for (const [t] of plain(n.body).matchAll(/\p{L}+/gu)) { if (/^\p{Lu}\p{Ll}/u.test(t)) { if (t.length >= 4) { const c = caps.get(t); if (c) c.c++; else caps.set(t, { n: n.id, c: 1 }); } } else low.add(t.toLowerCase()); }
  for (const [t, at] of caps) {
    if (known.has(t) || low.has(t.toLowerCase()) || (t.endsWith('s') && known.has(t.slice(0, -1)))) continue;
    for (const [k, id] of parts) if (nearly(t, k) && t !== `${k}s`) { add('spelling', false, t, `“${t}” is written ${at.c === 1 ? 'once' : `${at.c} times`}, first in `, { n: at.n, t: nodeTitle(w, w.nodes[at.n]) }, '. Is it ', { e: id }, '?'); break; }
  }

  // --- loose ends
  const twice = new Map<string, Entry>();
  for (const e of all) { const k = `${e.kind}|${e.name.trim().toLowerCase()}`; if (!e.name.trim()) continue; const o = twice.get(k); if (o) add('loose', false, `twice:${[o.id, e.id].sort().join()}`, 'Two entries are called ', { e: o.id }, '. The other is ', { e: e.id }, '.'); else twice.set(k, e); }
  for (const e of all) for (const f of w.kinds[e.kind]?.fields ?? []) if (f.type === 'ref' || f.type === 'refs') { const gone = list(e.fields[f.id]).filter((x) => !E[x]).length; if (gone) add('loose', true, `gone:${e.id}:${f.id}`, { e: e.id }, `: “${f.label}” points to ${gone === 1 ? 'an entry that has' : `${gone} entries that have`} been removed.`); }
  for (const m of Object.values(w.maps)) for (const k of ['pins', 'regions', 'routes', 'labels', 'stamps', 'paths'] as const) for (const x of m[k]) if (x.from != null && x.until != null && x.until < x.from) add('time', true, `map:${m.id}:${x.id}`, 'On the map ', { m: m.id, t: m.name }, `, ${'name' in x && x.name ? `“${x.name}”` : 'something'} goes in ${x.until}, before it appears in ${x.from}.`);
  return out;
}

/** Days on the road between two places, where both are marked on a map that has a scale and a day's travel. */
function roads(w: World): (a: Id, b: Id) => number | null {
  const maps = Object.values(w.maps).filter((m) => m.scale.perDay > 0 && m.scale.px > 0).map((m) => ({ m, at: new Map(m.pins.filter((p) => p.entry).map((p) => [p.entry!, p])) }));
  return (a, b) => {
    let best: number | null = null;
    for (const { m, at } of maps) { const p = at.get(a), q = at.get(b); if (p && q) { const t = (Math.hypot(p.x - q.x, p.y - q.y) * m.scale.units) / m.scale.px / m.scale.perDay; if (best == null || t < best) best = t; } }
    return best;
  };
}
export const sayPlain = (w: World, s: Bit[]) => s.map((b) => (typeof b === 'string' ? b : 'e' in b ? w.entries[b.e]?.name || 'Unnamed' : b.t)).join('');
