import { sound } from '../model/text.ts';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { blockText, type Block, type Run } from './blocks.ts';
import type { Doc } from './docs.ts';
import { fitBox, type Pics } from './pics.ts';
import type { WordOpts } from './docx.ts';

const NS = { office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0', style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0', text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0', table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0', draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0', xlink: 'http://www.w3.org/1999/xlink', dc: 'http://purl.org/dc/elements/1.1/', meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0', svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0' } as const;
const xmlns = Object.entries(NS).map(([k, v]) => `xmlns:${k}="${v}"`).join(' ');
// characters XML cannot carry are dropped rather than breaking the file
const X = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const T = (s: string) => X(s).replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`).replace(/\t/g, '<text:tab/>').replace(/[\u2028\n]/g, '<text:line-break/>');

/** Writes an OpenDocument text file, the format LibreOffice keeps as its own. */
export function odt(d: Doc, pics: Pics, o: WordOpts): Uint8Array {
  d = sound(d);
  const ms = o.look === 'manuscript', page = { a4: ['210mm', '297mm'], letter: ['8.5in', '11in'], a5: ['148mm', '210mm'] }[o.page], margin = ms ? '1in' : o.page === 'a5' ? '0.7in' : '1.05in', wide = (o.page === 'a5' ? 4.4 : ms ? 6.2 : 6) * 96;
  const spans = new Map<string, string>(), paras = new Map<string, string>(), names = new Map([...pics].map(([k, p], i) => [k, `Pictures/${String(i + 1).padStart(4, '0')}.${p.ext}`]));
  const span = (r: Run) => { const p = `${r.b ? ' fo:font-weight="bold"' : ''}${r.i ? ' fo:font-style="italic"' : ''}${r.u ? ' style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"' : ''}${r.s ? ' style:text-line-through-style="solid"' : ''}${r.hl ? ' fo:background-color="#f5e6a8"' : ''}${r.sup ? ' style:text-position="super 58%"' : ''}${r.sub ? ' style:text-position="sub 58%"' : ''}${r.code ? ' style:font-name="Mono"' : ''}`; if (!p) return ''; if (!spans.has(p)) spans.set(p, `T${spans.size + 1}`); return spans.get(p)!; };
  let feet = 0;
  const runs = (rs: Run[]) => rs.map((r) => { if (r.note != null) { const n = ++feet; return `<text:note text:id="ftn${n}" text:note-class="footnote"><text:note-citation>${n}</text:note-citation><text:note-body><text:p text:style-name="Footnote">${T(r.note)}</text:p></text:note-body></text:note>`; } const s = span(r), t = s ? `<text:span text:style-name="${s}">${T(r.t)}</text:span>` : T(r.t); return r.href ? `<text:a xlink:type="simple" xlink:href="${X(r.href)}">${t}</text:a>` : t; }).join('');
  const para = (style: string, align?: string, brk?: boolean) => { if (!align && !brk) return style; const k = `${style}|${align ?? ''}|${brk ? 1 : ''}`; if (!paras.has(k)) paras.set(k, `P${paras.size + 1}`); return paras.get(k)!; };
  const P = (style: string, inner: string, brk = false, align?: string) => `<text:p text:style-name="${para(style, align, brk)}">${inner}</text:p>`;
  let n = 0, tables = 0;
  const frame = (id: string, w = wide, h = 560) => { const p = pics.get(id); if (!p) return ''; const s = fitBox(p, w, h); return `<draw:frame draw:style-name="fr" draw:name="Picture ${++n}" text:anchor-type="as-char" svg:width="${(s.w / 96).toFixed(3)}in" svg:height="${(s.h / 96).toFixed(3)}in"><draw:image xlink:href="${names.get(id)}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/><svg:title>${X(p.name)}</svg:title></draw:frame>`; };
  const list = (b: Extract<Block, { k: 'list' }>, top = true): string => `<text:list${top ? ` text:style-name="${b.ordered ? 'Numbers' : 'Leaves'}"` : ''}>${b.items.map((i) => `<text:list-item>${i.map((x) => (x.k === 'list' ? list(x, x.ordered !== b.ordered) : x.k === 'p' ? P('List_20_Contents', runs(x.runs)) : lay([x], { cell: true }))).join('')}</text:list-item>`).join('')}</text:list>`;
  const lay = (bs: Block[], c: { quote?: boolean; cell?: boolean } = {}): string => {
    let after = true;
    return bs.map((b) => {
      const first = after; after = b.k !== 'p';
      switch (b.k) {
        case 'p': return P(c.quote ? 'Quotations' : first || c.cell ? 'First_20_paragraph' : 'Text_20_body', runs(b.runs), false, b.align);
        case 'h': { const l = Math.min(4, b.level + 1); return `<text:h text:style-name="${para(`Heading_20_${l}`, b.align)}" text:outline-level="${l}">${runs(b.runs)}</text:h>`; }
        case 'quote': return lay(b.blocks, { ...c, quote: true });
        case 'hr': return P('Ornament', ms ? '#' : '❦');
        case 'pre': return b.text.split('\n').map((t) => P('Preformatted', T(t))).join('');
        case 'img': { const f = frame(b.media); return f ? P('Picture', f) + (b.caption ? P('Caption', X(b.caption)) : '') : ''; }
        case 'list': return b.flat ? b.items.map((it, n) => it.map((x) => (x.k === 'p' ? P(n === b.items.length - 1 ? 'Last_20_fact' : 'Fact', runs(x.runs)) : lay([x], { cell: true }))).join('')).join('') : list(b);
        case 'table': { const w = Math.max(...b.rows.map((r) => r.cells.length)), row = (r: (typeof b.rows)[0]) => `<table:table-row>${Array.from({ length: w }, (_, i) => `<table:table-cell table:style-name="Cell" office:value-type="string">${lay(r.cells[i] ?? [], { cell: true }) || P('First_20_paragraph', '')}</table:table-cell>`).join('')}</table:table-row>`, h = b.rows.findIndex((r) => !r.head), k = h < 0 ? b.rows.length : h; return `<table:table table:name="Table${++tables}"><table:table-column table:number-columns-repeated="${w}"/>${k ? `<table:table-header-rows>${b.rows.slice(0, k).map(row).join('')}</table:table-header-rows>` : ''}${b.rows.slice(k).map(row).join('')}</table:table>${P('First_20_paragraph', '')}`; }
      }
    }).join('');
  };
  const single = d.sections.length < 2 && d.kind === 'guide', out: string[] = [];
  if (!single) { out.push(P('Title', T(d.title))); if (d.subtitle) out.push(P('Subtitle', T(d.subtitle))); if (d.author) out.push(P('Author', T(ms ? `by\n${d.author}` : d.author))); if (d.dedication) out.push(P('Dedication', T(d.dedication), true)); if (d.epigraph) out.push(P('Dedication', T(d.epigraph), !d.dedication)); if (d.about) out.push(lay(d.about)); }
  d.sections.forEach((s, i) => {
    const brk = s.level === 1 && !(single && !i) && (!!s.page || d.kind === 'book'), l = s.level === 1 ? 1 : 2;
    if (s.label) out.push(P('Chapter_20_label', T(s.label), brk));
    if (s.title && !s.quiet) out.push(`<text:h text:style-name="${para(`Heading_20_${l}`, undefined, brk && !s.label)}" text:outline-level="${l}">${T(s.title)}</text:h>`); else if (brk && !s.label) out.push(P('First_20_paragraph', '', true));
    if (s.sub) out.push(P(s.level === 1 ? 'Subtitle' : 'Epithet', T(s.sub))); if (s.pic) { const f = frame(s.pic, 220, 290); if (f) out.push(P('Picture', f)); }
    for (const [n, [k, v]] of (s.facts ?? []).entries()) out.push(P(n === s.facts!.length - 1 ? 'Last_20_fact' : 'Fact', `<text:span text:style-name="Caps">${T(k)}</text:span>  ${T(v)}`.replace('</text:span>  ', '</text:span> <text:s/>')));
    out.push(lay(s.blocks));
  });
  const font = ms ? 'Courier' : 'Body', autos = `${[...spans].map(([p, k]) => `<style:style style:name="${k}" style:family="text"><style:text-properties${p}/></style:style>`).join('')}${[...paras].map(([k, id]) => { const [st, al, br] = k.split('|'); return `<style:style style:name="${id}" style:family="paragraph" style:parent-style-name="${st}"><style:paragraph-properties${al ? ` fo:text-align="${{ center: 'center', right: 'end', justify: 'justify' }[al]}" fo:text-indent="0in"` : ''}${br ? ' fo:break-before="page"' : ''}/></style:style>`; }).join('')}<style:style style:name="fr" style:family="graphic"><style:graphic-properties style:vertical-pos="middle" style:vertical-rel="line"/></style:style><style:style style:name="Cell" style:family="table-cell"><style:table-cell-properties fo:padding="0.05in" fo:border="0.5pt solid #8a7a62"/></style:style>`;
  const ps = (name: string, disp: string, pp: string, tp = '', parent = 'Standard', x = '') => `<style:style style:name="${name}" style:display-name="${disp}" style:family="paragraph" style:parent-style-name="${parent}"${x}><style:paragraph-properties ${pp}/>${tp ? `<style:text-properties ${tp}/>` : ''}</style:style>`, big = (n: number) => `fo:font-size="${ms ? 12 : n}pt"`;
  const lead = ms ? 'fo:line-height="200%"' : 'fo:line-height="125%"', ctr = 'fo:text-align="center" fo:text-indent="0in"', lists = (name: string, lv: (i: number) => string) => `<text:list-style style:name="${name}">${[1, 2, 3, 4].map(lv).join('')}</text:list-style>`, lvl = (i: number) => `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" fo:text-indent="-0.22in" fo:margin-left="${(i * .34).toFixed(2)}in"/></style:list-level-properties>`;
  const surname = d.author.trim().split(/\s+/).pop() ?? '';
  const styles = `<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${xmlns} office:version="1.3"><office:font-face-decls><style:font-face style:name="Body" svg:font-family="'Palatino Linotype', Palatino, P052, 'Times New Roman', serif" style:font-family-generic="roman"/><style:font-face style:name="Courier" svg:font-family="'Courier New', 'Liberation Mono', monospace" style:font-pitch="fixed"/><style:font-face style:name="Mono" svg:font-family="'Courier New', monospace" style:font-pitch="fixed"/></office:font-face-decls><office:styles><style:default-style style:family="paragraph"><style:paragraph-properties fo:orphans="2" fo:widows="2"/><style:text-properties style:font-name="${font}" fo:font-size="12pt" fo:language="en" fo:country="GB"/></style:default-style><style:style style:name="Standard" style:family="paragraph" style:class="text"><style:paragraph-properties ${lead}/></style:style>${ps('Text_20_body', 'Text body', `fo:text-indent="${ms ? '0.5in' : '0.24in'}"`)}${ps('First_20_paragraph', 'First paragraph', `fo:text-indent="${ms ? '0.5in' : '0in'}"`, '', 'Standard', ' style:next-style-name="Text_20_body"')}${ps('Quotations', 'Quotations', 'fo:margin-left="0.4in" fo:margin-right="0.4in" fo:margin-top="0.06in" fo:margin-bottom="0.06in"', 'fo:font-style="italic"')}${ps('Heading', 'Heading', 'fo:keep-with-next="always"')}${[1, 2, 3, 4].map((l) => ps(`Heading_20_${l}`, `Heading ${l}`, l === 1 ? `fo:text-align="center" fo:margin-top="${d.kind === 'book' ? '1in' : '0.3in'}" fo:margin-bottom="0.35in" fo:keep-with-next="always"` : 'fo:margin-top="0.22in" fo:margin-bottom="0.05in" fo:keep-with-next="always"', `${big([20, 15, 13, 12][l - 1])}${l > 2 ? ' fo:font-style="italic"' : ''}`, 'Heading', ` style:default-outline-level="${l}" style:next-style-name="First_20_paragraph"`)).join('')}${ps('Title', 'Title', `${ctr} fo:margin-top="2.6in" fo:margin-bottom="0.15in"`, big(30))}${ps('Subtitle', 'Subtitle', `${ctr} fo:margin-bottom="0.15in"`, `${big(14)} fo:font-style="italic"`)}${ps('Author', 'Author', `${ctr} fo:margin-top="0.6in"`, big(14))}${ps('Dedication', 'Dedication', `${ctr} fo:margin-top="2in"`, 'fo:font-style="italic"')}${ps('Chapter_20_label', 'Chapter label', `${ctr} fo:margin-top="1in" fo:keep-with-next="always"`, ms ? '' : 'fo:font-variant="small-caps" fo:font-size="13pt"')}${ps('Ornament', 'Ornament', `${ctr} fo:margin-top="0.14in" fo:margin-bottom="0.14in"`)}${ps('Picture', 'Picture', `${ctr} fo:keep-with-next="always" fo:line-height="100%" fo:margin-top="0.14in" fo:margin-bottom="0.05in"`)}${ps('Caption', 'Caption', `${ctr} fo:margin-bottom="0.16in"`, 'fo:font-style="italic" fo:font-size="10.5pt"')}${ps('Epithet', 'Epithet', 'fo:text-indent="0in" fo:keep-with-next="always"', 'fo:font-style="italic"')}${ps('Footnote', 'Footnote', 'fo:margin-left="0.2in" fo:text-indent="-0.2in"', `fo:font-size="${ms ? 12 : 9.500}pt"`)}${ps('Fact', 'Fact', 'fo:margin-left="0.24in" fo:text-indent="-0.24in"')}${ps('Last_20_fact', 'Last fact', 'fo:margin-bottom="0.11in"', '', 'Fact')}${ps('List_20_Contents', 'List Contents', 'fo:text-indent="0in"')}${ps('Preformatted', 'Preformatted', 'fo:text-indent="0in"', 'style:font-name="Mono" fo:font-size="10pt"')}${ps('Footer', 'Footer', 'fo:text-align="center"')}${ps('Header', 'Header', 'fo:text-align="end" fo:line-height="100%"')}<style:style style:name="Caps" style:family="text"><style:text-properties fo:font-variant="small-caps"/></style:style>${lists('Leaves', (i) => `<text:list-level-style-bullet text:level="${i}" text:bullet-char="${i % 2 ? '•' : '–'}">${lvl(i)}</text:list-level-style-bullet>`)}${lists('Numbers', (i) => `<text:list-level-style-number text:level="${i}" style:num-format="1" style:num-suffix=".">${lvl(i)}</text:list-level-style-number>`)}<text:notes-configuration text:note-class="footnote" text:citation-style-name="Footnote_20_mark" text:citation-body-style-name="Footnote_20_mark" style:num-format="1" text:start-value="0" text:footnotes-position="page" text:start-numbering-at="document"/><style:style style:name="Footnote_20_mark" style:display-name="Footnote mark" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style></office:styles><office:automatic-styles><style:page-layout style:name="pm"><style:page-layout-properties fo:page-width="${page[0]}" fo:page-height="${page[1]}" fo:margin-top="${margin}" fo:margin-bottom="${margin}" fo:margin-left="${margin}" fo:margin-right="${margin}"/><style:header-style>${ms ? '<style:header-footer-properties fo:min-height="0.3in" fo:margin-bottom="0.2in"/>' : ''}</style:header-style><style:footer-style>${ms ? '' : '<style:header-footer-properties fo:min-height="0.3in" fo:margin-top="0.2in"/>'}</style:footer-style></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm">${ms ? `<style:header><text:p text:style-name="Header">${X(`${surname ? `${surname} / ` : ''}${d.title.toUpperCase()} / `)}<text:page-number text:select-page="current"/></text:p></style:header><style:header-first><text:p text:style-name="Header"/></style:header-first>` : '<style:footer><text:p text:style-name="Footer"><text:page-number text:select-page="current"/></text:p></style:footer><style:footer-first><text:p text:style-name="Footer"/></style:footer-first>'}</style:master-page></office:master-styles></office:document-styles>`;
  const content = `<?xml version="1.0" encoding="UTF-8"?><office:document-content ${xmlns} office:version="1.3"><office:automatic-styles>${autos}</office:automatic-styles><office:body><office:text>${out.join('')}</office:text></office:body></office:document-content>`;
  const now = new Date().toISOString().slice(0, 19);
  const z: Zippable = { mimetype: [strToU8('application/vnd.oasis.opendocument.text'), { level: 0 }], 'content.xml': strToU8(content), 'styles.xml': strToU8(styles), 'meta.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><office:document-meta ${xmlns} office:version="1.3"><office:meta><meta:generator>Inkhorn</meta:generator><dc:title>${X(d.title)}</dc:title>${d.author ? `<meta:initial-creator>${X(d.author)}</meta:initial-creator><dc:creator>${X(d.author)}</dc:creator>` : ''}<meta:creation-date>${now}</meta:creation-date><dc:date>${now}</dc:date></office:meta></office:document-meta>`) };
  for (const [k, p] of pics) z[names.get(k)!] = [p.data, { level: 0 }];
  z['META-INF/manifest.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>${['content', 'styles', 'meta'].map((f) => `<manifest:file-entry manifest:full-path="${f}.xml" manifest:media-type="text/xml"/>`).join('')}${[...pics].map(([k, p]) => `<manifest:file-entry manifest:full-path="${names.get(k)}" manifest:media-type="${p.type}"/>`).join('')}</manifest:manifest>`);
  return zipSync(z, { level: 6 });
}

// --- reading -------------------------------------------------------------------------------------
interface Look { b?: boolean; i?: boolean; u?: boolean; s?: boolean; sup?: boolean; sub?: boolean; hl?: boolean; align?: string; parent?: string; name: string; level?: number }
export interface Found { name: string; data: Uint8Array }
export function readOdt(data: Uint8Array): { blocks: Block[]; pics: Map<string, Found>; title: string } {
  let z: Record<string, Uint8Array>;
  try { z = unzipSync(data); } catch { throw new Error('This file is not an OpenDocument file, or it is damaged.'); }
  if (!z['content.xml']) throw new Error('This file has no text in it that Inkhorn can read.');
  if (strFromU8(z['META-INF/manifest.xml'] ?? new Uint8Array()).includes('encryption-data')) throw new Error('This document is locked with a password. Save a copy without one and try again.');
  const xml = (f: string) => new DOMParser().parseFromString(strFromU8(z[f]), 'application/xml'), content = xml('content.xml'), looks = new Map<string, Look>(), ordered = new Map<string, boolean>(), at = (e: Element, ns: keyof typeof NS, n: string) => e.getAttributeNS(NS[ns], n) ?? '';
  const read = (doc: Document) => {
    for (const s of doc.getElementsByTagNameNS(NS.style, 'style')) {
      const tp = s.getElementsByTagNameNS(NS.style, 'text-properties')[0], pp = s.getElementsByTagNameNS(NS.style, 'paragraph-properties')[0], l: Look = { name: at(s, 'style', 'display-name') || at(s, 'style', 'name'), parent: at(s, 'style', 'parent-style-name') || undefined };
      if (tp) { const w = at(tp, 'fo', 'font-weight'), i = at(tp, 'fo', 'font-style'), u = at(tp, 'style', 'text-underline-style'), k = at(tp, 'style', 'text-line-through-style'), pos = at(tp, 'style', 'text-position'), bg = at(tp, 'fo', 'background-color'); if (w) l.b = w === 'bold' || Number(w) >= 600; if (i) l.i = i !== 'normal'; if (u) l.u = u !== 'none'; if (k) l.s = k !== 'none'; if (/^(super|[1-9])/.test(pos)) l.sup = true; if (/^(sub|-)/.test(pos)) l.sub = true; if (bg && bg !== 'transparent' && at(s, 'style', 'family') === 'text') l.hl = true; }
      if (pp) { const a = at(pp, 'fo', 'text-align'); if (a) l.align = { center: 'center', end: 'right', right: 'right', justify: 'justify' }[a] ?? ''; }
      looks.set(`${at(s, 'style', 'family')}/${at(s, 'style', 'name')}`, l);
    }
    for (const s of doc.getElementsByTagNameNS(NS.text, 'list-style')) ordered.set(at(s, 'style', 'name'), s.firstElementChild?.localName === 'list-level-style-number');
  };
  if (z['styles.xml']) read(xml('styles.xml')); read(content);
  const chain = (fam: string, n: string): Look[] => { const out: Look[] = []; for (let l = looks.get(`${fam}/${n}`), k = 0; l && k < 12; l = l.parent ? looks.get(`${fam}/${l.parent}`) : undefined, k++) out.push(l); return out; };
  const get = <K extends keyof Look>(c: Look[], k: K) => c.find((l) => l[k] !== undefined)?.[k];
  const pics = new Map<string, Found>();
  const inline = (el: Element, st: Omit<Run, 't'>, runs: Run[], figs: Block[]) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { runs.push({ ...st, t: (n.nodeValue ?? '').replace(/[ \t\r\n]+/g, ' ') }); continue; }
      if (n.nodeType !== 1) continue;
      const e = n as Element, ln = e.localName;
      if (e.namespaceURI === NS.text) {
        if (ln === 's') runs.push({ ...st, t: ' '.repeat(Math.min(200, Number(at(e, 'text', 'c')) || 1)) }); else if (ln === 'tab') runs.push({ ...st, t: ' ' }); else if (ln === 'line-break') runs.push({ ...st, t: '\u2028' });
        else if (ln === 'span') { const c = chain('text', at(e, 'text', 'style-name')), s = { ...st }; for (const k of ['b', 'i', 'u', 's', 'sup', 'sub', 'hl'] as const) { const v = get(c, k); if (v !== undefined) { if (v) s[k] = true; else delete s[k]; } } inline(e, s, runs, figs); }
        else if (ln === 'a') { const h = at(e, 'xlink', 'href'); inline(e, /^(https?:|mailto:)/i.test(h) ? { ...st, href: h } : st, runs, figs); }
        else if (ln === 'note') { const b = e.getElementsByTagNameNS(NS.text, 'note-body')[0]; if (b) runs.push({ t: '', note: (b.textContent ?? '').replace(/\s+/g, ' ').trim() }); }
        else if (!/^(soft-page-break|bookmark|change|reference|index|toc|alphabetical|user-index)/.test(ln)) inline(e, st, runs, figs);
      } else if (e.namespaceURI === NS.draw) { const im = ln === 'image' ? e : e.getElementsByTagNameNS(NS.draw, 'image')[0], box = e.getElementsByTagNameNS(NS.draw, 'text-box')[0]; const href = im ? at(im, 'xlink', 'href').replace(/^\.\//, '') : ''; if (href && z[href]) { const src = `import:${href}`; pics.set(src, { name: href.split('/').pop()!, data: z[href] }); figs.push({ k: 'img', media: '', src, align: 'center' }); } if (box) figs.push(...body(box)); }
    }
  };
  const clean = (rs: Run[]): Run[] => { const out: Run[] = []; for (const r of rs) { if (!r.t && r.note == null) continue; const l = out[out.length - 1]; if (l && JSON.stringify({ ...l, t: 0 }) === JSON.stringify({ ...r, t: 0 })) l.t += r.t; else out.push({ ...r }); } if (out[0]) out[0].t = out[0].t.trimStart(); const z1 = out[out.length - 1]; if (z1) z1.t = z1.t.trimEnd(); return out.filter((r) => r.t || r.note != null); };
  const body = (root: Element): Block[] => {
    const out: Block[] = [];
    for (const e of root.children) {
      const ln = e.localName;
      if (e.namespaceURI === NS.text && (ln === 'p' || ln === 'h')) {
        const c = chain('paragraph', at(e, 'text', 'style-name')), names = c.map((l) => l.name.toLowerCase()), runs: Run[] = [], figs: Block[] = [], base: Omit<Run, 't'> = {}, title = names.includes('title'), styled = Number(/^heading(?:_20_| )([1-6])$/.exec(names.find((n) => /^heading(_20_| )[1-6]$/.test(n)) ?? '')?.[1] ?? 0), lvl = ln === 'h' ? Number(at(e, 'text', 'outline-level')) || styled || 1 : title ? 1 : styled, quote = names.some((n) => /^(quotations|quote|block ?quot)/.test(n));
        if (!lvl) { if (get(c, 'b')) base.b = true; if (get(c, 'i') && !quote) base.i = true; }
        inline(e, base, runs, figs);
        const rs = clean(runs), t = rs.map((r) => r.t).join(''), align = get(c, 'align') as 'center' | 'right' | 'justify' | undefined;
        out.push(...figs);
        if (!t.trim()) continue;
        if (!lvl && /^[\s*#~•·⁂❦❧☙—–_-]{1,12}$/.test(t) && /[*#~⁂❦❧☙•·]|[—–_-]{3}/.test(t)) { out.push({ k: 'hr' }); continue; }
        const b: Block = lvl ? { k: 'h', level: Math.min(6, lvl), runs: rs } : { k: 'p', runs: rs, ...(align === 'center' || align === 'right' ? { align } : {}) }, last = out[out.length - 1];
        if (quote && !lvl) { if (last?.k === 'quote') last.blocks.push(b); else out.push({ k: 'quote', blocks: [b] }); } else out.push(b);
      } else if (ln === 'list' && e.namespaceURI === NS.text) { const items = [...e.children].filter((x) => x.localName === 'list-item' || x.localName === 'list-header').map(body).filter((x) => x.length); if (items.length && items.every((i) => i.length === 1 && i[0].k === 'h')) out.push(...items.flat()); else if (items.length) out.push({ k: 'list', ordered: ordered.get(at(e, 'text', 'style-name')) ?? false, items }); }
      else if (ln === 'table' && e.namespaceURI === NS.table) { const rows: { head: boolean; cells: Block[][] }[] = [], walk = (p: Element, head: boolean) => { for (const r of p.children) { if (r.localName === 'table-row') rows.push({ head, cells: [...r.children].filter((x) => x.localName === 'table-cell').map(body) }); else if (/^table-(header-)?rows?|table-row-group$/.test(r.localName)) walk(r, head || r.localName === 'table-header-rows'); } }; walk(e, false); if (rows.some((r) => r.cells.some((c) => c.length))) out.push({ k: 'table', rows }); }
      else if (/^(table-of-content|tracked-changes|sequence-decls|variable-decls|forms|alphabetical-index|bibliography|annotation)$/.test(ln)) continue;
      else if (e.namespaceURI === NS.text || e.namespaceURI === NS.office) out.push(...body(e));
      else if (e.namespaceURI === NS.draw) { const figs: Block[] = []; inline({ childNodes: [e] } as unknown as Element, {}, [], figs); out.push(...figs); }
    }
    return out;
  };
  const root = content.getElementsByTagNameNS(NS.office, 'text')[0];
  if (!root) throw new Error('This is an OpenDocument file, but not a text document.');
  const blocks = body(root), t = z['meta.xml'] ? xml('meta.xml').getElementsByTagNameNS(NS.dc, 'title')[0]?.textContent?.trim() ?? '' : '';
  return { blocks, pics, title: t || (blocks[0]?.k === 'h' ? blockText(blocks[0]) : '') };
}
