import type { Id, Tale, TaleChoice, TaleIf, TaleNode, TaleSet, TaleVar, World } from './types.ts';
import { hash, uid } from './id.ts';
import { clip } from './text.ts';

export type State = Record<Id, number>;
export const newTale = (name: string, order: number): Tale => { const n = newNode(60, 60); n.title = 'The beginning'; return { id: uid(), name, note: '', order, start: n.id, vars: [], nodes: { [n.id]: n }, updated: Date.now() }; };
export const newNode = (x: number, y: number, o: Partial<TaleNode> = {}): TaleNode => ({ id: uid(8), x: Math.round(x), y: Math.round(y), title: '', text: '', choices: [], ...o });
export const fresh = (t: Tale): State => Object.fromEntries(t.vars.map((v) => [v.id, v.v]));
export const open = (c: { if?: TaleIf[] }, s: State): boolean => (c.if ?? []).every((q) => { const v = s[q.v] ?? 0; return q.op === 'is' ? v !== 0 : q.op === 'not' ? v === 0 : q.op === 'min' ? v >= q.n : v <= q.n; });
export const after = (sets: TaleSet[] | undefined, s: State): State => { const o = { ...s }; for (const q of sets ?? []) o[q.v] = q.op === 'add' ? (o[q.v] ?? 0) + q.n : q.n; return o; };
export const label = (n: TaleNode | undefined): string => n?.title.trim() || clip(n?.text.trim().split('\n')[0] ?? '', 34) || 'an empty passage';

/** Everything reachable from the start, whatever the conditions say. */
export function reach(t: Tale, from = t.start): Set<Id> {
  const seen = new Set<Id>(), go = from && t.nodes[from] ? [from] : [];
  while (go.length) { const i = go.pop()!; if (seen.has(i)) continue; seen.add(i); for (const c of t.nodes[i].choices) if (c.to && t.nodes[c.to]) go.push(c.to); }
  return seen;
}
export interface Trouble { say: string; node?: Id }
export function troubles(t: Tale): Trouble[] {
  const out: Trouble[] = [], ns = Object.values(t.nodes), can = reach(t);
  if (!ns.length) return out;
  if (!t.start || !t.nodes[t.start]) return [{ say: 'No passage is marked as the beginning.' }];
  for (const n of ns) {
    if (!can.has(n.id)) out.push({ node: n.id, say: `Nothing leads to “${label(n)}”.` });
    for (const c of n.choices) if (!c.to || !t.nodes[c.to]) out.push({ node: n.id, say: `In “${label(n)}”, ${c.text.trim() ? `“${clip(c.text, 30)}”` : 'one choice'} leads nowhere yet.` });
    if (n.choices.length && n.choices.every((c) => c.if?.length)) out.push({ node: n.id, say: `“${label(n)}” could leave someone stuck: every choice in it has a condition.` });
  }
  if (![...can].some((i) => !t.nodes[i].choices.length)) out.push({ say: 'It never ends: every passage leads on to another.' });
  const tested = new Set<Id>(), set = new Set<Id>();
  for (const n of ns) { n.set?.forEach((s) => set.add(s.v)); for (const c of n.choices) { c.if?.forEach((q) => tested.add(q.v)); c.set?.forEach((q) => set.add(q.v)); } }
  for (const v of t.vars) { if (tested.has(v.id) && !set.has(v.id)) out.push({ say: `“${v.name}” is asked about, but nothing ever changes it.` }); if (!tested.has(v.id) && set.has(v.id)) out.push({ say: `“${v.name}” is changed, but nothing ever asks about it.` }); }
  return out;
}

