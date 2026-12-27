import type { Binding, Calendar, Entry, FieldDef, FieldType, Kind, MapDoc, Meta, MNode, NodeKind, Tone, World } from './types.ts';
import { uid } from './id.ts';

const f = (id: string, label: string, type: FieldType = 'text', x: Partial<FieldDef> = {}): FieldDef => ({ id, label, type, ...x });
const ref = (id: string, label: string, kind: string) => f(id, label, 'ref', { kind });
const refs = (id: string, label: string, kind?: string) => f(id, label, 'refs', { kind });

export const KINDS: Kind[] = [
  {
    id: 'character', name: 'Character', plural: 'Characters', heading: 'Characters', order: 0, groupBy: 'role',
    fields: [
      f('role', 'Part', 'select', { options: ['Principal', 'Antagonist', 'Supporting', 'Minor', 'Mentioned only'] }),
      f('full', 'Full name'), f('pronouns', 'Pronouns'), f('born', 'Born', 'date'), f('died', 'Died', 'date'),
      ref('people', 'People or species', 'creature'), ref('home', 'Home', 'place'), refs('sworn', 'Belongs to', 'faction'),
      f('trade', 'Occupation'), f('looks', 'Appearance', 'long'), f('manner', 'Manner and voice', 'long'),
      f('want', 'Wants', 'long', { hint: 'What they would say they are after' }), f('need', 'Needs', 'long', { hint: 'What would actually help' }),
      f('fear', 'Fears', 'long'), f('flaw', 'Flaw', 'long'), f('arc', 'How they change', 'long'),
    ],
    prompts: ['What do they do in the first minute after waking?', 'Which lie do they tell most often, and to whom?', 'What would they save from a burning house?', 'Who taught them the thing they are best at?', 'What do people get wrong about them on first meeting?', 'What will they not forgive?', 'What do they owe, and to whom?'],
  },
  {
    id: 'place', name: 'Place', plural: 'Places', heading: 'Places', order: 1,
    fields: [
      f('type', 'Sort of place', 'select', { options: ['World', 'Continent', 'Country', 'Region', 'City', 'Town', 'Village', 'Building', 'Ruin', 'Wilderness', 'Water', 'Other'] }),
      ref('within', 'Lies within', 'place'), ref('ruler', 'Ruled by', 'character'), ref('holder', 'Held by', 'faction'),
      f('founded', 'Founded', 'date'), f('ruined', 'Ruined', 'date'), f('people', 'Population'), f('climate', 'Climate', 'long'), f('senses', 'What it smells and sounds like', 'long'),
      f('trade', 'Trade and produce', 'long'), f('known', 'Known for', 'long'), f('danger', 'Dangers', 'long'),
    ],
    prompts: ['What does a stranger notice first?', 'Where do people go here when they want not to be found?', 'What is always broken, and why has nobody mended it?', 'What is this place called by people who dislike it?', 'What was here before?', 'What can be bought here and nowhere else?'],
  },
  {
    id: 'event', name: 'Event', plural: 'Events', heading: 'Events', order: 2,
    fields: [
      f('start', 'Date', 'date'), f('end', 'Until', 'date'), f('weight', 'Importance', 'select', { options: ['Turning point', 'Notable', 'Minor'] }),
      ref('place', 'Where', 'place'), refs('people', 'Who was there', 'character'), refs('sides', 'Factions involved', 'faction'),
      f('cause', 'What led to it', 'long'), f('result', 'What came of it', 'long'),
    ],
    prompts: ['Who tells this story differently?', 'What was lost that nobody recorded?', 'How is the day marked now, if at all?', 'Who profited?'],
  },
  {
    id: 'faction', name: 'Faction', plural: 'Factions', heading: 'Factions', order: 3,
    fields: [
      f('type', 'Sort', 'select', { options: ['State', 'House or family', 'Guild', 'Company', 'Army', 'Order', 'Church', 'Secret society', 'Other'] }),
      f('motto', 'Motto'), ref('leader', 'Led by', 'character'), ref('seat', 'Seat', 'place'), ref('parent', 'Answers to', 'faction'),
      f('founded', 'Founded', 'date'), f('ended', 'Dissolved', 'date'), f('aims', 'Aims', 'long'), f('means', 'Means and resources', 'long'), f('ranks', 'Ranks', 'long'), f('marks', 'Signs and livery', 'long'),
    ],
    prompts: ['What must a newcomer give up to join?', 'What do they say they want, and what do they want?', 'Who left, and why?', 'What would split them in two?'],
  },
  {
    id: 'creature', name: 'Creature or people', plural: 'Creatures and peoples', heading: 'Creatures and peoples', order: 4,
    fields: [
      f('type', 'Sort', 'select', { options: ['People', 'Beast', 'Monster', 'Plant', 'Spirit', 'Other'] }), refs('range', 'Found in', 'place'),
      f('size', 'Size'), f('span', 'Lifespan'), f('eats', 'Eats'), f('looks', 'Appearance', 'long'), f('habits', 'Habits', 'long'),
      f('danger', 'Danger', 'meter'), f('gifts', 'Abilities', 'long'), f('weak', 'Weaknesses', 'long'), f('uses', 'Uses and remedies', 'long'),
    ],
    prompts: ['What do people wrongly believe about it?', 'What does it do when it thinks it is alone?', 'What eats it?', 'What sound would warn you?'],
  },
  {
    id: 'item', name: 'Object', plural: 'Objects', heading: 'Objects', order: 5,
    fields: [
      f('type', 'Sort', 'select', { options: ['Weapon', 'Armour', 'Relic', 'Tool', 'Book or letter', 'Jewel', 'Clothing', 'Vessel or vehicle', 'Substance', 'Other'] }),
      ref('owner', 'Owned by', 'character'), ref('where', 'Kept at', 'place'), ref('maker', 'Made by', 'character'), f('made', 'Made', 'date'), f('looks', 'Appearance', 'long'),
      f('does', 'What it does', 'long'), f('price', 'Worth or cost'), f('past', 'Previous owners', 'long'),
    ],
    prompts: ['Who wants it back?', 'What is the cost of using it?', 'What is it worth to someone who does not know what it is?'],
  },
  {
    id: 'culture', name: 'Culture', plural: 'Cultures', heading: 'Cultures', order: 6,
    fields: [
      refs('where', 'Lives in', 'place'), f('speech', 'Languages'), f('food', 'Food and drink', 'long'), f('dress', 'Dress', 'long'), f('home', 'Household and family', 'long'),
      f('birth', 'Birth, marriage, death', 'long'), f('manners', 'Good manners and bad', 'long'), f('taboo', 'Taboos', 'long'), f('arts', 'Arts and games', 'long'), f('law', 'Law and punishment', 'long'),
    ],
    prompts: ['How do you apologise here?', 'What is said over the dead?', 'What do guests bring?', 'What is a child told never to do?'],
  },
  {
    id: 'faith', name: 'Faith', plural: 'Faiths', heading: 'Faiths', order: 7,
    fields: [
      f('type', 'Sort', 'select', { options: ['Religion', 'Church', 'Sect', 'Deity', 'Pantheon', 'Spirit', 'Philosophy'] }), f('domain', 'Domain'), f('sign', 'Sign'), ref('seat', 'Holy place', 'place'), ref('head', 'Head', 'character'),
      f('tenets', 'Teachings', 'long'), f('rites', 'Rites', 'long'), f('feasts', 'Feasts and fasts', 'long'), f('heresy', 'Heresies', 'long'),
    ],
    prompts: ['What does an ordinary believer do on an ordinary day?', 'What question do the clergy dislike?', 'Is anyone listening?'],
  },
  {
    id: 'magic', name: 'Magic or science', plural: 'Magic and sciences', heading: 'Magic and sciences', order: 8,
    fields: [
      f('source', 'Where it comes from', 'long'), f('who', 'Who can use it', 'long'), f('how', 'How it is done', 'long'), f('cost', 'What it costs', 'long'), f('limits', 'What it cannot do', 'long'),
      f('rare', 'Rarity', 'select', { options: ['Common', 'Uncommon', 'Rare', 'Unique', 'Lost'] }), f('law', 'How the law sees it', 'long'),
    ],
    prompts: ['What is it used for on a farm?', 'What happens when it goes slightly wrong?', 'Who would be out of work without it?'],
  },
  {
    id: 'lore', name: 'Lore', plural: 'Lore and legends', heading: 'Lore and legends', order: 9,
    fields: [f('type', 'Sort', 'select', { options: ['Myth', 'Legend', 'Song', 'Prophecy', 'Proverb', 'Law', 'Secret', 'Other'] }), f('source', 'Told by'), f('true', 'How much of it is true', 'long')],
    prompts: ['Who benefits from this being believed?', 'How does the version told to children differ?'],
  },
  {
    id: 'quest', name: 'Quest', plural: 'Quests', heading: 'Quests', order: 10, groupBy: 'state',
    fields: [
      f('state', 'State', 'select', { options: ['Planned', 'Offered', 'Under way', 'Done', 'Failed'] }), ref('giver', 'Given by', 'character'), ref('where', 'Begins at', 'place'),
      f('goal', 'Goal', 'long'), f('steps', 'Steps', 'long', { hint: 'One to a line' }), f('stakes', 'If it fails', 'long'), f('reward', 'Reward', 'long'), refs('needs', 'Must come after', 'quest'), refs('foes', 'Opposed by'),
    ],
    prompts: ['What does the giver leave out?', 'What is the second way to finish it?', 'What changes in the world afterwards?'],
  },
];
export const DATE_PAIRS: Record<string, [string, string]> = { character: ['born', 'died'], place: ['founded', 'ruined'], faction: ['founded', 'ended'], event: ['start', 'end'] };

