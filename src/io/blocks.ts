import { esc } from '../model/text.ts';

export interface Run { t: string; b?: boolean; i?: boolean; u?: boolean; s?: boolean; hl?: boolean; code?: boolean; sup?: boolean; sub?: boolean; href?: string; id?: string; /** a footnote; `t` is then empty */ note?: string }
export type Align = 'center' | 'right' | 'justify';
export type Block =
  | { k: 'p'; runs: Run[]; align?: Align } | { k: 'h'; level: number; runs: Run[]; align?: Align }
  | { k: 'quote'; blocks: Block[] } | { k: 'list'; ordered: boolean; /** without bullets, the first words hanging out */ flat?: true; items: Block[][] } | { k: 'table'; rows: { head: boolean; cells: Block[][] }[] }
  | { k: 'img'; media: string; src?: string; align?: string; caption?: string } | { k: 'pre'; text: string } | { k: 'hr' };

const BLOCK = /^(P|H[1-6]|UL|OL|BLOCKQUOTE|TABLE|PRE|HR|DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|FIGURE|FIGCAPTION|DL|DT|DD|BODY|ASIDE|NAV|ADDRESS|CENTER)$/;
const DROP = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|IFRAME|OBJECT|EMBED|HEAD|TITLE|SVG|FORM|INPUT|BUTTON|SELECT|TEXTAREA|LINK|META)$/i;
const ORN = /^[\s*#~•·⁂❦❧☙—–_-]{1,12}$/, HAS = /[*#~⁂❦❧☙•·]|[—–_-]{3}/;
const text = (r: Run[]) => r.map((x) => x.t).join('');
export const blockText = (b: Block): string => (b.k === 'p' || b.k === 'h' ? text(b.runs) : b.k === 'quote' ? b.blocks.map(blockText).join('\n') : b.k === 'list' ? b.items.map((i) => i.map(blockText).join('\n')).join('\n') : b.k === 'table' ? b.rows.map((r) => r.cells.map((c) => c.map(blockText).join(' ')).join('\t')).join('\n') : b.k === 'pre' ? b.text : '');

function tidy(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    let t = r.t.replace(/[ \t\r\n]*\u2028[ \t\r\n]*/g, '\u2028').replace(/[ \t\r\n\f]+/g, ' ');
    const last = out[out.length - 1];
    if ((!last || /[ \u2028]$/.test(last.t)) && t.startsWith(' ')) t = t.slice(1);
    if (!t && r.note == null) continue;
    const { t: _a, ...a } = r, { t: _b, ...b } = last ?? { t: '' };
    if (last && JSON.stringify(a) === JSON.stringify(b)) last.t += t; else out.push({ ...r, t });
  }
  const l = out[out.length - 1];
  if (l && l.note == null) { l.t = l.t.replace(/[ \u2028]+$/, ''); if (!l.t) out.pop(); }
  return out;
}
/** Reads HTML (the editor's, or anybody's) into plain blocks. Anything it does not know is dropped, so it also serves as the sanitiser. */
export function parse(html: string): Block[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  if (/href=["']#/.test(html)) takeNotes(doc.body);
  return readBlocks(doc.body);
}
/** Word, Pandoc and web pages keep footnotes in a list at the end, joined to their marks by links both ways. */
function takeNotes(root: Element) {
  const ids = new Map([...root.querySelectorAll('[id]')].map((e) => [e.id, e])), done = new Set<Element>(), ref = (a: Element) => decodeURIComponent(a.getAttribute('href')!.slice(1));
  for (const a of root.querySelectorAll('a[href^="#"]')) {
    const to = ids.get(ref(a)), mark = a.closest('sup') ?? a, names = [a.id, mark.id, a.querySelector('[id]')?.id].filter(Boolean);
    if (!to || to.contains(a) || !/^\W{0,2}(\d{1,4}|[*†‡§]|[ivxl]{1,6}|[a-z])\W{0,2}$/i.test(a.textContent!.trim())) continue;
    const text = to.cloneNode(true) as Element, back = [...text.querySelectorAll('a[href^="#"]')].filter((x) => names.includes(ref(x)));
    if (!back.length) continue;
    back.forEach((x) => x.remove());
    const s = root.ownerDocument.createElement('sup'); s.dataset.foot = text.textContent!.replace(/\s+/g, ' ').trim(); mark.replaceWith(s); done.add(to);
  }
  for (const e of done) { let p = e.parentElement; e.remove(); while (p && (p as Element) !== root && !p.textContent!.trim() && !p.querySelector('img')) { const up: HTMLElement | null = p.parentElement; p.remove(); p = up; } }
}
function readBlocks(root: Element): Block[] {
  const out: Block[] = [];
  let line: Run[] = [];
  const flush = (el?: Element, h = 0) => {
    const runs = tidy(line); line = [];
    if (!runs.length) return;
    const t = text(runs), al = el ? /text-align:\s*(center|right|justify)/.exec(el.getAttribute('style') ?? '')?.[1] ?? el.getAttribute('align') ?? (el.tagName === 'CENTER' ? 'center' : undefined) : undefined, align = al && /^(center|right|justify)$/.test(al) ? (al as Align) : undefined;
    if (!h && ORN.test(t) && HAS.test(t)) { out.push({ k: 'hr' }); return; }
    out.push({ ...(h ? { k: 'h', level: h } : { k: 'p' }), runs, ...(align ? { align } : {}) } as Block);
  };
  const walk = (n: Node, st: Omit<Run, 't'>) => {
    if (n.nodeType === 3) { if (n.nodeValue) line.push({ ...st, t: n.nodeValue }); return; }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement, tag = el.tagName.toUpperCase();
    if (DROP.test(tag)) return;
    if (tag === 'BR') { line.push({ ...st, t: '\u2028' }); return; }
    if (tag === 'IMG') { flush(); const m = el.dataset.media ?? '', src = el.getAttribute('src') ?? undefined; if (m || src) out.push({ k: 'img', media: m, ...(m ? {} : { src }), align: el.dataset.align ?? 'center', ...(el.getAttribute('alt') && !m ? { caption: el.getAttribute('alt')! } : {}) }); return; }
    if (BLOCK.test(tag)) {
      flush();
      if (tag === 'HR') { out.push({ k: 'hr' }); return; }
      if (tag === 'PRE') { const t = el.textContent ?? ''; if (t.trim()) out.push({ k: 'pre', text: t.replace(/\n$/, '') }); return; }
      if (tag === 'BLOCKQUOTE') { const b = readBlocks(el); if (b.length) out.push({ k: 'quote', blocks: b }); return; }
      if (tag === 'UL' || tag === 'OL') { const items = [...el.children].filter((c) => c.tagName === 'LI').map(readBlocks).filter((x) => x.length); if (items.length) out.push({ k: 'list', ordered: tag === 'OL', items }); return; }
      if (tag === 'TABLE') { const rows = [...el.querySelectorAll('tr')].filter((r) => r.closest('table') === el).map((r) => { const c = [...r.children].filter((x) => /^T[DH]$/.test(x.tagName)); return { head: c.length > 0 && c.every((x) => x.tagName === 'TH'), cells: c.map(readBlocks) }; }).filter((r) => r.cells.length); if (rows.length) out.push({ k: 'table', rows }); return; }
      const h = /^H([1-6])$/.exec(tag);
      for (const c of el.childNodes) walk(c, st);
      flush(el, h ? Number(h[1]) : 0);
      return;
    }
    if (el.dataset.foot != null) { line.push({ t: '', note: el.dataset.foot }); return; }
    const s = { ...st }, css = el.getAttribute('style') ?? '';
    if (/^(B|STRONG)$/.test(tag) || /font-weight:\s*(bold|[6-9]00)/.test(css)) s.b = true;
    if (/^(I|EM|CITE|DFN|VAR)$/.test(tag) || /font-style:\s*(italic|oblique)/.test(css)) s.i = true;
    if (/^(U|INS)$/.test(tag) || /text-decoration[^;]*underline/.test(css)) s.u = true;
    if (/^(S|STRIKE|DEL)$/.test(tag) || /text-decoration[^;]*line-through/.test(css)) s.s = true;
    if (tag === 'MARK') s.hl = true; if (/^(CODE|KBD|TT|SAMP)$/.test(tag)) s.code = true; if (tag === 'SUP') s.sup = true; if (tag === 'SUB') s.sub = true;
    if (tag === 'A') { const h = el.getAttribute('href') ?? ''; if (/^(https?:|mailto:)/i.test(h)) s.href = h; }
    if (el.dataset.type === 'mention' && el.dataset.id) { line.push({ ...s, t: el.dataset.label ?? el.textContent ?? '', id: el.dataset.id }); return; }
    for (const c of el.childNodes) walk(c, s);
  };
  for (const c of root.childNodes) walk(c, {});
  flush();
  return out;
}

/** Renders blocks as HTML. `img` says how a picture is shown; the default is the form the editor keeps. */
export interface HtmlOpts { img?(b: Extract<Block, { k: 'img' }>): string; mention?(r: Run): string; hr?: string; shift?: number; xml?: boolean; note?(text: string): string }
export function runsHtml(runs: Run[], o: HtmlOpts = {}): string {
  return runs.map((r) => {
    if (r.note != null) return o.note ? o.note(r.note) : o.img ? '' : `<sup class="fnote" data-foot="${esc(r.note)}"></sup>`;
    let t = esc(r.t).replace(/\u2028/g, o.xml ? '<br/>' : '<br>');
    if (r.id && o.mention) t = o.mention(r); else if (r.id && !o.img) t = `<span class="ment" data-type="mention" data-id="${esc(r.id)}" data-label="${esc(r.t)}">${t}</span>`;
    if (r.code) t = `<code>${t}</code>`; if (r.sup) t = `<sup>${t}</sup>`; if (r.sub) t = `<sub>${t}</sub>`; if (r.hl) t = `<mark>${t}</mark>`; if (r.s) t = `<s>${t}</s>`; if (r.u) t = `<u>${t}</u>`; if (r.i) t = `<em>${t}</em>`; if (r.b) t = `<strong>${t}</strong>`; if (r.href) t = `<a href="${esc(r.href)}">${t}</a>`;
    return t;
  }).join('');
}
export function toHtml(blocks: Block[], o: HtmlOpts = {}): string {
  const al = (a?: Align) => (a ? ` style="text-align: ${a}"` : '');
  return blocks.map((b): string => {
    switch (b.k) {
      case 'p': return `<p${al(b.align)}>${runsHtml(b.runs, o)}</p>`;
      case 'h': { const l = Math.min(6, b.level + (o.shift ?? 0)); return `<h${l}${al(b.align)}>${runsHtml(b.runs, o)}</h${l}>`; }
      case 'quote': return `<blockquote>${toHtml(b.blocks, o)}</blockquote>`;
      case 'list': { const t = b.ordered ? 'ol' : 'ul'; return `<${t}${b.flat ? ' class="flat"' : ''}>${b.items.map((i) => `<li>${toHtml(i, o)}</li>`).join('')}</${t}>`; }
      case 'table': return `<table><tbody>${b.rows.map((r) => `<tr>${r.cells.map((c) => { const t = r.head ? 'th' : 'td'; return `<${t}>${toHtml(c, o) || (o.img ? '' : '<p></p>')}</${t}>`; }).join('')}</tr>`).join('')}</tbody></table>`;
      case 'img': return o.img ? o.img(b) : b.media ? `<img data-media="${esc(b.media)}" data-align="${esc(b.align ?? 'center')}">` : '';
      case 'pre': return `<pre><code>${esc(b.text)}</code></pre>`;
      case 'hr': return o.hr ?? (o.xml ? '<hr/>' : '<hr>');
    }
  }).join(o.img ? '\n' : '');
}
/** The editor knows three levels of heading; deeper ones become the third. */
export const toEditor = (b: Block[]): string => toHtml(b.map((x) => (x.k === 'h' && x.level > 3 ? { ...x, level: 3 } : x)));
export const mediaIn = (b: Block[]): string[] => b.flatMap((x) => (x.k === 'img' && x.media ? [x.media] : x.k === 'quote' ? mediaIn(x.blocks) : x.k === 'list' ? x.items.flatMap(mediaIn) : x.k === 'table' ? x.rows.flatMap((r) => r.cells.flatMap(mediaIn)) : []));
/** Numbers the footnotes of a stretch of text as they come, and lists them after it. */
export function notesFor(id: string, xml = false) {
  const l: string[] = [], ty = (t: string) => (xml ? ` epub:type="${t}"` : '');
  return {
    note: (t: string) => { const n = l.push(t); return `<sup><a class="fn"${ty('noteref')} id="${id}r${n}" href="#${id}n${n}">${n}</a></sup>`; },
    list: () => (l.length ? `<div class="notes">${l.map((t, i) => { const x = `<a href="#${id}r${i + 1}">${i + 1}</a> ${esc(t)}`; return xml ? `<aside epub:type="footnote" id="${id}n${i + 1}"><p>${x}</p></aside>` : `<p id="${id}n${i + 1}">${x}</p>`; }).join('')}</div>` : ''),
  };
}
export const mapRuns = (b: Block, f: (r: Run) => Run): Block => (b.k === 'p' || b.k === 'h' ? { ...b, runs: b.runs.map(f) } : b.k === 'quote' ? { ...b, blocks: b.blocks.map((x) => mapRuns(x, f)) } : b.k === 'list' ? { ...b, items: b.items.map((i) => i.map((x) => mapRuns(x, f))) } : b.k === 'table' ? { ...b, rows: b.rows.map((r) => ({ ...r, cells: r.cells.map((c) => c.map((x) => mapRuns(x, f))) })) } : b);
export const para = (t: string, x: Partial<Run> = {}): Block => ({ k: 'p', runs: [{ t, ...x }] });

/** `label` is what stood over the title ("Chapter One"); Inkhorn numbers chapters itself, so it is kept apart. */
export interface Piece { title: string; label?: string; part?: boolean; level: number; blocks: Block[] }
export type SplitBy = 'none' | 'h1' | 'h2' | 'chapter';
const NUM = String.raw`(?:\d{1,4}|[ivxlc]+|(?:the\s+)?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen)`;
const LABEL = new RegExp(String.raw`^\s*(?:chapter|part|book|act)\s+${NUM}\s*[.:—–-]?\s*$`, 'i'), PREFIX = new RegExp(String.raw`^\s*((?:chapter|part|book|act)\s+${NUM})\s*(?:[.:—–]|\s-)\s*(\S[\s\S]{0,120})$`, 'i'), BARE = /^\s*(prologue|epilogue|interlude|prelude|foreword|afterword|introduction)\s*(?:[.:—–-]\s*\S.{0,70})?$/i;
const opens = (b: Block | undefined) => !!b && (b.k === 'p' || b.k === 'h') && ((t) => LABEL.test(t) || (t.length < 110 && PREFIX.test(t)) || BARE.test(t))(blockText(b)), label = (b: Block | undefined) => !!b && (b.k === 'p' || b.k === 'h') && LABEL.test(blockText(b));
export function guessSplit(b: Block[]): SplitBy {
  const n = (l: number) => b.filter((x) => x.k === 'h' && x.level === l).length;
  if (n(1) >= 2) return 'h1';
  if (n(2) >= 2) return 'h2';
  return b.filter((x) => x.k === 'p' && opens(x)).length >= 2 ? 'chapter' : 'none';
}
const SMALL = /^(a|an|and|as|at|but|by|for|from|in|into|nor|of|on|or|the|to|with)$/;
/** A TITLE SHOUTED IN CAPITALS, as plain text files have them, is set down as a title. */
const calm = (t: string) => (/\p{Ll}/u.test(t) || !/\p{Lu}{2}/u.test(t) || t.length < 4 ? t : t.toLowerCase().split(' ').map((w, i) => (i && SMALL.test(w) ? w : w.replace(/(^|[-“‘(])(\p{Ll})/gu, (_m, a: string, c: string) => a + c.toUpperCase()))).join(' '));
/** Cuts a long document into titled pieces at its headings. Whatever comes before the first heading is kept as an untitled piece. */
export function split(b: Block[], by: SplitBy): Piece[] {
  if (by === 'none') return [{ title: '', level: 1, blocks: b }];
  const out: Piece[] = [];
  let cur: Piece = { title: '', level: 1, blocks: [] };
  const cut = (x: Block) => (by === 'chapter' ? opens(x) : x.k === 'h' && x.level <= (by === 'h1' ? 1 : 2)), keep = () => { if (cur.title || cur.label || cur.blocks.length) out.push(cur); };
  for (let i = 0; i < b.length; i++) {
    const x = b[i];
    if (!cut(x)) { cur.blocks.push(x); continue; }
    let title = blockText(x).replace(/\s+/g, ' ').trim(), over = '';
    if (label(x)) {
      // "Chapter One" by itself: the title is the next line, if that looks like one
      const n = b[i + 1]; over = title; title = '';
      if (n && !label(n) && (n.k === 'h' || (n.k === 'p' && n.align === 'center' && blockText(n).length < 90))) { title = blockText(n).replace(/\s+/g, ' ').trim(); i++; }
    } else if (label(cur.blocks[cur.blocks.length - 1])) over = blockText(cur.blocks.pop()!).trim();
    else { const m = PREFIX.exec(title); if (m) { over = m[1]; title = m[2]; } }
    keep();
    cur = { title: calm(title), ...(over ? { label: calm(over), part: /^\s*(part|book|act)\b/i.test(over) } : {}), level: x.k === 'h' ? x.level : 1, blocks: [] };
  }
  keep();
  return out;
}
/** Title pages, contents and the like, which are seldom wanted as chapters. */
export function frontMatter(ps: Piece[], title: string): number[] {
  if (ps.length < 3) return [];
  const same = (a: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), w = (p: Piece) => p.blocks.map(blockText).join(' ').split(/\s+/).length;
  return ps.flatMap((p, i) => (!p.label && ((i === 0 && (!p.title || same(title).includes(same(p.title)) || p.blocks.some((b) => same(blockText(b)) === same(title))) && w(p) < 160) || (i < 4 && /^(table of )?contents$|^(title page|copyright|dedication)$/i.test(p.title))) ? [i] : []));
}
/** Scenes within a chapter are divided by a rule or an ornament. */
export function scenes(b: Block[]): Block[][] {
  const out: Block[][] = [[]];
  for (const x of b) if (x.k === 'hr') out.push([]); else out[out.length - 1].push(x);
  return out.filter((x) => x.length);
}
