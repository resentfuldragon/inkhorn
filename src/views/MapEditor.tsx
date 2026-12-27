import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Calendar, Dated, MapDoc, MapLabel, PathKind, StampKind } from '../model/types.ts';
import { addEntry, edit, getW, loadImage, mediaUrl, useW } from '../store/world.ts';
import { during, go, toast, useApp } from '../store/app.ts';
import { INKS, newEntry } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { byOrder } from '../model/text.ts';
import { fmtYear } from '../model/calendar.ts';
import { Blank, Btn, Fld, Ico, Inks, Lnk, Num, Text, typing, useKeep, useMenu, useSize, useWheelZoom, type View } from '../ui/kit.tsx';
import { RefField } from '../ui/fields.tsx';
import { centre, dabLand, dabWash, lengthOf, pack, simplify, svgLine, unpack, type Grid } from '../map/raster.ts';
import { drawGround, drawInk, drawStamp, FACES, GROUNDS, labelWidth, PIN, PINSIGN, PINSUB, ready, SEAS, titleBox, WASHES } from '../map/render.ts';
import { SPREAD, STAMPS } from '../map/stamps.ts';
import { asOf, datedIn, stands, happenings, turns, type Happening } from '../map/time.ts';
import { exportInkmap, exportPng, keepThumb, toPlates } from '../map/files.ts';

type Tool = 'hand' | 'select' | 'land' | 'sea' | 'wash' | 'stamp' | 'rub' | 'path' | 'label' | 'pin' | 'region' | 'route';
type Sel = { t: 'stamp' | 'label' | 'path' | 'pin' | 'region' | 'route'; id: string } | { t: 'compass' | 'scalebar' | 'title'; id: '' } | null;
const TOOLS: [Tool, string, string, string][] = [
  ['hand', 'hand', 'Look around', 'H'], ['select', 'select', 'Pick up and change', 'V'], ['land', 'land', 'Raise land', 'L'], ['sea', 'sea', 'Let in the sea', 'S'], ['wash', 'wash', 'Colour the ground', 'W'],
  ['stamp', 'mountain', 'Mountains, woods, towns', 'M'], ['rub', 'rubber', 'Rub out drawings', 'E'], ['path', 'river', 'Rivers, roads, borders', 'R'], ['label', 'text', 'Lettering', 'T'], ['pin', 'pin', 'Pin a place', 'P'], ['region', 'region', 'Mark out a region', 'G'], ['route', 'route', 'Measure and plan a route', 'J'],
];
const PATHS: [PathKind, string][] = [['river', 'River'], ['road', 'Road'], ['track', 'Track'], ['border', 'Border'], ['wall', 'Wall'], ['sealane', 'Sea lane']];
const near = (p: number[], x: number, y: number, d: number) => { for (let i = 2; i < p.length; i += 2) { const ax = p[i - 2], ay = p[i - 1], bx = p[i] - ax, by = p[i + 1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1))); if (Math.hypot(x - ax - bx * t, y - ay - by * t) < d) return true; } return false; };
const inside = (p: number[], x: number, y: number) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };

