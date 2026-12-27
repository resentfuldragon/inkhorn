import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Route } from '../model/types.ts';
import { getW, useW, useWorld } from '../store/world.ts';
import { dropToast, go, useApp, type Ask, type Toast } from '../store/app.ts';
import { clip, esc, nodeTitle, plain, sortKey } from '../model/text.ts';
import { ageAt, fmtDate, isDate } from '../model/calendar.ts';
import { statWords } from '../model/sheets.ts';
import { Btn, Modal } from './kit.tsx';
import { Face } from './fields.tsx';

export function Toasts() {
  const t = useApp((s) => s.toasts), top = useWorld((s) => s.undo[s.undo.length - 1]);
  // "Undo" on a slip means the thing the slip is about, so it goes once something else has been done since
  const about = useRef(new Map<number, typeof top>());
  for (const x of t) if (!about.current.has(x.id)) about.current.set(x.id, top);
  const stale = (x: Toast) => /^(Undo|Put it back)$/.test(x.act?.label ?? '') && about.current.get(x.id) !== top;
  if (!t.length) return null;
  return createPortal(<div className="slips" role="status">{t.map((x) => <div key={x.id} className={`slip${x.bad ? ' bad' : ''}`}><span>{x.text}</span>{x.act && !stale(x) && <button className="lnk" onClick={() => { x.act!.run(); dropToast(x.id); }}>{x.act.label}</button>}<button className="faint" aria-label="Dismiss" onClick={() => dropToast(x.id)}>×</button></div>)}</div>, document.body);
}
export function Asking() {
  const a = useApp((s) => s.ask);
  return a ? <AskBox key={a.title} a={a} /> : null;
}
function AskBox({ a }: { a: Ask }) {
  const [v, set] = useState(a.input?.value ?? '');
  const done = (x: string | boolean | null) => { useApp.setState({ ask: null }); a.done(x); };
  return (
    <Modal onClose={() => done(null)} width={460}>
      <form onSubmit={(e) => { e.preventDefault(); done(a.input ? v : true); }}>
        <h2>{a.title}</h2>
        {a.body && <p className="dim" style={{ whiteSpace: 'pre-line' }}>{a.body}</p>}
        {a.input && <label className="fld" style={{ marginTop: 12 }}><span className="cap">{a.input.label}</span><input className="line" autoFocus style={{ fontSize: 20 }} placeholder={a.input.place} value={v} onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} /></label>}
        <div className="foot"><Btn onClick={() => done(null)}>{a.no ?? 'Cancel'}</Btn><Btn label type="submit" disabled={!!a.input && !v.trim()}>{a.yes}</Btn></div>
      </form>
    </Modal>
  );
}
export function Busy() {
  const b = useApp((s) => s.busy);
  return b ? <Modal onClose={() => {}} width={340}><p style={{ fontSize: 20 }}>{b}…</p></Modal> : null;
}

