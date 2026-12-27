import { useMemo, useRef, useState } from 'react';
import type { Entry, Relation } from '../model/types.ts';
import { addEntry, addPicture, edit, getW, mediaUrl, patchEntry, removeEntry, undo, useW } from '../store/world.ts';
import { go, toast, useApp } from '../store/app.ts';
import { bridge, IMAGES } from '../store/bridge.ts';
import { byName, byOrder, clip, countNames, nameMatcher, nodeTitle, plain, plural } from '../model/text.ts';
import { cmpDate, ageAt, fmtDate, isDate } from '../model/calendar.ts';
import { RELATIONS, TONES } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { renameCount, renameEverywhere } from '../model/rename.ts';
import { Blank, Btn, Fld, Initial, Lnk, Modal, Rub, Text, useMenu } from '../ui/kit.tsx';
import { allTags, EntLink, EntryPicker, Particulars, saveRelation, Tags } from '../ui/fields.tsx';
import { Rich } from '../ui/rich.tsx';
import { PlatePicker } from '../ui/platepicker.tsx';
import { StatBlock } from './Stats.tsx';

/** "daughter of", "has as member", "sworn to" */
export const phrase = (label: string) => (/(^has |\b(of|to|by|with|for|from|in)$)/i.test(label) ? label : `${label} of`);
export const sideOf = (r: Relation, id: string) => (r.a === id ? { other: r.b, label: r.label } : { other: r.a, label: r.back });

export function EntryPage({ id }: { id: string }) {
  const e = useW((w) => w.entries[id]), kind = useW((w) => (e ? w.kinds[e.kind] : undefined)), entries = useW((w) => w.entries), kinds = useW((w) => w.kinds);
  const [show, menu] = useMenu();
  const [ask, setAsk] = useState<number | null>(null);
  const was = useRef(e?.name ?? '');
  const peers = useMemo(() => (e ? Object.values(entries).filter((x) => x.kind === e.kind).sort(byName) : []), [entries, e?.kind]);
  if (!e || !kind) return <div className="scroll"><div className="sheet"><Blank cut="lost" title="This page is gone">It was removed, or belonged to another version of this world. If that was just now, Ctrl+Z brings it back.</Blank></div></div>;
  const i = peers.findIndex((x) => x.id === id), prev = peers[i - 1], next = peers[i + 1];
  const renamed = (name: string) => {
    const old = was.current;
    was.current = name;
    if (!old || !name || old === name) return;
    const n = renameCount(getW(), old, id);
    if (n) toast(`“${old}” is still written in ${plural(n, 'place')}.`, { act: { label: `Change to “${clip(name, 24)}”`, run: () => { renameEverywhere(old, name, id); toast('Changed throughout.'); } } });
  };
  const more = (ev: React.MouseEvent) => show(ev, [
    { label: 'Export this page…', run: () => { useApp.setState({ route: { v: 'press' } }); sessionStorage.setItem('press-entry', id); } },
    { label: 'See relationships', run: () => go({ v: 'webs' }) },
    { label: 'Make a copy', run: () => go({ v: 'entry', id: addEntry({ ...structuredClone(e), id: uid(), name: `${e.name} (copy)`, created: Date.now(), updated: Date.now() }) }) },
    ...Object.values(kinds).filter((k) => k.id !== e.kind && !k.hidden).sort(byOrder).slice(0, 14).map((k, n) => ({ label: `File under ${k.plural.toLowerCase()}`, sep: n === 0, run: () => patchEntry(id, { kind: k.id }) })),
    { label: `Remove this ${kind.name.toLowerCase()}`, bad: true, sep: true, run: () => { const name = e.name; go({ v: 'kind', id: e.kind }, true); removeEntry(id); toast(`${name || 'The entry'} was removed.`, { act: { label: 'Put it back', run: () => undo() } }); } },
  ]);
  return (
    <div className="scroll"><div className="sheet">
      <div className="runhead"><span className="where"><button onClick={() => go({ v: 'kind', id: e.kind })}>{kind.plural}</button></span>
        <span className="tools"><Lnk quiet onClick={more}>more</Lnk></span></div>
      <div className="article">
        <div className="head">
          <div className="name-in"><Text className={`h1${e.name.length > 24 ? ' long' : ''}`} aria-label="Name" placeholder="Name" value={e.name} onChange={(v) => patchEntry(id, { name: v }, 'name')} onDone={renamed} />{e.name && <div className={`h1${e.name.length > 24 ? ' long' : ''}`} aria-hidden><Rub blue={kind.order % 2 === 0}>{e.name}</Rub></div>}</div>
          <Text className="ep" aria-label="In a few words" placeholder="In a few words" value={e.epithet} onChange={(v) => patchEntry(id, { epithet: v }, 'ep')} />
        </div>
        <div style={{ minWidth: 0 }}>
          {!!kind.prompts?.length && (ask == null ? !plain(e.body) && <div className="shuffle"><button className="lnk quiet" onClick={() => setAsk(Math.floor(Math.random() * 99))}>Give me a question to start from</button></div>
            : <div className="shuffle"><span className="pil">{kind.prompts[ask % kind.prompts.length]}</span><button className="lnk quiet" onClick={() => setAsk(ask + 1)}>another</button><button className="lnk quiet" onClick={() => setAsk(null)}>close</button></div>)}
          <Rich caps docKey={id} self={id} value={e.body} onChange={(body) => patchEntry(id, { body }, undefined, true)} place={`Write about ${e.name || 'this'}. Type @ to link a name.`} />
          <StatBlock e={e} />
          <Gallery e={e} />
          <Secret e={e} />
        </div>
        <aside className="margin">
          <Portrait e={e} />
          <Particulars key={id} e={e} />
          <section><h4>Also called</h4><Text value={e.aliases.join(', ')} placeholder="other names, with commas between" onChange={(v) => patchEntry(id, { aliases: v.split(',').map((s) => s.trim()).filter(Boolean) }, 'alias')} /></section>
          <Relations e={e} />
          <Where e={e} />
          <section><h4>Tags</h4><Tags value={e.tags} known={allTags(Object.values(entries))} onChange={(tags) => patchEntry(id, { tags })} /></section>
        </aside>
      </div>
      <div className="turn">{prev ? <button onClick={() => go({ v: 'entry', id: prev.id })} title="Previous page">☜ {prev.name}</button> : <span />}{next && <button onClick={() => go({ v: 'entry', id: next.id })} title="Next page">{next.name} ☞</button>}</div>
    </div>{menu}</div>
  );
}