export const BINDINGS: Record<Binding, { name: string; hex: string; label: string }> = {
  oxblood: { name: 'Oxblood calf', hex: '#6b1f1c', label: '#2a1512' }, forest: { name: 'Green goatskin', hex: '#2f4632', label: '#5c1f1a' },
  midnight: { name: 'Blue morocco', hex: '#26364f', label: '#5c1f1a' }, umber: { name: 'Brown calf', hex: '#6a4426', label: '#2c1a10' },
  plum: { name: 'Mulberry sheep', hex: '#4e2540', label: '#1f1420' }, slate: { name: 'Black goatskin', hex: '#34322f', label: '#5c1f1a' }, ochre: { name: 'Tan pigskin', hex: '#a07a45', label: '#5c1f1a' },
};
/** Inks a colourman of 1700 could have sold you. Used for lanes, threads, pins and ribbons. */
export const INKS: { name: string; hex: string }[] = [
  { name: 'Vermilion', hex: '#9c2f20' }, { name: 'Indigo', hex: '#2f4a6b' }, { name: 'Verdigris', hex: '#3f6f5b' }, { name: 'Ochre', hex: '#a9742a' },
  { name: 'Madder', hex: '#7d2c4d' }, { name: 'Sepia', hex: '#5c4630' }, { name: 'Sap green', hex: '#5d6b2c' }, { name: 'Lampblack', hex: '#2e2a26' },
];
export const TONES: { id: Tone; name: string; dash?: string }[] = [
  { id: 'kin', name: 'Family' }, { id: 'love', name: 'Love' }, { id: 'ally', name: 'Friends and allies' },
  { id: 'foe', name: 'Rivals and enemies', dash: '7 4' }, { id: 'bond', name: 'Duty and service' }, { id: 'other', name: 'Other', dash: '2 4' },
];
/** [how it reads forwards, how it reads back, tone] */
export const RELATIONS: [string, string, Tone][] = [
  ['parent', 'child', 'kin'], ['child', 'parent', 'kin'], ['spouse', 'spouse', 'kin'], ['sibling', 'sibling', 'kin'], ['guardian', 'ward', 'kin'], ['cousin', 'cousin', 'kin'], ['ancestor', 'descendant', 'kin'],
  ['lover', 'lover', 'love'], ['former lover', 'former lover', 'love'], ['admirer', 'admired', 'love'], ['betrothed', 'betrothed', 'love'],
  ['friend', 'friend', 'ally'], ['ally', 'ally', 'ally'], ['mentor', 'student', 'ally'], ['companion', 'companion', 'ally'],
  ['rival', 'rival', 'foe'], ['enemy', 'enemy', 'foe'], ['betrayer', 'betrayed', 'foe'], ['killer', 'killed', 'foe'],
  ['liege', 'vassal', 'bond'], ['member', 'has as member', 'bond'], ['employer', 'servant', 'bond'], ['debtor', 'creditor', 'bond'], ['prisoner', 'captor', 'bond'], ['worshipper', 'worshipped', 'bond'],
];
export const STATUSES = [['idea', 'Idea'], ['draft', 'Drafted'], ['revised', 'Revised'], ['done', 'Finished']] as const;

