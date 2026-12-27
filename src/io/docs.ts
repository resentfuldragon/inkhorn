import type { Entry, World } from '../model/types.ts';
import { byName, byOrder, numbering, numberWord, plain, readingOrder } from '../model/text.ts';
import { cmpDate, fmtDate, fmtYear, isDate } from '../model/calendar.ts';
import { TONES } from '../model/defaults.ts';
import { pages, sayIf, saySet } from '../model/tales.ts';
import { parse, para, type Block, type Run } from './blocks.ts';
import { statBlocks } from './stats.ts';

/** A document ready to be set in any format. */
export interface Section { level: 1 | 2 | 3; title: string; label?: string; sub?: string; page?: boolean; part?: boolean; quiet?: boolean; pic?: string; facts?: [string, string][]; blocks: Block[]; id?: string }
export interface Doc { title: string; subtitle: string; author: string; dedication?: string; epigraph?: string; about?: Block[]; sections: Section[]; kind: 'book' | 'guide'; cover?: string }

export interface BookOpts { heads: 'both' | 'title' | 'number'; scenes: boolean; synopsis: boolean; notes: boolean; pictures: boolean }
export const BOOK_OPTS: BookOpts = { heads: 'both', scenes: false, synopsis: false, notes: false, pictures: true };
const drop = (b: Block[], pics: boolean) => (pics ? b : b.filter((x) => x.k !== 'img'));
export function bookDoc(w: World, book: string, o: BookOpts): Doc {
  const b = w.books[book], no = numbering(w, book), sections: Section[] = [], skip = new Set<string>();
  let first = true;
  for (const { node: n } of readingOrder(w, book)) {
    if (n.skip || (n.parent && skip.has(n.parent))) { skip.add(n.id); continue; }
    const body = drop(parse(n.body), o.pictures), extra: Block[] = [...(o.synopsis && n.synopsis ? [para(n.synopsis, { i: true })] : []), ...(o.notes && n.notes ? [para(`Notes: ${n.notes}`, { i: true })] : [])];
    if (n.kind === 'scene' && n.parent && w.nodes[n.parent]) {
      // scenes run on inside their chapter, with an ornament between
      const s = sections[sections.length - 1], opening = first; first = false;
      if (s) { if (!opening && s.blocks.some((x) => x.k !== 'h') && !o.scenes) s.blocks.push({ k: 'hr' }); if (o.scenes && n.title) s.blocks.push({ k: 'h', level: 2, runs: [{ t: n.title }] }); s.blocks.push(...extra, ...body); }
      continue;
    }
    first = true;
    const k = no.get(n.id) ?? 0, word = `${n.kind === 'part' ? 'Part' : 'Chapter'} ${numberWord(k)}`, named = n.title.trim(), loose = n.kind === 'scene';
    // a title that already says "Chapter One", or names itself, is not numbered twice
    const plainName = loose || /^(chapter|part|prologue|epilogue|interlude|prelude|foreword|afterword|appendix)\b/i.test(named);
    const title = o.heads === 'number' && !loose ? (plainName && named && !/^(chapter|part)\b/i.test(named) ? named : word) : named || (loose ? '' : word), label = o.heads === 'both' && named && !plainName ? word : undefined;
    sections.push({ level: 1, title, label, page: true, part: n.kind === 'part', blocks: [...extra, ...body], id: n.id });
    if (body.length) first = false;
  }
  return { title: b.title, subtitle: b.subtitle, author: b.author || w.meta.author, dedication: b.dedication, epigraph: b.epigraph, sections, kind: 'book' };
}

