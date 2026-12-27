import { useEffect, useRef, useState } from 'react';
import type { MapDoc } from '../model/types.ts';
import { edit, forget, getW, undo, useW } from '../store/world.ts';
import { askText, during, go, toast } from '../store/app.ts';
import { bridge, IMAGES } from '../store/bridge.ts';
import { newMap } from '../model/defaults.ts';
import { VOICES } from '../model/names.ts';
import { byOrder } from '../model/text.ts';
import { Banded, Blank, Btn, Fld, Modal, Opening, useMenu } from '../ui/kit.tsx';
import { MapThumb } from './Home.tsx';
import { generate, placeTitle, SHAPES, type Wish } from '../map/generate.ts';
import { drawGround, drawInk, ready, titleBox } from '../map/render.ts';
import { exportInkmap, exportPng, importInkmap, keepThumb, mapFromPicture } from '../map/files.ts';

const SIZES: [string, number, number][] = [['Landscape', 1800, 1260], ['Portrait', 1260, 1800], ['Square', 1500, 1500], ['Large landscape', 2700, 1890]];
export default function Maps() {
  const maps = useW((w) => w.maps);
  const [raise, setRaise] = useState(false), [fresh, setFresh] = useState(false);
  const [show, menu] = useMenu();
  const list = Object.values(maps).sort(byOrder);
  useEffect(() => { for (const m of list) if (!getW().media[`mapthumb-${m.id}`]) { void keepThumb(m.id).catch(console.error); break; } });
  const pic = () => during('Unrolling the map', async () => { let id = ''; for (const f of await bridge.openFiles([IMAGES], true)) id = await mapFromPicture(f.name, f.data); if (id) go({ v: 'map', id }); });
  const imp = () => during('Unrolling the map', async () => { let id = ''; for (const f of await bridge.openFiles([{ name: 'Inkhorn map', extensions: ['inkmap'] }], true)) id = await importInkmap(f.data); if (id) go({ v: 'map', id }); });
  const acts = <><Btn label onClick={() => setRaise(true)}>Raise a land by chance</Btn><Btn onClick={() => setFresh(true)}>Start from open sea</Btn><Btn onClick={() => void pic()}>Use a picture…</Btn><Btn onClick={() => void imp()}>Open an .inkmap…</Btn></>;
  return (
    <div className="scroll" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const f = [...e.dataTransfer.files].filter((x) => x.type.startsWith('image/') || x.name.endsWith('.inkmap')); if (f.length) { e.preventDefault(); void during('Unrolling the map', async () => { for (const x of f) if (x.name.endsWith('.inkmap')) await importInkmap(new Uint8Array(await x.arrayBuffer())); else await mapFromPicture(x.name, x); }); } }}><div className="sheet">
      {!list.length ? <><Opening title="Maps" /><Blank cut="maps" title="None yet" actions={acts}>Paint a coastline by hand, have one raised for you, or bring in a picture you already have and pin places to it.</Blank></> : <>
        <Banded title="Maps" cut="maps" at="50% 12%">{acts}</Banded>
        <div className="atlas">{list.map((m) => <figure key={m.id}><button className="plate" onClick={() => go({ v: 'map', id: m.id })} onContextMenu={(e) => show(e, [
          { label: 'Rename…', run: async () => { const n = await askText('Rename this map', 'Name', m.name); if (n) edit('rename map', (w) => { w.maps[m.id].name = n; }); } },
          { label: 'Save as a picture…', run: () => void during('Printing the map', () => exportPng(m, 2, true)) }, { label: 'Export to edit elsewhere…', run: () => void exportInkmap(m) },
          { label: 'Make a copy', run: () => edit('copy map', (w) => { const c = newMap(`${m.name} (copy)`, list.length); w.maps[c.id] = { ...structuredClone(m), id: c.id, name: c.name, order: c.order }; }) },
          { label: 'Remove', bad: true, sep: true, run: () => { edit(`remove ${m.name}`, (w) => { delete w.maps[m.id]; delete w.media[`mapthumb-${m.id}`]; forget(w, m.id); }); toast(`${m.name} was removed.`, { act: { label: 'Put it back', run: () => undo() } }); } },
        ], 'point')}><MapThumb id={m.id} /><span className="cap">{m.name}</span></button></figure>)}</div>
        <p className="hint" style={{ marginTop: 22, textAlign: 'center' }}>Right-click a map to rename, export or remove it.</p></>}
      {raise && <Raise onClose={() => setRaise(false)} />}{fresh && <Fresh onClose={() => setFresh(false)} />}{menu}
    </div></div>
  );
}
function add(m: MapDoc) { edit('add map', (w) => { w.maps[m.id] = m; }); go({ v: 'map', id: m.id }); }
function Fresh({ onClose }: { onClose(): void }) {
  const [name, setName] = useState(''), [s, setS] = useState(0);
  return <Modal onClose={onClose} width={460}><form onSubmit={(e) => { e.preventDefault(); add(newMap(name.trim() || 'Untitled map', Object.keys(getW().maps).length, { w: SIZES[s][1], h: SIZES[s][2] })); }}><h2>A new map</h2>
    <div className="col" style={{ gap: 16, marginTop: 12 }}><Fld label="Name"><input className="line" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Fld><Fld label="Sheet"><select className="line" value={s} onChange={(e) => setS(Number(e.target.value))}>{SIZES.map((x, i) => <option key={x[0]} value={i}>{x[0]}, {x[1]} by {x[2]}</option>)}</select></Fld></div>
    <div className="foot"><Btn onClick={onClose}>Cancel</Btn><Btn label type="submit">Begin</Btn></div></form></Modal>;
}
function Raise({ onClose }: { onClose(): void }) {
  const [o, setO] = useState<Wish>(() => ({ shape: 'continent', seed: Math.floor(Math.random() * 1e6), land: .5, mountains: .5, woods: .5, towns: .5, names: true, voice: VOICES[Math.floor(Math.random() * 3)].id }));
  const [size, setSize] = useState(0), [name, setName] = useState('');
  const cv = useRef<HTMLCanvasElement>(null), made = useRef<MapDoc | null>(null);
  const set = (p: Partial<Wish>) => setO((x) => ({ ...x, ...p }));
  useEffect(() => {
    let dead = false;
    const t = setTimeout(async () => {
      await ready();
      if (dead || !cv.current) return;
      const m = newMap('', 0, { w: SIZES[size][1], h: SIZES[size][2] });
      Object.assign(m, generate(m, o));
      const c = cv.current.getContext('2d')!;
      if (m.title) { const b = titleBox(c, m); Object.assign(m.title, placeTitle(m, b.w, b.h)); }
      made.current = m;
      const k = 1000 / m.w; cv.current.width = 1000; cv.current.height = Math.round(m.h * k);
      c.setTransform(k, 0, 0, k, 0, 0); drawGround(c, m); drawInk(c, m);
    }, 60);
    return () => { dead = true; clearTimeout(t); };
  }, [o, size]);
  const Sl = ({ k, t }: { k: 'land' | 'mountains' | 'woods' | 'towns'; t: string }) => <Fld label={t}><input type="range" min={0} max={1} step={.05} value={o[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></Fld>;
  return (
    <Modal onClose={onClose} width={1000}><h2>Raise a land</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 236px', gap: 30, marginTop: 12 }}>
        <div><span className="engr"><canvas ref={cv} style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', display: 'block' }} /></span></div>
        <div className="col" style={{ gap: 12 }}>
          <Btn onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })}>Try another</Btn>
          <Fld label="Shape"><select className="line" value={o.shape} onChange={(e) => set({ shape: e.target.value as Wish['shape'] })}>{SHAPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Fld>
          {Sl({ k: 'land', t: 'Dry land' })}{Sl({ k: 'mountains', t: 'Mountains' })}{Sl({ k: 'woods', t: 'Woods' })}{Sl({ k: 'towns', t: 'Settlements' })}
          <label><input type="checkbox" checked={o.names} onChange={(e) => set({ names: e.target.checked })} /> Write in names</label>
          {o.names && <Fld label="Names sound like"><select className="line" value={o.voice} onChange={(e) => set({ voice: e.target.value })}>{VOICES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Fld>}
          <Fld label="Sheet"><select className="line" value={size} onChange={(e) => setSize(Number(e.target.value))}>{SIZES.map((x, i) => <option key={x[0]} value={i}>{x[0]}</option>)}</select></Fld>
          <Fld label="Map’s name"><input className="line" value={name} placeholder="taken from the land" onChange={(e) => setName(e.target.value)} /></Fld>
        </div>
      </div>
      <div className="foot"><span className="hint" style={{ marginRight: 'auto' }}>Everything can be moved, renamed or painted over afterwards.</span><Btn onClick={onClose}>Cancel</Btn><Btn label onClick={() => { const m = made.current; if (m) add({ ...m, name: name.trim() || m.title?.text || 'A new land', order: Object.keys(getW().maps).length }); }}>Keep this one</Btn></div>
    </Modal>
  );
}
