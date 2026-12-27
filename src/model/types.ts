/** Everything a world is made of. Each top-level key of `World` is saved as its own JSON file. */
export type Id = string;

/** A date in the world's own calendar. Month and day count from 1 and may be left out when unknown. */
export interface WDate { y: number; m?: number; d?: number; circa?: boolean }

export type FieldType = 'text' | 'long' | 'number' | 'meter' | 'date' | 'select' | 'check' | 'ref' | 'refs';
export interface FieldDef { id: string; label: string; type: FieldType; options?: string[]; kind?: Id; hint?: string }

/** A category of codex entry: characters, places, or anything the author invents. */
export interface Kind {
  id: Id; name: string; plural: string; heading: string; order: number; builtin?: boolean; hidden?: boolean;
  fields: FieldDef[]; groupBy?: string; prompts?: string[];
}
export type FieldValue = string | number | boolean | string[] | WDate | null | undefined;

export interface Entry {
  id: Id; kind: Id; name: string; aliases: string[]; epithet: string; tags: string[];
  image?: Id; gallery: Id[]; fields: Record<string, FieldValue>; body: string; secret: string;
  created: number; updated: number; stats?: Stats;
}

/** What one line of a stat sheet holds. Anything that can be a number can also be put in words. */
export type StatType = 'number' | 'words' | 'degree' | 'pool' | 'worked' | 'tick' | 'list' | 'heading';
/** "From 18 upwards: strong enough to demolish walls." For a ladder of degrees, `at` is the rung. */
export interface StatStep { at: number; say: string }
export interface StatDef {
  id: Id; name: string; type: StatType;
  short?: string;     // what sums call it, such as STR
  from?: number;      // what it is until someone says otherwise
  dots?: number;      // drawn as this many dots
  steps?: StatStep[]; // words that go with the numbers, or the rungs of a ladder
  sum?: string;       // how it is worked out, or how a pool's size is
  roll?: string;      // what to roll for it
}
export interface StatSheet { id: Id; name: string; order: number; stats: StatDef[] }
export interface StatPool { now?: number; full?: number }
/** One thing on a list: a skill, a spell, a sword. `much` may be a number, dice, or words. */
export interface StatRow { id: Id; name: string; much: string; note: string }
export type StatValue = number | string | boolean | StatPool | StatRow[];
/** An entry's own copy of a sheet: a value for each line, and whatever more there is to say about it. */
export interface Stats { sheet: Id; v: Record<Id, StatValue>; more?: Record<Id, string> }

export type Tone = 'kin' | 'love' | 'ally' | 'foe' | 'bond' | 'other';
/** Reads "a is <label> b"; `back` is how it reads from the other side. */
export interface Relation { id: Id; a: Id; b: Id; label: string; back: string; tone: Tone; note: string; secret?: boolean }

export interface Calendar {
  name: string;
  months: { name: string; days: number }[];
  weekdays: string[];
  firstWeekday: number;
  eras: { id: Id; name: string; abbr: string; start: number }[];
  leap: { every: number; month: number } | null;
  moons: { name: string; period: number; offset: number; color: string }[];
  seasons: { name: string; m: number; d: number }[];
  now?: WDate;
}
export interface Lane { id: Id; name: string; color: string; order: number }

export interface Book { id: Id; title: string; subtitle: string; author: string; order: number; goal: number; deadline?: string; dedication: string; epigraph: string }
export type NodeKind = 'part' | 'chapter' | 'scene';
export type Status = 'idea' | 'draft' | 'revised' | 'done';
export interface MNode {
  id: Id; book: Id; parent: Id | null; kind: NodeKind; title: string; order: number;
  body: string; words: number; synopsis: string; notes: string; status: Status;
  pov?: Id; place?: Id; when?: WDate; skip?: boolean; updated: number;
}
export interface Snapshot { id: Id; node: Id; at: number; name: string; body: string; words: number }
export interface Thread { id: Id; book: Id; name: string; color: string; order: number }
export interface Card { id: Id; book: Id; thread: Id; node: Id; text: string; order: number }

export type StampKind = 'mountain' | 'peak' | 'volcano' | 'hill' | 'oak' | 'pine' | 'palm' | 'marsh' | 'dune' | 'rock'
  | 'village' | 'town' | 'city' | 'castle' | 'tower' | 'port' | 'temple' | 'ruin' | 'camp' | 'mine' | 'bridge' | 'stones' | 'ship' | 'serpent' | 'whale';
/** Years between which something on a map stood. Left out: always. */
export interface Dated { from?: number; until?: number }
export interface Stamp extends Dated { id: Id; k: StampKind; x: number; y: number; s: number; seed: number }
export type PathKind = 'river' | 'road' | 'track' | 'border' | 'wall' | 'sealane';
export interface MapPath extends Dated { id: Id; k: PathKind; pts: number[]; w: number; color?: string }
export interface MapLabel extends Dated { id: Id; text: string; x: number; y: number; size: number; font: 'fell' | 'italic' | 'caps' | 'black'; color: string; arc: number; rot: number; track: number }
export interface MapPin extends Dated { id: Id; x: number; y: number; name: string; note: string; entry?: Id; map?: Id; color: string; secret?: boolean }
export interface MapRegion extends Dated { id: Id; name: string; pts: number[]; color: string; entry?: Id }
export interface MapRoute extends Dated { id: Id; name: string; pts: number[]; color: string }
export interface MapDoc {
  id: Id; name: string; note: string; w: number; h: number; order: number;
  base?: Id;                       // an imported picture used as the map
  land?: string; terrain?: string; // run-length encoded rasters, see map/raster.ts
  sea: string; ground: string;
  stamps: Stamp[]; paths: MapPath[]; labels: MapLabel[];
  pins: MapPin[]; regions: MapRegion[]; routes: MapRoute[];
  scale: { px: number; units: number; unit: string; perDay: number };
  compass: { x: number; y: number; s: number } | null;
  scalebar: { x: number; y: number } | null;
  title: { x: number; y: number; text: string; sub: string } | null;
  frame: boolean; ripples: boolean; rhumb: boolean;
  grid?: { k: 'square' | 'hex'; s: number } | null;
  updated: number;
}

