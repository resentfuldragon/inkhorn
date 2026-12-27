import { useMemo, useState } from 'react';
import type { Entry, FieldDef, FieldValue, Kind } from '../model/types.ts';
import { addEntry, getW, mediaUrl, useW } from '../store/world.ts';
import { askText, go } from '../store/app.ts';
import { newEntry } from '../model/defaults.ts';
import { fmtDate, isDate, toDay } from '../model/calendar.ts';
import { byName, clip, sortKey } from '../model/text.ts';
import { Blank, Btn, Choice, Initial, kindCut, Opening, Sided } from '../ui/kit.tsx';
import { allTags } from '../ui/fields.tsx';

type Mode = 'roll' | 'plates' | 'register';
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private mode */ } return null; };

export async function makeEntry(kind: Kind) {
  const n = kind.name.toLowerCase();
  const name = await askText(`New ${n}`, 'Name', '', 'Add');
  if (name) go({ v: 'entry', id: addEntry(newEntry(kind.id, name)) });
}
export function NewEntryBtn({ kind, label }: { kind: string; label?: boolean }) {
  const k = useW((w) => w.kinds[kind]);
  return k ? <Btn label={label} onClick={() => void makeEntry(k)}>New {k.name.toLowerCase()}</Btn> : null;
}
export function showValue(v: FieldValue, f: FieldDef): string {
  const w = getW();
  if (v == null || v === '') return '';
  if (isDate(v)) return fmtDate(w.calendar, v);
  if (Array.isArray(v)) return v.map((x) => w.entries[x]?.name).filter(Boolean).join(', ');
  if (f.type === 'ref') return w.entries[String(v)]?.name ?? '';
  if (f.type === 'check') return v ? 'Yes' : '';
  if (f.type === 'meter') return `${v} of 10`;
  return String(v);
}

