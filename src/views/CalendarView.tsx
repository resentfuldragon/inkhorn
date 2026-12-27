import { useMemo, useState } from 'react';
import type { Calendar, WDate } from '../model/types.ts';
import { addEntry, edit, getW, useW } from '../store/world.ts';
import { askText, go } from '../store/app.ts';
import { defaultCalendar, newEntry } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { baseYear, fmtDate, fmtYear, isDate, monthDays, moonPhase, phaseName, seasonAt, toDay, toDayEnd, weekday } from '../model/calendar.ts';
import { plural } from '../model/text.ts';
import { Btn, Cut, Fld, Ico, Lnk, Modal, Num, Opening, Text, useMenu } from '../ui/kit.tsx';
import { DateField, DelIco } from '../ui/fields.tsx';

export function CalendarView() {
  const cal = useW((w) => w.calendar), entries = useW((w) => w.entries), nodes = useW((w) => w.nodes);
  const [at, setAt] = useState<{ y: number; m: number }>(() => ({ y: cal.now?.y ?? 1, m: cal.now?.m ?? 1 }));
  const [shape, setShape] = useState(false);
  const [show, menu] = useMenu();
  const M = Math.max(1, cal.months.length), m = Math.min(at.m, M), n = monthDays(cal, at.y, m), first = toDay(cal, { y: at.y, m, d: 1 }), lead = weekday(cal, first), cols = Math.max(1, cal.weekdays.length || 7);
  const step = (k: number) => setAt((a) => { const t = (a.y * M + Math.min(a.m, M) - 1) + k; return { y: Math.floor(t / M), m: ((t % M) + M) % M + 1 }; });
  const days = useMemo(() => {
    const out = new Map<number, { id: string; name: string; scene?: boolean; on?: boolean }[]>();
    const put = (d: number, x: { id: string; name: string; scene?: boolean; on?: boolean }) => { if (d >= first && d < first + n) (out.get(d) ?? out.set(d, []).get(d)!).push(x); };
    for (const e of Object.values(entries)) {
      if (e.kind === 'event' && isDate(e.fields.start) && e.fields.start.m) { const a = toDay(cal, e.fields.start), b = isDate(e.fields.end) ? toDayEnd(cal, e.fields.end) : a; if (e.fields.start.d || b > a) for (let d = Math.max(a, first); d <= Math.min(b, first + n - 1); d++) put(d, { id: e.id, name: e.name, on: d > a && d > first && (d - first + lead) % cols > 0 }); } // named again at the head of each week
      const born = e.fields.born;
      if (e.kind === 'character' && isDate(born) && born.m === m && born.d && born.y <= at.y) put(first + born.d - 1, { id: e.id, name: born.y === at.y ? `${e.name} is born` : `${e.name} turns ${at.y - born.y}` });
    }
    for (const s of Object.values(nodes)) if (s.when?.d) put(toDay(cal, s.when), { id: s.id, name: s.title || 'Untitled', scene: true });
    return out;
  }, [entries, nodes, cal, first, n, m, at.y, lead, cols]);
  const vague = Object.values(entries).filter((e) => e.kind === 'event' && isDate(e.fields.start) && e.fields.start.y === at.y && (!e.fields.start.m || (e.fields.start.m === m && !e.fields.start.d && !e.fields.end)));
  const today = cal.now ? toDay(cal, cal.now) : null;
  const season = seasonAt(cal, { y: at.y, m, d: Math.ceil(n / 2) });
  const add = async (d: WDate) => { const name = await askText(fmtDate(cal, d), 'What happens on this day', '', 'Add'); if (name) addEntry(newEntry('event', name, { fields: { start: d } })); };
  return (
    <div className="scroll"><div className="sheet wide">
      <div className="banded" style={{ marginBottom: 14 }}><div><Opening title={cal.months[m - 1]?.name ?? ''} sub={<>{fmtYear(cal, at.y)}{season && `, ${season.toLowerCase()}`}</>} blue={m % 2 === 0} />
      <div className="controls">
        <span className="row tight"><button className="turnb" aria-label="Previous month" onClick={() => step(-1)}>☜</button><button className="turnb" aria-label="Next month" onClick={() => step(1)}>☞</button></span>
        <span className="row tight" style={{ alignItems: 'baseline' }}><select className="line" style={{ width: 130 }} aria-label="Month" value={m} onChange={(e) => setAt({ ...at, m: Number(e.target.value) })}>{cal.months.map((x, i) => <option key={i} value={i + 1}>{x.name}</option>)}</select><button className="hint" title="Back ten years" onClick={() => setAt({ ...at, y: at.y - 10 })}>−10</button><button className="hint" title="Back a year" onClick={() => setAt({ ...at, y: at.y - 1 })}>−1</button><span>year</span><button className="hint" title="On a year" onClick={() => setAt({ ...at, y: at.y + 1 })}>+1</button><button className="hint" title="On ten years" onClick={() => setAt({ ...at, y: at.y + 10 })}>+10</button></span>
        <span className="row tight"><span className="hint">the present is</span><span style={{ minWidth: 130 }}><DateField value={cal.now} onChange={(now) => edit('present day', (w) => { w.calendar.now = now; }, { key: 'now' })} /></span>{cal.now && <Lnk quiet onClick={() => setAt({ y: cal.now!.y, m: cal.now!.m ?? 1 })}>go there</Lnk>}</span>
        <Btn small onClick={() => setShape(true)}>Change this calendar</Btn>
      </div></div><Cut band n="calendar" at="50% 20%" /></div>
      <div className="month" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }, (_, i) => <div key={i} className="wd clip">{cal.weekdays[i] ?? ''}</div>)}
        {Array.from({ length: cal.weekdays.length ? lead : 0 }, (_, i) => <div key={`l${i}`} className="day off" />)}
        {Array.from({ length: n }, (_, i) => {
          const d = first + i, date = { y: at.y, m, d: i + 1 }, list = days.get(d) ?? [];
          return <div key={d} className={`day${d === today ? ' now' : ''}`} onDoubleClick={() => void add(date)} onContextMenu={(e) => show(e, [{ label: 'Add an event here', run: () => void add(date) }, { label: 'Make this the present day', run: () => edit('present day', (w) => { w.calendar.now = date; }) }], 'point')}>
            <div className="dn"><b>{i + 1}</b><span className="moons">{cal.moons.map((o, k) => <Moon key={k} p={moonPhase(o, d)} was={moonPhase(o, d - 1)} name={o.name} color={o.color} />)}</span></div>
            {list.slice(0, 4).map((x) => x.on ? <button key={x.id} className="on" title={x.name} aria-label={x.name} data-peek={x.id} onClick={() => go({ v: 'entry', id: x.id })} /> : <button key={x.id} className={`clip${x.scene ? ' it' : ''}`} data-peek={x.scene ? undefined : x.id} onClick={() => go(x.scene ? { v: 'write', id: x.id } : { v: 'entry', id: x.id })}>{x.name}</button>)}{list.length > 4 && <span className="hint">and {list.length - 4} more</span>}
          </div>;
        })}
      </div>
      {vague.length > 0 && <p className="dim" style={{ marginTop: 14 }}><span className="red it">Sometime in this {vague.some((e) => (e.fields.start as WDate).m) ? 'month or year' : 'year'}: </span>{vague.map((e, i) => <span key={e.id}>{i > 0 && '; '}<button className="ent" data-peek={e.id} onClick={() => go({ v: 'entry', id: e.id })}>{e.name}</button></span>)}.</p>}
      <p className="hint" style={{ marginTop: 10 }}>Double-click a day to add an event. {cal.name}: {plural(M, 'month')}, {plural(baseYear(cal), 'day')} to the year.</p>
      {shape && <Shape onClose={() => setShape(false)} />}{menu}
    </div></div>
  );
}
/** Only the four turning points of each moon are drawn, on the day they fall. */
function Moon({ p, was, name, color }: { p: number; was: number; name: string; color: string }) {
  const q = Math.floor(p * 4), hit = Math.floor(was * 4) !== q;
  if (!hit) return null;
  const r = 6.500;
  return <svg width="17" height="17" viewBox="-8.500 -8.500 17 17" role="img" aria-label={`${name}: ${phaseName(q / 4)}`}><title>{name}: {phaseName(q / 4).toLowerCase()}</title><circle r={r} fill={q === 2 ? color : '#17130d'} stroke="var(--ink)" />{q === 1 && <path d={`M0 ${-r}A${r} ${r} 0 0 1 0 ${r}z`} fill={color} />}{q === 3 && <path d={`M0 ${-r}A${r} ${r} 0 0 0 0 ${r}z`} fill={color} />}</svg>;
}

