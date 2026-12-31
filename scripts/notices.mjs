/** Gathers the licences of everything that goes into the finished program, to travel with it. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const DIR = 'build/licences', ROOTS = ['@tiptap/extension-character-count', '@tiptap/extension-highlight', '@tiptap/extension-image', '@tiptap/extension-mention', '@tiptap/extension-placeholder', '@tiptap/extension-table', '@tiptap/extension-text-align', '@tiptap/pm', '@tiptap/react', '@tiptap/starter-kit', '@tiptap/suggestion', 'd3-force', 'docx', 'fflate', 'immer', 'mammoth', 'marked', 'pdfjs-dist', 'react', 'react-dom', 'turndown', 'zustand'];
const find = (name, from) => { for (let d = from; ; d = path.dirname(d)) { const p = path.join(d, 'node_modules', name); if (existsSync(path.join(p, 'package.json'))) return p; if (d === path.dirname(d)) return null; } };
const seen = new Map(), walk = (name, from) => { const p = find(name, from); if (!p || seen.has(p)) return; const j = JSON.parse(readFileSync(path.join(p, 'package.json'), 'utf8')); seen.set(p, j); for (const d of Object.keys(j.dependencies ?? {})) walk(d, p); };
for (const r of ROOTS) walk(r, process.cwd());
const libs = [...seen].sort((a, b) => a[1].name.localeCompare(b[1].name)), licenceOf = (j) => (typeof j.license === 'string' ? j.license : j.license?.type ?? 'see its package');
const parts = [...seen].sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([p, j]) => { const f = readdirSync(p).find((x) => /^(licen[cs]e|copying)/i.test(x)); return `${j.name} ${j.version} (${typeof j.license === 'string' ? j.license : j.license?.type ?? 'see below'})\n\n${f ? readFileSync(path.join(p, f), 'utf8').trim() : `Licensed under ${j.license}. ${j.homepage ?? ''}`}`; });
mkdirSync(DIR, { recursive: true });
writeFileSync(`${DIR}/libraries.txt`, `Inkhorn is made with these libraries.\n\n${parts.join(`\n\n${'='.repeat(78)}\n\n`)}\n`);
copyFileSync('LICENSE', `${DIR}/inkhorn.txt`);
copyFileSync('src/assets/fonts/OFL.txt', `${DIR}/fonts.txt`);
copyFileSync('src/assets/cuts/SOURCES.md', `${DIR}/pictures.md`);
// THIRD-PARTY-LICENSES.txt, at the top of the repository and in the installed program, lists everything bundled and its licence.
const electron = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8')).version;
const head = readFileSync('scripts/third-party-head.txt', 'utf8').replace(/{electron} */, electron.padEnd(40));
const table = libs.map(([, j]) => `  ${`${j.name} ${j.version}`.padEnd(48)} ${licenceOf(j)}`).join('\n');
const third = `${head.trimEnd()}\n\n${table}\n`;
writeFileSync('THIRD-PARTY-LICENSES.txt', third);
writeFileSync(`${DIR}/THIRD-PARTY-LICENSES.txt`, third);
console.log(`Licences: ${parts.length} libraries.`);
