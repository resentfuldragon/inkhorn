import type { Calendar, WDate } from './types.ts';

const mod = (a: number, n: number) => ((a % n) + n) % n;

export function isLeap(c: Calendar, y: number): boolean {
  return !!c.leap && c.leap.every > 0 && mod(y, c.leap.every) === 0;
}
export function monthDays(c: Calendar, y: number, m: number): number {
  const base = c.months[m - 1]?.days ?? 30;
  return isLeap(c, y) && c.leap!.month === m ? base + 1 : base;
}
export function baseYear(c: Calendar): number {
  return c.months.reduce((n, m) => n + m.days, 0) || 365;
}
/** Average length of a year in days, for drawing axes. */
export function meanYear(c: Calendar): number {
  return baseYear(c) + (c.leap && c.leap.every > 0 ? 1 / c.leap.every : 0);
}
/** Days from the first day of year 0 to the first day of year y. */
export function yearStart(c: Calendar, y: number): number {
  const leaps = c.leap && c.leap.every > 0 ? Math.ceil(y / c.leap.every) : 0;
  return y * baseYear(c) + leaps;
}
export function toDay(c: Calendar, d: WDate): number {
  let n = yearStart(c, d.y);
  const m = Math.min(Math.max(d.m ?? 1, 1), Math.max(c.months.length, 1));
  for (let i = 1; i < m; i++) n += monthDays(c, d.y, i);
  return n + Math.min(Math.max(d.d ?? 1, 1), monthDays(c, d.y, m)) - 1;
}
/** The last day a vague date could mean: a bare year runs to its end, a bare month likewise. */
export function toDayEnd(c: Calendar, d: WDate): number {
  if (d.m == null) return yearStart(c, d.y + 1) - 1;
  if (d.d == null) return toDay(c, { ...d, d: monthDays(c, d.y, d.m) });
  return toDay(c, d);
}
export function fromDay(c: Calendar, day: number): Required<Omit<WDate, 'circa'>> {
  day = Math.floor(day);
  let y = Math.floor(day / meanYear(c));
  while (yearStart(c, y) > day) y--;
  while (yearStart(c, y + 1) <= day) y++;
  let rest = day - yearStart(c, y);
  let m = 1;
  while (m < c.months.length && rest >= monthDays(c, y, m)) rest -= monthDays(c, y, m++);
  return { y, m, d: rest + 1 };
}
export function weekday(c: Calendar, day: number): number {
  return c.weekdays.length ? mod(day + c.firstWeekday, c.weekdays.length) : 0;
}
/** 0 is new, 0.5 is full. */
export function moonPhase(moon: { period: number; offset: number }, day: number): number {
  const p = Math.max(moon.period, 1);
  return mod(day - moon.offset, p) / p;
}
export function phaseName(p: number): string {
  return ['New', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full', 'Waning gibbous', 'Last quarter', 'Waning crescent'][Math.round(p * 8) % 8];
}
export function seasonAt(c: Calendar, d: WDate): string {
  if (!c.seasons.length || d.m == null) return '';
  const key = (m: number, x: number) => m * 1000 + x;
  const s = [...c.seasons].sort((a, b) => key(a.m, a.d) - key(b.m, b.d));
  const at = key(d.m, d.d ?? 1);
  let cur = s[s.length - 1];
  for (const x of s) if (key(x.m, x.d) <= at) cur = x;
  return cur.name;
}

export function eraOf(c: Calendar, y: number): Calendar['eras'][number] | null {
  const e = [...c.eras].sort((a, b) => a.start - b.start);
  let cur: Calendar['eras'][number] | null = null;
  for (const x of e) if (x.start <= y) cur = x;
  return cur;
}
export function fmtYear(c: Calendar, y: number): string {
  if (!c.eras.length) return String(y);
  const e = eraOf(c, y);
  if (e) return `${y - e.start + 1}${e.abbr ? ' ' + e.abbr : ''}`;
  const first = [...c.eras].sort((a, b) => a.start - b.start)[0];
  return `${first.start - y} before ${first.abbr || first.name}`;
}
export function fmtDate(c: Calendar, d: WDate | null | undefined, short = false): string {
  if (!d || typeof d !== 'object' || !Number.isFinite(d.y)) return '';
  const mo = d.m ? c.months[d.m - 1]?.name ?? `Month ${d.m}` : '';
  const s = [d.m && d.d ? String(d.d) : '', short ? mo.slice(0, 3) : mo, fmtYear(c, d.y)].filter(Boolean).join(' ');
  return (d.circa ? 'c. ' : '') + s;
}
export function isDate(v: unknown): v is WDate {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Number.isFinite((v as WDate).y);
}
export function cmpDate(c: Calendar, a: WDate, b: WDate): number {
  return toDay(c, a) - toDay(c, b);
}
/** Whole years lived between two dates, or null when it can't be told. */
export function ageAt(c: Calendar, born: unknown, at: unknown): number | null {
  if (!isDate(born) || !isDate(at)) return null;
  let n = at.y - born.y;
  if (at.m && born.m) {
    if (at.m < born.m || (at.m === born.m && at.d && born.d && at.d < born.d)) n--;
  }
  return n;
}
export function fmtSpan(c: Calendar, a: WDate, b: WDate): string {
  const days = toDay(c, b) - toDay(c, a);
  const yr = meanYear(c);
  if (days >= yr * 1.5) { const n = Math.round(days / yr); return `${n} years`; }
  if (a.d && b.d) return days === 1 ? '1 day' : `${days} days`;
  const mo = Math.max(1, Math.round(days / (yr / Math.max(1, c.months.length))));
  return mo === 1 ? '1 month' : `${mo} months`;
}