export const defaultCalendar = (): Calendar => ({
  name: 'Common reckoning',
  months: [['January', 31], ['February', 28], ['March', 31], ['April', 30], ['May', 31], ['June', 30], ['July', 31], ['August', 31], ['September', 30], ['October', 31], ['November', 30], ['December', 31]].map(([name, days]) => ({ name: name as string, days: days as number })),
  weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], firstWeekday: 0,
  eras: [{ id: 'era1', name: 'Common Era', abbr: '', start: 1 }],
  leap: { every: 4, month: 2 }, moons: [{ name: 'Moon', period: 29.53, offset: 0, color: '#efe6cc' }],
  seasons: [{ name: 'Spring', m: 3, d: 20 }, { name: 'Summer', m: 6, d: 21 }, { name: 'Autumn', m: 9, d: 22 }, { name: 'Winter', m: 12, d: 21 }],
});

export const newEntry = (kind: string, name = '', x: Partial<Entry> = {}): Entry => ({
  id: uid(), kind, name, aliases: [], epithet: '', tags: [], gallery: [], fields: {}, body: '', secret: '', created: Date.now(), updated: Date.now(), ...x,
});
export const newNode = (book: string, parent: string | null, kind: NodeKind, title: string, order: number, x: Partial<MNode> = {}): MNode => ({
  id: uid(), book, parent, kind, title, order, body: '', words: 0, synopsis: '', notes: '', status: 'idea', updated: Date.now(), ...x,
});
export const newMap = (name: string, order: number, x: Partial<MapDoc> = {}): MapDoc => ({
  id: uid(), name, note: '', w: 1800, h: 1260, order, sea: '#c9cdb4', ground: '#ecdcb4', stamps: [], paths: [], labels: [], pins: [], regions: [], routes: [],
  scale: { px: 200, units: 100, unit: 'miles', perDay: 24 }, compass: null, scalebar: null, title: null, frame: true, ripples: true, rhumb: false, updated: Date.now(), ...x,
});

