import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Calendar, Entry, Id, WDate } from '../model/types.ts';
import { addEntry, edit, setField, useW } from '../store/world.ts';
import { askText, during, go } from '../store/app.ts';
import { INKS, newEntry } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { ageAt, cmpDate, eraOf, fmtDate, fmtSpan, fmtYear, fromDay, isDate, meanYear, toDay, toDayEnd, yearStart } from '../model/calendar.ts';
import { byOrder, clip, plain } from '../model/text.ts';
import { Blank, Btn, Choice, Cut, drag, Ico, Inks, Lnk, Modal, Opening, Text, useMenu, useSize } from '../ui/kit.tsx';
import { DateField, DelIco, EntLink, RefField } from '../ui/fields.tsx';
import { saveDrawing, saveSvg } from '../ui/svgexport.ts';

type Show = 'events' | 'lives' | 'scenes';
interface Item { id: Id; kind: 'event' | 'life' | 'scene'; name: string; a: number; b: number | null; open?: boolean; circa?: boolean; weight: number; from: WDate; to?: WDate }
interface Band { id: string; name: string; color: string; items: Item[]; lane?: Id }

function useBands(show: Show[], who: Id | undefined): Band[] {
  const entries = useW((w) => w.entries), lanes = useW((w) => w.lanes), nodes = useW((w) => w.nodes), books = useW((w) => w.books), cal = useW((w) => w.calendar);
  return useMemo(() => {
    const L = Object.values(lanes).sort(byOrder), first = L[0]?.id;
    const out: Band[] = [];
    const touches = (e: Entry) => !who || e.id === who || Object.values(e.fields).some((v) => v === who || (Array.isArray(v) && v.includes(who)));
    if (show.includes('events')) {
      const by = new Map<string, Item[]>(L.map((l) => [l.id, []]));
      for (const e of Object.values(entries)) {
        if (e.kind !== 'event' || !isDate(e.fields.start) || !touches(e)) continue;
        const s = e.fields.start, t = isDate(e.fields.end) ? e.fields.end : undefined, lane = by.has(String(e.fields.lane)) ? String(e.fields.lane) : first;
        by.get(lane)?.push({ id: e.id, kind: 'event', name: e.name, a: toDay(cal, s), b: t ? toDayEnd(cal, t) : null, circa: s.circa, weight: ['Minor', 'Notable', 'Turning point'].indexOf(String(e.fields.weight ?? 'Notable')), from: s, to: t });
      }
      for (const l of L) out.push({ id: l.id, name: l.name, color: l.color, items: by.get(l.id)!, lane: l.id });
    }
    if (show.includes('lives')) {
      const items: Item[] = [];
      for (const e of Object.values(entries)) if (e.kind === 'character' && isDate(e.fields.born) && (!who || e.id === who)) {
        const d = isDate(e.fields.died) ? e.fields.died : undefined, a = toDay(cal, e.fields.born);
        const end = d ? toDayEnd(cal, d) : cal.now && toDay(cal, cal.now) > a ? toDay(cal, cal.now) : a + meanYear(cal) * 60;
        items.push({ id: e.id, kind: 'life', name: e.name, a, b: end, open: !d, circa: e.fields.born.circa, weight: 1, from: e.fields.born, to: d });
      }
      if (items.length) out.push({ id: '~lives', name: 'Lives', color: '#5c4630', items });
    }
    if (show.includes('scenes')) {
      const items = Object.values(nodes).filter((n) => n.when && (!who || n.pov === who)).map((n): Item => ({ id: n.id, kind: 'scene', name: n.title || 'Untitled', a: toDay(cal, n.when!), b: null, weight: 0, from: n.when! }));
      if (items.length) out.push({ id: '~scenes', name: Object.keys(books).length > 1 ? 'Scenes in the books' : 'Scenes in the book', color: '#2f4a6b', items });
    }
    for (const b of out) b.items.sort((x, y) => x.a - y.a);
    return out;
  }, [entries, lanes, nodes, books, cal, show, who]);
}

