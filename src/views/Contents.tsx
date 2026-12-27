import { useMemo } from 'react';
import { useW } from '../store/world.ts';
import { go, useApp } from '../store/app.ts';
import type { Route } from '../model/types.ts';
import { byOrder, num } from '../model/text.ts';
import { Rub } from '../ui/kit.tsx';

const FAMILY: Record<string, string[]> = { maps: ['maps', 'map'], webs: ['webs'], write: ['write'] };
export function Contents() {
  const meta = useW((w) => w.meta), kinds = useW((w) => w.kinds), entries = useW((w) => w.entries), nodes = useW((w) => w.nodes);
  const n = useW((w) => w), route = useApp((a) => a.route);
  const count = useMemo(() => { const c: Record<string, number> = {}; for (const e of Object.values(entries)) c[e.kind] = (c[e.kind] ?? 0) + 1; return c; }, [entries]);
  const words = useMemo(() => Object.values(nodes).reduce((a, x) => a + x.words, 0), [nodes]);
  const size = (d: object) => Object.keys(d).length;
  const here = (r: Route) => (route.v === 'entry' ? r.v === 'kind' && r.id === entries[route.id]?.kind : r.v === 'kind' ? route.v === 'kind' && route.id === r.id : (FAMILY[r.v] ?? [r.v]).includes(route.v));
  const Line = ({ to, children, n: fol }: { to: Route; children: React.ReactNode; n?: number }) => <li><button aria-current={here(to) ? 'page' : undefined} onClick={() => go(to)}><span className="fol">{fol ? num(fol) : ''}</span><span className="nm">{children}</span></button></li>;
  return (
    <div className="scroll"><div className="toc">
      <header><button onClick={() => go({ v: 'home' })}><Rub>{meta.title}</Rub></button>{meta.author && <div className="by">{meta.author}</div>}</header>
      <button className="find" onClick={() => useApp.setState({ finder: true })}>Find…<span className="kbd">Ctrl K</span></button>
      <h3>The world</h3>
      <ul>{Object.values(kinds).filter((k) => !k.hidden).sort(byOrder).map((k) => <Line key={k.id} to={{ v: 'kind', id: k.id }} n={count[k.id]}>{k.plural}</Line>)}</ul>
      <h3>Charts and maps</h3>
      <ul><Line to={{ v: 'timeline' }} n={count.event}>Timeline</Line><Line to={{ v: 'calendar' }} n={n.calendar.months.length}>Calendar</Line><Line to={{ v: 'maps' }} n={size(n.maps)}>Maps</Line><Line to={{ v: 'webs' }} n={size(n.relations)}>Relationships</Line><Line to={{ v: 'family' }}>Family trees</Line><Line to={{ v: 'boards' }} n={size(n.boards)}>Boards</Line></ul>
      <h3>The book</h3>
      <ul><Line to={{ v: 'write' }} n={words}>Manuscript</Line><Line to={{ v: 'tales' }} n={size(n.tales)}>Branching tales</Line><Line to={{ v: 'plot' }} n={size(n.threads)}>Plot grid</Line><Line to={{ v: 'concordance' }}>Appearances</Line><Line to={{ v: 'errata' }}>Errata</Line><Line to={{ v: 'ledger' }}>Progress</Line></ul>
      <h3>Workshop</h3>
      <ul><Line to={{ v: 'plates' }} n={Object.values(n.media).filter((m) => !m.hidden).length}>Art and pictures</Line><Line to={{ v: 'sketch' }} n={size(n.sketches)}>Sketchbook</Line><Line to={{ v: 'notes' }} n={size(n.notes)}>Notes</Line><Line to={{ v: 'tongues' }} n={size(n.tongues)}>Languages</Line><Line to={{ v: 'sheets' }} n={size(n.sheets)}>Stat sheets</Line><Line to={{ v: 'oracle' }} n={size(n.tables)}>Dice and tables</Line></ul>
      <ul className="foot-links"><Line to={{ v: 'press' }}>Import and export</Line><Line to={{ v: 'settings' }}>Settings</Line></ul>
    </div></div>
  );
}
