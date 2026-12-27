import { describe, expect, it } from 'vitest';
import { defaultCalendar, heal, KINDS, newEntry, newMap, newNode, newWorld } from '../src/model/defaults.ts';
import { errata, nearly, sayPlain } from '../src/model/errata.ts';
import { after, fresh, fromTwee, layOut, newNode as passage, open, pages, reach, toInk, toJson, toTwee, troubles } from '../src/model/tales.ts';
import { renameIn } from '../src/model/rename.ts';
import { taleDoc } from '../src/io/docs.ts';
import { blockText } from '../src/io/blocks.ts';
import { asOf, happenings, stands, turns } from '../src/map/time.ts';
import type { FieldValue, Relation, Tale, WDate, World } from '../src/model/types.ts';

const d = (y: number, m?: number, dd?: number): WDate => ({ y, ...(m ? { m } : {}), ...(dd ? { d: dd } : {}) });
const world = () => { const w = newWorld('Test'); w.calendar = defaultCalendar(); return w; };
const add = (w: World, kind: string, name: string, fields: Record<string, FieldValue> = {}) => { const e = newEntry(kind, name, { fields }); w.entries[e.id] = e; return e.id; };
const say = (w: World) => errata(w).map((e) => sayPlain(w, e.say));

describe('sections', () => {
  it('has a section for faith that does not count gods', () => { const k = KINDS.find((x) => x.id === 'faith')!; expect([k.name, k.plural, k.heading]).toEqual(['Faith', 'Faiths', 'Faiths']); expect(JSON.stringify(KINDS)).not.toMatch(/\bgods\b/i); });
  it('renames it in worlds already begun, unless the writer has', () => {
    const old = () => { const w = world(); Object.assign(w.kinds.faith, { name: 'Faith or god', plural: 'Faiths & gods' }); w.kinds.faith.fields[0].options = ['God', 'Pantheon', 'Church', 'Sect', 'Philosophy', 'Spirit']; return w; };
    const a = heal(old()); expect([a.kinds.faith.name, a.kinds.faith.plural]).toEqual(['Faith', 'Faiths']); expect(a.kinds.faith.fields[0].options![0]).toBe('Religion');
    const b = old(); b.kinds.faith.plural = 'Cults'; b.kinds.faith.name = 'Cult'; const c = heal(b); expect([c.kinds.faith.name, c.kinds.faith.plural]).toEqual(['Cult', 'Cults']);
  });
  it('gives an old world the collections it lacks', () => { const w = world() as Partial<World>; delete w.tales; expect(heal(w).tales).toEqual({}); });
});

