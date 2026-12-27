import { useCallback, useEffect, useRef, useState } from 'react';
import type { Sketch, SketchLayer } from '../model/types.ts';
import { addPicture, edit, forget, getW, loadImage, mediaUrl, undo as undoWorld, useW } from '../store/world.ts';
import { askText, during, go, toast, useApp } from '../store/app.ts';
import { bridge, IMAGES } from '../store/bridge.ts';
import { uid } from '../model/id.ts';
import { byOrder, fileName } from '../model/text.ts';
import { toBlob } from '../map/render.ts';
import { Banded, Blank, Btn, Fld, Ico, Lnk, Modal, Opening, Text, typing, useKeep, useMenu, useSize, useWheelZoom, type View } from '../ui/kit.tsx';
import vellum from '../assets/textures/vellum.webp';

type Tool = 'hand' | 'pen' | 'pencil' | 'brush' | 'rubber' | 'bucket' | 'line' | 'rect' | 'oval' | 'dropper' | 'move';
const TOOLS: [Tool, string, string, string][] = [['hand', 'hand', 'Look around', 'H'], ['pen', 'pen', 'Pen and ink', 'P'], ['pencil', 'pencil', 'Pencil', 'N'], ['brush', 'brush', 'Watercolour', 'B'], ['rubber', 'rubber', 'Rub out', 'E'], ['bucket', 'bucket', 'Fill', 'F'], ['line', 'line', 'Straight line', 'L'], ['rect', 'rect', 'Rectangle', 'R'], ['oval', 'oval', 'Oval', 'O'], ['dropper', 'dropper', 'Take up a colour', 'I'], ['move', 'move', 'Shift the layer', 'M']];
const PIGMENTS = ['#17130d', '#5c4630', '#8a6a42', '#b98d4f', '#d9b877', '#f3e7c6', '#8f2818', '#c05a3a', '#7d2c4d', '#c98a86', '#2f4a6b', '#6d8ba0', '#3f6f5b', '#7f9a6a', '#5d6b2c', '#a9742a', '#d8a93c', '#6b6660', '#a9a294', '#ffffff'];
const SIZES: [string, number, number][] = [['Portrait', 1200, 1500], ['Landscape', 1500, 1100], ['Square', 1300, 1300], ['Wide', 2000, 1000]];

