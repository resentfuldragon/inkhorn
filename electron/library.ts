/** Everything that touches the author's files. A library is a folder; each world is a folder inside it. */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { unzip, zip, type Zippable } from 'fflate';
import { WORLD_KEYS, type WorldKey } from '../src/model/types.ts';

export type Parts = Partial<Record<WorldKey, string>>;
export interface Listing { id: string; dir: string; meta: Record<string, unknown>; counts: { entries: number; words: number }; broken?: string }

const KEY = new Set<string>(WORLD_KEYS);
const SAFE_ID = /^[a-z0-9]{6,32}$/;
const SAFE_FILE = /^[\w-]{1,80}\.(png|jpe?g|webp|gif|avif|svg|bmp)$/i;
const TEMP = /\.[0-9a-f]{8}\.tmp$/;
const HOUR = 3600_000, DAY = 24 * HOUR;
const SKIP = new Set(['EPERM', 'EBUSY', 'EACCES']);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Write beside the target, then swap in, so a crash or power cut never leaves half a file. */
export async function writeSafe(file: string, data: string | Uint8Array): Promise<void> {
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    const h = await fs.open(tmp, 'w');
    try { await h.writeFile(data); await h.sync(); } finally { await h.close(); }
  } catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); throw e; } // a full disk shouldn't be made fuller
  for (let i = 0; ; i++) {
    try { return await fs.rename(tmp, file); } catch (e) {
      // Windows virus scanners and sync clients hold files open for a moment
      if (i >= 6 || !SKIP.has((e as NodeJS.ErrnoException).code ?? '')) { await fs.rm(tmp, { force: true }); throw e; }
      await wait(60 * (i + 1));
    }
  }
}
/** Which automatic copies to let go: the last dozen all stay, then one from each day for six weeks, then one from each month. */
export function stale(at: number[], now: number): number[] {
  const kept = new Set<string>();
  return [...at].sort((a, b) => b - a).filter((t, i) => {
    const d = new Date(t), slot = now - t < 42 * DAY ? d.toISOString().slice(0, 10) : d.toISOString().slice(0, 7), had = kept.has(slot);
    kept.add(slot);
    return i >= 12 && had;
  });
}
const exists = (p: string) => fs.access(p).then(() => true, () => false);
const zipAsync = (z: Zippable) => new Promise<Uint8Array>((ok, no) => zip(z, { level: 6 }, (e, d) => (e ? no(e) : ok(d))));
const unzipAsync = (b: Uint8Array) => new Promise<Record<string, Uint8Array>>((ok, no) => unzip(b, (e, d) => (e ? no(e) : ok(d))));
const hash = (s: string | Uint8Array) => createHash('sha1').update(s).digest('hex');
const slug = (s: string) => s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 40).replace(/^(con|prn|aux|nul|com\d|lpt\d)$/, 'world-$1') || 'world'; // Windows keeps those names for itself
const newId = () => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...randomBytes(10)].map((b) => a[b % a.length]).join(''); };

/** The shape of a world on disk. It only goes up when an older Inkhorn would spoil a newer world. */
const FORMAT = 1;
const notNewer = (meta: Record<string, any>) => { if (Number(meta.format) > FORMAT) throw new Error(`${meta.title || 'This world'} was made by a newer Inkhorn. Get the latest version to open it; nothing in it has been changed.`); };
export class Library {
  private dirs = new Map<string, string>();
  private queue = new Map<string, Promise<unknown>>();
  /** What each file held when it was last read or written here, to notice if something else has changed it since. */
  private seen = new Map<string, { t: number; h: string }>();
  constructor(public root: string) {}

  setRoot(r: string) { this.root = r; this.dirs.clear(); }