describe('errata', () => {
  it('finds nothing in a world that is right', () => { const w = world(), p = add(w, 'character', 'Ada', { born: d(100, 2, 3), died: d(160) }); add(w, 'event', 'The fair', { start: d(130, 5, 1), people: [p] }); add(w, 'event', 'Her birth', { start: d(100, 2, 3), people: [p] }); add(w, 'event', 'Her funeral', { start: d(160), people: [p] }); expect(say(w)).toEqual([]); });
  it('sees lives and events out of order', () => {
    const w = world(), p = add(w, 'character', 'Ada', { born: d(100), died: d(90) }), q = add(w, 'character', 'Bram', { born: d(200), died: d(250) });
    add(w, 'event', 'The siege', { start: d(120, 4), end: d(120, 2) }); add(w, 'event', 'The feast', { start: d(180), people: [q] }); add(w, 'event', 'The wake', { start: d(260), people: [q] }); add(w, 'item', 'The cup', { made: d(300), maker: q });
    const s = say(w); expect(s).toContain('Ada died in 90, before being born in 100.'); expect(s.some((x) => x.startsWith('The siege ends in'))).toBe(true); expect(s).toContain('Bram takes part in The feast, in 180, but was not born until 200.'); expect(s).toContain('Bram takes part in The wake, in 260, but died in 250.'); expect(s.some((x) => x.startsWith('The cup was made in 300 by Bram'))).toBe(true); expect(s).toHaveLength(5); void p;
  });
  it('gives "about" dates some room', () => { const w = world(), p = add(w, 'character', 'Ada', { born: { y: 100, circa: true } }); add(w, 'event', 'The fair', { start: d(99), people: [p] }); expect(say(w)).toEqual([]); });
  it('knows that parents come first', () => {
    const w = world(), a = add(w, 'character', 'Ma', { born: d(100), died: d(130) }), b = add(w, 'character', 'Kit', { born: d(95) }), c = add(w, 'character', 'Lot', { born: d(140) }), e = add(w, 'character', 'Wen', { born: d(108) });
    const rel = (x: string, y: string): Relation => ({ id: `${x}${y}`, a: x, b: y, label: 'parent', back: 'child', tone: 'kin', note: '' }); for (const y of [b, c, e]) { const r = rel(a, y); w.relations[r.id] = r; }
    const s = say(w); expect(s).toHaveLength(3); expect(s.join(' ')).toMatch(/Kit was born in 95, before their parent Ma/); expect(s.join(' ')).toMatch(/Ma was 8 when/); expect(s.join(' ')).toMatch(/Lot was born in 140, but their parent Ma had died/);
  });
  it('notices someone in two places, and a road too long for the days', () => {
    const w = world(), p = add(w, 'character', 'Ada'), x = add(w, 'place', 'Northwick'), y = add(w, 'place', 'Southmoor'), inn = add(w, 'place', 'The inn', { within: x });
    add(w, 'event', 'Breakfast', { start: d(5, 1, 1), place: x, people: [p] }); add(w, 'event', 'Lunch', { start: d(5, 1, 1), place: inn, people: [p] }); expect(say(w)).toEqual([]);
    add(w, 'event', 'Supper', { start: d(5, 1, 1), place: y, people: [p] }); expect(say(w).filter((s) => /same day/.test(s))).toHaveLength(1);
    const v = world(), q = add(v, 'character', 'Ada'), m = add(v, 'place', 'Northwick'), n = add(v, 'place', 'Southmoor'), map = newMap('Coast', 0, { scale: { px: 100, units: 100, unit: 'miles', perDay: 20 } });
    map.pins = [{ id: '1', x: 0, y: 0, name: '', note: '', color: '', entry: m }, { id: '2', x: 200, y: 0, name: '', note: '', color: '', entry: n }]; v.maps[map.id] = map;
    add(v, 'event', 'One', { start: d(5, 1, 1), place: m, people: [q] }); add(v, 'event', 'Two', { start: d(5, 1, 4), place: n, people: [q] }); expect(say(v)[0]).toBe('Ada has 3 days to get from Northwick (One) to Southmoor (Two). By the map it takes about 10.');
    map.scale.perDay = 80; expect(say(v)).toEqual([]);
  });
  it('reads the manuscript against the dates and the names', () => {
    const w = world(), book = Object.keys(w.books)[0], p = add(w, 'character', 'Edric Farthing', { died: d(50) }); w.nodes = {};
    const put = (title: string, y: number, body: string, i: number) => { const n = newNode(book, null, 'scene', title, i, { body, when: d(y), pov: p }); w.nodes[n.id] = n; };
    put('First', 40, '<p>Farthing came in. Lord Farthng sat down. Farthings are small coins.</p>', 0); put('Second', 30, '<p>He slept.</p>', 1); put('Third', 60, '<p>He woke.</p>', 2);
    const s = say(w); expect(s).toContain('“Farthng” is written once, first in First. Is it Edric Farthing?'); expect(s.some((x) => /Second is set in 30, earlier than/.test(x))).toBe(true); expect(s).toContain('Edric Farthing tells Third, in 60, but died in 50.'); expect(s).toHaveLength(3);
  });
  it('judges near misses', () => { for (const [a, b, y] of [['Farthing', 'Farthng', true], ['Orrey', 'Orery', true], ['Orrey', 'Orley', true], ['Orrey', 'Orrey', false], ['Orrey', 'Osprey', false], ['Maud', 'Mauds', true]] as const) expect(nearly(a, b), `${a}/${b}`).toBe(y); });
});