export default function MapEditor({ id }: { id: string }) {
  const m = useW((w) => w.maps[id]);
  return m ? <Editor m={m} /> : <div className="scroll"><div className="sheet"><Blank cut="maps" title="This map is no longer here" actions={<Btn onClick={() => go({ v: 'maps' })}>All maps</Btn>} /></div></div>;
}
function Editor({ m: whole }: { m: MapDoc }) {
  const cal = useW((w) => w.calendar), [year, setYear] = useState<number | null>(() => datedIn(whole).length ? cal.now?.y ?? null : null);
  const m = useMemo(() => asOf(whole, year), [whole, year]);
  const media = useW((w) => w.media), entries = useW((w) => w.entries), maps = useW((w) => w.maps);
  const [tool, setTool] = useState<Tool>('hand'), [sel, setSel] = useState<Sel>(null), [v, setV] = useState<View>({ x: 0, y: 0, k: 0 });
  const [size, setSize] = useState(46), [rough, setRough] = useState(.7), [wash, setWash] = useState(1), [kind, setKind] = useState<StampKind>('mountain'), [big, setBig] = useState(.8), [path, setPath] = useState<PathKind>('river'), [pw, setPw] = useState(4), [ink, setInk] = useState(INKS[0].hex);
  const [face, setFace] = useState<{ font: MapLabel['font']; size: number; color: string }>({ font: 'italic', size: 24, color: '#3a2817' });
  const [draft, setDraft] = useState<number[]>([]), [mouse, setMouse] = useState<[number, number] | null>(null), [held, setHeld] = useState(false), [ok, setOk] = useState(false);
  const [box, dim] = useSize<HTMLDivElement>(), cv = useRef<HTMLCanvasElement>(null), dirty = useRef(false);
  const ground = useRef(document.createElement('canvas')), inkC = useRef(document.createElement('canvas')), detail = useRef<{ c: HTMLCanvasElement; v: View } | null>(null), base = useRef<HTMLImageElement | null>(null);
  const live = useRef<{ land?: Grid; terrain?: Grid }>({}), last = useRef<[number, number] | null>(null), vr = useRef(v), mr = useRef(m);
  const [show, menu] = useMenu(), focus = useApp((a) => a.focus);
  const hs = useMemo(() => happenings(whole, entries), [whole.pins, whole.regions, entries]), stops = useMemo(() => turns(whole, hs, cal.now?.y), [whole, hs, cal.now?.y]);
  const now = year == null ? [] : hs.filter((h) => h.from <= year && year <= h.to), lit = new Set(now.map((h) => h.place));
  vr.current = v; mr.current = m;
  const Q = Math.min(1.5, 4000 / Math.max(m.w, m.h)), dpr = devicePixelRatio || 1;
  const change = useCallback((label: string, fn: (d: MapDoc) => void, key?: string) => { dirty.current = true; edit(label, (w) => { const d = w.maps[mr.current.id]; if (d) { fn(d); d.updated = Date.now(); } }, { key }); }, []);
  useWheelZoom(box, setV, .1, 8);
  const fit = useCallback(() => { const k = Math.min((dim.w - 30) / m.w, (dim.h - 30) / m.h); setV({ k, x: (dim.w - m.w * k) / 2, y: (dim.h - m.h * k) / 2 }); }, [dim.w, dim.h, m.w, m.h]);
  useEffect(() => { if (dim.w && !v.k) fit(); }, [dim.w, v.k, fit]); useKeep(dim, m, 30, v, setV);

  // --- drawing ---------------------------------------------------------------------------------
  const compose = useCallback(() => {
    const k = cv.current, s = vr.current;
    if (!k || !s.k) return;
    const c = k.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, k.width, k.height);
    const d = detail.current;
    if (d && d.v.k === s.k && !live.current.land && !live.current.terrain) { c.drawImage(d.c, Math.round((s.x - d.v.x) * dpr), Math.round((s.y - d.v.y) * dpr)); if (d.v.x === s.x && d.v.y === s.y) return; }
    c.setTransform(s.k * dpr, 0, 0, s.k * dpr, s.x * dpr, s.y * dpr); c.imageSmoothingQuality = 'high';
    c.shadowColor = '#2a120699'; c.shadowBlur = 18; c.shadowOffsetY = 5; c.drawImage(ground.current, 0, 0, mr.current.w, mr.current.h); c.shadowColor = 'transparent'; c.drawImage(inkC.current, 0, 0, mr.current.w, mr.current.h);
  }, [dpr]);
  const paintGround = useCallback((q: number) => { const g = ground.current, M = mr.current; g.width = Math.round(M.w * q); g.height = Math.round(M.h * q); const c = g.getContext('2d')!; c.scale(q, q); drawGround(c, M, live.current, base.current ?? undefined); detail.current = null; }, []);
  const paintInk = useCallback(() => { const g = inkC.current, M = mr.current; g.width = Math.round(M.w * Q); g.height = Math.round(M.h * Q); const c = g.getContext('2d')!; c.scale(Q, Q); drawInk(c, M); detail.current = null; }, [Q]);
  const pic = m.base ? media[m.base] : undefined;
  useEffect(() => { let off = false; void (async () => { await ready(); base.current = pic ? await loadImage(mediaUrl(pic)).catch(() => null) : null; if (!off) setOk(true); })(); return () => { off = true; }; }, [pic?.id]);
  useEffect(() => { if (!ok) return; live.current = {}; paintGround(Q); compose(); }, [ok, m.land, m.terrain, m.sea, m.ground, m.ripples, m.rhumb, m.rhumb ? m.compass : null, m.w, Q]);
  useEffect(() => { if (!ok) return; paintInk(); compose(); }, [ok, m.stamps, m.paths, m.labels, m.compass, m.scalebar, m.title, m.frame, m.grid, m.scale, m.ground, Q]);
  useEffect(() => { const k = cv.current!; k.width = Math.round(dim.w * dpr); k.height = Math.round(dim.h * dpr); compose(); }, [dim.w, dim.h, dpr]);
  useEffect(() => {
    compose();
    if (!ok || v.k * dpr < Q * 1.15) return;
    // once the view rests, redraw just this part at full sharpness
    const t = setTimeout(() => { if (live.current.land || live.current.terrain) return; const c = document.createElement('canvas'); c.width = Math.round(dim.w * dpr); c.height = Math.round(dim.h * dpr); const x = c.getContext('2d')!; x.setTransform(v.k * dpr, 0, 0, v.k * dpr, v.x * dpr, v.y * dpr); drawGround(x, mr.current, {}, base.current ?? undefined); drawInk(x, mr.current); detail.current = { c, v }; compose(); }, 260);
    return () => clearTimeout(t);
  }, [v, ok, m]);
  useEffect(() => { const t = setInterval(() => { if (dirty.current && !live.current.land) { dirty.current = false; void keepThumb(m.id).catch(() => {}); } }, 15000); return () => { clearInterval(t); if (dirty.current) void keepThumb(m.id).catch(() => {}); }; }, [m.id]);

  // --- hands -----------------------------------------------------------------------------------
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const b = box.current!.getBoundingClientRect(), s = vr.current; return [(e.clientX - b.left - s.x) / s.k, (e.clientY - b.top - s.y) / s.k]; };
  const raf = useRef(0);
  const dab = (x: number, y: number) => {
    const M = mr.current, L = live.current, from = last.current ?? [x, y], d = Math.hypot(x - from[0], y - from[1]), n = Math.max(1, Math.ceil(d / (size * .4)));
    if (tool === 'wash') L.terrain ??= unpack(M.terrain, M.w, M.h); else L.land ??= unpack(M.land, M.w, M.h);
    for (let i = 1; i <= n; i++) { const X = from[0] + ((x - from[0]) * i) / n, Y = from[1] + ((y - from[1]) * i) / n; if (tool === 'wash') dabWash(L.terrain!, X, Y, size, wash); else dabLand(L.land!, X, Y, size, tool === 'land', rough); }
    last.current = [x, y];
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; if (!live.current.land && !live.current.terrain) return; paintGround(Math.min(.55, Q)); compose(); });
  };
  const find = (x: number, y: number): Sel => {
    const c = cv.current!.getContext('2d')!, tol = 9 / vr.current.k; c.save();
    try {
      if (m.title) { const b = titleBox(c, m); if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return { t: 'title', id: '' }; }
      for (const l of [...m.labels].reverse()) { const w = labelWidth(c, l), a = (-l.rot * Math.PI) / 180, X = (x - l.x) * Math.cos(a) - (y - l.y) * Math.sin(a), Y = (x - l.x) * Math.sin(a) + (y - l.y) * Math.cos(a); if (Math.abs(X) < w / 2 + 6 && Y > -l.size * .7 && Y < l.size * .7 + (w * Math.abs(l.arc)) / 500) return { t: 'label', id: l.id }; }
      if (m.compass && Math.hypot(x - m.compass.x, y - m.compass.y) < 60 * m.compass.s) return { t: 'compass', id: '' };
      if (m.scalebar && x > m.scalebar.x - 8 && x < m.scalebar.x + 320 && Math.abs(y - m.scalebar.y) < 32) return { t: 'scalebar', id: '' };
      const s = [...m.stamps].sort((a, b) => b.y - a.y).find((q) => Math.abs(x - q.x) < 24 * q.s + tol / 2 && y < q.y + 6 && y > q.y - 48 * q.s); if (s) return { t: 'stamp', id: s.id };
      const r = m.routes.find((q) => near(q.pts, x, y, tol)); if (r) return { t: 'route', id: r.id };
      const p = [...m.paths].reverse().find((q) => near(q.pts, x, y, tol)); if (p) return { t: 'path', id: p.id };
      const g = [...m.regions].reverse().find((q) => inside(q.pts, x, y)); return g ? { t: 'region', id: g.id } : null;
    } finally { c.restore(); }
  };
  const move = (s: NonNullable<Sel>, dx: number, dy: number) => change('move', (d) => {
    const shift = (p: number[]) => { for (let i = 0; i < p.length; i += 2) { p[i] += dx; p[i + 1] += dy; } };
    if (s.t === 'compass' || s.t === 'scalebar' || s.t === 'title') { const o = d[s.t]; if (o) { o.x += dx; o.y += dy; } }
    else if (s.t === 'path' || s.t === 'region' || s.t === 'route') { const o = (s.t === 'path' ? d.paths : s.t === 'region' ? d.regions : d.routes).find((q) => q.id === s.id); if (o) shift(o.pts); }
    else { const o = (s.t === 'stamp' ? d.stamps : s.t === 'label' ? d.labels : d.pins).find((q) => q.id === s.id); if (o) { o.x += dx; o.y += dy; } }
  }, `move-${s.t}-${s.id}`);
  const remove = (s: NonNullable<Sel>) => { setSel(null); change('remove from map', (d) => {
    if (s.t === 'compass') d.compass = null; else if (s.t === 'scalebar') d.scalebar = null; else if (s.t === 'title') d.title = null;
    else { const k = ({ stamp: 'stamps', label: 'labels', path: 'paths', pin: 'pins', region: 'regions', route: 'routes' } as const)[s.t]; (d[k] as { id: string }[]) = (d[k] as { id: string }[]).filter((q) => q.id !== s.id); }
  }); };
  const finish = (p: number[]) => {
    setDraft([]);
    if (p.length < (tool === 'region' ? 6 : 4)) return;
    const pts = simplify(p, 1.6 / Math.max(.5, v.k)).map((n) => Math.round(n * 10) / 10), i = uid(6);
    if (tool === 'path') change('draw', (d) => { d.paths.push({ id: i, k: path, pts, w: pw, ...(['border', 'track', 'sealane'].includes(path) ? { color: ink } : {}) }); });
    if (tool === 'region') { change('region', (d) => { d.regions.push({ id: i, name: 'New region', pts, color: ink }); }); setSel({ t: 'region', id: i }); }
    if (tool === 'route') { change('route', (d) => { d.routes.push({ id: i, name: 'New route', pts, color: ink }); }); setSel({ t: 'route', id: i }); }
  };
  const line = tool === 'path' || tool === 'region' || tool === 'route';
  const scatter = useRef<{ x: number; y: number }[]>([]);
  const stampAt = (x: number, y: number, first: boolean) => {
    const gap = 100 * big * (SPREAD[kind] ?? 0), jitter = SPREAD[kind] ? gap * .22 : 0;
    if (!first && (!gap || scatter.current.some((s) => Math.hypot(s.x - x, (s.y - y) * 1.3) < gap))) return;
    scatter.current.push({ x, y });
    change('stamp', (d) => { d.stamps.push({ id: uid(6), k: kind, x: x + (first ? 0 : (Math.random() - .5) * jitter), y: y + (first ? 0 : (Math.random() - .5) * jitter), s: big * (SPREAD[kind] ? .9 + Math.random() * .2 : 1), seed: Math.floor(Math.random() * 9999) }); }, 'stamping');
  };
  const down = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('.noz')) return;
    if (e.button === 1 || held || (e.button === 0 && tool === 'hand' && !(e.target as Element).closest('[data-pin]'))) {
      e.preventDefault(); const s = vr.current, X = e.clientX, Y = e.clientY; let moved = false;
      const mv = (q: PointerEvent) => { if (Math.hypot(q.clientX - X, q.clientY - Y) > 3) moved = true; setV({ ...s, x: s.x + q.clientX - X, y: s.y + q.clientY - Y }); };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (!moved && e.button === 0) { const f = find(...at(e)); setSel(f?.t === 'region' || f?.t === 'route' ? f : null); } };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); return;
    }
    if (e.button !== 0) return;
    const [x, y] = at(e);
    const pin = (e.target as Element).closest('[data-pin]')?.getAttribute('data-pin');
    if (tool === 'hand' || tool === 'select') {
      const s: Sel = pin ? { t: 'pin', id: pin } : find(x, y); setSel(s);
      if (!s || (tool === 'hand')) return;
      let px = x, py = y, go1 = false;
      const mv = (q: PointerEvent) => { const [X, Y] = at(q); if (!go1 && Math.hypot(X - x, Y - y) * vr.current.k < 4) return; go1 = true; move(s, X - px, Y - py); px = X; py = Y; };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); return;
    }
    if (tool === 'label') { const l: MapLabel = { id: uid(6), text: 'Name', x, y, arc: 0, rot: 0, track: 0, ...face }; change('lettering', (d) => { d.labels.push(l); }); setSel({ t: 'label', id: l.id }); setTool('select'); return; }
    if (tool === 'pin') { const p = { id: uid(6), x, y, name: '', note: '', color: ink }; change('pin', (d) => { d.pins.push(p); }); setSel({ t: 'pin', id: p.id }); setTool('select'); return; }
    if (line) {
      const start = [...draft, x, y]; setDraft(start); let pts = start, far = 0;
      const mv = (q: PointerEvent) => { const [X, Y] = at(q); const L = pts.length; const s = Math.hypot(X - pts[L - 2], Y - pts[L - 1]); if (s * vr.current.k < 3) return; far += s * vr.current.k; pts = [...pts, X, Y]; setDraft(pts); };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (far > 24) finish(pts); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); return;
    }
    last.current = null; scatter.current = kind && tool === 'stamp' ? m.stamps.filter((s) => s.k === kind).map((s) => ({ x: s.x, y: s.y })) : [];
    const act = (X: number, Y: number, first: boolean) => {
      if (tool === 'stamp') stampAt(X, Y, first);
      else if (tool === 'rub') change('rub out', (d) => { const n = d.stamps.length; d.stamps = d.stamps.filter((s) => !stands(s, year) || Math.hypot(s.x - X, s.y - 16 * s.s - Y) > size); if (first && n === d.stamps.length) d.paths = d.paths.filter((p) => !stands(p, year) || !near(p.pts, X, Y, Math.min(size, 14))); }, 'rub');
      else dab(X, Y);
    };
    act(x, y, true);
    const mv = (q: PointerEvent) => act(...at(q), false);
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); const L = live.current; if (L.land || L.terrain) { const a = L.land && pack(L.land), b = L.terrain && pack(L.terrain); change(tool === 'wash' ? 'colour the ground' : 'shape the land', (d) => { if (a) d.land = a; if (b) d.terrain = b; }); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (typing(e.target) || document.querySelector('dialog[open]')) return;
      if (e.key === ' ' && !e.repeat) { e.preventDefault(); setHeld(true); }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); remove(sel); }
      else if (e.key === 'Escape') { if (draft.length) { e.preventDefault(); setDraft([]); } else if (sel) { e.preventDefault(); setSel(null); } }
      else if (e.key === 'Enter' && draft.length) finish(draft);
      else if (e.key === '[') setSize((s) => Math.max(8, s * .85)); else if (e.key === ']') setSize((s) => Math.min(260, s * 1.18));
      else { const t = TOOLS.find((q) => q[3].toLowerCase() === e.key.toLowerCase()); if (t && !(m.base && ['land', 'sea', 'wash'].includes(t[0]))) { setTool(t[0]); setDraft([]); } }
    };
    const u = (e: KeyboardEvent) => { if (e.key === ' ') setHeld(false); };
    const off = () => setHeld(false);
    addEventListener('keydown', k); addEventListener('keyup', u); addEventListener('blur', off); return () => { removeEventListener('keydown', k); removeEventListener('keyup', u); removeEventListener('blur', off); };
  });
  const per = m.scale.units / m.scale.px, dist = (p: number[]) => lengthOf(p) * per;
  const say = (d: number) => `${d < 10 ? d.toFixed(1) : Math.round(d).toLocaleString('en-GB')} ${m.scale.unit}`, days = (d: number) => (m.scale.perDay > 0 ? d / m.scale.perDay : 0);
  const on = year == null ? '' : fmtYear(cal, year);
  const brush = ['land', 'sea', 'wash', 'rub'].includes(tool), shown = draft.length && mouse ? [...draft, ...mouse] : draft;
  const cursor = held || tool === 'hand' ? 'grab' : tool === 'select' ? 'default' : brush ? 'none' : 'crosshair';
  return (
    <div className="mapdesk">
      <div className="runhead" style={{ margin: 0, padding: '14px 26px 6px 44px' }}><span className="where"><button onClick={() => go({ v: 'maps' })}>Maps</button></span><Text className="line" style={{ width: 300, fontFamily: 'var(--head)', fontSize: 21, border: 0 }} aria-label="Map name" value={m.name} onChange={(n) => change('rename map', (d) => { d.name = n; }, 'name')} />
        <span className="tools"><Lnk quiet onClick={() => setYear(year == null ? cal.now?.y ?? stops[stops.length - 1] ?? 1 : null)}>{year == null ? 'through time' : 'all years at once'}</Lnk><Lnk quiet onClick={() => useApp.setState({ focus: !focus })}>{focus ? 'show contents' : 'more room'}</Lnk><Lnk quiet onClick={(e) => show(e, [
          { label: 'Picture for the screen…', note: 'PNG', run: () => void during('Drawing the map', () => exportPng(m, 1.5, true, on)) }, { label: 'Picture for print…', note: 'PNG, large', run: () => void during('Drawing the map', () => exportPng(m, Math.min(4, 7200 / Math.max(m.w, m.h)), true, on)) }, { label: 'Without pins and regions…', note: 'PNG', run: () => void during('Drawing the map', () => exportPng(m, 2, false, on)) },
          { label: 'Map that can be edited again…', note: '.inkmap', sep: true, run: () => void during('Saving the map', () => exportInkmap(whole)) }, { label: 'Put a copy in Art and pictures', run: () => void during('Drawing the map', () => toPlates(m)) },
        ])}>export</Lnk></span></div>
      <div className="rail" role="toolbar" aria-label="Map tools">{TOOLS.filter((t) => !(m.base && ['land', 'sea', 'wash'].includes(t[0]))).map(([t, i, n, k]) => <Ico key={t} n={i} title={`${n} (${k})`} on={tool === t} onClick={() => { setTool(t); setDraft([]); if (t !== 'select' && t !== 'hand') setSel(null); }} />)}</div>
      <div ref={box} className="mapview" style={{ cursor }} onPointerDown={(e) => { (document.activeElement as HTMLElement | null)?.blur(); down(e); }} onMouseDown={(e) => e.preventDefault() /* or the click would take the cursor out of the name just set down */} onPointerMove={(e) => setMouse(at(e))} onPointerLeave={() => setMouse(null)} onDoubleClick={() => { if (line && draft.length) finish(draft.slice(0, -2)); }}>
        <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: dim.w, height: dim.h }} />
        {v.k > 0 && <svg className="marks" width={dim.w} height={dim.h}><g transform={`translate(${v.x} ${v.y}) scale(${v.k})`}>
          {m.regions.map((r) => { const c = centre(r.pts); return <g key={r.id} data-peek={r.entry} style={{ pointerEvents: 'none' }}><path d={svgLine(r.pts, true)} fill={r.color} fillOpacity={sel?.t === 'region' && sel.id === r.id ? .34 : .18} stroke={r.color} strokeWidth={2.2} strokeDasharray="9 5" vectorEffect="non-scaling-stroke" /><text x={c[0]} y={c[1]} textAnchor="middle" fontFamily="Fell" fontStyle="italic" fontSize={19 / v.k} fill={r.color} stroke="#f0e2bf" strokeWidth={3.5 / v.k} paintOrder="stroke">{r.name}</text></g>; })}
          {m.routes.map((r) => <g key={r.id} style={{ pointerEvents: 'none' }}><path d={svgLine(r.pts)} fill="none" stroke={r.color} strokeWidth={sel?.t === 'route' && sel.id === r.id ? 4 : 3} strokeDasharray="1 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></g>)}
          {shown.length > 2 && <path d={svgLine(shown, tool === 'region')} fill={tool === 'region' ? ink : 'none'} fillOpacity=".15" stroke={tool === 'path' && path === 'river' ? '#4f6f74' : ink} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />}
          {sel && ['stamp', 'label', 'compass', 'scalebar', 'title', 'path'].includes(sel.t) && <Halo m={m} s={sel} k={v.k} />}
          {m.pins.map((p) => { const name = p.name || (p.entry && entries[p.entry]?.name) || (p.map && maps[p.map]?.name) || ''; return <g key={p.id} data-pin={p.id} data-peek={p.entry} transform={`translate(${p.x} ${p.y}) scale(${1 / Math.max(v.k, .42)})`} style={{ cursor: 'pointer' }} opacity={p.secret ? .62 : 1}>{p.entry && lit.has(p.entry) && <circle className="lit" r="11" fill="none" stroke="#b32b17" strokeWidth="2.400" />}<circle r="2.800" fill="#17130d" stroke="#f0e6c8" strokeWidth="1" /><path d={PIN} fill={p.color} stroke={sel?.t === 'pin' && sel.id === p.id ? '#f6d44c' : '#17130d'} strokeWidth={sel?.t === 'pin' && sel.id === p.id ? 3 : 1.400} /><path d={p.map ? PINSUB : PINSIGN} fill="none" stroke="#17130d" strokeWidth="1.300" /><text y="18" textAnchor="middle" fontSize="17.500" fontFamily="Fell" fill="#17130d" stroke="#f0e6c8" strokeWidth="3.600" paintOrder="stroke" strokeLinejoin="round">{name}</text></g>; })}
          {brush && mouse && !held && <circle cx={mouse[0]} cy={mouse[1]} r={size} fill="none" stroke="#17130d" strokeWidth="1.300" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
        </g></svg>}
        {tool === 'route' && shown.length > 2 && <div className="tally">{say(dist(shown))}{m.scale.perDay > 0 && `, about ${days(dist(shown)).toFixed(1)} days`}<div className="hint">Click along the way, or draw it. Double-click to finish.</div></div>}
        {(tool === 'path' || tool === 'region') && !!draft.length && <div className="tally hint">Double-click or press Enter to finish.</div>}
        {year != null && <Years year={year} set={setYear} stops={stops} now={now} cal={cal} bare={!datedIn(whole).length} />}
        <div className="zoomer noz"><Ico n="plus" title="Closer" onClick={() => setV((s) => zoomAt(s, 1.35, dim))} /><Ico n="minus" title="Farther" onClick={() => setV((s) => zoomAt(s, 1 / 1.35, dim))} /><Ico n="frame" title="Whole map" onClick={fit} /></div>
      </div>
      <aside className="mappanel margin">
        {sel ? <SelPanel m={whole} sel={sel} change={change} onRemove={() => remove(sel)} say={say} days={days} dist={dist} />
          : <>
            {(brush || tool === 'path') && <section><h4>{TOOLS.find((t) => t[0] === tool)![2]}</h4>
              {brush && <Fld label="Breadth"><input type="range" min={8} max={260} value={size} onChange={(e) => setSize(Number(e.target.value))} /></Fld>}
              {(tool === 'land' || tool === 'sea') && <Fld label="Ruggedness"><input type="range" min={0} max={1.2} step={.05} value={rough} onChange={(e) => setRough(Number(e.target.value))} /></Fld>}
              {tool === 'wash' && <div className="washes">{WASHES.map((w) => <button key={w.id} aria-pressed={wash === w.id} onClick={() => setWash(w.id)}><i style={{ background: w.hex }} />{w.name}</button>)}<button aria-pressed={wash === 0} onClick={() => setWash(0)}><i style={{ background: m.ground }} />Bare</button></div>}
              {tool === 'path' && <><div className="washes one">{PATHS.map(([k, n]) => <button key={k} aria-pressed={path === k} onClick={() => setPath(k)}>{n}</button>)}</div><Fld label="Weight"><input type="range" min={1} max={12} step={.5} value={pw} onChange={(e) => setPw(Number(e.target.value))} /></Fld>{['border', 'track', 'sealane'].includes(path) && <Inks value={ink} onChange={setInk} />}<p className="hint">{path === 'river' ? 'Draw from source to mouth; it widens as it goes.' : 'Draw freely, or click from point to point.'}</p></>}
              {brush && <p className="hint">The [ and ] keys change the breadth.</p>}
            </section>}
            {tool === 'stamp' && <section><h4>Drawings</h4>{STAMPS.map((g) => <div key={g.group}><div className="sc dim">{g.group}</div><div className="stamps">{g.items.map(([k, n]) => <button key={k} title={n} aria-label={n} aria-pressed={kind === k} onClick={() => setKind(k)}><StampPic k={k} /></button>)}</div></div>)}<Fld label="Size"><input type="range" min={.35} max={2} step={.05} value={big} onChange={(e) => setBig(Number(e.target.value))} /></Fld>{SPREAD[kind] && <p className="hint">Hold and drag to cover ground.</p>}</section>}
            {tool === 'label' && <section><h4>Lettering</h4><FaceFields l={face} set={(p) => setFace((f) => ({ ...f, ...p }))} /><p className="hint">Click the map to set down a name.</p></section>}
            {(tool === 'region' || tool === 'route' || tool === 'pin') && <section><h4>{TOOLS.find((t) => t[0] === tool)![2]}</h4><Inks value={ink} onChange={setInk} /><p className="hint" style={{ marginTop: 8 }}>{tool === 'pin' ? 'Click where the place is.' : tool === 'region' ? 'Draw round it, or click corner to corner.' : 'Distances use the scale of the map, set below.'}</p></section>}
            <Sheet m={m} change={change} onSel={setSel} fresh={!m.base && !m.land && !m.stamps.length} />
          </>}
      </aside>{menu}
    </div>
  );
}
const zoomAt = (s: View, f: number, d: { w: number; h: number }): View => { const k = Math.min(8, Math.max(.1, s.k * f)); return { k, x: d.w / 2 - ((d.w / 2 - s.x) * k) / s.k, y: d.h / 2 - ((d.h / 2 - s.y) * k) / s.k }; };
function StampPic({ k }: { k: StampKind }) {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = r.current!.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 112, 92); const tree = ['oak', 'pine', 'palm', 'marsh', 'dune'].includes(k), s = tree ? 1.7 : k === 'peak' || k === 'volcano' ? .82 : 1; drawStamp(c, { id: '', k, x: 56, y: k === 'dune' || k === 'marsh' ? 62 : 78, s, seed: 3 }, '#ecdcb4'); }, [k]);
  return <canvas ref={r} width={112} height={92} style={{ width: 56, height: 46 }} />;
}
function Halo({ m, s, k }: { m: MapDoc; s: NonNullable<Sel>; k: number }) {
  const c = useMemo(() => document.createElement('canvas').getContext('2d')!, []);
  let b: { x: number; y: number; w: number; h: number } | null = null, rot = 0;
  if (s.t === 'title' && m.title) b = titleBox(c, m);
  if (s.t === 'compass' && m.compass) b = { x: m.compass.x - 88 * m.compass.s, y: m.compass.y - 88 * m.compass.s, w: 176 * m.compass.s, h: 176 * m.compass.s };
  if (s.t === 'scalebar' && m.scalebar) b = { x: m.scalebar.x - 10, y: m.scalebar.y - 30, w: 320, h: 64 };
  if (s.t === 'stamp') { const q = m.stamps.find((x) => x.id === s.id); if (q) b = { x: q.x - 50 * q.s, y: q.y - 78 * q.s, w: 100 * q.s, h: 88 * q.s }; }
  if (s.t === 'label') { const l = m.labels.find((x) => x.id === s.id); if (l) { const w = labelWidth(c, l) + 16; b = { x: l.x - w / 2, y: l.y - l.size * .75, w, h: l.size * 1.5 }; rot = l.rot; return <rect {...{ x: b.x, y: b.y, width: b.w, height: b.h }} transform={`rotate(${rot} ${l.x} ${l.y})`} fill="none" stroke="#b32b17" strokeWidth={1.4 / k} strokeDasharray={`${5 / k} ${3 / k}`} />; } }
  if (s.t === 'path') { const p = m.paths.find((x) => x.id === s.id); return p ? <path d={svgLine(p.pts)} fill="none" stroke="#b32b17" strokeWidth={p.w + 8 / k} opacity=".35" strokeLinecap="round" /> : null; }
  return b && <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#b32b17" strokeWidth={1.4 / k} strokeDasharray={`${5 / k} ${3 / k}`} />;
}
function FaceFields({ l, set }: { l: { font: MapLabel['font']; size: number; color: string }; set(p: Partial<MapLabel>): void }) {
  return <div className="col"><Fld label="Typeface"><select className="line" value={l.font} onChange={(e) => set({ font: e.target.value as MapLabel['font'] })}>{Object.entries(FACES).map(([k, f]) => <option key={k} value={k}>{f.name}</option>)}</select></Fld><Fld label="Size"><input type="range" min={10} max={120} value={l.size} onChange={(e) => set({ size: Number(e.target.value) })} /></Fld><Inks value={l.color} onChange={(color) => set({ color })} /></div>;
}
function When({ it, set }: { it: Dated; set(p: Dated): void }) {
  return <div><span className="fld"><span className="cap">On the map</span></span><div className="row tight" style={{ alignItems: 'baseline' }}><span className="hint">from</span><Num title="From the year" width={62} value={it.from} onChange={(from) => set({ from })} empty={() => set({ from: undefined })} /><span className="hint">until</span><Num title="Until the year" width={62} value={it.until} onChange={(until) => set({ until })} empty={() => set({ until: undefined })} /></div></div>;
}
/** A strip under the map: one year at a time, with a stop wherever something changes. */
function Years({ year, set, stops, now, cal, bare }: { year: number; set(y: number): void; stops: number[]; now: Happening[]; cal: Calendar; bare: boolean }) {
  const lo = Math.min(year, stops[0] ?? year - 50), hi = Math.max(year, stops[stops.length - 1] ?? year + 50), prev = [...stops].reverse().find((s) => s < year), next = stops.find((s) => s > year), [run, setRun] = useState(false);
  useEffect(() => { if (!run) return; if (next == null) { setRun(false); return; } const t = setTimeout(() => set(next), 1100); return () => clearTimeout(t); }, [run, year]);
  return <div className="years noz"><div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
    <button className="turnb" aria-label="Earlier change" title="The change before this" disabled={prev == null} onClick={() => prev != null && set(prev)}>☜</button><button className="turnb" aria-label="Later change" title="The next change" disabled={next == null} onClick={() => next != null && set(next)}>☞</button>
    <span className="yrs"><input type="range" aria-label="Year" min={lo} max={Math.max(hi, lo + 1)} value={year} onChange={(e) => { setRun(false); set(Number(e.target.value)); }} /><span className="stops" aria-hidden>{stops.length < 400 && stops.map((s) => <i key={s} style={{ left: `${((s - lo) / Math.max(1, hi - lo)) * 100}%` }} />)}</span></span>
    <Num title="The year shown" width={66} value={year} onChange={set} /><span className="great yr">{fmtYear(cal, year)}</span><Lnk quiet onClick={() => { if (!run && next == null) set(lo); setRun(!run); }}>{run ? 'stop' : 'play'}</Lnk></div>
    <p className={now.length ? '' : 'hint'}>{now.length ? now.slice(0, 4).map((h, i) => <span key={h.id}>{i > 0 && ', '}<button className="ent" onClick={() => go({ v: 'entry', id: h.id })}>{h.name}</button></span>) : bare ? 'Pick up anything on the map to say from which year it was there, and until when.' : 'Nothing recorded here in this year.'}</p></div>;
}
type Change = (label: string, fn: (d: MapDoc) => void, key?: string) => void;
function SelPanel({ m, sel, change, onRemove, say, days, dist }: { m: MapDoc; sel: NonNullable<Sel>; change: Change; onRemove(): void; say(n: number): string; days(n: number): number; dist(p: number[]): number }) {
  const maps = useW((w) => w.maps), entries = useW((w) => w.entries);
  const lists = { pin: 'pins', region: 'regions', route: 'routes', label: 'labels', stamp: 'stamps', path: 'paths' } as const, list = sel.t in lists ? lists[sel.t as keyof typeof lists] : null, it = list && (m[list] as (Dated & { id: string })[]).find((x) => x.id === sel.id);
  const rub = <>{it && <When key={it.id} it={it} set={(p) => change('years', (d) => { Object.assign((d[list!] as (Dated & { id: string })[]).find((x) => x.id === it.id)!, p); }, `yr-${it.id}`)} />}<div><Lnk onClick={onRemove}>Remove it</Lnk></div></>;
  if (sel.t === 'label') { const l = m.labels.find((x) => x.id === sel.id); if (!l) return null; const set = (p: Partial<MapLabel>) => change('lettering', (d) => { Object.assign(d.labels.find((x) => x.id === l.id)!, p); }, `label-${l.id}`); return <section className="col"><h4>Lettering</h4><Text value={l.text} aria-label="Words" autoFocus={l.text === 'Name'} onFocus={(e) => l.text === 'Name' && e.target.select()} onChange={(text) => set({ text })} /><FaceFields l={l} set={set} /><Fld label="Spread"><input type="range" min={-2} max={40} step={.5} value={l.track} onChange={(e) => set({ track: Number(e.target.value) })} /></Fld><Fld label="Curve"><input type="range" min={-160} max={160} value={l.arc} onChange={(e) => set({ arc: Number(e.target.value) })} /></Fld><Fld label="Tilt"><input type="range" min={-90} max={90} value={l.rot} onChange={(e) => set({ rot: Number(e.target.value) })} /></Fld>{rub}</section>; }
  if (sel.t === 'pin') {
    const p = m.pins.find((x) => x.id === sel.id); if (!p) return null; const set = (q: Partial<typeof p>) => change('pin', (d) => { Object.assign(d.pins.find((x) => x.id === p.id)!, q); }, `pin-${p.id}`);
    return <section className="col"><h4>Pin</h4><Fld label="Name"><Text value={p.name} autoFocus={!p.name && !p.entry} placeholder={(p.entry && entries[p.entry]?.name) || 'a name for it'} onChange={(name) => set({ name })} /></Fld><div><span className="fld"><span className="cap">Its entry</span></span><RefField value={p.entry} onChange={(e) => set({ entry: e as string | undefined })} />{!p.entry && p.name && <Lnk quiet onClick={() => { const id = addEntry(newEntry('place', p.name)); set({ entry: id }); toast(`${p.name} now has a page under Places.`); }}>make a page for “{p.name}”</Lnk>}</div>
      <Fld label="Opens the map"><select className="line" value={p.map ?? ''} onChange={(e) => set({ map: e.target.value || undefined })}><option value="">none</option>{Object.values(maps).filter((x) => x.id !== m.id).sort(byOrder).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Fld><Fld label="Remarks"><Text area value={p.note} onChange={(note) => set({ note })} /></Fld><Inks value={p.color} onChange={(color) => set({ color })} /><label><input type="checkbox" checked={!!p.secret} onChange={(e) => set({ secret: e.target.checked || undefined })} /> Secret, left off exported maps</label>
      <div className="row wrap">{p.entry && entries[p.entry] && <Btn small onClick={() => go({ v: 'entry', id: p.entry! })}>Open its page</Btn>}{p.map && maps[p.map] && <Btn small onClick={() => go({ v: 'map', id: p.map! })}>Open {maps[p.map].name}</Btn>}</div>{rub}</section>;
  }
  if (sel.t === 'region') { const r = m.regions.find((x) => x.id === sel.id); if (!r) return null; const set = (q: Partial<typeof r>) => change('region', (d) => { Object.assign(d.regions.find((x) => x.id === r.id)!, q); }, `reg-${r.id}`); let a = 0; for (let i = 0; i < r.pts.length; i += 2) { const j = (i + 2) % r.pts.length; a += r.pts[i] * r.pts[j + 1] - r.pts[j] * r.pts[i + 1]; } const per = m.scale.units / m.scale.px; return <section className="col"><h4>Region</h4><Text value={r.name} aria-label="Name" onChange={(name) => set({ name })} /><div><span className="fld"><span className="cap">Belongs to</span></span><RefField value={r.entry} onChange={(e) => { const n = e && getW().entries[e as string]; set({ entry: e as string | undefined, ...(n && r.name === 'New region' ? { name: n.name } : {}) }); }} /></div><Inks value={r.color} onChange={(color) => set({ color })} /><p className="dim">About {Math.round(Math.abs(a / 2) * per * per).toLocaleString('en-GB')} square {m.scale.unit}</p>{r.entry && <Btn small onClick={() => go({ v: 'entry', id: r.entry! })}>Open its page</Btn>}{rub}</section>; }
  if (sel.t === 'route') { const r = m.routes.find((x) => x.id === sel.id); if (!r) return null; const set = (q: Partial<typeof r>) => change('route', (d) => { Object.assign(d.routes.find((x) => x.id === r.id)!, q); }, `rt-${r.id}`), L = dist(r.pts); return <section className="col"><h4>Route</h4><Text value={r.name} aria-label="Name" onChange={(name) => set({ name })} /><p>{say(L)}{m.scale.perDay > 0 && <><br /><span className="dim">about {days(L).toFixed(1)} days’ travel</span></>}</p><Inks value={r.color} onChange={(color) => set({ color })} />{rub}</section>; }
  if (sel.t === 'stamp') { const s = m.stamps.find((x) => x.id === sel.id); if (!s) return null; const set = (q: Partial<typeof s>) => change('drawing', (d) => { Object.assign(d.stamps.find((x) => x.id === s.id)!, q); }, `st-${s.id}`); return <section className="col"><h4>Drawing</h4><Fld label="Sort"><select className="line" value={s.k} onChange={(e) => set({ k: e.target.value as StampKind })}>{STAMPS.flatMap((g) => g.items).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Fld><Fld label="Size"><input type="range" min={.3} max={2.6} step={.05} value={s.s} onChange={(e) => set({ s: Number(e.target.value) })} /></Fld><Lnk quiet onClick={() => set({ seed: Math.floor(Math.random() * 9999) })}>draw it differently</Lnk>{rub}</section>; }
  if (sel.t === 'path') { const p = m.paths.find((x) => x.id === sel.id); if (!p) return null; const set = (q: Partial<typeof p>) => change('line', (d) => { Object.assign(d.paths.find((x) => x.id === p.id)!, q); }, `pa-${p.id}`); return <section className="col"><h4>Line</h4><Fld label="Sort"><select className="line" value={p.k} onChange={(e) => set({ k: e.target.value as PathKind })}>{PATHS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Fld><Fld label="Weight"><input type="range" min={1} max={14} step={.5} value={p.w} onChange={(e) => set({ w: Number(e.target.value) })} /></Fld>{p.k !== 'river' && p.k !== 'road' && p.k !== 'wall' && <Inks value={p.color ?? ''} onChange={(color) => set({ color })} />}{p.k === 'river' && <Lnk quiet onClick={() => set({ pts: Array.from({ length: p.pts.length / 2 }, (_, i) => [p.pts[p.pts.length - 2 - 2 * i], p.pts[p.pts.length - 1 - 2 * i]]).flat() })}>flow the other way</Lnk>}<p className="dim">{say(dist(p.pts))}</p>{rub}</section>; }
  if (sel.t === 'title' && m.title) return <section className="col"><h4>Title</h4><Text value={m.title.text} aria-label="Title" onChange={(text) => change('title', (d) => { d.title!.text = text; }, 'title')} /><Text value={m.title.sub} aria-label="Second line" placeholder="second line" onChange={(sub) => change('title', (d) => { d.title!.sub = sub; }, 'title')} />{rub}</section>;
  if (sel.t === 'compass' && m.compass) return <section className="col"><h4>Compass</h4><Fld label="Size"><input type="range" min={.4} max={2.4} step={.05} value={m.compass.s} onChange={(e) => change('compass', (d) => { d.compass!.s = Number(e.target.value); }, 'compass')} /></Fld>{rub}</section>;
  if (sel.t === 'scalebar') return <section className="col"><h4>Scale bar</h4><p className="hint">Its length follows the scale of the map.</p>{rub}</section>;
  return null;
}
function Sheet({ m, change, onSel, fresh }: { m: MapDoc; change: Change; onSel(s: Sel): void; fresh: boolean }) {
  const has = (k: 'compass' | 'scalebar' | 'title', on: boolean) => { change(k, (d) => { if (k === 'compass') d.compass = on ? { x: d.w - 170, y: d.h - 170, s: 1 } : null; if (k === 'scalebar') d.scalebar = on ? { x: 70, y: d.h - 76 } : null; if (k === 'title') d.title = on ? { x: d.w / 2, y: 100, text: d.name, sub: '' } : null; }); if (on) onSel({ t: k, id: '' }); };
  const [show, menu] = useMenu();
  const tick = (label: string, on: boolean, f: (v: boolean) => void) => <label key={label}><input type="checkbox" checked={on} onChange={(e) => f(e.target.checked)} /> {label}</label>;
  return <>
    {fresh && <p className="hint">Open sea, so far. Choose “Raise land” from the tools on the left and paint a coast.</p>}
    <section className="col" style={{ gap: 5 }}><h4>The sheet</h4>
      {tick('Title', !!m.title, (x) => has('title', x))}{tick('Compass', !!m.compass, (x) => has('compass', x))}{tick('Scale bar', !!m.scalebar, (x) => has('scalebar', x))}
      {!m.base && <>{tick('Border', m.frame, (x) => change('border', (d) => { d.frame = x; }))}{tick('Water-lining', m.ripples, (x) => change('water-lining', (d) => { d.ripples = x; }))}{tick('Rhumb lines', m.rhumb, (x) => change('rhumb lines', (d) => { d.rhumb = x; }))}</>}
      <span className="row tight">{tick('Grid', !!m.grid, (x) => change('grid', (d) => { d.grid = x ? { k: 'hex', s: 60 } : null; }))}{m.grid && <><select className="line" aria-label="Grid shape" style={{ width: 88 }} value={m.grid.k} onChange={(e) => change('grid', (d) => { d.grid!.k = e.target.value as 'hex'; })}><option value="hex">hexes</option><option value="square">squares</option></select><Num title="Grid size" width={40} min={12} max={400} value={m.grid.s} onChange={(s) => change('grid', (d) => { d.grid!.s = s; }, 'grid')} /></>}</span>
    </section>
    <section className="col" style={{ gap: 6 }}><h4>Scale</h4><div className="row tight" style={{ flexWrap: 'wrap', alignItems: 'baseline' }}><Num title="Units" width={56} min={.01} value={m.scale.units} onChange={(n) => change('scale', (d) => { d.scale.units = n; }, 'scale')} /><Text style={{ width: 84 }} aria-label="Unit" value={m.scale.unit} onChange={(u) => change('scale', (d) => { d.scale.unit = u; }, 'scale')} /><span className="hint">across</span></div>
      <svg width="100%" height="12" viewBox="0 0 200 12" preserveAspectRatio="xMinYMid meet"><path d="M1 1v10M1 6H199M199 1v10" stroke="var(--ink2)" strokeWidth="1.200" /></svg><p className="hint">which is a ninth of an ordinary sheet ({m.scale.px} points)</p>
      <div className="row tight" style={{ alignItems: 'baseline' }}><span>A day’s travel</span><Num title="Distance travelled in a day" width={48} min={0} value={m.scale.perDay} onChange={(n) => change('scale', (d) => { d.scale.perDay = n; }, 'scale')} /><span className="hint">{m.scale.unit}</span></div></section>
    {!m.base && <section><h4>Papers and waters</h4><div className="row tight" style={{ flexWrap: 'wrap' }}>{SEAS.map(([h, n]) => <button key={h} title={`Sea: ${n}`} aria-label={`Sea: ${n}`} aria-pressed={m.sea === h} className="chip" style={{ background: h }} onClick={() => change('sea', (d) => { d.sea = h; })} />)}</div><div className="row tight" style={{ flexWrap: 'wrap', marginTop: 8 }}>{GROUNDS.map(([h, n]) => <button key={h} title={`Land: ${n}`} aria-label={`Land: ${n}`} aria-pressed={m.ground === h} className="chip" style={{ background: h }} onClick={() => change('ground', (d) => { d.ground = h; })} />)}</div></section>}
    {m.pins.length + m.regions.length + m.routes.length > 0 && <section><h4>Marked here</h4><ul>{([['pin', m.pins], ['region', m.regions], ['route', m.routes]] as const).flatMap(([t, l]) => l.map((p) => <li key={p.id} style={{ display: 'flex', alignItems: 'baseline' }}><button className="ent clip" onClick={() => onSel({ t, id: p.id })}>{p.name || ('entry' in p && p.entry && getW().entries[p.entry]?.name) || 'unnamed'}</button><span className="gap" /><span className="hint">{t}</span></li>))}</ul></section>}
    <section><h4>Remarks</h4><Text area value={m.note} aria-label="Remarks" placeholder="what this map shows, and who drew it" onChange={(n) => change('remarks', (d) => { d.note = n; }, 'note')} /></section>
    <Lnk quiet onClick={(e) => show(e, [{ label: 'All drawings', run: () => change('clear drawings', (d) => { d.stamps = []; }) }, { label: 'All lettering', run: () => change('clear lettering', (d) => { d.labels = []; }) }, { label: 'All lines', run: () => change('clear lines', (d) => { d.paths = []; }) }, { label: 'The land itself', run: () => change('clear land', (d) => { delete d.land; delete d.terrain; }) }])}>clear away…</Lnk>{menu}
  </>;
}