  /** Work on one world happens strictly in order. */
  private inTurn<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const next = (this.queue.get(id) ?? Promise.resolve()).then(fn, fn);
    this.queue.set(id, next.catch(() => {}));
    return next;
  }
  async dir(id: string): Promise<string> {
    if (!SAFE_ID.test(id)) throw new Error('That is not a world this library knows.');
    if (!this.dirs.has(id)) await this.list();
    const d = this.dirs.get(id);
    if (!d) throw new Error('That world is no longer in the library folder.');
    return d;
  }

  async list(): Promise<Listing[]> {
    await fs.mkdir(this.root, { recursive: true });
    const out: Listing[] = [];
    this.dirs.clear();
    for (const f of await fs.readdir(this.root, { withFileTypes: true })) {
      if (!f.isDirectory() && !f.isSymbolicLink()) continue;
      const dir = path.join(this.root, f.name);
      const file = path.join(dir, 'meta.json');
      if (!(await exists(file)) && !(await exists(path.join(dir, 'entries.json')))) continue;
      try {
        const meta = await this.meta(dir, f.name);
        if (!SAFE_ID.test(meta.id) || this.dirs.has(meta.id)) continue;
        this.dirs.set(meta.id, dir);
        const count = async (k: string, fn: (v: any[]) => number) => {
          try { return fn(Object.values(JSON.parse(await fs.readFile(path.join(dir, `${k}.json`), 'utf8')))); } catch { return 0; }
        };
        out.push({
          id: meta.id, dir, meta,
          counts: { entries: await count('entries', (v) => v.length), words: await count('nodes', (v) => v.reduce((n, x) => n + (x.words || 0), 0)) },
        });
      } catch (e) {
        out.push({ id: '', dir, meta: { title: f.name }, counts: { entries: 0, words: 0 }, broken: String((e as Error).message) });
      }
    }
    return out;
  }

  /** A world's first page. If it is damaged or gone, the last good one is put back, or a bare one made, since the rest of the world hangs on it. */
  private async meta(dir: string, name: string): Promise<Record<string, any>> {
    const file = path.join(dir, 'meta.json'), good = (s: string) => { const m = JSON.parse(s); return m && typeof m === 'object' && SAFE_ID.test(m.id) ? m : null; };
    let s = '';
    try { s = await fs.readFile(file, 'utf8'); const m = good(s); if (m) return m; } catch (e) { const c = (e as NodeJS.ErrnoException).code; if (c && c !== 'ENOENT') throw e; }
    let m = null;
    for (const h of await this.stamps(dir)) try { m = good(await fs.readFile(path.join(dir, 'history', h, 'meta.json'), 'utf8')); if (m) break; } catch { /* try an older one */ }
    m ??= { id: newId(), title: name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) };
    if (s) await fs.rename(file, `${file}.damaged-${Date.now()}`);
    await writeSafe(file, JSON.stringify(m));
    return m;
  }

  async create(parts: Parts): Promise<string> {
    const meta = JSON.parse(parts.meta ?? '{}');
    if (!SAFE_ID.test(meta.id)) throw new Error('The new world has no proper id.');
    let dir = path.join(this.root, slug(String(meta.title ?? '')));
    if (await exists(dir)) dir += `-${meta.id.slice(0, 5)}`;
    await fs.mkdir(path.join(dir, 'media'), { recursive: true });
    this.dirs.set(meta.id, dir);
    await this.save(meta.id, parts);
    return meta.id;
  }

  async open(id: string): Promise<{ parts: Parts; repaired: string[] }> {
    const dir = await this.dir(id);
    return this.inTurn(id, async () => {
      const parts: Parts = {};
      const repaired: string[] = [];
      // halves of files left by a crash
      for (const f of await fs.readdir(dir)) if (TEMP.test(f)) await fs.rm(path.join(dir, f), { force: true }).catch(() => {});
      for (const k of WORLD_KEYS) {
        const f = path.join(dir, `${k}.json`);
        if (!(await exists(f))) continue;
        const s = await fs.readFile(f, 'utf8');
        try { JSON.parse(s); parts[k] = s; } catch {
          const old = await this.lastGood(dir, k);
          await fs.rename(f, `${f}.damaged-${Date.now()}`);
          if (old) { parts[k] = old; await writeSafe(f, old); }
          repaired.push(k);
        }
        if (parts[k]) await this.look(f, parts[k]);
      }
      if (parts.meta) notNewer(JSON.parse(parts.meta));
      return { parts, repaired };
    });
  }
  private async lastGood(dir: string, k: string): Promise<string | null> {
    for (const h of await this.stamps(dir)) {
      try { const s = await fs.readFile(path.join(dir, 'history', h, `${k}.json`), 'utf8'); JSON.parse(s); return s; } catch { /* try an older one */ }
    }
    return null;
  }

  async save(id: string, parts: Parts): Promise<void> {
    const dir = await this.dir(id);
    await this.inTurn(id, async () => {
      const files = Object.entries(parts).filter(([k, v]) => KEY.has(k) && typeof v === 'string').map(([k, v]) => [path.join(dir, `${k}.json`), v!] as const);
      // if a synced folder or another computer has put a different file here, that one is set aside before it is written over
      if (await this.changed(files.map((f) => f[0]))) await this.copy(dir, 'other');
      for (const [f, v] of files) { await writeSafe(f, v); await this.look(f, v); }
    });
  }
  private async look(f: string, held: string | Uint8Array) { this.seen.set(f, { t: await fs.stat(f).then((s) => s.mtimeMs, () => 0), h: hash(held) }); }
  private async changed(files: string[]): Promise<boolean> {
    for (const f of files) {
      const was = this.seen.get(f);
      if (!was || await fs.stat(f).then((s) => s.mtimeMs, () => was.t) === was.t) continue;
      const now = await fs.readFile(f).catch(() => null);
      if (now && hash(now) !== was.h) return true;
    }
    return false;
  }

  // --- history: whole copies of the text, not the pictures -------------------------------------
  private async stamps(dir: string): Promise<string[]> {
    try { return (await fs.readdir(path.join(dir, 'history'))).filter((s) => /^\d{13}(-\w+)?$/.test(s)).sort().reverse(); } catch { return []; }
  }
  async snapshot(id: string, why: 'auto' | 'hand' | 'before' = 'auto', minAge = 0): Promise<string | null> {
    const dir = await this.dir(id);
    return this.inTurn(id, async () => {
      const all = await this.stamps(dir);
      if (all[0] && Date.now() - Number(all[0].slice(0, 13)) < minAge) return null;
      const name = await this.copy(dir, why);
      // only the automatic copies are thinned out
      const autos = (await this.stamps(dir)).filter((s) => s.endsWith('-auto')), old = new Set(stale(autos.map((s) => Number(s.slice(0, 13))), Date.now()));
      for (const s of autos) if (old.has(Number(s.slice(0, 13)))) await fs.rm(path.join(dir, 'history', s), { recursive: true, force: true });
      return name;
    });
  }
  /** Copies the text of a world into its history. It is given its name last, so one that was interrupted is never taken for whole. */
  private async copy(dir: string, why: string): Promise<string> {
    const name = `${Date.now()}-${why}`, all = path.join(dir, 'history'), tmp = path.join(all, `unfinished-${randomBytes(4).toString('hex')}`);
    for (const f of await fs.readdir(all).catch(() => [])) if (f.startsWith('unfinished-')) await fs.rm(path.join(all, f), { recursive: true, force: true });
    await fs.mkdir(tmp, { recursive: true });
    try {
      for (const k of WORLD_KEYS) {
        const f = path.join(dir, `${k}.json`);
        if (await exists(f)) await fs.copyFile(f, path.join(tmp, `${k}.json`));
      }
      await fs.rename(tmp, path.join(all, name));
    } catch (e) { await fs.rm(tmp, { recursive: true, force: true }).catch(() => {}); throw e; }
    return name;
  }
  async history(id: string): Promise<{ name: string; at: number; why: string }[]> {
    return (await this.stamps(await this.dir(id))).map((s) => ({ name: s, at: Number(s.slice(0, 13)), why: s.slice(14) || 'auto' }));
  }
  async restore(id: string, name: string): Promise<void> {
    const dir = await this.dir(id);
    if (!(await this.stamps(dir)).includes(name)) throw new Error('That copy is gone.');
    await this.snapshot(id, 'before');
    await this.inTurn(id, async () => {
      for (const k of WORLD_KEYS) {
        const f = path.join(dir, 'history', name, `${k}.json`), to = path.join(dir, `${k}.json`);
        if (await exists(f)) { const s = await fs.readFile(f); await writeSafe(to, s); await this.look(to, s); }
        else if (k !== 'meta') await fs.rm(to, { force: true }); // there was none of this then
      }
    });
  }

  // --- pictures --------------------------------------------------------------------------------
  async mediaPath(id: string, file: string): Promise<string> {
    if (!SAFE_FILE.test(file)) throw new Error('Not a picture file name.');
    return path.join(await this.dir(id), 'media', file);
  }
  async putMedia(id: string, file: string, data: Uint8Array): Promise<void> {
    const p = await this.mediaPath(id, file);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await writeSafe(p, data);
  }
  async dropMedia(id: string, file: string): Promise<void> {
    await fs.rm(await this.mediaPath(id, file), { force: true });
  }

  // --- one-file copies -------------------------------------------------------------------------
  async pack(id: string): Promise<Uint8Array> {
    const dir = await this.dir(id);
    return this.inTurn(id, async () => {
      const z: Zippable = { 'inkhorn.json': new TextEncoder().encode(JSON.stringify({ format: 1, app: 'Inkhorn', packed: new Date().toISOString() })) };
      for (const k of WORLD_KEYS) {
        const f = path.join(dir, `${k}.json`);
        if (await exists(f)) z[`${k}.json`] = new Uint8Array(await fs.readFile(f));
      }
      const m = path.join(dir, 'media');
      if (await exists(m)) for (const f of await fs.readdir(m)) if (SAFE_FILE.test(f)) z[`media/${f}`] = [new Uint8Array(await fs.readFile(path.join(m, f))), { level: 0 }];
      return zipAsync(z);
    });
  }
  /** Reads a packed world into the library. Only names we expect are written, whatever the archive claims to hold. */
  async unpack(data: Uint8Array): Promise<string> {
    let files: Record<string, Uint8Array>;
    try { files = await unzipAsync(data); } catch { throw new Error('This file is not an Inkhorn world, or it is damaged.'); }
    if (!files['meta.json'] || !files['inkhorn.json']) throw new Error('This file is not an Inkhorn world.');
    const text = (f: string) => new TextDecoder().decode(files[f]);
    const parts: Parts = {};
    let at = 'first page', meta: Record<string, any>;
    try { for (const k of WORLD_KEYS) if (files[`${k}.json`]) { at = `${k}.json`; const s = text(at); JSON.parse(s); parts[k] = s; } meta = JSON.parse(parts.meta!); if (!meta || typeof meta !== 'object') throw 0; } catch { throw new Error(`This world is damaged: its ${at} cannot be read. If you have an older copy of the file, try that one.`); }
    notNewer(meta);
    await this.list();
    if (!SAFE_ID.test(meta.id) || this.dirs.has(meta.id)) {
      if (this.dirs.has(meta.id)) meta.title = `${meta.title} (copy)`;
      meta.id = newId();
    }
    parts.meta = JSON.stringify(meta);
    const id = await this.create(parts);
    for (const [name, bytes] of Object.entries(files)) {
      const m = /^media\/([^/\\]+)$/.exec(name);
      if (m && SAFE_FILE.test(m[1])) await this.putMedia(id, m[1], bytes);
    }
    return id;
  }
}