export function KindIndex({ id }: { id: string }) {
  const kind = useW((w) => w.kinds[id]), entries = useW((w) => w.entries), media = useW((w) => w.media), cal = useW((w) => w.calendar);
  const [mode, setMode] = useState<Mode>(() => (keep(`mode-${id}`) as Mode) ?? 'roll');
  const [by, setBy] = useState(() => keep(`by-${id}`) ?? kind?.groupBy ?? 'letter');
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [sort, setSort] = useState<{ f: string; up: boolean }>({ f: 'name', up: true });
  const all = useMemo(() => Object.values(entries).filter((e) => e.kind === id).sort(byName), [entries, id]);
  const list = useMemo(() => all.filter((e) => (!tag || e.tags.includes(tag)) && (!q || `${e.name} ${e.aliases.join(' ')} ${e.epithet}`.toLowerCase().includes(q.toLowerCase()))), [all, q, tag]);
  if (!kind) return <Blank title="This section has been removed" />;
  const groups = groupUp(list, by, kind);
  const tags = allTags(all);
  const cols = kind.fields.filter((f) => f.type !== 'long' && all.some((e) => e.fields[f.id] != null)).slice(0, 6);
  const sorted = mode !== 'register' ? list : [...list].sort((a, b) => {
    const f = cols.find((c) => c.id === sort.f);
    let d = 0;
    if (f) { const x = a.fields[f.id], y = b.fields[f.id]; d = isDate(x) && isDate(y) ? toDay(cal, x) - toDay(cal, y) : x == null ? 1 : y == null ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : showValue(x, f).localeCompare(showValue(y, f)); }
    return (d || byName(a, b)) * (sort.up ? 1 : -1);
  });
  const Th = ({ f, children }: { f: string; children: React.ReactNode }) => <th aria-sort={sort.f === f ? (sort.up ? 'ascending' : 'descending') : 'none'}><button onClick={() => setSort({ f, up: sort.f === f ? !sort.up : true })}>{children}{sort.f === f ? (sort.up ? ' ↓' : ' ↑') : ''}</button></th>;
  return (
    !all.length ? <div className="scroll"><div className="sheet"><Opening title={kind.plural} blue={kind.order % 2 === 0} /><Blank cut={kindCut(id)} title="None yet" actions={<NewEntryBtn kind={id} label />}>{kind.prompts?.length ? `Each ${kind.name.toLowerCase()} gets a page with room for a picture, particulars and prose, and questions to start from, such as: ${kind.prompts[0]}` : 'Each one gets a page of its own, with room for a picture, particulars and prose.'}</Blank></div></div>
      : <Sided title={kind.plural} blue={kind.order % 2 === 0} cut={kindCut(id)} side={<>
          <NewEntryBtn kind={id} label />
          <input className="line" placeholder={all.length > 1 ? `Search ${all.length} ${kind.plural.toLowerCase()}` : 'Search'} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          <Choice label="Show as" value={mode} options={[['roll', 'List'], ['plates', 'Portraits'], ['register', 'Table']]} onChange={(m) => { setMode(m); keep(`mode-${id}`, m); }} />
          {mode !== 'register' && <select className="line" aria-label="Arrange by" value={by} onChange={(e) => { setBy(e.target.value); keep(`by-${id}`, e.target.value); }}><option value="letter">alphabetical</option><option value="tag">by tag</option>{kind.fields.filter((f) => ['select', 'ref', 'refs'].includes(f.type)).map((f) => <option key={f.id} value={f.id}>by {f.label.toLowerCase()}</option>)}</select>}
          {tags.length > 0 && <select className="line" aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">every tag</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
        </>}>
        {!list.length && <p className="dim">Nothing matches. Try fewer letters, or another tag.</p>}
        {mode === 'roll' && <div className="roll">{groups.map(([g, es]) => <section key={g}><h3 className={by === 'letter' ? 'letter' : ''}>{g}</h3>{es.map((e) => <button key={e.id} className="per" onClick={() => go({ v: 'entry', id: e.id })}><b>{e.name}</b>{e.epithet && <i>, {clip(e.epithet, 130)}</i>}</button>)}</section>)}</div>}
        {mode === 'plates' && groups.map(([g, es]) => <section key={g} style={{ marginBottom: 26 }}>{groups.length > 1 && by !== 'letter' && <h3 className="sect">{g}</h3>}<div className="plates" style={{ paddingTop: 2 }}>{es.map((e) => <button key={e.id} className="plate" onClick={() => go({ v: 'entry', id: e.id })}><span className="engr">{e.image && media[e.image] ? <img src={mediaUrl(media[e.image])} alt="" loading="lazy" style={{ objectPosition: '50% 20%' }} /> : <Initial name={e.name} />}</span><span className="cap">{e.name}</span>{e.epithet && <span className="no">{clip(e.epithet, 46)}</span>}</button>)}</div></section>)}
        {mode === 'register' && <div style={{ overflowX: 'auto' }}><table className="reg"><thead><tr><Th f="name">Name</Th>{cols.map((f) => <Th key={f.id} f={f.id}>{f.label}</Th>)}<th>Tags</th></tr></thead><tbody>{sorted.map((e) => <tr key={e.id} className="go" onClick={() => go({ v: 'entry', id: e.id })}><td><button data-peek={e.id}>{e.name}</button></td>{cols.map((f) => <td key={f.id}>{clip(showValue(e.fields[f.id], f), 80)}</td>)}<td className="it dim">{e.tags.join(', ')}</td></tr>)}</tbody></table></div>}
      </Sided>
  );
}
function groupUp(list: Entry[], by: string, kind: Kind): [string, Entry[]][] {
  const w = getW(), m = new Map<string, Entry[]>();
  const put = (k: string, e: Entry) => (m.get(k) ?? m.set(k, []).get(k)!).push(e);
  const f = kind.fields.find((x) => x.id === by);
  for (const e of list) {
    if (by === 'tag') { if (e.tags.length) for (const t of e.tags) put(t, e); else put('Untagged', e); }
    else if (f) { const v = e.fields[f.id]; const ks = Array.isArray(v) ? v.map((x) => w.entries[x]?.name).filter(Boolean) : [showValue(v, f)].filter(Boolean); if (ks.length) for (const k of ks) put(k, e); else put(f.type === 'select' ? 'Unsorted' : 'None given', e); }
    else put((sortKey(e.name).normalize('NFKD')[0] ?? '?').toUpperCase(), e);
  }
  const order = f?.options ?? [];
  const last = (k: string) => (['Untagged', 'Unsorted', 'None given'].includes(k) ? 1 : 0);
  return [...m].sort(([a], [b]) => last(a) - last(b) || (order.length ? order.indexOf(a) - order.indexOf(b) : 0) || a.localeCompare(b));
}
