import type { Id, World } from './types.ts';
import { edit } from '../store/world.ts';
import { esc, fitThe, words } from './text.ts';


const bare = (s: string) => s.replace(/^The\s+/, ''), some = (s: string) => esc(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "The Black Mill" is also "the Black Mill" in the middle of a sentence. */
const rx = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])${s === bare(s) ? '' : '[Tt]he\\s+'}${some(bare(s))}(?![\\p{L}\\p{N}])`, 'gu');
/** Replaces within the text of an HTML string, never inside its tags. Counts what it changed. */
export function replaceText(html: string, find: RegExp, to: string | ((m: string, before: string) => string)): [string, number] {
  let n = 0;
  const out = html.replace(/(<[^>]*>)|([^<]+)/g, (_m, tag: string | undefined, text: string | undefined) => tag ?? text!.replace(find, (m, ...a) => { n++; return typeof to === 'string' ? to : to(m, text!.slice(0, a.find((x) => typeof x === 'number') as number)); }));
  return [out, n];
}
const TEXTS = (w: World) => [
  ...Object.values(w.nodes).flatMap((o) => (['body'] as const).map((k) => ({ o: o as unknown as Record<string, string>, k: k as string }))),
  ...Object.values(w.entries).flatMap((o) => ['body', 'secret'].map((k) => ({ o: o as unknown as Record<string, string>, k }))),
  ...Object.values(w.notes).map((o) => ({ o: o as unknown as Record<string, string>, k: 'body' })),
];
/** One text with the name changed: in plain prose, and in links to the entry, which may have lost their "The" to the sentence. */
export function renameIn(html: string, old: string, name: string, id: Id): [string, number] {
  if (!html?.includes(esc(bare(old)))) return [html, 0];
  let n = 0;
  const said = (hit: string, before: string) => esc(/^the/.test(hit) ? name.replace(/^The /, 'the ') : /^The/.test(hit) ? name : fitThe(name, before));
  // footnotes and remarks are kept inside the tag
  html = html.replace(/(<(?:sup|span)[^>]*data-(?:foot|remark)=")([^"]*)/g, (_a, a: string, t: string) => { const [s, k] = replaceText(t, rx(old), said); n += k; return a + s; });
  const linked = html.replace(new RegExp(`(<span[^>]*data-id="${id}"[^>]*>)([^<]*)(</span>)`, 'g'), (all, a: string, label: string, z: string) => {
    const l = plainLabel(label), was = l === old ? name : bare(old) !== old && l === `the ${bare(old)}` ? name.replace(/^The /, 'the ') : l === bare(old) ? bare(name) : null;
    if (was == null) return all;
    n++; return `${a.replace(/data-label="[^"]*"/, `data-label="${esc(was)}"`)}\u0001${esc(was)}${z}`; // the mark keeps it from being changed twice
  });
  const [out, m] = replaceText(linked, rx(old), (hit, before) => (before.endsWith('\u0001') ? hit : said(hit, before)));
  return [out.replaceAll('\u0001', ''), n + m - (linked.match(new RegExp(`\u0001${rx(old).source}`, 'gu'))?.length ?? 0)];
}
const plainLabel = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
/** Tales and stat sheets are kept as plain text, not HTML, so they are dressed for the search and undressed after it. */
const TALK = (w: World): { o: Record<string, string>; k: string }[] => [
  ...Object.values(w.tales).flatMap((t) => Object.values(t.nodes).flatMap((n) => [n, ...n.choices].map((o) => ({ o: o as unknown as Record<string, string>, k: 'text' })))),
  ...Object.values(w.entries).flatMap(({ stats: s }) => (!s ? [] : [
    ...Object.keys(s.v).filter((k) => typeof s.v[k] === 'string').map((k) => ({ o: s.v as Record<string, string>, k })), ...Object.keys(s.more ?? {}).map((k) => ({ o: s.more!, k })),
    ...Object.values(s.v).flatMap((v) => (Array.isArray(v) ? v.flatMap((r) => ['name', 'much', 'note'].map((k) => ({ o: r as unknown as Record<string, string>, k }))) : [])),
  ])),
];
export function renameCount(w: World, old: string, id: Id): number {
  return TALK(w).reduce((n, { o, k }) => n + (o[k] ? renameIn(esc(o[k]), old, old, id)[1] : 0), 0) + TEXTS(w).reduce((n, { o, k }) => n + (o[k] ? renameIn(o[k], old, old, id)[1] : 0), 0);
}
export function renameEverywhere(old: string, name: string, id: Id): void {
  edit('rename throughout', (w) => {
    for (const { o, k } of TEXTS(w)) if (o[k]) { const [s, n] = renameIn(o[k], old, name, id); if (n) o[k] = s; }
    for (const { o, k } of TALK(w)) if (o[k]) { const [s, n] = renameIn(esc(o[k]), old, name, id); if (n) o[k] = plainLabel(s); }
    for (const n of Object.values(w.nodes)) n.words = words(n.body);
  });
}