let ctx: CanvasRenderingContext2D | null = null;
const wide = new Map<string, number>();
function textWidth(s: string, font: string) {
  const k = font + s;
  if (!wide.has(k)) { ctx ??= document.createElement('canvas').getContext('2d')!; ctx.font = font; wide.set(k, ctx.measureText(s).width); }
  return wide.get(k)!;
}

export function TimelineView({ mode }: { mode: 'chart' | 'annals' }) {
  const [show, setShow] = useState<Show[]>(['events', 'lives', 'scenes']);
  const [who, setWho] = useState<Id | undefined>();
  const [lanesBox, setLanes] = useState(false), [adding, setAdding] = useState<{ d: WDate; lane?: Id } | null>(null);
  const svg = useRef<SVGSVGElement>(null), dims = useRef({ w: 0, h: 0 }), title = useW((w) => w.meta.title);
  const cal = useW((w) => w.calendar), lanes = useW((w) => w.lanes);
  const bands = useBands(show, who);
  const [menuShow, menu] = useMenu();
  const any = bands.some((b) => b.items.length);
  const add = async (d?: WDate, lane?: Id) => {
    if (!d) { setAdding({ d: cal.now ?? { y: 1 }, lane }); return; }
    const name = await askText(`An event in ${fmtDate(cal, d)}`, 'What happened', '', 'Add');
    if (name) addEntry(newEntry('event', name, { fields: { start: d, ...(lane && lane !== Object.values(lanes).sort(byOrder)[0]?.id ? { lane } : {}) } }));
  };
  const tick = (s: Show) => setShow((v) => (v.includes(s) ? v.filter((x) => x !== s) : [...v, s]));
  return (
    <div className={mode === 'chart' ? 'fill' : 'scroll'}>
      <div className={mode === 'chart' ? 'fillhead' : 'sheet'} style={mode === 'annals' ? { minHeight: 0, paddingBottom: 0 } : undefined}>
        <Opening title="Timeline" />{mode === 'chart' && <Cut band n="timeline" at="50% 33%" />}
        <div className="controls">
          <Btn label small onClick={() => void add()}>New event</Btn>
          <Choice label="View" value={mode} options={[['chart', 'Chart'], ['annals', 'Annals']]} onChange={(m) => go({ v: 'timeline', mode: m }, true)} />
          <span className="row" style={{ gap: 16 }}>{([['events', 'events'], ['lives', 'lives'], ['scenes', 'scenes']] as const).map(([k, t]) => <label key={k}><input type="checkbox" checked={show.includes(k)} onChange={() => tick(k)} /> {t}</label>)}</span>
          <span className="row tight" style={{ minWidth: 150 }}><span className="hint">only</span><RefField value={who} onChange={(v) => setWho(v as Id | undefined)} place="everyone" /></span>
          <Lnk quiet onClick={() => setLanes(true)}>timelines</Lnk>
          {mode === 'chart' && <Lnk quiet onClick={(e) => menuShow(e, [{ label: 'Save as a picture (PNG)…', run: () => void during('Printing the chart', () => saveDrawing(svg.current!, { x: 0, y: 0, ...dims.current }, `${title} – timeline`)) }, { label: 'Save as a drawing (SVG)…', run: () => void during('Printing the chart', () => saveSvg(svg.current!, { x: 0, y: 0, ...dims.current }, `${title} – timeline`)) }])}>export</Lnk>}
        </div>
      </div>
      {!any && !Object.keys(lanes).length ? null : mode === 'chart'
        ? <Chart bands={bands} cal={cal} svgRef={svg} dims={dims} onAdd={(d, l) => void add(d, l)} empty={!any} />
        : <div className="sheet" style={{ paddingTop: 0 }}>{any ? <Annals bands={bands} cal={cal} /> : <Blank cut="timeline" title="Nothing has happened yet" actions={<Btn label onClick={() => void add()}>New event</Btn>}>Events appear here in order once they have a date.</Blank>}</div>}
      {lanesBox && <LanesBox onClose={() => setLanes(false)} />}
      {adding && <NewEvent {...adding} onClose={() => setAdding(null)} />}
      {menu}
    </div>
  );
}
function NewEvent({ d, lane, onClose }: { d: WDate; lane?: Id; onClose(): void }) {
  const lanes = Object.values(useW((w) => w.lanes)).sort(byOrder);
  const [name, setName] = useState(''), [date, setDate] = useState<WDate>(d), [ln, setLane] = useState(lane ?? lanes[0]?.id ?? '');
  const save = (open: boolean) => { if (!name.trim()) return; const id = addEntry(newEntry('event', name.trim(), { fields: { start: date, ...(ln !== lanes[0]?.id ? { lane: ln } : {}) } })); onClose(); if (open) go({ v: 'entry', id }); };
  return <Modal onClose={onClose} width={500}><h2>New event</h2><form className="col" style={{ gap: 16, marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); save(false); }}>
    <label className="fld"><span className="cap">What happened</span><input className="line" autoFocus style={{ fontSize: 21 }} value={name} onChange={(e) => setName(e.target.value)} /></label>
    <div><span className="fld"><span className="cap">When</span></span><DateField value={date} onChange={(v) => v && setDate(v)} /></div>
    {lanes.length > 1 && <label className="fld"><span className="cap">Timeline</span><select className="line" value={ln} onChange={(e) => setLane(e.target.value)}>{lanes.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
    <div className="foot"><Btn onClick={onClose}>Cancel</Btn><Btn onClick={() => save(true)} disabled={!name.trim()}>Add and open its page</Btn><Btn label type="submit" disabled={!name.trim()}>Add</Btn></div></form></Modal>;
}

function LanesBox({ onClose }: { onClose(): void }) {
  const lanes = Object.values(useW((w) => w.lanes)).sort(byOrder);
  return (
    <Modal onClose={onClose} width={560}><h2>Timelines</h2><p className="dim">Keep separate threads of history apart: a war, a dynasty, one character’s journey.</p>
      <ul className="col" style={{ marginTop: 16 }}>{lanes.map((l, i) => <li key={l.id} className="row"><div className="grow"><Text value={l.name} aria-label="Name" onChange={(v) => edit('timeline', (w) => { w.lanes[l.id].name = v; }, { key: l.id })} /></div><Inks value={l.color} onChange={(c) => edit('timeline', (w) => { w.lanes[l.id].color = c; })} />
        <Ico small n="up" title="Move up" disabled={!i} onClick={() => edit('timeline', (w) => { const o = w.lanes[l.id].order; w.lanes[l.id].order = w.lanes[lanes[i - 1].id].order; w.lanes[lanes[i - 1].id].order = o; })} />
        {lanes.length > 1 && <DelIco title={`Remove ${l.name}; its events move to ${lanes[i ? 0 : 1].name}`} onClick={() => edit('remove timeline', (w) => { const to = lanes[i ? 0 : 1].id; delete w.lanes[l.id]; const nf = Object.values(w.lanes).sort(byOrder)[0].id; for (const e of Object.values(w.entries)) if (e.kind === 'event') { const cur = (e.fields.lane as string | undefined) ?? lanes[0].id; const dest = cur === l.id ? to : cur; if (dest === nf) delete e.fields.lane; else e.fields.lane = dest; } })} />}
      </li>)}</ul>
      <div className="foot"><Btn onClick={() => edit('timeline', (w) => { const id = uid(); w.lanes[id] = { id, name: 'New timeline', color: INKS[lanes.length % INKS.length].hex, order: Math.max(...lanes.map((l) => l.order)) + 1 }; })}>Add another</Btn><Btn label onClick={onClose}>Done</Btn></div>
    </Modal>
  );
}

const LEFT = 132, TOP = 44, ROW = 27, F = '17px Fell', FT = '19px Fell';
function Chart({ bands, cal, svgRef, dims, onAdd, empty }: { bands: Band[]; cal: Calendar; svgRef: React.RefObject<SVGSVGElement | null>; dims: React.RefObject<{ w: number; h: number }>; onAdd(d: WDate, lane?: Id): void; empty: boolean }) {
  const [box, size] = useSize<HTMLDivElement>();
  const [v, setV] = useState<{ d0: number; ppd: number } | null>(null);
  const [mv, setMv] = useState<{ id: Id; days: number } | null>(null);
  const yr = meanYear(cal), W = Math.max(size.w - LEFT, 200);
  const all = bands.flatMap((b) => b.items);
  const fit = useCallback(() => {
    const xs = all.flatMap((i) => [i.a, i.b ?? i.a]);
    const lo = xs.length ? Math.min(...xs) : toDay(cal, cal.now ?? { y: 1 }) - yr * 10, hi = xs.length ? Math.max(...xs) : lo + yr * 20;
    // the last names must fit as well as the last dates
    const span = Math.max(hi - lo, yr * 2), ppd = Math.max(W * .3 / span, Math.min((W - 90) / span, ...all.filter((i) => i.a > lo).map((i) => (W - 52 - (i.kind === 'life' ? 0 : textWidth(i.name, i.weight === 2 ? FT : F) + 14)) / ((i.b ?? i.a) - lo)).filter((k) => k > 0)));
    setV({ d0: lo - 34 / ppd, ppd });
  }, [all.length, W, cal]);
  useEffect(() => { if (size.w && !v) fit(); }, [size.w, v, fit]);
  useEffect(() => {
    const el = box.current!;
    const f = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.shiftKey && !e.altKey && el.scrollHeight > el.clientHeight + 2 && e.clientX - el.getBoundingClientRect().left < LEFT) return;
      e.preventDefault();
      const px = e.clientX - el.getBoundingClientRect().left - LEFT;
      setV((s) => { if (!s) return s; if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return { ...s, d0: s.d0 + (e.deltaX || e.deltaY) / s.ppd }; const k = Math.min(60, Math.max(3 / (yr * 100), s.ppd * Math.exp(-e.deltaY * .0016))); return { ppd: k, d0: s.d0 + px / s.ppd - px / k }; });
    };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, [yr]);
  const X = (d: number) => LEFT + (d - (v?.d0 ?? 0)) * (v?.ppd ?? 1);
  const laid = useMemo(() => {
    if (!v) return [];
    let y = TOP + 8;
    return bands.map((b) => {
      const ends: number[] = [];
      const items = b.items.map((i) => {
        const x = (i.a - v.d0) * v.ppd, x2 = i.b != null ? (i.b - v.d0) * v.ppd : x, lw = textWidth(i.name, i.weight === 2 ? FT : F) + 24;
        const inside = i.kind === 'life', right = inside ? Math.max(x2, x + lw) + 14 : Math.max(x2, x) + lw + 4;
        let r = ends.findIndex((e) => e <= x);
        if (r < 0) { r = ends.length; ends.push(right); } else ends[r] = right;
        return { i, r };
      });
      const h = Math.max(1, ends.length) * ROW + 18, at = y;
      y += h;
      return { b, items, y: at, h };
    });
  }, [bands, v]);
  const H = Math.max((laid.at(-1)?.y ?? 0) + (laid.at(-1)?.h ?? 0) + 10, size.h - 2);
  dims.current = { w: size.w, h: H };
  if (!v) return <div ref={box} className="chart" />;
  const ticks = makeTicks(cal, v.d0, v.d0 + W / v.ppd, v.ppd);
  const now = cal.now ? X(toDay(cal, cal.now)) : null;
  const erasAt = cal.eras.map((e) => ({ e, x: X(yearStart(cal, e.start)) })).filter((e) => e.x > LEFT && e.x < size.w);
  const coarse = (n: number) => { const f = fromDay(cal, n); return v.ppd > 3 ? f : v.ppd * (yr / 12) > 14 ? { y: f.y, m: f.m } : { y: f.y }; };
  return (
    <div ref={box} className="chart" onPointerDown={(e) => {
      if (e.button !== 0 || (e.target as Element).closest('[data-ev],button')) return;
      const s = v, sy = box.current!.scrollTop;
      drag(e, (dx, dy) => { setV({ ...s, d0: s.d0 - dx / s.ppd }); box.current!.scrollTop = sy - dy; });
    }} onDoubleClick={(e) => {
      if ((e.target as Element).closest('[data-ev]')) return;
      const r = box.current!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top + box.current!.scrollTop;
      if (x > LEFT) onAdd(coarse(v.d0 + (x - LEFT) / v.ppd), laid.find((l) => y >= l.y && y < l.y + l.h)?.b.lane);
    }}>
      <svg ref={svgRef} width={size.w} height={H} style={{ display: 'block' }}>
        <defs><pattern id="hatch" width="3.200" height="3.200" patternUnits="userSpaceOnUse" patternTransform="rotate(48)"><path d="M0 0v3.200" stroke="var(--solid)" strokeWidth="1.300" opacity=".55" /></pattern><clipPath id="plot"><rect x={LEFT} y={0} width={W} height={H} /></clipPath></defs>
        <g clipPath="url(#plot)">
          {ticks.minor.map((t) => <path key={t} d={`M${X(t).toFixed(1)} ${TOP}V${H}`} stroke="var(--hair)" strokeWidth=".7" />)}
          {ticks.major.map((t) => <g key={t.d}><path d={`M${X(t.d).toFixed(1)} ${TOP - 7}V${H}`} stroke="var(--rule)" strokeWidth="1" /><text x={X(t.d) + 5} y={TOP - 9} fill="var(--ink2)" fontSize="16" fontFamily="Fell">{t.t}</text></g>)}
          {erasAt.map(({ e, x }) => <g key={e.id}><path d={`M${x} ${TOP - 26}V${H}`} stroke="var(--rubric)" strokeWidth="1.200" /><text x={x + 5} y={TOP - 26} fill="var(--rubric)" fontSize="15" fontFamily="Fell" fontStyle="italic">{e.name}</text></g>)}
          {now != null && <g><path d={`M${now} ${TOP - 7}V${H}`} stroke="var(--rubric)" strokeWidth="1" strokeDasharray="1.500 4" strokeLinecap="round" /><text x={now + 4} y={H - 6} fill="var(--rubric)" fontSize="15" fontStyle="italic" fontFamily="Fell">the present</text></g>}
          {laid.map(({ b, items, y }) => items.map(({ i, r }) => {
            const off = mv?.id === i.id ? mv.days * v.ppd : 0, x = X(i.a) + off, x2 = i.b != null ? X(i.b) + off : x, cy = y + 20 + r * ROW;
            if (x2 < LEFT - 400 && x < LEFT - 400) return null;
            const stick = i.b != null && x < LEFT + 4 && x2 > LEFT + 60 ? LEFT + 6 : null;
            const open = () => go(i.kind === 'scene' ? { v: 'write', id: i.id } : { v: 'entry', id: i.id });
            return (
              <g key={i.id} data-ev data-peek={i.kind === 'scene' ? undefined : i.id} className="ev" tabIndex={0} role="link" aria-label={`${i.name}, ${fmtDate(cal, i.from)}`} onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
                onPointerDown={(e) => { if (e.button !== 0) return; if (i.kind !== 'event') { drag(e, () => {}, (m) => { if (!m) open(); }); return; }
                  drag(e, (dx) => setMv({ id: i.id, days: dx / v.ppd }), (m, u) => { setMv(null); if (!m) { open(); return; } const n = (u.clientX - e.clientX) / v.ppd; const mk = (d: WDate, day: number): WDate => { const f = fromDay(cal, Math.round(day + n)); return { y: f.y, ...(d.m || v.ppd * yr / 12 > 14 ? { m: f.m } : {}), ...(d.d || v.ppd > 3 ? { d: f.d } : {}), ...(d.circa ? { circa: true } : {}) }; }; setField(i.id, 'start', mk(i.from, i.a)); if (i.to) setField(i.id, 'end', mk(i.to, i.b!)); }); }}>
                <rect x={Math.min(x, stick ?? x) - 8} y={cy - 15} width={Math.max(x2 - x, 0) + textWidth(i.name, F) + 30} height={ROW - 2} fill="transparent" />
                {i.kind === 'life' ? <><path d={`M${x} ${cy + 6}H${x2}`} stroke="var(--ink)" strokeWidth="2.200" />{i.open && <path d={`M${x2 + 3} ${cy + 6}h26`} stroke="var(--ink)" strokeWidth="2.200" strokeDasharray=".1 5" strokeLinecap="round" />}{i.circa && <path d={`M${x - 4} ${cy + 6}h-20`} stroke="var(--ink)" strokeWidth="2.200" strokeDasharray=".1 5" strokeLinecap="round" />}<path d={`M${x} ${cy + 2}v8`} stroke="var(--ink)" /><text x={(stick ?? x) + 4} y={cy + 1} fontSize="17" fontFamily="Fell" fill="var(--ink)">{i.name}</text></>
                  : <>{i.b != null && <><rect x={x} y={cy - 5} width={Math.max(3, x2 - x)} height={10} fill={b.color} /><rect x={x} y={cy - 5} width={Math.max(3, x2 - x)} height={10} fill="url(#hatch)" stroke={b.color} strokeWidth="1" /></>}
                    {i.b == null && (i.weight === 2 ? <path d={`M${x} ${cy - 9}l6.500 9-6.500 9-6.500-9z`} fill={b.color} stroke="var(--solid)" strokeWidth="1.500" /> : <circle cx={x} cy={cy} r={i.weight === 0 ? 3.400 : 4.800} fill={i.weight === 0 ? 'var(--solid)' : b.color} stroke={b.color} strokeWidth="1.400" />)}
                    {i.circa && <path d={`M${x - 11} ${cy}h-16`} stroke={b.color} strokeWidth="2" strokeDasharray=".1 4.500" strokeLinecap="round" />}
                    <text x={(i.b != null ? Math.max(x2, stick ?? x2) : x) + (i.weight === 2 ? 12 : 10)} y={cy + 5} fontSize={i.weight === 2 ? 19 : 17} fontFamily="Fell" fontStyle={i.kind === 'scene' ? 'italic' : undefined} fill="var(--ink)" stroke="var(--solid)" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">{i.name}</text></>}
                {mv?.id === i.id && <text x={x} y={cy - 12} fontSize="15" fontStyle="italic" fill="var(--rubric)">{fmtDate(cal, coarse(i.a + mv.days))}</text>}
              </g>);
          }))}
        </g>
        <path d={`M${LEFT} ${TOP}H${size.w}M${LEFT} ${TOP - 3}H${size.w}`} stroke="var(--ink2)" strokeWidth="1" />
        {laid.map(({ b, y, h }) => <g key={b.id}><path d={`M10 ${y + h}H${size.w}`} stroke="var(--ink2)" strokeWidth=".9" /><path d={`M12 ${y + 9}v${h - 18}`} stroke={b.color} strokeWidth="4" /><foreignObject x={22} y={y + 7} width={LEFT - 30} height={Math.max(24, h - 12)}><div style={{ font: '19px/1.1 Fell, serif', color: 'var(--ink)' }}>{b.name}</div></foreignObject></g>)}
      </svg>
      {empty && <div className="chartnote hint">Double-click anywhere on the chart to set down an event at that date.</div>}
      <div className="zoomer noz"><Ico n="plus" title="Closer" onClick={() => setV((s) => s && { ppd: s.ppd * 1.5, d0: s.d0 + W / 2 / s.ppd - W / 2 / (s.ppd * 1.5) })} /><Ico n="minus" title="Farther" onClick={() => setV((s) => s && { ppd: s.ppd / 1.5, d0: s.d0 + W / 2 / s.ppd - W / 2 / (s.ppd / 1.5) })} /><Ico n="frame" title="Show everything" onClick={fit} /></div>
    </div>
  );
}
function makeTicks(cal: Calendar, a: number, b: number, ppd: number) {
  const yr = meanYear(cal), major: { d: number; t: string }[] = [], minor: number[] = [];
  const steps = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 50000];
  if (yr * ppd > 900 && cal.months.length > 1) {
    const f = fromDay(cal, a);
    const every = Math.max(1, Math.ceil(70 / ((yr / cal.months.length) * ppd)));
    for (let y = f.y, m = 1, n = 0; n < 800; n++) {
      const d = toDay(cal, { y, m });
      if (d > b) break;
      if (d >= a - 40) { if ((m - 1) % every === 0) major.push({ d, t: m === 1 || (yr / cal.months.length) * ppd > 200 ? `${cal.months[m - 1].name} ${fmtYear(cal, y)}` : cal.months[m - 1].name }); else minor.push(d); }
      if (++m > cal.months.length) { m = 1; y++; }
    }
    if (ppd > 14) for (let d = Math.ceil(a); d < b; d++) minor.push(d);
    return { major, minor };
  }
  const st = steps.find((s) => s * yr * ppd > 74) ?? 100000, sub = st >= 10 ? st / (st % 25 === 0 && st % 100 !== 0 ? 5 : 10) : st === 5 ? 1 : 0;
  // count from the start of each era, so the marks fall on round numbers as they are written
  const y0 = Math.floor(a / yr) - 1, y1 = Math.ceil(b / yr) + 1;
  const base = (y: number) => (eraOf(cal, y)?.start ?? Math.min(...cal.eras.map((e) => e.start), 1)) - 1;
  const unit = sub || st;
  for (let y = Math.floor(y0 / unit) * unit - unit; y <= y1 + unit;) {
    const o = base(y), k = o + Math.ceil((y - o) / unit) * unit, d = yearStart(cal, k);
    if (d >= a - st * yr && d <= b) { if ((k - o) % st === 0 && eraOf(cal, k + 1)?.start !== k + 1) major.push({ d, t: fmtYear(cal, k) }); else minor.push(d); }
    y = k + 1;
    if (minor.length + major.length > 900) break;
  }
  return { major: major.filter((t, i) => !i || (t.d - major[i - 1].d) * ppd > 46), minor };
}

