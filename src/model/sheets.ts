// Stat sheets: the sums on them, and what their numbers mean in words.
import type { Id, StatDef, StatPool, StatRow, StatSheet, StatStep, Stats, StatValue } from './types.ts';
import { rollDice } from './dice.ts';
import { uid } from './id.ts';

/** "Hit points", "hit_points" and "HitPoints" are one name to a sum. */
export const key = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const FUNCS: Record<string, [number, number, (...n: number[]) => number]> = {
  floor: [1, 1, Math.floor], ceil: [1, 1, Math.ceil], round: [1, 1, Math.round], abs: [1, 1, Math.abs],
  min: [1, 20, Math.min], max: [1, 20, Math.max], if: [3, 3, (a, b, c) => (a ? b : c)],
};
/** How a sum should call this line: STR, Strength, or [Hit points]. */
export function callOf(d: Pick<StatDef, 'name' | 'short'>): string {
  const n = (d.short || d.name).trim();
  return /^[\p{L}_][\p{L}\p{M}\p{N}_]*$/u.test(n) && !(n.toLowerCase() in FUNCS) && !/^(this|d\d+)$/i.test(n) ? n : `[${n}]`;
}

type Token = { k: 'n'; n: number } | { k: 'name'; s: string; call: boolean } | { k: 'dice'; s: string } | { k: 'op'; s: string };
function tokens(src: string): Token[] {
  const out: Token[] = [];
  let s = src.replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/≥/g, '>=').replace(/≤/g, '<=');
  if (s.length > 400) throw new Error('This is too long');
  for (let m: RegExpExecArray | null; (s = s.trimStart()); s = s.slice(m[0].length)) {
    if ((m = /^\d*d(\d+|%)(?:k[hl]\d+)?(?![\p{L}\p{N}_])/iu.exec(s))) out.push({ k: 'dice', s: m[0] });
    else if ((m = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(s))) out.push({ k: 'n', n: Number(m[0]) });
    else if ((m = /^\[([^\]]+)\]/.exec(s))) out.push({ k: 'name', s: m[1], call: false });
    else if ((m = /^[\p{L}_][\p{L}\p{M}\p{N}_]*/u.exec(s))) out.push({ k: 'name', s: m[0], call: true });
    else if ((m = /^(?:>=|<=|<>|!=|[-+*/(),<>=])/.exec(s))) out.push({ k: 'op', s: m[0] });
    else throw new Error(`“${[...s][0]}” means nothing here`);
  }
  return out;
}
/** `own` means the sum couldn't be done, and the number was written in by hand. */
export type Worked = { n: number; dice?: string; own?: true } | { err: string };
/** Works out a sum such as `floor((STR - 10) / 2)`. Dice are only allowed when there is something to roll them with. */
export function work(src: string, look: (name: string) => number, dice?: () => number): Worked {
  try {
    const t = tokens(src), shown: string[] = [];
    let i = 0;
    const is = (...s: string[]) => { const x = t[i]; return x?.k === 'op' && s.includes(x.s) ? x.s : ''; };
    const need = (s: string) => { if (!is(s)) throw new Error(`A “${s}” is missing`); i++; };
    const one = (): number => {
      const x = t[i++];
      if (!x) throw new Error('This breaks off in the middle');
      if (x.k === 'n') return x.n;
      if (x.k === 'dice') {
        if (!dice) throw new Error('Dice belong in what to roll, not in a sum');
        const r = rollDice(x.s, dice);
        if (!r) throw new Error(`“${x.s}” isn’t dice I can roll`);
        shown.push(r.show);
        return r.total;
      }
      if (x.k === 'name') {
        const f = x.call && Object.hasOwn(FUNCS, x.s.toLowerCase()) ? FUNCS[x.s.toLowerCase()] : null;
        if (!f || !is('(')) return look(x.s);
        i++;
        const a = [any()];
        while (is(',')) { i++; a.push(any()); }
        need(')');
        if (a.length < f[0] || a.length > f[1]) throw new Error(`“${x.s}” wants ${f[0]} ${f[0] === 1 ? 'number' : 'numbers'}`);
        return f[2](...a);
      }
      if (x.s === '(') { const n = any(); need(')'); return n; }
      if (x.s === '-') return -one();
      if (x.s === '+') return one();
      throw new Error(`“${x.s}” is in an odd place`);
    };
    const times = () => { let n = one(); for (let o; (o = is('*', '/')); ) { i++; const b = one(); if (o === '/' && !b) throw new Error('This divides by nothing'); n = o === '*' ? n * b : n / b; } return n; };
    const plus = () => { let n = times(); for (let o; (o = is('+', '-')); ) { i++; const b = times(); n = o === '+' ? n + b : n - b; } return n; };
    const any = (): number => {
      const n = plus(), o = is('>=', '<=', '<>', '!=', '>', '<', '=');
      if (!o) return n;
      i++;
      const b = plus();
      return Number({ '>=': n >= b, '<=': n <= b, '<>': n !== b, '!=': n !== b, '>': n > b, '<': n < b, '=': n === b }[o]);
    };
    if (!t.length) throw new Error('Nothing is written here');
    const n = any();
    if (i < t.length) throw new Error('Something is left over at the end');
    if (!Number.isFinite(n)) throw new Error('This comes to no number');
    return { n: Math.round(n * 1000) / 1000, ...(shown.length ? { dice: shown.join(', ') } : {}) };
  } catch (e) { return { err: (e as Error).message }; }
}

