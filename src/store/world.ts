import { create } from 'zustand';
import { applyPatches, enableMapSet, enablePatches, produceWithPatches, type Patch } from 'immer';
import { WORLD_KEYS, type Entry, type Id, type Media, type World, type WorldKey } from '../model/types.ts';
import { heal } from '../model/defaults.ts';
import { uid } from '../model/id.ts';
import { words } from '../model/text.ts';
import { bridge, type Parts } from './bridge.ts';

enablePatches();
enableMapSet();

interface Step { label: string; key?: string; at: number; undo: Patch[]; redo: Patch[] }
interface WorldState { world: World | null; saving: 'clean' | 'dirty' | 'saving' | 'failed'; undo: Step[]; redo: Step[] }
export const useWorld = create<WorldState>(() => ({ world: null, saving: 'clean', undo: [], redo: [] }));

/** The open world. Views only mount when there is one. */
export const useW = <T,>(pick: (w: World) => T): T => useWorld((s) => pick(s.world!));
export const getW = () => useWorld.getState().world!;

const dirty = new Set<WorldKey>();
let timer: ReturnType<typeof setTimeout> | undefined;
let busy: Promise<void> | null = null;
let onFail: (e: unknown) => void = () => {};
export const onSaveFail = (fn: (e: unknown) => void) => { onFail = fn; };

function touch(patches: Patch[]) {
  for (const p of patches) dirty.add(p.path[0] as WorldKey);
  if (!patches.length) return;
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), 700);
}
/** Writes everything that has changed. Resolves once it is on disk. */
export async function flush(): Promise<void> {
  clearTimeout(timer);
  while (busy) await busy;
  const w = useWorld.getState().world;
  if (!w || !dirty.size) return;
  const keys = [...dirty];
  dirty.clear();
  const meta = { ...w.meta, updated: Date.now() };
  const parts: Parts = { meta: JSON.stringify(meta) };
  for (const k of keys) if (k !== 'meta') parts[k] = JSON.stringify(w[k]);
  useWorld.setState({ saving: 'saving' });
  let failed: unknown;
  busy = bridge.save(w.meta.id, parts).then(
    () => useWorld.setState({ saving: dirty.size ? 'dirty' : 'clean' }),
    (e) => { for (const k of keys) dirty.add(k); useWorld.setState({ saving: 'failed' }); failed = e; },
  ).finally(() => { busy = null; });
  await busy;
  if (!failed && Date.now() - copied > SIX_HOURS) { copied = Date.now(); void bridge.snapshot(w.meta.id, 'auto', SIX_HOURS - 60_000).catch(() => {}); }
  if (failed) { onFail(failed); timer = setTimeout(() => void flush(), 8000); throw failed; }
}

/** Copies are set aside on opening a world and every six hours of work, for people who never close it. */
const SIX_HOURS = 6 * 3600_000;
let copied = 0;

