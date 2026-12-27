import TurndownService from 'turndown';
import { blockText, mapRuns, toHtml, type Block, type Run } from './blocks.ts';
import type { Doc } from './docs.ts';
import type { Pics } from './pics.ts';

const td = () => {
  const t = new TurndownService({ headingStyle: 'atx', hr: '* * *', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*' });
  const esc0 = t.escape.bind(t); t.escape = (x) => esc0(x).replace(/</g, '\\<');
  t.addRule('s', { filter: ['s', 'del'], replacement: (c) => `~~${c}~~` });
  t.addRule('mark', { filter: ['mark'], replacement: (c) => `==${c}==` });
  t.addRule('note', { filter: (n) => n.nodeName === 'SUP' && n.hasAttribute('data-fn'), replacement: (_c, n) => `[^${(n as HTMLElement).dataset.fn}]` });
  t.addRule('table', { filter: 'table', replacement: (_c, n) => { const rows = [...(n as HTMLTableElement).rows].map((r) => [...r.cells].map((c) => (c.textContent ?? '').trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|'))); if (!rows.length) return ''; const w = Math.max(...rows.map((r) => r.length)), ln = (r: string[]) => `| ${Array.from({ length: w }, (_, i) => r[i] ?? '').join(' | ')} |`; return `\n\n${ln(rows[0])}\n|${' --- |'.repeat(w)}\n${rows.slice(1).map(ln).join('\n')}\n\n`; } });
  return t;
};
const heading = (d: Doc) => [d.title, d.subtitle, d.author];
/** Markdown, with pictures in a folder beside it. */
export function markdown(d: Doc, pics: Pics, dir: string): string {
  const t = td(), notes: string[] = [], names = picNames(pics), yaml = (s: string) => JSON.stringify(s);
  const body = (b: Block[]) => t.turndown(toHtml(b, { shift: 1, note: (x) => { const n = notes.push(x); return `<sup data-fn="${n}">${n}</sup>`; }, mention: (r) => r.t.replace(/&/g, '&amp;').replace(/</g, '&lt;'), img: (x) => (names.has(x.media) ? `<p><img src="${encodeURI(`${dir}/${names.get(x.media)}`)}" alt="${(x.caption ?? '').replace(/"/g, '&quot;')}"></p>` : '') }));
  const out = [`---\ntitle: ${yaml(d.title)}${d.subtitle ? `\nsubtitle: ${yaml(d.subtitle)}` : ''}${d.author ? `\nauthor: ${yaml(d.author)}` : ''}\n---`];
  if (d.dedication) out.push(`*${d.dedication.replace(/\n/g, '  \n')}*`); if (d.epigraph) out.push(d.epigraph.split('\n').map((l) => `> ${l}`).join('\n')); if (d.about) out.push(body(d.about));
  for (const s of d.sections) { out.push(`${'#'.repeat(s.level)} ${[s.label, s.title].filter(Boolean).join('. ') || '* * *'}`); if (s.sub) out.push(`*${s.sub}*`); if (s.pic && names.has(s.pic)) out.push(`![](${encodeURI(`${dir}/${names.get(s.pic)}`)})`); if (s.facts?.length) out.push(s.facts.map(([k, v]) => `- **${k}:** ${v.replace(/\n/g, ' ')}`).join('\n')); const b = body(s.blocks); if (b) out.push(b); }
  if (notes.length) out.push(notes.map((x, i) => `[^${i + 1}]: ${t.escape(x.replace(/\s+/g, ' '))}`).join('\n'));
  return out.join('\n\n') + '\n';
}
export function picNames(pics: Pics): Map<string, string> {
  const used = new Set<string>(), out = new Map<string, string>();
  for (const [k, p] of pics) { const stem = p.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').trim().slice(0, 60) || 'picture'; let n = `${stem}.${p.ext}`; for (let i = 2; used.has(n.toLowerCase()); i++) n = `${stem} ${i}.${p.ext}`; used.add(n.toLowerCase()); out.set(k, n); }
  return out;
}
export function plainText(d: Doc): string {
  const notes: string[] = [], num = (r: Run): Run => (r.note == null ? r : { t: `[${notes.push(r.note)}]` });
  const block = (b: Block): string => line(mapRuns(b, num)), line = (b: Block): string => (b.k === 'hr' ? '            *  *  *' : b.k === 'list' ? b.items.map((i, n) => `  ${b.ordered ? `${n + 1}.` : '-'} ${i.map(blockText).join('\n    ')}`).join('\n') : b.k === 'quote' ? b.blocks.map((x) => blockText(x).split(/[\n\u2028]/).map((l) => `    ${l}`).join('\n')).join('\n') : b.k === 'img' ? (b.caption ? `[Picture: ${b.caption}]` : '') : b.k === 'h' ? `\n${blockText(b)}` : blockText(b)).replace(/\u2028/g, '\n');
  const out = [heading(d).filter(Boolean).join('\n'), ...[d.dedication, d.epigraph].filter(Boolean).map((x) => x!), ...(d.about ?? []).map(block)];
  for (const s of d.sections) { const t = [s.label, s.title].filter(Boolean).join('. '); if (t) out.push(s.level === 1 ? `\n\n${t.toUpperCase()}` : `\n${t}`); if (s.sub) out.push(s.sub); if (s.facts?.length) out.push(s.facts.map(([k, v]) => `${k}: ${v}`).join('\n')); out.push(...s.blocks.map(block).filter(Boolean)); }
  if (notes.length) out.push('\n\nNOTES', notes.map((t, i) => `[${i + 1}] ${t}`).join('\n'));
  return out.join('\n\n').replace(/\n{5,}/g, '\n\n\n\n').trim() + '\n';
}