export const isPool = (v: StatValue | undefined): v is StatPool => !!v && typeof v === 'object' && !Array.isArray(v);
export const isRows = (v: StatValue | undefined): v is StatRow[] => Array.isArray(v);
const NUM = /^\s*[-+−]?(?:\d+(?:\.\d+)?|\.\d+)\s*$/;
/** What was typed into a box: a number if it is one, and otherwise the words themselves. */
export const typed = (s: string): number | string | undefined => (!s.trim() ? undefined : NUM.test(s) ? Number(s.replace('−', '-')) : s);

const finder = (s: StatSheet) => {
  const m = new Map<string, StatDef>();
  for (const by of ['name', 'short'] as const) for (const d of [...s.stats].reverse()) if (d.type !== 'heading' && d[by] && key(d[by])) m.set(key(d[by]), d);
  return m;
};
/** Every line of a sheet as a number, for one entry. Lines that are in words, blank or broken say so instead. */
export function reckon(s: StatSheet, st: Pick<Stats, 'v'>): Map<Id, Worked> {
  const by = finder(s), got = new Map<Id, Worked>(), doing = new Set<Id>();
  const look = (name: string): number => {
    const d = by.get(key(name));
    if (!d) throw new Error(`There is no “${name}” on this sheet`);
    const r = one(d);
    if ('err' in r) throw new Error(r.err);
    return r.n;
  };
  const one = (d: StatDef): Worked => {
    const had = got.get(d.id);
    if (had) return had;
    if (doing.has(d.id)) return { err: `“${d.name}” depends on itself` };
    doing.add(d.id);
    const r = raw(d);
    doing.delete(d.id);
    got.set(d.id, r);
    return r;
  };
  const raw = (d: StatDef): Worked => {
    const v = st.v[d.id];
    switch (d.type) {
      case 'number': return typeof v === 'number' ? { n: v } : typeof v === 'string' ? { err: `${d.name} is in words` } : { n: d.from ?? 0 };
      case 'tick': return { n: v ? 1 : 0 };
      case 'degree': { const i = (d.steps ?? []).findIndex((x) => x.say === v); return v == null || v === '' ? { n: 0 } : i < 0 ? { err: `${d.name} is in words` } : { n: i + 1 }; }
      case 'pool': { const full = isPool(v) ? v.full : undefined; if (!d.sum?.trim()) return { n: full ?? d.from ?? 0 }; const r = work(d.sum, look); return 'err' in r && full != null ? { n: full, own: true } : r; }
      // a sum made of things put in words can't be done, but its answer can still be written in
      case 'worked': { const r = work(d.sum ?? '', look); return 'n' in r || v == null ? r : typeof v === 'number' ? { n: v, own: true } : { err: `${d.name} is in words` }; }
      case 'list': return { n: (isRows(v) ? v : []).reduce((a, r) => { const n = typed(r.much ?? ''); return a + (typeof n === 'number' ? n : 0); }, 0) };
      default: return { err: `${d.name} is in words` };
    }
  };
  for (const d of s.stats) if (d.type !== 'heading') one(d);
  return got;
}
/** Rolls for a line. `this` in the roll is the line's own number. */
export function rollFor(s: StatSheet, st: Pick<Stats, 'v'>, src: string, self?: StatDef, r: () => number = Math.random): Worked {
  const by = finder(s), all = reckon(s, st);
  return work(src, (name) => {
    const d = self && key(name) === 'this' ? self : by.get(key(name)), x = d && all.get(d.id);
    if (!x) throw new Error(`There is no “${name}” on this sheet`);
    if ('err' in x) throw new Error(x.err);
    return x.n;
  }, r);
}
export const hasDice = (s: string | undefined): boolean => /(^|[^\p{L}\p{N}_])\d*d(\d+|%)/iu.test(s ?? '');