function Annals({ bands, cal }: { bands: Band[]; cal: Calendar }) {
  const entries = useW((w) => w.entries), nodes = useW((w) => w.nodes);
  const rows = bands.flatMap((b) => b.items.flatMap((i) => (i.kind === 'life' ? [{ i: { ...i, name: `${i.name} is born` }, b, on: i.from }, ...(i.to ? [{ i: { ...i, name: `${i.name} dies` }, b, on: i.to }] : [])] : [{ i, b, on: i.from }]))).sort((x, y) => cmpDate(cal, x.on, y.on));
  let era = '', year = NaN;
  return (
    <div className="annals">{rows.map(({ i, b, on }, n) => {
      const e = eraOf(cal, on.y)?.name ?? 'Before the first era', newEra = e !== era && cal.eras.length > 0, newYear = on.y !== year;
      era = e; year = on.y;
      const ent = entries[i.id], scene = nodes[i.id];
      const people = ent?.kind === 'event' && Array.isArray(ent.fields.people) ? (ent.fields.people as string[]).filter((p) => entries[p]) : [];
      return <div key={`${i.id}${n}`}>
        {newEra && (cal.eras.length > 1 || n === 0) && <div className="era"><h2>{e}</h2></div>}
        <div className="yr"><div className="when">{newYear ? <b>{fmtYear(cal, on.y)}</b> : null}{on.m && <i>{fmtDate({ ...cal, eras: [] }, on).replace(/\s-?\d+$/, '')}</i>}</div>
          <div className="what" style={{ borderColor: b.color }}>{i.kind === 'event' ? <><h3><EntLink id={i.id} /></h3>{ent.epithet && <p className="it dim">{ent.epithet}</p>}{plain(ent.body) && <p>{clip(plain(ent.body).split('\n')[0], 320)}</p>}<p className="faint">{[i.to && `lasted ${fmtSpan(cal, i.from, i.to)}`, ent.fields.place && entries[String(ent.fields.place)]?.name].filter(Boolean).join(' · ')}{people.length > 0 && <> {ent.fields.place || i.to ? ' · ' : ''}{people.map((p, k) => { const a = ageAt(cal, entries[p].fields.born, on); return <span key={p}>{k > 0 && ', '}<EntLink id={p} />{a != null && a >= 0 ? ` (${a})` : ''}</span>; })}</>}</p></>
            : i.kind === 'scene' ? <p><button className="ent it" onClick={() => go({ v: 'write', id: i.id })}>{i.name}</button><span className="hint"> in the manuscript</span>{scene?.synopsis && <span className="dim"> {clip(scene.synopsis, 160)}</span>}</p> : <p><EntLink id={i.id}>{i.name}</EntLink></p>}</div></div>
      </div>;
    })}</div>
  );
}