export default function Sketchbook({ id }: { id?: string }) {
  const s = useW((w) => (id ? w.sketches[id] : undefined));
  return s ? <Easel key={s.id} s={s} /> : <Index />;
}
function Index() {
  const sketches = useW((w) => w.sketches), media = useW((w) => w.media);
  const [neu, setNeu] = useState(false), [show, menu] = useMenu();
  const list = Object.values(sketches).sort(byOrder);
  return <div className="scroll"><div className="sheet">
    {!list.length ? <><Opening title="Sketchbook" /><Blank cut="plates" title="None yet" actions={<Btn label onClick={() => setNeu(true)}>Begin a drawing</Btn>}>Pen, pencil and watercolour on layers. A tablet pen’s pressure is felt. Finished drawings can go straight among your pictures or onto someone’s page.</Blank></>
      : <><Banded title="Sketchbook" cut="plates" at="50% 30%"><Btn label onClick={() => setNeu(true)}>Begin a drawing</Btn></Banded><div className="plates" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>{list.map((s) => <button key={s.id} className="plate" onClick={() => go({ v: 'sketch', id: s.id })} onContextMenu={(e) => show(e, [{ label: 'Rename…', run: async () => { const n = await askText('Rename this drawing', 'Name', s.name); if (n) edit('rename', (w) => { w.sketches[s.id].name = n; }); } }, { label: 'Remove', bad: true, sep: true, run: () => { edit(`remove ${s.name}`, (w) => { delete w.sketches[s.id]; forget(w, s.id); }); toast(`${s.name} was removed.`, { act: { label: 'Put it back', run: () => undoWorld() } }); } }], 'point')}><span className="engr" style={{ aspectRatio: `${s.w} / ${s.h}` }}>{s.flat && media[s.flat] && <img src={`${mediaUrl(media[s.flat])}?${s.updated}`} alt="" />}</span><span className="cap">{s.name}</span></button>)}</div></>}
    {neu && <NewSketch onClose={() => setNeu(false)} n={list.length} />}{menu}
  </div></div>;
}
function NewSketch({ onClose, n }: { onClose(): void; n: number }) {
  const [name, setName] = useState(''), [k, setK] = useState(0), [paper, setPaper] = useState('laid');
  return <Modal onClose={onClose} width={440}><form onSubmit={(e) => { e.preventDefault(); const s: Sketch = { id: uid(), name: name.trim() || `Drawing ${n + 1}`, w: SIZES[k][1], h: SIZES[k][2], paper, order: Date.now(), updated: Date.now(), layers: [{ id: uid(6), name: 'Ink', visible: true, opacity: 1, blend: 'normal' }, { id: uid(6), name: 'Wash', visible: true, opacity: 1, blend: 'multiply' }] }; edit('new drawing', (w) => { w.sketches[s.id] = s; }); go({ v: 'sketch', id: s.id }); }}>
    <h2>A new drawing</h2><div className="col" style={{ gap: 16, marginTop: 12 }}><Fld label="Name"><input className="line" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Fld><Fld label="Leaf"><select className="line" value={k} onChange={(e) => setK(Number(e.target.value))}>{SIZES.map((s, i) => <option key={s[0]} value={i}>{s[0]}, {s[1]} by {s[2]}</option>)}</select></Fld><Fld label="Paper"><select className="line" value={paper} onChange={(e) => setPaper(e.target.value)}><option value="laid">Old laid paper</option><option value="#ffffff">White</option><option value="#2b241d">Black</option><option value="none">None (transparent)</option></select></Fld></div>
    <div className="foot"><Btn onClick={onClose}>Cancel</Btn><Btn label type="submit">Begin</Btn></div></form></Modal>;
}