/** The words that go with a number: the highest step it reaches. */
export function saying(d: StatDef, n: number | undefined): string {
  if (n == null || d.type === 'degree') return '';
  let best: StatStep | undefined;
  for (const x of d.steps ?? []) if (x.at <= n && (!best || x.at >= best.at)) best = x;
  return best?.say ?? '';
}
/** Everything written on somebody's sheet, for searching. */
export const statWords = (st: Stats | undefined): string[] => (st ? [...Object.values(st.v).flatMap((v) => (typeof v === 'string' ? [v] : isRows(v) ? v.flatMap((r) => [r.name, r.much, r.note]) : [])), ...Object.values(st.more ?? {})].filter((x) => x.trim()) : []);
export const readSteps = (t: string, ladder: boolean): StatStep[] => t.split('\n').map((l) => l.trim()).filter(Boolean).flatMap((l, i): StatStep[] => {
  if (ladder) return [{ at: i + 1, say: l }];
  const m = /^([-−]?\d+(?:\.\d+)?)\s*[:=.]?\s*(.+)$/.exec(l);
  return m ? [{ at: Number(m[1].replace('−', '-')), say: m[2] }] : [];
});
export const writeSteps = (l: StatStep[] | undefined, ladder: boolean): string => (l ?? []).map((x) => (ladder ? x.say : `${x.at} ${x.say}`)).join('\n');

/** What a line comes to, in plain text, for documents, tables and searching. */
export function tell(d: StatDef, st: Stats, got: Map<Id, Worked>): string {
  const v = st.v[d.id], r = got.get(d.id), n = r && 'n' in r ? r.n : undefined;
  switch (d.type) {
    case 'number': return typeof v === 'string' ? v : v == null && d.from == null ? '' : String(n ?? '');
    case 'worked': return n != null ? String(n) : typeof v === 'string' ? v : '';
    case 'degree': case 'words': return typeof v === 'string' ? v : '';
    case 'tick': return v ? 'yes' : '';
    case 'pool': { const now = isPool(v) ? v.now : undefined; return n == null ? (now == null ? '' : String(now)) : !n && now == null ? '' : now == null || now === n ? String(n) : `${now} of ${n}`; }
    case 'list': return (isRows(v) ? v : []).filter((x) => x.name.trim()).map((x) => (x.much.trim() ? `${x.name} (${x.much})` : x.name)).join('; ');
    default: return '';
  }
}
/** A number's own words, or those its steps give it. */
export function tellMore(d: StatDef, st: Stats, got: Map<Id, Worked>): string {
  const own = st.more?.[d.id]?.trim(), r = got.get(d.id);
  return own || (typeof st.v[d.id] === 'string' && !(r && 'n' in r) ? '' : saying(d, r && 'n' in r && tell(d, st, got) ? r.n : undefined));
}

/** Puts another sheet in front of someone, keeping whatever goes by the same name on both. */
export function moveTo(st: Stats | undefined, from: StatSheet | undefined, to: StatSheet): Stats {
  const out: Stats = { sheet: to.id, v: {} };
  if (!st || !from) return out;
  const by = finder(to);
  for (const d of from.stats) {
    const t = by.get(key(d.name)) ?? (d.short ? by.get(key(d.short)) : undefined), v = st.v[d.id], more = st.more?.[d.id];
    if (!t) continue;
    const fits = t.type === d.type || (typeof v !== 'object' && ['number', 'words', 'degree'].includes(t.type) && ['number', 'words', 'degree'].includes(d.type));
    if (v != null && fits) out.v[t.id] = t.type === 'words' || t.type === 'degree' ? (typeof v === 'object' ? v : String(v)) : structuredClone(v);
    if (more) (out.more ??= {})[t.id] = more;
  }
  return out;
}
/** When a line has been renamed, the sums that called on it by its old name follow. */
export function follow(s: StatSheet, id: Id, was: { name: string; short?: string }): void {
  const d = s.stats.find((x) => x.id === id);
  if (!d || !key(d.short || d.name)) return;
  const olds = new Set([was.name, was.short ?? ''].map(key).filter(Boolean));
  const still = new Set([d.name, d.short ?? ''].map(key)), others = new Set(s.stats.filter((x) => x.id !== id).flatMap((x) => [x.name, x.short ?? '']).map(key));
  const fix = (src: string) => src.replace(/\[([^\]]+)\]|(?<![\p{L}\p{M}\p{N}_.])[\p{L}_][\p{L}\p{M}\p{N}_]*/gu, (m, b: string | undefined) => { const k = key(b ?? m); return olds.has(k) && !still.has(k) && !others.has(k) && (b != null || !(m.toLowerCase() in FUNCS)) ? callOf(d) : m; });
  for (const x of s.stats) { if (x.sum) x.sum = fix(x.sum); if (x.roll) x.roll = fix(x.roll); }
}

