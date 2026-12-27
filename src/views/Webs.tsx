import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import type { Entry, Relation, Tone, Web } from '../model/types.ts';
import { edit, forget, mediaUrl, useW } from '../store/world.ts';
import { askText, during, go } from '../store/app.ts';
import { TONES } from '../model/defaults.ts';
import { hash, uid } from '../model/id.ts';
import { byOrder } from '../model/text.ts';
import { Blank, Btn, Cut, drag, Ico, Initial, Lnk, Opening, useMenu, useSize, useWheelZoom, type View } from '../ui/kit.tsx';
import { EntryPicker } from '../ui/fields.tsx';
import { phrase, RelationBox } from './EntryPage.tsx';
import { NewEntryBtn } from './KindIndex.tsx';
import { saveDrawing, saveSvg } from '../ui/svgexport.ts';

type Pos = Record<string, { x: number; y: number }>;
export function arrange(ids: string[], rels: Relation[], from: Pos): Pos {
  const ns = ids.map((id, i) => ({ id, x: from[id]?.x ?? Math.cos(i * 2.4) * 40 * Math.sqrt(i + 1), y: from[id]?.y ?? Math.sin(i * 2.4) * 40 * Math.sqrt(i + 1) })), has = new Set(ids);
  const ls = rels.filter((r) => has.has(r.a) && has.has(r.b)).map((r) => ({ source: r.a, target: r.b }));
  forceSimulation(ns).force('link', forceLink<(typeof ns)[0], { source: string; target: string }>(ls).id((n) => n.id).distance(210).strength(.35)).force('push', forceManyBody().strength(-1500).distanceMax(900)).force('gap', forceCollide(82)).force('x', forceX(0).strength(.035)).force('y', forceY(0).strength(.06)).stop().tick(320);
  return Object.fromEntries(ns.map((n) => [n.id, { x: Math.round(n.x), y: Math.round(n.y) }]));
}
export function Medal({ e, r = 34 }: { e: Entry; r?: number }) {
  const m = useW((w) => (e.image ? w.media[e.image] : undefined)), id = `cl-${e.id}`;
  const oval = e.kind === 'character' || e.kind === 'creature', rx = r, ry = oval ? r * 1.2 : r * .92;
  const shape = (p: Record<string, unknown>) => (oval ? <ellipse rx={rx} ry={ry} {...p} /> : <rect x={-rx} y={-ry} width={rx * 2} height={ry * 2} {...p} />);
  return <g><clipPath id={id}>{shape({})}</clipPath>{shape({ fill: 'var(--leaf)' })}<g clipPath={`url(#${id})`}>{m ? <image href={mediaUrl(m)} x={-rx} y={-ry} width={rx * 2} height={ry * 2} preserveAspectRatio="xMidYMin slice" /> : <svg x={-rx - 1} y={-ry - 1} width={rx * 2 + 2} height={ry * 2 + 2}><Initial name={e.name} /></svg>}</g>{shape({ fill: 'none', stroke: 'var(--ink)', strokeWidth: 1.6 })}<g transform={`scale(${(rx + 4) / rx} ${(ry + 4) / ry})`}>{shape({ fill: 'none', stroke: 'var(--ink2)', strokeWidth: .7 })}</g></g>;
}

