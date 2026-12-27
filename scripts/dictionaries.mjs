/** Fetches the spelling dictionaries that belong to our version of Electron, so the finished program never has to. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { downloadArtifact } from '@electron/get';
import { unzipSync } from 'fflate';
const KEEP = ['en-US', 'en-GB', 'en-AU', 'en-CA', 'de-DE', 'es-ES', 'fr-FR', 'it-IT', 'nl-NL', 'pl-PL', 'pt-BR', 'sv-SE'], DIR = 'build/dictionaries';
if (existsSync(DIR) && readdirSync(DIR).filter((f) => f.endsWith('.bdic')).length === KEEP.length) process.exit(0);
const { version } = JSON.parse(readFileSync('node_modules/electron/package.json', 'utf8'));
try {
  const zip = unzipSync(readFileSync(await downloadArtifact({ version, artifactName: 'hunspell_dictionaries.zip', isGeneric: true })));
  mkdirSync(DIR, { recursive: true });
  for (const [name, data] of Object.entries(zip)) { const f = name.split('/').pop(); if (f === 'LICENSE' || KEEP.some((k) => new RegExp(`^${k}-\\d.*\\.bdic$`).test(f))) writeFileSync(`${DIR}/${f}`, data); }
  console.log(`Spelling dictionaries: ${readdirSync(DIR).filter((f) => f.endsWith('.bdic')).length} languages.`);
} catch (e) { console.warn(`The spelling dictionaries could not be fetched (${e.message}). Inkhorn will build, but without spell checking.`); if (process.env.CI) process.exit(1); }