export interface GuideOpts { kinds: string[]; secrets: boolean; pictures: boolean; relations: boolean; stats: boolean; timeline: boolean; maps: boolean; tongues: boolean; tags: string }
export function fieldText(w: World, e: Entry): [string, string][] {
  const out: [string, string][] = [];
  for (const f of w.kinds[e.kind]?.fields ?? []) {
    const v = e.fields[f.id];
    if (v == null || v === '' || v === false) continue;
    const t = isDate(v) ? fmtDate(w.calendar, v) : Array.isArray(v) ? v.map((x) => w.entries[x]?.name).filter(Boolean).join(', ') : f.type === 'ref' ? w.entries[String(v)]?.name ?? '' : f.type === 'check' ? 'Yes' : f.type === 'meter' ? `${v} of 10` : String(v);
    if (t) out.push([f.label, t]);
  }
  return out;
}
const of = (l: string) => (/(^has |\b(of|to|by|with|for|from|in)$)/i.test(l) ? l : `${l} of`);
export function entrySection(w: World, e: Entry, o: Pick<GuideOpts, 'secrets' | 'pictures' | 'relations' | 'stats'>, level: 1 | 2 | 3 = 2): Section {
  const blocks = drop(parse(e.body), o.pictures), facts = fieldText(w, e);
  if (e.aliases.length) facts.unshift(['Also called', e.aliases.join(', ')]);
  if (o.relations) {
    const rs = Object.values(w.relations).filter((r) => (r.a === e.id || r.b === e.id) && (o.secrets || !r.secret) && w.entries[r.a] && w.entries[r.b]).sort((a, b) => TONES.findIndex((t) => t.id === a.tone) - TONES.findIndex((t) => t.id === b.tone));
    if (rs.length) facts.push(['Relationships', rs.map((r) => (r.a === e.id ? `${of(r.label)} ${w.entries[r.b].name}` : `${of(r.back)} ${w.entries[r.a].name}`)).join('; ')]);
  }
  if (o.stats) blocks.push(...statBlocks(w, e));
  if (o.pictures) for (const g of e.gallery) if (w.media[g]) blocks.push({ k: 'img', media: g, caption: w.media[g].caption || undefined });
  if (o.secrets && plain(e.secret)) blocks.push({ k: 'h', level: 3, runs: [{ t: 'For the author’s eyes' }] }, ...parse(e.secret));
  return { level, title: e.name || 'Unnamed', sub: e.epithet || undefined, pic: o.pictures && e.image && w.media[e.image] ? e.image : undefined, facts, blocks, id: e.id };
}
const wrap = (w: World, sections: Section[], title = w.meta.title, subtitle = ''): Doc => ({ title, subtitle, author: w.meta.author, sections, kind: 'guide' });
export function entryDoc(w: World, id: string, o: Pick<GuideOpts, 'secrets' | 'pictures' | 'relations' | 'stats'>): Doc { const e = w.entries[id], s = entrySection(w, e, o, 1); return { ...wrap(w, [s], e.name, w.meta.title), title: e.name }; }
export function timelineSections(w: World): Section[] {

  const ev = Object.values(w.entries).filter((e) => e.kind === 'event' && isDate(e.fields.start)).sort((a, b) => cmpDate(w.calendar, a.fields.start as never, b.fields.start as never));
  if (!ev.length) return [];
  const blocks: Block[] = []; let y: number | null = null;
  for (const e of ev) {
    const s = e.fields.start as { y: number };
    if (s.y !== y) { y = s.y; blocks.push({ k: 'h', level: 3, runs: [{ t: fmtYear(w.calendar, y) }] }); }
    const end = isDate(e.fields.end) ? ` to ${fmtDate(w.calendar, e.fields.end)}` : '', runs: Run[] = [{ t: `${fmtDate(w.calendar, s)}${end}. `, i: true }, { t: `${e.name}. `, b: true }, { t: e.epithet || plain(e.body).split('\n')[0]?.slice(0, 320) || '' }];
    blocks.push({ k: 'p', runs: runs.filter((r) => r.t) });
  }
  return [{ level: 1, title: 'Timeline', page: true, blocks }];
}
export function tongueSection(w: World, id: string): Section {
  const t = w.tongues[id], ws = [...t.words].filter((x) => x.word).sort((a, b) => a.word.localeCompare(b.word));
  return { level: 1, title: t.name, page: true, blocks: [...parse(t.about), ...(t.consonants || t.vowels ? [{ k: 'p', runs: [{ t: 'Sounds: ', i: true }, { t: [t.consonants, t.vowels].filter(Boolean).join('; ') }] } as Block] : []), ...(ws.length ? [{ k: 'h', level: 2, runs: [{ t: 'Dictionary' }] } as Block] : []), ...ws.map((x): Block => ({ k: 'p', runs: [{ t: x.word, b: true }, ...(x.sound ? [{ t: ` /${x.sound.replace(/^\/|\/$/g, '')}/` }] : []), ...(x.part ? [{ t: ` ${x.part}`, i: true }] : []), { t: ` ${x.meaning}${x.note ? `. ${x.note}` : ''}` }] }))] };
}
/** The whole world, or the parts of it asked for, as a printed guide. `maps` gives the pictures already drawn. */
export function guideDoc(w: World, o: GuideOpts, maps: { name: string; note: string; media: string }[] = []): Doc {
  const out: Section[] = [];
  if (o.maps && maps.length) out.push({ level: 1, title: 'Maps', page: true, blocks: maps.flatMap((m): Block[] => [{ k: 'img', media: m.media, caption: m.name }, ...(m.note ? [para(m.note)] : [])]) });
  for (const k of Object.values(w.kinds).sort(byOrder)) {
    if (!o.kinds.includes(k.id)) continue;
    const es = Object.values(w.entries).filter((e) => e.kind === k.id && (!o.tags || e.tags.includes(o.tags)));
    if (!es.length) continue;
    const date = (e: Entry) => (isDate(e.fields.start) ? e.fields.start : null);
    es.sort(k.id === 'event' ? (a, b) => { const x = date(a), y = date(b); return x && y ? cmpDate(w.calendar, x, y) : x ? -1 : y ? 1 : byName(a, b); } : byName);
    out.push({ level: 1, title: k.plural, page: true, blocks: [] }, ...es.map((e) => entrySection(w, e, o)));
  }
  if (o.timeline) out.push(...timelineSections(w));
  if (o.tongues) for (const t of Object.values(w.tongues).sort(byOrder)) out.push(tongueSection(w, t.id));
  return { title: w.meta.title, subtitle: w.meta.subtitle || 'A guide to the world', author: w.meta.author, about: plain(w.meta.about) ? parse(w.meta.about) : undefined, sections: out, kind: 'guide' };
}
export function notesDoc(w: World): Doc { return wrap(w, Object.values(w.notes).sort((a, b) => b.updated - a.updated).map((n): Section => ({ level: 1, title: n.title || 'Untitled', blocks: parse(n.body) })), 'Notes', w.meta.title); }
export const timelineDoc = (w: World): Doc => wrap(w, timelineSections(w), 'Timeline', w.meta.title);
export const tongueDoc = (w: World, id: string): Doc => wrap(w, [{ ...tongueSection(w, id), quiet: true }], w.tongues[id].name, w.meta.title);

