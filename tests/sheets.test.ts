import { describe, expect, it } from 'vitest';
import { heal, newEntry, newWorld } from '../src/model/defaults.ts';
import { callOf, follow, hasDice, key, moveTo, newSheet, readSteps, reckon, rollFor, saying, sheetJson, STARTERS, statWords, tell, tellMore, typed, untouched, work, writeSteps } from '../src/model/sheets.ts';
import { readStats, statBlocks, statsCsv } from '../src/io/stats.ts';
import { entryDoc } from '../src/io/docs.ts';
import { plainText } from '../src/io/plain.ts';
import { renameCount } from '../src/model/rename.ts';
import type { Entry, StatDef, Stats, StatSheet, World } from '../src/model/types.ts';

const no = (): number => { throw new Error('no names here'); };
const n = (s: string, look: (x: string) => number = no) => { const r = work(s, look); return 'n' in r ? r.n : r.err; };
const sheet = (...stats: (Partial<StatDef> & { id: string })[]): StatSheet => ({ id: 's', name: 'S', order: 0, stats: stats.map((d) => ({ name: d.id, type: 'number', ...d })) });
const st = (v: Stats['v'] = {}, more?: Stats['more']): Stats => ({ sheet: 's', v, ...(more ? { more } : {}) });
const got = (s: StatSheet, v: Stats['v'] = {}) => Object.fromEntries([...reckon(s, { v })].map(([k, r]) => [k, 'n' in r ? r.n : r.err]));

describe('sums', () => {
  it('does arithmetic in the right order', () => { expect([n('1 + 2 * 3'), n('(1 + 2) * 3'), n('10 - 4 - 3'), n('12 / 3 / 2'), n('-3 + 5'), n('2 * -3'), n('.5 * 4'), n('10 × 2 ÷ 4 − 1')]).toEqual([7, 9, 3, 2, 2, -6, 2, 4]); });
  it('has the few functions a sheet needs', () => { expect([n('floor(7 / 2)'), n('CEIL(7 / 2)'), n('round(2.5)'), n('min(4, 2, 9)'), n('max(4, 2, 9)'), n('abs(-4)'), n('if(3 >= 2, 10, 20)'), n('if(1 = 2, 10, 20)'), n('floor(-1 / 2)')]).toEqual([3, 4, 3, 2, 9, 4, 10, 20, -1]); });
  it('says plainly what is wrong', () => { expect(n('')).toBe('Nothing is written here'); expect(n('1 +')).toMatch(/breaks off/); expect(n('(1 + 2')).toMatch(/“\)” is missing/); expect(n('1 / 0')).toMatch(/divides by nothing/); expect(n('1 2')).toMatch(/left over/); expect(n('2 $ 3')).toMatch(/“\$” means nothing/); expect(n('1d6')).toMatch(/Dice belong/); expect(n('floor(1, 2)')).toMatch(/wants 1 number/); expect(n(`1${'+1'.repeat(300)}`)).toMatch(/too long/); });
  it('runs nothing but sums', () => { expect(n('alert(1)', () => 5)).toMatch(/left over/); expect(n('constructor')).toBe('no names here'); expect(n('toString(1)', () => { throw new Error('unknown'); })).toBe('unknown'); });
  it('survives deep brackets', () => { expect(n(`${'('.repeat(150)}1${')'.repeat(150)}`)).toBe(1); });
});

