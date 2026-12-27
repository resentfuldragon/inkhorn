import { useMemo, useState } from 'react';
import { addEntry, useW } from '../store/world.ts';
import { go, toast } from '../store/app.ts';
import { newEntry } from '../model/defaults.ts';
import { byOrder, countNames, nameMatcher, nodeTitle, num, numbering, readingOrder } from '../model/text.ts';
import { phrases, strangers, wordCounts } from '../model/usage.ts';
import { Banded, Blank, Btn, Choice, useMenu } from '../ui/kit.tsx';
import { EntLink } from '../ui/fields.tsx';

export function Concordance() {
  const w = useW((x) => x), shelf = Object.values(w.books).sort(byOrder), [book, setBook] = useState(shelf[0]?.id ?? ''), [tab, setTab] = useState<'who' | 'words' | 'lost'>('who'), [kind, setKind] = useState('character'), [small, setSmall] = useState(false), [show, menu] = useMenu();
  const nodes = useMemo(() => readingOrder(w, book).map((x) => x.node).filter((n) => n.words), [w.nodes, book]), bodies = useMemo(() => nodes.map((n) => n.body), [nodes]);
  const no = useMemo(() => numbering(w, book), [w.nodes, book]);
  const grid = useMemo(() => {
    const es = Object.values(w.entries), m = nameMatcher(es), cols = nodes.map((n) => ({ n, c: countNames(n.body, m) }));
    const rows = es.filter((e) => e.kind === kind).map((e) => ({ e, cells: cols.map(({ n, c }) => ({ c: c.get(e.id) ?? 0, pov: n.pov === e.id, here: n.place === e.id })) })).map((r) => ({ ...r, total: r.cells.reduce((a, x) => a + x.c, 0), any: r.cells.filter((x) => x.c || x.pov || x.here).length })).filter((r) => r.any).sort((a, b) => b.total - a.total);
    return { cols, rows, missing: es.filter((e) => e.kind === kind && !rows.some((r) => r.e.id === e.id)) };
  }, [w.entries, nodes, kind]);
  const known = useMemo(() => new Set([...Object.values(w.entries).flatMap((e) => [e.name, ...e.aliases]).map((x) => x.toLowerCase()), ...w.calendar.months.map((m) => m.name.toLowerCase()), ...w.calendar.weekdays.map((d) => d.toLowerCase())].filter(Boolean)), [w.entries, w.calendar]);
  const lost = useMemo(() => (tab === 'lost' ? strangers(bodies, known) : []), [tab, bodies, known]), freq = useMemo(() => (tab === 'words' ? wordCounts(bodies, small).slice(0, 240) : []), [tab, bodies, small]), said = useMemo(() => (tab === 'words' ? phrases(bodies).slice(0, 60) : []), [tab, bodies]);
  const chap = (id: string) => { const n = w.nodes[id]; return n.kind === 'scene' && n.parent && w.nodes[n.parent] ? n.parent : id; };
  const spans: { id: string; n: number }[] = []; for (const { n } of grid.cols) { const c = chap(n.id), l = spans[spans.length - 1]; if (l?.id === c) l.n++; else spans.push({ id: c, n: 1 }); }
  return (
    <div className="scroll"><div className="sheet">
      <Banded title="Appearances" cut="appearances" at="50% 42%"><Choice value={tab} options={[['who', 'Appearances'], ['words', 'Words & phrases'], ['lost', 'Names without a page']]} onChange={setTab} />
        {shelf.length > 1 && <select className="line" aria-label="Book" value={book} onChange={(e) => setBook(e.target.value)}>{shelf.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>}
        {tab === 'who' && <select className="line" style={{ width: 170 }} aria-label="Which kind" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.values(w.kinds).filter((k) => !k.hidden).sort(byOrder).map((k) => <option key={k.id} value={k.id}>{k.plural.toLowerCase()}</option>)}</select>}
        {tab === 'words' && <label><input type="checkbox" checked={small} onChange={(e) => setSmall(e.target.checked)} /> count the, and, of…</label>}</Banded>
      {!nodes.length ? <Blank title="Nothing written yet" actions={<Btn label onClick={() => go({ v: 'write' })}>Go to the manuscript</Btn>}>Once there is some text in the book, this page reads it for you.</Blank>
        : tab === 'who' ? (grid.rows.length ? <><div className="plotwrap"><table className="conc"><thead><tr><th />{spans.map((s, i) => <th key={i} colSpan={s.n} title={nodeTitle(w, w.nodes[s.id], no)}><button onClick={() => go({ v: 'write', id: s.id })}>{w.nodes[s.id].kind === 'chapter' ? no.get(s.id) : '·'}</button></th>)}<th className="r">times</th></tr></thead>
          <tbody>{grid.rows.map((r) => <tr key={r.e.id}><td><EntLink id={r.e.id} /></td>{r.cells.map((c, i) => <td key={i} className={i && chap(grid.cols[i].n.id) !== chap(grid.cols[i - 1].n.id) ? 'edge' : ''}>{(c.c > 0 || c.pov || c.here) && <button title={`${nodeTitle(w, grid.cols[i].n, no)}: ${c.c ? `named ${c.c}×` : ''}${c.pov ? ' tells it' : ''}${c.here ? ' set here' : ''}`} aria-label={`${r.e.name} in ${nodeTitle(w, grid.cols[i].n, no)}, ${c.c} times`} onClick={() => go({ v: 'write', id: grid.cols[i].n.id })}><svg width="22" height="22" viewBox="-11 -11 22 22">{(c.pov || c.here) && <circle r="9.500" fill="none" stroke="var(--rubric)" strokeWidth="1.300" />}<circle r={c.c ? Math.min(7.500, 1.900 + Math.sqrt(c.c) * 1.250) : 0} fill="var(--ink)" /></svg></button>}</td>)}<td className="r">{num(r.total)}</td></tr>)}</tbody></table></div>
          <p className="hint" style={{ marginTop: 12 }}>A larger spot means named more often. A red ring marks {kind === 'place' ? 'the setting' : 'whoever tells the scene'}. Columns are scenes, numbered by chapter.</p>
          {grid.missing.length > 0 && <p style={{ marginTop: 12 }}><span className="faint it">Never named in this book: </span>{grid.missing.slice(0, 40).map((e, i) => <span key={e.id}>{i > 0 && ', '}<EntLink id={e.id} /></span>)}.</p>}</> : <Blank title="None of them are named yet">Names and other names are found in the text by themselves. You don’t have to link them.</Blank>)
        : tab === 'words' ? <div className="usage"><section><h3 className="sect">Most used words</h3><ol className="freq">{freq.map(([x, n]) => <li key={x}><span>{x}</span><span className="gap" /><span className="faint">{num(n)}</span></li>)}</ol></section><section><h3 className="sect">Repeated phrases</h3>{said.length ? <ul>{said.map(([x, n]) => <li key={x} style={{ display: 'flex' }}><span className="it">{x}</span><span className="gap" /><span className="faint">{n}</span></li>)}</ul> : <p className="hint">No phrase appears three times.</p>}</section></div>
        : lost.length ? <table className="reg"><thead><tr><th>Name</th><th className="r">Times</th><th>First seen</th><th /></tr></thead><tbody>{lost.slice(0, 120).map((x) => <tr key={x.name}><td>{x.name}</td><td className="r">{x.n}</td><td className="dim it" style={{ maxWidth: 420 }}>…{x.near}…</td><td><button className="lnk quiet" onClick={(e) => show(e, Object.values(w.kinds).filter((k) => !k.hidden).sort(byOrder).map((k) => ({ label: `as a ${k.name.toLowerCase()}`, run: () => { const id = addEntry(newEntry(k.id, x.name)); toast(`${x.name} now has a page.`, { act: { label: 'Open it', run: () => go({ v: 'entry', id }) } }); } })))}>add</button></td></tr>)}</tbody></table> : <Blank title="None missing">Every name in the text already has a page.</Blank>}
    </div>{menu}</div>
  );
}