export function newWorld(title: string, x: Partial<Meta> = {}): World {
  const now = Date.now(), book = uid(), ch = uid();
  return {
    meta: { id: uid(), title, subtitle: '', author: '', about: '', binding: 'oxblood', endpaper: 'red', created: now, updated: now, dailyGoal: 500, ribbons: [], format: 1, ...x },
    kinds: Object.fromEntries(KINDS.map((k) => [k.id, { ...structuredClone(k), builtin: true }])),
    entries: {}, relations: {}, calendar: defaultCalendar(),
    lanes: { main: { id: 'main', name: 'History', color: INKS[0].hex, order: 0 } },
    books: { [book]: { id: book, title: title, subtitle: '', author: x.author ?? '', order: 0, goal: 80000, dedication: '', epigraph: '' } },
    nodes: { [ch]: { ...newNode(book, null, 'chapter', '', 0), id: ch } },
    snapshots: {}, threads: {}, cards: {}, maps: {}, sketches: {}, media: {}, webs: {}, boards: {}, notes: {}, tongues: {}, tables: {}, tales: {}, sheets: {}, log: {},
  };
}
const RENAMED = [
  ['faith', 'Faith or god', 'Faiths & gods', 'Faith', 'Faiths'], ['creature', 'Creature or people', 'Creatures & peoples', 'Creature or people', 'Creatures and peoples'],
  ['magic', 'Magic or science', 'Magic & sciences', 'Magic or science', 'Magic and sciences'], ['lore', 'Lore', 'Lore & legends', 'Lore', 'Lore and legends'],
] as const;
/** Fills in anything missing, so worlds made by an older version still open. */
export function heal(p: Partial<World>): World {
  p = Object.fromEntries(Object.entries(p).filter(([, v]) => v && typeof v === 'object')) as Partial<World>;
  const w = { ...newWorld(p.meta?.title ?? 'Untitled'), books: {}, nodes: {}, lanes: {}, ...p } as World;
  const d = newWorld('');
  w.meta = { ...d.meta, ...w.meta };
  w.calendar = { ...d.calendar, ...w.calendar };
  if (!Object.keys(w.lanes).length) w.lanes = d.lanes;
  // names Inkhorn 0.1 gave its own sections, changed since; anything the writer renamed is left alone
  for (const [id, name, plural, toName, toPlural] of RENAMED) { const k = w.kinds[id]; if (k?.plural === plural) { k.plural = toPlural; if (k.name === name) k.name = toName; } }
  const sort = w.kinds.faith?.fields.find((x) => x.id === 'type');
  if (sort?.options?.join() === 'God,Pantheon,Church,Sect,Philosophy,Spirit') sort.options = KINDS.find((k) => k.id === 'faith')!.fields.find((x) => x.id === 'type')!.options;
  // a file that couldn't be mended may have left things pointing at nothing; what is left should still open
  for (const e of Object.values(w.entries)) for (const [k, v] of Object.entries({ name: '', epithet: '', body: '', secret: '', aliases: [], tags: [], gallery: [], fields: {} })) if ((e as unknown as Record<string, unknown>)[k] == null) (e as unknown as Record<string, unknown>)[k] = structuredClone(v);
  for (const n of Object.values(w.nodes)) { if (!w.books[n.book]) w.books[n.book] = { ...Object.values(d.books)[0], id: n.book, title: w.meta.title }; if (n.parent && !w.nodes[n.parent]) n.parent = null; }
  const place = (l: object[], ...ks: string[]) => { for (const o of l as Record<string, unknown>[]) for (const k of ks) if (!Number.isFinite(o[k])) o[k] = k === 'w' ? 200 : k === 'h' ? 120 : 0; };
  for (const b of Object.values(w.boards)) place(b.items, 'x', 'y', 'w', 'h', 'tilt');
  for (const x of Object.values(w.webs)) place(Object.values(x.nodes), 'x', 'y');
  for (const t of Object.values(w.tales)) place(Object.values(t.nodes), 'x', 'y');
  if (!Object.keys(w.books).length) { w.books = d.books; if (!Object.keys(w.nodes).length) w.nodes = d.nodes; }
  for (const e of Object.values(w.entries)) if (!w.kinds[e.kind]) w.kinds[e.kind] = { id: e.kind, name: e.kind, plural: e.kind, heading: e.kind, order: 99, fields: [] };
  return w;
}

