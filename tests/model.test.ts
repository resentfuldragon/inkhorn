import { describe, expect, it } from 'vitest';
import { ageAt, cmpDate, fmtDate, fmtYear, fromDay, moonPhase, toDay, toDayEnd, weekday, yearStart } from '../src/model/calendar.ts';
import { defaultCalendar, heal, newEntry, newNode, newWorld, SHAPES } from '../src/model/defaults.ts';
import { countNames, esc, fileName, fitThe, nameMatcher, nodeTitle, numbering, plain, readingOrder, roman, words } from '../src/model/text.ts';
import { renameIn, replaceText } from '../src/model/rename.ts';
import { curl } from '../src/ui/typing.ts';
import { kinOf, layTree } from '../src/model/kin.ts';
import { diff } from '../src/model/diff.ts';
import { kidsOf, moveNode, nudge, placeAfter } from '../src/model/outline.ts';
import { phrases, strangers, wordCounts } from '../src/model/usage.ts';
import { readCsv, writeCsv } from '../src/model/csv.ts';
import { readRows, rollDice, rollTable, writeRows } from '../src/model/dice.ts';
import { makeName, makeWord, VOICES } from '../src/model/names.ts';
import { rng, uid } from '../src/model/id.ts';
import { blank, coast, dabLand, pack, simplify, unpack } from '../src/map/raster.ts';
import { generate } from '../src/map/generate.ts';
import type { Calendar, Relation, World } from '../src/model/types.ts';