// --- sheets to start from --------------------------------------------------------------------------
type Line = [name: string, type: StatType, x?: Partial<StatDef>];
type StatType = StatDef['type'];
const six = '1d20 + floor((this - 10) / 2)';
const ladder = (...l: string[]) => ({ steps: l.map((say, i) => ({ at: i + 1, say })) });
export const STARTERS: { name: string; note: string; lines: Line[] }[] = [
  { name: 'In words', note: 'no numbers at all', lines: [
    ['How strong', 'words'], ['How quick', 'words'], ['How clever', 'words'], ['How brave', 'words'],
    ['What they can do that others can’t', 'list'], ['What it costs them', 'words'], ['Where it stops', 'words'], ['What would undo them', 'words'], ['Carries', 'list'],
  ] },
  { name: 'By degrees', note: 'a ladder of words for each ability', lines: [
    ['Strength', 'degree', ladder('Feeble', 'Ordinary', 'Can lift a grown man', 'Can lift an ox', 'Strong enough to demolish walls', 'Strong enough to move mountains')],
    ['Speed', 'degree', ladder('Slow', 'Ordinary', 'Outruns most people', 'Outruns horses', 'Too quick to see')],
    ['Learning', 'degree', ladder('Can’t read', 'Reads and reckons', 'Learned', 'Knows more than anyone living', 'Knows what nobody should')],
    ['Fighting', 'degree', ladder('Never has', 'Can hold their own', 'Trained', 'Famous for it', 'An army of one')],
    ['Powers', 'list'], ['Limits', 'words'],
  ] },
  { name: 'For a story', note: 'temper and habits, one to ten', lines: [
    ...['Courage', 'Cunning', 'Kindness', 'Patience', 'Pride', 'Luck'].map((n): Line => [n, 'number', { dots: 10 }]),
    ['Good at', 'words'], ['Bad at', 'words'], ['Would never', 'words'], ['Carries', 'list'],
  ] },
  { name: 'Six abilities', note: 'levels, d20 rolls and hit points', lines: [
    ...([['Strength', 'STR'], ['Dexterity', 'DEX'], ['Constitution', 'CON'], ['Intelligence', 'INT'], ['Wisdom', 'WIS'], ['Charisma', 'CHA']] as const).map(([n, short]): Line => [n, 'number', { short, from: 10, roll: six }]),
    ['Level', 'number', { from: 1 }], ['Proficiency', 'worked', { short: 'PROF', sum: '1 + ceil(Level / 4)' }], ['Armour', 'number', { from: 10 }], ['Hit points', 'pool', { short: 'HP', from: 8 }],
    ['Attacks', 'list'], ['Skills and features', 'list'], ['Carries', 'list'],
  ] },
  { name: 'Out of a hundred', note: 'percentages, rolled under', lines: [
    ...['Body', 'Quickness', 'Wits', 'Will', 'Looks', 'Luck'].map((n): Line => [n, 'number', { from: 50, roll: 'd%' }]),
    ['Health', 'pool', { sum: 'ceil((Body + Will) / 10)' }], ['Skills', 'list'], ['Carries', 'list'],
  ] },
  { name: 'Dots', note: 'nine traits, up to five each', lines: [
    ...['Might', 'Grace', 'Grit', 'Wits', 'Learning', 'Nerve', 'Charm', 'Guile', 'Standing'].map((n): Line => [n, 'number', { dots: 5, from: 1, roll: '2d6 + this' }]),
    ['Health', 'pool', { sum: '5 + Grit' }], ['Resolve', 'pool', { sum: '3 + Nerve' }], ['Knacks', 'list'],
  ] },
  { name: 'Numbers that grow', note: 'levels, experience, health and mana', lines: [
    ['Level', 'number', { from: 1 }], ['Experience', 'pool', { short: 'XP', sum: '100 * Level' }],
    ...['Strength', 'Endurance', 'Agility', 'Intellect', 'Spirit'].map((n): Line => [n, 'number', { from: 5 }]),
    ['Health', 'pool', { sum: '10 * Endurance' }], ['Stamina', 'pool', { sum: '5 * (Strength + Agility)' }], ['Mana', 'pool', { sum: '10 * Spirit + 5 * Intellect' }],
    ['Titles', 'words'], ['Skills', 'list'], ['Carries', 'list'],
  ] },
  { name: 'A beast', note: 'for creatures', lines: [
    ['Size', 'words'], ['Danger', 'number', { dots: 5, from: 1, steps: [{ at: 1, say: 'runs from people' }, { at: 2, say: 'dangerous if cornered' }, { at: 3, say: 'dangerous' }, { at: 4, say: 'nobody hunts it alone' }, { at: 5, say: 'nobody hunts it' }] }],
    ['Health', 'pool', { from: 10 }], ['Hide', 'words'], ['Attacks', 'list'], ['Senses', 'words'], ['Afraid of', 'words'], ['Worth, dead', 'words'],
  ] },
  { name: 'A thing', note: 'for weapons, relics and goods', lines: [
    ['Weight', 'number'], ['Price', 'words'], ['Harm', 'words'], ['Worn or whole', 'degree', ladder('Broken', 'Worn', 'Sound', 'As new')], ['What it does', 'list'], ['What it asks in return', 'words'],
  ] },
];
export function newSheet(name: string, order: number, lines: Line[] = []): StatSheet {
  return { id: uid(), name, order, stats: lines.map(([n, type, x]) => ({ id: uid(6), name: n, type, ...structuredClone(x ?? {}) })) };
}
/** Whether a sheet is still exactly as it was offered. */
export const untouched = (s: StatSheet): boolean => { const x = STARTERS.find((q) => q.name === s.name), flat = (l: StatDef[]) => JSON.stringify(l.map((d) => Object.entries(d).filter(([k]) => k !== 'id').sort(([p], [q]) => (p < q ? -1 : 1)))); return !!x && flat(s.stats) === flat(newSheet(x.name, 0, x.lines).stats); };

