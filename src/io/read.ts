import { strFromU8, unzipSync } from 'fflate';
import { marked } from 'marked';
import { blockText, parse, para, type Block } from './blocks.ts';
import { esc } from '../model/text.ts';
import { readOdt, type Found } from './odt.ts';

export const DOCS = { name: 'Documents', extensions: ['docx', 'odt', 'pdf', 'md', 'markdown', 'txt', 'html', 'htm'] };
export interface Loaded { name: string; title: string; blocks: Block[]; pics: Map<string, Found>; remarks: string[] }
export function decode(u: Uint8Array): string {
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); }
}
/** Plain text may give a line to each paragraph, or break lines at a fixed width with blank lines between. */
export function readText(s: string): Block[] {
  s = s.replace(/\r\n?/g, '\n').replace(/^\ufeff/, '');
  const lines = s.split('\n'), full = lines.filter((l) => l.trim()), blank = lines.length - full.length, long = full.filter((l) => l.length > 90).length, wrapped = blank > 0 && long < full.length * .1 && full.filter((l) => l.length > 50).length > full.length * .4;
  const ps = wrapped ? s.split(/\n\s*\n|\n(?=\s{2,}\S|\t)/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()) : lines.map((l) => l.trim());
  return ps.filter(Boolean).map((t) => parse(`<p>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`)[0] ?? para(t));
}
export function readMarkdown(s: string): { blocks: Block[]; title: string } {
  let title = ''; s = s.replace(/^\ufeff/, '').replace(/^---\r?\n([\s\S]*?)\r?\n(---|\.\.\.)\r?\n/, (_m, y: string) => { title = /^title:\s*["']?(.*?)["']?\s*$/m.exec(y)?.[1] ?? ''; return ''; }).replace(/==(\S[^=\n]*)==/g, '<mark>$1</mark>').replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a: string, b?: string) => b ?? a);
  const notes = new Map<string, string>(); s = s.replace(/^\[\^([^\]\n]+)\]:[ \t]*(.*(?:\n(?: {2,}|\t)\S.*)*)\n?/gm, (_m, k: string, t: string) => { notes.set(k, t.replace(/\s+/g, ' ').replace(/\\([^\w\s])/g, '$1').trim()); return ''; });
  if (notes.size) s = s.replace(/\[\^([^\]\n]+)\]/g, (m, k: string) => (notes.has(k) ? `<sup data-foot="${esc(notes.get(k)!)}"></sup>` : m));
  return { blocks: parse(marked.parse(s, { async: false, gfm: true })), title };
}
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/bmp': 'bmp' };
export function takeData(blocks: Block[], pics: Map<string, Found>, remarks: string[]): Block[] {
  let lost = 0;
  const go = (bs: Block[]): Block[] => bs.flatMap((b): Block[] => {
    if (b.k === 'quote') return [{ ...b, blocks: go(b.blocks) }]; if (b.k === 'list') return [{ ...b, items: b.items.map(go) }]; if (b.k === 'table') return [{ ...b, rows: b.rows.map((r) => ({ ...r, cells: r.cells.map(go) })) }];
    if (b.k !== 'img' || !b.src || pics.has(b.src)) return [b];
    const m = /^data:(image\/[\w+.-]+);base64,(.+)$/s.exec(b.src);
    if (!m || !EXT[m[1]]) { lost++; return []; }
    const key = `import:${pics.size}`; pics.set(key, { name: `${b.caption?.slice(0, 40) || 'picture'}.${EXT[m[1]]}`, data: Uint8Array.from(atob(m[2].replace(/\s/g, '')), (c) => c.charCodeAt(0)) });
    return [{ ...b, src: key }];
  });
  const out = go(blocks);
  if (lost) remarks.push(`${lost === 1 ? 'One picture was' : `${lost} pictures were`} not inside the file, or of a kind Inkhorn can’t read, and ${lost === 1 ? 'was' : 'were'} left out.`);
  return out;
}
/** Reads any document we know into blocks. */
export async function load(name: string, data: Uint8Array): Promise<Loaded> {
  const ext = name.split('.').pop()!.toLowerCase(), pics = new Map<string, Found>(), remarks: string[] = [], stem = name.replace(/\.[^.]+$/, '');
  let blocks: Block[] = [], title = '';
  if (ext === 'odt') { const o = readOdt(data); blocks = o.blocks; title = o.title; o.pics.forEach((v, k) => pics.set(k, v)); }
  else if (ext === 'docx') {
    const mammoth = (await import('mammoth')).default, ab = data.slice().buffer;
    try {
      const r = await mammoth.convertToHtml({ arrayBuffer: ab, buffer: data } as never, { styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => p:fresh", "p[style-name='Quote'] => blockquote > p:fresh", "p[style-name='Intense Quote'] => blockquote > p:fresh", "p[style-name='Block Text'] => blockquote > p:fresh", 'u => u', 'strike => s', 'highlight => mark'], convertImage: mammoth.images.imgElement(async (i) => ({ src: `data:${i.contentType};base64,${await i.read('base64')}` })) } as never);
      blocks = parse(r.value);
      const core = unzipSync(data, { filter: (f) => f.name === 'docProps/core.xml' })['docProps/core.xml'];
      if (core) title = new DOMParser().parseFromString(strFromU8(core), 'application/xml').getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'title')[0]?.textContent?.trim() ?? '';
    } catch { throw new Error(`${name} could not be read. If it is an old .doc file, or locked with a password, save it again as .docx first.`); }
  } else if (ext === 'pdf') {
    const [lib, worker, { readPdf }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'), import('./pdfread.ts')]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    const r = await readPdf(data, lib); blocks = r.blocks; title = r.title; remarks.push('A PDF does not record where its paragraphs begin, so these are worked out from the look of the page. Pictures are not brought in.');
  } else if (ext === 'html' || ext === 'htm') { const s = decode(data); blocks = parse(s.replace(/^[\s\S]*?<body[^>]*>|<\/body>[\s\S]*$/gi, '')); title = new DOMParser().parseFromString(s, 'text/html').title.trim(); }
  else if (ext === 'md' || ext === 'markdown') { const m = readMarkdown(decode(data)); blocks = m.blocks; title = m.title; }
  else if (ext === 'txt') blocks = readText(decode(data));
  else throw new Error(`Inkhorn can’t read .${ext} files. It can read Word (.docx), OpenDocument (.odt), PDF, Markdown, web pages and plain text.`);
  blocks = takeData(blocks, pics, remarks);
  // a heading that only repeats the title of the document is the title
  const h = blocks[0];
  if (h?.k === 'h' && h.level === 1 && blocks.filter((b) => b.k === 'h' && b.level === 1).length === 1) { title = blockText(h).trim(); blocks = blocks.slice(1); }
  if (!blocks.length) throw new Error(`There is no text in ${name}.`);
  return { name, title: title && !/^(untitled|microsoft word|document\d*)/i.test(title) ? title : stem, blocks, pics, remarks };
}