const odd: Calendar = { ...defaultCalendar(), months: [{ name: 'A', days: 40 }, { name: 'B', days: 1 }, { name: 'C', days: 33 }], weekdays: ['x', 'y', 'z'], leap: { every: 5, month: 2 }, eras: [{ id: 'a', name: 'First', abbr: 'F', start: 1 }, { id: 'b', name: 'Second', abbr: 'S', start: 101 }] };
describe('calendars', () => {
  it.each([['our own', defaultCalendar()], ['an odd one', odd]])('turns days into dates and back in %s', (_n, c) => {
    for (let d = -4000; d < 4000; d += 7) { const x = fromDay(c, d); expect(toDay(c, x)).toBe(d); expect(x.m).toBeGreaterThan(0); expect(x.m).toBeLessThanOrEqual(c.months.length); }
    for (let y = -30; y < 60; y++) expect(yearStart(c, y + 1)).toBeGreaterThan(yearStart(c, y));
  });
  it('keeps the week unbroken through years before the first', () => { for (let d = -50; d < 50; d++) expect(weekday(odd, d + 1)).toBe((weekday(odd, d) + 1) % 3); });
  it('names years by their era', () => { expect(fmtYear(odd, 100)).toBe('100 F'); expect(fmtYear(odd, 101)).toBe('1 S'); expect(fmtYear(odd, 0)).toBe('1 before F'); expect(fmtDate(odd, { y: 103, m: 3, d: 2, circa: true })).toBe('c. 2 C 3 S'); });
  it('treats a bare year as the whole of it', () => { expect(toDayEnd(odd, { y: 3 }) - toDay(odd, { y: 3 })).toBeGreaterThanOrEqual(73); expect(cmpDate(odd, { y: 3 }, { y: 3, m: 2 })).toBeLessThan(0); });
  it('counts birthdays', () => { const c = defaultCalendar(); expect(ageAt(c, { y: 10, m: 6, d: 5 }, { y: 30, m: 6, d: 4 })).toBe(19); expect(ageAt(c, { y: 10, m: 6, d: 5 }, { y: 30, m: 6, d: 5 })).toBe(20); expect(ageAt(c, undefined, { y: 1 })).toBeNull(); });
  it('keeps the moon within one turn', () => { for (let d = -90; d < 90; d++) { const p = moonPhase({ period: 29.53, offset: 3 }, d); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThan(1); } });
});
describe('text', () => {
  it('reads plain words out of the editor’s HTML', () => { expect(plain('<p>One &amp; two</p><p>three<br>four</p>')).toBe('One & two\nthree\nfour'); expect(words('<p>It’s a well-worn path — 3 miles.</p>')).toBe(6); expect(plain('&bogus; &#x41;')).toBe('&bogus; A'); });
  it('makes names safe to save under', () => { expect(fileName('a/b: "c"?.')).toBe('ab c'); expect(fileName('CON')).toBe('CON_'); expect(fileName('...')).toBe('Untitled'); expect(fileName('Ænnish – é')).toBe('Ænnish – é'); });
  it('fits “The” to the sentence', () => { expect(fitThe('The Bank', 'stood at ')).toBe('the Bank'); expect(fitThe('The Bank', 'stood at the ')).toBe('Bank'); expect(fitThe('The Bank', 'He fell. ')).toBe('The Bank'); expect(fitThe('The Bank', '')).toBe('The Bank'); expect(fitThe('Theo', 'and ')).toBe('Theo'); });
  it('knows people by first name, but only when there is one of them', () => {
    const e = [newEntry('character', 'Maud Orrey'), newEntry('character', 'Wat Pellam'), newEntry('character', 'Wat Tranter'), newEntry('character', 'Brother Ambry'), newEntry('character', 'Will Pike'), newEntry('place', 'Far Marl', { aliases: ['the Marl'] })], m = nameMatcher(e);
    expect(countNames('<p>Maud and Maud Orrey met Wat. Will Ambry come to the Marl? Maudlin.</p>', m)).toEqual(new Map([[e[0].id, 2], [e[3].id, 1], [e[5].id, 1]]));
  });
  it('counts in Roman', () => { expect([1, 4, 9, 14, 40, 1994].map(roman)).toEqual(['I', 'IV', 'IX', 'XIV', 'XL', 'MCMXCIV']); });
  it('renames links that have lost their “The” to the sentence', () => {
    const l = (t: string, id = 'm1') => `<span class="ment" data-type="mention" data-id="${id}" data-label="${t}">${t}</span>`;
    expect(renameIn(`<p>${l('The Mill')} burned. At the Mill, his ${l('Mill')}, ${l('the Mill')}. ${l('the miller’s', 'm2')}</p>`, 'The Mill', 'The Black Tower', 'm1')).toEqual([`<p>${l('The Black Tower')} burned. At the Black Tower, his ${l('Black Tower')}, ${l('the Black Tower')}. ${l('the miller’s', 'm2')}</p>`, 4]);
    expect(renameIn(`<p>${l('Ann')} saw Ann and Anna.</p>`, 'Ann', 'Ann Reed', 'm1')).toEqual([`<p>${l('Ann Reed')} saw Ann Reed and Anna.</p>`, 2]);
    expect(renameIn('<p>He went to Osk.</p>', 'Osk', 'The Deep', 'm1')[0]).toBe('<p>He went to the Deep.</p>'); expect(renameIn('<p>nothing</p>', 'Osk', 'X', 'm1')).toEqual(['<p>nothing</p>', 0]);
  });
  it('knows an opening quotation mark from a closing one', () => {
    const type = (s: string, q: 'curly' | 'german' | 'french' = 'curly') => [...s].reduce((a, c) => a + (c === '"' || c === "'" ? curl(c, a, q) : c), '');
    expect(type(`"It's Tom's," she said. "He said 'no' (or "so")."`)).toBe('“It’s Tom’s,” she said. “He said ‘no’ (or “so”).”'); expect(type('"Ja", sagte er.', 'german')).toBe('„Ja“, sagte er.'); expect(type('"Oui"', 'french')).toBe('«\u202fOui\u202f»');
  });
  it('renames without touching tags', () => { const [h, n] = replaceText('<p class="Ann">Ann saw Annie. <em>Ann</em>.</p>', /(?<!\p{L})Ann(?!\p{L})/gu, 'Bea'); expect(n).toBe(2); expect(h).toBe('<p class="Ann">Bea saw Annie. <em>Bea</em>.</p>'); });
});
const book = () => { const w = newWorld('T'), b = Object.keys(w.books)[0]; w.nodes = {}; const add = (k: 'part' | 'chapter' | 'scene', t: string, after: string | null) => { const n = newNode(b, null, k, t, 0); placeAfter(w, n, after); return n.id; }; return { w, b, add }; };
const order = (w: World, b: string) => readingOrder(w, b).map((n) => n.node.title).join(' ');
describe('the outline', () => {
  it('puts new pieces where they belong', () => { const { w, b, add } = book(); const p = add('part', 'P', null), c = add('chapter', 'C1', p), s = add('scene', 's1', c); add('scene', 's2', s); add('chapter', 'C2', c); expect(order(w, b)).toBe('P C1 s1 s2 C2'); expect(w.nodes[s].parent).toBe(c); expect(w.nodes[c].parent).toBe(p); expect(numbering(w, b).get(c)).toBe(1); });
  it('moves pieces, and refuses to put one inside itself', () => { const { w, b, add } = book(); const p = add('part', 'P', null), c = add('chapter', 'C1', p), s = add('scene', 's1', c), d = add('chapter', 'C2', c); expect(moveNode(w, d, c, 'before')).toBe(true); expect(order(w, b)).toBe('P C2 C1 s1'); expect(moveNode(w, s, d, 'in')).toBe(true); expect(order(w, b)).toBe('P C2 s1 C1'); expect(moveNode(w, p, s, 'in')).toBe(false); expect(nudge(w, c, -1)).toBe(true); expect(order(w, b)).toBe('P C1 C2 s1'); expect(kidsOf(w, b, p)).toHaveLength(2); });
  it('names a chapter that has no title', () => { const { w, add } = book(); const c = add('chapter', '', null); expect(nodeTitle(w, w.nodes[c])).toMatch(/chapter/i); });
});
describe('families', () => {
  const R = (a: string, b: string, label: string, back = ''): Relation => ({ id: uid(), a, b, label, back, tone: 'kin', note: '' });
  it('lays generations in rows with nobody on top of anybody', () => {
    const k = kinOf([R('ma', 'me', 'parent', 'child'), R('pa', 'me', 'parent', 'child'), R('sis', 'ma', 'child', 'parent'), R('me', 'wife', 'spouse', 'spouse'), R('me', 'kid', 'parent', 'child'), R('wife', 'kid', 'parent', 'child')]), t = layTree('me', k), at = (x: string) => t.nodes.get(x)!;
    expect(at('ma').gen).toBe(at('pa').gen); expect(at('ma').gen).toBeLessThan(at('me').gen); expect(at('sis').gen).toBe(at('me').gen); expect(at('kid').gen).toBeGreaterThan(at('me').gen);
    const seen = new Set([...t.nodes.values()].map((n) => `${n.gen}/${n.x.toFixed(2)}`)); expect(seen.size).toBe(6);
  });
  it('survives a family that loops', () => { expect(layTree('a', kinOf([R('a', 'b', 'parent'), R('b', 'a', 'parent')])).nodes.size).toBe(2); });
});
describe('small tools', () => {
  it('shows what changed between drafts', () => { const d = diff('<p>The sea was cold.</p>', '<p>The sea was very cold.</p>').flat(); expect(d.filter((x) => x.k === 'new').map((x) => x.s).join('')).toContain('very'); expect(d.some((x) => x.k === 'gone' && x.s.trim())).toBe(false); });
  it('reads and writes CSV', () => { const rows = [['Name', 'Note'], ['A "b", c', 'two\nlines'], ['=1+1', '-']]; expect(readCsv(writeCsv(rows))).toEqual([['Name', 'Note'], ['A "b", c', 'two\nlines'], ["'=1+1", '-']]); expect(readCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]); });
  it('rolls dice within bounds', () => { const r = rng(4); for (let i = 0; i < 300; i++) { const x = rollDice('2d6+1', r)!.total; expect(x).toBeGreaterThanOrEqual(3); expect(x).toBeLessThanOrEqual(13); } expect(rollDice('nonsense')).toBeNull(); expect(rollDice('999999d999999')).toBeNull(); });
  it('rolls on tables that call themselves', () => { const t = { id: 'a', name: 'Loop', order: 0, rows: readRows('again [Loop]\n3x plain') }; expect(t.rows[1]).toEqual({ w: 3, text: 'plain' }); expect(readRows(writeRows(t))).toEqual(t.rows); expect(typeof rollTable(t, [t], rng(1))).toBe('string'); });
  it('invents names that can be said', () => { const r = rng(7); for (const v of VOICES) for (let i = 0; i < 60; i++) { const n = makeName(v, i % 2 ? 'person' : 'place', r); expect(n).toMatch(/^\p{Lu}[\p{L}'-]{1,13}$/u); } expect(makeWord({ consonants: 't', vowels: 'a', patterns: 'CV', endings: '' }, 2, r)).toBe('tata'); });
  it('finds the words leaned on, and names with no page', () => { const b = ['<p>Suddenly the gate opened. She met Tamsin there. Suddenly, Tamsin laughed. Then Tamsin left.</p>']; expect(wordCounts(b, false)[0][1]).toBeGreaterThan(1); expect(strangers(b, new Set()).map((s) => s.name)).toContain('Tamsin'); expect(Array.isArray(phrases(b))).toBe(true); });
  it('mends a world with pieces missing', () => { const w = heal({ meta: { title: 'Old' } as World['meta'], entries: { x: newEntry('gone', 'Thing') } }); expect(w.kinds.gone).toBeDefined(); expect(w.calendar.months.length).toBe(12); expect(Object.keys(w.lanes)).toHaveLength(1); });
  it('has story shapes with something in them', () => { for (const s of SHAPES) expect(s.beats.length).toBeGreaterThan(2); });
  it('escapes', () => { expect(esc('<a href="x">&')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;'); });
});
describe('maps', () => {
  it('keeps every cell through packing', () => { const g = blank(900, 600); dabLand(g, 400, 300, 120, true, .8); expect(unpack(pack(g), 900, 600).v).toEqual(g.v); });
  it('traces shores as closed rings', () => { const g = blank(900, 600); dabLand(g, 300, 300, 100, true, .4); dabLand(g, 700, 300, 60, true, .4); const c = coast(g).filter((r) => r.length > 20); expect(c).toHaveLength(2); });
  it('thins a line but keeps its ends', () => { const p = Array.from({ length: 60 }, (_, i) => [i, Math.sin(i / 60) * .01]).flat(), q = simplify(p, 1); expect(q.length).toBeLessThan(10); expect(q.slice(0, 2)).toEqual(p.slice(0, 2)); expect(q.slice(-2)).toEqual(p.slice(-2)); });
  it('raises the same land from the same seed', () => { const o = { shape: 'island' as const, seed: 5, land: .5, mountains: .5, woods: .5, towns: 6, names: true, voice: 'moor' }, a = generate({ w: 1200, h: 840 }, o), b = generate({ w: 1200, h: 840 }, o); expect(a.land).toBe(b.land); expect(a.stamps!.length).toBeGreaterThan(20); expect(a.labels!.length).toBeGreaterThan(2); });
});
