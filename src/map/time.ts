import type { Dated, MapDoc, World } from '../model/types.ts';
import { isDate } from '../model/calendar.ts';

/** Was it there in that year? Undated things always were. */
export const stands = (x: Dated, year: number | null) => year == null || ((x.from ?? -Infinity) <= year && year <= (x.until ?? Infinity));
const LISTS = ['pins', 'regions', 'routes', 'labels', 'stamps', 'paths'] as const;
export const datedIn = (m: MapDoc): Dated[] => LISTS.flatMap((k) => (m[k] as Dated[]).filter((x) => x.from != null || x.until != null));

/** The map as it was in one year. Lists that lose nothing are passed on as they are, so nothing is redrawn needlessly. */
export function asOf(m: MapDoc, year: number | null): MapDoc {
  if (year == null) return m;
  const o = { ...m };
  for (const k of LISTS) { const all = m[k] as Dated[], l = all.filter((x) => stands(x, year)); if (l.length !== all.length) (o[k] as Dated[]) = l; }
  return o;
}
export interface Happening { id: string; name: string; place: string; from: number; to: number }
/** Events set in a place that is marked on this map. */
export function happenings(m: MapDoc, entries: World['entries']): Happening[] {
  const here = new Set([...m.pins, ...m.regions].map((p) => p.entry).filter(Boolean));
  return Object.values(entries).filter((e) => e.kind === 'event' && isDate(e.fields.start) && typeof e.fields.place === 'string' && here.has(e.fields.place))
    .map((e) => { const s = e.fields.start as { y: number }, z = e.fields.end; return { id: e.id, name: e.name, place: String(e.fields.place), from: s.y, to: isDate(z) ? z.y : s.y }; }).sort((a, b) => a.from - b.from);
}
/** Every year in which something on the map appears, goes, or happens. */
export function turns(m: MapDoc, hs: Happening[], now?: number): number[] {
  const s = new Set<number>(hs.map((h) => h.from));
  for (const x of datedIn(m)) { if (x.from != null) s.add(x.from); if (x.until != null) s.add(x.until + 1); }
  if (now != null) s.add(now);
  return [...s].sort((a, b) => a - b);
}