// --- how it looks on the page: every size is known beforehand, so threads can find their places
export const CARD = 236, HEAD = 34, LINE = 19, ROW = 26;
export const lines = (n: TaleNode) => (n.text.trim() ? Math.min(4, n.text.split('\n').reduce((a, p) => a + Math.max(1, Math.ceil(p.length / 36)), 0)) : 0);
export const tall = (n: TaleNode) => HEAD + lines(n) * LINE + (lines(n) ? 8 : 0) + n.choices.length * ROW + 6;
export const port = (n: TaleNode, i: number) => ({ x: n.x + CARD, y: n.y + HEAD + lines(n) * LINE + (lines(n) ? 8 : 0) + i * ROW + ROW / 2 });
/** Sets the passages out in columns, each a step further from the beginning. */
export function layOut(t: Tale): Record<Id, { x: number; y: number }> {
  const col = new Map<Id, number>(), q: Id[] = t.start && t.nodes[t.start] ? [t.start] : []; if (q[0]) col.set(q[0], 0);
  for (const all = Object.keys(t.nodes); q.length || all.some((i) => !col.has(i));) { if (!q.length) { const i = all.find((x) => !col.has(x))!; col.set(i, 0); q.push(i); } const i = q.shift()!; for (const c of t.nodes[i].choices) if (c.to && t.nodes[c.to] && !col.has(c.to)) { col.set(c.to, col.get(i)! + 1); q.push(c.to); } }
  const cols: Id[][] = []; for (const [i, c] of col) (cols[c] ??= []).push(i);
  const out: Record<Id, { x: number; y: number }> = {};
  cols.forEach((l, c) => { const h = l.reduce((a, i) => a + tall(t.nodes[i]) + 34, -34); let y = -h / 2; for (const i of l) { out[i] = { x: c * (CARD + 92), y: Math.round(y) }; y += tall(t.nodes[i]) + 34; } });
  return out;
}

// --- to other tools
const ident = (s: string, fall: string) => { const x = s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s-]+/g, '_').toLowerCase().slice(0, 40); return /^[a-z_]/.test(x) ? x : x ? `_${x}` : fall; };
function naming<T extends { id: Id }>(l: T[], f: (x: T, i: number) => string): Map<Id, string> { const m = new Map<Id, string>(), used = new Set<string>(); l.forEach((x, i) => { const b = f(x, i); let s = b; for (let n = 2; used.has(s.toLowerCase()); n++) s = `${b}_${n}`; used.add(s.toLowerCase()); m.set(x.id, s); }); return m; }
const ordered = (t: Tale) => [...(t.start && t.nodes[t.start] ? [t.nodes[t.start]] : []), ...Object.values(t.nodes).filter((n) => n.id !== t.start).sort((a, b) => a.x - b.x || a.y - b.y)].filter((n, i, a) => a.indexOf(n) === i);
const who = (w: World, n: TaleNode) => (n.who && w.entries[n.who]?.name) || '';
const kinds = (t: Tale) => new Map(t.vars.map((v) => [v.id, v]));

