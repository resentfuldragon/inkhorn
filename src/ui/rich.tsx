import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { mergeAttributes, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Mention from '@tiptap/extension-mention';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import type { SuggestionProps } from '@tiptap/suggestion';
import type { Entry } from '../model/types.ts';
import { addEntry, addPicture, getW, mediaUrl } from '../store/world.ts';
import { toast, useApp } from '../store/app.ts';
import { bridge, IMAGES } from '../store/bridge.ts';
import { fitThe, byName, nameMatcher, plural } from '../model/text.ts';
import { newEntry } from '../model/defaults.ts';
import { Icon } from './icons.tsx';
import { useMenu } from './kit.tsx';
import { Typing } from './typing.ts';
import { clicked, feet, Foot, newFoot, newRemark, NotePop, openFoot, Remark, saveNote, type Noting } from './notes.tsx';
import { PlatePicker } from './platepicker.tsx';

/** A picture from the world's own plates. Only its id is stored, so the text survives being copied to another library. */
const Fig = Node.create({
  name: 'plate', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({
    media: { default: '', parseHTML: (e: HTMLElement) => e.getAttribute('data-media') ?? '', renderHTML: (a: Record<string, string>) => ({ 'data-media': a.media }) },
    align: { default: 'center', parseHTML: (e: HTMLElement) => e.getAttribute('data-align') ?? 'center', renderHTML: (a: Record<string, string>) => ({ 'data-align': a.align }) },
  }),
  parseHTML: () => [{ tag: 'img[data-media]' }],
  renderHTML: ({ HTMLAttributes }) => ['img', mergeAttributes(HTMLAttributes)],
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('div');
    dom.className = 'fig';
    const img = document.createElement('img');
    const show = (a: Record<string, string>) => { const m = getW()?.media[a.media]; img.src = mediaUrl(m); img.alt = m?.caption || m?.name || 'missing picture'; dom.dataset.align = a.align; };
    show(node.attrs);
    dom.append(img);
    return { dom, update: (n) => { if (n.type.name !== 'plate') return false; show(n.attrs); return true; } };
  },
});

type Hit = { id: string; label: string; make?: string };
let pop: ((p: SuggestionProps<Hit> | null) => void) | null = null;
let popKey: ((e: KeyboardEvent) => boolean) | null = null;
const Ment = Mention.extend({ addKeyboardShortcuts: () => ({}) }).configure({
  HTMLAttributes: { class: 'ment' },
  renderText: ({ node }) => String(node.attrs.label ?? ''),
  renderHTML: ({ options, node }) => ['span', mergeAttributes(options.HTMLAttributes, { 'data-type': 'mention', 'data-id': node.attrs.id, 'data-label': node.attrs.label }), String(node.attrs.label ?? '')],
  suggestion: {
    allowSpaces: true, allowedPrefixes: null,
    items: ({ query }): Hit[] => {
      const q = query.toLowerCase().trim();
      if (query.length > 40) return [];
      const hits = Object.values(getW().entries).flatMap((e) => [e.name, ...e.aliases].filter((n) => n && n.toLowerCase().includes(q)).slice(0, 1).map((n) => ({ id: e.id, label: n, name: n })))
        .sort((a, b) => Number(b.label.toLowerCase().startsWith(q)) - Number(a.label.toLowerCase().startsWith(q)) || byName(a, b)).slice(0, 8);
      return q.length > 1 && !hits.some((h) => h.label.toLowerCase() === q) && q.split(' ').length < 5 ? [...hits, { id: '', label: query.trim(), make: 'character' }] : hits;
    },
    command: ({ editor, range, props }) => {
      const p = props as unknown as Hit;
      const id = p.id || addEntry(newEntry(p.make ?? 'character', p.label));
      const at = editor.state.doc.resolve(range.from), before = at.parent.textBetween(0, at.parentOffset, ' ', (n) => String(n.attrs.label ?? ' '));
      editor.chain().focus().insertContentAt(range, [{ type: 'mention', attrs: { id, label: fitThe(p.label, before) } }]).run();
    },
    render: () => ({
      onStart: (p) => pop?.(p as unknown as SuggestionProps<Hit>), onUpdate: (p) => pop?.(p as unknown as SuggestionProps<Hit>), onExit: () => pop?.(null),
      onKeyDown: ({ event }) => popKey?.(event) ?? false,
    }),
  },
});
/** The list that opens under an @. One instance lives at the top of the app. */
export function MentionPop() {
  const [p, set] = useState<SuggestionProps<Hit> | null>(null);
  const [at, setAt] = useState(0);
  useEffect(() => { pop = (x) => { set(x); setAt(0); }; return () => { pop = null; }; }, []);
  popKey = (e) => {
    if (!p?.items.length) return false;
    if (e.key === 'ArrowDown') { setAt((a) => (a + 1) % p.items.length); return true; }
    if (e.key === 'ArrowUp') { setAt((a) => (a + p.items.length - 1) % p.items.length); return true; }
    if (e.key === 'Enter' || e.key === 'Tab') { p.command(p.items[at]); return true; }
    if (e.key === 'Escape') { set(null); return true; }
    return false;
  };
  const r = p?.clientRect?.();
  if (!p || !r || !p.items.length) return null;
  const kinds = getW().kinds, entries = getW().entries;
  return createPortal(<div className="menu" style={{ left: Math.min(r.left, innerWidth - 300), top: r.bottom + 300 > innerHeight ? undefined : r.bottom + 5, bottom: r.bottom + 300 > innerHeight ? innerHeight - r.top + 5 : undefined, width: 280 }}>
    {p.items.map((h, i) => <button key={h.id || 'new'} className={i === at ? 'at' : ''} onMouseDown={(e) => { e.preventDefault(); p.command(h); }}>{h.id ? <><span className="grow clip">{h.label}</span><span className="hint">{kinds[entries[h.id]?.kind]?.name.toLowerCase()}</span></> : <span>Add “{h.label}” <span className="hint">as a new character</span></span>}</button>)}
  </div>, document.body);
}

