import type { Entry, World } from './types.ts';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", apos: "'" };
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Fast plain text from editor HTML, without building a DOM. */
export function plain(html: string): string {
  if (!html) return '';
  return html
    .replace(/<(br|hr)[^>]*>/gi, '\n')
    .replace(/<\/(p|h[1-6]|li|blockquote|tr|td|th|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, e: string) => ENT[e] ?? (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : m))
    .replace(/\n{2,}/g, '\n')
    .trim();
}
export function words(htmlOrText: string, isHtml = true): number {
  const t = isHtml ? plain(htmlOrText) : htmlOrText;
  return t.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}
export function clip(s: string, n: number): string {
  if (s.length <= n) return s;
  const c = s.slice(0, n);
  return c.slice(0, Math.max(c.lastIndexOf(' '), n - 20)).replace(/[\s,;:.–—-]+$/, '') + '…';
}
export const num = (n: number) => n.toLocaleString('en-GB');
export const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;

export function roman(n: number): string {
  if (n <= 0 || n >= 4000) return String(n);
  let s = '';
  for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const)
    while (n >= v) { s += r; n -= v; }
  return s;
}
/** Sorting key that ignores a leading article, as an index would. */
export const sortKey = (s: string) => s.replace(/^(the|a|an)\s+/i, '').toLocaleLowerCase();
export const byName = (a: { name: string }, b: { name: string }) => sortKey(a.name).localeCompare(sortKey(b.name));
export const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;
export const slug = (s: string) => s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'untitled';
/** A name safe to offer in a save dialog on Windows and Linux alike. */
export const fileName = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').replace(/[. ]+$/, '').trim().slice(0, 100).replace(/^(con|prn|aux|nul|com\d|lpt\d)$/i, '$1_') || 'Untitled';

const TITLES = new Set('the a an of lord lady sir dame king queen prince princess duke duchess count countess earl baron baroness captain sergeant general colonel major admiral doctor dr mr mrs ms miss master mistress father mother brother sister saint st old young uncle aunt professor reverend bishop abbot abbess inspector constable judge justice'.split(' '));
const COMMON = new Set('Will May Mark Grace Hope Faith Joy Art Bill Pat Sue Chance Dawn Summer Autumn April June August Frank Rob Drew Skip Rose Ivy Hunter Page Marsh Ford West North South East Black White Red Green Grey Ash Sky Storm River Raven Wolf Fox'.split(' '));
/** "The Bank" in the middle of a sentence is "the Bank", and after "his" it is only "Bank". */
export function fitThe(name: string, before: string): string {
  if (!/^The\s/.test(name)) return name;
  if (/(^|[^\p{L}])(the|a|an|this|that|these|those|his|her|its|their|our|my|your|no|every|each)\s+$/iu.test(before)) return name.slice(4);
  return !before.trim() || /[.!?…]["”’')\]]*\s*$/.test(before) || /[“"]\s*$/.test(before) ? name : `the ${name.slice(4)}`;
}
const rx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export interface NameHit { entry: Entry; name: string }
/** Builds a matcher for every name and alias in the codex, longest first so "Saint Orrin's Well" beats "Orrin". */
export function nameMatcher(entries: Entry[]): { re: RegExp | null; find(s: string): Entry | undefined } {
  const map = new Map<string, Entry>();
  for (const e of entries) for (const n of [e.name, ...e.aliases]) if (n.trim().length > 2 && !map.has(n.trim())) map.set(n.trim(), e);
  // people are mostly called by their first names, so those count too, unless two people share one or it is also a plain word
  const firsts = new Map<string, Entry | null>();
  for (const e of entries) if (e.kind === 'character') {
    const parts = e.name.trim().split(/\s+/), all = parts.filter((p) => !TITLES.has(p.replace('.', '').toLowerCase()));
    if (parts.length > 1 && all[0]?.length > 2 && /^\p{Lu}/u.test(all[0]) && !COMMON.has(all[0])) firsts.set(all[0], firsts.has(all[0]) ? null : e);
  }
  for (const [n, e] of firsts) if (e && !map.has(n)) map.set(n, e);
  const names = [...map.keys()].sort((a, b) => b.length - a.length);
  // "The Bank" is written "the Bank" in the middle of a sentence
  const re = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${names.map((n) => rx(n).replace(/^The /, '[Tt]he ')).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  return { re, find: (s) => map.get(s) ?? (s.startsWith('the ') ? map.get(`The ${s.slice(4)}`) : undefined) };
}
export function mentionIds(html: string): string[] {
  return [...html.matchAll(/data-id="([\w-]+)"/g)].map((m) => m[1]);
}
/** How often each entry is named in a stretch of prose, by link or by plain name. */
export function countNames(html: string, m: ReturnType<typeof nameMatcher>): Map<string, number> {
  const out = new Map<string, number>();
  const text = plain(html);
  if (m.re) for (const hit of text.matchAll(m.re)) {
    const e = m.find(hit[1]);
    if (e) out.set(e.id, (out.get(e.id) ?? 0) + 1);
  }
  for (const id of mentionIds(html)) if (!out.has(id)) out.set(id, 1);
  return out;
}

/** Scenes, chapters and parts of one book in reading order. */
export function readingOrder(w: World, book: string) {
  const kids = new Map<string | null, World['nodes'][string][]>();
  for (const n of Object.values(w.nodes)) if (n.book === book) {
    const p = n.parent && w.nodes[n.parent] ? n.parent : null;
    (kids.get(p) ?? kids.set(p, []).get(p)!).push(n);
  }
  const out: { node: World['nodes'][string]; depth: number }[] = [];
  const walk = (p: string | null, depth: number) => {
    for (const n of (kids.get(p) ?? []).sort(byOrder)) { out.push({ node: n, depth }); walk(n.id, depth + 1); }
  };
  walk(null, 0);
  return out;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
export const numberWord = (n: number): string => (n < 1 || n > 99 ? String(n) : n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
/** The place of each chapter and part in its book, counted from one. Chapters run on through the parts. */
export function numbering(w: World, book: string): Map<string, number> {
  const out = new Map<string, number>(), c = { part: 0, chapter: 0, scene: 0 };
  for (const { node } of readingOrder(w, book)) out.set(node.id, ++c[node.kind]);
  return out;
}
/** What to call a part, chapter or scene that may have been left without a title. */
export function nodeTitle(w: World, n: World['nodes'][string] | undefined, no?: Map<string, number>): string {
  if (!n) return '';
  if (n.title.trim()) return n.title;
  if (n.kind === 'scene') return n.synopsis ? clip(n.synopsis, 40) : 'Untitled scene';
  return `${n.kind === 'part' ? 'Part' : 'Chapter'} ${numberWord((no ?? numbering(w, n.book)).get(n.id) ?? 0)}`;
}
/** Characters that XML, and so Word, OpenDocument and EPUB, may not hold at all. They come in with things pasted from elsewhere. */
const BARRED = /[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd-\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
/** Any plain data with those characters taken out of all its text. */
export const sound = <T>(x: T): T => (typeof x === 'string' ? x.replace(BARRED, '') : Array.isArray(x) ? x.map(sound) : x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, sound(v)])) : x) as T;