const inkText = (s: string) => s.replace(/[\\{}|[\]#~<>]/g, '\\$&').replace(/\/\//g, '/\\/').replace(/^(\s*)([-*+=])/, '$1\\$2').replace(/->/g, '-\\>');
export function toInk(w: World, t: Tale): string {
  const ns = ordered(t), knot = naming(ns, (n, i) => { const k = ident(n.title || label(n), `passage_${i + 1}`); return /^(end|done|function|var|const|include|external|not|and|or|mod|true|false)$/.test(k) ? `${k}_` : k; }), va = naming(t.vars, (v, i) => ident(v.name, `value_${i + 1}`)), vk = kinds(t);
  const val = (v: TaleVar | undefined, n: number) => (v?.k === 'flag' ? (n ? 'true' : 'false') : String(n));
  const cond = (l: TaleIf[]) => l.map((q) => (q.op === 'is' ? va.get(q.v) : q.op === 'not' ? `not ${va.get(q.v)}` : `${va.get(q.v)} ${q.op === 'min' ? '>=' : '<='} ${q.n}`)).join(' && ');
  const sets = (l: TaleSet[] | undefined, pad = '') => (l ?? []).filter((s) => va.has(s.v)).map((s) => `${pad}~ ${va.get(s.v)} = ${s.op === 'add' ? `${va.get(s.v)} ${s.n < 0 ? '-' : '+'} ${Math.abs(s.n)}` : val(vk.get(s.v), s.n)}`);
  const out = [`// ${t.name}`, ...(t.note.trim() ? t.note.trim().split('\n').map((l) => `// ${l}`) : []), '', ...t.vars.map((v) => `VAR ${va.get(v.id)} = ${val(v, v.v)}`), '', ns[0] ? `-> ${knot.get(ns[0].id)}` : '-> END'];
  for (const n of ns) {
    const s = who(w, n), to = (c: TaleChoice) => (c.to && knot.get(c.to)) || 'END';
    out.push('', `=== ${knot.get(n.id)} ===`, ...sets(n.set), ...n.text.trim().split(/\n+/).filter(Boolean).map((l, i) => `${i === 0 && s ? `${inkText(s)}: ` : ''}${inkText(l)}${i === 0 && s ? ` # speaker: ${s.replace(/#/g, '')}` : ''}`));
    const live = n.choices.map((c) => ({ ...c, if: c.if?.filter((q) => va.has(q.v)) }));
    if (!live.length) out.push('-> END');
    else if (live.length === 1 && !live[0].text.trim() && !live[0].if?.length) out.push(...sets(live[0].set), `-> ${to(live[0])}`);
    else for (const c of live) out.push(`+ ${c.if?.length ? `{${cond(c.if)}} ` : ''}[${inkText(c.text.trim() || 'Go on')}]`, ...sets(c.set, '    '), `    -> ${to(c)}`);
  }
  return out.join('\n') + '\n';
}
export function toTwee(w: World, t: Tale): string {
  const ns = ordered(t), clean = (s: string) => s.replace(/[[\]{}|<>"\\]/g, '').replace(/->/g, ' ').trim(), name = naming(ns, (n, i) => { const k = clean(n.title || label(n)) || `Passage ${i + 1}`; return /^(start|story\w+|passage(header|footer|ready|done))$/i.test(k) ? `${k}.` : k; }), va = naming(t.vars, (v, i) => ident(v.name, `value_${i + 1}`)), vk = kinds(t);
  const val = (v: TaleVar | undefined, n: number) => (v?.k === 'flag' ? (n ? 'true' : 'false') : String(n)), sets = (l: TaleSet[] | undefined) => (l ?? []).filter((s) => va.has(s.v)).map((s) => `<<set $${va.get(s.v)} to ${s.op === 'add' ? `$${va.get(s.v)} + ${s.n}` : val(vk.get(s.v), s.n)}>>`).join('');
  const cond = (l: TaleIf[]) => l.map((q) => (q.op === 'is' ? `$${va.get(q.v)}` : q.op === 'not' ? `not $${va.get(q.v)}` : `$${va.get(q.v)} ${q.op === 'min' ? 'gte' : 'lte'} ${q.n}`)).join(' and ');
  const h = (s: string) => hash(t.id + s).toString(16).padStart(8, '0').slice(0, 8).toUpperCase(), id = `${h('a')}-${h('b').slice(0, 4)}-4${h('c').slice(0, 3)}-8${h('d').slice(0, 3)}-${h('e')}${h('f').slice(0, 4)}`;
  const safe = (s: string) => s.replace(/<</g, '<\u200b<').replace(/\[\[/g, '[\u200b[').replace(/^::/gm, ' ::');
  const out = [':: StoryTitle', t.name, '', ':: StoryData', JSON.stringify({ ifid: id, format: 'SugarCube', 'format-version': '2.37.3', start: ns[0] ? name.get(ns[0].id) : '' }, null, 2), ''];
  if (t.vars.length) out.push(':: StoryInit', ...t.vars.map((v) => `<<set $${va.get(v.id)} to ${val(v, v.v)}>>`), '');
  for (const n of ns) {
    const s = who(w, n); out.push(`:: ${name.get(n.id)} {"position":"${Math.max(0, Math.round(n.x)) + 100},${Math.max(0, Math.round(n.y)) + 100}"}`);
    const first = sets(n.set); if (first) out.push(first);
    if (n.text.trim() || s) out.push(`${s ? `''${safe(s)}:'' ` : ''}${safe(n.text.trim())}`, '');
    for (const c of n.choices) { const to = c.to && name.get(c.to), q = c.if?.filter((x) => va.has(x.v)), link = to ? `<<link ${JSON.stringify(c.text.trim() || 'Go on')} ${JSON.stringify(to)}>>${sets(c.set)}<</link>>` : safe(c.text); out.push(q?.length ? `<<if ${cond(q)}>>${link}<</if>>` : link, ''); }
    out.push('');
  }
  return out.join('\n');
}
/** Plain data for any engine. Values go by name, and passages by id. */
export function toJson(w: World, t: Tale): string {
  const va = naming(t.vars, (v, i) => ident(v.name, `value_${i + 1}`)), vk = kinds(t), val = (id: Id, n: number) => (vk.get(id)?.k === 'flag' ? !!n : n);
  const ifs = (l?: TaleIf[]) => (l ?? []).filter((q) => va.has(q.v)).map((q) => ({ value: va.get(q.v), test: { is: 'is', not: 'is not', min: '>=', max: '<=' }[q.op], ...(q.op === 'min' || q.op === 'max' ? { than: q.n } : {}) })), sets = (l?: TaleSet[]) => (l ?? []).filter((q) => va.has(q.v)).map((q) => ({ value: va.get(q.v), do: q.op, to: val(q.v, q.n) }));
  return JSON.stringify({ format: 'inkhorn-tale', version: 1, name: t.name, note: t.note, start: t.start ?? null, values: t.vars.map((v) => ({ name: va.get(v.id), title: v.name, type: v.k, starts: val(v.id, v.v) })), passages: ordered(t).map((n) => ({ id: n.id, title: n.title, speaker: who(w, n) || null, text: n.text, onEnter: sets(n.set), choices: n.choices.map((c) => ({ text: c.text, to: c.to && t.nodes[c.to] ? c.to : null, if: ifs(c.if), set: sets(c.set) })) })) }, null, 2);
}
/** Reads Twee, the plain-text form of a Twine story: passages and the links between them. Macros stay in the text as they are. */
/** A story as Twine publishes it, a web page with the passages inside, written out as Twee. */
function unpublish(html: string): string {
  const d = new DOMParser().parseFromString(html, 'text/html'), s = d.querySelector('tw-storydata'), ps = [...d.querySelectorAll('tw-passagedata')], name = (p?: Element | null) => p?.getAttribute('name') ?? '';
  const begin = ps.find((p) => p.getAttribute('pid') === s?.getAttribute('startnode')), safe = (x: string) => x.replace(/[\\[\]{}]/g, '\\$&').replace(/\s+/g, ' ');
  return `:: StoryTitle\n${name(s)}\n\n:: StoryData\n${JSON.stringify({ start: name(begin) })}\n\n` + ps.map((p) => `:: ${safe(name(p))} [${(p.getAttribute('tags') ?? '').replace(/[[\]]/g, '')}] ${JSON.stringify({ position: p.getAttribute('position') ?? '' })}\n${(p.textContent ?? '').replace(/^::/gm, ' ::')}\n\n`).join('');
}
export function fromTwee(src: string, order: number): Tale {
  if (/<tw-storydata/i.test(src)) src = unpublish(src);
  const t: Tale = { id: uid(), name: 'A tale from Twine', note: '', order, vars: [], nodes: {}, updated: Date.now() }, by = new Map<string, TaleNode>(), want: [TaleChoice, string][] = []; let start = '';
  for (const part of src.replace(/\r\n?/g, '\n').split(/^::[ \t]*/m).slice(1)) {
    const nl = part.indexOf('\n'), head = nl < 0 ? part : part.slice(0, nl), body = nl < 0 ? '' : part.slice(nl + 1).trim(), m = /^((?:\\.|[^[{\\])*)(?:\[([^\]]*)\])?\s*(\{.*\})?\s*$/.exec(head), title = (m?.[1] ?? head).replace(/\\(.)/g, '$1').trim(), tags = m?.[2] ?? '';
    if (title === 'StoryTitle') { t.name = body || t.name; continue; }
    if (title === 'StoryData') { try { start = String(JSON.parse(body).start ?? ''); } catch { /* the first passage will do */ } continue; }
    if (/^Story(Init|Settings|Caption|Menu|Banner|Subtitle|Author|Interface|Share|JavaScript|Stylesheet)$/i.test(title) || /\b(script|stylesheet)\b/i.test(tags)) continue;
    let at = { x: NaN, y: NaN }; try { const [x, y] = String(JSON.parse(m?.[3] ?? '{}').position ?? '').split(',').map(Number); at = { x, y }; } catch { /* laid out below */ }
    const n = newNode(at.x || 0, at.y || 0, { title }); if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) n.x = NaN;
    // SugarCube's own way of writing a link, which is also ours
    const text = body.replace(/<<link\s+("(?:\\.|[^"\\])*")\s+("(?:\\.|[^"\\])*")\s*>>[\s\S]*?<<\/link>>/g, (_a, q: string, to: string) => { const read = (x: string) => { try { return String(JSON.parse(x)); } catch { return x.slice(1, -1); } }, c: TaleChoice = { id: uid(6), text: read(q) }; n.choices.push(c); want.push([c, read(to)]); return ''; });
    n.text = text.replace(/\[\[([^\]]+)\](?:\[[^\]]*\])?\]/g, (_a, s: string) => { let text = s, to = s, k: number; if ((k = s.lastIndexOf('->')) >= 0) { text = s.slice(0, k); to = s.slice(k + 2); } else if ((k = s.indexOf('<-')) >= 0) { to = s.slice(0, k); text = s.slice(k + 2); } else if ((k = s.lastIndexOf('|')) >= 0) { text = s.slice(0, k); to = s.slice(k + 1); } const c: TaleChoice = { id: uid(6), text: text.trim() }; n.choices.push(c); want.push([c, to.trim()]); return ''; }).replace(/\n{3,}/g, '\n\n').trim();
    t.nodes[n.id] = n; if (!by.has(title)) by.set(title, n);
  }
  const ns = Object.values(t.nodes); if (!ns.length) throw new Error('There are no passages in this file.');
  for (const [c, to] of want) c.to = by.get(to)?.id;
  t.start = (by.get(start) ?? by.get('Start') ?? ns[0]).id;
  // Twine's cards are 100 wide and ours are more than twice that
  if (ns.some((n) => Number.isNaN(n.x))) { const p = layOut(t); for (const n of ns) Object.assign(n, p[n.id]); } else for (const n of ns) { n.x = Math.round(n.x * 2.2); n.y = Math.round(n.y * 1.5); }
  return t;
}
/** Numbers for a printed gamebook: the beginning is 1, and the rest are shuffled so that no one reads ahead by accident. */
export function pages(t: Tale): Map<Id, number> {
  const can = reach(t), l = [...can].filter((i) => i !== t.start).sort((a, b) => hash(t.id + a) - hash(t.id + b) || a.localeCompare(b));
  return new Map([...(t.start && can.has(t.start) ? [t.start] : []), ...l].map((i, n) => [i, n + 1]));
}
export const sayIf = (t: Tale, l: TaleIf[] | undefined): string => (l ?? []).map((q) => { const n = t.vars.find((v) => v.id === q.v)?.name ?? '?'; return q.op === 'is' ? `“${n}” is marked` : q.op === 'not' ? `“${n}” is not marked` : q.op === 'min' ? `“${n}” is ${q.n} or more` : `“${n}” is ${q.n} or less`; }).join(' and ');
export const saySet = (t: Tale, l: TaleSet[] | undefined): string => (l ?? []).map((q) => { const v = t.vars.find((x) => x.id === q.v), n = v?.name ?? '?'; return v?.k === 'flag' ? `${q.n ? 'Mark' : 'Rub out'} “${n}”.` : q.op === 'add' ? `${q.n < 0 ? 'Take' : 'Add'} ${Math.abs(q.n)} ${q.n < 0 ? 'from' : 'to'} “${n}”.` : `Set “${n}” to ${q.n}.`; }).join(' ');
