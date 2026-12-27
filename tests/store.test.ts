import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as { window?: unknown }).window ??= globalThis; (window as unknown as { inkhorn: unknown }).inkhorn = { save: async () => {}, snapshot: async () => null }; });
import { heal, newEntry, newMap, newNode, newWorld } from '../src/model/defaults.ts';
import { copyNode } from '../src/model/outline.ts';
import { newNode as passage, newTale } from '../src/model/tales.ts';
import { edit, forget, getW, redo, removeEntry, removeNode, undo, useWorld } from '../src/store/world.ts';
import type { World } from '../src/model/types.ts';

const open = (w: World) => { useWorld.setState({ world: w, undo: [], redo: [], saving: 'clean' }); return w; };
/** Every id a world mentions, and whether there is anything by that name. */
const dangling = (w: World) => {
  const all = new Set([w.entries, w.nodes, w.maps, w.media, w.boards, w.webs, w.tales, w.books, w.threads, w.notes, w.sheets, w.tongues, w.kinds].flatMap((d) => Object.keys(d))), bad: string[] = [], see = (where: string, x: unknown) => { for (const id of Array.isArray(x) ? x : [x]) if (typeof id === 'string' && id && !all.has(id)) bad.push(`${where}: ${id}`); };
  for (const r of Object.values(w.relations)) { see('relation', r.a); see('relation', r.b); } for (const x of Object.values(w.webs)) see('web', Object.keys(x.nodes));
  for (const e of Object.values(w.entries)) { see('image', e.image); see('gallery', e.gallery); see('field', e.fields.home); see('field', e.fields.members); see('stats', e.stats?.sheet); }
  for (const n of Object.values(w.nodes)) { see('pov', n.pov); see('place', n.place); see('parent', n.parent); } for (const s of Object.values(w.snapshots)) see('snapshot', s.node); for (const c of Object.values(w.cards)) { see('card', c.node); see('card', c.thread); }
  for (const m of Object.values(w.maps)) { for (const p of m.pins) { see('pin', p.entry); see('pin', p.map); } for (const r of m.regions) see('region', r.entry); } for (const b of Object.values(w.boards)) { for (const i of b.items) see('board', i.ref); for (const l of b.links) for (const x of [l.a, l.b]) if (!b.items.some((i) => i.id === x)) bad.push('board link'); }
  for (const t of Object.values(w.tales)) for (const n of Object.values(t.nodes)) see('speaker', n.who); for (const r of w.meta.ribbons) see('ribbon', (r.route as { id?: string }).id); return bad;
};
const full = () => {
  const w = newWorld('T'), book = Object.keys(w.books)[0]; w.nodes = {};
  const [a, b, home] = [newEntry('character', 'Ada'), newEntry('character', 'Bram'), newEntry('place', 'Home')]; for (const e of [a, b, home]) w.entries[e.id] = e; a.fields.home = home.id; home.fields.members = [a.id, b.id]; a.image = 'pic'; b.gallery = ['pic', 'pic2']; w.media.pic = { id: 'pic', file: 'pic.png' } as never; w.media.pic2 = { id: 'pic2', file: 'pic2.png' } as never;
  w.relations.r = { id: 'r', a: a.id, b: b.id, label: 'friend', back: 'friend', tone: 'ally', note: '' } as never; w.webs.w = { id: 'w', name: 'W', order: 0, nodes: { [a.id]: { x: 0, y: 0 }, [b.id]: { x: 1, y: 1 } }, mute: [] };
  const ch = newNode(book, null, 'chapter', 'One', 0), sc = newNode(book, ch.id, 'scene', 'Two', 0, { pov: a.id, place: home.id }); w.nodes[ch.id] = ch; w.nodes[sc.id] = sc; w.snapshots.s = { id: 's', node: sc.id, at: 0, name: '', body: '', words: 0 }; w.threads.t = { id: 't', book, name: 'T', color: '', order: 0 }; w.cards.c = { id: 'c', book, thread: 't', node: sc.id, text: '', order: 0 };
  const m = newMap('M', 0), n = newMap('N', 1); m.pins.push({ id: 'p', x: 0, y: 0, name: '', note: '', color: '', entry: home.id, map: n.id }); m.regions.push({ id: 'g', name: '', pts: [], color: '', entry: home.id }); w.maps[m.id] = m; w.maps[n.id] = n;
  w.boards.b = { id: 'b', name: 'B', order: 0, items: [{ id: 'i1', k: 'entry', ref: a.id }, { id: 'i2', k: 'image', ref: 'pic' }, { id: 'i3', k: 'note' }].map((i) => ({ x: 0, y: 0, w: 1, h: 1, text: '', color: '', tilt: 0, ...i })) as never, links: [{ id: 'l', a: 'i1', b: 'i3', label: '', color: '' }] };
  const t = newTale('T', 0), q = passage(0, 0); q.who = a.id; t.nodes[q.id] = q; w.tales[t.id] = t; w.meta.ribbons = [{ id: 'x', route: { v: 'entry', id: a.id }, label: '', color: '' }, { id: 'y', route: { v: 'map', id: n.id }, label: '', color: '' }, { id: 'z', route: { v: 'write', id: sc.id }, label: '', color: '' }, { id: 'q', route: { v: 'timeline' }, label: '', color: '' }];
  return { w, a, home, ch, n };
};
beforeEach(() => { vi.useFakeTimers(); });

