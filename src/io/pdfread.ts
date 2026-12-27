import type { Block, Run } from './blocks.ts';
/** One run of letters as the page places it. */
export interface Glyphs { s: string; x: number; y: number; w: number; size: number; i: boolean; b: boolean }
interface Line { runs: Run[]; text: string; x: number; r: number; y: number; size: number; bold: boolean; page: number }

/** Gathers letters into lines, keeping the order the file draws them in so that columns stay apart. */
export function toLines(items: Glyphs[], page: number): Line[] {
  const out: Line[] = []; let cur: Glyphs[] = [];
  const done = () => {
    if (!cur.some((g) => g.s.trim())) { cur = []; return; }
    const runs: Run[] = []; let end = NaN, n = 0, size = 0, bold = 0;
    for (const g of cur) {
      const gap = g.x - end, t = !Number.isNaN(end) && gap > g.size * .16 && !/\s$/.test(runs[runs.length - 1]?.t ?? ' ') && !/^\s/.test(g.s) ? ` ${g.s}` : g.s, l = runs[runs.length - 1], k = g.s.trim().length;
      if (l && !!l.i === g.i && !!l.b === g.b) l.t += t; else runs.push({ t, ...(g.i ? { i: true } : {}), ...(g.b ? { b: true } : {}) });
      end = g.x + g.w; n += k; size += g.size * k; bold += g.b ? k : 0;
    }
    const ink = cur.filter((g) => g.s.trim());
    out.push({ runs, text: runs.map((r) => r.t).join('').replace(/\s+/g, ' ').trim(), x: Math.min(...ink.map((g) => g.x)), r: Math.max(...ink.map((g) => g.x + g.w)), y: ink[0].y, size: Math.round((size / Math.max(1, n)) * 4) / 4, bold: bold > n * .8, page }); cur = [];
  };
  for (const g of items) { const p = cur[cur.length - 1]; if (p && (Math.abs(g.y - p.y) > Math.max(g.size, p.size) * .55 || g.x < p.x - g.size * 2)) done(); if (g.s) cur.push(g); }
  done();
  // a large initial may be drawn before anything else on the page: give it back to the line it opens, and close up the lines beside it
  for (const cap of out.filter((l) => /^[“"‘']?\p{Lu}$/u.test(l.text))) {
    const beside = out.filter((l) => l !== cap && cap.size > l.size * 1.7 && l.y > cap.y - l.size * .5 && l.y < cap.y + cap.size && l.x > cap.r - 3).sort((a, b) => b.y - a.y), l = beside[0];
    if (!l || l.x > cap.r + cap.size * .6 || !/^[\p{Ll}\p{Lu}’'\s]/u.test(l.text)) continue;
    const by = l.x - cap.x, spaced = /^\s/.test(l.runs[0].t) || l.x - cap.r > l.size * .9;
    for (const b of beside) b.x -= by;
    l.runs[0].t = cap.text + (spaced && !/^\p{Ll}/u.test(l.text) ? ' ' : '') + l.runs[0].t.trimStart(); l.text = l.runs.map((r) => r.t).join('').replace(/\s+/g, ' ').trim(); out.splice(out.indexOf(cap), 1);
  }
  return out;
}
const mode = (v: [number, number][]) => { const m = new Map<number, number>(); for (const [k, n] of v) m.set(k, (m.get(k) ?? 0) + n); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0; };
const ORN = /^[\s*#~•·⁂❦❧☙—–_-]{1,12}$/, HAS = /[*#~⁂❦❧☙•·]|[—–_-]{3}/;
/** Rebuilds paragraphs and headings from the lines of a PDF, which keeps neither. */
export function rebuild(pages: { lines: Line[]; h: number }[]): Block[] {
  const bare = (s: string) => s.replace(/\d+|\b[ivxlc]+\b/gi, '#').toLowerCase().trim(), seen = new Map<string, number>();
  const edge = (p: { lines: Line[]; h: number }, l: Line) => { const i = p.lines.indexOf(l), near = i < 2 || i >= p.lines.length - 2; return near && (l.y > p.h * .885 || l.y < p.h * .115); };
  for (const p of pages) for (const l of p.lines) if (edge(p, l)) seen.set(bare(l.text), (seen.get(bare(l.text)) ?? 0) + 1);
  const kept = pages.map((p) => ({ ...p, lines: p.lines.filter((l) => !(edge(p, l) && (/^[-–—\s]*(\d+|[ivxlc]+)[-–—\s]*$/i.test(l.text) || (pages.length > 2 && (seen.get(bare(l.text)) ?? 0) >= Math.min(3, Math.ceil(pages.length / 4)))))) }));
  const all = kept.flatMap((p) => p.lines);
  if (!all.length) return [];
  const body = mode(all.map((l) => [Math.round(l.size * 2) / 2, l.text.length])), bigs = [...new Set(all.filter((l) => l.size > body * 1.14 && l.text.length > 1).map((l) => Math.round(l.size)))].sort((a, b) => b - a);
  const allBold = all.filter((l) => l.bold).length > all.length * .5, wordsIn = new Set(all.flatMap((l) => l.text.toLowerCase().match(/[\p{L}]+-[\p{L}]+/gu) ?? []));
  const out: Block[] = []; let cur: { runs: Run[]; last: Line; head: number; centre: boolean } | null = null;
  const flush = () => { if (!cur) return; const runs = cur.runs.map((r) => ({ ...r, t: r.t.replace(/\u00ad/g, '').replace(/[ \t]+/g, ' ') })).filter((r) => r.t); if (runs[0]) runs[0].t = runs[0].t.trimStart(); const e = runs[runs.length - 1]; if (e) e.t = e.t.trimEnd(); const t = runs.map((r) => r.t).join(''); if (t.trim()) { if (cur.head) out.push({ k: 'h', level: cur.head, runs: runs.map(({ b: _b, ...r }) => r) }); else out.push({ k: 'p', runs, ...(cur.centre ? { align: 'center' as const } : {}) }); } cur = null; };
  // a page with only a line or two on it can't show where its margins are, so it borrows them from one that can
  const sides = kept.map((p) => { const m = p.lines.filter((l) => Math.abs(l.size - body) < 1); return m.length > 4 ? { left: mode(m.map((l) => [Math.round(l.x), l.text.length])), right: Math.max(...m.map((l) => l.r)) } : null; });
  const near = (i: number) => sides[i] ?? sides.find((q, n) => q && n > i && (n - i) % 2 === 0) ?? sides.findLast((q, n) => q && n < i && (i - n) % 2 === 0) ?? sides.find((q) => q);
  // how far first lines are set in: an indented line can fall in the middle of the page by chance, and isn't centred for that
  const set = new Map<number, number>();
  kept.forEach((p, i) => { const o = near(i); if (o) for (const l of p.lines) { const d = Math.round(l.x - o.left); if (d > body * .7 && d < body * 5) set.set(d, (set.get(d) ?? 0) + 1); } });
  const usual = [...set].filter(([, n]) => n > 2).sort((q, r) => r[1] - q[1])[0]?.[0] ?? -1;
  for (const [pn, p] of kept.entries()) {
    const main = p.lines.filter((l) => Math.abs(l.size - body) < 1), own = near(pn), left = own?.left ?? mode(main.map((l) => [Math.round(l.x), l.text.length])), right = own?.right ?? Math.max(...main.map((l) => l.r), 0), gaps = main.slice(1).map((l, i) => main[i].y - l.y).filter((g) => g > 0 && g < body * 4), lead = mode(gaps.map((g) => [Math.round(g * 2) / 2, 1])) || body * 1.3;
    for (const l of p.lines) {
      // a row of ornaments is a scene break wherever it was set
      if (ORN.test(l.text) && HAS.test(l.text)) { flush(); out.push({ k: 'hr' }); continue; }
      const big = bigs.findIndex((b) => Math.round(l.size) >= b), solo = l.bold && !allBold && l.text.length < 90 && !/[,;]$/.test(l.text), head = l.size > body * 1.14 ? Math.min(3, big + 1) : solo ? Math.min(3, bigs.length + 1) : 0;
      const mid = Math.abs(l.x - left - usual) > 1.5 && Math.abs((l.x + l.r) / 2 - (left + right) / 2) < body && l.x > left + body * 2.4 && l.r < right - body * 2.4;
      const c = cur as { runs: Run[]; last: Line; head: number; centre: boolean } | null, prev = c?.last, same = prev?.page === l.page, indent = l.x > left + body * .7 && l.x < left + body * 5;
      const fresh = !c || !prev || c.head !== head || (head ? !same || prev.y - l.y > l.size * 2 : c.centre !== mid || (mid && c.centre) || (same && (prev.y - l.y > lead * 1.45 || prev.y < l.y - body * 2 && indent)) || (indent && prev.x <= left + body * .7) || (indent && !mid && Math.abs(prev.x - l.x) < 1 && /[.!?”"’:]$/.test(prev.text)) || (prev.r < right - (right - left) * .14 && /[.!?”"’:…]\W*$/.test(prev.text) && !indent));
      if (fresh) { flush(); cur = { runs: l.runs.map((r) => ({ ...r })), last: l, head, centre: mid && !head }; continue; }
      const e = c!.runs[c!.runs.length - 1], next = l.runs.map((r) => ({ ...r })), m = /([\p{L}]+)[-\u00ad\u2010]$/u.exec(e.t.trimEnd()), n = /^\s*([\p{L}]+)/u.exec(next[0]?.t ?? '');
      if (m && n && /^\p{Ll}/u.test(n[1])) { e.t = e.t.trimEnd(); if (!wordsIn.has(`${m[1]}-${n[1]}`.toLowerCase())) e.t = e.t.slice(0, -1); if (next[0]) next[0].t = next[0].t.trimStart(); } else if (!/\s$/.test(e.t)) e.t += /[—–]$/.test(e.t) ? '' : ' ';
      for (const r of next) { const z = c!.runs[c!.runs.length - 1]; if (!!z.i === !!r.i && !!z.b === !!r.b) z.t += r.t; else c!.runs.push(r); }
      c!.last = l;
    }
  }
  flush();
  return out;
}
type Lib = typeof import('pdfjs-dist');
export async function readPdf(data: Uint8Array, lib: Lib): Promise<{ blocks: Block[]; title: string; pages: number }> {
  let doc;
  try { doc = await lib.getDocument({ data: data.slice(), useSystemFonts: true }).promise; } catch (e) { throw new Error((e as Error).name === 'PasswordException' ? 'This PDF is locked with a password. Save a copy without one and try again.' : 'This PDF could not be read. It may be damaged.'); }
  const pages: { lines: Line[]; h: number }[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }), tc = await p.getTextContent(), names = new Map<string, string>();
    try { await p.getOperatorList(); for (const f of Object.keys(tc.styles)) if (p.commonObjs.has(f)) names.set(f, String((p.commonObjs.get(f) as { name?: string }).name ?? '')); } catch { /* italics are lost, the words are not */ }
    const items: Glyphs[] = [];
    for (const it of tc.items) if ('str' in it) { const f = names.get(it.fontName) ?? '', t = it.transform as number[], size = Math.hypot(t[2], t[3]) || it.height; if (Math.abs(t[1]) > Math.abs(t[0])) continue; items.push({ s: it.str, x: t[4], y: t[5], w: it.width, size, i: /ital|obli|slant/i.test(f), b: /bold|black|heavy|demi/i.test(f) }); }
    pages.push({ lines: toLines(items, n), h: v.height });
    p.cleanup();
  }
  const blocks = rebuild(pages), meta = await doc.getMetadata().catch(() => null), title = String((meta?.info as { Title?: string } | undefined)?.Title ?? '').trim(), count = doc.numPages;
  await doc.loadingTask.destroy();
  if (!blocks.length) throw new Error('There is no text in this PDF, only pictures of pages. It would need to go through text recognition (OCR) first.');
  return { blocks, title, pages: count };
}
