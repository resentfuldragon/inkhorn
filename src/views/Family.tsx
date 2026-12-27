import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useW } from '../store/world.ts';
import { during, go } from '../store/app.ts';
import { kinOf, layTree } from '../model/kin.ts';
import { fmtYear, isDate } from '../model/calendar.ts';
import { byName } from '../model/text.ts';
import { Blank, Btn, Cut, drag, Ico, Lnk, Opening, useMenu, useSize, useWheelZoom, type View } from '../ui/kit.tsx';
import { Medal } from './Webs.tsx';
import { RelationBox } from './EntryPage.tsx';
import { NewEntryBtn } from './KindIndex.tsx';
import { saveDrawing, saveSvg } from '../ui/svgexport.ts';

const DX = 148, DY = 196;
export function Family({ id }: { id?: string }) {
  const entries = useW((w) => w.entries), relations = useW((w) => w.relations), cal = useW((w) => w.calendar);
  const kin = useMemo(() => kinOf(Object.values(relations).filter((r) => entries[r.a] && entries[r.b])), [relations, entries]);
  const people = useMemo(() => Object.values(entries).filter((e) => e.kind === 'character' || kin.parents.has(e.id) || kin.kids.has(e.id)).sort(byName), [entries, kin]);
  // start from whoever has the most family
  const root = (id && entries[id] ? id : undefined) ?? people.map((p) => ({ p, n: (kin.kids.get(p.id)?.size ?? 0) + (kin.parents.get(p.id)?.size ?? 0) })).sort((a, b) => b.n - a.n)[0]?.p.id;
  const tree = useMemo(() => (root ? layTree(root, kin) : null), [root, kin]);
  const [box, dim] = useSize<HTMLDivElement>(), svg = useRef<SVGSVGElement>(null), [v, setV] = useState<View>({ x: 0, y: 0, k: 0 }), [rb, setRb] = useState<string | null>(null), [show, menu] = useMenu();
  useWheelZoom(box, setV, .15, 2.5);
  const ns = tree ? [...tree.nodes.values()] : [], W = (Math.max(0, ...ns.map((n) => n.x)) + 1) * DX + 40, H = (Math.max(0, ...ns.map((n) => n.gen)) + 1) * DY + 10;
  const fit = useCallback(() => { const k = Math.min(1.1, dim.w / W, dim.h / H); setV({ k, x: (dim.w - W * k) / 2, y: Math.max(6, (dim.h - H * k) / 2) }); }, [dim.w, dim.h, W, H]);
  useEffect(() => { if (dim.w) fit(); }, [dim.w, dim.h, root, W, H]);
  if (!people.length) return <div className="scroll"><div className="sheet"><Opening title="Family trees" /><Blank cut="family" title="None yet" actions={<NewEntryBtn kind="character" label />}>Add characters and say who is whose parent, child, spouse or sibling, and their tree is drawn here.</Blank></div></div>;
  const X = (i: string) => tree!.nodes.get(i)!.x * DX + DX / 2 + 20, Y = (i: string) => tree!.nodes.get(i)!.gen * DY + 58;
  const years = (i: string) => { const f = entries[i].fields, b = isDate(f.born) ? fmtYear(cal, f.born.y) : '', d = isDate(f.died) ? fmtYear(cal, f.died.y) : ''; return b || d ? `${b || '?'} – ${d}` : ''; };
  const lanes = new Map<number, number>();
  return (
    <div className="fill"><div className="fillhead"><Opening title="Family trees" /><Cut band n="family" at="50% 44%" />
      <div className="controls"><span className="row tight"><span className="hint">the family of</span><select className="line" aria-label="Whose family" style={{ width: 220 }} value={root} onChange={(e) => go({ v: 'family', id: e.target.value }, true)}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></span><Btn small onClick={() => setRb(root!)}>Add a relative</Btn>
        <Lnk quiet onClick={(e) => { const run = (f: typeof saveDrawing) => { const g = svg.current!.querySelector('g.world')!, t = g.getAttribute('transform')!; g.removeAttribute('transform'); void during('Printing', () => f(svg.current!, { x: 0, y: 0, w: W, h: H }, `Family of ${entries[root!].name}`)).finally(() => g.setAttribute('transform', t)); }; show(e, [{ label: 'Save as a picture (PNG)…', run: () => run(saveDrawing) }, { label: 'Save as a drawing (SVG)…', run: () => run(saveSvg) }]); }}>export</Lnk></div></div>
      <div ref={box} className="webview" onPointerDown={(e) => { if (e.button > 1 || (e.target as Element).closest('[data-n],.noz')) return; const s = v; drag(e, (dx, dy) => setV({ ...s, x: s.x + dx, y: s.y + dy })); }}>
        <svg ref={svg} width={dim.w} height={dim.h}><g className="world" transform={`translate(${v.x} ${v.y}) scale(${v.k || 1})`}>
          {tree!.unions.map((u, n) => {
            const px = u.parents.map(X), py = Y(u.parents[0]), mid = px.reduce((a, b) => a + b, 0) / px.length, g = tree!.nodes.get(u.parents[0])!.gen, same = u.parents.length > 1 && u.parents.every((p) => tree!.nodes.get(p)!.gen === g);
            const lane = lanes.get(g) ?? 0; if (u.kids.length) lanes.set(g, lane + 1);
            const bar = py + 104 + (lane % 3) * 8, kx = u.kids.map(X), l = Math.min(...px), r = Math.max(...px);
            return <g key={n} stroke="var(--ink)" strokeWidth="1.500" fill="none">{same && <path d={`M${l + 40} ${py - 2.500}H${r - 40}M${l + 40} ${py + 2.500}H${r - 40}`} />}{u.kids.length > 0 && <><path d={`M${mid} ${same ? py + 3 : py + 78}V${bar}`} /><path d={`M${Math.min(mid, ...kx)} ${bar}H${Math.max(mid, ...kx)}`} />{u.kids.map((c) => <path key={c} d={`M${X(c)} ${bar}V${Y(c) - 46}`} />)}</>}</g>;
          })}
          {ns.map((n) => { const e = entries[n.id]; return <g key={n.id} data-n={n.id} data-peek={n.id} transform={`translate(${X(n.id)} ${Y(n.id)})`} style={{ cursor: 'pointer' }} tabIndex={0} role="button" aria-label={e.name} onKeyDown={(k) => { if (k.key === 'Enter') go({ v: 'entry', id: n.id }); }} onClick={() => go({ v: 'entry', id: n.id })} onContextMenu={(k) => show(k, [{ label: `Open ${e.name}`, run: () => go({ v: 'entry', id: n.id }) }, { label: 'Start the tree from here', run: () => go({ v: 'family', id: n.id }, true) }, { label: 'Add a relative…', run: () => setRb(n.id) }], 'point')}><Medal e={e} r={32} /><text y="58" textAnchor="middle" fontFamily="Fell" fontSize="18" fill={n.id === root ? 'var(--rubric)' : 'var(--ink)'} stroke="var(--solid)" strokeWidth="4" paintOrder="stroke">{e.name}</text><text y="75" textAnchor="middle" fontFamily="Fell" fontStyle="italic" fontSize="15.500" fill="var(--ink2)">{years(n.id)}</text></g>; })}
        </g></svg>
        {ns.length < 2 && <div className="chartnote hint">{entries[root!].name} has no relatives set down. Add a parent, child, spouse or sibling to begin the tree.</div>}
        <div className="zoomer noz"><Ico n="frame" title="Whole tree" onClick={fit} /></div>
      </div>{rb && <RelationBox from={rb} onClose={() => setRb(null)} />}{menu}</div>
  );
}
