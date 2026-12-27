import { useMemo, useRef, useState } from 'react';
import type { Book, Card, Thread } from '../model/types.ts';
import { edit, undo, useW } from '../store/world.ts';
import { askText, confirm, go, toast } from '../store/app.ts';
import { INKS, newNode, SHAPES } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { byOrder, nodeTitle, numbering, plural, readingOrder } from '../model/text.ts';
import { placeAfter } from '../model/outline.ts';
import { Banded, Blank, Btn, Lnk, Modal, Opening, Text, useMenu } from '../ui/kit.tsx';
import { newBook } from './Manuscript.tsx';

/** Chapters down the side, story threads across the top, a slip in each square where something happens. */
export function PlotGrid({ book }: { book?: string }) {
  const w = useW((x) => x), shelf = Object.values(w.books).sort(byOrder), b = (book && w.books[book]) || shelf[0];
  const [shapes, setShapes] = useState(false), [ed, setEd] = useState<string | null>(null), [over, setOver] = useState(''), held = useRef<string | null>(null), [show, menu] = useMenu();
  const no = useMemo(() => (b ? numbering(w, b.id) : new Map<string, number>()), [w.nodes, b?.id]);
  if (!b) return <div className="scroll"><div className="sheet"><Opening title="Plot grid" /><Blank cut="plot" title="No book to plot yet" actions={<Btn label onClick={() => void newBook()}>Begin a book</Btn>} /></div></div>;
  const rows = readingOrder(w, b.id).map((x) => x.node).filter((n) => n.kind !== 'scene' || !n.parent), threads = Object.values(w.threads).filter((t) => t.book === b.id).sort(byOrder), cards = Object.values(w.cards).filter((c) => c.book === b.id).sort(byOrder);
  const newThread = async () => { const n = await askText('A new thread', 'Name', '', 'Add', 'The stolen bell, or Marta and her brother'); if (n) { const t: Thread = { id: uid(), book: b.id, name: n, color: INKS[threads.length % INKS.length].hex, order: Date.now() }; edit('new thread', (d) => { d.threads[t.id] = t; }); } };
  const addCard = (thread: string, node: string) => { const c: Card = { id: uid(), book: b.id, thread, node, text: '', order: Date.now() }; edit('new slip', (d) => { d.cards[c.id] = c; }); setEd(c.id); };
  const drop = (thread: string, node: string) => { const h = held.current; setOver(''); if (h) edit('move slip', (d) => { Object.assign(d.cards[h], { thread, node, order: Date.now() }); }); };
  const done = (c: Card) => { setEd(null); if (!w.cards[c.id]?.text.trim()) edit('remove slip', (d) => { delete d.cards[c.id]; }); };
  return (
    <div className="scroll"><div className="sheet wide">
      <Banded title="Plot grid" sub={b.title} cut="plot" at="50% 80%"><Btn label onClick={() => void newThread()}>New thread</Btn><Btn onClick={() => { edit('add chapter', (d) => placeAfter(d, newNode(b.id, null, 'chapter', '', 0), rows[rows.length - 1]?.id ?? null)); }}>New chapter</Btn><Lnk quiet onClick={() => setShapes(true)}>start from a story shape</Lnk>
        {shelf.length > 1 && <select className="line" aria-label="Book" value={b.id} onChange={(e) => go({ v: 'plot', book: e.target.value }, true)}>{shelf.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>}</Banded>
      {!threads.length ? <Blank title="No threads yet" actions={<Btn onClick={() => void newThread()}>Name the first thread</Btn>}>A thread is anything you follow through the book: a plot, a friendship, a clue. Give each a column, then put a slip in the chapters where it moves.</Blank> :
        <div className="plotwrap"><table className="plot"><thead><tr><th className="ch" />{threads.map((t) => <th key={t.id} style={{ '--c': t.color } as React.CSSProperties}><button onClick={(e) => show(e, [
          { label: 'Rename…', run: async () => { const n = await askText('Rename this thread', 'Name', t.name); if (n) edit('rename', (d) => { d.threads[t.id].name = n; }); } }, ...INKS.filter((i) => i.hex !== t.color).map((i, k) => ({ label: `${i.name} ink`, sep: !k, run: () => edit('ink', (d) => { d.threads[t.id].color = i.hex; }) })),
          ...([-1, 1] as const).filter((s) => threads[threads.indexOf(t) + s]).map((s, k) => ({ label: s < 0 ? 'Move left' : 'Move right', sep: !k, run: () => edit('move', (d) => { const o = threads[threads.indexOf(t) + s]; const x = d.threads[t.id].order; d.threads[t.id].order = o.order; d.threads[o.id].order = x; }) })),
          { label: 'Remove thread', bad: true, sep: true, run: async () => { const n = cards.filter((c) => c.thread === t.id).length; if (n && !(await confirm(`Remove “${t.name}”?`, `Its ${plural(n, 'slip')} will go too.`, 'Remove'))) return; edit('remove thread', (d) => { for (const c of Object.values(d.cards)) if (c.thread === t.id) delete d.cards[c.id]; delete d.threads[t.id]; }); toast('Thread removed.', { act: { label: 'Put it back', run: () => undo() } }); } }])}>{t.name}</button></th>)}</tr></thead>
          <tbody>{rows.map((n) => n.kind === 'part' ? <tr key={n.id} className="part"><td colSpan={threads.length + 1}>{nodeTitle(w, n, no)}</td></tr> : <tr key={n.id}><td className="ch"><button className="ent" onClick={() => go({ v: 'write', id: n.id })}>{n.title && n.kind === 'chapter' ? `${no.get(n.id)}. ` : ''}{nodeTitle(w, n, no)}</button><Text area className="idxt" aria-label="In brief" placeholder="what happens" value={n.synopsis} onChange={(v) => edit('edit', (d) => { d.nodes[n.id].synopsis = v; }, { key: `${n.id}syn` })} /></td>
            {threads.map((t) => { const k = `${t.id}/${n.id}`, cs = cards.filter((c) => c.thread === t.id && c.node === n.id); return <td key={t.id} className={over === k ? 'over' : ''} style={{ '--c': t.color } as React.CSSProperties} onDragOver={(e) => { if (held.current) { e.preventDefault(); if (over !== k) setOver(k); } }} onDrop={(e) => { e.preventDefault(); drop(t.id, n.id); }}>
              {cs.map((c) => ed === c.id ? <textarea key={c.id} className="pslip" autoFocus defaultValue={c.text} onChange={(e) => { const v = e.target.value; edit('write slip', (d) => { d.cards[c.id].text = v; }, { key: `c${c.id}` }); }} onBlur={() => done(c)} onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); e.currentTarget.blur(); } }} />
                : <div key={c.id} className="pslip" role="button" tabIndex={0} draggable onDragStart={(e) => { held.current = c.id; e.dataTransfer.setData('text/plain', c.text); }} onDragEnd={() => { held.current = null; setOver(''); }} onClick={() => setEd(c.id)} onKeyDown={(e) => { if (e.key === 'Enter') setEd(c.id); if (e.key === 'Delete') edit('remove slip', (d) => { delete d.cards[c.id]; }); }} onContextMenu={(e) => show(e, [{ label: 'Remove this slip', bad: true, run: () => edit('remove slip', (d) => { delete d.cards[c.id]; }) }], 'point')}>{c.text}</div>)}
              <button className="plus" aria-label={`Add a slip: ${t.name}, ${nodeTitle(w, n, no)}`} title="Add a slip" onClick={() => addCard(t.id, n.id)}>+</button></td>; })}</tr>)}</tbody></table></div>}
    </div>{menu}{shapes && <Shapes b={b} last={rows[rows.length - 1]?.id ?? null} onClose={() => setShapes(false)} />}</div>
  );
}
function Shapes({ b, last, onClose }: { b: Book; last: string | null; onClose(): void }) {
  const [id, setId] = useState(SHAPES[0].id), s = SHAPES.find((x) => x.id === id)!, w = useW((x) => x);
  const bare = last && Object.values(w.nodes).filter((n) => n.book === b.id).every((n) => !n.words && !n.synopsis && !n.title);
  const run = () => { edit('story shape', (d) => { if (bare) for (const n of Object.values(d.nodes)) if (n.book === b.id) delete d.nodes[n.id]; let at = bare ? null : last; for (const [title, synopsis] of s.beats) { const n = newNode(b.id, null, 'chapter', title, 0, { synopsis }); placeAfter(d, n, at); at = n.id; } }); onClose(); toast(`Added ${plural(s.beats.length, 'chapter')} to ${b.title}.`, { act: { label: 'Undo', run: () => undo() } }); };
  return <Modal width={780} onClose={onClose}><h2>Story shapes</h2><p className="hint" style={{ marginBottom: 14 }}>Each stage becomes a chapter at the end of the book, with its description as the brief. Rename, merge and throw out as you please.</p>
    <div className="shapes"><ul>{SHAPES.map((x) => <li key={x.id}><button aria-pressed={x.id === id} onClick={() => setId(x.id)}>{x.name}<span className="hint">{x.note}</span></button></li>)}</ul><ol>{s.beats.map(([t, d]) => <li key={t}><b>{t}</b><br /><span className="dim">{d}</span></li>)}</ol></div>
    <div className="foot"><Btn onClick={onClose}>Cancel</Btn><Btn label onClick={run}>Add these {s.beats.length} chapters</Btn></div></Modal>;
}
