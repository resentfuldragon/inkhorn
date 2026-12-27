import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { blockText, frontMatter, guessSplit, parse, scenes, split, toEditor, type Block } from '../src/io/blocks.ts';
import { bookDoc, BOOK_OPTS, entryDoc, guideDoc, type Doc } from '../src/io/docs.ts';
import { docx } from '../src/io/docx.ts';
import { odt, readOdt } from '../src/io/odt.ts';
import { epub } from '../src/io/epub.ts';
import { markdown, plainText } from '../src/io/plain.ts';
import { decode, load, readMarkdown, readText } from '../src/io/read.ts';
import { rebuild, toLines, type Glyphs } from '../src/io/pdfread.ts';
import { newEntry, newNode, newWorld } from '../src/model/defaults.ts';
import { renameIn } from '../src/model/rename.ts';
import { remarksIn } from '../src/ui/notes.tsx';
import type { Pics } from '../src/io/pics.ts';

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const pics: Pics = new Map([['pic1', { data: PNG, type: 'image/png', ext: 'png', w: 40, h: 30, name: 'A tower' }]]);
const BODY = '<p>The sea &amp; the <strong>bold</strong> and <em>slanted</em> words, “quoted”.<br>Second line.</p><p style="text-align: center">Middle</p><h2>A heading</h2><blockquote><p>Somebody said it.</p></blockquote><ul><li><p>one</p></li><li><p>two</p><ul><li><p>deeper</p></li></ul></li></ul><ol><li><p>first</p></li></ol><hr><table><tbody><tr><th><p>Name</p></th><th><p>Age</p></th></tr><tr><td><p>Maud</p></td><td><p>29</p></td></tr></tbody></table><p><img data-media="pic1" data-align="center"></p><p>Last.</p>';
const doc: Doc = { title: 'The <Test> & Tide', subtitle: 'a novel', author: 'A. N. Author', dedication: 'For you', epigraph: 'Two\nlines', kind: 'book', sections: [{ level: 1, title: 'The Chain', label: 'Chapter One', page: true, blocks: parse(BODY) }, { level: 1, title: 'Second', label: 'Chapter Two', page: true, blocks: parse('<p>Fin.</p>') }] };
const kinds = (b: Block[]) => b.map((x) => x.k).join(' ');
const O = { look: 'book', page: 'a4' } as const;

