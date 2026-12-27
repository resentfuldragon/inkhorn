import { strToU8, zipSync } from 'fflate';
import type { Id, World } from '../model/types.ts';
import { bridge, type Filter } from '../store/bridge.ts';
import { addPicture, edit, getW } from '../store/world.ts';
import { newEntry, newNode } from '../model/defaults.ts';
import { byName, byOrder, fileName, plain, words } from '../model/text.ts';
import { placeAfter } from '../model/outline.ts';
import { readCsv, writeCsv } from '../model/csv.ts';
import { uid } from '../model/id.ts';
import { blockText, mediaIn, scenes, split, toEditor, type Block, type Piece, type SplitBy } from './blocks.ts';
import { bookDoc, entryDoc, fieldText, guideDoc, notesDoc, taleDoc, timelineDoc, tongueDoc, type BookOpts, type Doc, type GuideOpts } from './docs.ts';
import { gather, type Pics } from './pics.ts';
import type { PdfOpts } from './html.ts';
import type { Loaded } from './read.ts';

export type Format = 'pdf' | 'docx' | 'odt' | 'epub' | 'html' | 'md' | 'txt';
export const FORMATS: [Format, string, string][] = [['pdf', 'PDF', 'for printing and reading'], ['docx', 'Word', '.docx'], ['odt', 'OpenDocument', '.odt, for LibreOffice'], ['epub', 'EPUB', 'for e-readers'], ['html', 'Web page', 'one file, pictures and all'], ['md', 'Markdown', '.md'], ['txt', 'Plain text', '.txt']];
export type What = { k: 'book'; id: Id } | { k: 'guide' } | { k: 'entry'; id: Id } | { k: 'timeline' } | { k: 'tongue'; id: Id } | { k: 'notes' } | { k: 'tale'; id: Id };
export interface Order { what: What; format: Format; book: BookOpts; guide: GuideOpts; pdf: PdfOpts }

async function compose(o: Order): Promise<{ doc: Doc; pics: Pics; cover?: string }> {
  const w = getW(), t = o.what;
  const maps: { name: string; note: string; media: string }[] = [], drawn: Pics = new Map();
  if (t.k === 'guide' && o.guide.maps) {
    const { paint, toBlob } = await import('../map/render.ts'), { mediaUrl } = await import('../store/world.ts');
    const { asOf } = await import('../map/time.ts');
    // a map that has changed over the years is printed as it stands in the world's present
    for (const whole of Object.values(w.maps).sort(byOrder)) { const m = asOf(whole, w.calendar.now?.y ?? null), c = await paint(m, Math.min(1.4, 2400 / Math.max(m.w, m.h)), m.base ? mediaUrl(w.media[m.base]) : undefined, true), b = await toBlob(c, 'image/jpeg', .9), id = `map:${m.id}`; drawn.set(id, { data: new Uint8Array(await b.arrayBuffer()), type: 'image/jpeg', ext: 'jpg', w: c.width, h: c.height, name: m.name }); maps.push({ name: m.name, note: m.note, media: id }); }
  }
  const doc = t.k === 'book' ? bookDoc(w, t.id, o.book) : t.k === 'guide' ? guideDoc(w, o.guide, maps) : t.k === 'entry' ? entryDoc(w, t.id, o.guide) : t.k === 'timeline' ? timelineDoc(w) : t.k === 'tongue' ? tongueDoc(w, t.id) : t.k === 'tale' ? taleDoc(w, t.id) : notesDoc(w);
  if (!doc.sections.length) throw new Error('There is nothing here to export yet.');
  const pics = await gather([...mediaIn(doc.about ?? []), ...doc.sections.flatMap((s) => [...(s.pic ? [s.pic] : []), ...mediaIn(s.blocks)])].filter((x) => !x.startsWith('map:')));
  for (const [k, v] of drawn) pics.set(k, v);
  return { doc, pics };
}
/** Sets a PDF twice when it has a table of contents: once to learn where the pages fall, then with the numbers in. */
async function toPdf(doc: Doc, pics: Pics, o: PdfOpts): Promise<Uint8Array> {
  const { printHtml } = await import('./html.ts');
  let pdf = await bridge.pdf(await printHtml(doc, pics, o));
  if (!o.contents || doc.sections.length < 2) return pdf;
  const lib = await pdfjs(), d = await lib.getDocument({ data: pdf.slice() }).promise, dests = await d.getDestinations(), at = new Map<number, number>();
  const all: [string, unknown[]][] = dests instanceof Map ? [...dests] : Object.entries(dests);
  for (const [k, v] of all) { const m = /^s(\d+)$/.exec(k), ref = v?.[0]; if (m && ref) at.set(Number(m[1]), (await d.getPageIndex(ref as never)) + 1); }
  await d.loadingTask.destroy();
  if (at.size) pdf = await bridge.pdf(await printHtml(doc, pics, o, at));
  return pdf;
}
export async function pdfjs() { const [lib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]); lib.GlobalWorkerOptions.workerSrc = worker.default; return lib; }