interface Undo { layer: string; x: number; y: number; img: ImageData }
function Easel({ s }: { s: Sketch }) {
  const media = useW((w) => w.media);
  const [tool, setTool] = useState<Tool>('pen'), [color, setColor] = useState('#17130d'), [size, setSize] = useState(6), [flow, setFlow] = useState(.6), [layer, setLayer] = useState(s.layers[0].id), [v, setV] = useState<View>({ x: 0, y: 0, k: 0 }), [mouse, setMouse] = useState<[number, number] | null>(null), [held, setHeld] = useState(false), [n, setN] = useState(0), [ok, setOk] = useState(false);
  const [box, dim] = useSize<HTMLDivElement>(), cv = useRef<HTMLCanvasElement>(null), canv = useRef(new Map<string, HTMLCanvasElement>()), wet = useRef<{ c: HTMLCanvasElement; op: GlobalCompositeOperation; a: number } | null>(null), paper = useRef<HTMLImageElement | null>(null);
  const undos = useRef<Undo[]>([]), redos = useRef<Undo[]>([]), dirty = useRef(new Set<string>()), sr = useRef(s), vr = useRef(v), timer = useRef<ReturnType<typeof setTimeout>>(undefined), saving = useRef<Promise<void>>(Promise.resolve());
  const [show, menu] = useMenu(), focus = useApp((a) => a.focus);
  sr.current = s; vr.current = v;
  const cur = s.layers.find((l) => l.id === layer) ?? s.layers[0];
  useWheelZoom(box, setV, .1, 12);
  const get = (id: string) => { let c = canv.current.get(id); if (!c) { c = document.createElement('canvas'); c.width = sr.current.w; c.height = sr.current.h; canv.current.set(id, c); } return c; };
  const fit = useCallback(() => { const k = Math.min((dim.w - 40) / s.w, (dim.h - 40) / s.h); setV({ k, x: (dim.w - s.w * k) / 2, y: (dim.h - s.h * k) / 2 }); }, [dim.w, dim.h, s.w, s.h]);
  useEffect(() => { if (dim.w && !v.k) fit(); }, [dim.w, v.k, fit]); useKeep(dim, s, 40, v, setV);
  useEffect(() => { let off = false; void (async () => { paper.current = await loadImage(vellum); for (const l of sr.current.layers) if (l.media && media[l.media]) try { get(l.id).getContext('2d')!.drawImage(await loadImage(`${mediaUrl(media[l.media])}?${sr.current.updated}`), 0, 0); } catch { toast(`The layer “${l.name}” could not be read from disk.`, { bad: true }); } if (!off) setOk(true); })(); return () => { off = true; }; }, []);

  const flat = useCallback((c: CanvasRenderingContext2D, withPaper = true) => {
    const S = sr.current;
    if (withPaper && S.paper === 'laid' && paper.current) { for (let y = 0; y < S.h; y += 1024) for (let x = 0; x < S.w; x += 1024) c.drawImage(paper.current, x, y); } else if (withPaper && S.paper !== 'none' && S.paper !== 'laid') { c.fillStyle = S.paper; c.fillRect(0, 0, S.w, S.h); }
    for (const l of [...S.layers].reverse()) if (l.visible) {
      c.globalAlpha = l.opacity; c.globalCompositeOperation = l.blend === 'multiply' ? 'multiply' : 'source-over';
      const w = wet.current;
      if (w && l.id === cur.id) { const t = document.createElement('canvas'); t.width = S.w; t.height = S.h; const x = t.getContext('2d')!; x.drawImage(get(l.id), 0, 0); x.globalAlpha = w.a; x.globalCompositeOperation = w.op; x.drawImage(w.c, 0, 0); c.drawImage(t, 0, 0); } else c.drawImage(get(l.id), 0, 0);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }, [cur.id]);
  const draw = useCallback(() => {
    const k = cv.current, q = vr.current; if (!k || !q.k) return; const c = k.getContext('2d')!, d = devicePixelRatio || 1, S = sr.current;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, k.width, k.height); c.setTransform(q.k * d, 0, 0, q.k * d, q.x * d, q.y * d);
    c.shadowColor = '#2a120688'; c.shadowBlur = 16; c.shadowOffsetY = 5; c.fillStyle = S.paper === 'none' ? '#fff' : S.paper === 'laid' ? '#f0e4c8' : S.paper; c.fillRect(0, 0, S.w, S.h); c.shadowColor = 'transparent';
    if (S.paper === 'none') { c.fillStyle = '#ddd'; for (let y = 0; y < S.h; y += 40) for (let x = (y / 40) % 2 ? 40 : 0; x < S.w; x += 80) c.fillRect(x, y, 40, 40); }
    c.save(); c.beginPath(); c.rect(0, 0, S.w, S.h); c.clip(); c.imageSmoothingEnabled = q.k < 3; flat(c); c.restore();
  }, [flat]);
  useEffect(() => { const k = cv.current!, d = devicePixelRatio || 1; k.width = Math.round(dim.w * d); k.height = Math.round(dim.h * d); draw(); }, [dim.w, dim.h]);
  useEffect(() => { if (ok) draw(); }, [ok, v, n, s.layers, draw]);

  // --- keeping it -------------------------------------------------------------------------------
  const keep = useCallback(() => {
    clearTimeout(timer.current);
    saving.current = saving.current.then(async () => {
      if (!dirty.current.size) return;
      const S = sr.current, ids = [...dirty.current]; dirty.current.clear();
      const files: Record<string, string> = {}, world = getW()?.meta.id; if (!world) return;
      const put = async (c: HTMLCanvasElement, old: string | undefined, name: string) => { const b = await toBlob(c); const m = old ? getW()?.media[old] : undefined; if (m) { await bridge.putMedia(world, m.file, new Uint8Array(await b.arrayBuffer())); return m.id; } return (await addPicture(`${name}.png`, b, { hidden: true, source: 'sketch' })).id; };
      for (const i of ids) { const l = S.layers.find((x) => x.id === i); if (l) files[i] = await put(get(i), l.media, 'layer'); }
      const f = document.createElement('canvas'); f.width = S.w; f.height = S.h; flat(f.getContext('2d')!);
      const fl = await put(f, S.flat, S.name);
      edit('drawing', (w) => { const x = w.sketches[S.id]; if (!x) return; for (const l of x.layers) if (files[l.id]) l.media = files[l.id]; x.flat = fl; x.updated = Date.now(); }, { silent: true });
    }).catch((e) => { toast(`The drawing could not be saved: ${(e as Error).message}`, { bad: true }); });
    return saving.current;
  }, [flat]);
  const keepR = useRef(keep); keepR.current = keep;
  const mark = (id: string) => { dirty.current.add(id); clearTimeout(timer.current); timer.current = setTimeout(() => void keepR.current(), 1600); };
  useEffect(() => () => { void keepR.current(); }, []);
  const remember = (id: string) => { const c = get(id); undos.current.push({ layer: id, x: 0, y: 0, img: c.getContext('2d')!.getImageData(0, 0, c.width, c.height) }); if (undos.current.length > 24) undos.current.shift(); redos.current = []; };
  const swap = (from: Undo[], to: Undo[]) => { const u = from.pop(); if (!u) return; const c = get(u.layer).getContext('2d', { willReadFrequently: false })!; to.push({ ...u, img: c.getImageData(0, 0, sr.current.w, sr.current.h) }); c.putImageData(u.img, 0, 0); mark(u.layer); setN((x) => x + 1); };

  // --- hands ------------------------------------------------------------------------------------
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const b = box.current!.getBoundingClientRect(), q = vr.current; return [(e.clientX - b.left - q.x) / q.k, (e.clientY - b.top - q.y) / q.k]; };
  const down = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('.noz')) return;
    if (e.button === 1 || held || (tool === 'hand' && e.button === 0)) { e.preventDefault(); const q = vr.current, X = e.clientX, Y = e.clientY; const mv = (p: PointerEvent) => setV({ ...q, x: q.x + p.clientX - X, y: q.y + p.clientY - Y }), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); return; }
    if (e.button !== 0) return;
    if (tool === 'dropper') { const [x, y] = at(e), f = document.createElement('canvas'); f.width = s.w; f.height = s.h; const c = f.getContext('2d')!; flat(c); const d = c.getImageData(Math.floor(x), Math.floor(y), 1, 1).data; if (d[3]) setColor(`#${[d[0], d[1], d[2]].map((z) => z.toString(16).padStart(2, '0')).join('')}`); setTool('pen'); return; }
    if (!cur.visible) { toast(`The layer “${cur.name}” is hidden. Show it before drawing on it.`); return; }
    const c = get(cur.id).getContext('2d')!; const [x, y] = at(e);
    remember(cur.id); setN((q) => q + 1);
    if (tool === 'bucket') { fill(c, Math.floor(x), Math.floor(y), color, s.w, s.h); mark(cur.id); draw(); return; }
    if (tool === 'move') { const snap = document.createElement('canvas'); snap.width = s.w; snap.height = s.h; snap.getContext('2d')!.drawImage(c.canvas, 0, 0); const mv = (p: PointerEvent) => { const [X, Y] = at(p); c.clearRect(0, 0, s.w, s.h); c.drawImage(snap, Math.round(X - x), Math.round(Y - y)); draw(); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); mark(cur.id); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); return; }
    // strokes gather on a separate wet sheet, then dry onto the layer all at once
    const w = document.createElement('canvas'); w.width = s.w; w.height = s.h; const wc = w.getContext('2d')!; wc.lineCap = wc.lineJoin = 'round'; wc.fillStyle = wc.strokeStyle = tool === 'rubber' ? '#000' : color;
    wet.current = { c: w, op: tool === 'rubber' ? 'destination-out' : 'source-over', a: tool === 'brush' ? flow * .75 : tool === 'pencil' ? .85 : 1 };
    const tip = tool === 'brush' ? softTip(size, color) : tool === 'pencil' ? grainTip(size, color) : null;
    let px = x, py = y, pw = size * (e.pointerType === 'pen' ? .3 + e.pressure : .75), t0 = e.timeStamp, mx = x, my = y;
    const shape = tool === 'line' || tool === 'rect' || tool === 'oval';
    const stamp = (X: number, Y: number, k: number) => { if (!tip) return; const d = tip.width * k; if (tool === 'pencil') { wc.save(); wc.translate(X, Y); wc.rotate(Math.random() * 6.283); wc.drawImage(tip, -d / 2, -d / 2, d, d); wc.restore(); } else wc.drawImage(tip, X - d / 2, Y - d / 2, d, d); };
    const seg = (X: number, Y: number, press: number, pen: boolean, t: number) => {
      if (shape) { wc.clearRect(0, 0, s.w, s.h); wc.lineWidth = size; wc.beginPath(); if (tool === 'line') { wc.moveTo(x, y); wc.lineTo(X, Y); } else if (tool === 'rect') wc.rect(x, y, X - x, Y - y); else wc.ellipse((x + X) / 2, (y + Y) / 2, Math.abs(X - x) / 2, Math.abs(Y - y) / 2, 0, 0, 7); wc.stroke(); return; }
      const d = Math.hypot(X - px, Y - py), speed = d / Math.max(1, t - t0), want = size * (pen ? .25 + press * 1.1 : tool === 'pen' ? Math.max(.42, 1.1 - speed * .16) : 1);
      if (tip) { const st = Math.max(1, size * (tool === 'brush' ? .13 : .16)); for (let q = 0; q < d; q += st) stamp(px + ((X - px) * q) / d, py + ((Y - py) * q) / d, want / size); px = X; py = Y; }
      else { const nx = (px + X) / 2, ny = (py + Y) / 2; pw += (want - pw) * .35; wc.lineWidth = Math.max(.6, tool === 'rubber' ? size : pw); wc.beginPath(); wc.moveTo(mx, my); wc.quadraticCurveTo(px, py, nx, ny); wc.stroke(); mx = nx; my = ny; px = X; py = Y; }
      t0 = t;
    };
    if (!shape) { if (tip) stamp(x, y, 1); else { wc.beginPath(); wc.arc(x, y, Math.max(.4, (tool === 'rubber' ? size : pw) / 2), 0, 7); wc.fill(); } }
    let raf = 0; const paint = () => { raf ||= requestAnimationFrame(() => { raf = 0; draw(); }); }; paint();
    const mv = (p: PointerEvent) => { const l = p.getCoalescedEvents?.() ?? []; for (const q of l.length ? l : [p]) { const [X, Y] = at(q); seg(X, Y, q.pressure, q.pointerType === 'pen', q.timeStamp); } paint(); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); const q = wet.current!; wet.current = null; c.save(); c.globalAlpha = q.a; c.globalCompositeOperation = q.op; c.drawImage(q.c, 0, 0); c.restore(); mark(cur.id); draw(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (typing(e.target) || document.querySelector('dialog[open]')) return;
      const c = e.ctrlKey || e.metaKey;
      if (c && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) swap(redos.current, undos.current); else swap(undos.current, redos.current); return; }
      if (c && e.key.toLowerCase() === 'y') { e.preventDefault(); e.stopPropagation(); swap(redos.current, undos.current); return; }
      if (c || e.altKey) return;
      if (e.key === ' ' && !e.repeat) { e.preventDefault(); setHeld(true); } else if (e.key === '[') setSize((z) => Math.max(1, Math.round(z * .8))); else if (e.key === ']') setSize((z) => Math.min(200, Math.round(z * 1.25 + .5)));
      else { const t = TOOLS.find((q) => q[3].toLowerCase() === e.key.toLowerCase()); if (t) setTool(t[0]); }
    }, u = (e: KeyboardEvent) => { if (e.key === ' ') setHeld(false); };
    addEventListener('keydown', k, true); addEventListener('keyup', u); return () => { removeEventListener('keydown', k, true); removeEventListener('keyup', u); };
  });
  const setL = (id: string, p: Partial<SketchLayer>, key?: string) => { edit('layer', (w) => { Object.assign(w.sketches[s.id].layers.find((l) => l.id === id)!, p); }, { key: key && `${id}${key}`, silent: true }); dirty.current.add(id); mark(id); };
  const addLayer = (name: string, x: Partial<SketchLayer> = {}) => { const l: SketchLayer = { id: uid(6), name, visible: true, opacity: 1, blend: 'normal', ...x }; edit('add layer', (w) => { w.sketches[s.id].layers.unshift(l); }, { silent: true }); setLayer(l.id); return l.id; };
  const bring = () => during('Pasting in', async () => { for (const f of await bridge.openFiles([IMAGES], false)) { const u = URL.createObjectURL(new Blob([f.data as BlobPart], { type: f.name.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : '' })); try { const i = await loadImage(u), k = Math.min(1, s.w / i.naturalWidth, s.h / i.naturalHeight), id = addLayer(f.name.replace(/\.\w+$/, '')); get(id).getContext('2d')!.drawImage(i, (s.w - i.naturalWidth * k) / 2, (s.h - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k); mark(id); } finally { URL.revokeObjectURL(u); } } });
  const whole = () => { const f = document.createElement('canvas'); f.width = s.w; f.height = s.h; flat(f.getContext('2d')!); return f; };
  const i = s.layers.findIndex((l) => l.id === cur.id);
  return (
    <div className="mapdesk">
      <div className="runhead" style={{ margin: 0, padding: '14px 26px 6px 44px' }}><span className="where"><button onClick={() => go({ v: 'sketch' })}>Sketchbook</button></span><Text className="line" style={{ width: 280, fontFamily: 'var(--head)', fontSize: 21, border: 0 }} aria-label="Name" value={s.name} onChange={(name) => edit('rename', (w) => { w.sketches[s.id].name = name; }, { key: `sk${s.id}` })} />
        <span className="tools"><Ico small n="undo" title="Undo (Ctrl+Z)" disabled={!undos.current.length} onClick={() => swap(undos.current, redos.current)} /><Ico small n="redo" title="Redo (Ctrl+Shift+Z)" disabled={!redos.current.length} onClick={() => swap(redos.current, undos.current)} /><Lnk quiet onClick={() => useApp.setState({ focus: !focus })}>{focus ? 'show contents' : 'more room'}</Lnk><Lnk quiet onClick={(e) => show(e, [
          { label: 'Add to my pictures', run: () => void during('Pasting in', async () => { await addPicture(`${s.name}.png`, await toBlob(whole()), { source: 'sketch', caption: s.name }); toast('A copy is now among your plates.'); }) },
          { label: 'Save as a picture…', note: 'PNG', run: () => void during('Saving', async () => { const p = await bridge.saveFile(`${fileName(s.name)}.png`, [{ name: 'PNG picture', extensions: ['png'] }], new Uint8Array(await (await toBlob(whole())).arrayBuffer())); if (p) toast(`Saved to ${p}`); }) },
          { label: 'Bring in a picture as a layer…', sep: true, run: () => void bring() },
        ])}>save or bring in</Lnk></span></div>
      <div className="rail" role="toolbar" aria-label="Drawing tools">{TOOLS.map(([t, ic, nm, k]) => <Ico key={t} n={ic} title={`${nm} (${k})`} on={tool === t} onClick={() => setTool(t)} />)}</div>
      <div ref={box} className="mapview" style={{ cursor: held || tool === 'hand' ? 'grab' : tool === 'move' ? 'move' : ['bucket', 'dropper', 'line', 'rect', 'oval'].includes(tool) ? 'crosshair' : 'none', touchAction: 'none' }} onPointerDown={down} onPointerMove={(e) => setMouse(at(e))} onPointerLeave={() => setMouse(null)}>
        <canvas ref={cv} style={{ position: 'absolute', inset: 0, width: dim.w, height: dim.h }} />
        {mouse && !held && ['pen', 'pencil', 'brush', 'rubber'].includes(tool) && <svg className="marks" width={dim.w} height={dim.h}><circle cx={v.x + mouse[0] * v.k} cy={v.y + mouse[1] * v.k} r={Math.max(2, (size * v.k) / 2)} fill="none" stroke="#2b1d11" strokeWidth="1.200" /><circle cx={v.x + mouse[0] * v.k} cy={v.y + mouse[1] * v.k} r={Math.max(2, (size * v.k) / 2) + 1.200} fill="none" stroke="#fff8" strokeWidth="1" /></svg>}
        <div className="zoomer noz"><Ico n="plus" title="Closer" onClick={() => setV((q) => ({ k: q.k * 1.3, x: dim.w / 2 - (dim.w / 2 - q.x) * 1.3, y: dim.h / 2 - (dim.h / 2 - q.y) * 1.3 }))} /><Ico n="minus" title="Farther" onClick={() => setV((q) => ({ k: q.k / 1.3, x: dim.w / 2 - (dim.w / 2 - q.x) / 1.3, y: dim.h / 2 - (dim.h / 2 - q.y) / 1.3 }))} /><Ico n="frame" title="Whole leaf" onClick={fit} /></div>
      </div>
      <aside className="mappanel margin">
        <section className="col"><h4>Colour</h4><div className="pigments">{PIGMENTS.map((p) => <button key={p} aria-label={p} aria-pressed={color === p} style={{ background: p }} onClick={() => setColor(p)} />)}</div><label className="row tight"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 34, height: 24, padding: 0, border: '1px solid var(--ink2)', background: 'none' }} /><span className="hint">mix your own</span></label>
          <Fld label={`Breadth, ${size}`}><input type="range" min={1} max={200} value={size} onChange={(e) => setSize(Number(e.target.value))} /></Fld>{tool === 'brush' && <Fld label="Strength of the wash"><input type="range" min={.05} max={1} step={.05} value={flow} onChange={(e) => setFlow(Number(e.target.value))} /></Fld>}</section>
        <section><h4>Layers<button onClick={() => addLayer(`Layer ${s.layers.length + 1}`)}>add</button></h4>
          <ul className="layers">{s.layers.map((l) => <li key={l.id} className={l.id === cur.id ? 'at' : ''}><Ico small n={l.visible ? 'eye' : 'shut'} title={l.visible ? 'Hide' : 'Show'} onClick={() => setL(l.id, { visible: !l.visible })} /><button className="grow clip" onClick={() => setLayer(l.id)} onDoubleClick={async () => { const nm = await askText('Rename layer', 'Name', l.name); if (nm) setL(l.id, { name: nm }); }}>{l.name}</button></li>)}</ul>
          <div className="row tight" style={{ marginTop: 6 }}><Ico small n="up" title="Move up" disabled={i <= 0} onClick={() => { edit('layers', (w) => { const a = w.sketches[s.id].layers; const [x] = a.splice(i, 1); a.splice(i - 1, 0, x); }, { silent: true }); mark(cur.id); }} /><Ico small n="down" title="Move down" disabled={i >= s.layers.length - 1} onClick={() => { edit('layers', (w) => { const a = w.sketches[s.id].layers; const [x] = a.splice(i, 1); a.splice(i + 1, 0, x); }, { silent: true }); mark(cur.id); }} />
            <Ico small n="merge" title="Merge with the layer beneath" disabled={i >= s.layers.length - 1} onClick={() => { const b = s.layers[i + 1], c = get(b.id).getContext('2d')!; remember(b.id); undos.current = []; c.globalAlpha = cur.opacity; c.globalCompositeOperation = cur.blend === 'multiply' ? 'multiply' : 'source-over'; c.drawImage(get(cur.id), 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; edit('merge layers', (w) => { w.sketches[s.id].layers.splice(i, 1); }, { silent: true }); setLayer(b.id); mark(b.id); setN((q) => q + 1); }} />
            <Ico small n="bin" title="Remove this layer" disabled={s.layers.length < 2} onClick={() => { edit('remove layer', (w) => { w.sketches[s.id].layers.splice(i, 1); }, { silent: true }); setLayer(s.layers[i ? 0 : 1].id); undos.current = undos.current.filter((u) => u.layer !== cur.id); mark(s.layers[i ? 0 : 1].id); }} /></div>
          <Fld label="Opacity"><input type="range" min={0} max={1} step={.05} value={cur.opacity} onChange={(e) => setL(cur.id, { opacity: Number(e.target.value) }, 'op')} /></Fld>
          <label><input type="checkbox" checked={cur.blend === 'multiply'} onChange={(e) => setL(cur.id, { blend: e.target.checked ? 'multiply' : 'normal' })} /> Transparent, like a glaze</label></section>
        <p className="hint">Hold space to slide the leaf about. The [ and ] keys change the breadth.</p>
      </aside>{menu}
    </div>
  );
}
function softTip(size: number, color: string) { const n = Math.max(4, Math.ceil(size)), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!, g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, `${color}30`); g.addColorStop(.72, `${color}2a`); g.addColorStop(.9, `${color}22`); g.addColorStop(1, `${color}00`); x.fillStyle = g; x.fillRect(0, 0, n, n); return c; }
function grainTip(size: number, color: string) { const n = Math.max(3, Math.ceil(size)), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!; x.fillStyle = color; for (let i = 0; i < n * n * .55; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * n * .5; x.globalAlpha = .16 + Math.random() * .3; x.fillRect(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r, 1.200, 1.200); } return c; }
/** Flood fill with a little tolerance, so it runs up under the soft edge of a pen line. */
function fill(c: CanvasRenderingContext2D, x: number, y: number, color: string, w: number, h: number) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const im = c.getImageData(0, 0, w, h), d = im.data, i0 = (y * w + x) * 4, s = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]], t = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)), seen = new Uint8Array(w * h), st = [y * w + x];
  const like = (p: number) => { const i = p * 4; return Math.abs(d[i + 3] - s[3]) < 90 && (s[3] < 20 || (Math.abs(d[i] - s[0]) + Math.abs(d[i + 1] - s[1]) + Math.abs(d[i + 2] - s[2]) < 90)); };
  while (st.length) { let p = st.pop()!; if (seen[p]) continue; const row = p - (p % w); while (p > row && !seen[p - 1] && like(p - 1)) p--; let up = false, dn = false; for (; p < row + w && !seen[p] && like(p); p++) { seen[p] = 1; if (p >= w) { const q = !seen[p - w] && like(p - w); if (q && !up) st.push(p - w); up = q; } if (p < w * (h - 1)) { const q = !seen[p + w] && like(p + w); if (q && !dn) st.push(p + w); dn = q; } } }
  for (let p = 0; p < seen.length; p++) if (seen[p] || (p % w && seen[p - 1] === 1) || (p % w < w - 1 && seen[p + 1] === 1) || (p >= w && seen[p - w] === 1) || (p < w * (h - 1) && seen[p + w] === 1)) { const i = p * 4, a = d[i + 3] / 255, k = seen[p] ? 1 : 1 - a; if (seen[p]) { d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; d[i + 3] = 255; } else { for (let q = 0; q < 3; q++) d[i + q] = d[i + q] * (1 - k) + t[q] * k; d[i + 3] = 255; } }
  c.putImageData(im, 0, 0);
}