/** Rest the pointer on any linked name and a card for it appears. */
export function Peek() {
  const [p, set] = useState<{ id: string; x: number; y: number; hold?: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const find = (e: Event) => (e.target as Element).closest?.('[data-type=mention],[data-peek]') as HTMLElement | null;
    const over = (e: MouseEvent) => {
      const el = find(e);
      clearTimeout(t);
      if (el && !e.buttons) {
        const id = el.dataset.id ?? el.dataset.peek!, r = el.getClientRects()[0] ?? el.getBoundingClientRect();
        t = setTimeout(() => set({ id, x: r.left, y: r.bottom + 6 }), 380);
      } else if (!box.current?.contains(e.target as Node)) t = setTimeout(() => set((c) => (c?.hold ? c : null)), 220);
    };
    const down = (e: MouseEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      clearTimeout(t);
      const el = find(e);
      if (el?.dataset.type === 'mention') {
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); set(null); go({ v: 'entry', id: el.dataset.id! }); return; }
        const r = el.getClientRects()[0]; set({ id: el.dataset.id!, x: r.left, y: r.bottom + 6, hold: true });
      } else set(null);
    };
    document.addEventListener('mouseover', over); document.addEventListener('mousedown', down, true);
    const off = useApp.subscribe((a, b) => { if (a.route !== b.route) { clearTimeout(t); set(null); } });
    return () => { document.removeEventListener('mouseover', over); document.removeEventListener('mousedown', down, true); clearTimeout(t); off(); };
  }, []);
  const e = useW((w) => (p ? w.entries[p.id] : undefined)), cal = useW((w) => w.calendar), kind = useW((w) => (e ? w.kinds[e.kind]?.name : ''));
  if (!p || !e) return null;
  const born = e.fields.born ?? e.fields.founded, died = e.fields.died ?? e.fields.ruined ?? e.fields.ended;
  const age = !isDate(died) ? ageAt(cal, born, cal.now) : null;
  const dates = e.kind === 'event' ? fmtDate(cal, e.fields.start as never) : e.kind !== 'character' ? [isDate(born) && `founded ${fmtDate(cal, born)}`, isDate(died) && `${e.kind === 'faction' ? 'dissolved' : 'ruined'} ${fmtDate(cal, died)}`].filter(Boolean).join(', ') : [isDate(born) && `b. ${fmtDate(cal, born)}`, isDate(died) && `d. ${fmtDate(cal, died)}`, age != null && age >= 0 && `aged ${age}`].filter(Boolean).join(', ');
  const up = p.y + 230 > innerHeight;
  const txt = clip(plain(e.body).replace(/\n/g, ' '), 210);
  return createPortal(<div ref={box} className="peek" style={{ left: Math.min(p.x, innerWidth - 340), ...(up ? { bottom: innerHeight - p.y + 32 } : { top: p.y }) }}><div className="leaf">
    <Face e={e} size={74} /><div><h5>{e.name}</h5><div className="it dim" style={{ fontSize: 15.5, lineHeight: 1.25 }}>{e.epithet || kind}</div>{dates && <div className="faint" style={{ fontSize: 15 }}>{dates}</div>}</div>
    {txt && <div className="txt">{txt}</div>}
    <button className="lnk" style={{ gridColumn: '1 / -1', fontSize: 15.5 }} onClick={() => { set(null); go({ v: 'entry', id: e.id }); }}>Open its page</button>
  </div></div>, document.body);
}

