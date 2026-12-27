import { useMemo, useState } from 'react';
import type { Note } from '../model/types.ts';
import { addEntry, edit, forget, undo, useW } from '../store/world.ts';
import { go, toast } from '../store/app.ts';
import { newEntry, newNode } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { byOrder, clip, plain, words } from '../model/text.ts';
import { placeAfter } from '../model/outline.ts';
import { Blank, Btn, Lnk, Opening, Text, useMenu } from '../ui/kit.tsx';
import { Tags } from '../ui/fields.tsx';
import { Rich } from '../ui/rich.tsx';

export const newNote = (title = '', body = ''): Note => ({ id: uid(), title, body, tags: [], pinned: false, created: Date.now(), updated: Date.now() });
/** A commonplace book: anything that has no home yet. */
export function Notes({ id }: { id?: string }) {
  const notes = useW((w) => w.notes), kinds = useW((w) => w.kinds), books = useW((w) => w.books), [q, setQ] = useState(''), [tag, setTag] = useState(''), [show, menu] = useMenu();
  const all = Object.values(notes), tags = useMemo(() => [...new Set(all.flatMap((n) => n.tags))].sort(), [notes]);
  const list = all.filter((n) => (!tag || n.tags.includes(tag)) && (!q || `${n.title} ${plain(n.body)} ${n.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  const n = (id && notes[id]) || list[0], add = () => { const x = newNote(); edit('new note', (w) => { w.notes[x.id] = x; }); setQ(''); setTag(''); go({ v: 'notes', id: x.id }, true); };
  const set = (p: Partial<Note>, key?: string, silent = false) => n && edit('edit note', (w) => { if (w.notes[n.id]) Object.assign(w.notes[n.id], p, { updated: Date.now() }); }, { key: key && `${n.id}${key}`, silent });
  if (!all.length) return <div className="scroll"><div className="sheet"><Opening title="Notes" /><Blank cut="notes" title="None yet" actions={<><Btn label onClick={add}>Write a note</Btn><Btn onClick={() => go({ v: 'press' })}>Bring in a document</Btn></>}>For research, overheard lines and half-ideas. A note can become an entry or a scene later.</Blank></div></div>;
  return (
    <div className="desk notes"><div className="outline"><header><div className="bk">Notes</div><div className="row"><Btn small onClick={add}>New note</Btn></div><input className="line" style={{ marginTop: 10 }} placeholder="Search notes" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />{tags.length > 0 && <select className="line" aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">every tag</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}</header>
      <ul>{list.map((x) => <li key={x.id} className={x.id === n?.id ? 'at' : ''}><button className="nt" onClick={() => go({ v: 'notes', id: x.id }, true)}><b className="clip">{x.pinned && <span className="red">¶ </span>}{x.title || clip(plain(x.body), 40) || 'Untitled'}</b><span className="hint clip">{clip(plain(x.body).replace(/\n/g, ' '), 60)}</span></button></li>)}</ul>{!list.length && <p className="hint" style={{ padding: 14 }}>Nothing matches.</p>}</div>
      <div className="deskmain">{n && <div className="scroll" key={n.id}><div className="paper" style={{ '--measure': 66 } as React.CSSProperties}><div className="runhead"><span className="where">{new Date(n.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</span><span className="tools"><Lnk quiet onClick={() => set({ pinned: !n.pinned })}>{n.pinned ? 'unpin' : 'pin'}</Lnk><Lnk quiet onClick={(e) => show(e, [
        ...Object.values(kinds).filter((k) => !k.hidden).sort(byOrder).slice(0, 12).map((k) => ({ label: `Make it a ${k.name.toLowerCase()}`, run: () => go({ v: 'entry', id: addEntry(newEntry(k.id, n.title || 'Unnamed', { body: n.body, tags: n.tags })) }) })),
        ...Object.values(books).sort(byOrder).map((b, i) => ({ label: `Make it a scene in ${b.title}`, sep: !i, run: () => { const s = newNode(b.id, null, 'scene', n.title, 0, { body: n.body, words: words(n.body), status: 'draft' }); edit('make scene', (w) => { const last = Object.values(w.nodes).filter((x) => x.book === b.id && x.kind === 'chapter').sort(byOrder).pop(); placeAfter(w, s, last?.id ?? null); }); go({ v: 'write', id: s.id }); } })),
        { label: 'Remove this note', bad: true, sep: true, run: () => { edit('remove note', (w) => { delete w.notes[n.id]; forget(w, n.id); }); go({ v: 'notes' }, true); toast('Note removed.', { act: { label: 'Put it back', run: () => undo() } }); } }])}>more</Lnk></span></div>
        <Text className="h1 nodettl" aria-label="Title" placeholder="Title" value={n.title} onChange={(v) => set({ title: v }, 'title')} /><Rich docKey={n.id} value={n.body} onChange={(body) => set({ body }, undefined, true)} /><div style={{ marginTop: 26 }}><Tags value={n.tags} known={tags} onChange={(t) => set({ tags: t })} /></div></div></div>}</div>{menu}</div>
  );
}