describe('blocks', () => {
  it('reads the editor and writes it back unchanged', () => { const b = parse(BODY); expect(kinds(b)).toBe('p p h quote list list hr table img p'); expect(kinds(parse(toEditor(b)))).toBe(kinds(b)); expect(toEditor(parse(toEditor(b)))).toBe(toEditor(b)); });
  it('lets nothing live through', () => {
    const h = toEditor(parse('<p onclick="x()">Hi<script>bad()</script><img src=x onerror=bad()><a href="javascript:bad()">link</a><iframe src="//evil"></iframe><svg onload=bad()></svg></p><style>*{}</style><form><input value=1></form>'));
    expect(h).not.toMatch(/script|onerror|onclick|iframe|svg|style|form|javascript/i); expect(h).toContain('Hi'); expect(h).toContain('link');
  });
  it('keeps a link to a codex page', () => { const m = '<p><span class="ment" data-type="mention" data-id="abc" data-label="Maud">Maud</span> sat.</p>'; expect(toEditor(parse(m))).toContain('data-id="abc"'); });
  it('divides by heading, by the word “chapter”, and by ornament', () => {
    const b = parse('<h1>One</h1><p>a</p><p>* * *</p><p>b</p><h1>Two</h1><p>c</p>'); expect(guessSplit(b)).toBe('h1'); expect(split(b, 'h1').map((p) => p.title)).toEqual(['One', 'Two']); expect(scenes(split(b, 'h1')[0].blocks)).toHaveLength(2);
    const c = parse('<p>Chapter One</p><p>a</p><p>CHAPTER 2: The Door</p><p>b</p>'); expect(guessSplit(c)).toBe('chapter'); expect(split(c, 'chapter')).toHaveLength(2);
    expect(guessSplit(parse('<p>Part of him wanted to go.</p><p>Chapter and verse, he said.</p><p>Book it.</p>'))).toBe('none');
  });
  it('keeps the number over a chapter apart from its title, and knows a part when it sees one', () => {
    const b = parse('<h1>My Book</h1><p>by me</p><p>Part One</p><h1>Low Water</h1><p>Chapter One</p><h1>The Chain</h1><p>a</p><h1>Chapter 2: The Door</h1><p>b</p><h1>CHAPTER THREE. THE END OF IT</h1><p>c</p><h1>Chapter Four</h1><p>d</p>'), p = split(b, 'h1');
    expect(p.map((x) => [x.label ?? '', x.title, !!x.part])).toEqual([['', 'My Book', false], ['Part One', 'Low Water', true], ['Chapter One', 'The Chain', false], ['Chapter 2', 'The Door', false], ['Chapter Three', 'The End of It', false], ['Chapter Four', '', false]]);
    expect(p.map((x) => x.blocks.length)).toEqual([1, 0, 1, 1, 1, 1]); expect(frontMatter(p, 'My Book')).toEqual([0]);
  });
});
describe('OpenDocument', () => {
  const z = odt(doc, pics, O), files = unzipSync(z);
  it('is laid out as the format demands', () => { expect(strFromU8(z.slice(30, 38))).toBe('mimetype'); expect(z[8] | (z[9] << 8)).toBe(0); expect(strFromU8(files.mimetype)).toBe('application/vnd.oasis.opendocument.text'); for (const f of ['content.xml', 'styles.xml', 'meta.xml', 'META-INF/manifest.xml']) expect(new DOMParser().parseFromString(strFromU8(files[f]), 'application/xml').querySelector('parsererror')).toBeNull(); expect(files['Pictures/0001.png']).toEqual(PNG); const st = strFromU8(files['styles.xml']), own = strFromU8(files['content.xml']); for (const m of (st + own).matchAll(/(?:parent-style-name|text:style-name)="([^"]+)"/g)) expect(st + own, m[1]).toContain(`style:name="${m[1]}"`); });
  it('comes back as it went out', () => {
    const r = readOdt(z), t = r.blocks.map(blockText).join('\n'); expect(r.title).toBe('The <Test> & Tide'); expect(t).toContain('The sea & the bold and slanted words, “quoted”.'); expect(t).toContain('deeper');
    const p = r.blocks.find((b) => b.k === 'p' && blockText(b).startsWith('The sea')) as Extract<Block, { k: 'p' }>; expect(p.runs.find((x) => x.t === 'bold')?.b).toBe(true); expect(p.runs.find((x) => x.t === 'slanted')?.i).toBe(true); expect(p.runs.some((x) => x.t.includes('\u2028'))).toBe(true);
    for (const k of ['h', 'quote', 'list', 'hr', 'table', 'img']) expect(r.blocks.some((b) => b.k === k), k).toBe(true); expect(r.pics.size).toBe(1); expect(r.blocks.filter((b) => b.k === 'list').map((b) => b.k === 'list' && b.ordered)).toEqual([false, true]);
  });
  it('says so plainly when a file is no good', () => { expect(() => readOdt(new Uint8Array([1, 2, 3]))).toThrow(/OpenDocument/); });
});
describe('Word', () => {
  it.each(['book', 'manuscript'] as const)('comes back as it went out (%s)', async (look) => {
    const l = await load('x.docx', await docx(doc, pics, { look, page: 'a4' })), t = l.blocks.map(blockText).join('\n'); expect(t).toContain('The sea & the bold and slanted words'); expect(t).toContain('deeper'); expect(t).toContain('Maud');
    const p = l.blocks.find((b) => b.k === 'p' && blockText(b).startsWith('The sea')) as Extract<Block, { k: 'p' }>; expect(p.runs.find((x) => x.t.includes('bold'))?.b).toBe(true); expect(l.blocks.some((b) => b.k === 'table')).toBe(true); expect(l.pics.size).toBe(1); expect(guessSplit(l.blocks)).not.toBe('none');
  });
  it('refuses what is not a document', async () => { await expect(load('x.docx', new Uint8Array([80, 75, 3, 4]))).rejects.toThrow(/could not be read/); await expect(load('x.xyz', new Uint8Array())).rejects.toThrow(/can’t read/); });
});
describe('other forms', () => {
  it('makes an EPUB whose every page is well-formed', () => {
    const z = epub(doc, pics), f = unzipSync(z); expect(strFromU8(f.mimetype)).toBe('application/epub+zip'); expect(strFromU8(z.slice(30, 38))).toBe('mimetype');
    const names = Object.keys(f); for (const n of names.filter((x) => /\.(xhtml|opf|ncx|xml)$/.test(x))) expect(new DOMParser().parseFromString(strFromU8(f[n]), 'application/xml').querySelector('parsererror'), n).toBeNull();
    const opf = names.find((n) => n.endsWith('.opf'))!, dir = opf.replace(/[^/]+$/, ''); for (const m of strFromU8(f[opf]).matchAll(/href="([^"]+)"/g)) expect(names).toContain(dir + m[1]);
  });
  it('writes Markdown that reads back', () => { const m = markdown(doc, pics, 'pictures'); expect(m).toMatch(/\*\*bold\*\*/); expect(m).toMatch(/!\[.*\]\(pictures\/.+\.png\)/); const t = readMarkdown(m).blocks.map(blockText).join('\n'); expect(t).toContain('slanted'); expect(t).toContain('The Chain'); });
  it('writes plain text', () => { const t = plainText(doc); expect(t).toContain('The sea & the bold and slanted words'); expect(t).not.toMatch(/<(p|em|strong)>/); });
  it('reads text whichever way it was wrapped', () => { expect(readText('One line that is a paragraph.\nAnother.\n').map(blockText)).toEqual(['One line that is a paragraph.', 'Another.']); const w = 'It was the kind of morning that makes a promise and then\nforgets who it was that it promised, and nobody minded.\n\nThen the second paragraph began in very much the same way,\nand went on until it stopped.\n'; expect(readText(w)).toHaveLength(2); expect(decode(new Uint8Array([0x93, 0x48, 0x69, 0x94]))).toBe('“Hi”'); expect(decode(new Uint8Array([0xff, 0xfe, 0x48, 0]))).toContain('H'); });
  it('reads front matter and wiki links', () => { const m = readMarkdown('---\ntitle: "Tide"\n---\n# A\n\nSee [[Maud Orrey|Maud]] and ==this==.'); expect(m.title).toBe('Tide'); expect(m.blocks.map(blockText).join(' ')).toBe('A See Maud and this.'); });
});
describe('footnotes', () => {
  const note = 'See <em> & “the Bank”, p. 4.', enc = 'See &lt;em&gt; &amp; “the Bank”, p. 4.', src = `<p>The sea<sup class="fnote" data-foot="${enc}"></sup> had <span class="remark" data-remark="CHECK THIS">gone</span>.</p><p>Twice<sup class="fnote" data-foot="Or once."></sup></p>`;
  const d: Doc = { ...doc, sections: [{ level: 1, title: 'A', blocks: parse(src) }, { level: 1, title: 'B', blocks: parse('<h2>Again</h2><p>No notes, then<sup data-foot="Third."></sup> one.</p>') }] };
  const found = (b: Block[]) => b.flatMap((x) => (x.k === 'p' || x.k === 'h' ? x.runs.flatMap((r) => (r.note == null ? [] : [r.note])) : []));
  it('are kept by the editor, and remarks are not exported', () => { const b = parse(src); expect(found(b)).toEqual([note, 'Or once.']); expect(blockText(b[0])).toBe('The sea had gone.'); expect(toEditor(b)).toContain('data-foot="Or once."'); expect(toEditor(b)).not.toContain('CHECK'); });
  for (const [ext, make] of [['docx', () => docx(d, pics, O)], ['odt', async () => odt(d, pics, O)], ['md', async () => new TextEncoder().encode(markdown(d, pics, 'p'))]] as const)
    it(`come back from ${ext}`, async () => { const l = await load(`x.${ext}`, await make()), t = l.blocks.map(blockText).join('\n'); expect(found(l.blocks)).toEqual([note, 'Or once.', 'Third.']); expect(t).toContain('The sea had gone.'); expect(t).toContain('then one.'); expect(t).not.toMatch(/the Bank|CHECK|\[1\]|↑/); });
  it('are listed after plain text', () => { const t = plainText(d); expect(t).toContain('The sea[1] had gone.'); expect(t).toContain(`NOTES\n\n[1] ${note}\n[2] Or once.\n[3] Third.`); expect(t).not.toContain('CHECK'); });
  it('are joined to their marks in an e-book', () => { const f = unzipSync(epub(d, pics)), n = Object.keys(f).filter((x) => /s\d\.xhtml$/.test(x)); expect(n).toHaveLength(2); for (const x of n) { const h = new DOMParser().parseFromString(strFromU8(f[x]), 'application/xml'); expect(h.querySelector('parsererror')).toBeNull(); const refs = [...h.querySelectorAll('a.fn')]; expect(refs.length).toBeGreaterThan(0); for (const a of refs) expect(h.querySelector(`aside[id="${a.getAttribute('href')!.slice(1)}"]`)).not.toBeNull(); } });
  it('are found in what Pandoc and Word pages write', () => {
    const b = parse('<p>Text<a href="#fn1" class="footnote-ref" id="fnref1"><sup>1</sup></a> and <a href="#top">1</a>.</p><h2 id="top">Top</h2><section class="footnotes"><hr><ol><li id="fn1"><p>A note.<a href="#fnref1" class="footnote-back">↩︎</a></p></li></ol></section>');
    expect(found(b)).toEqual(['A note.']); expect(b.map(blockText)).toEqual(['Text and 1.', 'Top']);
  });
  it('follow a change of name', () => { const [h, n] = renameIn('<p>He<sup class="fnote" data-foot="The Black Mill &amp; its &quot;ghost&quot;."></sup> went to the Black Mill.</p>', 'The Black Mill', 'The Red Mill', 'x'); expect(n).toBe(2); expect(h).toContain('data-foot="The Red Mill &amp; its &quot;ghost&quot;."'); expect(h).toContain('went to the Red Mill.'); });
  it('list remarks with the words they are on', () => { expect(remarksIn('<p>a <span data-remark="who?">the </span><span data-remark="who?"><b>tall</b> one</span> b <span data-remark="who?">again</span></p>')).toEqual([{ on: 'the tall one', note: 'who?' }, { on: 'again', note: 'who?' }]); });
});
describe('PDF', () => {
  const G = (s: string, x: number, y: number, size = 11, i = false, b = false): Glyphs => ({ s, x, y, w: s.length * size * .45, size, i, b });
  const line = (s: string, y: number, x = 72) => G(s, x, y);
  it('works paragraphs out of lines', () => {
    const page = (n: number, extra: Glyphs[]) => ({ h: 792, lines: toLines([G('THE TIDE', 270, 750, 9), ...extra, G(String(n), 300, 40, 9)], n) });
    const full = 'word '.repeat(18).trim();
    const b = rebuild([page(1, [G('Chapter One', 230, 690, 20), line(full, 640), line(`${full} and hyphen-`, 626), line('ated words end here.', 612), line(full, 598, 90), line('The end of it.', 584), G('* * *', 290, 560), line(`${full} which runs`, 540)]), page(2, [line('over the page and stops.', 700)]), page(3, [line(full, 700)]), page(4, [line(full, 700)])]);
    const t = b.map(blockText); expect(b[0]).toMatchObject({ k: 'h', level: 1 }); expect(t[0]).toBe('Chapter One'); expect(t[1]).toMatch(/and hyphenated words end here\.$/); expect(t[2]).toMatch(/The end of it\.$/); expect(b[3].k).toBe('hr'); expect(t[4]).toMatch(/which runs over the page and stops\.$/); expect(t.join(' ')).not.toContain('THE TIDE');
  });
});
describe('a page with a large initial', () => {
  it('gives the initial back to its line, though it was drawn first', () => {
    const l = toLines([{ s: 'T', x: 58, y: 446, w: 25, size: 37, i: false, b: false }, { s: 'The Chain', x: 171, y: 502, w: 99, size: 22, i: false, b: false }, { s: 'he sea had been gone for six hours and', x: 86, y: 463, w: 293, size: 11, i: false, b: false }, { s: 'nobody had said so.', x: 86, y: 448, w: 100, size: 11, i: false, b: false }], 1);
    expect(l.map((x) => x.text)).toEqual(['The Chain', 'The sea had been gone for six hours and', 'nobody had said so.']); expect(l[1].x).toBe(58); expect(l[2].x).toBe(58);
  });
});
describe('what goes in', () => {
  it('leaves secrets, notes and skipped scenes out unless asked', () => {
    const w = newWorld('T'), b = Object.keys(w.books)[0]; w.nodes = {}; const c = newNode(b, null, 'chapter', 'C', 0, { body: '<p>text</p>', notes: 'PRIVATE', synopsis: 'BRIEF' }), s = newNode(b, null, 'chapter', 'D', 1, { body: '<p>SKIPPED</p>', skip: true }); w.nodes[c.id] = c; w.nodes[s.id] = s;
    const e = newEntry('character', 'Maud', { body: '<p>open</p>', secret: '<p>HIDDEN</p>' }), f = newEntry('character', 'Nan'); w.entries[e.id] = e; w.entries[f.id] = f; w.relations.r = { id: 'r', a: e.id, b: f.id, label: 'SPY', back: 'spied', tone: 'foe', note: '', secret: true };
    expect(plainText(bookDoc(w, b, BOOK_OPTS))).not.toMatch(/PRIVATE|BRIEF|SKIPPED/); expect(plainText(bookDoc(w, b, { ...BOOK_OPTS, notes: true, synopsis: true }))).toMatch(/BRIEF[\s\S]*PRIVATE|PRIVATE[\s\S]*BRIEF/);
    const g = { kinds: ['character'], secrets: false, pictures: true, relations: true, timeline: true, maps: true, stats: true, tongues: true, tags: '' }; expect(plainText(guideDoc(w, g))).not.toMatch(/HIDDEN|SPY/); expect(plainText(guideDoc(w, { ...g, secrets: true }))).toMatch(/HIDDEN/); expect(plainText(entryDoc(w, e.id, g))).toContain('open');
  });
});

describe('characters no document may hold', () => {
  it('leaves them out of Word, OpenDocument and EPUB files, which would not open with them in', async () => {
    const w = newWorld('A\u0001B'), b = Object.values(w.books)[0]; b.title = 'T\u000bx'; w.nodes = {};
    const n = newNode(b.id, null, 'chapter', 'One\u0002', 0, { body: '<p>a\u000bb \ud800 \uffff 🙂 end</p>', words: 3 }); w.nodes[n.id] = n; const d = bookDoc(w, b.id, BOOK_OPTS), none = new Map() as never, O = { look: 'book', page: 'a4' } as const;
    for (const [k, u] of [['docx', await docx(d, none, O)], ['odt', odt(d, none, O)], ['epub', epub(d, none)]] as const) { let all = ''; for (const [f, x] of Object.entries(unzipSync(u))) if (/\.(xml|xhtml|html|opf|ncx|rels)$/.test(f)) { const s = strFromU8(x); all += s; expect(new DOMParser().parseFromString(s, 'application/xml').querySelector('parsererror')?.textContent, `${k} ${f}`).toBeUndefined(); expect(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd-\uffff]/.test(s), `${k} ${f}`).toBe(false); } expect(all).toContain('🙂 end'); }
  });
});