describe('a sheet', () => {
  it('calls on other lines by either name, however it is typed', () => { const s = sheet({ id: 'a', name: 'Hit points', short: 'HP' }, { id: 'b', name: 'Strength', short: 'STR' }, { id: 'c', type: 'worked', sum: '[hit points] + HP + hitpoints + str' }); expect(got(s, { a: 10, b: 3 }).c).toBe(33); expect(key('Hit_points')).toBe('hitpoints'); expect([callOf(s.stats[0]), callOf({ name: 'Hit points' }), callOf({ name: 'Max' }), callOf({ name: 'd6' }), callOf({ name: 'Força' })]).toEqual(['HP', '[Hit points]', '[Max]', '[d6]', 'Força']); });
  it('uses what a line starts at until told otherwise', () => { const s = sheet({ id: 'a', from: 10 }, { id: 'b', type: 'pool', sum: 'a * 2' }, { id: 'c', type: 'pool', from: 8 }); expect(got(s)).toMatchObject({ a: 10, b: 20, c: 8 }); expect(got(s, { a: 4, c: { full: 12, now: 3 } })).toMatchObject({ a: 4, b: 8, c: 12 }); });
  it('notices a line that depends on itself', () => { const s = sheet({ id: 'a', type: 'worked', sum: 'b + 1' }, { id: 'b', type: 'worked', sum: 'a + 1' }, { id: 'c', type: 'worked', sum: 'c' }); const g = got(s); expect(g.a).toMatch(/depends on itself/); expect(g.c).toMatch(/depends on itself/); });
  it('counts ticks, rungs and lists', () => { const s = sheet({ id: 't', type: 'tick' }, { id: 'l', type: 'degree', steps: readSteps('weak\nable\nmighty', true) }, { id: 'g', type: 'list' }, { id: 'x', type: 'worked', sum: 't * 100 + l * 10 + g' }); expect(got(s, { t: true, l: 'mighty', g: [{ id: '1', name: 'rope', much: '3', note: '' }, { id: '2', name: 'torch', much: ' 2 ', note: '' }, { id: '3', name: 'luck', much: 'plenty', note: '' }] }).x).toBe(135); });
});

describe('abilities in words', () => {
  const s = sheet({ id: 'str', name: 'Strength', from: 10, steps: [{ at: 1, say: 'feeble' }, { at: 10, say: 'ordinary' }, { at: 18, say: 'strong enough to demolish walls' }] }, { id: 'hp', name: 'Health', type: 'pool', sum: 'Strength * 2' }, { id: 'carry', name: 'Can lift', type: 'worked', sum: 'Strength * 10' }, { id: 'say', name: 'Fights like', type: 'words' });
  it('takes a sentence where a number would go', () => { expect(typed('18')).toBe(18); expect(typed(' −2 ')).toBe(-2); expect(typed('strong enough to demolish walls')).toBe('strong enough to demolish walls'); expect(typed('18 or so')).toBe('18 or so'); expect(typed('  ')).toBeUndefined(); expect(typed('1e9')).toBe('1e9'); });
  it('gives each number its words', () => { expect([saying(s.stats[0], 0), saying(s.stats[0], 9), saying(s.stats[0], 17), saying(s.stats[0], 30)]).toEqual(['', 'feeble', 'ordinary', 'strong enough to demolish walls']); const x = st({ str: 18 }), y = st({ str: 18 }, { str: 'but only when angry' }); expect(tellMore(s.stats[0], x, reckon(s, x))).toBe('strong enough to demolish walls'); expect(tellMore(s.stats[0], y, reckon(s, y))).toBe('but only when angry'); });
  it('does not pretend to do sums with a sentence, and lets the answer be written in', () => {
    const v = { str: 'strong enough to demolish walls' }; expect(got(s, v).hp).toBe('Strength is in words'); const x = st({ ...v, hp: { now: 5, full: 30 }, carry: 'a cottage' }), g = reckon(s, x); expect(tell(s.stats[0], x, g)).toBe('strong enough to demolish walls'); expect(tell(s.stats[1], x, g)).toBe('5 of 30'); expect(tell(s.stats[2], x, g)).toBe('a cottage');
    const back = st({ str: 12, hp: { now: 5, full: 30 }, carry: 'a cottage' }), h = reckon(s, back); expect(tell(s.stats[1], back, h)).toBe('5 of 24'); expect(tell(s.stats[2], back, h)).toBe('120');
  });
  it('reads and writes ladders', () => { expect(readSteps('1 weak\n\n 10: able \nnonsense\n-3. frail', false)).toEqual([{ at: 1, say: 'weak' }, { at: 10, say: 'able' }, { at: -3, say: 'frail' }]); expect(writeSteps([{ at: 1, say: 'weak' }, { at: 2, say: 'able' }], true)).toBe('weak\nable'); expect(writeSteps(readSteps('5 so\n9 such', false), false)).toBe('5 so\n9 such'); });
  it('can be searched', () => { expect(statWords(st({ a: 'lifts oxen', b: 3, c: [{ id: '1', name: 'Fire', much: 'a candle', note: 'no more' }] }, { b: 'just about' }))).toEqual(['lifts oxen', 'Fire', 'a candle', 'no more', 'just about']); expect(statWords(undefined)).toEqual([]); });
});

