import { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { getHTMLFromFragment } from '@tiptap/core';
import type { Book, Entry, MNode, NodeKind, Snapshot, Status } from '../model/types.ts';
import { edit, forget, getW, mediaUrl, removeNode, setNodeBody, today, undo, useW } from '../store/world.ts';
import { askText, confirm, go, setSettings, toast, useApp } from '../store/app.ts';
import { newNode, STATUSES } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { byOrder, clip, countNames, esc, nameMatcher, nodeTitle, num, numbering, plain, plural, readingOrder, roman, words } from '../model/text.ts';
import { copyNode, kidsOf, moveNode, nudge, placeAfter } from '../model/outline.ts';
import { replaceText } from '../model/rename.ts';
import { diff } from '../model/diff.ts';
import { Blank, Btn, Choice, Fld, Lnk, Modal, Num, Text, typing, useMenu, type MenuItem } from '../ui/kit.tsx';
import { DateField, EntLink, RefField } from '../ui/fields.tsx';
import { Rich } from '../ui/rich.tsx';
import { remarksIn } from '../ui/notes.tsx';
import { Sandglass } from '../ui/sandglass.tsx';
import { showValue } from './KindIndex.tsx';

type Mode = 'page' | 'cards' | 'list';
const setN = (id: string, p: Partial<MNode>, key?: string) => edit('edit', (w) => { if (w.nodes[id]) Object.assign(w.nodes[id], p, { updated: Date.now() }); }, { key: key && `${id}${key}` });
const under = (id: string) => { const w = getW(), out: MNode[] = []; const go1 = (p: string) => { for (const k of kidsOf(w, w.nodes[p].book, p)) { out.push(k); go1(k.id); } }; go1(id); return out; };
export const sumWords = (id: string, all: Record<string, MNode>): number => all[id].words + Object.values(all).reduce((n, x) => n + (x.parent === id ? sumWords(x.id, all) : 0), 0);
export async function newBook() {
  const t = await askText('A new book', 'Title', '', 'Add'); if (!t) return;
  const b: Book = { id: uid(), title: t, subtitle: '', author: getW().meta.author, order: Object.keys(getW().books).length, goal: 80000, dedication: '', epigraph: '' }, c = newNode(b.id, null, 'chapter', '', 0);
  edit('new book', (w) => { w.books[b.id] = b; w.nodes[c.id] = c; }); go({ v: 'write', book: b.id });
}

export function Manuscript({ id, book }: { id?: string; book?: string }) {
  const nodes = useW((w) => w.nodes), books = useW((w) => w.books), focus = useApp((s) => s.focus);
  const [mode, setMode] = useState<Mode>('page'), [side, setSide] = useState<'scene' | 'look' | 'versions' | null>(() => (innerWidth > 1240 ? 'scene' : null)), [find, setFind] = useState(false), [about, setAbout] = useState(false);
  const last = useRef<string | null>(null);
  const shelf = Object.values(books).sort(byOrder), cur = id ? nodes[id] : undefined;
  const b = books[cur?.book ?? book ?? nodes[last.current ?? '']?.book ?? ''] ?? shelf[0];
  const order = useMemo(() => (b ? readingOrder(getW(), b.id) : []), [nodes, b?.id]);
  const n = cur ?? (last.current && nodes[last.current]?.book === b?.id ? nodes[last.current] : undefined) ?? [...order].map((x) => x.node).sort((x, y) => y.updated - x.updated).find((x) => x.words) ?? order[0]?.node;
  useEffect(() => { last.current = n?.id ?? null; });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      const c = e.ctrlKey || e.metaKey, q = e.key.toLowerCase();
      if (c && !e.shiftKey && q === 'f') { e.preventDefault(); setFind(true); }
      else if (c && e.key === 'Enter' && n) { e.preventDefault(); add('scene', n.id); }
      else if (e.key === 'F9' || (c && e.shiftKey && q === 'f')) { e.preventDefault(); useApp.setState((s) => ({ focus: !s.focus })); }
      else if (e.altKey && (e.key === 'PageDown' || e.key === 'PageUp') && n) { e.preventDefault(); const i = order.findIndex((x) => x.node.id === n.id), t = order[i + (e.key === 'PageDown' ? 1 : -1)]; if (t) go({ v: 'write', id: t.node.id }, true); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  if (!b) return <div className="scroll"><div className="sheet"><Blank title="No book in this world yet" actions={<Btn label onClick={() => void newBook()}>Begin a book</Btn>}>Each book has its own parts, chapters and scenes, and is exported by itself.</Blank></div></div>;
  const add = (kind: NodeKind, after: string | null, x: Partial<MNode> = {}) => { const m = newNode(b.id, null, kind, '', 0, x); edit(`add ${kind}`, (w) => placeAfter(w, m, after)); go({ v: 'write', id: m.id }, true); return m.id; };
  return (
    <div className={`desk${focus ? ' quiet' : ''}${side && !focus && n && mode === 'page' ? ' beside' : ''}`}>
      {!focus && <Outline b={b} shelf={shelf} order={order} at={n?.id} add={add} onAbout={() => setAbout(true)} />}
      <div className="deskmain">
        {!focus && <div className="deskhead"><Choice label="Show as" value={mode} options={[['page', 'Page'], ['cards', 'Cards'], ['list', 'Outline']]} onChange={setMode} />
          <span className="row" style={{ marginLeft: 'auto', gap: 18 }}><Lnk quiet onClick={() => setFind(true)} title="Ctrl+F">find</Lnk><Lnk quiet onClick={() => useApp.setState({ focus: true })} title="F9">writing only</Lnk>{mode === 'page' && n && <Lnk quiet onClick={() => setSide(side ? null : 'scene')}>{side ? 'hide notes' : 'show notes'}</Lnk>}</span></div>}
        {mode === 'cards' && !focus ? <Cork b={b} at={n} add={add} open={(i) => { setMode('page'); go({ v: 'write', id: i }); }} /> : mode === 'list' && !focus ? <Table order={order} open={(i) => { setMode('page'); go({ v: 'write', id: i }); }} />
          : n ? <Paper key={n.id} n={n} order={order} add={add} /> : <div className="scroll"><Blank title="A clean sheet" actions={<Btn label onClick={() => add('chapter', null)}>First chapter</Btn>}>A book is made of chapters, chapters of scenes if you like, and parts if it runs long.</Blank></div>}
      </div>
      {side && !focus && n && mode === 'page' && <aside className="deskside"><div className="deskhead"><Choice label="Beside the page" value={side} options={[['scene', 'Notes'], ['look', 'Look up'], ['versions', 'Versions']]} onChange={setSide} /></div><div className="deskscroll">{side === 'scene' ? <SceneNotes key={n.id} n={n} /> : side === 'look' ? <LookUp n={n} /> : <Versions key={n.id} n={n} />}</div></aside>}
      {find && <FindBox b={b} n={n} onClose={() => setFind(false)} />}{about && <AboutBook b={b} onClose={() => setAbout(false)} />}
    </div>
  );
}

function Outline({ b, shelf, order, at, add, onAbout }: { b: Book; shelf: Book[]; order: { node: MNode; depth: number }[]; at?: string; add(k: NodeKind, after: string | null): string; onAbout(): void }) {
  const nodes = useW((w) => w.nodes), w = useW((x) => x), log = useW((x) => x.log), daily = useW((x) => x.meta.dailyGoal);
  const [shut, setShut] = useState<Set<string>>(new Set()), [over, setOver] = useState<{ id: string; at: 'before' | 'after' | 'in' } | null>(null), held = useRef<string | null>(null), [show, menu] = useMenu();
  const no = useMemo(() => numbering(w, b.id), [nodes, b.id]), total = order.reduce((a, x) => a + x.node.words, 0);
  const hidden = (n: MNode): boolean => { for (let p = n.parent ? nodes[n.parent] : undefined; p; p = p.parent ? nodes[p.parent] : undefined) if (shut.has(p.id)) return true; return false; };
  const acts = (n: MNode): MenuItem[] => [
    { label: 'Rename…', run: async () => { const t = await askText('Title', `Of this ${n.kind}`, n.title); if (t != null) setN(n.id, { title: t }); } },
    { label: 'Scene after this', sep: true, run: () => add('scene', n.id) }, { label: 'Chapter after this', run: () => add('chapter', n.id) }, { label: 'Part after this', run: () => add('part', n.id) },
    { label: 'Move up', note: 'Alt ↑', sep: true, run: () => edit('move', (d) => { nudge(d, n.id, -1); }) }, { label: 'Move down', note: 'Alt ↓', run: () => edit('move', (d) => { nudge(d, n.id, 1); }) },
    { label: 'Make a copy', run: () => edit('copy', (d) => { copyNode(d, n.id, `${nodeTitle(w, n)} (copy)`); }) },
    { label: n.skip ? 'Put back in the exported book' : 'Leave out of the exported book', run: () => setN(n.id, { skip: !n.skip }) },
    { label: `Remove this ${n.kind}`, bad: true, sep: true, run: async () => { const k = under(n.id), c = n.words + k.reduce((a, x) => a + x.words, 0); if (c > 0 && !(await confirm(`Remove “${nodeTitle(w, n)}”?`, `${num(c)} words${k.length ? ` in ${plural(k.length + 1, 'piece')}` : ''} will go with it. You can undo this until you close the book.`, 'Remove'))) return; const i = order.findIndex((x) => x.node.id === n.id), t = [...order.slice(0, i).reverse(), ...order.slice(i + 1)].find((x) => x.node.id !== n.id && !k.some((q) => q.id === x.node.id)); removeNode(n.id); go(t ? { v: 'write', id: t.node.id } : { v: 'write', book: b.id }, true); toast('Removed.', { act: { label: 'Put it back', run: () => { undo(); go({ v: 'write', id: n.id }, true); } } }); } },
  ];
  const done = Math.max(0, log[today()] ?? 0);
  return (
    <div className="outline"><header>
      {shelf.length > 1 ? <select className="line" aria-label="Book" value={b.id} onChange={(e) => go({ v: 'write', book: e.target.value }, true)}>{shelf.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select> : <button className="bk" onClick={onAbout}>{b.title}</button>}
      <div className="row" style={{ gap: 14, fontSize: 16 }}><Lnk quiet onClick={onAbout}>details</Lnk><Lnk quiet onClick={(e) => show(e, [{ label: 'New scene', note: 'Ctrl ↵', run: () => add('scene', at ?? null) }, { label: 'New chapter', run: () => add('chapter', at ?? null) }, { label: 'New part', run: () => add('part', at ?? null) }, { label: 'New book…', sep: true, run: () => void newBook() }, { label: 'Bring in a document…', run: () => go({ v: 'press' }) }])}>add</Lnk></div></header>
      <ul role="tree" aria-label="Chapters" onKeyDown={(e) => { if (e.altKey && at && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); edit('move', (d) => { nudge(d, at, e.key === 'ArrowUp' ? -1 : 1); }); } }}>
        {order.filter((x) => !hidden(x.node)).map(({ node: n, depth }) => { const kids = order.some((x) => x.node.parent === n.id); return (
          <li key={n.id} role="treeitem" aria-selected={n.id === at} aria-level={depth + 1} className={`${n.kind}${n.id === at ? ' at' : ''}${over?.id === n.id ? ` ${over.at}` : ''}${n.skip ? ' skip' : ''}`} style={{ paddingLeft: depth * 13 }} draggable
            onDragStart={(e) => { held.current = n.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', nodeTitle(w, n)); }} onDragEnd={() => { held.current = null; setOver(null); }}
            onDragOver={(e) => { if (!held.current) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(), f = (e.clientY - r.top) / r.height, into = n.kind !== 'scene' && nodes[held.current]?.kind !== n.kind && nodes[held.current]?.kind !== 'part'; const a = into && f > .3 ? 'in' : f < .5 ? 'before' : 'after'; if (over?.id !== n.id || over.at !== a) setOver({ id: n.id, at: a }); }}
            onDrop={(e) => { e.preventDefault(); const h = held.current; if (h && over) edit('move', (d) => { moveNode(d, h, over.id, over.at); }); setOver(null); }} onContextMenu={(e) => show(e, acts(n), 'point')}>
            {kids ? <button className="fold" aria-label={shut.has(n.id) ? 'Open' : 'Close'} onClick={() => setShut((s) => { const t = new Set(s); if (!t.delete(n.id)) t.add(n.id); return t; })}>{shut.has(n.id) ? '+' : '–'}</button> : <span className="fold" />}
            <button className="nm" onClick={() => go({ v: 'write', id: n.id }, true)}><span className="clip">{n.kind === 'chapter' && n.title.trim() && <span className="faint">{no.get(n.id)}. </span>}{n.kind === 'part' && n.title.trim() && <span className="faint">{roman(no.get(n.id)!)}. </span>}{nodeTitle(w, n, no)}</span><i className={`st ${n.status}`} title={STATUSES.find((s) => s[0] === n.status)![1]} /></button></li>); })}
      </ul>
      <footer className="hint">{num(total)}{b.goal ? ` of ${num(b.goal)}` : ''} words<br />{num(done)} today{daily ? `, of ${num(daily)}` : ''}<br /><Sandglass /></footer>{menu}
    </div>
  );
}

/** The writing surface. A chapter that holds scenes shows them all, one after another, each still its own piece. */
function Paper({ n, order, add }: { n: MNode; order: { node: MNode; depth: number }[]; add(k: NodeKind, after: string | null, x?: Partial<MNode>): string }) {
  const nodes = useW((w) => w.nodes), w = useW((x) => x), s = useApp((a) => a.settings), focus = useApp((a) => a.focus);
  const [on, setOn] = useState(n.id), eds = useRef(new Map<string, Editor>()), [show, menu] = useMenu();
  const kids = n.kind === 'scene' ? [] : kidsOf(w, n.book, n.id), i = order.findIndex((x) => x.node.id === n.id), prev = order[i - 1]?.node, next = order[i + 1 + under(n.id).length]?.node ?? undefined;
  const scenes = kids.filter((k) => k.kind === 'scene'), stack = n.kind === 'part' ? [n] : scenes.length ? [...(n.body ? [n] : []), ...scenes] : [n];
  const split = () => {
    const id = stack.some((x) => x.id === on) ? on : stack[0].id, ed = eds.current.get(id), m = nodes[id]; if (!ed) return;
    const at = ed.state.selection.from, end = ed.state.doc.content.size, html = (a: number, z: number) => { const d = ed.state.doc.cut(a, z); return plain(getHTMLFromFragment(d.content, ed.schema)) ? getHTMLFromFragment(d.content, ed.schema) : ''; }, a = html(0, at), z = html(at, end);
    if (!a || !z) { toast('Put the cursor where the new scene should begin.'); return; }
    // a chapter's own text splits into two scenes inside it
    const mk = (body: string, x: Partial<MNode> = {}) => newNode(m.book, null, m.kind === 'scene' ? 'scene' : 'scene', '', 0, { body, words: words(body), status: 'draft', pov: m.pov, place: m.place, when: m.when, ...x });
    const two = mk(z), one = m.kind === 'scene' ? null : mk(a);
    edit('split', (d) => { const q = d.nodes[id]; if (one) { q.body = ''; q.words = 0; placeAfter(d, two, id); const sib = kidsOf(d, m.book, id).filter((x) => x.id !== two.id); placeAfter(d, one, id); [d.nodes[one.id], d.nodes[two.id], ...sib].forEach((x, k) => { x.order = k; }); } else { q.body = a; q.words = words(a); placeAfter(d, two, id); } });
    toast('Split in two.', { act: { label: 'Undo', run: () => undo() } });
  };
  const join = (a: MNode, z: MNode) => { edit('join', (d) => { const p = d.nodes[a.id]; p.body += z.body; p.words = words(p.body); p.synopsis = [a.synopsis, z.synopsis].filter(Boolean).join(' '); p.notes = [a.notes, z.notes].filter(Boolean).join('\n'); for (const c of Object.values(d.cards)) if (c.node === z.id) c.node = a.id; delete d.nodes[z.id]; forget(d, z.id); }); toast('Joined.', { act: { label: 'Undo', run: () => undo() } }); };
  const actsFor = (m: MNode): MenuItem[] => { const j = scenes.findIndex((x) => x.id === m.id), nx = m.kind === 'scene' ? (scenes[j + 1] ?? (n.kind === 'scene' && next?.kind === 'scene' && next.parent === n.parent ? next : undefined)) : undefined; return [
    { label: 'Split here, at the cursor', run: split }, ...(nx ? [{ label: 'Join to the scene below', run: () => join(m, nx) }] : []), { label: 'New scene below', note: 'Ctrl ↵', run: () => { add('scene', m.id); } },
    { label: 'Keep this version…', sep: true, run: () => void keepVersion(m) }, { label: s.typewriter ? 'Let the page scroll freely' : 'Keep the line at mid-page', run: () => setSettings({ typewriter: !s.typewriter }) }, { label: 'Export the book…', sep: true, run: () => go({ v: 'press' }) }]; };
  return (
    <div className="scroll"><div className="paper" style={{ '--measure': s.measure } as React.CSSProperties}>
      <div className="runhead"><span className="where">{n.parent && nodes[n.parent] ? <button onClick={() => go({ v: 'write', id: n.parent! }, true)}>{nodeTitle(w, nodes[n.parent])}</button> : w.books[n.book].title}</span><span className="tools"><span className="faint">{plural(sumWords(n.id, nodes), 'word')}</span>{focus && <Sandglass quiet />}{focus && <Lnk quiet onClick={() => useApp.setState({ focus: false })}>show the outline</Lnk>}<Lnk quiet onClick={(e) => show(e, actsFor(nodes[on] ?? n))}>more</Lnk></span></div>
      <Text className="h1 nodettl" aria-label="Title" placeholder={n.kind === 'scene' ? 'Scene title (never printed unless you ask)' : nodeTitle(w, { ...n, title: '' })} value={n.title} onChange={(v) => setN(n.id, { title: v }, 'title')} />
      {n.kind === 'part' && <ul className="partlist">{kids.map((k) => <li key={k.id}><button className="ent" onClick={() => go({ v: 'write', id: k.id })}>{nodeTitle(w, k)}</button><span className="gap" /><span className="faint">{num(sumWords(k.id, nodes))}</span>{k.synopsis && <p className="hint">{clip(k.synopsis, 160)}</p>}</li>)}<li><Lnk quiet onClick={() => add('chapter', n.id)}>Add a chapter to this part</Lnk></li></ul>}
      {stack.map((m, k) => <section key={m.id} className="piece" onFocusCapture={() => setOn(m.id)}>
        {stack.length > 1 && <header className="scenehead" onContextMenu={(e) => { setOn(m.id); show(e, actsFor(m), 'point'); }}><button className="hint" title="Work on this scene alone" onClick={() => go({ v: 'write', id: m.id })}>{m.id === n.id ? 'chapter opening' : nodeTitle(w, m)}</button></header>}
        <Rich docKey={m.id} value={m.body} caps={k === 0 && n.kind !== 'part'} typewriter={s.typewriter} bar={!focus && (stack.length === 1 || on === m.id)} onEditor={(e) => { if (e) eds.current.set(m.id, e); else eds.current.delete(m.id); }} onChange={(h) => setNodeBody(m.id, h)} place={n.kind === 'part' ? 'Words for the part-title page, if any' : m.synopsis || 'Write here. Type @ to link a name.'} /></section>)}
      {n.kind === 'chapter' && <p style={{ marginTop: 22 }}><Lnk quiet onClick={() => add('scene', scenes[scenes.length - 1]?.id ?? n.id)}>{scenes.length ? 'Another scene' : 'Break this chapter into scenes'}</Lnk></p>}
      <div className="turn">{prev ? <button onClick={() => go({ v: 'write', id: prev.id }, true)}>☜ {nodeTitle(w, prev)}</button> : <span />}{next && <button onClick={() => go({ v: 'write', id: next.id }, true)}>{nodeTitle(w, next)} ☞</button>}</div>
    </div>{menu}</div>
  );
}

function SceneNotes({ n }: { n: MNode }) {
  const entries = useW((w) => w.entries), kinds = useW((w) => w.kinds), nodes = useW((w) => w.nodes);
  const m = useMemo(() => nameMatcher(Object.values(entries)), [entries]);
  const here = useMemo(() => { const c = new Map<string, number>(); for (const x of [n, ...under(n.id)]) for (const [k, v] of countNames(x.body, m)) c.set(k, (c.get(k) ?? 0) + v); return [...c].filter(([k]) => entries[k]).sort((a, b) => b[1] - a[1]); }, [n, nodes, m, entries]);
  const said = useMemo(() => [n, ...under(n.id)].flatMap((x) => remarksIn(x.body)), [n, nodes]);
  const by = [...new Set(here.map(([k]) => entries[k].kind))].sort((a, b) => (kinds[a]?.order ?? 0) - (kinds[b]?.order ?? 0));
  return <div className="margin parts" style={{ gap: 14 }}>
    <Fld label="In brief"><Text area value={n.synopsis} placeholder="What happens, in a sentence or two" onChange={(v) => setN(n.id, { synopsis: v }, 'syn')} /></Fld>
    <Fld label="How far along"><select className="line" value={n.status} onChange={(e) => setN(n.id, { status: e.target.value as Status })}>{STATUSES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Fld>
    {n.kind !== 'part' && <><div><span className="fld"><span className="cap">Told by</span></span><RefField kind="character" value={n.pov} onChange={(v) => setN(n.id, { pov: v as string | undefined })} place="choose a viewpoint" /></div>
      <div><span className="fld"><span className="cap">Set in</span></span><RefField kind="place" value={n.place} onChange={(v) => setN(n.id, { place: v as string | undefined })} place="choose a place" /></div>
      <div><span className="fld"><span className="cap">When, in the world</span></span><DateField value={n.when} onChange={(v) => setN(n.id, { when: v })} /></div></>}
    <Fld label="Notes to yourself"><Text area value={n.notes} placeholder="Never exported unless you ask" onChange={(v) => setN(n.id, { notes: v }, 'notes')} /></Fld>
    {said.length > 0 && <section><h4>Remarks in the margin</h4><ul className="remarks">{said.map((r, i) => <li key={i}><button onClick={() => { const seen = document.querySelectorAll('.paper .remark'), el = [...seen].filter((x, k, l) => x.getAttribute('data-remark') !== l[k - 1]?.getAttribute('data-remark') || x.previousSibling !== l[k - 1])[i]; el?.scrollIntoView({ block: 'center' }); }}><span className="it dim">{clip(r.on, 60)}</span><br />{r.note}</button></li>)}</ul></section>}
    {here.length > 0 && <section><h4>Named here</h4>{by.map((k) => <p key={k} style={{ marginBottom: 6 }}><span className="faint it">{kinds[k]?.plural}: </span>{here.filter(([i]) => entries[i].kind === k).slice(0, 24).map(([i, c], j) => <span key={i}>{j > 0 && ', '}<EntLink id={i} />{c > 1 && <span className="faint"> ×{c}</span>}</span>)}</p>)}</section>}
  </div>;
}

/** Read a page of the codex without leaving the one being written. */
function LookUp({ n }: { n: MNode }) {
  const entries = useW((w) => w.entries), kinds = useW((w) => w.kinds), media = useW((w) => w.media);
  const [id, setId] = useState<string | null>(null), [q, setQ] = useState('');
  const m = useMemo(() => nameMatcher(Object.values(entries)), [entries]);
  const near = useMemo(() => [n, ...under(n.id)].flatMap((x) => [...countNames(x.body, m).keys()]).filter((x, i, a) => entries[x] && a.indexOf(x) === i), [n, m, entries]);
  const s = q.trim().toLowerCase(), hits = (s ? Object.values(entries).filter((e) => [e.name, ...e.aliases, ...e.tags].some((t) => t.toLowerCase().includes(s))) : near.map((i) => entries[i])).slice(0, 30), e: Entry | undefined = id ? entries[id] : undefined;
  if (e) { const k = kinds[e.kind], pic = e.image ? media[e.image] : undefined; return <div className="margin" style={{ gap: 12 }}><p><Lnk quiet onClick={() => setId(null)}>back to the list</Lnk></p><div><h3 className="great" style={{ fontSize: 31 }}>{e.name}</h3><p className="it dim">{e.epithet || k?.name}</p></div>{pic && <span className="engr"><img src={mediaUrl(pic)} alt="" /></span>}
    <dl className="facts">{k?.fields.map((f) => { const v = showValue(e.fields[f.id], f); return v ? <div key={f.id}><dt>{f.label}</dt><dd>{v}</dd></div> : null; })}</dl>{plain(e.body).split('\n').filter(Boolean).map((p, i) => <p key={i} style={{ textIndent: i ? '1.2em' : 0 }}>{p}</p>)}<p><Lnk onClick={() => go({ v: 'entry', id: e.id })}>Open its page</Lnk></p></div>; }
  return <div><input className="line" placeholder="A name, or a tag" aria-label="Look up" value={q} onChange={(x) => setQ(x.target.value)} />{!s && near.length > 0 && <p className="hint" style={{ margin: '8px 0 2px' }}>Named on this page</p>}<ul style={{ marginTop: 6 }}>{hits.map((x) => <li key={x.id} style={{ display: 'flex', padding: '2px 0' }}><button className="ent" onClick={() => setId(x.id)}>{x.name}</button><span className="gap" /><span className="hint">{kinds[x.kind]?.name.toLowerCase()}</span></li>)}</ul>{!hits.length && <p className="hint" style={{ marginTop: 10 }}>{s ? 'Nothing by that name.' : 'Search the codex and read a page of it here, beside your own.'}</p>}</div>;
}

export async function keepVersion(n: MNode) {
  const t = await askText('Keep this version', 'Called', `Draft of ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`, 'Keep'); if (!t) return;
  const cur = getW().nodes[n.id], s: Snapshot = { id: uid(), node: n.id, at: Date.now(), name: t, body: cur.body, words: cur.words }; edit('keep version', (w) => { w.snapshots[s.id] = s; }); toast('Kept.');
}
function Versions({ n }: { n: MNode }) {
  const snaps = useW((w) => w.snapshots), mine = Object.values(snaps).filter((s) => s.node === n.id).sort((a, b) => b.at - a.at), [see, setSee] = useState<Snapshot | null>(null);
  const back = (s: Snapshot) => { const cur = getW().nodes[n.id], keep: Snapshot = { id: uid(), node: n.id, at: Date.now(), name: `Before going back to “${s.name}”`, body: cur.body, words: cur.words }; edit('go back to a version', (w) => { if (cur.words) w.snapshots[keep.id] = keep; const x = w.nodes[n.id]; x.body = s.body; x.words = s.words; x.updated = Date.now(); }); setSee(null); toast(`Gone back to “${s.name}”. What you had was kept as a version too.`); };
  return <div className="margin" style={{ gap: 14 }}><p className="dim">Keep a copy before a big change. You can compare it with the page or go back to it at any time.</p><p><Btn small onClick={() => void keepVersion(n)}>Keep this version</Btn></p>
    <ul>{mine.map((s) => <li key={s.id} style={{ padding: '5px 0', borderTop: '1px solid var(--hair)' }}><div>{s.name}</div><div className="hint">{new Date(s.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}, {plural(s.words, 'word')}</div><div className="row" style={{ gap: 14, fontSize: 15.5 }}><Lnk quiet onClick={() => setSee(s)}>compare</Lnk><Lnk quiet onClick={() => back(s)}>go back to it</Lnk><Lnk quiet onClick={() => edit('remove version', (w) => { delete w.snapshots[s.id]; })}>remove</Lnk></div></li>)}</ul>{!mine.length && <p className="hint">None kept yet.</p>}
    {see && <Modal width={760} onClose={() => setSee(null)}><h2>{see.name}, and now</h2><p className="hint" style={{ marginBottom: 14 }}>Struck out: only in the kept version. Underlined: written since.</p><div className="compare">{diff(plain(see.body), plain(n.body)).map((p, i) => <p key={i}>{p.map((b, j) => (b.k === 'same' ? <span key={j}>{b.s}</span> : b.k === 'gone' ? <del key={j}>{b.s}</del> : <ins key={j}>{b.s}</ins>))}</p>)}</div><div className="foot"><Btn onClick={() => back(see)}>Go back to it</Btn><Btn label onClick={() => setSee(null)}>Close</Btn></div></Modal>}</div>;
}

function Cork({ b, at, add, open }: { b: Book; at?: MNode; add(k: NodeKind, after: string | null): string; open(id: string): void }) {
  const w = useW((x) => x), nodes = w.nodes, held = useRef<string | null>(null), [over, setOver] = useState<string | null>(null), [show, menu] = useMenu(), entries = w.entries;
  const tops = readingOrder(w, b.id).map((x) => x.node).filter((x) => x.kind !== 'scene' || !x.parent), no = numbering(w, b.id);
  const card = (n: MNode) => <div key={n.id} className={`idx ${n.kind}${over === n.id ? ' over' : ''}`} draggable onDragStart={(e) => { held.current = n.id; e.dataTransfer.setData('text/plain', n.title); }} onDragEnd={() => { held.current = null; setOver(null); }} onDragOver={(e) => { if (held.current && held.current !== n.id) { e.preventDefault(); e.stopPropagation(); setOver(n.id); } }} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const h = held.current; if (h) edit('move', (d) => { const s = d.nodes[h].parent === d.nodes[n.id].parent && d.nodes[h].order < d.nodes[n.id].order; moveNode(d, h, n.id, s ? 'after' : 'before'); }); setOver(null); }} onContextMenu={(e) => show(e, [{ label: 'Open', run: () => open(n.id) }, ...STATUSES.map(([k, t]) => ({ label: `Mark as ${t.toLowerCase()}`, run: () => setN(n.id, { status: k }) })), { label: 'Remove', bad: true, sep: true, run: () => { removeNode(n.id); toast('Removed.', { act: { label: 'Put it back', run: () => undo() } }); } }], 'point')}>
    <header><button className="clip" onClick={() => open(n.id)}>{nodeTitle(w, n, no)}</button><i className={`st ${n.status}`} /></header><Text area className="idxt" aria-label="In brief" placeholder="what happens" value={n.synopsis} onChange={(v) => setN(n.id, { synopsis: v }, 'syn')} /><footer className="clip">{[n.pov && entries[n.pov]?.name, n.place && entries[n.place]?.name].filter(Boolean).join(', ')}<span>{sumWords(n.id, nodes) ? num(sumWords(n.id, nodes)) : ''}</span></footer></div>;
  return <div className="scroll"><div className="sheet wide" style={{ paddingTop: 14 }}>{tops.map((c) => { const kids = kidsOf(w, b.id, c.id).filter((x) => x.kind === 'scene'); return <section key={c.id} className={`corkrow ${c.kind}`} onDragOver={(e) => { if (held.current && c.kind === 'chapter') e.preventDefault(); }} onDrop={() => { const h = held.current; if (h && c.kind === 'chapter' && nodes[h].kind === 'scene') edit('move', (d) => { moveNode(d, h, c.id, 'in'); }); setOver(null); }}>
    {c.kind === 'part' ? <h2 className={at?.id === c.id ? 'red' : ''}>{nodeTitle(w, c, no)}</h2> : <>{card(c)}{kids.map(card)}{c.kind === 'chapter' && <button className="idx blankc" onClick={() => open(add('scene', kids[kids.length - 1]?.id ?? c.id))}>add a scene</button>}</>}</section>; })}
    <p style={{ marginTop: 18 }}><Btn onClick={() => open(add('chapter', tops[tops.length - 1]?.id ?? null))}>Add a chapter</Btn></p></div>{menu}</div>;
}
function Table({ order, open }: { order: { node: MNode; depth: number }[]; open(id: string): void }) {
  const w = useW((x) => x), no = order[0] ? numbering(w, order[0].node.book) : undefined;
  return <div className="scroll"><div className="sheet wide" style={{ paddingTop: 14 }}><table className="reg"><thead><tr><th>Title</th><th style={{ width: '38%' }}>In brief</th><th>Told by</th><th>Set in</th><th>State</th><th className="r">Words</th></tr></thead><tbody>
    {order.map(({ node: n, depth }) => <tr key={n.id}><td style={{ paddingLeft: depth * 16, fontSize: n.kind === 'scene' ? undefined : 19 }}><button className="ent" onClick={() => open(n.id)}>{nodeTitle(w, n, no)}</button></td><td><Text area className="idxt" aria-label="In brief" value={n.synopsis} placeholder="–" onChange={(v) => setN(n.id, { synopsis: v }, 'syn')} /></td><td>{n.pov && <EntLink id={n.pov} />}</td><td>{n.place && <EntLink id={n.place} />}</td><td><select className="line" style={{ border: 0 }} aria-label="State" value={n.status} onChange={(e) => setN(n.id, { status: e.target.value as Status })}>{STATUSES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></td><td className="r">{num(sumWords(n.id, w.nodes))}</td></tr>)}
    <tr><td colSpan={5} className="it dim">The whole book</td><td className="r">{num(order.reduce((a, x) => a + x.node.words, 0))}</td></tr></tbody></table></div></div>;
}

function AboutBook({ b, onClose }: { b: Book; onClose(): void }) {
  const count = useW((w) => Object.keys(w.books).length), set = (p: Partial<Book>, k: string) => edit('book details', (w) => { Object.assign(w.books[b.id], p); }, { key: `${b.id}${k}` });
  return <Modal width={620} onClose={onClose}><h2>About this book</h2><p className="hint" style={{ marginBottom: 14 }}>Printed on the front pages when you export it.</p><div className="col" style={{ gap: 14 }}>
    <Fld label="Title"><Text value={b.title} style={{ fontSize: 22 }} onChange={(v) => set({ title: v }, 't')} /></Fld><Fld label="Subtitle"><Text value={b.subtitle} onChange={(v) => set({ subtitle: v }, 's')} /></Fld><Fld label="Author, as printed"><Text value={b.author} onChange={(v) => set({ author: v }, 'a')} /></Fld>
    <Fld label="Dedication"><Text area value={b.dedication} onChange={(v) => set({ dedication: v }, 'd')} /></Fld><Fld label="Epigraph"><Text area value={b.epigraph} onChange={(v) => set({ epigraph: v }, 'e')} /></Fld>
    <div className="row wrap" style={{ gap: 30 }}><Fld label="Aiming for, in words"><Num value={b.goal} min={0} width={120} onChange={(v) => set({ goal: v }, 'g')} /></Fld><Fld label="To be finished by"><input className="line" type="date" value={b.deadline ?? ''} onChange={(e) => set({ deadline: e.target.value || undefined }, 'dl')} /></Fld></div></div>
    <div className="foot">{count > 1 && <button className="lnk" style={{ marginRight: 'auto' }} onClick={async () => { if (await confirm(`Remove “${b.title}”?`, 'Every chapter and scene in it goes too. You can undo this until you close the world.', 'Remove')) { onClose(); go({ v: 'write' }, true); edit('remove book', (w) => { const gone: string[] = [b.id]; for (const k of ['nodes', 'threads', 'cards'] as const) for (const x of Object.values(w[k])) if (x.book === b.id) { gone.push(x.id); delete w[k][x.id]; } delete w.books[b.id]; forget(w, ...gone); }); } }}>Remove this book</button>}<Btn label onClick={onClose}>Done</Btn></div></Modal>;
}

function FindBox({ b, n, onClose }: { b: Book; n?: MNode; onClose(): void }) {
  const nodes = useW((w) => w.nodes), w = useW((x) => x);
  const [q, setQ] = useState(() => { const s = getSelection()?.toString() ?? ''; return s.length < 60 && !s.includes('\n') && typing(document.activeElement) ? s : ''; }), [to, setTo] = useState(''), [cased, setCased] = useState(false), [whole, setWhole] = useState(false), [where, setWhere] = useState<'book' | 'here'>('book');
  const re = useMemo(() => { if (!q) return null; const x = esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(whole ? `(?<![\\p{L}\\p{N}])${x}(?![\\p{L}\\p{N}])` : x, cased ? 'gu' : 'giu'); }, [q, cased, whole]);
  const pool = useMemo(() => (where === 'here' && n ? [n, ...under(n.id)] : readingOrder(w, b.id).map((x) => x.node)), [where, n, nodes, b.id]);
  const hits = useMemo(() => (re ? pool.flatMap((m) => { const t = plain(m.body), r = new RegExp(re.source.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"'), re.flags); return [...t.matchAll(r)].map((h) => ({ m, a: t.slice(Math.max(0, h.index - 46), h.index).replace(/^\S*\s/, ''), h: h[0], z: t.slice(h.index + h[0].length, h.index + h[0].length + 60) })); }) : []), [re, pool]);
  const swap = () => { if (!re) return; let c = 0; edit('replace', (d) => { for (const m of pool) { const [s, k] = replaceText(m.body, re, esc(to)); if (k) { c += k; d.nodes[m.id].body = s; d.nodes[m.id].words = words(s); } } }); toast(`Replaced ${plural(c, 'time')}.`, { act: { label: 'Undo', run: () => undo() } }); };
  return <Modal width={680} onClose={onClose}><h2>Find and replace</h2><div className="col" style={{ gap: 12, marginTop: 8 }}><Fld label="Find"><input className="line" autoFocus style={{ fontSize: 21 }} value={q} onChange={(e) => setQ(e.target.value)} /></Fld><Fld label="Replace with"><input className="line" style={{ fontSize: 21 }} value={to} onChange={(e) => setTo(e.target.value)} /></Fld>
    <div className="row wrap" style={{ gap: '6px 24px' }}><Choice value={where} options={[['book', 'The whole book'], ['here', 'This page']]} onChange={setWhere} /><label><input type="checkbox" checked={cased} onChange={(e) => setCased(e.target.checked)} /> match capitals</label><label><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> whole words</label></div></div>
    <div className="hitlist">{hits.slice(0, 200).map((h, i) => <button key={i} onClick={() => { onClose(); go({ v: 'write', id: h.m.id }); }}><span className="hint">{nodeTitle(w, h.m)}</span><span>…{h.a}<b className="red">{h.h}</b>{h.z}…</span></button>)}{q && !hits.length && <p className="hint">Not found.</p>}</div>
    <div className="foot"><span className="hint" style={{ marginRight: 'auto' }}>{q ? `Found ${plural(hits.length, 'time')}` : ''}</span><Btn onClick={onClose}>Close</Btn><Btn label disabled={!hits.length} onClick={swap}>Replace all</Btn></div></Modal>;
}