/** Story shapes the plot grid can lay out as chapters. Descriptions are our own. */
export const SHAPES: { id: string; name: string; note: string; beats: [string, string][] }[] = [
  { id: 'three', name: 'Three acts', note: 'The plain, sturdy one', beats: [
    ['The ordinary run of things', 'Who they are before anything happens, and what is already wrong.'], ['The disturbance', 'Something arrives that cannot be ignored.'], ['The door closes behind them', 'A choice that cannot be taken back. Act one ends.'],
    ['New country', 'They learn the rules, make friends and enemies, and get some of it wrong.'], ['The midpoint', 'A victory or defeat that changes what the story is about.'], ['Pressure from all sides', 'The opposition learns too. Alliances strain.'], ['The worst of it', 'What they feared happens. Act two ends.'],
    ['Gathering what is left', 'What they now understand, and what they will risk for it.'], ['The reckoning', 'The central question gets its answer.'], ['Afterwards', 'What the world looks like now.']] },
  { id: 'journey', name: 'The journey out and back', note: 'Twelve stages, after the old myths', beats: [
    ['Home', 'The known world and its limits.'], ['A summons', 'A messenger, a letter, a disaster.'], ['Refusal', 'Good reasons to stay.'], ['The one who knows', 'Advice, a gift, or a warning.'], ['Crossing over', 'Leaving the known world.'], ['Trials and company', 'Tests, allies, enemies.'],
    ['Drawing near', 'Preparation, doubt.'], ['The ordeal', 'Death, or something close to it.'], ['The prize', 'What they came for, and its price.'], ['The road back', 'Pursuit, consequences.'], ['Changed', 'The last test, met by who they have become.'], ['Return', 'What they bring home.']] },
  { id: 'four', name: 'Kishōtenketsu', note: 'Four parts, no villain needed', beats: [
    ['Ki: introduction', 'People, place, season.'], ['Shō: development', 'We follow and come to know them. Nothing major yet.'], ['Ten: the turn', 'Something seemingly unrelated enters and shifts the picture.'], ['Ketsu: harmony', 'The two halves are seen together.']] },
  { id: 'mystery', name: 'A mystery', note: 'From body to answer', beats: [
    ['The crime', 'What is found, and by whom.'], ['The detective takes it up', 'And why they cannot refuse.'], ['The circle of suspects', 'Each with a reason and an alibi.'], ['The first theory', 'Sensible, and wrong.'], ['A second blow', 'The stakes rise.'], ['The overlooked thing', 'A small fact returns with new meaning.'], ['The trap', 'The detective acts on what they know.'], ['The explanation', 'How and why.']] },
  { id: 'quest', name: 'Game quest line', note: 'For playable stories', beats: [
    ['Hook', 'How players come across it.'], ['Offer', 'Who asks, what they leave out, what they pay.'], ['Investigation', 'Three clues, any one of which is enough.'], ['Complication', 'A rival, a time limit, a moral snag.'], ['Choice', 'At least two ways through, each with a cost.'], ['Confrontation', 'Can be fought, talked, or crept past.'], ['Consequences', 'What changes in the world for each outcome.']] },
];