function Portrait({ e }: { e: Entry }) {
  const m = useW((w) => (e.image ? w.media[e.image] : undefined));
  const [pick, setPick] = useState(false);
  const file = async () => { setPick(false); for (const f of await bridge.openFiles([IMAGES], false)) try { patchEntry(e.id, { image: (await addPicture(f.name, f.data)).id }); } catch (x) { toast((x as Error).message, { bad: true }); } };
  const drop = async (ev: React.DragEvent) => { const f = [...ev.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (!f) return; ev.preventDefault(); try { patchEntry(e.id, { image: (await addPicture(f.name, f)).id }); } catch (x) { toast((x as Error).message, { bad: true }); } };
  return (
    <figure className="portrait" onDrop={drop} onDragOver={(ev) => ev.preventDefault()}>
      {m ? <span className="engr"><img src={mediaUrl(m)} alt={m.caption || e.name} /></span> : <div style={{ width: 150 }}><Initial name={e.name} /></div>}
      <div className="acts"><Lnk quiet onClick={() => setPick(true)}>{m ? 'change picture' : 'add a picture'}</Lnk>{m && <Lnk quiet onClick={() => patchEntry(e.id, { image: undefined })}>take out</Lnk>}</div>
      {pick && <PlatePicker onClose={() => setPick(false)} onPick={(id) => { setPick(false); patchEntry(e.id, { image: id }); }} onFile={file} />}
    </figure>
  );
}
function Gallery({ e }: { e: Entry }) {
  const media = useW((w) => w.media);
  const [pick, setPick] = useState(false);
  const pics = e.gallery.map((g) => media[g]).filter(Boolean);
  const add = (ids: string[]) => patchEntry(e.id, { gallery: [...new Set([...getW().entries[e.id].gallery, ...ids])] });
  return (
    <section style={{ marginTop: 34 }}>
      {pics.length > 0 && <><h3 className="sect">Pictures</h3><div className="plates" style={{ paddingTop: 6 }}>{pics.map((m) => <figure key={m.id} className="plate"><span className="engr"><img src={mediaUrl(m)} alt={m.caption} loading="lazy" /></span><span className="cap">{m.caption || m.name}</span><button className="hint" onClick={() => patchEntry(e.id, { gallery: e.gallery.filter((x) => x !== m.id) })}>take out</button></figure>)}</div></>}
      <p style={{ marginTop: 10 }}><Lnk quiet onClick={() => setPick(true)}>Add more pictures to this page</Lnk></p>
      {pick && <PlatePicker onClose={() => setPick(false)} onPick={(id) => { setPick(false); add([id]); }} onFile={async () => { setPick(false); const ids: string[] = []; for (const f of await bridge.openFiles([IMAGES], true)) try { ids.push((await addPicture(f.name, f.data)).id); } catch (x) { toast((x as Error).message, { bad: true }); } add(ids); }} />}
    </section>
  );
}
function Secret({ e }: { e: Entry }) {
  const [open, setOpen] = useState(!!plain(e.secret));
  return open ? <section className="secret"><h3 className="sect">Secret notes</h3><p className="hint" style={{ marginBottom: 6 }}>Left out of everything you export unless you ask for it.</p><Rich short docKey={`${e.id}-s`} value={e.secret} onChange={(secret) => patchEntry(e.id, { secret }, undefined, true)} place="Twists, truths, things nobody in the story knows" /></section>
    : <p><Lnk quiet onClick={() => setOpen(true)}>Add a secret note</Lnk></p>;
}

function Relations({ e }: { e: Entry }) {
  const rel = useW((w) => w.relations);
  const [box, setBox] = useState<Relation | 'new' | null>(null);
  const mine = Object.values(rel).filter((r) => r.a === e.id || r.b === e.id).map((r) => ({ r, ...sideOf(r, e.id) }));
  const order = TONES.map((t) => t.id);
  mine.sort((a, b) => order.indexOf(a.r.tone) - order.indexOf(b.r.tone));
  return (
    <section className="rels"><h4>Relationships<button onClick={() => setBox('new')}>add</button></h4>
      <ul>{mine.map(({ r, other, label }) => <li key={r.id}><span><i>{phrase(label)}</i> <EntLink id={other} />{r.secret && <span className="hint"> (secret)</span>}</span><span className="x"><Lnk quiet onClick={() => setBox(r)}>edit</Lnk></span></li>)}</ul>
      {!mine.length && <p className="hint">None yet.</p>}
      {box && <RelationBox from={e.id} rel={box === 'new' ? undefined : box} onClose={() => setBox(null)} />}
    </section>
  );
}
export function RelationBox({ from, to, rel, onClose }: { from: string; to?: string; rel?: Relation; onClose(): void }) {
  const entries = useW((w) => w.entries);
  const side = rel && sideOf(rel, from);
  const [other, setOther] = useState(side?.other ?? to ?? ''), [label, setLabel] = useState(side?.label ?? ''), [back, setBack] = useState(rel ? (rel.a === from ? rel.back : rel.label) : '');
  const [tone, setTone] = useState<string>(rel?.tone ?? ''), [note, setNote] = useState(rel?.note ?? ''), [secret, setSecret] = useState(!!rel?.secret);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const choose = (l: string) => { setLabel(l); const k = RELATIONS.find((r) => r[0] === l) ?? RELATIONS.find((r) => r[1] === l); if (k) { setBack(k[0] === l ? k[1] : k[0]); setTone(k[2]); } };
  const me = entries[from]?.name ?? '', them = entries[other]?.name ?? '…';
  const ok = other && label.trim();
  return (
    <Modal onClose={onClose} width={560}>
      <h2>{rel ? 'Edit a relationship' : 'A new relationship'}</h2>
      <form onSubmit={(ev) => { ev.preventDefault(); if (!ok) return; saveRelation(from, other, label.trim(), { back: back.trim() || label.trim(), tone: tone || 'other', note, secret }, rel?.id); onClose(); }}>
        <p style={{ fontSize: 21, lineHeight: 1.7, margin: '12px 0 16px' }}>{me} is <input className="line" list="rels" autoFocus style={{ width: 150 }} aria-label="Relationship" placeholder="mentor" value={label} onChange={(ev) => choose(ev.target.value)} /> {label && phrase(label) === label ? '' : 'of '}
          <button type="button" className="lnk" onClick={(ev) => { const b = ev.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }); }}>{other ? them : 'whom?'}</button>.</p>
        <datalist id="rels">{[...new Set(RELATIONS.flatMap((r) => [r[0], r[1]]))].map((r) => <option key={r} value={r} />)}</datalist>
        <div className="col" style={{ gap: 14 }}>
          <Fld label={`And ${them} is, to ${me},`}><input className="line" value={back} onChange={(ev) => setBack(ev.target.value)} placeholder="the same" /></Fld>
          <Fld label="Kind of bond"><select className="line" value={tone} onChange={(ev) => setTone(ev.target.value)}><option value="">choose</option>{TONES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Fld>
          <Fld label="Remarks"><textarea className="line" rows={1} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="how it began, how it stands" /></Fld>
          <label><input type="checkbox" checked={secret} onChange={(ev) => setSecret(ev.target.checked)} /> Secret, so leave it out of exports</label>
        </div>
        <div className="foot">{rel && <button type="button" className="lnk" style={{ marginRight: 'auto' }} onClick={() => { edit('remove relation', (w) => { delete w.relations[rel.id]; }); onClose(); }}>Remove</button>}<Btn onClick={onClose}>Cancel</Btn><Btn label type="submit" disabled={!ok}>Save</Btn></div>
      </form>
      {at && <EntryPicker {...at} omit={[from]} onPick={setOther} onClose={() => setAt(null)} />}
    </Modal>
  );
}

