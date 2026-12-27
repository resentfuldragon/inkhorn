import { Extension, InputRule } from '@tiptap/core';
import { useApp } from '../store/app.ts';

export type Quotes = 'curly' | 'german' | 'french' | 'swedish' | 'plain';
export const QUOTES: [Quotes, string][] = [['curly', '“English” and ‘so’'], ['german', '„Deutsch“ und ‚so‘'], ['french', '« français » et “ainsi”'], ['swedish', '”svenska” och ’så’'], ['plain', '"as typed"']];
const MARKS: Record<Exclude<Quotes, 'plain'>, [string, string, string, string]> = { curly: ['“', '”', '‘', '’'], german: ['„', '“', '‚', '‘'], french: ['«\u202f', '\u202f»', '“', '”'], swedish: ['”', '”', '’', '’'] };
/** Whether a quotation mark typed after this text opens or closes. */
export const opening = (before: string) => !before || /[\s([{\u2014\u2013/“‘„‚«"]$/.test(before);
/** What a typed mark should become. An apostrophe inside or before a word ('tis, '90s can't be told apart from a quotation) is always ’. */
export function curl(mark: '"' | "'", before: string, q: Exclude<Quotes, 'plain'>): string {
  const [a, z, b, y] = MARKS[q], open = opening(before);
  if (mark === '"') return open ? a : z;
  if (/[\p{L}\p{N}]$/u.test(before)) return q === 'german' && /(^|[\s([„])‚[^‘]*$/.test(before) && !/\p{L}$/u.test(before) ? y : '’';
  return open ? b : y === '‘' && /[.,!?…]$/.test(before) ? y : y;
}
/** Sets quotation marks, dashes and ellipses as one types. Backspace straight afterwards puts back what was typed. */
export const Typing = Extension.create({
  name: 'typing',
  addInputRules() {
    const on = () => useApp.getState().settings.quotes, rule = (find: RegExp, make: (m: RegExpMatchArray & { index: number }) => string | null) => new InputRule({ find, handler: ({ state, range, match }) => {
      if (on() === 'plain' || state.selection.$from.marks().some((m) => m.type.name === 'code')) return null;
      const s = make(match as never); if (s == null) return null;
      state.tr.insertText(s, range.from, range.to);
    } });
    return [
      rule(/(?:^|[\s\S])["']$/, (m) => { const t = m[0], mark = t.slice(-1) as '"', before = m.input!.slice(0, m.index + t.length - 1), q = on(); return q === 'plain' ? null : t.slice(0, -1) + curl(mark, before, q); }),
      rule(/(?<=[^\s-]|^|\s)--$/, () => '—'), rule(/—-$/, () => '–'), rule(/(?<!\.)\.\.\.$/, () => '…'),
    ];
  },
});
