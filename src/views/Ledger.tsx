import { useMemo, useState } from 'react';
import { edit, today, useW } from '../store/world.ts';
import { go } from '../store/app.ts';
import { STATUSES } from '../model/defaults.ts';
import { byOrder, clip, nodeTitle, num, numbering, plural, readingOrder } from '../model/text.ts';
import { Banded, Choice, Lnk, Num, useSize } from '../ui/kit.tsx';
import { sumWords } from './Manuscript.tsx';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const back = (n: number) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return d; };
/** Round steps for an axis, so the grid falls on numbers people say aloud. */
export function ticks(max: number, want = 4): number[] {
  if (max <= 0) return [0];
  const raw = max / want, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= raw)!, out: number[] = [];
  for (let v = 0; v <= max + s * .999; v += s) out.push(Math.round(v)); return [...new Set(out)];
}
export function streak(log: Record<string, number>): number { let n = 0; for (let i = (log[iso(back(0))] ?? 0) > 0 ? 0 : 1; (log[iso(back(i))] ?? 0) > 0; i++) n++; return n; }
export function Ledger() {
  const w = useW((x) => x), shelf = Object.values(w.books).sort(byOrder), [book, setBook] = useState(shelf[0]?.id ?? ''), [span, setSpan] = useState<'30' | '90'>('30'), [asTable, setT] = useState(false);
  const b = w.books[book] ?? shelf[0], order = useMemo(() => (b ? readingOrder(w, b.id).map((x) => x.node) : []), [w.nodes, b?.id]), no = useMemo(() => (b ? numbering(w, b.id) : undefined), [w.nodes, b?.id]);
  const total = order.reduce((a, n) => a + n.words, 0), days = Array.from({ length: Number(span) }, (_, i) => back(Number(span) - 1 - i)).map((d) => ({ d, n: w.log[iso(d)] ?? 0 })), written = days.filter((d) => d.n > 0), st = streak(w.log);
  const chapters = order.filter((n) => n.kind === 'chapter' || (n.kind === 'scene' && !n.parent)).map((n) => ({ n, c: sumWords(n.id, w.nodes) })), states = STATUSES.map(([k, t]) => ({ t, c: order.filter((n) => n.status === k).reduce((a, n) => a + n.words, 0), p: order.filter((n) => n.status === k && n.kind !== 'part').length })).filter((s) => s.p);
  const left = b?.deadline ? Math.ceil((new Date(`${b.deadline}T23:59:59`).getTime() - Date.now()) / 864e5) : null, need = b && left != null && left > 0 ? Math.ceil(Math.max(0, b.goal - total) / left) : null, frac = b?.goal ? Math.min(1, total / b.goal) : 0, done = Math.max(0, w.log[today()] ?? 0);
  return (
    <div className="scroll"><div className="sheet"><Banded title="Progress" cut="progress" at="50% 66%">
      {shelf.length > 1 && <><select className="line" aria-label="Book" value={b?.id} onChange={(e) => setBook(e.target.value)}>{shelf.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></>}</Banded>
      <div className="account"><div><div className="big">{num(total)}</div><p>words in {b?.title ?? 'the book'}</p>{b && b.goal > 0 && <><div className="ruler" role="img" aria-label={`${Math.round(frac * 100)} per cent of the goal`}><i style={{ width: `${frac * 100}%` }} /></div><p className="dim">{Math.round(frac * 100)}% of the {num(b.goal)} you are aiming for</p></>}</div>
        <dl className="facts wide"><div><dt>Today</dt><dd>{num(done)} of <Num title="Words a day" width={64} min={0} value={w.meta.dailyGoal} onChange={(v) => edit('daily goal', (d) => { d.meta.dailyGoal = v; }, { key: 'goal' })} /></dd></div>{st > 0 && <div><dt>Running</dt><dd>{plural(st, 'day')} without a gap</dd></div>}{written.length > 0 && <div><dt>On writing days</dt><dd>{num(Math.round(written.reduce((a, d) => a + d.n, 0) / written.length))} words, on average</dd></div>}
          {left != null && b && <div><dt>Deadline</dt><dd>{left > 0 ? `${plural(left, 'day')} left${need ? `, so ${num(need)} words a day` : ', and the goal is met'}` : 'has passed'}</dd></div>}{states.map((s) => <div key={s.t}><dt>{s.t}</dt><dd>{plural(s.p, 'piece')}{s.c ? `, ${num(s.c)} words` : ''}</dd></div>)}</dl></div>
      <h3 className="sect" style={{ marginTop: 34 }}>Words by day<span className="row" style={{ gap: 20, color: 'var(--ink2)', fontSize: 16.5 }}><Choice value={span} options={[['30', '30 days'], ['90', '90 days']]} onChange={setSpan} /><Lnk quiet onClick={() => setT(!asTable)}>{asTable ? 'as a chart' : 'as a table'}</Lnk></span></h3>
      {asTable ? <table className="reg"><thead><tr><th>Day</th><th className="r">Words</th></tr></thead><tbody>{[...days].reverse().filter((d) => d.n).map((d) => <tr key={iso(d.d)}><td>{d.d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</td><td className="r">{num(d.n)}</td></tr>)}{!written.length && <tr><td colSpan={2} className="hint">Nothing written in this time.</td></tr>}</tbody></table> : <Days days={days} goal={w.meta.dailyGoal} />}
      {chapters.length > 0 && <><h3 className="sect" style={{ marginTop: 34 }}>Length of chapters</h3><Lengths rows={chapters.map(({ n, c }) => ({ id: n.id, name: nodeTitle(w, n, no), c }))} /></>}
    </div></div>
  );
}
function Days({ days, goal }: { days: { d: Date; n: number }[]; goal: number }) {
  const [box, { w: W }] = useSize<HTMLDivElement>(), [on, setOn] = useState<number | null>(null), H = 210, L = 46, B = 24, T = 14, top = Math.max(goal, ...days.map((d) => d.n), 100), tk = ticks(top), max = tk[tk.length - 1], Y = (v: number) => T + (H - T - B) * (1 - v / max), step = (W - L) / days.length, bw = Math.min(24, Math.max(2, step - 2)), any = days.some((d) => d.n > 0), best = days.reduce((a, d, i) => (d.n > days[a].n ? i : a), 0);
  const bar = (x: number, v: number) => { return `M${x} ${Y(0)}V${Y(v)}H${x + bw}V${Y(0)}z`; };
  const cur = on != null ? days[on] : null;
  return <div ref={box} style={{ position: 'relative' }} onPointerLeave={() => setOn(null)}>{W > 0 && <svg width={W} height={H} style={{ display: 'block' }} role="img" aria-label="Words written each day">
    {tk.map((v) => <g key={v}><path d={`M${L} ${Y(v) + .5}H${W}`} stroke={v ? 'var(--hair)' : 'var(--ink3)'} /><text x={L - 8} y={Y(v) + 5} textAnchor="end" fontSize="14.500" fill="var(--ink3)">{num(v)}</text></g>)}
    {goal > 0 && goal <= max && <path d={`M${L} ${Y(goal)}H${W}`} stroke="var(--ink2)" strokeDasharray="5 4" />}
    {days.map((d, i) => { const x = L + i * step + (step - bw) / 2, first = d.d.getDate() === 1, lab = days.length <= 31 ? i % 5 === days.length % 5 - 1 || (days.length % 5 === 0 && i % 5 === 4) : first; return <g key={i}>{d.n > 0 && <path d={bar(x, d.n)} fill="var(--bar)" stroke="var(--ink)" strokeWidth="1" opacity={on == null || on === i ? 1 : .55} />}{lab && <text x={x + bw / 2} y={H - 5} textAnchor="middle" fontSize="14.500" fill="var(--ink3)">{d.d.toLocaleDateString(undefined, first || i < 5 || days.length > 31 ? { day: 'numeric', month: 'short' } : { day: 'numeric' })}</text>}{any && i === best && on == null && <text x={Math.min(W - 24, x + bw / 2)} y={Y(d.n) - 5} textAnchor="middle" fontSize="15" fill="var(--ink)">{num(d.n)}</text>}<rect x={L + i * step} y={T} width={step} height={H - T - B} fill="transparent" onPointerEnter={() => setOn(i)} /></g>; })}
    {!any && <text x={(W + L) / 2} y={H / 2 - 12} textAnchor="middle" fontStyle="italic" fontSize="17" fill="var(--ink3)">Words you write will be counted here, day by day.</text>}</svg>}
    {cur && on != null && <div className="tip" style={{ left: Math.max(70, Math.min(W - 70, L + (on + .5) * step)), top: Math.max(0, Y(Math.max(0, cur.n)) - 58) }}><b>{num(cur.n)}</b> {Math.abs(cur.n) === 1 ? 'word' : 'words'}<br /><span className="hint">{cur.d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' })}</span></div>}
    {goal > 0 && any && <p className="hint">The broken line is your {num(goal)} words a day.</p>}</div>;
}
function Lengths({ rows }: { rows: { id: string; name: string; c: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.c));
  return <ul className="lengths">{rows.map((r) => <li key={r.id}><button className="ent clip" onClick={() => go({ v: 'write', id: r.id })} title={r.name}>{clip(r.name, 60)}</button><span className="track"><i style={{ width: `${(r.c / max) * 100}%` }} /></span><span className="r">{num(r.c)}</span></li>)}</ul>;
}
