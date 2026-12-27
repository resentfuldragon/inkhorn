import { useMemo, useState } from 'react';
import type { Media } from '../model/types.ts';
import { addPicture, edit, forget, getW, mediaUrl, undo, useW } from '../store/world.ts';
import { during, go, toast } from '../store/app.ts';
import { bridge, IMAGES } from '../store/bridge.ts';
import { fileName, plural, roman } from '../model/text.ts';
import { Banded, Blank, Btn, Fld, Lnk, Modal, Opening, Text } from '../ui/kit.tsx';
import { EntLink, EntryPicker, Tags } from '../ui/fields.tsx';
import { mapFromPicture } from '../map/files.ts';

/** Every place a picture is used, so it isn't removed by surprise. */
export function usesOf(id: string): { entries: string[]; other: number } {
  const w = getW(), tag = `data-media="${id}"`;
  return { entries: Object.values(w.entries).filter((e) => e.image === id || e.gallery.includes(id) || e.body.includes(tag) || e.secret.includes(tag)).map((e) => e.id), other: Object.values(w.nodes).filter((n) => n.body.includes(tag)).length + Object.values(w.notes).filter((n) => n.body.includes(tag)).length + Object.values(w.boards).filter((b) => b.items.some((i) => i.k === 'image' && i.ref === id)).length + Object.values(w.maps).filter((m) => m.base === id).length };
}
export async function addFiles(files: { name: string; data: Uint8Array | Blob }[]) {
  const bad: string[] = []; let n = 0;
  for (const f of files) try { await addPicture(f.name, f.data); n++; } catch { bad.push(f.name); }
  if (n) toast(`${plural(n, 'picture')} added.`);
  if (bad.length) toast(`Could not read ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? ` and ${bad.length - 3} more` : ''}. Inkhorn takes PNG, JPEG, WebP, GIF, AVIF, SVG and BMP.`, { bad: true });
}
export function Plates() {
  const media = useW((w) => w.media);
  const [q, setQ] = useState(''), [tag, setTag] = useState(''), [open, setOpen] = useState<string | null>(null), [over, setOver] = useState(false);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const all = useMemo(() => Object.values(media).filter((m) => !m.hidden).sort((a, b) => a.added - b.added), [media]);
  const list = all.filter((m) => (!tag || m.tags.includes(tag)) && `${m.name} ${m.caption} ${m.credit} ${m.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  const tags = [...new Set(all.flatMap((m) => m.tags))].sort();
  const imp = () => during('Pasting in', async () => addFiles(await bridge.openFiles([IMAGES], true)));
  const exp = (ms: Media[]) => during('Copying pictures', async () => {
    if (!ms.length) return;
    const p = await bridge.saveMany(ms.map((m) => ({ name: `${fileName(m.caption || m.name)}.${m.file.split('.').pop()}`, data: null, media: [getW().meta.id, m.file] })));
    if (p) { toast(`${plural(ms.length, 'picture')} saved in ${p}`); setPicked(null); }
  });
  const cols: Media[][] = [[], [], [], []], hs = [0, 0, 0, 0];
  for (const m of list) { const i = hs.indexOf(Math.min(...hs)); cols[i].push(m); hs[i] += m.h / m.w + .28; }
  const cur = open ? media[open] : undefined, i = cur ? list.indexOf(cur) : -1;
  return (
    <div className={`scroll${over ? ' dropping' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length) void during('Pasting in', () => addFiles(f.map((x) => ({ name: x.name, data: x })))); }}><div className="sheet">
      {!all.length ? <><Opening title="Art and pictures" /><Blank cut="plates" title="None yet" actions={<><Btn label onClick={() => void imp()}>Add pictures…</Btn><Btn onClick={() => go({ v: 'sketch' })}>Draw one</Btn></>}>Drop files anywhere on this page, or choose them. Copies are kept inside the world, so nothing breaks if the originals move.</Blank></> : <>
        <Banded title="Art and pictures" cut="plates" at="50% 30%"><Btn label onClick={() => void imp()}>Add pictures…</Btn><input className="line" placeholder={`Search ${plural(all.length, 'picture')}`} aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />{tags.length > 0 && <select className="line" style={{ width: 150 }} aria-label="Tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">every tag</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
          {picked ? <span className="row"><span>{picked.size} chosen</span><Lnk onClick={() => setPicked(new Set(list.map((m) => m.id)))}>all</Lnk><Lnk onClick={() => void exp([...picked].map((x) => media[x]))}>save to a folder…</Lnk><Lnk quiet onClick={() => setPicked(null)}>never mind</Lnk></span> : <Lnk quiet onClick={() => setPicked(new Set())}>choose several to export</Lnk>}</Banded>
        {!list.length && <p className="dim">Nothing matches.</p>}
        <div className="masonry">{cols.map((c, k) => <div key={k}>{c.map((m) => <button key={m.id} className="plate" aria-pressed={picked ? picked.has(m.id) : undefined} onClick={() => { if (picked) { const s = new Set(picked); if (!s.delete(m.id)) s.add(m.id); setPicked(s); } else setOpen(m.id); }}><span className="engr" style={picked?.has(m.id) ? { outline: '2.500px solid var(--rubric)' } : undefined}><img src={mediaUrl(m)} alt={m.caption || m.name} loading="lazy" style={{ aspectRatio: `${m.w} / ${m.h}` }} /></span><span className="no">Plate {roman(all.indexOf(m) + 1)}</span><span className="cap">{m.caption || m.name}</span></button>)}</div>)}</div></>}
    </div>{cur && <PlateView m={cur} onClose={() => setOpen(null)} prev={list[i - 1]?.id} next={list[i + 1]?.id} go={setOpen} known={tags} />}</div>
  );
}
function PlateView({ m, onClose, prev, next, go: turn, known }: { m: Media; onClose(): void; prev?: string; next?: string; go(id: string): void; known: string[] }) {
  const set = (p: Partial<Media>, key?: string) => edit('picture', (w) => { Object.assign(w.media[m.id], p); }, { key: key && `${m.id}-${key}` });
  const uses = usesOf(m.id);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const save = () => during('Saving', async () => { const ext = m.file.split('.').pop()!; const b = new Uint8Array(await (await fetch(mediaUrl(m))).arrayBuffer()); const p = await bridge.saveFile(`${fileName(m.caption || m.name)}.${ext}`, [{ name: 'Picture', extensions: [ext] }], b); if (p) toast(`Saved to ${p}`); });
  return (
    <Modal onClose={onClose} width={1120}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 256px', gap: 32 }}>
        <div style={{ display: 'grid', placeItems: 'center' }}><span className="engr" style={{ maxWidth: '100%' }}><img src={mediaUrl(m)} alt={m.caption || m.name} style={{ maxHeight: '72vh', width: 'auto', maxWidth: '100%', filter: 'none' }} /></span></div>
        <div className="margin" style={{ gap: 16 }}>
          <Fld label="Caption"><Text area value={m.caption} placeholder={m.name} onChange={(caption) => set({ caption }, 'cap')} /></Fld>
          <Fld label="Artist or source"><Text value={m.credit} onChange={(credit) => set({ credit }, 'credit')} /></Fld>
          <div><span className="fld"><span className="cap">Tags</span></span><Tags value={m.tags} known={known} onChange={(tags) => set({ tags })} /></div>
          <section><h4>Used by<button onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }); }}>add to a page</button></h4>{uses.entries.map((e) => <div key={e} onClick={onClose}><EntLink id={e} /></div>)}{!uses.entries.length && <p className="hint">{uses.other ? 'Text, boards or maps' : 'Nothing yet'}</p>}</section>
          <p className="faint">{m.w} by {m.h} points</p>
          <div className="col" style={{ alignItems: 'flex-start', gap: 6 }}><Lnk onClick={() => void save()}>Save a copy…</Lnk><Lnk quiet onClick={() => { onClose(); void during('Unrolling the map', async () => { const b = await (await fetch(mediaUrl(m))).blob(); go({ v: 'map', id: await mapFromPicture(`${m.name}.${m.file.split('.').pop()}`, b) }); }); }}>Use it as a map</Lnk>
            <Lnk quiet onClick={() => { onClose(); edit('remove picture', (w) => { delete w.media[m.id]; forget(w, m.id); }); toast(`${m.caption || m.name} was removed.`, { act: { label: 'Put it back', run: () => undo() } }); }}>Remove from this world</Lnk></div>
        </div>
      </div>
      <div className="foot" style={{ justifyContent: 'space-between' }}><span className="row">{prev && <Lnk quiet onClick={() => turn(prev)}>☜ previous</Lnk>}{next && <Lnk quiet onClick={() => turn(next)}>next ☞</Lnk>}</span><Btn onClick={onClose}>Close</Btn></div>
      {at && <EntryPicker {...at} onClose={() => setAt(null)} onPick={(id) => edit('add picture to page', (w) => { const e = w.entries[id]; if (!e.image) e.image = m.id; else if (!e.gallery.includes(m.id)) e.gallery.push(m.id); })} />}
    </Modal>
  );
}