interface Hit { route: Route; title: string; kind: string; sub?: string; score: number }
export const PLACES: [string, Route, string][] = [
  ['Title page', { v: 'home' }, ''], ['Timeline', { v: 'timeline' }, 'chart annals history'], ['Calendar', { v: 'calendar' }, 'months moons'], ['Maps', { v: 'maps' }, 'atlas'], ['Relationships', { v: 'webs' }, 'web graph'], ['Family trees', { v: 'family' }, 'pedigree'], ['Boards', { v: 'boards' }, 'whiteboard moodboard'],
  ['Manuscript', { v: 'write' }, 'write chapters scenes'], ['Plot grid', { v: 'plot' }, 'threads outline'], ['Appearances', { v: 'concordance' }, 'concordance'], ['Art and pictures', { v: 'plates' }, 'gallery images plates'], ['Sketchbook', { v: 'sketch' }, 'draw paint'],
  ['Notes', { v: 'notes' }, ''], ['Languages', { v: 'tongues' }, 'conlang dictionary'], ['Dice and tables', { v: 'oracle' }, 'names generator random'], ['Stat sheets', { v: 'sheets' }, 'character sheet abilities powers levels skills rpg attributes hit points'], ['Errata', { v: 'errata' }, 'contradictions mistakes check continuity consistency'], ['Branching tales', { v: 'tales' }, 'dialogue conversation choices twine ink quest gamebook'], ['Progress', { v: 'ledger' }, 'word count goals'], ['Import and export', { v: 'press' }, 'pdf word docx odt epub backup'], ['Settings', { v: 'settings' }, 'theme font calendar kinds'],
];
export function Finder() {
  const open = useApp((s) => s.finder);
  return open ? <FinderBox /> : null;
}
function FinderBox() {
  const w = useWorld((s) => s.world)!;
  const [q, setQ] = useState(''), [at, setAt] = useState(0);
  const texts = useMemo(() => {
    const out: { route: Route; title: string; kind: string; text: string; sub: string; bias: number }[] = [];
    for (const [t, route, more] of PLACES) out.push({ route, title: t, kind: 'section', text: more, sub: '', bias: 0 });
    for (const k of Object.values(w.kinds)) if (!k.hidden) out.push({ route: { v: 'kind', id: k.id }, title: k.plural, kind: 'section', text: k.name, sub: '', bias: 0 });
    for (const e of Object.values(w.entries)) out.push({ route: { v: 'entry', id: e.id }, title: e.name || 'Unnamed', kind: w.kinds[e.kind]?.name.toLowerCase() ?? '', text: [e.aliases.join(', '), e.epithet, e.tags.join(', '), plain(e.body), plain(e.secret), ...Object.values(e.fields).filter((v): v is string => typeof v === 'string'), ...statWords(e.stats)].filter(Boolean).join(' · '), sub: e.epithet, bias: 3 });
    for (const n of Object.values(w.nodes)) out.push({ route: { v: 'write', id: n.id }, title: nodeTitle(w, n), kind: n.kind, text: [n.synopsis, plain(n.body), n.notes].join(' · '), sub: n.synopsis, bias: 1 });
    for (const n of Object.values(w.notes)) out.push({ route: { v: 'notes', id: n.id }, title: n.title || 'Untitled note', kind: 'note', text: plain(n.body), sub: '', bias: 1 });
    for (const m of Object.values(w.maps)) out.push({ route: { v: 'map', id: m.id }, title: m.name, kind: 'map', text: [m.note, ...m.labels.map((l) => l.text), ...m.pins.map((p) => p.name)].join(' · '), sub: '', bias: 2 });
    for (const m of Object.values(w.boards)) out.push({ route: { v: 'boards', id: m.id }, title: m.name, kind: 'board', text: m.items.map((i) => i.text).join(' · '), sub: '', bias: 1 });
    for (const m of Object.values(w.tongues)) out.push({ route: { v: 'tongues', id: m.id }, title: m.name, kind: 'language', text: m.words.map((x) => `${x.word} ${x.meaning}`).join(' · '), sub: '', bias: 1 });
    for (const s of Object.values(w.sheets)) out.push({ route: { v: 'sheets', id: s.id }, title: s.name, kind: 'stat sheet', text: s.stats.map((d) => d.name).join(' · '), sub: '', bias: 1 });
    for (const t of Object.values(w.tales)) out.push({ route: { v: 'tales', id: t.id }, title: t.name, kind: 'tale', text: Object.values(t.nodes).flatMap((n) => [n.title, n.text, ...n.choices.map((c) => c.text)]).join(' · '), sub: '', bias: 1 });
    return out;
  }, [w]);
  const hits = useMemo<Hit[]>(() => {
    const s = q.trim().toLowerCase();
    if (!s) return texts.filter((t) => t.kind === 'section').slice(0, 40).map((t) => ({ ...t, score: 0 }));
    return texts.map((t) => {
      const ti = t.title.toLowerCase(), i = ti.indexOf(s), j = i < 0 || t.kind !== 'section' ? t.text.toLowerCase().indexOf(s) : -1;
      if (i < 0 && j < 0) return null;
      const cut = j >= 0 && i < 0 ? t.text.slice(Math.max(0, j - 50), j + s.length + 90) : '';
      const sub = cut ? `${j > 50 ? '…' : ''}${esc(cut).replace(new RegExp(esc(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), (m) => `<b>${m}</b>`)}` : esc(t.sub);
      return { route: t.route, title: t.title, kind: t.kind, sub, score: (i === 0 ? 100 : i > 0 ? 60 : 10) + t.bias + (ti === s ? 50 : 0) };
    }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.score - a.score || sortKey(a.title).localeCompare(sortKey(b.title))).slice(0, 50);
  }, [q, texts]);
  const pick = (h: Hit) => { useApp.setState({ finder: false }); go(h.route); };
  return (
    <Modal onClose={() => useApp.setState({ finder: false })} width={660}>
      <div className="finder"><input className="line" autoFocus aria-label="Find" placeholder="Find a name, a place, a line you wrote" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(hits.length - 1, a + 1)); }
        if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
        if (e.key === 'Enter' && hits[at]) { e.preventDefault(); pick(hits[at]); }
      }} />
        <div className="hits">{hits.map((h, i) => <button key={JSON.stringify(h.route)} className={i === at ? 'at' : ''} ref={i === at ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} onMouseMove={() => at !== i && setAt(i)} onClick={() => pick(h)}><span className="k">{h.kind === 'section' ? '' : h.kind}</span>{h.title}{h.sub && <span className="s" dangerouslySetInnerHTML={{ __html: h.sub }} />}</button>)}
          {!hits.length && <p className="hint" style={{ padding: 12 }}>“{q}” isn’t in {getW().meta.title}.</p>}</div>
      </div>
    </Modal>
  );
}
