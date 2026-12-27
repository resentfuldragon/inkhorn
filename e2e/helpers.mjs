import { _electron } from 'playwright-core';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), name = path.basename(process.argv[1]).replace('.spec.mjs', '');
export const dir = fs.mkdtempSync(path.join(os.tmpdir(), `inkhorn-${name}-`)), out = path.join(dir, 'out'), shots = process.env.E2E_SHOTS;
fs.mkdirSync(out);
let bad = 0;
export const check = (what, ok, more = '') => { console.log(`  ${ok ? '✓' : '✗'} ${what}${ok || more === '' ? '' : `\n      ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); if (!ok) bad++; return ok; };
let live = null;
/** Opens the app. File dialogs answer at once: saves go to `out`, and opening gives whatever `give()` was last told. */
export async function start() {
  // INKHORN_EXE tests a packaged build instead of the one in dist
  const exe = process.env.INKHORN_EXE && path.resolve(process.env.INKHORN_EXE), app = await _electron.launch({ executablePath: exe ?? createRequire(import.meta.url)('electron'), args: [...(process.env.E2E_SCALE ? [`--force-device-scale-factor=${process.env.E2E_SCALE}`] : []), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-gpu'] : []), ...(process.env.E2E_SCALE ? [`--force-device-scale-factor=${process.env.E2E_SCALE}`] : []), `--user-data-dir=${path.join(dir, 'data')}`, ...(exe ? [] : [root])], env: { ...process.env, INKHORN_LIBRARY: path.join(dir, 'library'), HOME: dir } }), p = await app.firstWindow();
  live = { app, p }; p.setDefaultTimeout(7000);
  p.on('console', (m) => { if (m.type() === 'error') check(`no error on the console`, false, m.text().slice(0, 400)); }); p.on('pageerror', (e) => check('no error in the page', false, String(e.stack).slice(0, 600)));
  await app.evaluate(({ BrowserWindow, dialog }, out) => { BrowserWindow.getAllWindows()[0].setContentSize(1400, 900); dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${out}/${o.defaultPath}` }); dialog.showOpenDialog = async (_w, o) => ({ canceled: false, filePaths: o.properties.includes('openDirectory') ? [out] : globalThis.given }); }, out);
  await p.waitForSelector('#root > *');
  const turn = async (to) => { await p.locator('.toc').getByRole('button', { name: to, exact: false }).first().click(); await p.waitForTimeout(250); };
  return { app, p, turn, wait: (n) => p.waitForTimeout(n), give: (...f) => app.evaluate((_e, f) => { globalThis.given = f; }, f), shot: async (n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.screenshot({ path: path.join(shots, `${name}-${n}.png`) }); } }, saved: async () => { await p.waitForTimeout(150); await p.waitForFunction(() => document.querySelector('.saved')?.textContent === 'saved', null, { timeout: 8000 }); } };
}
export async function begin(p, title = 'Test World') { await p.getByRole('button', { name: /Begin a world|New world/ }).first().click(); await p.getByLabel('Its name').fill(title); await p.getByRole('button', { name: 'Begin', exact: true }).click(); await p.waitForSelector('.toc'); await p.waitForTimeout(300); }
export async function example(p) { await p.getByRole('button', { name: /finished example/i }).click(); await p.waitForSelector('.toc', { timeout: 30000 }); await p.waitForTimeout(400); }
export const quit = async (app) => { live = null; await app.close(); };
/** The world as it is on disk. */
export function disk(slug) { const lib = path.join(dir, 'library'), d = path.join(lib, slug ?? fs.readdirSync(lib)[0]); return new Proxy({}, { get: (_t, k) => JSON.parse(fs.readFileSync(path.join(d, `${String(k)}.json`), 'utf8')) }); }
export const vals = Object.values;
export async function run(fn) {
  try { await fn(); } catch (e) { check('ran to the end', false, String(e.stack ?? e).slice(0, 900)); if (live && shots) await live.p.screenshot({ path: path.join(shots, `${name}-failed.png`) }).catch(() => {}); }
  if (live) await live.app.close().catch(() => {});
  if (!bad) fs.rmSync(dir, { recursive: true, force: true }); else console.log(`  left for looking at: ${dir}`);
  process.exit(bad ? 1 : 0);
}