describe('taking things out', () => {
  it('starts from a world with nothing dangling', () => { expect(dangling(full().w)).toEqual([]); });
  it('leaves no mention of a removed page, and undo brings back every one', () => { const { w, a, home } = full(); open(w); const was = JSON.stringify(getW()); removeEntry(a.id); expect(dangling(getW())).toEqual([]); expect(getW().meta.ribbons.map((r) => r.id)).toEqual(['y', 'z', 'q']); removeEntry(home.id); expect(dangling(getW())).toEqual([]); undo(); undo(); expect(JSON.parse(JSON.stringify(getW()))).toEqual(JSON.parse(was)); redo(); expect(dangling(getW())).toEqual([]); });
  it('takes scenes with their chapter, and their kept versions and slips', () => { const { w, ch } = full(); open(w); removeNode(ch.id); expect(getW().nodes).toEqual({}); expect(getW().snapshots).toEqual({}); expect(getW().cards).toEqual({}); expect(dangling(getW())).toEqual([]); });
  it('forgets pictures and maps', () => { const { w, n } = full(); open(w); edit('x', (d) => { delete d.media.pic; delete d.maps[n.id]; forget(d, 'pic', n.id); }); expect(dangling(getW())).toEqual([]); expect(getW().boards.b.items.map((i) => i.id)).toEqual(['i1', 'i3']); expect(Object.values(getW().entries).find((e) => e.name === 'Bram')!.gallery).toEqual(['pic2']); });
});
describe('undo', () => {
  it('takes quick changes to one thing as one', () => { const { w, a } = full(); open(w); for (const c of ['A', 'Ad', 'Ade']) edit('name', (d) => { d.entries[a.id].name = c; }, { key: 'n' }); expect(getW().entries[a.id].name).toBe('Ade'); undo(); expect(getW().entries[a.id].name).toBe('Ada'); expect(undo()).toBeNull(); redo(); expect(getW().entries[a.id].name).toBe('Ade'); });
  it('never throws away prose typed since', () => { const { w, a } = full(); open(w); removeEntry(a.id); undo(); edit('type', (d) => { d.entries[a.id].body = '<p>new</p>'; }, { silent: true }); expect(redo()).toBeNull(); expect(getW().entries[a.id].body).toBe('<p>new</p>'); });
  it('does not put a drawing’s layers back in the wrong order', () => { const { w } = full(); w.sketches.k = { id: 'k', layers: [{ id: '1', opacity: 1 }, { id: '2', opacity: 1 }] } as never; open(w); edit('layer', (d) => { d.sketches.k.layers[1].opacity = .5; }); edit('remove', (d) => { d.sketches.k.layers.splice(0, 1); }, { silent: true }); undo(); expect(getW().sketches.k.layers).toEqual([{ id: '2', opacity: .5 }]); });
});
describe('a world that lost a file', () => {
  it('still opens, with what is left', () => {
    const { w } = full(), some = (k: keyof World, v?: unknown) => { const x = JSON.parse(JSON.stringify(w)); if (v === undefined) delete x[k]; else x[k] = v; return heal(x); };
    expect(dangling(some('books')).filter((x) => x.startsWith('parent'))).toEqual([]); const noBooks = some('books'); expect(Object.values(noBooks.nodes).every((n) => noBooks.books[n.book])).toBe(true); expect(Object.keys(some('nodes').books)).toHaveLength(1); expect(some('kinds', null).kinds.character).toBeTruthy(); expect(some('entries').entries).toEqual({}); expect(some('lanes').lanes.main).toBeTruthy(); expect(some('calendar').calendar.months.length).toBeGreaterThan(0);
    const e = heal({ ...JSON.parse(JSON.stringify(w)), entries: { z: { id: 'z', kind: 'gone', name: 'Zed' } } }); expect(e.entries.z).toMatchObject({ aliases: [], tags: [], gallery: [], fields: {}, body: '' }); expect(e.kinds.gone).toBeTruthy();
  });
});
describe('copying a chapter', () => {
  it('brings its scenes, each a piece of its own', () => { const { w, ch } = full(); open(w); let id = ''; edit('copy', (d) => { id = copyNode(d, ch.id, 'One (copy)'); }); const all = Object.values(getW().nodes); expect(all).toHaveLength(4); const kid = all.find((n) => n.parent === id)!; expect(kid.title).toBe('Two'); expect(getW().nodes[id].order).toBe(1); edit('x', (d) => { d.nodes[kid.id].title = 'Other'; }); expect(Object.values(getW().nodes).filter((n) => n.title === 'Two')).toHaveLength(1); expect(dangling(getW())).toEqual([]); });
});
