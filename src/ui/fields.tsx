import { useMemo, useRef, useState } from 'react';
import type { Entry, FieldDef, Id, WDate } from '../model/types.ts';
import { addEntry, edit, getW, mediaUrl, setField, useW } from '../store/world.ts';
import { go } from '../store/app.ts';
import { newEntry, RELATIONS } from '../model/defaults.ts';
import { eraOf, fmtDate, isDate, monthDays } from '../model/calendar.ts';
import { byName, byOrder, clip } from '../model/text.ts';
import { Fld, Ico, Initial, Num, Pop, Text } from './kit.tsx';

export function Face({ e, size = 40 }: { e: Entry; size?: number }) {
  const m = useW((w) => (e.image ? w.media[e.image] : undefined));
  return m ? <img src={mediaUrl(m)} alt="" style={{ width: size, height: size, objectFit: 'cover', objectPosition: '50% 22%', filter: 'sepia(.15)' }} /> : <Initial name={e.name} size={size} />;
}
export function EntLink({ id, children }: { id: Id; children?: React.ReactNode }) {
  const e = useW((w) => w.entries[id]);
  return e ? <button type="button" className="ent" data-peek={id} onClick={() => go({ v: 'entry', id })}>{children ?? e.name}</button> : <span className="hint">missing</span>;
}

/** Search the codex and pick one, or make a new one on the spot. */
export function EntryPicker({ x, y, kind, omit, onPick, onClose, noNew }: { x: number; y: number; kind?: Id; omit?: Id[]; onPick(id: Id): void; onClose(): void; noNew?: boolean }) {
  const entries = useW((w) => w.entries), kinds = useW((w) => w.kinds);
  const [q, setQ] = useState(''), [at, setAt] = useState(0);
  const hits = useMemo(() => {
    const s = q.toLowerCase().trim();
    return Object.values(entries).filter((e) => (!kind || e.kind === kind) && !omit?.includes(e.id) && (!s || [e.name, ...e.aliases].some((n) => n.toLowerCase().includes(s))))
      .sort((a, b) => (s ? Number(b.name.toLowerCase().startsWith(s)) - Number(a.name.toLowerCase().startsWith(s)) : 0) || byName(a, b)).slice(0, 60);
  }, [entries, q, kind, omit]);
  const make = q.trim() && !noNew && !hits.some((h) => h.name.toLowerCase() === q.trim().toLowerCase());
  const mk = kind ?? 'character';
  const pick = (i: number) => {
    if (i < hits.length) onPick(hits[i].id);
    else if (make) onPick(addEntry(newEntry(mk, q.trim())));
    else return;
    onClose();
  };
  return (
    <Pop x={x} y={y} onClose={onClose} style={{ width: 290 }}>
      <div style={{ padding: '2px 14px 8px' }}><input className="line" autoFocus placeholder={kind ? `Find in ${kinds[kind]?.plural.toLowerCase() ?? 'codex'}` : 'Find by name'} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => {
        const n = hits.length + (make ? 1 : 0);
        if (e.key === 'ArrowDown') { e.preventDefault(); setAt((a) => Math.min(n - 1, a + 1)); }
        if (e.key === 'ArrowUp') { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); }
        if (e.key === 'Enter') { e.preventDefault(); pick(at); }
      }} /></div>
      {hits.map((h, i) => <button key={h.id} className={i === at ? 'at' : ''} ref={i === at ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} onClick={() => pick(i)}><span className="grow clip">{h.name}</span>{!kind && <span className="hint">{kinds[h.kind]?.name.toLowerCase()}</span>}</button>)}
      {make && <button className={at === hits.length ? 'at' : ''} onClick={() => pick(hits.length)}><span>Add “{q.trim()}” <span className="hint">as a new {kinds[mk]?.name.toLowerCase()}</span></span></button>}
      {!hits.length && !make && <div className="none hint">{q ? 'Nobody and nothing by that name.' : `No ${kind ? kinds[kind]?.plural.toLowerCase() : 'entries'} yet. Type a name to add one.`}</div>}
    </Pop>
  );
}
export function RefField({ value, kind, many, onChange, omit, place }: { value: Id | Id[] | undefined; kind?: Id; many?: boolean; onChange(v: Id | Id[] | undefined): void; omit?: Id[]; place?: string }) {
  const entries = useW((w) => w.entries);
  const ids = (Array.isArray(value) ? value : value ? [value] : []).filter((i) => entries[i]);
  const [at, open] = useState<{ x: number; y: number } | null>(null);
  const b = useRef<HTMLButtonElement>(null);
  const show = () => { const r = b.current!.getBoundingClientRect(); open({ x: r.left, y: r.bottom + 3 }); };
  return (
    <div style={{ borderBottom: '1px dotted var(--ink3)', padding: '2px 0 3px', display: 'flex', flexWrap: 'wrap', gap: '0 6px', alignItems: 'baseline' }}>
      {ids.map((i, n) => <span key={i} style={{ whiteSpace: 'nowrap' }}><EntLink id={i} /><button type="button" className="faint" title={`Remove ${entries[i].name}`} aria-label={`Remove ${entries[i].name}`} style={{ padding: '0 3px', fontSize: 13 }} onClick={() => onChange(many ? ids.filter((x) => x !== i) : undefined)}>×</button>{many && n < ids.length - 1 ? ',' : ''}</span>)}
      <button type="button" ref={b} className="hint" onClick={show}>{ids.length ? (many ? 'add' : 'change') : place ?? 'choose'}</button>
      {at && <EntryPicker {...at} kind={kind} omit={[...(omit ?? []), ...ids]} onClose={() => open(null)} onPick={(id) => onChange(many ? [...ids, id] : id)} />}
    </div>
  );
}