const tale = (): Tale => {
  const a = passage(0, 0, { id: 'a', title: 'The door', text: 'A door. It is {locked}.', who: undefined }), b = passage(300, 0, { id: 'b', title: 'Under the mat', text: 'A key!', set: [{ v: 'k', op: 'set', n: 1 }] }), c = passage(600, 0, { id: 'c', title: 'Inside', text: 'Warm.' });
  a.choices = [{ id: '1', text: 'Look under the mat', to: 'b' }, { id: '2', text: 'Unlock it', to: 'c', if: [{ v: 'k', op: 'is', n: 1 }], set: [{ v: 'n', op: 'add', n: 2 }] }, { id: '3', text: 'Knock again', to: 'a', set: [{ v: 'n', op: 'add', n: 1 }] }]; b.choices = [{ id: '4', text: '', to: 'a' }];
  return { id: 't', name: 'The locked door', note: '', order: 0, start: 'a', vars: [{ id: 'k', name: 'has the key', k: 'flag', v: 0 }, { id: 'n', name: 'noise', k: 'count', v: 0 }], nodes: { a, b, c }, updated: 0 };
};
describe('branching tales', () => {
  it('opens and closes choices as things change', () => { const t = tale(); let s = fresh(t); const [mat, key] = t.nodes.a.choices; expect(open(mat, s)).toBe(true); expect(open(key, s)).toBe(false); s = after(t.nodes.b.set, s); expect(open(key, s)).toBe(true); expect(after(key.set, s).n).toBe(2); expect(s.n).toBe(0); });
  it('finds what is broken', () => { const t = tale(); expect(troubles(t).map((x) => x.say)).toEqual(['“noise” is changed, but nothing ever asks about it.']); t.nodes.d = passage(0, 0, { id: 'd', title: 'Lost' }); t.nodes.a.choices.push({ id: '9', text: 'Climb' }); const s = troubles(t).map((x) => x.say).join(' '); expect(s).toMatch(/Nothing leads to “Lost”/); expect(s).toMatch(/“Climb” leads nowhere/); expect(reach(t).size).toBe(3); });
  it('sets passages out without piling them up', () => { const t = tale(), p = layOut(t); expect(new Set(Object.values(p).map((q) => `${q.x},${q.y}`)).size).toBe(3); expect(p.a.x).toBeLessThan(p.b.x); });
  it('writes Ink', () => { const s = toInk(world(), tale()); expect(s).toContain('VAR has_the_key = false'); expect(s).toContain('+ {has_the_key} [Unlock it]'); expect(s).toContain('~ noise = noise + 2'); expect(s).toContain('It is \\{locked\\}.'); expect(s).toMatch(/=== under_the_mat ===\n~ has_the_key = true\nA key!\n-> the_door/); });
  it('goes to Twine and comes back', () => { const t = tale(), s = toTwee(world(), t); expect(s).toContain('<<if $has_the_key>><<link "Unlock it" "Inside">>'); const b = fromTwee(s, 1); expect(b.name).toBe(t.name); expect(Object.values(b.nodes).map((n) => n.title).sort()).toEqual(['Inside', 'The door', 'Under the mat']); expect(b.nodes[b.start!].choices.map((c) => b.nodes[c.to!]?.title)).toEqual(['Under the mat', 'Inside', 'The door']); });
  it('reads a story as Twine publishes it', () => {
    const t = fromTwee('<!DOCTYPE html><html><head><title>Low tide</title><script>window.x="<tw-passagedata>"</script></head><body><tw-storydata name="Low tide" startnode="2" creator="Twine" format="SugarCube" hidden><style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css">a{}</style><script role="script" id="twine-user-script" type="text/twine-javascript">go()</script><tw-passagedata pid="1" name="The wall {north}" tags="" position="100,200" size="100,100">Wet &amp;amp; cold.\n:: not a heading</tw-passagedata><tw-passagedata pid="2" name="Dawn" tags="intro" position="300,200" size="100,100">&amp;quot;Up,&amp;quot; says Nan.\n[[Climb-&amp;gt;The wall {north}]]\n[[Dawn]]</tw-passagedata></tw-storydata></body></html>'.replaceAll('&amp;', '&'), 1);
    const n = Object.values(t.nodes), dawn = n.find((x) => x.title === 'Dawn')!, wall = n.find((x) => x.title === 'The wall {north}')!;
    expect(t.name).toBe('Low tide'); expect(n).toHaveLength(2); expect(t.start).toBe(dawn.id); expect(dawn.text).toBe('"Up," says Nan.'); expect(wall.text).toContain('Wet & cold.'); expect(wall.text).toContain(':: not a heading');
    expect(dawn.choices.map((c) => [c.text, c.to])).toEqual([['Climb', wall.id], ['Dawn', dawn.id]]);
  });
  it('reads the links Twine writers use', () => { const t = fromTwee(':: Start [intro] {"position":"100,200"}\nHello.\n[[Go in->Hall]]\n[[Hall<-Slip in]]\n[[Run|Yard]]\n[[Yard]]\n\n:: Hall\nBig.\n\n:: Yard\nCold.\n', 0), s = t.nodes[t.start!]; expect(s.text).toBe('Hello.'); expect(s.choices.map((c) => [c.text, t.nodes[c.to!].title])).toEqual([['Go in', 'Hall'], ['Slip in', 'Hall'], ['Run', 'Yard'], ['Yard', 'Yard']]); expect(() => fromTwee('nothing here', 0)).toThrow(); });
  it('writes data an engine can read', () => { const j = JSON.parse(toJson(world(), tale())); expect(j.passages[0].choices[1]).toEqual({ text: 'Unlock it', to: 'c', if: [{ value: 'has_the_key', test: 'is' }], set: [{ value: 'noise', do: 'add', to: 2 }] }); });
  it('numbers a gamebook so that every turning leads somewhere', () => {
    const w = world(), t = tale(); w.tales[t.id] = t; const no = pages(t), doc = taleDoc(w, t.id), txt = doc.sections.map((s) => [s.title, s.blocks.map(blockText).join('\n')] as const);
    expect(no.get('a')).toBe(1); expect(txt.map((x) => x[0])).toEqual(['Before you begin', '1', '2', '3']); expect(txt[1][1]).toContain(`If “has the key” is marked: Unlock it Add 2 to “noise”. Turn to ${no.get('c')}.`);
    for (const [, b] of txt) for (const m of b.matchAll(/turn to (\d+)/gi)) expect(txt.some((x) => x[0] === m[1])).toBe(true);
  });
  it('follows a change of name', () => { expect(renameIn('Ask Abel Tranter &amp; Co', 'Abel Tranter', 'Abel Carter', 'x')).toEqual(['Ask Abel Carter &amp; Co', 1]); });
});

describe('maps through time', () => {
  const map = () => { const m = newMap('Coast', 0), pin = (id: string, from?: number, until?: number, entry?: string) => ({ id, x: 0, y: 0, name: id, note: '', color: '', from, until, entry }); m.pins = [pin('always'), pin('old', undefined, 100), pin('new', 101), pin('brief', 50, 60, 'p')]; return m; };
  it('shows what stood in a year', () => { const m = map(), at = (y: number | null) => asOf(m, y).pins.map((p) => p.id).join(' '); expect(at(null)).toBe('always old new brief'); expect(at(55)).toBe('always old brief'); expect(at(100)).toBe('always old'); expect(at(101)).toBe('always new'); expect(asOf(m, 55).labels).toBe(m.labels); expect(stands({}, 5)).toBe(true); });
  it('stops where something changes or happens', () => { const m = map(), w = world(); w.entries.p = newEntry('place', 'P', { id: 'p' }); add(w, 'event', 'The flood', { start: d(70), end: d(72), place: 'p' }); add(w, 'event', 'Elsewhere', { start: d(10) }); const h = happenings(m, w.entries); expect(h.map((x) => x.name)).toEqual(['The flood']); expect(turns(m, h, 90)).toEqual([50, 61, 70, 90, 101]); });
});
