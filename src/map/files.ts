import type { MapDoc, Media } from '../model/types.ts';
import { addPicture, edit, getW, mediaUrl } from '../store/world.ts';
import { bridge } from '../store/bridge.ts';
import { toast } from '../store/app.ts';
import { fileName } from '../model/text.ts';
import { newMap } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { paint, toBlob } from './render.ts';
import { asOf } from './time.ts';

const baseUrl = (m: MapDoc) => (m.base ? mediaUrl(getW().media[m.base]) : undefined);
/** Keeps a small finished picture of each map, for the index and title page. */
export async function keepThumb(id: string): Promise<void> {
  const all = getW()?.maps[id];
  if (!all) return;
  const m = asOf(all, getW().calendar.now?.y ?? null);
  const k = await paint(m, Math.min(1, 760 / m.w), baseUrl(m));
  const b = await toBlob(k, 'image/jpeg', .84), file = `mapthumb-${id}.jpg`;
  if (!getW()?.maps[id]) return;
  await bridge.putMedia(getW().meta.id, file, new Uint8Array(await b.arrayBuffer()));
  edit('thumb', (w) => { w.media[`mapthumb-${id}`] = { id: `mapthumb-${id}`, file, name: m.name, caption: '', credit: '', w: k.width, h: k.height, tags: [], added: Date.now(), source: 'map', hidden: true }; }, { silent: true });
}
export async function mapPng(m: MapDoc, scale: number, marks: boolean): Promise<Uint8Array> {
  return new Uint8Array(await (await toBlob(await paint(m, scale, baseUrl(m), marks))).arrayBuffer());
}
export async function exportPng(m: MapDoc, scale: number, marks: boolean, year = '') {
  const p = await bridge.saveFile(`${fileName(m.name + (year && `, ${year}`))}.png`, [{ name: 'PNG picture', extensions: ['png'] }], await mapPng(m, scale, marks));
  if (p) toast(`Saved to ${p}`);
}
export async function toPlates(m: MapDoc): Promise<Media> {
  const b = await toBlob(await paint(m, 1.5, baseUrl(m), true));
  const x = await addPicture(`${m.name}.png`, b, { source: 'map', caption: m.name });
  toast('A copy of the map is now in Art and pictures.');
  return x;
}
/** A map that can be opened and changed again, here or in someone else's Inkhorn. */
export async function exportInkmap(m: MapDoc) {
  let base: string | undefined, type = '';
  if (m.base) { const b = await (await fetch(baseUrl(m)!)).blob(); type = getW().media[m.base].file; const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); base = btoa(s); }
  const names = Object.fromEntries([...m.pins, ...m.regions].filter((p) => p.entry && getW().entries[p.entry]).map((p) => [p.entry!, getW().entries[p.entry!].name]));
  const p = await bridge.saveFile(`${fileName(m.name)}.inkmap`, [{ name: 'Inkhorn map', extensions: ['inkmap'] }], JSON.stringify({ inkmap: 1, map: m, base, file: type, names }));
  if (p) toast(`Saved to ${p}`);
}
const n = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const pts = (v: unknown): number[] => (Array.isArray(v) ? v.map((x) => n(x)).slice(0, 40000) : []);
export async function importInkmap(data: Uint8Array): Promise<string> {
  let o: { inkmap?: number; map?: MapDoc; base?: string; file?: string; names?: Record<string, string> };
  try { o = JSON.parse(new TextDecoder().decode(data)); } catch { throw new Error('This is not an Inkhorn map.'); }
  if (o.inkmap !== 1 || !o.map) throw new Error('This is not an Inkhorn map.');
  const s = o.map, w = getW(), order = Object.keys(w.maps).length;
  const m: MapDoc = { ...newMap(String(s.name ?? 'Map'), order), ...s, id: uid(), order, w: Math.min(8000, Math.max(200, n(s.w, 1800))), h: Math.min(8000, Math.max(200, n(s.h, 1260))) };
  // links only survive if this world has the entry too, by id or failing that by name
  const byName = new Map(Object.values(w.entries).map((e) => [e.name.toLowerCase(), e.id]));
  const link = (id?: string) => (id && w.entries[id] ? id : id && o.names?.[id] ? byName.get(o.names[id].toLowerCase()) : undefined);
  m.paths = (s.paths ?? []).map((p) => ({ ...p, pts: pts(p.pts) }));
  m.routes = (s.routes ?? []).map((p) => ({ ...p, pts: pts(p.pts) }));
  m.regions = (s.regions ?? []).map((p) => ({ ...p, pts: pts(p.pts), entry: link(p.entry) }));
  m.pins = (s.pins ?? []).map((p) => ({ ...p, entry: link(p.entry), map: p.map && w.maps[p.map] ? p.map : undefined }));
  delete m.base;
  if (o.base) m.base = (await addPicture(o.file || 'map.png', Uint8Array.from(atob(o.base), (c) => c.charCodeAt(0)), { source: 'map', hidden: true, name: m.name })).id;
  edit('import map', (d) => { d.maps[m.id] = m; });
  return m.id;
}
export async function mapFromPicture(name: string, data: Uint8Array | Blob): Promise<string> {
  const p = await addPicture(name, data, { source: 'map' });
  const k = Math.min(1, 6000 / Math.max(p.w, p.h));
  const m = newMap(p.name, Object.keys(getW().maps).length, { base: p.id, w: Math.round(p.w * k), h: Math.round(p.h * k), frame: false, ripples: false });
  edit('add map', (d) => { d.maps[m.id] = m; });
  return m.id;
}
