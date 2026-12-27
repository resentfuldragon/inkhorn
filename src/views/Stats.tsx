// Stat sheets: the one on an entry's page, and the page where sheets are designed and people compared.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Entry, Id, StatDef, StatRow, Stats, StatSheet, StatType, StatValue } from '../model/types.ts';
import { edit, forget, getW, undo, useW } from '../store/world.ts';
import { askText, confirm, during, go, toast } from '../store/app.ts';
import { bridge } from '../store/bridge.ts';
import { uid } from '../model/id.ts';
import { byName, byOrder, clip, fileName, plural } from '../model/text.ts';
import { callOf, follow, hasDice, isPool, isRows, moveTo, newSheet, readSteps, reckon, rollFor, saying, sheetJson, STARTERS, tell, tellMore, typed, untouched, writeSteps, type Worked } from '../model/sheets.ts';
import { readStats, statsCsv } from '../io/stats.ts';
import { Banded, Blank, Btn, Choice, Fld, Ico, Lnk, Num, Text, useMenu, type MenuItem } from '../ui/kit.tsx';
import { DelIco, EntLink, EntryPicker } from '../ui/fields.tsx';

const nOf = (r: Worked | undefined) => (r && 'n' in r ? r.n : undefined);
const blurOnEnter = (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); } };

