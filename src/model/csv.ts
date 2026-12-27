/** Reads CSV or TSV as spreadsheets write it: quoted cells, doubled quotes, line breaks inside quotes. */
export function readCsv(s: string): string[][] {
  s = s.replace(/^\ufeff/, '');
  const head = s.slice(0, s.indexOf('\n') < 0 ? undefined : s.indexOf('\n')), sep = (['\t', ';', ','] as const).map((c) => [c, head.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
/** Cells that a spreadsheet would run as a formula are defused with a leading apostrophe. */
export const writeCsv = (rows: (string | number)[][]) => '\ufeff' + rows.map((r) => r.map((c) => { let t = String(c); if (typeof c === 'string' && /^[=+@\t]|^-[^\s\d-]/.test(t)) t = `'${t}`; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n') + '\r\n';
