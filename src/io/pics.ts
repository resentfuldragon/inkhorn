import type { Media } from '../model/types.ts';
import { getW, loadImage, mediaUrl } from '../store/world.ts';
export interface Pic { data: Uint8Array; type: 'image/png' | 'image/jpeg' | 'image/gif'; ext: 'png' | 'jpg' | 'gif'; w: number; h: number; name: string }
export type Pics = Map<string, Pic>;
/** Fetches the pictures a document needs, in kinds every word processor can show, and no larger than print calls for. */
export async function gather(ids: string[], max = 2200): Promise<Pics> {
  const out: Pics = new Map();
  for (const id of new Set(ids)) {
    const m: Media | undefined = getW().media[id];
    if (!m) continue;
    try {
      const b = await (await fetch(mediaUrl(m))).blob(), big = Math.max(m.w, m.h) > max;
      if (!big && /^image\/(png|jpeg|gif)$/.test(b.type)) { const type = b.type as Pic['type']; out.set(id, { data: new Uint8Array(await b.arrayBuffer()), type, ext: type === 'image/png' ? 'png' : type === 'image/gif' ? 'gif' : 'jpg', w: m.w, h: m.h, name: m.caption || m.name }); continue; }
      const img = await loadImage(mediaUrl(m)), k = Math.min(1, max / Math.max(m.w, m.h)), w = Math.max(1, Math.round(m.w * k)), h = Math.max(1, Math.round(m.h * k)), c = new OffscreenCanvas(w, h), g = c.getContext('2d')!;
      g.drawImage(img, 0, 0, w, h);
      const photo = b.type === 'image/jpeg', f = await c.convertToBlob(photo ? { type: 'image/jpeg', quality: .88 } : { type: 'image/png' });
      out.set(id, { data: new Uint8Array(await f.arrayBuffer()), type: photo ? 'image/jpeg' : 'image/png', ext: photo ? 'jpg' : 'png', w, h, name: m.caption || m.name });
    } catch { /* a missing picture must not stop the book */ }
  }
  return out;
}
export function b64(u: Uint8Array): string { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }
/** Scales a picture to fit a box, never enlarging past its own size at 96 to the inch. */
export function fitBox(p: { w: number; h: number }, w: number, h: number) { const k = Math.min(1, w / p.w, h / p.h); return { w: Math.round(p.w * k), h: Math.round(p.h * k) }; }