/** A branching tale as a printed gamebook: numbered passages, and "turn to 14" at the foot of each. */
export function taleDoc(w: World, id: string): Doc {
  const t = w.tales[id], no = pages(t), secs: Section[] = [];
  if (t.vars.length || t.note.trim()) secs.push({ level: 1, title: 'Before you begin', quiet: !t.vars.length, blocks: [...t.note.split(/\n+/).filter((l) => l.trim()).map((l) => para(l)), ...(t.vars.length ? [para('Read the first passage, then follow the numbers. Keep a slip of paper beside you with these written on it, and change them when you are told to:'), { k: 'list' as const, ordered: false, items: t.vars.map((v) => [para(v.k === 'flag' ? `${v.name}: ${v.v ? 'marked' : 'not marked'}` : `${v.name}: ${v.v}`)]) }] : [])] });
  for (const [i, n] of [...no].sort((a, b) => a[1] - b[1])) {
    const p = t.nodes[i], who = p.who && w.entries[p.who]?.name, body = p.text.split(/\n+/).filter((l) => l.trim()).map((l, k): Block => ({ k: 'p', runs: [...(k === 0 && who ? [{ t: `${who}: `, b: true }] : []), { t: l }] })), sets = saySet(t, p.set);
    if (sets) body.push(para(sets, { i: true }));
    for (const c of p.choices) {
      const to = c.to && no.get(c.to), q = sayIf(t, c.if), s = saySet(t, c.set), txt = c.text.trim();
      body.push({ k: 'p', runs: [...(q ? [{ t: `If ${q}: `, i: true }] : []), ...(txt ? [{ t: `${txt} ` }] : []), ...(s ? [{ t: `${s} `, i: true }] : []), ...(to ? [{ t: txt || q || s ? 'Turn' : 'Now turn' }, { t: ' to ' }, { t: String(to), id: c.to, b: true }, { t: '.' }] : [{ t: 'The end.', i: true }])] });
    }
    if (!p.choices.length) body.push({ k: 'p', align: 'center', runs: [{ t: 'The end', i: true }] });
    secs.push({ level: 2, title: String(n), id: i, blocks: body });
  }
  return wrap(w, secs, t.name, w.meta.title);
}