export async function produce(o: Order): Promise<{ name: string; filter: Filter; data: Uint8Array | string }> {
  const { doc, pics } = await compose(o), name = fileName(doc.title), f = (ext: string, label: string, data: Uint8Array | string) => ({ name: `${name}.${ext}`, filter: { name: label, extensions: [ext] }, data });
  const paper = o.pdf.page === 'a4' || o.pdf.page === 'letter' || o.pdf.page === 'a5' ? o.pdf.page : 'a4', look = o.what.k === 'book' ? o.pdf.look : 'book';
  switch (o.format) {
    case 'pdf': return f('pdf', 'PDF', await toPdf(doc, pics, { ...o.pdf, look }));
    case 'docx': return f('docx', 'Word document', await (await import('./docx.ts')).docx(doc, pics, { look, page: paper }));
    case 'odt': return f('odt', 'OpenDocument text', (await import('./odt.ts')).odt(doc, pics, { look, page: paper }));
    case 'epub': return f('epub', 'EPUB book', (await import('./epub.ts')).epub(doc, pics));
    case 'html': return f('html', 'Web page', await (await import('./html.ts')).webPage(doc, pics));
    case 'txt': return f('txt', 'Plain text', (await import('./plain.ts')).plainText(doc));
    case 'md': {
      const { markdown, picNames } = await import('./plain.ts'), md = markdown(doc, pics, 'pictures');
      if (!pics.size) return f('md', 'Markdown', md);
      // pictures can't live inside Markdown, so the two travel together
      const names = picNames(pics);
      return f('zip', 'Markdown and its pictures', zipSync({ [`${name}.md`]: strToU8(md), ...Object.fromEntries([...pics].map(([k, p]) => [`pictures/${names.get(k)}`, [p.data, { level: 0 }] as [Uint8Array, { level: 0 }]])) }));
    }
  }
}
export const savePictures = () => { const w = getW(); return bridge.saveMany(Object.values(w.media).filter((m) => !m.hidden).map((m) => ({ name: `${fileName(m.caption || m.name)}.${m.file.split('.').pop()}`, data: null, media: [w.meta.id, m.file] }))); };
export async function saveMaps() { const { mapPng } = await import('../map/files.ts'), out: { name: string; data: Uint8Array }[] = []; for (const m of Object.values(getW().maps)) out.push({ name: `${fileName(m.name)}.png`, data: await mapPng(m, 2, true) }); return bridge.saveMany(out); }
export function kindCsv(w: World, kind: Id): string {
  const k = w.kinds[kind], es = Object.values(w.entries).filter((e) => e.kind === kind).sort(byName);
  return writeCsv([['Name', 'Also called', 'In a few words', 'Tags', ...k.fields.map((f) => f.label), 'Text'], ...es.map((e) => { const f = new Map(fieldText(w, e)); return [e.name, e.aliases.join('; '), e.epithet, e.tags.join('; '), ...k.fields.map((x) => f.get(x.label) ?? ''), plain(e.body)]; })]);
}
/** Reads a table of entries. Columns are matched to fields by their headings; new headings become new fields. */
export function readKindCsv(kind: Id, text: string): number {
  const [head, ...rows] = readCsv(text); if (!head || !rows.length) throw new Error('That table has no rows under its headings.');
  const w = getW(), key = head.map((h) => h.trim().toLowerCase()), k = w.kinds[kind], at = (...n: string[]) => key.findIndex((h) => n.includes(h)), name = Math.max(0, at('name', 'title')), also = at('also called', 'aliases', 'alias'), few = at('in a few words', 'epithet', 'summary', 'description', 'subtitle'), tags = at('tags', 'tag'), body = at('text', 'body', 'notes', 'content'), used = new Set([name, also, few, tags, body]);
  const list = (s = '') => s.split(/[;|]/).map((x) => x.trim()).filter(Boolean), p = (s: string) => s.split(/\r?\n/).filter((x) => x.trim()).map((x) => `<p>${x.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`).join('');
  let n = 0;
  edit(`import ${k.plural.toLowerCase()}`, (d) => {
    const kd = d.kinds[kind], cols = head.map((h, i) => { if (used.has(i) || !h.trim()) return null; const f = kd.fields.find((x) => x.label.toLowerCase() === key[i]); if (f) return f; const x = { id: uid(6), label: h.trim(), type: 'text' as const }; kd.fields.push(x); return x; });
    for (const r of rows) {
      if (!r[name]?.trim()) continue;
      const e = newEntry(kind, r[name].trim(), { aliases: list(r[also]), epithet: r[few]?.trim() ?? '', tags: list(r[tags]?.replace(/,/g, ';')), body: p(r[body] ?? '') });
      const extra: string[] = [];
      cols.forEach((f, i) => { const v = r[i]?.trim(); if (!f || !v) return; if (f.type === 'number') { if (Number.isFinite(Number(v))) e.fields[f.id] = Number(v); } else if (f.type === 'meter') { const x = parseInt(v); if (x) e.fields[f.id] = Math.min(10, x); } else if (f.type === 'check') { if (/^(yes|true|1|x)$/i.test(v)) e.fields[f.id] = true; } else if (f.type === 'ref' || f.type === 'refs') { const ids = (f.type === 'ref' ? [v] : v.split(/[,;]/)).map((x) => Object.values(d.entries).find((y) => y.name.toLowerCase() === x.trim().toLowerCase())?.id).filter((x): x is string => !!x); if (ids.length) e.fields[f.id] = f.type === 'ref' ? ids[0] : ids; else extra.push(`${f.label}: ${v}`); } else if (f.type === 'date') extra.push(`${f.label}: ${v}`); else e.fields[f.id] = v; });
      if (extra.length) e.body += p(extra.join('\n'));
      d.entries[e.id] = e; n++;
    }
  });
  return n;
}