export function Webs({ id }: { id?: string }) {
  const webs = useW((w) => w.webs), rels = useW((w) => w.relations), entries = useW((w) => w.entries);
  const list = Object.values(webs).sort(byOrder), web = (id && webs[id]) || list[0];
  const make = (name: string, ids: string[]) => { const n: Web = { id: uid(), name, order: list.length, nodes: arrange(ids, Object.values(rels), {}), mute: [] }; edit('new web', (w) => { w.webs[n.id] = n; }); go({ v: 'webs', id: n.id }, !web); };
  const linked = [...new Set(Object.values(rels).flatMap((r) => [r.a, r.b]))].filter((x) => entries[x]);
  if (!web) return <div className="scroll"><div className="sheet"><Opening title="Relationships" />
    <Blank cut="webs" title="None drawn yet" actions={linked.length ? <Btn label onClick={() => make('Everyone', linked)}>Draw the {linked.length} who are already connected</Btn> : <>{Object.keys(entries).length > 1 ? <Btn label onClick={() => make('Everyone', Object.values(entries).filter((e) => e.kind === 'character').map((e) => e.id))}>Set out the characters</Btn> : <NewEntryBtn kind="character" label />}</>}>Each web shows whoever you put on it, with a thread for every relationship. You can keep several: one for the family, one for the conspiracy.</Blank></div></div>;
  return <WebView key={web.id} web={web} list={list} make={make} />;
}
function WebView({ web, list, make }: { web: Web; list: Web[]; make(n: string, ids: string[]): void }) {
  const entries = useW((w) => w.entries), relations = useW((w) => w.relations);
  const [box, dim] = useSize<HTMLDivElement>(), svg = useRef<SVGSVGElement>(null);
  const [v, setV] = useState<View>({ x: 0, y: 0, k: 0 }), [hot, setHot] = useState<string | null>(null), [mv, setMv] = useState<{ id: string; dx: number; dy: number } | null>(null), [thread, setThread] = useState<{ from: string; x: number; y: number } | null>(null), [rb, setRb] = useState<{ from: string; to?: string; rel?: Relation } | null>(null), [pick, setPick] = useState<{ x: number; y: number; at: { x: number; y: number } } | null>(null);
  const zk = v.k || 1; // there is no zoom until the first fit
  const [show, menu] = useMenu();
  useWheelZoom(box, setV, .15, 3);
  const ids = Object.keys(web.nodes).filter((i) => entries[i]);
  const all = useMemo(() => Object.values(relations).filter((r) => web.nodes[r.a] && web.nodes[r.b] && entries[r.a] && entries[r.b]), [relations, web.nodes, entries]);
  const rels = all.filter((r) => !web.mute.includes(r.tone));
  const P = (i: string) => { const n = web.nodes[i]; return mv?.id === i ? { x: n.x + mv.dx, y: n.y + mv.dy } : n; };
  const bounds = useCallback(() => { const ps = ids.map((i) => web.nodes[i]); if (!ps.length) return { x: -300, y: -200, w: 600, h: 400 }; const x0 = Math.min(...ps.map((p) => p.x)) - 100, y0 = Math.min(...ps.map((p) => p.y)) - 80, x1 = Math.max(...ps.map((p) => p.x)) + 100, y1 = Math.max(...ps.map((p) => p.y)) + 100; return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }, [web.nodes, ids.length]);
  const fit = useCallback(() => { const b = bounds(), k = Math.min(1.15, dim.w / b.w, dim.h / b.h); setV({ k, x: dim.w / 2 - (b.x + b.w / 2) * k, y: dim.h / 2 - (b.y + b.h / 2) * k }); }, [bounds, dim.w, dim.h]);
  useEffect(() => { if (dim.w && !v.k) fit(); }, [dim.w, v.k, fit]);
  const at = (e: { clientX: number; clientY: number }) => { const b = box.current!.getBoundingClientRect(); return { x: (e.clientX - b.left - v.x) / zk, y: (e.clientY - b.top - v.y) / zk }; };
  const set = (label: string, fn: (w: Web) => void) => edit(label, (w) => fn(w.webs[web.id]));
  const count = new Map<string, number>();
  const kin = hot ? new Set(rels.filter((r) => r.a === hot || r.b === hot).flatMap((r) => [r.a, r.b])) : null;
  const away = [...new Set(Object.values(relations).filter((r) => web.nodes[r.a] ? !web.nodes[r.b] : !!web.nodes[r.b]).flatMap((r) => [r.a, r.b]))].filter((i) => !web.nodes[i] && entries[i]);
  const save = (f: typeof saveDrawing) => { const g = svg.current!.querySelector('g.world')!, t = g.getAttribute('transform')!; g.removeAttribute('transform'); return during('Printing', () => f(svg.current!, bounds(), web.name)).finally(() => g.setAttribute('transform', t)); };
  return (
    <div className="fill">
      <div className="fillhead"><Opening title={web.name} /><Cut band n="webs" at="50% 72%" />
        <div className="controls">
          <Btn label small onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setPick({ x: b.left, y: b.bottom + 4, at: { x: (dim.w / 2 - v.x) / zk, y: (dim.h / 2 - v.y) / zk } }); }}>Add someone</Btn>
          {list.length > 1 && <select className="line" style={{ width: 180 }} aria-label="Which web" value={web.id} onChange={(e) => go({ v: 'webs', id: e.target.value }, true)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
          {away.length > 0 && <Lnk quiet onClick={() => set('add connected', (x) => { x.nodes = arrange([...ids, ...away], Object.values(relations), x.nodes); })}>bring in {away.length} connected</Lnk>}
          <Lnk quiet onClick={() => { set('arrange', (x) => { x.nodes = arrange(ids, Object.values(relations), {}); }); setV((s) => ({ ...s, k: 0 })); }}>arrange</Lnk>
          <Lnk quiet onClick={(e) => show(e, [{ label: 'New web…', run: async () => { const n = await askText('A new web', 'Name', '', 'Begin', 'The conspiracy'); if (n) make(n, []); } }, { label: 'Rename…', run: async () => { const n = await askText('Rename this web', 'Name', web.name); if (n) set('rename', (x) => { x.name = n; }); } }, { label: 'Save as a picture (PNG)…', sep: true, run: () => void save(saveDrawing) }, { label: 'Save as a drawing (SVG)…', run: () => void save(saveSvg) }, { label: 'Remove this web', bad: true, sep: true, run: () => { edit(`remove ${web.name}`, (w) => { delete w.webs[web.id]; forget(w, web.id); }); go({ v: 'webs' }, true); } }])}>more</Lnk>
        </div></div>
      <div ref={box} className="webview" onPointerDown={(e) => { if (e.button > 1 || (e.target as Element).closest('[data-n],[data-r],.noz')) return; const s = v; drag(e, (dx, dy) => setV({ ...s, x: s.x + dx, y: s.y + dy })); }} onDoubleClick={(e) => { if (!(e.target as Element).closest('[data-n],[data-r]')) setPick({ x: e.clientX, y: e.clientY, at: at(e) }); }}>
        <svg ref={svg} width={dim.w} height={dim.h}><defs>{TONES.map((t) => <marker key={t.id} id={`ar-${t.id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7.500" markerHeight="7.500" orient="auto-start-reverse"><path d="M0 1.500L9 5 0 8.500 2.500 5z" fill={`var(--t-${t.id})`} /></marker>)}</defs>
          <g className="world" transform={`translate(${v.x} ${v.y}) scale(${v.k || 1})`}>
            {rels.map((r) => {
              const a = P(r.a), b = P(r.b), pair = [r.a, r.b].sort().join(), n = count.get(pair) ?? 0; count.set(pair, n + 1);
              const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, flip = r.a < r.b ? 1 : -1, bend = ((hash(r.id) % 30) - 15 + (n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 58 : 0)) * flip, cx = (a.x + b.x) / 2 - (dy / L) * bend, cy = (a.y + b.y) / 2 + (dx / L) * bend;
              // A line stops at the portrait's frame or, coming from below, at the edge of the name beneath it.
              const end = (p: { x: number; y: number }, pad: number, name: string) => {
                const q = Math.hypot(cx - p.x, cy - p.y) || 1, ux = (cx - p.x) / q, uy = (cy - p.y) / q, half = name.length * 4.3 + 8;
                if (uy > 0 && (Math.abs(ux) * 46) / uy < half) { const far = Math.min(68 / uy, half / (Math.abs(ux) || .001)); return [p.x + ux * far, p.y + uy * far]; }
                return [p.x + ux * pad, p.y + uy * pad * 1.12];
              };
              const [x1, y1] = end(a, 42, entries[r.a].name), [x2, y2] = end(b, 44, entries[r.b].name), t = TONES.find((q) => q.id === r.tone)!, off = kin && !(r.a === hot || r.b === hot), lx = (a.x + 2 * cx + b.x) / 4, ly = (a.y + 2 * cy + b.y) / 4, two = r.label !== r.back;
              return <g key={r.id} data-r opacity={off ? .13 : 1} style={{ cursor: 'pointer' }} onClick={() => setRb({ from: r.a, rel: r })}><path d={`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`} stroke="transparent" strokeWidth="16" fill="none" /><path d={`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`} stroke={`var(--t-${t.id})`} strokeWidth="1.700" strokeDasharray={t.dash} fill="none" markerEnd={two ? `url(#ar-${t.id})` : undefined} /><text x={lx} y={ly + 5} textAnchor="middle" fontFamily="Fell" fontStyle="italic" fontSize="16.500" fill="var(--ink)" stroke="var(--solid)" strokeWidth="5" paintOrder="stroke" strokeLinejoin="round">{two ? phrase(r.label) : r.label}</text></g>;
            })}
            {thread && <path d={`M${P(thread.from).x} ${P(thread.from).y}L${thread.x} ${thread.y}`} stroke="var(--rubric)" strokeWidth="2" strokeDasharray="4 3" />}
            {ids.map((i) => { const e = entries[i], p = P(i); return <g key={i} data-n={i} data-peek={mv ? undefined : i} transform={`translate(${p.x} ${p.y})`} opacity={kin && i !== hot && !kin.has(i) ? .22 : 1} style={{ cursor: 'grab' }} tabIndex={0} role="button" aria-label={e.name} onKeyDown={(k) => { if (k.key === 'Enter') go({ v: 'entry', id: i }); }}
              onPointerEnter={() => !mv && !thread && setHot(i)} onPointerLeave={() => setHot(null)} onContextMenu={(k) => show(k, [{ label: `Open ${e.name}`, run: () => go({ v: 'entry', id: i }) }, { label: 'Add a relationship…', run: () => setRb({ from: i }) }, { label: 'Family tree', run: () => go({ v: 'family', id: i }) }, { label: 'Take off this web', bad: true, sep: true, run: () => set('take off web', (x) => { delete x.nodes[i]; }) }], 'point')}
              onPointerDown={(k) => { if (k.button) return; k.stopPropagation(); drag(k, (dx, dy) => { setHot(null); setMv({ id: i, dx: dx / zk, dy: dy / zk }); }, (moved, u) => { setMv(null); if (moved) set('move', (x) => { x.nodes[i] = { x: Math.round(web.nodes[i].x + (u.clientX - k.clientX) / zk), y: Math.round(web.nodes[i].y + (u.clientY - k.clientY) / zk) }; }); else go({ v: 'entry', id: i }); }); }}>
              <Medal e={e} /><text y="60" textAnchor="middle" fontFamily="Fell" fontSize="18.500" fill="var(--ink)" stroke="var(--solid)" strokeWidth="4" paintOrder="stroke" strokeLinejoin="round">{e.name}</text>
              <circle className="no-export knot" cx="34" cy="-30" r="8" fill="var(--rubric)" stroke="var(--solid)" strokeWidth="2" opacity={hot === i ? 1 : 0} style={{ cursor: 'crosshair' }} onPointerDown={(k) => { if (k.button) return; k.stopPropagation(); drag(k, (_x, _y, u) => setThread({ from: i, ...at(u) }), (moved, u) => { setThread(null); const to = document.elementsFromPoint(u.clientX, u.clientY).map((q) => q.closest('[data-n]')?.getAttribute('data-n')).find((q) => q && q !== i); if (to) setRb({ from: i, to }); else if (!moved) setRb({ from: i }); }); }}><title>Drag to someone else to connect them</title></circle></g>; })}
          </g></svg>
        <div className="key noz">{TONES.filter((t) => all.some((r) => r.tone === t.id)).map((t) => <button key={t.id} aria-pressed={!web.mute.includes(t.id)} title={web.mute.includes(t.id) ? 'Show these' : 'Hide these'} onClick={() => set('filter', (x) => { x.mute = x.mute.includes(t.id) ? x.mute.filter((q: Tone) => q !== t.id) : [...x.mute, t.id]; })}><svg width="30" height="8"><path d="M1 4h28" stroke={`var(--t-${t.id})`} strokeWidth="2" strokeDasharray={t.dash} /></svg>{t.name}</button>)}</div>
        {!ids.length && <div className="chartnote hint">Nobody is on this web yet. Double-click to add someone.</div>}
        {ids.length > 1 && !rels.length && <div className="chartnote hint">Rest on a portrait and drag the red knot to another to connect them.</div>}
        <div className="zoomer noz"><Ico n="frame" title="Show everyone" onClick={fit} /></div>
      </div>
      {pick && <EntryPicker x={pick.x} y={pick.y} omit={ids} onClose={() => setPick(null)} onPick={(i) => set('add to web', (x) => { const n = Object.keys(x.nodes).length; x.nodes[i] = { x: Math.round(pick.at.x + (n % 5) * 14), y: Math.round(pick.at.y + (n % 3) * 14) }; })} />}
      {rb && <RelationBox {...rb} onClose={() => { setRb(null); }} />}{menu}
    </div>
  );
}