/** Everywhere this entry turns up: events, scenes, maps, and other people's pages. */
function Where({ e }: { e: Entry }) {
  const w = useW((x) => x);
  const cal = w.calendar;
  const events = useMemo(() => Object.values(w.entries).filter((x) => x.kind === 'event' && x.id !== e.id && Object.values(x.fields).some((v) => v === e.id || (Array.isArray(v) && v.includes(e.id)))).sort((a, b) => (isDate(a.fields.start) && isDate(b.fields.start) ? cmpDate(cal, a.fields.start, b.fields.start) : 0)), [w.entries, e.id, cal]);
  const refs = useMemo(() => Object.values(w.entries).filter((x) => x.kind !== 'event' && x.id !== e.id).flatMap((x) => {
    const f = w.kinds[x.kind]?.fields.find((d) => { const v = x.fields[d.id]; return v === e.id || (Array.isArray(v) && v.includes(e.id)); });
    if (f) return [{ x, how: f.label.toLowerCase() }];
    return x.body.includes(`data-id="${e.id}"`) ? [{ x, how: 'mentions' }] : [];
  }).sort((a, b) => a.how.localeCompare(b.how) || byName(a.x, b.x)), [w.entries, w.kinds, e.id]);
  const scenes = useMemo(() => { const m = nameMatcher([e]); return Object.values(w.nodes).map((n) => ({ n, c: countNames(n.body, m).get(e.id) ?? 0 })).filter((x) => x.c || x.n.pov === e.id || x.n.place === e.id).sort((a, b) => a.n.order - b.n.order); }, [w.nodes, e]);
  const maps = Object.values(w.maps).filter((m) => m.pins.some((p) => p.entry === e.id) || m.regions.some((r) => r.entry === e.id));
  return <>
    {events.length > 0 && <section><h4>Events</h4><ul>{events.map((x) => { const a = ageAt(cal, e.fields.born, x.fields.start); return <li key={x.id}><EntLink id={x.id} />{isDate(x.fields.start) && <span className="faint">, {fmtDate(cal, x.fields.start)}{a != null && a >= 0 ? `, aged ${a}` : ''}</span>}</li>; })}</ul></section>}
    {scenes.length > 0 && <section><h4>In the manuscript</h4><ul>{scenes.slice(0, 14).map(({ n, c }) => <li key={n.id} style={{ display: 'flex' }}><button className="ent" onClick={() => go({ v: 'write', id: n.id })}>{nodeTitle(w, n)}</button><span className="gap" /><span className="faint">{n.pov === e.id ? 'viewpoint' : c ? `${c}×` : 'setting'}</span></li>)}</ul></section>}
    {maps.length > 0 && <section><h4>On maps</h4>{maps.map((m) => <div key={m.id}><button className="ent" onClick={() => go({ v: 'map', id: m.id })}>{m.name}</button></div>)}</section>}
    {refs.length > 0 && <section><h4>Referred to by</h4><ul>{refs.slice(0, 20).map(({ x, how }) => <li key={x.id}><EntLink id={x.id} /><span className="hint"> {how}</span></li>)}</ul></section>}
  </>;
}