// --- bringing documents in -------------------------------------------------------------------------
export interface How { as: 'chapters' | 'entries' | 'entry' | 'note'; book: Id | 'new'; kind: Id; by: SplitBy; scenes: boolean; leave: number[] }
export const pieces = (l: Loaded, h: How): Piece[] => { const p = split(l.blocks, h.as === 'note' || h.as === 'entry' ? 'none' : h.by); if (p.length === 1 && !p[0].title && !p[0].label) p[0].title = l.title; return p; };
export async function bringIn(l: Loaded, h: How): Promise<{ first: Id; n: number }> {
  const ids = new Map<string, string>();
  const need = (bs: Block[]): string[] => bs.flatMap((b) => (b.k === 'img' && b.src ? [b.src] : b.k === 'quote' ? need(b.blocks) : b.k === 'list' ? b.items.flatMap(need) : b.k === 'table' ? b.rows.flatMap((r) => r.cells.flatMap(need)) : []));
  for (const s of new Set(need(l.blocks))) { const p = l.pics.get(s); if (p) try { ids.set(s, (await addPicture(p.name, p.data, { tags: ['imported'] })).id); } catch { /* a drawing in a format browsers can't show */ } }
  const swap = (bs: Block[]): Block[] => bs.flatMap((b): Block[] => (b.k === 'img' && b.src ? (ids.has(b.src) ? [{ k: 'img', media: ids.get(b.src)!, align: b.align, caption: b.caption }] : []) : b.k === 'quote' ? [{ ...b, blocks: swap(b.blocks) }] : b.k === 'list' ? [{ ...b, items: b.items.map(swap) }] : b.k === 'table' ? [{ ...b, rows: b.rows.map((r) => ({ ...r, cells: r.cells.map(swap) })) }] : [b]));
  const ps = pieces(l, h).filter((_p, i) => !h.leave.includes(i)).map((p) => ({ ...p, blocks: swap(p.blocks) }));
  if (!ps.length) throw new Error('Every piece is unticked, so there is nothing to bring in.');
  let first = '';
  if (h.as === 'note') { const now = Date.now(), n = { id: uid(), title: l.title, body: toEditor(ps[0].blocks), tags: [], pinned: false, created: now, updated: now }; edit('import note', (w) => { w.notes[n.id] = n; }); return { first: n.id, n: 1 }; }
  if (h.as !== 'chapters') {
    // whatever comes before the first heading belongs to nobody, so it goes with the first entry
    const es = ps.map((p) => { const [a, ...rest] = p.blocks, epi = h.as === 'entries' && a?.k === 'p' && blockText(a).length < 90 && a.runs.every((r) => r.i) ? blockText(a) : ''; return newEntry(h.kind, p.title || p.label || l.title, { epithet: epi, body: toEditor(epi ? rest : p.blocks) }); });
    edit('import entries', (w) => { for (const e of es) w.entries[e.id] = e; }); return { first: es[0]?.id ?? '', n: es.length };
  }
  edit('import chapters', (w) => {
    let book = h.book;
    if (book === 'new' || !w.books[book]) { book = uid(); w.books[book] = { id: book, title: l.title, subtitle: '', author: w.meta.author, order: Object.keys(w.books).length, goal: 80000, dedication: '', epigraph: '' }; }
    // an untouched first chapter makes way
    for (const n of Object.values(w.nodes)) if (n.book === book && n.kind === 'chapter' && !n.title && !n.body && !n.synopsis && !n.notes && Object.values(w.nodes).filter((x) => x.book === book).length === 1) delete w.nodes[n.id];
    const top = () => Object.values(w.nodes).filter((n) => n.book === book && !n.parent).sort(byOrder).pop()?.id ?? null;
    let at: Id | null = top(), part: Id | null = null;
    ps.forEach((p, i) => {
      const isPart = p.part || (h.by === 'h2' && p.level === 1 && ps[i + 1]?.level === 2 && !p.blocks.length && !p.label);
      const cut = h.scenes && !isPart ? scenes(p.blocks) : [p.blocks], many = cut.length > 1, body = many ? '' : toEditor(cut[0] ?? []);
      const n = newNode(book, null, isPart ? 'part' : 'chapter', p.title, 0, { body, words: words(body), status: 'draft' });
      placeAfter(w, n, isPart ? top() : part ? (at === part ? part : at) : at);
      if (isPart) part = n.id; at = n.id; first ||= n.id;
      if (many) { let s: Id = n.id; for (const c of cut) { const b = toEditor(c), x = newNode(book, null, 'scene', '', 0, { body: b, words: words(b), status: 'draft' }); placeAfter(w, x, s); s = x.id; } }
    });
  });
  return { first, n: ps.length };
}
