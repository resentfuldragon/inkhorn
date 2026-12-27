// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os'; import path from 'node:path';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { Library, stale, writeSafe } from '../electron/library.ts';
let root = '', lib: Library;
beforeEach(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'inkhorn-')); lib = new Library(path.join(root, 'books')); });
afterEach(() => fs.rm(root, { recursive: true, force: true }));
const parts = (id = 'world00001', title = 'A World') => ({ meta: JSON.stringify({ id, title }), entries: JSON.stringify({ a: { name: 'Maud' } }) });
describe('the library', () => {
  it('keeps what it is given', async () => { await lib.create(parts()); await lib.save('world00001', { entries: '{"b":1}' }); const again = new Library(lib.root); expect((await again.open('world00001')).parts.entries).toBe('{"b":1}'); expect(await again.list()).toHaveLength(1); });
  it('mends a damaged file from the last good copy, and keeps the damaged one', async () => {
    await lib.create(parts()); await lib.snapshot('world00001', 'hand'); const dir = await lib.dir('world00001'); await fs.writeFile(path.join(dir, 'entries.json'), '{"a": {"na');
    const o = await lib.open('world00001'); expect(o.repaired).toEqual(['entries']); expect(JSON.parse(o.parts.entries!).a.name).toBe('Maud'); expect((await fs.readdir(dir)).some((f) => f.includes('damaged'))).toBe(true);
  });
  it('goes back to an older copy, setting the present aside first', async () => { await lib.create(parts()); const s = await lib.snapshot('world00001', 'hand'); await lib.save('world00001', { entries: '{"later":1}' }); await lib.restore('world00001', s!); expect(JSON.parse((await lib.open('world00001')).parts.entries!).a).toBeDefined(); const h = await lib.history('world00001'); expect(h.some((x) => x.why === 'before')).toBe(true); });
  it('packs a world and opens it elsewhere', async () => {
    await lib.create(parts()); await lib.putMedia('world00001', 'pic1.png', new Uint8Array([1, 2, 3])); const z = await lib.pack('world00001'); expect(Object.keys(unzipSync(z))).toContain('media/pic1.png');
    const other = new Library(path.join(root, 'elsewhere')), id = await other.unpack(z); expect(id).toBe('world00001'); expect([...(await fs.readFile(await other.mediaPath(id, 'pic1.png')))]).toEqual([1, 2, 3]);
    const twin = await lib.unpack(z); expect(twin).not.toBe('world00001'); expect(await lib.list()).toHaveLength(2);
  });
  it('will not be led outside its own folder', async () => {
    const z = zipSync({ 'inkhorn.json': strToU8('{}'), 'meta.json': strToU8('{"id":"world00002","title":"../../evil"}'), 'media/../../../out.txt': strToU8('x'), '../out2.txt': strToU8('x'), 'media/ok.png': strToU8('x') }); const id = await lib.unpack(z), dir = await lib.dir(id); expect(path.dirname(dir)).toBe(lib.root); expect(await fs.readdir(root)).toEqual(['books']); expect(await fs.readdir(path.join(dir, 'media'))).toEqual(['ok.png']);
    const pack = (o: Record<string, string>) => zipSync(Object.fromEntries(Object.entries({ 'inkhorn.json': '{}', ...o }).map(([k, v]) => [k, strToU8(v)])));
    await expect(lib.unpack(pack({ 'meta.json': '{"id":"world00003","title":"Half"}', 'entries.json': '{"a":' }))).rejects.toThrow(/damaged: its entries\.json/); await expect(lib.unpack(pack({ 'meta.json': '{"ti' }))).rejects.toThrow(/damaged/); await expect(lib.unpack(pack({ 'meta.json': '{"id":"world00004","title":"Later","format":99}' }))).rejects.toThrow(/Later was made by a newer Inkhorn/); expect((await lib.list()).map((w) => w.meta.title)).not.toContain('Half');
    await expect(lib.mediaPath(id, '../meta.json')).rejects.toThrow(); await expect(lib.open('../x')).rejects.toThrow(); await expect(lib.unpack(strToU8('no'))).rejects.toThrow(/not an Inkhorn world/);
  });
  it('writes in the order it was asked', async () => { await lib.create(parts()); await Promise.all(Array.from({ length: 25 }, (_, i) => lib.save('world00001', { notes: String(i) }))); expect((await lib.open('world00001')).parts.notes).toBe('24'); const dir = await lib.dir('world00001'); expect((await fs.readdir(dir)).filter((f) => /tmp|~/.test(f))).toEqual([]); });
  it('opens a world whose first page is damaged or gone', async () => {
    await lib.create(parts()); await lib.snapshot('world00001', 'hand'); const dir = await lib.dir('world00001'), meta = path.join(dir, 'meta.json');
    await fs.writeFile(meta, '{"id":"wor'); expect((await new Library(lib.root).list())[0]).toMatchObject({ id: 'world00001', meta: { title: 'A World' } }); expect((await fs.readdir(dir)).some((f) => f.startsWith('meta.json.damaged'))).toBe(true);
    await fs.rm(meta); expect((await new Library(lib.root).list())[0].id).toBe('world00001');
    await fs.rm(meta); await fs.rm(path.join(dir, 'history'), { recursive: true }); const bare = new Library(lib.root), [x] = await bare.list(); expect(x.meta.title).toBe('A world'); expect(JSON.parse((await bare.open(x.id)).parts.entries!).a.name).toBe('Maud'); expect((await new Library(lib.root).list())[0].id).toBe(x.id);
    await fs.mkdir(path.join(lib.root, 'not-a-world')); await fs.writeFile(path.join(lib.root, 'not-a-world', 'x.json'), '{}'); expect(await bare.list()).toHaveLength(1); expect(await fs.readdir(path.join(lib.root, 'not-a-world'))).toEqual(['x.json']);
  });
  it('goes back to a time before there was any of something', async () => { await lib.create(parts()); const s = await lib.snapshot('world00001', 'hand'); await lib.save('world00001', { sheets: '{"s":1}' }); await lib.restore('world00001', s!); expect((await lib.open('world00001')).parts.sheets).toBeUndefined(); const b = (await lib.history('world00001')).find((x) => x.why === 'before')!; await lib.restore('world00001', b.name); expect((await lib.open('world00001')).parts.sheets).toBe('{"s":1}'); });
  it('never takes half a copy for a whole one', async () => { await lib.create(parts()); const dir = await lib.dir('world00001'), half = path.join(dir, 'history', 'unfinished-00000000'); await fs.mkdir(half, { recursive: true }); await fs.writeFile(path.join(half, 'meta.json'), '{}'); expect(await lib.history('world00001')).toEqual([]); await lib.snapshot('world00001', 'hand'); expect(await fs.readdir(path.join(dir, 'history'))).toHaveLength(1); });
  it('clears up after a crash, and leaves nothing behind when it can’t write', async () => {
    await lib.create(parts()); const dir = await lib.dir('world00001'); await fs.writeFile(path.join(dir, 'nodes.json.0a1b2c3d.tmp'), '{'); await lib.open('world00001'); expect((await fs.readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    const bad = path.join(root, 'x.json'); await expect(writeSafe(bad, { not: 'text' } as unknown as string)).rejects.toThrow(); expect(await fs.readdir(root)).toEqual(['books']);
  });
  it('sets aside what another computer wrote before writing over it', async () => {
    await lib.create(parts()); await lib.open('world00001'); const f = path.join(await lib.dir('world00001'), 'entries.json'), later = new Date(Date.now() + 5000);
    await fs.utimes(f, later, later); await lib.save('world00001', { entries: '{"mine":1}' }); expect(await lib.history('world00001')).toEqual([]); // touched, but the same
    await fs.writeFile(f, '{"theirs":1}'); await fs.utimes(f, later, later); await lib.save('world00001', { notes: '{}' }); expect(await lib.history('world00001')).toEqual([]);
    await lib.save('world00001', { entries: '{"mine":2}' }); const h = await lib.history('world00001'); expect(h.map((x) => x.why)).toEqual(['other']); await lib.restore('world00001', h[0].name); expect((await lib.open('world00001')).parts.entries).toBe('{"theirs":1}');
  });
  it('thins out old copies without losing the long view', () => {
    const now = Date.UTC(2026, 5, 15, 12), hour = 3600_000, four = Array.from({ length: 4 * 400 }, (_, i) => now - i * 6 * hour), old = new Set(stale(four, now)), kept = four.filter((t) => !old.has(t));
    expect(four.slice(0, 12).every((t) => !old.has(t))).toBe(true); const ages = kept.map((t) => (now - t) / hour / 24); expect(ages.filter((d) => d < 42).length).toBeGreaterThan(40); expect(ages.filter((d) => d > 43).length).toBeLessThanOrEqual(14); expect(Math.max(...ages)).toBeGreaterThan(365); expect(stale(kept, now).length).toBe(0);
  });
});
