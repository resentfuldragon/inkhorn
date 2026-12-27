/** Invented names. Each "voice" is a handful of sounds; nothing here copies a living language wholesale. */
import type { Tongue } from './types.ts';
export interface Voice { id: string; name: string; on: string[]; vo: string[]; co: string[]; person: string[]; place: string[]; len: [number, number] }
const s = (x: string) => x.split(' ').map((t) => (t === '_' ? '' : t));
export const VOICES: Voice[] = [
  { id: 'moor', name: 'Moor and fen', on: s('b br c cr d f g h k l m n p r s sw t th tr w wh _'), vo: s('a a e e i o o u ea oo'), co: s('_ _ ck d ld ll m n nd r rn rr s st t tch th'), person: s('en er in kin wick ot by am el'), place: s('ham wick ford stow mere ley thorpe fen garth combe holt beck'), len: [1, 1] },
  { id: 'coast', name: 'Warm coast', on: s('b c d f g l m n p qu r s t v z gr tr _'), vo: s('a a e i o u ia io'), co: s('_ _ _ l n r s'), person: s('a o ino etta ero ina aldo ise'), place: s('ona ara essa ento ola acca imo ista'), len: [1, 2] },
  { id: 'north', name: 'Cold north', on: s('b br d f fj g gr h hj j k kn l m n r s sk st sv t th tr v'), vo: s('a a e i o u y ei au'), co: s('_ g k l ld lf m n nd r rd rg rm rn sk ss t'), person: s('ar ir ulf gerd run ald vin a'), place: s('vik fell heim dal ness holm gard skar vatn'), len: [1, 1] },
  { id: 'high', name: 'High and airy', on: s('c d f g h l m n r s t v y th _ _'), vo: s('a e i o u ae ie ui ea'), co: s('_ _ _ l n r th s'), person: s('iel ion wen or eth is ane'), place: s('ion oth iel una ennor alas ere'), len: [2, 3] },
  { id: 'deep', name: 'Under the hill', on: s('b br d dr g gr k kr kh m n r t th thr z zh'), vo: s('a a o o u u i ai'), co: s('_ d g k ld m mm n r rg rk z zd'), person: s('in ur ok da im ra'), place: s('dûm gol um uz karak zan khel'), len: [1, 2] },
  { id: 'dry', name: 'Dry country', on: s('b d f gh h j k kh l m n q r s sh t y z'), vo: s('a a a i i u e aa'), co: s('_ _ b d f l m n r s sh z'), person: s('i ir an ah iya em us'), place: s('abad an iya ar esh a ud'), len: [2, 2] },
  { id: 'isle', name: 'Scattered isles', on: s('h k l m n p r t v w _ _'), vo: s('a a e i o u ai au oa'), co: s('_'), person: s('a i u o e'), place: s('nui loa iki ra to'), len: [2, 3] },
];
const pick = <T,>(a: T[], r: () => number) => a[Math.floor(r() * a.length)];
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const tidy = (x: string) => x.replace(/(.)\1\1+/g, '$1$1').replace(/([aeiou])\1?([aeiou])[aeiou]+/g, '$1$2').replace(/([^aeiouy]{3})[^aeiouy]+/g, '$1').replace(/^(.)\1/, '$1');
export function makeName(v: Voice, what: 'person' | 'place', r: () => number = Math.random): string {
  for (let k = 0; k < 20; k++) {
    let x = '';
    const n = v.len[0] + Math.floor(r() * (v.len[1] - v.len[0] + 1));
    for (let i = 0; i < n; i++) x += pick(v.on, r) + pick(v.vo, r) + (i < n - 1 && r() < .5 ? '' : pick(v.co, r));
    x += pick(v[what], r);
    x = tidy(x);
    if (x.length >= 3 && x.length <= 12) return cap(x);
  }
  return cap(pick(v.on, r) + pick(v.vo, r) + 'r');
}
const list = (x: string) => x.split(/[\s,]+/).filter(Boolean);
/** Words from the author's own language, following the syllable patterns they wrote (C, V, and anything in brackets optional). */
export function makeWord(t: Pick<Tongue, 'consonants' | 'vowels' | 'patterns' | 'endings'>, syl: number, r: () => number = Math.random): string {
  const C = list(t.consonants), V = list(t.vowels), P = list(t.patterns), E = list(t.endings);
  if (!V.length) return '';
  let w = '';
  for (let i = 0; i < syl; i++) {
    const p = (pick(P.length ? P : ['CV'], r)).replace(/\(([^)]*)\)/g, (_m, x: string) => (r() < .5 ? x : ''));
    for (const c of p) w += c === 'C' ? (C.length ? pick(C, r) : '') : c === 'V' ? pick(V, r) : c;
  }
  if (E.length && r() < .5) w += pick(E, r);
  return w.replace(/(.)\1\1+/g, '$1$1');
}
const ADJ = s('Black White Red Gilded Drowned Crooked Lame Blind Laughing Hanged Silver Last Honest Weary Salted Green Three-legged Sleeping Broken Patient');
const NOUN = s('Hart Kettle Heron Miller Anchor Moon Badger Crown Lantern Eel Bell Saint Boar Plough Candle Fiddler Gander Key Oar Widow');
export const tavern = (r: () => number = Math.random) => (r() < .7 ? `The ${pick(ADJ, r)} ${pick(NOUN, r)}` : `The ${pick(NOUN, r)} and ${pick(NOUN, r)}`);
export const seaName = (v: Voice, r: () => number) => pick([() => `The ${pick(s('Grey Quiet Amber Cold Shallow Long Glass Bitter Inner Outer'), r)} Sea`, () => `Sea of ${makeName(v, 'person', r)}`, () => `The ${makeName(v, 'place', r)} Deep`, () => `Gulf of ${makeName(v, 'place', r)}`], r)();