const PRESETS: [string, () => Partial<Calendar>][] = [
  ['Our own calendar', () => { const { months, weekdays, leap, moons, seasons } = defaultCalendar(); return { months, weekdays, leap, moons, seasons }; }],
  ['Twelve even months of thirty', () => ({ months: Array.from({ length: 12 }, (_, i) => ({ name: `${['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'][i]} Month`, days: 30 })), weekdays: ['Oneday', 'Twoday', 'Threeday', 'Fourday', 'Fiveday', 'Restday'], leap: null, moons: [{ name: 'Moon', period: 30, offset: 0, color: '#efe6cc' }], seasons: [{ name: 'Spring', m: 1, d: 1 }, { name: 'Summer', m: 4, d: 1 }, { name: 'Autumn', m: 7, d: 1 }, { name: 'Winter', m: 10, d: 1 }] })],
  ['Thirteen moons', () => ({ months: ['Wolf', 'Snow', 'Sap', 'Seed', 'Milk', 'Rose', 'Hay', 'Grain', 'Fruit', 'Harvest', 'Hunter', 'Frost', 'Long Night'].map((x) => ({ name: `${x} Moon`, days: 28 })), weekdays: ['Sunday', 'Moonday', 'Fireday', 'Waterday', 'Woodday', 'Ironday', 'Earthday'], leap: null, moons: [{ name: 'Moon', period: 28, offset: 0, color: '#efe6cc' }], seasons: [{ name: 'Winter', m: 1, d: 1 }, { name: 'Spring', m: 4, d: 1 }, { name: 'Summer', m: 7, d: 1 }, { name: 'Autumn', m: 10, d: 1 }] })],
];
function Shape({ onClose }: { onClose(): void }) {
  const c = useW((w) => w.calendar);
  const set = (fn: (c: Calendar) => void, key?: string) => edit('calendar', (w) => fn(w.calendar), { key });
  const swap = <T,>(a: T[], i: number, j: number) => { const t = a[i]; a[i] = a[j]; a[j] = t; };
  const dated = Object.values(getW().entries).some((e) => Object.values(e.fields).some((v) => isDate(v) && v.m));
  return (
    <Modal onClose={onClose} width={860}><h2>This calendar</h2>
      <div className="row wrap" style={{ gap: 26, alignItems: 'baseline', margin: '8px 0 18px' }}><Fld label="Name" style={{ width: 240 }}><Text value={c.name} onChange={(v) => set((x) => { x.name = v; }, 'cn')} /></Fld>
        <Fld label="Start from" style={{ width: 270 }}><select className="line" value="" onChange={(e) => { const p = PRESETS[Number(e.target.value)]; set((x) => { Object.assign(x, p[1]()); }); }}><option value="">a ready-made calendar</option>{PRESETS.map((p, i) => <option key={p[0]} value={i}>{p[0]}</option>)}</select></Fld>
        {dated && <span className="hint" style={{ maxWidth: 230 }}>Dates already written keep their day and month number.</span>}</div>
      <div className="shape">
        <section><h3 className="sect">Months<button onClick={() => set((x) => { x.months.push({ name: `Month ${x.months.length + 1}`, days: 30 }); })}>add</button></h3>{c.months.map((m, i) => <div className="row tight" key={i}><span className="faint" style={{ width: 20 }}>{i + 1}</span><div className="grow"><Text aria-label="Month name" value={m.name} onChange={(v) => set((x) => { x.months[i].name = v; }, `m${i}`)} /></div><Num title="Days" width={42} min={1} max={400} value={m.days} onChange={(v) => set((x) => { x.months[i].days = Math.round(v); }, `md${i}`)} /><span className="hint">days</span><Ico small n="up" title="Earlier" disabled={!i} onClick={() => set((x) => swap(x.months, i, i - 1))} />{c.months.length > 1 && <DelIco onClick={() => set((x) => { x.months.splice(i, 1); })} />}</div>)}<p className="hint">{plural(baseYear(c), 'day')} in all</p>
          <div className="row tight" style={{ marginTop: 6, flexWrap: 'wrap' }}><label><input type="checkbox" checked={!!c.leap} onChange={(e) => set((x) => { x.leap = e.target.checked ? { every: 4, month: 1 } : null; })} /> Leap day</label>{c.leap && <><span>every</span><Num title="Years between leap years" width={40} min={2} value={c.leap.every} onChange={(v) => set((x) => { x.leap!.every = Math.round(v); }, 'le')} /><span>years, in</span><select className="line" aria-label="Leap month" style={{ width: 120 }} value={c.leap.month} onChange={(e) => set((x) => { x.leap!.month = Number(e.target.value); })}>{c.months.map((m, i) => <option key={i} value={i + 1}>{m.name}</option>)}</select></>}</div>
        </section>
        <section><h3 className="sect">Days of the week<button onClick={() => set((x) => { x.weekdays.push(`Day ${x.weekdays.length + 1}`); })}>add</button></h3>{c.weekdays.map((d, i) => <div className="row tight" key={i}><div className="grow"><Text aria-label="Weekday" value={d} onChange={(v) => set((x) => { x.weekdays[i] = v; }, `w${i}`)} /></div><Ico small n="up" title="Earlier" disabled={!i} onClick={() => set((x) => swap(x.weekdays, i, i - 1))} /><DelIco onClick={() => set((x) => { x.weekdays.splice(i, 1); x.firstWeekday = Math.min(x.firstWeekday, Math.max(0, x.weekdays.length - 1)); })} /></div>)}
          {c.weekdays.length > 0 && <Fld label="Year nought began on a"><select className="line" value={c.firstWeekday} onChange={(e) => set((x) => { x.firstWeekday = Number(e.target.value); })}>{c.weekdays.map((d, i) => <option key={i} value={i}>{d}</option>)}</select></Fld>}</section>
        <section><h3 className="sect">Eras<button onClick={() => set((x) => { x.eras.push({ id: uid(6), name: 'New era', abbr: '', start: Math.max(0, ...x.eras.map((e) => e.start)) + 100 }); })}>add</button></h3>{c.eras.map((e, i) => <div className="row tight" key={e.id}><div className="grow"><Text aria-label="Era" value={e.name} onChange={(v) => set((x) => { x.eras[i].name = v; }, `e${i}`)} /></div><Text aria-label="Short form" placeholder="abbr." style={{ width: 56 }} value={e.abbr} onChange={(v) => set((x) => { x.eras[i].abbr = v; }, `ea${i}`)} /><span className="hint">from year</span><Num title="First year, counted from the oldest reckoning" width={62} value={e.start} onChange={(v) => set((x) => { x.eras[i].start = Math.round(v); }, `es${i}`)} />{c.eras.length > 1 && <DelIco onClick={() => set((x) => { x.eras.splice(i, 1); })} />}</div>)}<p className="hint">Each era counts its own years from 1. “From year” is on one continuous count shared by them all.</p>
          <h3 className="sect" style={{ marginTop: 16 }}>Moons<button onClick={() => set((x) => { x.moons.push({ name: 'Second moon', period: 41, offset: 0, color: '#c98f6a' }); })}>add</button></h3>{c.moons.map((o, i) => <div className="row tight" key={i}><div className="grow"><Text aria-label="Moon" value={o.name} onChange={(v) => set((x) => { x.moons[i].name = v; }, `o${i}`)} /></div><Num title="Days from new to new" width={56} min={1} step={.01} value={o.period} onChange={(v) => set((x) => { x.moons[i].period = v; }, `op${i}`)} /><span className="hint">days, shifted</span><Num title="Offset in days" width={44} value={o.offset} onChange={(v) => set((x) => { x.moons[i].offset = v; }, `oo${i}`)} /><input type="color" aria-label="Moon colour" value={o.color} style={{ width: 24, height: 22, padding: 0, border: '1px solid var(--ink2)', background: 'none' }} onChange={(e) => set((x) => { x.moons[i].color = e.target.value; }, `oc${i}`)} /><DelIco onClick={() => set((x) => { x.moons.splice(i, 1); })} /></div>)}
          <h3 className="sect" style={{ marginTop: 16 }}>Seasons<button onClick={() => set((x) => { x.seasons.push({ name: 'Season', m: 1, d: 1 }); })}>add</button></h3>{c.seasons.map((s, i) => <div className="row tight" key={i}><div className="grow"><Text aria-label="Season" value={s.name} onChange={(v) => set((x) => { x.seasons[i].name = v; }, `s${i}`)} /></div><span className="hint">from</span><Num title="Day" width={36} min={1} value={s.d} onChange={(v) => set((x) => { x.seasons[i].d = Math.round(v); }, `sd${i}`)} /><select className="line" aria-label="Month" style={{ width: 112 }} value={s.m} onChange={(e) => set((x) => { x.seasons[i].m = Number(e.target.value); })}>{c.months.map((m, k) => <option key={k} value={k + 1}>{m.name}</option>)}</select><DelIco onClick={() => set((x) => { x.seasons.splice(i, 1); })} /></div>)}
        </section>
      </div>
      <div className="foot"><Btn label onClick={onClose}>Done</Btn></div>
    </Modal>
  );
}