export interface SketchLayer { id: Id; name: string; media?: Id; visible: boolean; opacity: number; blend: 'normal' | 'multiply' }
export interface Sketch { id: Id; name: string; w: number; h: number; paper: string; layers: SketchLayer[]; flat?: Id; order: number; updated: number }

export interface Media { id: Id; file: string; name: string; caption: string; credit: string; w: number; h: number; tags: string[]; added: number; source: 'import' | 'sketch' | 'map'; hidden?: boolean }

export interface Web { id: Id; name: string; order: number; nodes: Record<Id, { x: number; y: number }>; mute: Tone[] }

export interface BoardItem { id: Id; k: 'note' | 'text' | 'image' | 'entry' | 'frame'; x: number; y: number; w: number; h: number; text: string; color: string; ref?: Id; tilt: number }
export interface BoardLink { id: Id; a: Id; b: Id; label: string; color: string }
export interface Board { id: Id; name: string; order: number; items: BoardItem[]; links: BoardLink[] }

export interface Note { id: Id; title: string; body: string; tags: string[]; pinned: boolean; created: number; updated: number }
export interface Word { id: Id; word: string; sound: string; part: string; meaning: string; note: string }
export interface Tongue { id: Id; name: string; about: string; order: number; consonants: string; vowels: string; patterns: string; endings: string; words: Word[] }
export interface OracleTable { id: Id; name: string; order: number; rows: { w: number; text: string }[] }

export interface Ribbon { id: Id; route: Route; label: string; color: string }
export type Binding = 'oxblood' | 'forest' | 'midnight' | 'umber' | 'plum' | 'slate' | 'ochre';
export interface Meta {
  id: Id; title: string; subtitle: string; author: string; about: string; binding: Binding; endpaper: 'red' | 'blue'; border?: 'strapwork' | 'knotwork' | 'whitevine';
  created: number; updated: number; dailyGoal: number; ribbons: Ribbon[]; format: number; letStand?: string[];
}

/** A conversation or a chain of choices, for games and gamebooks. */
export interface TaleVar { id: Id; name: string; k: 'flag' | 'count'; v: number }
export interface TaleIf { v: Id; op: 'is' | 'not' | 'min' | 'max'; n: number }
export interface TaleSet { v: Id; op: 'set' | 'add'; n: number }
export interface TaleChoice { id: Id; text: string; to?: Id; if?: TaleIf[]; set?: TaleSet[] }
export interface TaleNode { id: Id; x: number; y: number; who?: Id; title: string; text: string; set?: TaleSet[]; choices: TaleChoice[] }
export interface Tale { id: Id; name: string; note: string; order: number; start?: Id; vars: TaleVar[]; nodes: Dict<TaleNode>; updated: number }

export type Dict<T> = Record<Id, T>;
export interface World {
  meta: Meta; kinds: Dict<Kind>; entries: Dict<Entry>; relations: Dict<Relation>;
  calendar: Calendar; lanes: Dict<Lane>;
  books: Dict<Book>; nodes: Dict<MNode>; snapshots: Dict<Snapshot>; threads: Dict<Thread>; cards: Dict<Card>;
  maps: Dict<MapDoc>; sketches: Dict<Sketch>; media: Dict<Media>;
  webs: Dict<Web>; boards: Dict<Board>; notes: Dict<Note>; tongues: Dict<Tongue>; tables: Dict<OracleTable>; tales: Dict<Tale>; sheets: Dict<StatSheet>;
  log: Record<string, number>;
}
export const WORLD_KEYS = ['meta', 'kinds', 'entries', 'relations', 'calendar', 'lanes', 'books', 'nodes', 'snapshots', 'threads', 'cards',
  'maps', 'sketches', 'media', 'webs', 'boards', 'notes', 'tongues', 'tables', 'tales', 'sheets', 'log'] as const satisfies readonly (keyof World)[];
export type WorldKey = (typeof WORLD_KEYS)[number];

export type Route =
  | { v: 'home' } | { v: 'kind'; id: Id } | { v: 'entry'; id: Id }
  | { v: 'timeline'; mode?: 'chart' | 'annals' } | { v: 'calendar' }
  | { v: 'maps' } | { v: 'map'; id: Id } | { v: 'webs'; id?: Id } | { v: 'family'; id?: Id } | { v: 'boards'; id?: Id }
  | { v: 'write'; id?: Id; book?: Id } | { v: 'plot'; book?: Id } | { v: 'concordance' } | { v: 'errata' } | { v: 'tales'; id?: Id } | { v: 'sheets'; id?: Id }
  | { v: 'plates' } | { v: 'sketch'; id?: Id } | { v: 'notes'; id?: Id } | { v: 'tongues'; id?: Id } | { v: 'oracle' } | { v: 'ledger' }
  | { v: 'press' } | { v: 'settings' };