describe('rolling', () => {
  const s = sheet({ id: 'a', name: 'Dexterity', short: 'DEX', roll: '1d20 + floor((this - 10) / 2)' });
  it('adds dice to what is on the sheet', () => { const r = rollFor(s, { v: { a: 16 } }, s.stats[0].roll!, s.stats[0], () => .5); expect(r).toMatchObject({ n: 14 }); expect('dice' in r && r.dice).toBeTruthy(); expect(rollFor(s, { v: { a: 16 } }, '2d6 + DEX', undefined, () => 0)).toMatchObject({ n: 18 }); });
  it('explains when it can’t', () => { expect(rollFor(s, { v: { a: 'like a cat' } }, '1d20 + DEX')).toEqual({ err: 'Dexterity is in words' }); expect(rollFor(s, { v: {} }, '1d20 + Luck')).toEqual({ err: 'There is no “Luck” on this sheet' }); });
  it('knows dice when it sees them', () => { expect(['2d6', 'd%', '1d8+2', 'd20'].every(hasDice)).toBe(true); expect(['12', 'red6', 'a hundred', '', undefined, 'd'].some(hasDice)).toBe(false); });
});

describe('changing a sheet', () => {
  it('carries a new name into the sums', () => {
    const s = sheet({ id: 'a', name: 'Strength', short: 'STR' }, { id: 'b', type: 'worked', sum: 'floor(STR / 2) + [Strength] + STRIDE', roll: '1d20 + str' }, { id: 'c', name: 'STRIDE' });
    const x = structuredClone(s); x.stats[0].name = 'Raw power'; x.stats[0].short = 'POW'; follow(x, 'a', { name: 'Strength', short: 'STR' }); expect(x.stats[1].sum).toBe('floor(POW / 2) + POW + STRIDE'); expect(x.stats[1].roll).toBe('1d20 + POW');
    const y = structuredClone(s); y.stats[0].name = 'Raw power'; delete y.stats[0].short; follow(y, 'a', { name: 'Strength', short: 'STR' }); expect(y.stats[1].sum).toBe('floor([Raw power] / 2) + [Raw power] + STRIDE'); expect(got(y, { a: 4, c: 1 }).b).toBe(7);
    const z = structuredClone(s); z.stats[0].name = ''; delete z.stats[0].short; follow(z, 'a', { name: 'Strength', short: 'STR' }); expect(z.stats[1].sum).toBe(s.stats[1].sum);
  });
  it('keeps what has a place on the new sheet', () => {
    const a = sheet({ id: 'a', name: 'Strength' }, { id: 'b', name: 'Health', type: 'pool' }, { id: 'c', name: 'Gear', type: 'list' }), b: StatSheet = { id: 't', name: 'T', order: 1, stats: [{ id: 'x', name: 'strength', type: 'words' }, { id: 'y', name: 'Health', type: 'pool' }, { id: 'z', name: 'Gear', type: 'words' }] };
    expect(moveTo(st({ a: 12, b: { now: 3 }, c: [{ id: '1', name: 'rope', much: '', note: '' }] }, { a: 'for his age' }), a, b)).toEqual({ sheet: 't', v: { x: '12', y: { now: 3 } }, more: { x: 'for his age' } }); expect(moveTo(undefined, undefined, b)).toEqual({ sheet: 't', v: {} });
  });
  it('knows a starter nobody has touched', () => { const s = newSheet(STARTERS[1].name, 0, STARTERS[1].lines); expect(untouched(JSON.parse(JSON.stringify(s)))).toBe(true); s.stats[0].steps![0].say = 'Weak'; expect(untouched(s)).toBe(false); expect(untouched(newSheet('Mine', 0))).toBe(false); });
  it('offers starters whose sums all work', () => { for (const [i, x] of STARTERS.entries()) { const s = newSheet(x.name, i, x.lines); expect(new Set(s.stats.map((d) => d.id)).size).toBe(s.stats.length); const g = reckon(s, { v: {} }); for (const d of s.stats) { if (d.sum) expect(g.get(d.id), `${x.name}: ${d.name}`).toHaveProperty('n'); if (d.roll) expect(rollFor(s, { v: {} }, d.roll, d), `${x.name}: ${d.name}`).toHaveProperty('n'); } } expect(STARTERS[0].lines.every((l) => l[1] === 'words' || l[1] === 'list')).toBe(true); });
});