export function DateField({ value, onChange, autoFocus }: { value: WDate | undefined; onChange(v: WDate | undefined): void; autoFocus?: boolean }) {
  const cal = useW((w) => w.calendar);
  const [open, setOpen] = useState(!!autoFocus);
  const box = useRef<HTMLSpanElement>(null);
  if (!open) return <button type="button" className="line" style={{ textAlign: 'left' }} onClick={() => setOpen(true)}>{value ? fmtDate(cal, value) : <span className="hint">set a date</span>}</button>;
  const era = value ? eraOf(cal, value.y) : cal.eras[cal.eras.length - 1] ?? null;
  const eras = [...cal.eras].sort((a, b) => a.start - b.start);
  const first = eras[0];
  // years are typed as the reader would say them, within an era or before the first
  const shown = value ? (era ? value.y - era.start + 1 : first ? first.start - value.y : value.y) : undefined;
  const toY = (n: number, id: string) => { const e = eras.find((x) => x.id === id); return e ? n + e.start - 1 : first ? first.start - n : n; };
  const set = (p: Partial<WDate>) => onChange({ ...(value ?? { y: cal.now?.y ?? 1 }), ...p });
  return (
    <span className="row tight wrap" ref={box} style={{ alignItems: 'baseline' }} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setTimeout(() => { if (!box.current?.contains(document.activeElement)) setOpen(false); }, 120); }}>
      <Num title="Day" width={38} min={1} max={value?.m ? monthDays(cal, value.y, value.m) : 99} value={value?.d} onChange={(d) => set({ d, m: value?.m ?? 1 })} empty={() => value && set({ d: undefined })} />
      <select className="line" aria-label="Month" style={{ width: 104 }} value={value?.m ?? ''} onChange={(e) => set(e.target.value ? { m: Number(e.target.value) } : { m: undefined, d: undefined })}><option value="">month</option>{cal.months.map((m, i) => <option key={i} value={i + 1}>{m.name}</option>)}</select>
      <input className="line" type="number" aria-label="Year" placeholder="year" style={{ width: 62 }} autoFocus defaultValue={shown} key={`${era?.id ?? ''}`} onChange={(e) => { if (e.target.value !== '') set({ y: toY(Math.round(Number(e.target.value)), era?.id ?? (value ? '' : '')) }); }} />
      {(eras.length > 1 || first?.abbr) && <select className="line" aria-label="Era" style={{ width: 'auto', minWidth: 70 }} value={era?.id ?? ''} onChange={(e) => set({ y: toY(shown ?? 1, e.target.value) })}><option value="">before {first.abbr || first.name}</option>{eras.map((x) => <option key={x.id} value={x.id}>{x.abbr || x.name}</option>)}</select>}
      <label className="hint" style={{ whiteSpace: 'nowrap' }}><input type="checkbox" checked={!!value?.circa} disabled={!value} onChange={(e) => set({ circa: e.target.checked || undefined })} /> about</label>
      {value && <button type="button" className="hint" onClick={() => { onChange(undefined); setOpen(false); }}>clear</button>}
    </span>
  );
}

export function Meter({ value, onChange }: { value: number; onChange(n: number): void }) {
  return <span className="row tight" role="group" aria-label="Rating">{Array.from({ length: 10 }, (_, i) => <button type="button" key={i} title={`${i + 1} of 10`} aria-label={`${i + 1} of 10`} aria-pressed={i < value} onClick={() => onChange(value === i + 1 ? 0 : i + 1)} style={{ width: 12, height: 19, border: '1px solid var(--ink2)', background: i < value ? 'repeating-linear-gradient(48deg, var(--ink2) 0 1.5px, transparent 1.5px 3px), var(--well)' : undefined }} />)}</span>;
}