/** Sheets as data a game can read. */
export function sheetJson(s: StatSheet, who: { id: Id; name: string; kind: string; stats: Stats }[]): string {
  const used = new Set<string>(), names = new Map<Id, string>();
  for (const d of s.stats) {
    if (d.type === 'heading') continue;
    const w = d.name.normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean), base = w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join('') || 'stat';
    let n = base;
    for (let i = 2; used.has(n); i++) n = `${base}${i}`;
    used.add(n); names.set(d.id, n);
  }
  const value = (d: StatDef, st: Stats, got: Map<Id, Worked>) => {
    const v = st.v[d.id], r = got.get(d.id), n = r && 'n' in r ? r.n : null, words = tellMore(d, st, got) || undefined;
    switch (d.type) {
      case 'tick': return !!v;
      case 'pool': return { now: (isPool(v) ? v.now : undefined) ?? n, full: n, words };
      case 'list': return (isRows(v) ? v : []).filter((x) => x.name.trim()).map((x) => ({ name: x.name, much: typed(x.much) ?? null, note: x.note || undefined }));
      case 'degree': return { value: v ? n : null, words: tell(d, st, got) || null, more: st.more?.[d.id] || undefined };
      case 'words': return { words: tell(d, st, got) || null, more: st.more?.[d.id] || undefined };
      default: return typeof v === 'string' && n == null ? { value: null, words: v, more: st.more?.[d.id] || undefined } : { value: n, words };
    }
  };
  return JSON.stringify({
    format: 'inkhorn-stats', version: 1, sheet: s.name,
    stats: s.stats.filter((d) => names.has(d.id)).map((d) => ({ key: names.get(d.id), name: d.name, short: d.short, type: d.type, starts: d.from, sum: d.sum, roll: d.roll, steps: d.steps })),
    entries: who.map((e) => { const got = reckon(s, e.stats); return { id: e.id, name: e.name, kind: e.kind, stats: Object.fromEntries(s.stats.filter((d) => names.has(d.id)).map((d) => [names.get(d.id), value(d, e.stats, got)])) }; }),
  }, null, 2);
}
