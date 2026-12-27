import type { OracleTable } from './types.ts';
export interface Roll { total: number; show: string }
/** Reads 2d6+3, d20, 4d6kh3, 2d20kl1-1, d%. Returns null when it can't be read. */
export function rollDice(text: string, r: () => number = Math.random): Roll | null {
  const s = text.toLowerCase().replace(/\s+/g, '').replace(/−/g, '-'); if (!s) return null;
  const parts = s.match(/[+-]?[^+-]+/g); if (!parts || parts.join('') !== s) return null;
  let total = 0; const show: string[] = [];
  for (const p of parts) {
    const m = /^([+-]?)(?:(\d*)d(\d+|%)(?:(kh|kl)(\d+))?|(\d+))$/.exec(p); if (!m) return null;
    const sign = m[1] === '-' ? -1 : 1, lead = show.length || sign < 0 ? (sign < 0 ? '− ' : '+ ') : '';
    if (m[6]) { total += sign * Number(m[6]); show.push(lead + m[6]); continue; }
    const n = m[2] ? Number(m[2]) : 1, f = m[3] === '%' ? 100 : Number(m[3]); if (!n || !f || n > 200 || f > 100000) return null;
    const d = Array.from({ length: n }, () => 1 + Math.floor(r() * f)); let kept = d;
    if (m[4]) kept = [...d].sort((a, b) => (m[4] === 'kh' ? b - a : a - b)).slice(0, Number(m[5]));
    total += sign * kept.reduce((a, b) => a + b, 0); show.push(`${lead}[${d.join(', ')}]${m[4] ? ` keep ${kept.join(', ')}` : ''}`);
  }
  return { total, show: show.join(' ') };
}
/** Tables are written one result to a line; "3x Rain" is three times as likely. */
export const readRows = (t: string): OracleTable['rows'] => t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\d{1,3})\s*[x×]\s+(.+)$/i.exec(l); return m ? { w: Math.max(1, Number(m[1])), text: m[2] } : { w: 1, text: l }; });
export const writeRows = (t: OracleTable) => t.rows.map((r) => (r.w > 1 ? `${r.w}x ${r.text}` : r.text)).join('\n');
/** Rolls on a table. [Another table] inside a result rolls there too, and {2d6} rolls dice. */
export function rollTable(t: OracleTable, all: OracleTable[], r: () => number = Math.random, depth = 0): string {
  const sum = t.rows.reduce((a, x) => a + x.w, 0); if (!sum) return '';
  let k = r() * sum, pick = t.rows[t.rows.length - 1]; for (const x of t.rows) { k -= x.w; if (k < 0) { pick = x; break; } }
  return pick.text.replace(/\{([^}]+)\}/g, (m, d: string) => String(rollDice(d, r)?.total ?? m)).replace(/\[([^\]]+)\]/g, (m, n: string) => { const o = all.find((x) => x.name.toLowerCase() === n.toLowerCase().trim()); return o && depth < 5 ? rollTable(o, all, r, depth + 1) : m; });
}
export const STARTERS: [string, string][] = [
  ['Weather', '3x Fair, with a little cloud\n2x Grey and still\n2x Rain by afternoon\nFog until noon\nA hard wind out of the north\nThunder, but no rain\nHeat that makes the dogs lie down\nFirst frost, or the last one'],
  ['On the road', '2x Nobody, for {2d6} miles\nA carter with a broken wheel and something under the canvas\nPilgrims, singing badly\nA toll that was not here last year\nTwo riders asking after someone who sounds like you\nA dead horse, still saddled\nA child selling directions\nThe bridge is out. [Weather]'],
  ['Rumours at the inn', 'The miller’s flour has been coming up grey\nThey are paying silver for old maps, no questions\nSomeone has been lighting the beacon that has no keeper\nThe bishop has not been seen since the thaw\nIt was not wolves\nThere is a wedding, and nobody will say whose\nTaxes doubled again, and the collector is staying upstairs\n2x Nothing worth repeating'],
  ['What they carry', 'A letter, unopened, addressed to somebody else\nHalf a coin on a string\nA key too large for any door here\nThree teeth, not theirs\nA good knife and a bad map\nSeeds, wrapped in a page torn from a prayer book\nA list of names with the first two crossed out'],
  ['What is wrong here', 'The well was moved, and nobody remembers doing it\nEvery clock stopped, on purpose\nThe dogs won’t cross the green\nThey bury their dead facing the wrong way\nThere is one chair too many at every table\nThe children all know the same song, and none of the adults do'],
];