export function FieldInput({ e, f }: { e: Entry; f: FieldDef }) {
  const v = e.fields[f.id];
  const set = (x: Entry['fields'][string]) => setField(e.id, f.id, x);
  switch (f.type) {
    case 'text': return <Text area value={String(v ?? '')} onChange={(x) => set(x.replace(/\s*\n\s*/g, ' '))} onKeyDown={(k) => { if (k.key === 'Enter') { k.preventDefault(); k.currentTarget.blur(); } }} />;
    case 'long': return <Text area value={String(v ?? '')} onChange={set} placeholder={f.hint} />;
    case 'number': return <Num value={typeof v === 'number' ? v : undefined} onChange={set} empty={() => set(undefined)} title={f.label} />;
    case 'meter': return <div style={{ padding: '3px 0' }}><Meter value={Number(v ?? 0)} onChange={(n) => set(n || undefined)} /></div>;
    case 'date': return <DateField value={isDate(v) ? v : undefined} onChange={set} />;
    case 'check': return <input type="checkbox" checked={!!v} onChange={(x) => set(x.target.checked || undefined)} />;
    case 'select': return <select className="line" value={String(v ?? '')} onChange={(x) => set(x.target.value)}><option value="">not said</option>{(f.options ?? []).map((o) => <option key={o}>{o}</option>)}{!!v && !f.options?.includes(String(v)) && <option>{String(v)}</option>}</select>;
    case 'ref': return <RefField value={v as string | undefined} kind={f.kind} onChange={set} omit={[e.id]} />;
    case 'refs': return <RefField many value={v as string[] | undefined} kind={f.kind} onChange={set} omit={[e.id]} />;
  }
}
/** Filled fields are always shown; empty ones wait behind a link so the page isn't a form. */
export function Particulars({ e }: { e: Entry }) {
  const kind = useW((w) => w.kinds[e.kind]), lanes = useW((w) => w.lanes);
  const [all, setAll] = useState(false);
  const full = (f: FieldDef) => { const v = e.fields[f.id]; return !(v == null || v === '' || (Array.isArray(v) && !v.length)); };
  const some = kind.fields.filter(full), core = kind.fields.slice(0, 5);
  const show = all ? kind.fields : kind.fields.filter((f) => full(f) || core.includes(f));
  return (
    <section className="parts"><h4 className="">Particulars<button onClick={() => setAll(!all)}>{all ? 'fewer' : `all ${kind.fields.length}`}</button></h4>
      {show.map((f) => <div key={f.id}>{f.type === 'long' || f.type === 'text' || f.type === 'number' || f.type === 'select' ? <Fld label={f.label}><FieldInput e={e} f={f} /></Fld> : <><span className="fld"><span className="cap">{f.label}</span></span><FieldInput e={e} f={f} /></>}</div>)}
      {e.kind === 'event' && <Fld label="Timeline"><select className="line" value={String(e.fields.lane ?? '')} onChange={(x) => setField(e.id, 'lane', x.target.value)}>{Object.values(lanes).sort(byOrder).map((l, i) => <option key={l.id} value={i === 0 ? '' : l.id}>{l.name}</option>)}</select></Fld>}
      {!all && some.length < kind.fields.length && <button className="hint" onClick={() => setAll(true)}>{kind.fields.length - show.length} more to fill in</button>}
    </section>
  );
}

export function Tags({ value, onChange, known }: { value: string[]; onChange(v: string[]): void; known: string[] }) {
  const [v, set] = useState('');
  const add = (s: string) => { const t = s.trim().replace(/,$/, ''); if (t && !value.includes(t)) onChange([...value, t]); set(''); };
  return (
    <div className="tags">
      {value.map((t) => <button type="button" key={t} className="t" title={`Remove “${t}”`} onClick={() => onChange(value.filter((x) => x !== t))}>{t}</button>)}
      <input className="line" placeholder="add a tag" list="tags-known" value={v} onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : set(e.target.value))} onBlur={() => add(v)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(v); } if (e.key === 'Backspace' && !v && value.length) onChange(value.slice(0, -1)); }} />
      <datalist id="tags-known">{known.filter((k) => !value.includes(k)).map((k) => <option key={k} value={k} />)}</datalist>
    </div>
  );
}
export const allTags = (e: Entry[]) => [...new Set(e.flatMap((x) => x.tags))].sort();

/** Pick or invent how two things are related. Returns through onSave; the relation may already exist. */
export function saveRelation(a: Id, b: Id, label: string, x: { back?: string; tone?: string; note?: string; secret?: boolean } = {}, id?: Id) {
  const known = RELATIONS.find((r) => r[0] === label) ?? RELATIONS.find((r) => r[1] === label);
  const back = x.back ?? (known ? (known[0] === label ? known[1] : known[0]) : label);
  const rid = id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  edit('relation', (w) => { w.relations[rid] = { id: rid, a, b, label, back, tone: (x.tone ?? known?.[2] ?? 'other') as never, note: x.note ?? '', ...(x.secret ? { secret: true } : {}) }; });
  return rid;
}
export function sumUp(e: Entry, n = 110): string { return clip(e.epithet || '', n); }
export function KindSelect({ value, onChange }: { value: string; onChange(v: string): void }) {
  const kinds = useW((w) => w.kinds);
  return <select className="line" value={value} onChange={(e) => onChange(e.target.value)}>{Object.values(kinds).sort(byOrder).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>;
}
export const DelIco = ({ onClick, title = 'Remove' }: { onClick(): void; title?: string }) => <Ico small n="cross" title={title} onClick={onClick} />;
export const nameOf = (id: Id | undefined) => (id ? getW().entries[id]?.name ?? '' : '');
