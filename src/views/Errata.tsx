import { useMemo, useState } from 'react';
import { edit, useW } from '../store/world.ts';
import { go } from '../store/app.ts';
import { errata, GROUPS, type Bit, type Erratum } from '../model/errata.ts';
import { plural } from '../model/text.ts';
import { Banded, Blank, Lnk } from '../ui/kit.tsx';
import { EntLink } from '../ui/fields.tsx';

export function Say({ bits }: { bits: Bit[] }) {
  return <>{bits.map((b, i) => (typeof b === 'string' ? <span key={i}>{b}</span> : 'e' in b ? <EntLink key={i} id={b.e} /> : <button key={i} className="ent it" onClick={() => go('n' in b ? { v: 'write', id: b.n } : 'm' in b ? { v: 'map', id: b.m } : { v: 'tales', id: b.tale })}>{b.t}</button>))}</>;
}
export function ErrataPage() {
  const w = useW((x) => x), all = useMemo(() => errata(w), [w]), stand = new Set(w.meta.letStand ?? []), [old, setOld] = useState(false);
  const live = all.filter((e) => !stand.has(e.key)), kept = all.filter((e) => stand.has(e.key)), sure = live.filter((e) => e.sure).length;
  const let1 = (key: string, on: boolean) => edit(on ? 'let it stand' : 'ask again', (d) => { const s = (d.meta.letStand ?? []).filter((k) => k !== key); d.meta.letStand = on ? [...s, key] : s; });
  const row = (e: Erratum, on: boolean) => <li key={e.key} className={e.sure ? 'sure' : ''}><p><Say bits={e.say} /></p><Lnk quiet onClick={() => let1(e.key, on)}>{on ? 'let it stand' : 'ask again'}</Lnk></li>;
  return <div className="scroll"><div className="sheet"><Banded title="Errata" cut="errata" at="50% 40%" sub={live.length ? `${sure ? `${plural(sure, 'thing')} that can’t be so${live.length > sure ? `, and ${live.length - sure} worth a look` : ''}` : `${plural(live.length, 'thing')} worth a look`}` : 'mistakes and contradictions in this world'}><p className="dim" style={{ maxWidth: 560 }}>Checked against the dates, families, maps and manuscript you have written down, on this computer. If something is meant to be that way, let it stand and it won’t be mentioned again.</p></Banded>
    {!live.length && <Blank title="Nothing wrong that I can find">{all.length ? 'Everything found was meant, or has been put right.' : 'The more dates, families and places you set down, the more there is to check.'}</Blank>}
    <div className="errata">{GROUPS.map(([g, name, about]) => { const l = live.filter((e) => e.group === g).sort((a, b) => Number(b.sure) - Number(a.sure)); return l.length > 0 && <section key={g}><h3 className="sect">{name}</h3><p className="hint">{about}</p><ul>{l.map((e) => row(e, true))}</ul></section>; })}</div>
    {kept.length > 0 && <p style={{ marginTop: 26 }}><Lnk quiet onClick={() => setOld(!old)}>{old ? 'Hide' : 'Show'} {plural(kept.length, 'thing')} you let stand</Lnk></p>}{old && <div className="errata"><ul>{kept.map((e) => row(e, false))}</ul></div>}
  </div></div>;
}