interface EditOpts {
  /** Edits sharing a key within a moment of each other undo as one. */
  key?: string;
  /** Leave out of the undo list (typing has its own, inside the editor). */
  silent?: boolean;
}
const PROSE = new Set(['body', 'secret', 'about']);
export function edit(label: string, fn: (w: World) => void, o: EditOpts = {}): void {
  const s = useWorld.getState();
  if (!s.world) return;
  const [next, redo, undo] = produceWithPatches(s.world, (d) => { fn(d as World); });
  if (!redo.length) return;
  touch(redo);
  if (o.silent) {
    // Prose is typed silently. An older step that would overwrite it (or remove the page it sits on) can no longer be undone safely.
    // So with the layers of a drawing, which has an undo of its own.
    const prose = redo.filter((p) => PROSE.has(String(p.path[p.path.length - 1])) || p.path[0] === 'sketches').map((p) => (p.path[0] === 'sketches' ? p.path.slice(0, 2) : p.path).join('/') + '/');
    const hits = (t: Step) => [...t.undo, ...t.redo].some((p) => { const a = p.path.join('/') + '/'; return prose.some((b) => a.startsWith(b) || b.startsWith(a)); });
    const cut = prose.length ? s.undo.findLastIndex(hits) + 1 : 0;
    useWorld.setState({ world: next, saving: 'dirty', ...(cut ? { undo: s.undo.slice(cut) } : {}), ...(prose.length && s.redo.some(hits) ? { redo: [] } : {}) });
    return;
  }
  const last = s.undo[s.undo.length - 1];
  const merge = last && o.key && last.key === o.key && Date.now() - last.at < 1200;
  const step: Step = merge ? { ...last, at: Date.now(), undo: [...undo, ...last.undo], redo: [...last.redo, ...redo] } : { label, key: o.key, at: Date.now(), undo, redo };
  useWorld.setState({ world: next, saving: 'dirty', undo: [...(merge ? s.undo.slice(0, -1) : s.undo.slice(-99)), step], redo: [] });
}
export function undo(): string | null {
  const s = useWorld.getState(), step = s.undo[s.undo.length - 1];
  if (!s.world || !step) return null;
  try { useWorld.setState({ world: applyPatches(s.world, step.undo), undo: s.undo.slice(0, -1), redo: [...s.redo, step], saving: 'dirty' }); touch(step.undo); return step.label; }
  catch { useWorld.setState({ undo: [] }); return null; }
}
export function redo(): string | null {
  const s = useWorld.getState(), step = s.redo[s.redo.length - 1];
  if (!s.world || !step) return null;
  try { useWorld.setState({ world: applyPatches(s.world, step.redo), redo: s.redo.slice(0, -1), undo: [...s.undo, step], saving: 'dirty' }); touch(step.redo); return step.label; }
  catch { useWorld.setState({ redo: [] }); return null; }
}

export const toParts = (w: World): Parts => Object.fromEntries(WORLD_KEYS.map((k) => [k, JSON.stringify(w[k])]));
export async function loadWorld(id: Id): Promise<string[]> {
  const { parts, repaired } = await bridge.open(id);
  const raw = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, JSON.parse(v!)])) as Partial<World>;
  dirty.clear();
  useWorld.setState({ world: heal(raw), saving: 'clean', undo: [], redo: [] });
  copied = Date.now();
  void bridge.snapshot(id, 'auto', SIX_HOURS).catch(() => {});
  return repaired;
}
export async function closeWorld(): Promise<void> {
  await flush();
  useWorld.setState({ world: null, undo: [], redo: [] });
}

