import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { getW, useW } from '../store/world.ts';
import { toast } from '../store/app.ts';
import { plural } from '../model/text.ts';
import type { World } from '../model/types.ts';
import { Lnk, useMenu } from './kit.tsx';

/** A stretch of writing against the clock. Kept outside the page, so turning to another scene does not stop the sand. */
const useGlass = create<{ mins: number; from: number; had: number; world: string }>(() => ({ mins: 0, from: 0, had: 0, world: '' }));
const wrote = (w: World) => Object.values(w.log).reduce((a, b) => a + b, 0);
let t: ReturnType<typeof setTimeout> | undefined;
const stop = () => { clearTimeout(t); useGlass.setState({ mins: 0 }); };
export function turnGlass(mins: number, ms = mins * 60000) {
  clearTimeout(t); const w = getW(), had = wrote(w); useGlass.setState({ mins, from: Date.now(), had, world: w.meta.id });
  t = setTimeout(() => { const now = getW(); stop(); if (now?.meta.id === w.meta.id) toast(`The sand has run out: ${plural(Math.max(0, wrote(now) - had), 'word')} in ${plural(mins, 'minute')}.`, { act: { label: 'Turn it again', run: () => turnGlass(mins) } }); }, ms);
}
export function Sandglass({ quiet }: { quiet?: boolean }) {
  const g = useGlass(), log = useW((w) => w.log), id = useW((w) => w.meta.id), [, tick] = useState(0), [show, menu] = useMenu(), on = g.mins > 0 && g.world === id;
  useEffect(() => { if (!on) return; const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, [on]);
  if (!on) return quiet ? null : <><Lnk quiet title="Write against the clock" onClick={(e) => show(e, [10, 15, 20, 30, 45, 60].map((m) => ({ label: `${m} minutes`, run: () => turnGlass(m) })))}>turn the sandglass</Lnk>{menu}</>;
  const left = Math.max(0, g.mins * 60000 - (Date.now() - g.from)), f = left / (g.mins * 60000), m = Math.ceil(left / 60000), n = Math.max(0, Object.values(log).reduce((a, b) => a + b, 0) - g.had);
  return <span className="glass"><button title="The sandglass" onClick={(e) => show(e, [{ label: 'Turn it again', run: () => turnGlass(g.mins) }, { label: 'Lay it down', run: stop }])}>
    <svg viewBox="0 0 16 24" width="13" height="20" aria-hidden><path d={`M${8 - 5.500 * f} ${11.300 - 8.300 * f}H${8 + 5.500 * f}L8 11.500z`} fill="var(--rubric)" /><path d={`M2.500 21.500L${2.500 + 5.500 * (1 - f)} ${21.500 - 7 * (1 - f)}H${13.500 - 5.500 * (1 - f)}L13.500 21.500z`} fill="var(--rubric)" /><path d="M1 1.500h14M1 22.500h14M2.500 2C2.500 8 8 10 8 12S2.500 16 2.500 22M13.500 2C13.500 8 8 10 8 12s5.500 4 5.500 10" fill="none" stroke="currentColor" strokeWidth="1.500" /></svg>
    {m > 1 ? `${m} minutes left` : 'the last minute'}, {plural(n, 'word')}</button>{menu}</span>;
}