/** The sheet itself. It is handed a set of values and says what changed, so it can also be tried out while it is being designed. */
export function SheetGrid({ s, st, change }: { s: StatSheet; st: Stats; change(fn: (st: Stats) => void, key: string): void }) {
  const got = useMemo(() => reckon(s, st), [s, st]), [open, setOpen] = useState<Id | null>(null), [rolled, setRolled] = useState<{ id: string; of: string; r: Worked } | null>(null);
  const set = (d: StatDef, v: StatValue | undefined) => change((x) => { if (v === undefined || v === '') delete x.v[d.id]; else x.v[d.id] = v; }, d.id);
  const roll = (of: string, src: string, d?: StatDef) => setRolled({ id: uid(5), of, r: rollFor(s, st, src, d) });
  return <>
    <div className="statgrid">{s.stats.map((d) => {
      if (d.type === 'heading') return <h4 key={d.id} className="stathead">{d.name}</h4>;
      if (d.type === 'list') return <Rows key={d.id} d={d} rows={isRows(st.v[d.id]) ? (st.v[d.id] as StatRow[]) : []} set={(r) => set(d, r.length ? r : undefined)} roll={(r) => roll(r.name || d.name, r.much)} />;
      const v = st.v[d.id], n = nOf(got.get(d.id)), own = st.more?.[d.id], words = typeof v === 'string' && typeof typed(v) !== 'number' && (d.type !== 'worked' || n == null), says = words ? '' : saying(d, d.type === 'number' && v == null && d.from == null ? undefined : n);
      const wide = (d.dots ?? 0) > 6 || d.type === 'words' || d.type === 'degree' || d.type === 'pool' || words || own != null || !!says || open === d.id;
      return <div key={d.id} className={`stat ${d.type}${wide ? ' wide' : ''}`} role="group" aria-label={d.name}>
        <span className="nm">{d.name}</span>
        <div className="val"><Value d={d} v={v} got={got.get(d.id)} words={words} set={(x) => set(d, x)} />
          {d.roll && hasDice(d.roll) && !words && <button className="hint die" title={`Roll ${d.roll}`} onClick={() => roll(d.name, d.roll!, d)}>roll</button>}
          {says && own == null && <p className="says">{says}</p>}
          {own != null || open === d.id ? <Text area className="line more" autoFocus={open === d.id} aria-label={`More about ${d.name}`} placeholder="How far it goes, where it stops, what it looks like when they use it" value={own ?? ''} onChange={(t) => change((x) => { if (t) (x.more ??= {})[d.id] = t; else if (x.more) delete x.more[d.id]; }, `${d.id}m`)} onDone={() => setOpen(null)} />
            : <button className="hint addmore" title="Say what this means, in words" onClick={() => setOpen(d.id)}>{d.type === 'words' || words ? 'say more' : 'in words'}</button>}</div>
      </div>;
    })}</div>
    {rolled && <p className="rolledline" key={rolled.id} aria-live="polite">{'n' in rolled.r ? <>{rolled.of}: <b>{rolled.r.n}</b>{rolled.r.dice && <span className="hint"> with {rolled.r.dice}</span>}</> : <span className="red it">{rolled.of} can’t be rolled. {rolled.r.err}.</span>}</p>}
  </>;
}
function Value({ d, v, got, words, set }: { d: StatDef; v: StatValue | undefined; got?: Worked; words: boolean; set(v: StatValue | undefined): void }) {
  const n = nOf(got), err = got && 'err' in got ? got.err : '';
  switch (d.type) {
    case 'tick': return <input type="checkbox" aria-label={d.name} checked={!!v} onChange={(e) => set(e.target.checked || undefined)} />;
    case 'worked': return n != null && !(got as { own?: true }).own ? <span className="big" title={d.sum}>{n}</span> : <Text area className={`line ${words ? 'phrase' : 'big'}`} aria-label={d.name} title={`${err ? `${err}, so this` : 'This'} can’t be worked out. Write it in yourself.`} placeholder="–" value={v == null || typeof v === 'object' ? '' : String(v)} onChange={(t) => set(typed(t))} onKeyDown={blurOnEnter} />;
    case 'degree': return <Degree d={d} v={typeof v === 'string' ? v : ''} set={set} />;
    case 'words': return <Text area className="line phrase" aria-label={d.name} placeholder="in your own words" value={v == null || typeof v === 'object' ? '' : String(v)} onChange={(t) => set(t)} onKeyDown={blurOnEnter} />;
    case 'pool': {
      const p = isPool(v) ? v : {}, full = n ?? 0, now = p.now ?? full, put = (q: typeof p) => { const x = { ...p, ...q }; if (x.now == null) delete x.now; if (x.full == null) delete x.full; set(Object.keys(x).length ? x : undefined); };
      return <><span className="poolnum"><Num title={`${d.name} now`} width={54} value={p.now} onChange={(now) => put({ now })} empty={() => put({ now: undefined })} place={n == null ? '–' : String(full)} /><span className="of">of</span>{d.sum?.trim() && n != null && !(got as { own?: true }).own ? <span className="big" title={d.sum}>{n}</span> : <Num title={`${d.name} when full`} width={54} value={p.full} onChange={(x) => put({ full: x })} empty={() => put({ full: undefined })} place={d.sum?.trim() ? '–' : String(d.from ?? 0)} />}</span>
        <span className="poolbar" aria-hidden><i style={{ width: `${full > 0 ? Math.max(0, Math.min(1, now / full)) * 100 : 0}%` }} /></span></>;
    }
    default: {
      const step = (e: React.KeyboardEvent<HTMLElement>) => { blurOnEnter(e); if (words || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return; e.preventDefault(); set((typeof v === 'number' ? v : d.from ?? 0) + (e.key === 'ArrowUp' ? 1 : -1)); };
      const dots = d.dots && !words ? <span className="dots" role="group" aria-label={`${d.name}, ${n ?? 0} of ${d.dots}`}>{Array.from({ length: d.dots }, (_x, i) => <button key={i} aria-label={`${i + 1}`} aria-pressed={i < (n ?? 0)} onClick={() => set(v === i + 1 ? i : i + 1)} />)}</span> : null;
      return <>{dots}<Text area className={`line ${words ? 'phrase' : dots ? 'small' : 'big'}`} aria-label={d.name} title={words ? undefined : 'A number, or say it in words'} placeholder={d.from != null ? String(d.from) : '–'} value={v == null || typeof v === 'object' ? '' : String(v)} onChange={(t) => set(typed(t))} onKeyDown={step} /></>;
    }
  }
}
/** A rung on a ladder of words. Anything else can be written instead. */
function Degree({ d, v, set }: { d: StatDef; v: string; set(v: string | undefined): void }) {
  const l = d.steps ?? [], at = l.findIndex((x) => x.say === v), own = !!v && at < 0;
  return <><select className="line phrase" aria-label={d.name} value={own ? '\u0001' : v} onChange={async (e) => { if (e.target.value !== '\u0001' && e.target.value !== '\u0002') { set(e.target.value || undefined); return; } const t = await askText(d.name, 'In your own words', own ? v : '', 'Write it', 'Strong enough to demolish walls'); if (t) set(t); }}>
    <option value="">not said</option>{l.map((x) => <option key={x.say} value={x.say}>{x.say}</option>)}{own && <option value={'\u0001'}>{v}</option>}<option value={'\u0002'}>something else…</option></select>
    {at >= 0 && <span className="dots rungs" aria-label={`${at + 1} of ${l.length}`} role="img">{l.map((x, i) => <i key={x.say} className={i <= at ? 'on' : ''} />)}</span>}</>;
}
function Rows({ d, rows, set, roll }: { d: StatDef; rows: StatRow[]; set(r: StatRow[]): void; roll(r: StatRow): void }) {
  const [fresh, setFresh] = useState<Id | null>(null), put = (i: number, p: Partial<StatRow>) => set(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const add = () => { const r = { id: uid(6), name: '', much: '', note: '' }; setFresh(r.id); set([...rows, r]); };
  return <div className="statrows" role="group" aria-label={d.name}><h4>{d.name}<button onClick={add}>add</button></h4>
    <ul>{rows.map((r, i) => <li key={r.id}><div className="one"><Text className="line nm" autoFocus={fresh === r.id} aria-label={`${d.name}, ${i + 1}`} placeholder="Name" value={r.name} onChange={(name) => put(i, { name })} /><Text area className="line phrase" aria-label={`How much of ${r.name || 'it'}`} placeholder="a number, dice, or how strong it is in words" value={r.much} onChange={(much) => put(i, { much })} onKeyDown={blurOnEnter} />{hasDice(r.much) && <button className="hint" onClick={() => roll(r)}>roll</button>}<DelIco title={`Remove ${r.name || 'this'}`} onClick={() => set(rows.filter((x) => x.id !== r.id))} /></div>
      <Text area className="line more" aria-label={`More about ${r.name || 'it'}`} placeholder="what it does, its limits, what it costs" value={r.note} onChange={(note) => put(i, { note })} /></li>)}</ul></div>;
}

const starterItems = (use: (s: StatSheet) => void): MenuItem[] => STARTERS.map((x, i) => ({ label: `${x.name}`, note: x.note, sep: i === 0, run: () => use(newSheet(x.name, Date.now(), x.lines)) }));
const addTo = (ids: Id[], s: StatSheet, isNew: boolean) => edit('stat sheet', (w) => { if (isNew) w.sheets[s.id] = s; const old = new Set<Id>(); for (const id of ids) { const e = w.entries[id]; if (e) { if (e.stats) old.add(e.stats.sheet); e.stats = moveTo(e.stats && JSON.parse(JSON.stringify(e.stats)), e.stats && w.sheets[e.stats.sheet], s); e.updated = Date.now(); } }
  // a starter that was only being tried on, and never changed, isn't left lying about
  for (const o of old) if (o !== s.id && w.sheets[o] && untouched(w.sheets[o]) && !Object.values(w.entries).some((e) => e.stats?.sheet === o)) delete w.sheets[o]; });
/** Puts a different sheet on a page, and says so if some of what was written has no line to go to. */
const swap = (e: Entry, s: StatSheet, isNew: boolean) => {
  const n = (x?: Stats) => new Set([...Object.keys(x?.v ?? {}), ...Object.keys(x?.more ?? {})]).size, was = n(e.stats);
  addTo([e.id], s, isNew);
  const lost = was - n(getW().entries[e.id]?.stats);
  if (lost > 0) toast(`${plural(lost, 'line')} had no place on the new sheet and ${lost === 1 ? 'was' : 'were'} left behind.`, { act: { label: 'Undo', run: () => undo() } });
};
/** The stat sheet on somebody's page, or the way to one. */
export function StatBlock({ e }: { e: Entry }) {
  const sheets = useW((w) => w.sheets), list = Object.values(sheets).sort(byOrder), s = e.stats && sheets[e.stats.sheet], [show, menu] = useMenu();
  const names = new Set(list.map((x) => x.name));
  const choices = (): MenuItem[] => [...list.filter((x) => x.id !== s?.id).map((x) => ({ label: x.name, run: () => swap(e, x, false) })), ...starterItems((x) => swap(e, x, true)).filter((x) => !names.has(x.label)), { label: 'Design one from nothing…', sep: true, run: async () => { const n = await askText('A new stat sheet', 'Name', '', 'Begin', 'Warriors of the north'); if (n) { const x = newSheet(n, Date.now()); swap(e, x, true); go({ v: 'sheets', id: x.id }); } } }];
  if (!s || !e.stats) return <p style={{ marginTop: 10 }}><Lnk quiet onClick={(ev) => show(ev, choices())}>Add a stat sheet</Lnk>{menu}</p>;
  const change = (fn: (st: Stats) => void, k: string) => edit('stats', (w) => { const x = w.entries[e.id]; if (x?.stats) { fn(x.stats); x.updated = Date.now(); } }, { key: `${e.id}s${k}` });
  return <section className="statblock"><h3 className="sect">{s.name}<span className="row" style={{ gap: 16 }}><button onClick={() => go({ v: 'sheets', id: s.id })}>change what’s on it</button><button onClick={(ev) => show(ev, [
    ...choices().map((c, i) => (i ? c : { ...c, sep: false })), { label: 'Rub everything out', sep: true, run: () => { change((x) => { x.v = {}; delete x.more; }, 'clear'); toast('Rubbed out.', { act: { label: 'Put it back', run: () => undo() } }); } },
    { label: 'Take the sheet off this page', bad: true, run: () => { edit('take off stat sheet', (w) => { delete w.entries[e.id].stats; }); toast('The stat sheet was taken off.', { act: { label: 'Put it back', run: () => undo() } }); } }])}>more</button></span></h3>
    {s.stats.length ? <SheetGrid key={s.id} s={s} st={e.stats} change={change} /> : <p className="hint">There is nothing on this sheet yet. <button className="lnk quiet" onClick={() => go({ v: 'sheets', id: s.id })}>Design it</button></p>}{menu}</section>;
}

export function StatSheets({ id }: { id?: string }) {
  const sheets = useW((w) => w.sheets), entries = useW((w) => w.entries), kinds = useW((w) => w.kinds), list = Object.values(sheets).sort(byOrder), s = (id && sheets[id]) || list[0], [show, menu] = useMenu();
  const [tab, setTab] = useState<'who' | 'what'>(() => (s && !Object.values(entries).some((e) => e.stats?.sheet === s.id) ? 'what' : 'who'));
  const [pick, setPick] = useState<{ x: number; y: number } | null>(null);
  const put = (x: StatSheet) => { edit('new stat sheet', (w) => { w.sheets[x.id] = x; }); go({ v: 'sheets', id: x.id }); setTab('what'); };
  const blank = async () => { const n = await askText('A new stat sheet', 'Name', '', 'Begin', 'Warriors of the north'); if (n) put(newSheet(n, Date.now())); };
  const news = (): MenuItem[] => [...starterItems(put).map((x) => ({ ...x, sep: false })), { label: 'An empty sheet…', sep: true, run: () => void blank() }];
  const who = useMemo(() => (s ? Object.values(entries).filter((e): e is Entry & { stats: Stats } => e.stats?.sheet === s.id).sort(byName) : []), [entries, s?.id]);
  if (!s) return <div className="scroll"><div className="sheet"><Banded title="Stat sheets" cut="stats" at="50% 32%" /><Blank title="None yet" actions={<><Btn label onClick={(e) => show(e, news())}>Begin with one of these</Btn><Btn onClick={() => void blank()}>Design one from nothing</Btn></>}>What people, creatures and things are capable of. An ability can be a number, a row of dots, a step on a ladder you make up, or simply written down: “strong enough to demolish walls”. Design a sheet once, and use it on as many pages as you like.</Blank>{menu}</div></div>;
  const save = (ext: string, name: string, data: string) => void bridge.saveFile(`${fileName(s.name)}.${ext}`, [{ name, extensions: [ext] }], data).then((p) => { if (p) toast(`Saved to ${p}`); });
  const bring = () => during('Reading', async () => { const [f] = await bridge.openFiles([{ name: 'Table', extensions: ['csv', 'tsv'] }], false); if (!f) return; const r = readStats(getW(), s, new TextDecoder().decode(f.data)); if (!r.n) throw new Error('Nobody in that table is on this sheet. The first column should be their names.'); edit('stats from a table', (w) => { for (const [i, st] of r.found) w.entries[i].stats = st; }); toast(`${plural(r.n, 'page')} brought up to date${r.missing.length ? `. Not on this sheet: ${clip(r.missing.join(', '), 90)}` : ''}.`, { act: { label: 'Undo', run: () => undo() } }); });
  const more: MenuItem[] = [
    { label: 'Rename…', run: async () => { const n = await askText('Rename this sheet', 'Name', s.name); if (n) edit('rename', (w) => { w.sheets[s.id].name = n; }); } },
    { label: 'Make a copy', run: () => put({ ...structuredClone(s), id: uid(), name: `${s.name} (copy)`, order: Date.now() }) },
    { label: 'Export as a table…', note: '.csv', sep: true, run: () => save('csv', 'Table', statsCsv(s, who)) }, { label: 'Export for a game engine…', note: '.json', run: () => save('json', 'JSON', sheetJson(s, who.map((e) => ({ id: e.id, name: e.name, kind: kinds[e.kind]?.name ?? '', stats: e.stats })))) }, { label: 'Bring the table back in…', note: '.csv', run: () => void bring() },
    { label: 'Remove this sheet', bad: true, sep: true, run: async () => { if (who.length && !(await confirm('Remove this sheet?', `It is on ${plural(who.length, 'page')}, and what is written on it there goes too. The pages stay.`, 'Remove it'))) return; edit(`remove ${s.name}`, (w) => { delete w.sheets[s.id]; forget(w, s.id); for (const e of Object.values(w.entries)) if (e.stats?.sheet === s.id) delete e.stats; }); go({ v: 'sheets' }, true); toast(`${s.name} was removed.`, { act: { label: 'Put it back', run: () => undo() } }); } },
  ];
  const kindsHere = Object.values(kinds).filter((k) => !k.hidden && Object.values(entries).some((e) => e.kind === k.id && !e.stats)).sort(byOrder).slice(0, 12);
  return <div className="scroll"><div className="sheet"><Banded title={list.length > 1 ? 'Stat sheets' : s.name} cut="stats" at="50% 32%">
    <Choice value={tab} options={[['who', 'Everyone on it'], ['what', 'What’s on it']]} onChange={setTab} />
    {list.length > 1 && <select className="line" style={{ width: 200 }} aria-label="Which sheet" value={s.id} onChange={(e) => go({ v: 'sheets', id: e.target.value }, true)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
    <Lnk quiet onClick={(e) => show(e, news())}>new sheet</Lnk><Lnk quiet onClick={(e) => show(e, more)}>more</Lnk></Banded>
    {tab === 'what' ? <Design key={s.id} s={s} /> : <><div className="row" style={{ gap: 18, margin: '4px 0 12px' }}><Btn small onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPick({ x: r.left, y: r.bottom + 4 }); }}>Add someone</Btn>{kindsHere.length > 0 && <Lnk quiet onClick={(e) => show(e, kindsHere.map((k) => { const l = Object.values(entries).filter((x) => x.kind === k.id && !x.stats); return { label: `All ${k.plural.toLowerCase()} without a sheet`, note: String(l.length), run: () => addTo(l.map((x) => x.id), s, false) }; }))}>add many</Lnk>}</div>
      {who.length ? <Compare s={s} who={who} /> : <p className="dim">Nobody has this sheet yet. Add someone here, or choose “Add a stat sheet” on their own page.</p>}</>}
    {pick && <EntryPicker {...pick} omit={who.map((e) => e.id)} onClose={() => setPick(null)} onPick={(i) => addTo([i], s, false)} />}{menu}</div></div>;
}

/** Everyone side by side. Numbers can be changed here, and the foot of the table shows how they spread. */
function Compare({ s, who }: { s: StatSheet; who: (Entry & { stats: Stats })[] }) {
  const [sort, setSort] = useState<{ d: Id; up: boolean }>({ d: '', up: true });
  const cols = s.stats.filter((d) => d.type !== 'heading'), got = useMemo(() => new Map(who.map((e) => [e.id, reckon(s, e.stats)])), [s, who]);
  const num = (e: Entry & { stats: Stats }, d: StatDef) => (tell(d, e.stats, got.get(e.id)!) === '' ? undefined : nOf(got.get(e.id)!.get(d.id)));
  const by = cols.find((d) => d.id === sort.d), rows = [...who].sort((a, b) => {
    if (!by) return byName(a, b) * (sort.up ? 1 : -1);
    const x = num(a, by), y = num(b, by), p = tell(by, a.stats, got.get(a.id)!), q = tell(by, b.stats, got.get(b.id)!);
    if (!p || !q) return p ? -1 : q ? 1 : byName(a, b); // blanks last, whichever way it runs
    return (x != null && y != null ? x - y : x != null ? -1 : y != null ? 1 : p.localeCompare(q)) * (sort.up ? 1 : -1) || byName(a, b);
  });
  const nums = (d: StatDef) => (d.type === 'words' || d.type === 'tick' || d.type === 'list' ? [] : who.map((e) => num(e, d)).filter((n): n is number => n != null));
  const head = (d: Id, t: string) => <th key={d} aria-sort={sort.d === d ? (sort.up ? 'ascending' : 'descending') : 'none'}><button onClick={() => setSort({ d, up: sort.d === d ? !sort.up : !d })}>{t}{sort.d === d ? (sort.up ? ' ↓' : ' ↑') : ''}</button></th>;
  const foot = (name: string, f: (n: number[]) => number) => <tr><td>{name}</td>{cols.map((d) => { const n = nums(d); return <td key={d.id} className="r">{n.length > 1 ? Math.round(f(n) * 10) / 10 : ''}</td>; })}</tr>;
  if (!cols.length) return <p className="dim">There is nothing on this sheet to compare yet. Add lines to it under “What’s on it”.</p>;
  return <div style={{ overflowX: 'auto' }}><table className="reg compare"><thead><tr>{head('', 'Name')}{cols.map((d) => head(d.id, d.short || d.name))}</tr></thead>
    <tbody>{rows.map((e) => <tr key={e.id}><td><EntLink id={e.id} /></td>{cols.map((d) => { const t = tell(d, e.stats, got.get(e.id)!), m = tellMore(d, e.stats, got.get(e.id)!), n = num(e, d);
      return <td key={d.id} className={n != null && d.type !== 'list' && d.type !== 'degree' && d.type !== 'tick' ? 'r' : ''} title={m || (t.length > 60 ? t : undefined)}>{d.type === 'number' ? <Text area className={typeof e.stats.v[d.id] === 'string' ? 'cell said' : 'cell'} onKeyDown={blurOnEnter} aria-label={`${e.name}, ${d.name}`} placeholder={d.from != null ? String(d.from) : ''} value={e.stats.v[d.id] == null ? '' : String(e.stats.v[d.id])} onChange={(x) => edit('stats', (w) => { const z = w.entries[e.id].stats!, q = typed(x); if (q === undefined) delete z.v[d.id]; else z.v[d.id] = q; w.entries[e.id].updated = Date.now(); }, { key: `${e.id}c${d.id}` })} /> : clip(t, 60)}</td>; })}</tr>)}</tbody>
    {who.length > 1 && cols.some((d) => nums(d).length > 1) && <tfoot>{foot('lowest', (n) => Math.min(...n))}{foot('average', (n) => n.reduce((a, b) => a + b, 0) / n.length)}{foot('highest', (n) => Math.max(...n))}</tfoot>}</table></div>;
}

const TYPES: [StatType, string, string][] = [
  ['number', 'a number, or words', 'Type a figure, or say it in words instead'], ['words', 'words only', 'A phrase, with room to go into detail'], ['degree', 'a step on a ladder', 'One of a few phrases you put in order'],
  ['pool', 'so much of so many', 'Hit points, mana, ammunition'], ['worked', 'worked out from others', 'A sum'], ['tick', 'yes or no', ''], ['list', 'a list', 'Powers, skills, attacks, things carried'], ['heading', 'a heading', ''],
];
function Design({ s }: { s: StatSheet }) {
  const [id, setId] = useState<Id | null>(s.stats[0]?.id ?? null), d = s.stats.find((x) => x.id === id), [st, setSt] = useState<Stats>({ sheet: s.id, v: {} });
  const set = (fn: (x: StatSheet) => void, k?: string) => edit('stat sheet', (w) => { const x = w.sheets[s.id]; if (x) fn(x); }, { key: k && `${s.id}${k}` });
  const add = () => { const n: StatDef = { id: uid(6), name: '', type: d?.type ?? 'number', ...(d?.type === 'number' ? { from: d.from, dots: d.dots, roll: d.roll } : {}) }; for (const k of ['from', 'dots', 'roll'] as const) if (n[k] == null) delete n[k]; set((x) => { const i = x.stats.findIndex((q) => q.id === id); x.stats.splice(i < 0 ? x.stats.length : i + 1, 0, n); }); setId(n.id); };
  const move = (by: number) => set((x) => { const i = x.stats.findIndex((q) => q.id === id), j = i + by; if (i >= 0 && j >= 0 && j < x.stats.length) x.stats.splice(j, 0, ...x.stats.splice(i, 1)); });
  const drop = () => { if (!d) return; const i = s.stats.indexOf(d), used = Object.values(getW().entries).filter((e) => e.stats?.v[d.id] != null || e.stats?.more?.[d.id]).length; edit(`remove ${d.name || 'line'}`, (w) => { const x = w.sheets[s.id]; x.stats = x.stats.filter((q) => q.id !== d.id); for (const e of Object.values(w.entries)) if (e.stats?.sheet === s.id) { delete e.stats.v[d.id]; if (e.stats.more) delete e.stats.more[d.id]; } }); setId(s.stats[i + 1]?.id ?? s.stats[i - 1]?.id ?? null); toast(`${d.name || 'The line'} was removed${used ? ` from ${plural(used, 'page')}` : ''}.`, { act: { label: 'Put it back', run: () => undo() } }); };
  const i = d ? s.stats.indexOf(d) : -1;
  return <div className="kindset"><div><ul>{s.stats.map((x) => <li key={x.id}><button aria-pressed={x.id === id} className={x.type === 'heading' ? 'it red' : ''} onClick={() => setId(x.id)}>{x.name || <span className="faint">unnamed</span>}</button></li>)}</ul><p style={{ marginTop: 12 }}><Btn small onClick={add}>Add a line</Btn></p></div>
    <div className="col" style={{ gap: 26 }}>{d ? <Line key={d.id} s={s} d={d} set={set} first={!i} last={i === s.stats.length - 1} move={move} drop={drop} /> : <p className="dim">Each line of a sheet is one thing to say about someone: an ability, a power, a number, a list of what they carry.</p>}
      {s.stats.length > 0 && <section className="statblock"><h3 className="sect">Try it out<button onClick={() => setSt({ sheet: s.id, v: {} })}>start again</button></h3><p className="hint">Nothing typed here is kept.</p><SheetGrid s={s} st={st} change={(fn) => setSt((x) => { const y = structuredClone(x); fn(y); return y; })} /></section>}</div></div>;
}
function Line({ s, d, set, first, last, move, drop }: { s: StatSheet; d: StatDef; set(fn: (x: StatSheet) => void, k?: string): void; first: boolean; last: boolean; move(by: number): void; drop(): void }) {
  const put = (p: Partial<StatDef>, k?: string) => set((x) => { const q = x.stats.find((y) => y.id === d.id); if (!q) return; Object.assign(q, p); for (const n of Object.keys(p) as (keyof StatDef)[]) if (q[n] === undefined || (q[n] === '' && n !== 'name')) delete q[n]; }, k && `${d.id}${k}`);
  const was = useRef({ name: d.name, short: d.short }), renamed = () => { const w = was.current; was.current = { name: d.name, short: d.short }; if (w.name !== d.name || w.short !== d.short) set((x) => follow(x, d.id, w)); };
  const got = useMemo(() => reckon(s, { v: {} }), [s]), r = got.get(d.id), trial = useMemo(() => (d.roll ? rollFor(s, { v: {} }, d.roll, d) : null), [s, d]);
  const others = s.stats.filter((x) => x.id !== d.id && x.name.trim() && !['heading', 'words'].includes(x.type));
  const say = TYPES.find((t) => t[0] === d.type)![2], numeric = d.type === 'number' || d.type === 'worked';
  const into = (k: 'sum' | 'roll', x: StatDef) => put({ [k]: `${(d[k] ?? '').trimEnd()}${d[k]?.trim() ? ' ' : ''}${callOf(x)}` });
  const names = (k: 'sum' | 'roll') => others.length > 0 && <p className="calls"><span className="hint">put in</span> {others.map((x) => <button type="button" key={x.id} className="ent" onClick={() => into(k, x)}>{x.short || x.name}</button>)}</p>;
  return <section><div className="row wrap" style={{ gap: '14px 22px', alignItems: 'flex-end' }}><Fld label="Name" style={{ flex: '2 1 190px' }}><Text value={d.name} autoFocus={!d.name} onChange={(name) => put({ name }, 'n')} onDone={renamed} placeholder="Strength" /></Fld>{d.type !== 'heading' && <Fld label="Short for sums and tables" style={{ width: 150 }}><Text value={d.short ?? ''} onChange={(short) => put({ short }, 's')} onDone={renamed} placeholder="STR" /></Fld>}
      <Fld label="How it is written" style={{ width: 210 }}><select className="line" value={d.type} onChange={(e) => put({ type: e.target.value as StatType })}>{TYPES.map(([t, n]) => <option key={t} value={t}>{n}</option>)}</select></Fld></div>
    {say && <p className="hint" style={{ marginTop: 6 }}>{say}.</p>}
    <div className="col" style={{ gap: 14, marginTop: 14 }}>
      {(d.type === 'number' || d.type === 'pool') && <div className="row" style={{ gap: 26 }}>{!(d.type === 'pool' && d.sum?.trim()) && <Fld label="Starts at"><Num width={80} title="Starts at" value={d.from} onChange={(from) => put({ from }, 'f')} empty={() => put({ from: undefined }, 'f')} /></Fld>}{d.type === 'number' && <Fld label="Draw as"><select className="line" value={d.dots ?? 0} onChange={(e) => put({ dots: Number(e.target.value) || undefined })}><option value={0}>a figure</option>{[3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => <option key={n} value={n}>{n} dots</option>)}</select></Fld>}</div>}
      {(d.type === 'worked' || d.type === 'pool') && <div><Fld label={d.type === 'pool' ? 'Its size, if that is worked out' : 'The sum'} hint="Add, take away, * and /, brackets, and floor, ceil, round, min, max, or if(Level >= 5, 3, 2)"><Text value={d.sum ?? ''} onChange={(sum) => put({ sum }, 'u')} placeholder="10 + floor(Strength / 2)" /></Fld>{names('sum')}{d.sum?.trim() && r && ('err' in r ? <p className="red it">{r.err}.</p> : <p className="hint">On an empty sheet this comes to {r.n}.</p>)}</div>}
      {numeric && <div><Fld label="What to roll for it" hint="Such as 1d20 + this, where “this” is the number itself"><Text value={d.roll ?? ''} onChange={(roll) => put({ roll }, 'r')} placeholder="nothing" /></Fld>{d.roll?.trim() && <>{names('roll')}{trial && 'err' in trial && <p className="red it">{trial.err}.</p>}{trial && 'n' in trial && !hasDice(d.roll) && <p className="red it">There are no dice in this.</p>}</>}</div>}
      {(d.type === 'degree' || numeric) && <Steps d={d} sheet={s.id} />}</div>
    <div className="row" style={{ gap: 18, marginTop: 16 }}><Ico small n="up" title="Move up" disabled={first} onClick={() => move(-1)} /><span className="flipped"><Ico small n="up" title="Move down" disabled={last} onClick={() => move(1)} /></span><Lnk quiet onClick={drop}>remove this line</Lnk></div></section>;
}
/** The rungs, or the words for numbers. Kept back until the writer is done, so half a phrase never replaces a whole one on somebody's page. */
function Steps({ d, sheet }: { d: StatDef; sheet: Id }) {
  const ladder = d.type === 'degree', old = writeSteps(d.steps, ladder), box = useRef<HTMLTextAreaElement>(null), last = useRef(old);
  const save = () => {
    const t = box.current?.value ?? last.current;
    if (t === last.current) return;
    last.current = t;
    edit('stat sheet', (w) => {
      const q = w.sheets[sheet]?.stats.find((x) => x.id === d.id), next = readSteps(t, ladder), was = q?.steps ?? [];
      if (!q) return;
      // the same number of rungs means some were reworded, and whoever stood on them still does
      if (ladder && was.length === next.length) for (const e of Object.values(w.entries)) { const v = e.stats?.sheet === sheet ? e.stats.v[d.id] : undefined, i = was.findIndex((x) => x.say === v); if (i >= 0) e.stats!.v[d.id] = next[i].say; }
      if (next.length) q.steps = next; else delete q.steps;
    });
  };
  const keep = useRef(save); keep.current = save;
  useEffect(() => { if (old !== last.current) { last.current = old; if (box.current) box.current.value = old; } }, [old]);
  const node = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => { node.current = box.current; return () => { box.current ??= node.current; keep.current(); }; }, []);
  return <Fld label={ladder ? 'The ladder, from least to most' : 'In words, from each number upwards'} hint={ladder ? 'One step to a line' : 'One to a line, the number first. The highest one reached is shown beside the figure.'}>
    <textarea ref={box} className="line rows" rows={ladder ? 6 : 4} defaultValue={old} onBlur={save} placeholder={ladder ? 'Ordinary\nCan lift an ox\nStrong enough to demolish walls' : '1 feeble\n10 ordinary\n18 strong enough to demolish walls'} /></Fld>;
}