// --- common edits --------------------------------------------------------------------------------
export function patchEntry(id: Id, p: Partial<Entry>, key?: string, silent = false) {
  edit('edit', (w) => { const e = w.entries[id]; if (e) Object.assign(e, p, { updated: Date.now() }); }, { key: key && `${id}:${key}`, silent });
}
export function setField(id: Id, field: string, v: Entry['fields'][string]) {
  edit('edit', (w) => {
    const e = w.entries[id];
    if (!e) return;
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) delete e.fields[field]; else e.fields[field] = v;
    e.updated = Date.now();
  }, { key: `${id}:${field}` });
}
export function addEntry(e: Entry) { edit(`add ${e.name || 'entry'}`, (w) => { w.entries[e.id] = e; }); return e.id; }
/** Takes out every mention of things that have just been removed, so nothing points at a page that isn't there. */
export function forget(w: World, ...gone: Id[]): void {
  const is = new Set(gone), has = (x: unknown): x is Id => typeof x === 'string' && is.has(x);
  for (const r of Object.values(w.relations)) if (has(r.a) || has(r.b)) delete w.relations[r.id];
  for (const web of Object.values(w.webs)) for (const id of gone) delete web.nodes[id];
  for (const e of Object.values(w.entries)) {
    for (const [k, v] of Object.entries(e.fields)) { if (has(v)) delete e.fields[k]; else if (Array.isArray(v) && v.some(has)) { const l = v.filter((x) => !has(x)); if (l.length) e.fields[k] = l; else delete e.fields[k]; } }
    if (has(e.image)) delete e.image;
    if (e.gallery.some(has)) e.gallery = e.gallery.filter((x) => !has(x));
  }
  for (const n of Object.values(w.nodes)) { if (has(n.pov)) delete n.pov; if (has(n.place)) delete n.place; }
  for (const x of Object.values(w.snapshots)) if (has(x.node)) delete w.snapshots[x.id];
  for (const c of Object.values(w.cards)) if (has(c.node) || has(c.thread)) delete w.cards[c.id];
  for (const m of Object.values(w.maps)) { for (const p of m.pins) { if (has(p.entry)) delete p.entry; if (has(p.map)) delete p.map; } for (const r of m.regions) if (has(r.entry)) delete r.entry; }
  for (const b of Object.values(w.boards)) {
    const off = new Set(b.items.filter((i) => has(i.ref)).map((i) => i.id));
    if (off.size) { b.items = b.items.filter((i) => !off.has(i.id)); b.links = b.links.filter((l) => !off.has(l.a) && !off.has(l.b)); }
  }
  for (const t of Object.values(w.tales)) for (const n of Object.values(t.nodes)) if (has(n.who)) delete n.who;
  if (w.meta.ribbons.some((r) => 'id' in r.route && has(r.route.id))) w.meta.ribbons = w.meta.ribbons.filter((r) => !('id' in r.route && has(r.route.id)));
}
export function removeEntry(id: Id) {
  edit(`remove ${getW().entries[id]?.name || 'entry'}`, (w) => { delete w.entries[id]; forget(w, id); });
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function setNodeBody(id: Id, body: string) {
  const n = words(body);
  edit('write', (w) => {
    const x = w.nodes[id];
    if (!x) return;
    const d = n - x.words;
    if (d) w.log[today()] = (w.log[today()] ?? 0) + d;
    x.body = body; x.words = n; x.updated = Date.now();
    if (x.status === 'idea' && n > 0) x.status = 'draft';
  }, { silent: true });
}
export function removeNode(id: Id) {
  edit(`remove ${getW().nodes[id]?.title || 'scene'}`, (w) => {
    const gone: Id[] = [], drop = (x: Id) => { for (const n of Object.values(w.nodes)) if (n.parent === x) drop(n.id); gone.push(x); delete w.nodes[x]; };
    drop(id);
    forget(w, ...gone);
  });
}

// --- pictures ------------------------------------------------------------------------------------
export const mediaUrl = (m: Media | undefined): string => (m ? `app://inkhorn/media/${getW().meta.id}/${encodeURIComponent(m.file)}` : '');
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'image/bmp': 'bmp' };
const TYPE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', bmp: 'image/bmp' };
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('That file could not be read as a picture.'));
    i.src = src;
  });
}
export async function addPicture(name: string, data: Blob | Uint8Array, x: Partial<Media> = {}): Promise<Media> {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const type = data instanceof Blob && data.type ? data.type : TYPE[ext];
  if (!type || !EXT[type]) throw new Error(`${name} is not a kind of picture Inkhorn can read.`);
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  let w = 0, h = 0;
  try { const i = await loadImage(url); w = i.naturalWidth || 1000; h = i.naturalHeight || 1000; } finally { URL.revokeObjectURL(url); }
  const id = uid();
  const file = `${id}.${EXT[type]}`;
  await bridge.putMedia(getW().meta.id, file, new Uint8Array(await blob.arrayBuffer()));
  const m: Media = { id, file, name: name.replace(/\.\w+$/, ''), caption: '', credit: '', w, h, tags: [], added: Date.now(), source: 'import', ...x };
  edit('add picture', (d) => { d.media[id] = m; }, { silent: m.hidden });
  return m;
}
