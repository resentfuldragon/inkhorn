import { useState } from 'react';
import type { OracleTable } from '../model/types.ts';
import { addEntry, edit, getW, undo, useW } from '../store/world.ts';
import { askText, go, toast } from '../store/app.ts';
import { newEntry } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { byOrder, num } from '../model/text.ts';
import { readRows, rollDice, rollTable, STARTERS, writeRows, type Roll } from '../model/dice.ts';
import { makeName, makeWord, tavern, VOICES } from '../model/names.ts';
import { Banded, Btn, Choice, Lnk, useMenu } from '../ui/kit.tsx';

export function Oracle() {
  const tables = useW((w) => w.tables), tongues = useW((w) => w.tongues), list = Object.values(tables).sort(byOrder), [show, menu] = useMenu();
  const [dice, setDice] = useState('2d6'), [rolls, setRolls] = useState<(Roll & { of: string; id: string })[]>([]), [bad, setBad] = useState(false), [got, setGot] = useState<Record<string, string[]>>({}), [ed, setEd] = useState<string | null>(null);
  const [voice, setVoice] = useState(VOICES[0].id), [what, setWhat] = useState<'person' | 'place' | 'inn'>('person'), [names, setNames] = useState<string[]>([]);
  const roll = (d: string) => { const r = rollDice(d); setBad(!r); if (r) setRolls((s) => [{ ...r, of: d, id: uid(5) }, ...s].slice(0, 9)); };
  const copy = (s: string) => { void navigator.clipboard.writeText(s); toast('Copied.'); };
  const make = () => { const v = VOICES.find((x) => x.id === voice), t = tongues[voice], out = new Set<string>(); for (let i = 0; i < 200 && out.size < 18; i++) { const n = what === 'inn' ? tavern() : v ? makeName(v, what) : t ? makeWord(t, 1 + Math.ceil(Math.random() * 2)) : ''; if (n) out.add(n[0].toUpperCase() + n.slice(1)); } setNames([...out]); };
  const starters = () => edit('starter tables', (w) => { const has = new Set(Object.values(w.tables).map((t) => t.name)); STARTERS.forEach(([name, rows], i) => { if (!has.has(name)) { const t: OracleTable = { id: uid(), name, order: Date.now() + i, rows: readRows(rows) }; w.tables[t.id] = t; } }); });
  const [last, ...past] = rolls;
  return (
    <div className="scroll"><div className="sheet"><Banded title="Dice and tables" cut="dice" at="50% 58%" />
      <div className="oracle"><section><h3 className="sect">Dice</h3><div className="row wrap" style={{ gap: 8 }}>{['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd%'].map((d) => <Btn small key={d} onClick={() => roll(d)}>{d}</Btn>)}</div>
        <form className="row" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); roll(dice); }}><input className="line" aria-label="Dice to roll" title="Such as 2d6+3, or 4d6kh3 to keep the highest three" value={dice} onChange={(e) => { setDice(e.target.value); setBad(false); }} /><Btn label small type="submit">Roll</Btn></form>{bad && <p className="red it">That isn’t dice I can read. Try 2d6+3, or 4d6kh3 to keep the highest three.</p>}
        {last && <div className="rolled" key={last.id}><span>{num(last.total)}</span><p className="hint">{last.of}: {last.show}</p></div>}{past.length > 0 && <p className="faint">before that: {past.map((p) => p.total).join(', ')}</p>}</section>
        <section><h3 className="sect">Names</h3><div className="row wrap" style={{ gap: '6px 18px' }}><Choice value={what} options={[['person', 'People'], ['place', 'Places'], ['inn', 'Inns']]} onChange={setWhat} />{what !== 'inn' && <select className="line" style={{ width: 180 }} aria-label="Sound" value={voice} onChange={(e) => setVoice(e.target.value)}>{VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}{Object.values(tongues).map((t) => <option key={t.id} value={t.id}>{t.name} (yours)</option>)}</select>}<Btn label small onClick={make}>Suggest</Btn></div>
          <p className="names">{names.map((n) => <button key={n} className="ent" onClick={(e) => show(e, [{ label: 'Copy', run: () => copy(n) }, { label: what === 'person' ? 'Add as a character' : 'Add as a place', run: () => { const id = addEntry(newEntry(what === 'person' ? 'character' : 'place', n)); toast(`${n} now has a page.`, { act: { label: 'Open it', run: () => go({ v: 'entry', id }) } }); } }])}>{n}</button>)}</p></section></div>
      <h3 className="sect" style={{ marginTop: 30 }}>Tables<span className="row" style={{ gap: 18 }}><button onClick={async () => { const n = await askText('A new table', 'Name', '', 'Add', 'Rumours in Saltmarket'); if (n) { const t: OracleTable = { id: uid(), name: n, order: Date.now(), rows: [] }; edit('new table', (w) => { w.tables[t.id] = t; }); setEd(t.id); } }}>new table</button>{!list.some((t) => STARTERS.some((s) => s[0] === t.name)) && <button onClick={starters}>add some to start with</button>}</span></h3>
      {!list.length && <p className="hint" style={{ margin: '10px 0' }}>A table is a list of results, one to a line. Roll on it when you need weather, trouble or a rumour.</p>}
      <div className="tables">{list.map((t) => <section key={t.id}><header><h4>{t.name}</h4><Lnk quiet onClick={(e) => show(e, [{ label: 'Rename…', run: async () => { const n = await askText('Rename this table', 'Name', t.name); if (n) edit('rename', (w) => { w.tables[t.id].name = n; }); } }, { label: 'Remove', bad: true, sep: true, run: () => { edit(`remove ${t.name}`, (w) => { delete w.tables[t.id]; }); toast(`${t.name} was removed.`, { act: { label: 'Put it back', run: () => undo() } }); } }])}>more</Lnk></header>
        {ed === t.id ? <><textarea className="line rows" autoFocus rows={7} aria-label={`Results of ${t.name}`} placeholder={'One result to a line\n3x This one is three times as likely\n[Weather] rolls on another table, {2d6} rolls dice'} defaultValue={writeRows(t)} onChange={(e) => { const rows = readRows(e.target.value); edit('edit table', (w) => { w.tables[t.id].rows = rows; }, { key: t.id }); }} /><p style={{ marginTop: 6 }}><Btn small onClick={() => setEd(null)}>Done</Btn></p></>
          : <><div className="row"><Btn small disabled={!t.rows.length} onClick={() => { const r = rollTable(t, Object.values(getW().tables)); setGot((g) => ({ ...g, [t.id]: [r, ...(g[t.id] ?? [])].slice(0, 4) })); }}>Roll</Btn><Lnk quiet onClick={() => setEd(t.id)}>{t.rows.length ? `edit its ${t.rows.length} results` : 'write its results'}</Lnk></div>{(got[t.id] ?? []).map((r, i) => <p key={`${r}${i}`} className={i ? 'faint' : 'got'}>{r}{!i && <button className="hint" style={{ marginLeft: 10 }} onClick={() => copy(r)}>copy</button>}</p>)}</>}</section>)}</div>
    </div>{menu}</div>
  );
}
