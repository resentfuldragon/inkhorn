import { useState } from 'react';
import { createPortal } from 'react-dom';
import { getMarkRange, Mark, mergeAttributes, Node, type Editor } from '@tiptap/core';
import { Btn, Lnk, Pop } from './kit.tsx';

/** A footnote. Its number is counted by the page; only the words are kept. */
export const Foot = Node.create({
  name: 'foot', group: 'inline', inline: true, atom: true,
  addAttributes: () => ({ text: { default: '', parseHTML: (e: HTMLElement) => e.getAttribute('data-foot') ?? '', renderHTML: (a: Record<string, string>) => ({ 'data-foot': a.text }) } }),
  parseHTML: () => [{ tag: 'sup[data-foot]' }],
  renderHTML: ({ HTMLAttributes }) => ['sup', mergeAttributes({ class: 'fnote' }, HTMLAttributes)],
  renderText: () => '',
});
/** A remark on some words, for the writer or an editor. It is never exported. */
export const Remark = Mark.create({
  name: 'remark', inclusive: false, excludes: 'remark',
  addAttributes: () => ({ note: { default: '', parseHTML: (e: HTMLElement) => e.getAttribute('data-remark') ?? '', renderHTML: (a: Record<string, string>) => ({ 'data-remark': a.note }) } }),
  parseHTML: () => [{ tag: 'span[data-remark]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes({ class: 'remark' }, HTMLAttributes), 0],
});

export interface Noting { k: 'foot' | 'remark'; from: number; to: number; text: string; x: number; y: number }
const spot = (ed: Editor, pos: number) => { const c = ed.view.coordsAtPos(Math.min(pos, ed.state.doc.content.size)); return { x: c.left - 20, y: c.bottom + 8 }; };
export const feet = (ed: Editor | null): { at: number; text: string }[] => { const l: { at: number; text: string }[] = []; ed?.state.doc.descendants((n, at) => { if (n.type.name === 'foot') l.push({ at, text: String(n.attrs.text) }); }); return l; };
export const openFoot = (ed: Editor, i: number): Noting | null => { const f = feet(ed)[i]; return f ? { k: 'foot', from: f.at, to: f.at + 1, text: f.text, ...spot(ed, f.at) } : null; };
/** What was clicked on, if it carries a note. */
export function clicked(ed: Editor, el: Element | null): Noting | null {
  const t = el?.closest('.fnote, .remark'); if (!t || !ed.view.dom.contains(t)) return null;
  if (t.matches('.fnote')) return openFoot(ed, [...ed.view.dom.querySelectorAll('.fnote')].indexOf(t));
  const at = ed.view.posAtDOM(t, 0), r = getMarkRange(ed.state.doc.resolve(Math.min(at + 1, ed.state.doc.content.size)), ed.schema.marks.remark) ?? getMarkRange(ed.state.doc.resolve(at), ed.schema.marks.remark);
  return r ? { k: 'remark', ...r, text: t.getAttribute('data-remark') ?? '', ...spot(ed, r.from) } : null;
}
/** Set after the word or its full stop, not after the space that follows. */
export function newFoot(ed: Editor): Noting { const to = ed.state.selection.$to, gap = /\s*$/.exec(to.parent.textBetween(0, to.parentOffset, undefined, '\ufffc'))![0].length, at = gap < to.parentOffset ? to.pos - gap : to.pos; ed.chain().focus().setTextSelection(at).insertContent({ type: 'foot', attrs: { text: '' } }).run(); return { k: 'foot', from: at, to: at + 1, text: '', ...spot(ed, at) }; }
/** On the words chosen, or else on the word the cursor stands in. */
export function newRemark(ed: Editor): Noting | null {
  let { from, to } = ed.state.selection; const { $from } = ed.state.selection;
  if (from === to) { const t = $from.parent.textBetween(0, $from.parent.content.size, undefined, '\ufffc'), o = $from.parentOffset, a = /[^\s]*$/.exec(t.slice(0, o))![0].length, z = /^[^\s]*/.exec(t.slice(o))![0].length; from -= a; to += z; }
  if (from === to) return null;
  const was = getMarkRange(ed.state.doc.resolve(from + 1), ed.schema.marks.remark);
  if (was) return { k: 'remark', ...was, text: String(ed.state.doc.resolve(from + 1).marks().find((m) => m.type.name === 'remark')?.attrs.note ?? ''), ...spot(ed, was.from) };
  ed.view.dispatch(ed.state.tr.addMark(from, to, ed.schema.marks.remark.create({ note: '' }))); return { k: 'remark', from, to, text: '', ...spot(ed, from) };
}
export function saveNote(ed: Editor, n: Noting, text: string) {
  const { tr, schema, doc } = ed.state, t = text.trim();
  if (n.k === 'foot') { if (doc.nodeAt(n.from)?.type.name !== 'foot') return; if (t) tr.setNodeMarkup(n.from, undefined, { text: t }); else tr.delete(n.from, n.from + 1); }
  else { if (n.to > doc.content.size) return; tr.removeMark(n.from, n.to, schema.marks.remark); if (t) tr.addMark(n.from, n.to, schema.marks.remark.create({ note: t })); }
  if (tr.docChanged) ed.view.dispatch(tr);
}
export function NotePop({ n, onDone }: { n: Noting; onDone(text: string): void }) {
  const [t, set] = useState(n.text), foot = n.k === 'foot';
  return createPortal(<Pop x={n.x} y={n.y} className="menu notepop" onClose={() => onDone(t)}><p className="hint">{foot ? 'Footnote' : 'Remark in the margin, never exported'}</p><textarea autoFocus aria-label={foot ? 'Footnote' : 'Remark'} rows={4} value={t} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onDone(t); } }} /><div className="row"><Lnk quiet onClick={() => onDone('')}>remove</Lnk><Btn small label onClick={() => onDone(t)}>Done</Btn></div></Pop>, document.body);
}
/** Remarks in a stored text, with the words they are on. */
export function remarksIn(html: string): { on: string; note: string }[] {
  if (!html.includes('data-remark')) return [];
  const out: { on: string; note: string; el: Element }[] = [];
  for (const el of new DOMParser().parseFromString(html, 'text/html').querySelectorAll('[data-remark]')) { const note = el.getAttribute('data-remark') ?? '', last = out[out.length - 1]; if (last && last.note === note && last.el.nextSibling === el) { last.on += el.textContent; last.el = el; } else out.push({ on: el.textContent ?? '', note, el }); }
  return out.map(({ on, note }) => ({ on, note }));
}
