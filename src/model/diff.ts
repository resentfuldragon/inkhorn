/** What changed between two versions of a passage, word by word. */
export interface Bit { k: 'same' | 'gone' | 'new'; s: string }
function lcs<T>(a: T[], b: T[]): ['same' | 'gone' | 'new', T][] {
  const n = a.length, m = b.length, W = m + 1, t = new Uint32Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * W + j] = a[i] === b[j] ? t[(i + 1) * W + j + 1] + 1 : Math.max(t[(i + 1) * W + j], t[i * W + j + 1]);
  const out: ['same' | 'gone' | 'new', T][] = [];
  let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { out.push(['same', a[i]]); i++; j++; } else if (t[(i + 1) * W + j] >= t[i * W + j + 1]) out.push(['gone', a[i++]]); else out.push(['new', b[j++]]); }
  while (i < n) out.push(['gone', a[i++]]);
  while (j < m) out.push(['new', b[j++]]);
  return out;
}
/** Paragraphs are matched first, then the words inside those that changed. */
export function diff(from: string, to: string): Bit[][] {
  const rows = lcs(from.split('\n').filter(Boolean), to.split('\n').filter(Boolean)), out: Bit[][] = [];
  for (let i = 0; i < rows.length;) {
    if (rows[i][0] === 'same') { out.push([{ k: 'same', s: rows[i++][1] }]); continue; }
    const gone: string[] = [], add: string[] = [];
    while (i < rows.length && rows[i][0] !== 'same') { (rows[i][0] === 'gone' ? gone : add).push(rows[i][1]); i++; }
    for (let k = 0; k < Math.max(gone.length, add.length); k++) {
      const a = gone[k]?.split(/(?<=\s)/) ?? [], b = add[k]?.split(/(?<=\s)/) ?? [];
      const bits: Bit[] = [], put = (x: Bit) => { const l = bits[bits.length - 1]; if (l?.k === x.k) l.s += x.s; else bits.push(x); };
      if (a.length * b.length > 4e6) { if (gone[k]) put({ k: 'gone', s: gone[k] }); if (add[k]) put({ k: 'new', s: add[k] }); } else for (const [q, s] of lcs(a, b)) put({ k: q, s });
      out.push(bits);
    }
  }
  return out;
}