describe('stat sheets in a world', () => {
  const make = () => {
    const w: World = newWorld('T'), s = sheet({ id: 'str', name: 'Strength', short: 'STR' }, { id: 'hp', name: 'Health', type: 'pool' }, { id: 'h', name: 'Deeds', type: 'heading' }, { id: 'can', name: 'Powers', type: 'list' }, { id: 'say', name: 'In a fight', type: 'words' }, { id: 'tk', name: 'Sworn', type: 'tick' }, { id: 'none', name: 'Unused', type: 'words' });
    w.sheets.s = s; const a = newEntry('character', 'Ada', { stats: st({ str: 'strong enough to demolish walls', hp: { now: 3, full: 9 }, can: [{ id: '1', name: 'Fire', much: '2d6', note: 'Burns Bram.' }], say: '=mad', tk: true }) }), b = newEntry('character', 'Bram', { stats: st({ str: 14 }, { str: 'when sober' }) }); w.entries[a.id] = a; w.entries[b.id] = b; return { w, s, a: a as Entry & { stats: Stats }, b: b as Entry & { stats: Stats } };
  };
  it('are given to worlds made before there were any', () => { const w = newWorld('Old') as Partial<World>; delete w.sheets; expect(heal(w).sheets).toEqual({}); });
  it('are printed, and only when asked for', () => { const { w, a, b } = make(), o = { secrets: false, pictures: false, relations: false, stats: true }, t = plainText(entryDoc(w, a.id, o)); expect(t).toMatch(/strong enough to demolish walls/); expect(t).toMatch(/3 of 9/); expect(t).toMatch(/Fire, 2d6\. Burns Bram\./); expect(t).toMatch(/Deeds/i); expect(t).not.toMatch(/Unused/); expect(plainText(entryDoc(w, b.id, o))).toMatch(/14\. when sober/); expect(plainText(entryDoc(w, a.id, { ...o, stats: false }))).not.toMatch(/demolish/); });
  it('print nothing at all when nothing is filled in', () => { const { w, a } = make(); a.stats.v = {}; expect(statBlocks(w, a)).toEqual([]); delete w.sheets.s; expect(statBlocks(w, a)).toEqual([]); });
  it('go out as a table and come back', () => {
    const { w, s, a, b } = make(), csv = statsCsv(s, [b, a]); expect(csv.replace('\ufeff', '').split(/\r?\n/)[0]).toBe('Name,Strength,Health,Powers,In a fight,Sworn,Unused'); expect(csv).toContain("'=mad");
    const same = readStats(w, s, csv); expect(same.n).toBe(2); expect(new Map(same.found).get(a.id)).toEqual(a.stats); expect(new Map(same.found).get(b.id)).toEqual(b.stats);
    const r = readStats(w, s, 'Name,STR,Health,Sworn\nada,20,4 of 10,\nNobody,1,2,3\nBram,like an ox,12,yes'), m = new Map(r.found); expect(m.get(a.id)!.v).toMatchObject({ str: 20, hp: { now: 4, full: 10 } }); expect(m.get(a.id)!.v.tk).toBeUndefined(); expect(m.get(b.id)!.v).toEqual({ str: 'like an ox', hp: { full: 12 }, tk: true }); expect(r.missing).toEqual(['Nobody']);
  });
  it('go out as data, with numbers and words apart', () => { const { s, a, b } = make(), j = JSON.parse(sheetJson(s, [a, b].map((e) => ({ id: e.id, name: e.name, kind: 'Character', stats: e.stats })))); expect(j.entries[0].stats).toMatchObject({ strength: { value: null, words: 'strong enough to demolish walls' }, health: { now: 3, full: 9 }, powers: [{ name: 'Fire', much: '2d6', note: 'Burns Bram.' }], sworn: true }); expect(j.entries[1].stats.strength).toEqual({ value: 14, words: 'when sober' }); expect(j.stats.map((x: { key: string }) => x.key)).toContain('inAFight'); });
  it('are looked through when somebody is renamed', () => { const { w, b } = make(); expect(renameCount(w, 'Bram', b.id)).toBe(1); });
});
