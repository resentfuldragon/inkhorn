// Stat sheets going out to documents and spreadsheets, and coming back from the latter.
import type { Entry, Id, StatDef, Stats, StatSheet, World } from '../model/types.ts';
import { readCsv, writeCsv } from '../model/csv.ts';
import { isRows, key, reckon, tell, tellMore, typed } from '../model/sheets.ts';
import { byName } from '../model/text.ts';
import { para, type Block, type Run } from './blocks.ts';

/** Names over figures, no more than six to a row so that it fits the narrowest page. */
function figures(l: [string, string][]): Block {
  const wide = Math.ceil(l.length / Math.ceil(l.length / 6)), rows: { head: boolean; cells: Block[][] }[] = [];
  for (let i = 0; i < l.length; i += wide) for (const q of [0, 1]) rows.push({ head: q === 0, cells: Array.from({ length: wide }, (_x, c) => [para(l[i + c]?.[q] ?? '')]) });
  return { k: 'table', rows };
}
/** A stat sheet as it is printed: a line for each thing said, lists as lists, and a proper row of figures as a table. */
export function statBlocks(w: World, e: Entry): Block[] {
  const s = e.stats && w.sheets[e.stats.sheet];
  if (!s || !e.stats) return [];
  const st = e.stats, got = reckon(s, st), out: Block[] = [];
  let lines: { short: [string, string] | null; runs: Run[] }[] = [], head: string | null = null;
  const put = (...b: Block[]) => { if (head) out.push({ k: 'h', level: 4, runs: [{ t: head }] }); head = null; out.push(...b); };
  const flush = () => {
    let said: Run[][] = [];
    const say = () => { if (said.length) put({ k: 'list', ordered: false, flat: true, items: said.map((runs) => [{ k: 'p', runs }]) }); said = []; };
    for (let i = 0, n = 0; i < lines.length; i = n) {
      for (n = i; lines[n]?.short; ) n++;
      if (n - i >= 4) { say(); put(figures(lines.slice(i, n).map((l) => l.short!))); } else { n = Math.max(n, i + 1); said.push(...lines.slice(i, n).map((l) => l.runs)); }
    }
    say(); lines = [];
  };
  for (const d of s.stats) {
    if (d.type === 'heading') { flush(); head = d.name; continue; }
    const t = tell(d, st, got).trim(), more = tellMore(d, st, got).trim(), v = st.v[d.id];
    if (d.type === 'list') {
      const rows = (isRows(v) ? v : []).filter((r) => r.name.trim() || r.much.trim() || r.note.trim());
      if (!rows.length) continue;
      flush();
      put({ k: 'list', ordered: false, flat: true, items: [[{ k: 'p', runs: [{ t: d.name, b: true }] }]] }, { k: 'list', ordered: false, items: rows.map((r) => { const runs: Run[] = [{ t: r.name.trim() || '…', b: true }]; if (r.much.trim()) runs.push({ t: `, ${r.much.trim()}`, i: true }); if (r.note.trim()) runs.push({ t: `${/[.!?…]$/.test(r.much.trim()) ? '' : '.'} ${r.note.trim()}` }); return [{ k: 'p', runs }]; }) });
    } else if (t || more) lines.push({ short: !more && t.length < 14 && d.type !== 'words' && d.type !== 'degree' ? [d.short || d.name, t] : null, runs: [{ t: `${d.name}: `, b: true }, ...(t ? [{ t: `${t}${more ? (/[.!?…]$/.test(t) ? ' ' : '. ') : ''}` }] : []), ...(more ? [{ t: more, i: !!t }] : [])] });
  }
  flush();
  return out.length ? [{ k: 'h', level: 3, runs: [{ t: s.name }] }, ...out] : [];
}
export function statsCsv(s: StatSheet, who: (Entry & { stats: Stats })[]): string {
  const cols = s.stats.filter((d) => d.type !== 'heading');
  return writeCsv([['Name', ...cols.map((d) => d.name)], ...[...who].sort(byName).map((e) => { const got = reckon(s, e.stats); return [e.name, ...cols.map((d) => { const v = tell(d, e.stats, got), n = typed(v); return typeof n === 'number' ? n : v; })]; })]);
}
/** Reads the same table back. Sums and lists are left alone, since a cell can't hold all there is to them. */
export function readStats(w: World, s: StatSheet, text: string): { n: number; found: [Id, Stats][]; missing: string[] } {
  const [head, ...rows] = readCsv(text), found: [Id, Stats][] = [], missing: string[] = [];
  if (!head) return { n: 0, found, missing };
  const cols = head.map((h, i): StatDef | undefined => (i ? s.stats.find((d) => d.type !== 'heading' && (key(d.name) === key(h) || (!!d.short && key(d.short) === key(h)))) : undefined));
  const clean = (x: string) => x.trim().replace(/^'(?=[=+@-])/, '');
  for (const r of rows) {
    const name = clean(r[0] ?? ''), e = Object.values(w.entries).find((x) => x.stats?.sheet === s.id && x.name.trim().toLowerCase() === name.toLowerCase());
    if (!e) { if (name) missing.push(name); continue; }
    const st: Stats = structuredClone(e.stats!);
    cols.forEach((d, i) => {
      if (!d || d.type === 'worked' || d.type === 'list' || r[i] === undefined) return;
      const t = clean(r[i]), n = typed(t);
      if (d.type === 'tick') { if (/^(yes|true|1|x|y)$/i.test(t)) st.v[d.id] = true; else delete st.v[d.id]; }
      else if (d.type === 'pool') { const m = /^(-?\d+(?:\.\d+)?)(?:\s*(?:of|\/)\s*(-?\d+(?:\.\d+)?))?$/.exec(t); if (m) { const now = m[2] ? Number(m[1]) : undefined, full = Number(m[2] ?? m[1]); st.v[d.id] = { ...(now != null ? { now } : {}), ...(d.sum?.trim() ? {} : { full }) }; if (!Object.keys(st.v[d.id] as object).length) delete st.v[d.id]; } else if (!t) delete st.v[d.id]; }
      else if (n === undefined) delete st.v[d.id];
      else st.v[d.id] = d.type === 'number' ? n : t;
    });
    found.push([e.id, st]);
  }
  return { n: found.length, found, missing };
}