/** Turns every plain mention of a known name into a link. Returns how many it made. */
function linkNames(ed: Editor, self?: string): number {
  const m = nameMatcher(Object.values(getW().entries).filter((e: Entry) => e.id !== self));
  if (!m.re) return 0;
  const found: { from: number; to: number; id: string; label: string }[] = [];
  ed.state.doc.descendants((n, pos) => {
    if (n.isText && n.text) for (const h of n.text.matchAll(m.re!)) { const e = m.find(h[1]); if (e) found.push({ from: pos + h.index, to: pos + h.index + h[1].length, id: e.id, label: h[1] }); }
  });
  if (!found.length) return 0;
  const tr = ed.state.tr;
  for (const f of found.reverse()) tr.replaceWith(f.from, f.to, ed.schema.nodes.mention.create({ id: f.id, label: f.label }));
  ed.view.dispatch(tr);
  return found.length;
}

export interface RichProps { value: string; onChange(html: string): void; docKey: string; place?: string; short?: boolean; caps?: boolean; self?: string; onEditor?(e: Editor | null): void; typewriter?: boolean; bar?: boolean }
export function Rich({ value, onChange, docKey, place = 'Write here. Type @ to link a name.', short, caps, self, onEditor, typewriter, bar = true }: RichProps) {
  const last = useRef(value), cb = useRef(onChange), key = useRef(docKey), tw = useRef(typewriter);
  tw.current = typewriter;
  const spelling = useApp((s) => s.settings.spelling);
  const [show, menu] = useMenu();
  const [plates, setPlates] = useState(false), [note, setNote] = useState<Noting | null>(null);
  const pics = async (ed: Editor, files: { name: string; data: Blob | Uint8Array }[]) => {
    for (const f of files) try { const m = await addPicture(f.name, f.data); ed.chain().focus().insertContent({ type: 'plate', attrs: { media: m.id } }).run(); } catch (e) { toast((e as Error).message, { bad: true }); }
  };
  const edRef = useRef<Editor | null>(null);
  const ed = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, protocols: ['https'], HTMLAttributes: { rel: 'noopener', target: '_blank' } } }),
      Placeholder.configure({ placeholder: place }), TextAlign.configure({ types: ['heading', 'paragraph'] }), Highlight, TableKit.configure({ table: { resizable: false } }), Ment, Fig, Foot, Remark, Typing,
    ],
    content: value, shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { spellcheck: String(spelling) },
      handleClick: (_v, _p, e) => { const n = edRef.current && clicked(edRef.current, e.target as Element); if (n) setNote(n); return !!n; },
      handlePaste: (_v, e) => { const f = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith('image/')); if (!f.length || e.clipboardData?.getData('text/plain')) return false; void pics(edRef.current!, f.map((x) => ({ name: x.name || 'pasted.png', data: x }))); return true; },
      handleDrop: (_v, e) => { const f = [...((e as DragEvent).dataTransfer?.files ?? [])].filter((x) => x.type.startsWith('image/')); if (!f.length) return false; e.preventDefault(); e.stopPropagation(); void pics(edRef.current!, f.map((x) => ({ name: x.name, data: x }))); return true; },
      handleKeyDown: (v, e) => { if (tw.current && e.key.length === 1) requestAnimationFrame(() => { const c = v.coordsAtPos(v.state.selection.head); const s = v.dom.closest('.scroll'); if (s) s.scrollTop += c.top - s.getBoundingClientRect().top - s.clientHeight * .45; }); return false; },
    },
    onUpdate: ({ editor }) => { const h = editor.isEmpty ? '' : editor.getHTML(); last.current = h; cb.current(h); },
  });
  edRef.current = ed;
  // another document, or the same one changed from outside (undo, rename everywhere)
  useEffect(() => {
    cb.current = onChange;
    if (!ed || (key.current === docKey && value === last.current)) return;
    const fresh = key.current !== docKey;
    key.current = docKey; last.current = value;
    ed.commands.setContent(value, { emitUpdate: false });
    if (fresh) ed.commands.setTextSelection(0);
  });
  useEffect(() => { onEditor?.(ed); return () => onEditor?.(null); }, [ed]);
  const below = useMemo(() => feet(ed), [ed?.state.doc]);
  if (!ed) return null;
  const B = ({ t, on, run, children }: { t: string; on?: boolean; run(): void; children: React.ReactNode }) => <button type="button" title={t} aria-label={t} aria-pressed={on} className={on ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={run}>{children}</button>;
  const c = () => ed.chain().focus();
  return (
    <div className={`rich${short ? ' short' : ''}${caps ? ' capped' : ''}`}>
      {bar && <div className="bar">
        <B t="Bold (Ctrl+B)" on={ed.isActive('bold')} run={() => c().toggleBold().run()}><b>B</b></B>
        <B t="Italic (Ctrl+I)" on={ed.isActive('italic')} run={() => c().toggleItalic().run()}><i>I</i></B>
        {!short && <B t="Underline (Ctrl+U)" on={ed.isActive('underline')} run={() => c().toggleUnderline().run()}><u>U</u></B>}
        <B t="Mark this passage" on={ed.isActive('highlight')} run={() => c().toggleHighlight().run()}><mark style={{ background: 'var(--mark)', color: 'inherit', padding: '0 3px' }}>a</mark></B>
        <span className="gap" />
        {([1, 2, 3] as const).slice(short ? 1 : 0).map((l) => <B key={l} t={`Heading ${l}`} on={ed.isActive('heading', { level: l })} run={() => c().toggleHeading({ level: l }).run()}><span style={{ fontFamily: 'var(--head)', fontSize: 21 - l * 2.500 }}>H{l}</span></B>)}
        <B t="Quotation" on={ed.isActive('blockquote')} run={() => c().toggleBlockquote().run()}>“ ”</B>
        <B t="List" on={ed.isActive('bulletList')} run={() => c().toggleBulletList().run()}>¶</B>
        <B t="Numbered list" on={ed.isActive('orderedList')} run={() => c().toggleOrderedList().run()}>1.</B>
        <B t="Break, with an ornament" run={() => c().setHorizontalRule().run()}>⁂</B>
        <span className="gap" />
        {!short && <><B t="Footnote" run={() => setNote(newFoot(ed))}>a<sup style={{ color: 'var(--rubric)' }}>1</sup></B><B t="Remark in the margin" on={ed.isActive('remark')} run={() => { const n = newRemark(ed); if (n) setNote(n); else toast('Choose the words the remark is about.'); }}>☞</B></>}
        <B t="Insert a picture" run={() => setPlates(true)}><span style={{ display: 'inline-block', width: 18, verticalAlign: -4 }}><Icon n="photo" /></span></B>
        <button type="button" title="More" aria-label="More" onMouseDown={(e) => e.preventDefault()} onClick={(e) => show(e, [
          { label: 'Link the names I know', note: 'whole text', run: () => { const n = linkNames(ed, self); toast(n ? `Linked ${plural(n, 'name')}.` : 'No unlinked names from the codex were found.'); } },
          { label: 'Insert a table', sep: true, run: () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
          ...(ed.isActive('table') ? [{ label: 'Add a row', run: () => { c().addRowAfter().run(); } }, { label: 'Add a column', run: () => { c().addColumnAfter().run(); } }, { label: 'Remove row', run: () => { c().deleteRow().run(); } }, { label: 'Remove column', run: () => { c().deleteColumn().run(); } }, { label: 'Remove table', bad: true, run: () => { c().deleteTable().run(); } }] : []),
          ...(ed.isActive('plate') ? (['left', 'center', 'right'] as const).map((a) => ({ label: `Set picture ${a}`, run: () => { c().updateAttributes('plate', { align: a }).run(); } })) : []),
          { label: 'Align left', sep: true, run: () => c().unsetTextAlign().run() }, { label: 'Centre', run: () => c().setTextAlign('center').run() }, { label: 'Align right', run: () => c().setTextAlign('right').run() },
          { label: 'Clear formatting', sep: true, run: () => c().clearNodes().unsetAllMarks().run() },
        ])}><span style={{ display: 'inline-block', width: 18, verticalAlign: -4 }}><Icon n="dots" /></span></button>
      </div>}
      <EditorContent editor={ed} />
      {below.length > 0 && <ol className="fnotes" aria-label="Footnotes">{below.map((f, i) => <li key={i}><button onClick={() => setNote(openFoot(ed, i))}>{f.text || '…'}</button></li>)}</ol>}
      {note && <NotePop key={`${note.k}${note.from}`} n={note} onDone={(t) => { setNote(null); saveNote(ed, note, t); }} />}
      {menu}
      {plates && <PlatePicker onClose={() => setPlates(false)} onPick={(m) => { setPlates(false); c().insertContent({ type: 'plate', attrs: { media: m } }).run(); }} onFile={async () => { setPlates(false); void pics(ed, await bridge.openFiles([IMAGES], true)); }} />}
    </div>
  );
}
