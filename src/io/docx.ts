import { sound } from '../model/text.ts';
import { AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, FootnoteReferenceRun, Header, HeadingLevel, ImageRun, LevelFormat, LineRuleType, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, type IParagraphOptions, type IRunOptions, type ParagraphChild } from 'docx';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Block, Run } from './blocks.ts';
import type { Doc } from './docs.ts';
import { fitBox, type Pics } from './pics.ts';

export interface WordOpts { look: 'book' | 'manuscript'; page: 'a4' | 'letter' | 'a5' }
const TW = { a4: [11906, 16838], letter: [12240, 15840], a5: [8391, 11906] } as const;
const AL = { center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED } as const;
export async function docx(d: Doc, pics: Pics, o: WordOpts): Promise<Uint8Array> {
  d = sound(d);
  const ms = o.look === 'manuscript', [W, H] = TW[o.page], margin = ms ? 1440 : o.page === 'a5' ? 1000 : 1500, wide = ((W - margin * 2) / 1440) * 96, body = ms ? 'Courier New' : 'Palatino Linotype', head = body;
  const notes: Record<string, { children: Paragraph[] }> = {}; let feet = 0;
  const run = (r: Run, x: IRunOptions = {}): ParagraphChild => {
    if (r.note != null) { notes[++feet] = { children: [new Paragraph({ style: 'FootnoteText', children: [new TextRun(` ${r.note}`)] })] }; return new FootnoteReferenceRun(feet); }
    const parts = r.t.split('\u2028'), mk = (t: string, i: number) => new TextRun({ text: t, ...(i ? { break: 1 } : {}), ...(r.b ? { bold: true } : {}), ...(r.i ? { italics: true } : {}), ...(r.u ? { underline: {} } : {}), ...(r.s ? { strike: true } : {}), ...(r.hl ? { highlight: 'yellow' as const } : {}), ...(r.sup ? { superScript: true } : {}), ...(r.sub ? { subScript: true } : {}), ...(r.code ? { font: 'Courier New' } : {}), ...x });
    return r.href ? new ExternalHyperlink({ link: r.href, children: parts.map((t, i) => new TextRun({ text: t, ...(i ? { break: 1 } : {}), style: 'Hyperlink' })) }) : parts.length === 1 ? mk(parts[0], 0) : new TextRun({ children: parts.flatMap((t, i) => (i ? [new TextRun({ text: '', break: 1 }) as never, t] : [t])) as never, ...(r.i ? { italics: true } : {}), ...(r.b ? { bold: true } : {}) });
  };
  const runs = (rs: Run[], x?: IRunOptions) => rs.flatMap((r) => (r.t.includes('\u2028') && !r.href ? r.t.split('\u2028').map((t, i) => run({ ...r, t }, i ? { break: 1, ...x } : x)) : [run(r, x)]));
  const picture = (id: string, w = wide, h = 560): ImageRun | null => { const p = pics.get(id); return p ? new ImageRun({ type: p.ext, data: p.data, transformation: { width: fitBox(p, w, h).w, height: fitBox(p, w, h).h }, altText: { title: p.name, description: p.name, name: p.name } }) : null; };
  let lists = 0;
  const lay = (bs: Block[], c: { quote?: boolean; cell?: boolean } = {}): (Paragraph | Table)[] => {
    const out: (Paragraph | Table)[] = []; let after = true;
    for (const b of bs) {
      if (b.k === 'p') out.push(new Paragraph({ style: c.quote ? 'Quote' : after || c.cell ? 'FirstParagraph' : 'BodyText', ...(b.align ? { alignment: AL[b.align], indent: { firstLine: 0 } } : {}), children: runs(b.runs) }));
      else if (b.k === 'h') out.push(new Paragraph({ heading: [HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4][Math.min(2, Math.max(0, b.level - 1))], ...(b.align ? { alignment: AL[b.align] } : {}), children: runs(b.runs) }));
      else if (b.k === 'quote') out.push(...lay(b.blocks, { ...c, quote: true }));
      else if (b.k === 'hr') out.push(new Paragraph({ style: 'Ornament', children: [new TextRun(ms ? '#' : '*   *   *')] }));
      else if (b.k === 'pre') out.push(...b.text.split('\n').map((t) => new Paragraph({ style: 'FirstParagraph', children: [new TextRun({ text: t, font: 'Courier New' })] })));
      else if (b.k === 'img') { const p = picture(b.media); if (p) out.push(new Paragraph({ style: 'Picture', keepNext: !!b.caption, children: [p] }), ...(b.caption ? [new Paragraph({ style: 'Caption', children: [new TextRun(b.caption)] })] : [])); }
      else if (b.k === 'list' && b.flat) b.items.forEach((it, n) => it.forEach((x) => out.push(x.k === 'p' ? new Paragraph({ style: 'Fact', ...(n === b.items.length - 1 ? { spacing: { after: 160 } } : {}), children: runs(x.runs) }) : lay([x], { cell: true })[0])));
      else if (b.k === 'list') { const inst = ++lists, deep = (l: Extract<Block, { k: 'list' }>, level: number) => { for (const it of l.items) it.forEach((x, i) => { if (x.k === 'list') deep(x, Math.min(3, level + 1)); else if (x.k === 'p' && !i) out.push(new Paragraph({ style: 'ListParagraph', numbering: { reference: l.ordered ? 'numbers' : 'leaves', level, instance: inst }, children: runs(x.runs) })); else out.push(...lay([x], { cell: true })); }); }; deep(b, 0); }
      else if (b.k === 'table') { const n = Math.max(...b.rows.map((r) => r.cells.length)), line = { style: BorderStyle.SINGLE, size: 4, color: '8A7A62' }, cw = Math.floor((W - margin * 2) / n); out.push(new Table({ width: { size: cw * n, type: WidthType.DXA }, columnWidths: Array(n).fill(cw), rows: b.rows.map((r) => new TableRow({ tableHeader: r.head, children: Array.from({ length: n }, (_, i) => { const k = lay(r.cells[i] ?? [], { cell: true }); return new TableCell({ width: { size: cw, type: WidthType.DXA }, margins: { top: 50, bottom: 50, left: 100, right: 100 }, borders: { top: line, bottom: line, left: line, right: line }, children: k.length ? k : [new Paragraph('')] }); }) })) }), new Paragraph({ style: 'FirstParagraph', children: [] })); }
      after = b.k !== 'p';
    }
    return out;
  };
  const P = (style: string, text: string, x: Partial<IParagraphOptions> = {}) => new Paragraph({ style, ...x, children: text.split('\n').map((t, i) => new TextRun({ text: t, ...(i ? { break: 1 } : {}) })) });
  const kids: (Paragraph | Table)[] = [], single = d.sections.length < 2 && d.kind === 'guide';
  if (!single) { kids.push(P('Title', d.title), ...(d.subtitle ? [P('Subtitle', d.subtitle)] : []), ...(d.author ? [P('Author', ms ? `by\n${d.author}` : d.author)] : [])); if (d.dedication) kids.push(P('Dedication', d.dedication, { pageBreakBefore: true })); if (d.epigraph) kids.push(P('Dedication', d.epigraph, { pageBreakBefore: !d.dedication })); if (d.about) { kids.push(...lay(d.about)); } }
  d.sections.forEach((s, i) => {
    const brk = s.level === 1 && !(single && !i) && (s.page || d.kind === 'book');
    if (s.label) kids.push(P('ChapterLabel', s.label, { pageBreakBefore: brk, keepNext: true }));
    if (s.title && !s.quiet) kids.push(new Paragraph({ heading: s.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, pageBreakBefore: brk && !s.label, children: [new TextRun(s.title)] }));
    else if (brk && !s.label) kids.push(new Paragraph({ style: 'FirstParagraph', pageBreakBefore: true, children: [] }));
    if (s.sub) kids.push(P(s.level === 1 ? 'Subtitle' : 'Epithet', s.sub));
    if (s.pic) { const p = picture(s.pic, 220, 290); if (p) kids.push(new Paragraph({ style: 'Picture', keepNext: true, children: [p] })); }
    for (const [i, [k, v]] of (s.facts ?? []).entries()) kids.push(new Paragraph({ style: 'Fact', ...(i < 2 ? { keepNext: true } : {}), ...(i === s.facts!.length - 1 ? { spacing: { after: 160 } } : {}), children: [new TextRun({ text: `${k}  `, smallCaps: true }), ...v.split('\n').map((t, j) => new TextRun({ text: t, ...(j ? { break: 1 } : {}) }))] }));
    kids.push(...lay(s.blocks));
  });
  const st = (id: string, name: string, x: object) => ({ id, name, basedOn: 'Normal', quickFormat: true, ...x }), line = ms ? 480 : 300, surname = d.author.trim().split(/\s+/).pop() ?? '';
  const num = (fmt: (typeof LevelFormat)[keyof typeof LevelFormat], text: (l: number) => string) => [0, 1, 2, 3].map((l) => ({ level: l, format: fmt, text: text(l), alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500 * (l + 1), hanging: 320 } } } }));
  const centre = (r: object, sp: object) => ({ run: r, paragraph: { alignment: AlignmentType.CENTER, spacing: sp, indent: { firstLine: 0 } } });
  const doc = new Document({
    footnotes: notes, title: d.title, creator: d.author || 'Inkhorn', description: d.subtitle, numbering: { config: [{ reference: 'leaves', levels: num(LevelFormat.BULLET, (l) => ['•', '–', '•', '–'][l]) }, { reference: 'numbers', levels: num(LevelFormat.DECIMAL, (l) => `%${l + 1}.`) }] },
    styles: {
      default: { footnoteText: { run: { font: body, size: ms ? 24 : 18 }, paragraph: { spacing: { after: 40, line: ms ? 480 : 240, lineRule: LineRuleType.AUTO } } }, document: { run: { font: body, size: ms ? 24 : 22 }, paragraph: { spacing: { line, lineRule: LineRuleType.AUTO } } }, heading1: { run: { font: head, size: ms ? 24 : 40, color: '000000' }, paragraph: { outlineLevel: 0, alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: ms ? 1200 : d.kind === 'book' ? 1400 : 400, after: 480 } } }, heading2: { run: { font: head, size: ms ? 24 : 30, color: '000000' }, paragraph: { outlineLevel: 1, keepNext: true, spacing: { before: 360, after: 80 } } }, heading3: { run: { font: head, size: ms ? 24 : 26, italics: true, color: '000000' }, paragraph: { outlineLevel: 2, keepNext: true, spacing: { before: 280, after: 80 } } }, heading4: { run: { font: head, size: 24, italics: true, color: '000000' }, paragraph: { outlineLevel: 3, keepNext: true, spacing: { before: 200, after: 60 } } }, title: centre({ font: head, size: ms ? 24 : 60 }, { before: 3600, after: 200 }), hyperlink: { run: { color: '7B2416' } } },
      paragraphStyles: [st('FirstParagraph', 'First Paragraph', { next: 'BodyText', paragraph: ms ? { indent: { firstLine: 720 } } : {} }), st('BodyText', 'Body Text', { paragraph: { indent: { firstLine: ms ? 720 : 340 } } }), st('Quote', 'Quote', { run: { italics: true }, paragraph: { indent: { left: 560, right: 560 }, spacing: { before: 100, after: 100, line, lineRule: LineRuleType.AUTO } } }), st('Ornament', 'Ornament', centre({}, { before: 200, after: 200 })), st('Picture', 'Picture', centre({}, { before: 200, after: 80, line: 240, lineRule: LineRuleType.AUTO })), st('Caption', 'Caption', centre({ italics: true, size: 21 }, { after: 240 })), st('Subtitle', 'Subtitle', centre({ italics: true, size: ms ? 24 : 28 }, { after: 200 })), st('Author', 'Author', centre({ size: ms ? 24 : 28 }, { before: 900 })), st('Dedication', 'Dedication', centre({ italics: true }, { before: 2800 })), st('ChapterLabel', 'Chapter Label', centre({ smallCaps: !ms, size: ms ? 24 : 26 }, { before: ms ? 1200 : 1400, after: 0 })), st('Epithet', 'Epithet', { run: { italics: true }, paragraph: { keepNext: true } }), st('Fact', 'Fact', { paragraph: { indent: { left: 340, hanging: 340 }, spacing: { after: 30 } } }), st('ListParagraph', 'List Paragraph', {})],
    },
    sections: [{ properties: { titlePage: true, page: { size: { width: W, height: H }, margin: { top: margin, bottom: margin, left: margin, right: margin } } }, headers: ms ? { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [`${surname ? `${surname} / ` : ''}${d.title.toUpperCase()} / `, PageNumber.CURRENT] })] })] }), first: new Header({ children: [new Paragraph('')] }) } : {}, footers: ms ? {} : { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }), first: new Footer({ children: [new Paragraph('')] }) }, children: kids }],
  });
  // say what to use where Palatino isn't installed, so the book is never set in whatever comes first
  const z = unzipSync(new Uint8Array(await Packer.toArrayBuffer(doc))), table = 'word/fontTable.xml';
  if (z[table]) z[table] = strToU8(strFromU8(z[table]).replace(/<\/w:fonts>|\/>\s*$/, (m) => `${m.startsWith('</') ? '' : '>'}${[...new Set([body, head])].map((f) => `<w:font w:name="${f}"><w:altName w:val="${ms ? 'Courier New' : 'Times New Roman'}"/><w:family w:val="${ms ? 'modern' : 'roman'}"/><w:pitch w:val="${ms ? 'fixed' : 'variable'}"/></w:font>`).join('')}</w:fonts>`));
  return zipSync(z);
}
