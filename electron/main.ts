import { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell, screen, type MenuItemConstructorOptions } from 'electron';
import { copyFileSync, existsSync, mkdirSync, promises as fs, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { Library, writeSafe } from './library.ts';

const DEV = process.env.INKHORN_DEV_URL;
const DIST = path.join(__dirname, '../dist');
const ORIGIN = 'app://inkhorn';

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
// Chromium has errands of its own (updating components, fetching dictionaries). None are wanted here.
for (const f of ['disable-component-update', 'disable-background-networking', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(f);
const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();

let win: BrowserWindow | null = null;
let lib: Library;
let mayClose = false;

// --- settings ------------------------------------------------------------------------------------
interface Saved { library?: string; bounds?: Electron.Rectangle; maximized?: boolean; ui?: Record<string, unknown> }
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
let saved: Saved = {};
/** INKHORN_LIBRARY names a folder to use instead of the one in the settings, for a memory stick, a synced folder or a test. */
const FIXED = process.env.INKHORN_LIBRARY && path.resolve(process.env.INKHORN_LIBRARY);
const defaultLibrary = () => FIXED || path.join(app.getPath('documents'), 'Inkhorn');
let writing: Promise<unknown> = Promise.resolve();
const keepSettings = () => (writing = writing.then(() => writeSafe(settingsFile(), JSON.stringify(saved, null, 1))).catch((e) => console.error('settings', e)));

// --- spelling ------------------------------------------------------------------------------------
// The dictionaries travel with the program and are set out where Chromium looks before it would download them.
const SHIPPED = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '../build'), 'dictionaries');
const tongues = () => { try { return readdirSync(SHIPPED).flatMap((f) => /^([a-z]{2}-[A-Z]{2})-\d.*\.bdic$/.exec(f)?.[1] ?? []).sort(); } catch { return []; } };
function spelling(ui: Record<string, unknown>) {
  const s = session.defaultSession, all = tongues(), sys = app.getLocale(), want = String(ui.dictionary ?? ''), pick = all.includes(want) ? want : all.find((x) => x === sys) ?? all.find((x) => x.slice(0, 2) === sys.slice(0, 2)) ?? all.find((x) => x === 'en-US') ?? all[0], on = ui.spelling !== false && !!pick;
  s.setSpellCheckerDictionaryDownloadURL(`${ORIGIN}/no-downloads/`);
  try {
    if (on) {
      const dir = path.join(app.getPath('userData'), 'Dictionaries'), file = readdirSync(SHIPPED).find((f) => f.startsWith(`${pick}-`) && f.endsWith('.bdic'))!; mkdirSync(dir, { recursive: true }); if (!existsSync(path.join(dir, file))) copyFileSync(path.join(SHIPPED, file), path.join(dir, file));
      s.setSpellCheckerLanguages([pick!]);
    } else s.setSpellCheckerLanguages([]);
  } catch (e) { console.error('spelling', e); }
  s.setSpellCheckerEnabled(on);
}

// --- pages and pictures --------------------------------------------------------------------------
const prints = new Map<string, string>();
async function serve(req: Request): Promise<Response> {
  const url = new URL(req.url);
  try {
    const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts[0] === 'print' && prints.has(parts[1])) return new Response(prints.get(parts[1]), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    let file: string;
    if (parts[0] === 'media') file = await lib.mediaPath(parts[1], parts[2]);
    else {
      file = path.normalize(path.join(DIST, ...(parts.length ? parts : ['index.html'])));
      if (!file.startsWith(DIST + path.sep)) return new Response(null, { status: 403 });
    }
    const r = await net.fetch(pathToFileURL(file).toString());
    const h = new Headers(r.headers);
    h.set('access-control-allow-origin', DEV ?? ORIGIN);
    if (parts[0] === 'media') { h.set('cache-control', 'no-cache'); h.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'"); }
    if (/\.m?js$/.test(file)) h.set('content-type', 'text/javascript');
    return new Response(r.body, { status: r.status, headers: h });
  } catch { return new Response(null, { status: 404 }); }
}

// --- window --------------------------------------------------------------------------------------
function createWindow() {
  const ui = saved.ui ?? {};
  const seen = saved.bounds && screen.getAllDisplays().some((d) => {
    const a = d.workArea, b = saved.bounds!;
    return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y < a.y + a.height - 60 && b.y >= a.y - 20;
  });
  win = new BrowserWindow({
    width: 1400, height: 900, ...(seen ? saved.bounds : {}), minWidth: 940, minHeight: 600,
    frame: ui.systemFrame === true, show: false, backgroundColor: '#2a1712', title: 'Inkhorn',
    icon: path.join(__dirname, '../build/icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: ui.spelling !== false },
  });
  const w = win;
  if (saved.maximized) w.maximize();
  w.once('ready-to-show', () => w.show());
  w.on('maximize', () => w.webContents.send('win:maximized', true));
  w.on('unmaximize', () => w.webContents.send('win:maximized', false));
  w.on('close', (e) => {
    saved.maximized = w.isMaximized();
    if (!saved.maximized) saved.bounds = w.getBounds();
    if (mayClose || w.webContents.isCrashed()) return;
    // let the page put its last changes on disk first
    e.preventDefault();
    w.webContents.send('win:closing');
    setTimeout(() => { if (!mayClose) void forceAsk(w); }, 8000);
  });
  w.on('closed', () => (win = null));
  // if the page itself falls over, open it again: everything up to the last moment is on disk
  let fell = 0;
  w.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit' || w.isDestroyed()) return;
    const again = Date.now() - fell < 20_000;
    fell = Date.now();
    if (!again) { w.webContents.reload(); return; }
    dialog.showMessageBoxSync(w, { type: 'error', message: 'Inkhorn stopped working.', detail: `It has stopped twice in a row (${d.reason}). Your work is saved in ${lib.root}. Please start Inkhorn again.` });
    mayClose = true; w.close();
  });
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(DEV ?? ORIGIN)) { e.preventDefault(); if (/^https:\/\//.test(url)) void shell.openExternal(url); } });
  w.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable && !p.selectionText) return;
    const m: MenuItemConstructorOptions[] = [];
    for (const s of p.dictionarySuggestions.slice(0, 6)) m.push({ label: s, click: () => w.webContents.replaceMisspelling(s) });
    if (p.misspelledWord) m.push({ label: `Add “${p.misspelledWord}” to the dictionary`, click: () => w.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    if (p.isEditable) m.push({ role: 'cut' });
    m.push({ role: 'copy' });
    if (p.isEditable) m.push({ role: 'paste' }, { role: 'pasteAndMatchStyle', label: 'Paste as plain text' }, { type: 'separator' }, { role: 'selectAll' });
    Menu.buildFromTemplate(m).popup({ window: w });
  });
  void w.loadURL(DEV ?? `${ORIGIN}/index.html`);
}
async function forceAsk(w: BrowserWindow) {
  if (w.isDestroyed()) return;
  const r = await dialog.showMessageBox(w, { type: 'warning', message: 'Inkhorn has not finished saving.', detail: 'If you close now, the last few moments of work may be lost.', buttons: ['Keep waiting', 'Close anyway'], defaultId: 0, cancelId: 0 });
  if (r.response === 1) { mayClose = true; w.close(); }
}

// --- printing ------------------------------------------------------------------------------------
async function toPdf(html: string, opts: { landscape?: boolean }): Promise<Uint8Array> {
  const key = randomBytes(12).toString('hex');
  prints.set(key, html);
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  try {
    await w.loadURL(`${ORIGIN}/print/${key}`);
    return await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, landscape: !!opts.landscape, generateDocumentOutline: true, generateTaggedPDF: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
  } finally { prints.delete(key); w.destroy(); }
}

// --- the bridge ----------------------------------------------------------------------------------
type Filter = { name: string; extensions: string[] };
function handlers() {
  const h = (ch: string, fn: (...a: any[]) => unknown) => ipcMain.handle(ch, (e, ...a) => {
    const from = e.senderFrame?.url ?? '';
    if (!from.startsWith(DEV ?? ORIGIN)) throw new Error('refused');
    return fn(...a);
  });
  h('lib:list', () => lib.list());
  h('lib:create', (p) => lib.create(p));
  h('lib:open', (id) => lib.open(id));
  h('lib:save', (id, p) => lib.save(id, p));
  h('lib:trash', async (id) => { const d = await lib.dir(id); await shell.trashItem(d); });
  h('lib:duplicate', async (id) => lib.unpack(await lib.pack(id)));
  h('lib:packTo', async (id, name) => {
    const r = await dialog.showSaveDialog(win!, { defaultPath: `${name}.inkhorn`, filters: [{ name: 'Inkhorn world', extensions: ['inkhorn'] }] });
    if (r.canceled || !r.filePath) return null;
    await writeSafe(r.filePath, await lib.pack(id));
    return r.filePath;
  });
  h('lib:unpack', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: [{ name: 'Inkhorn world', extensions: ['inkhorn'] }] });
    return r.canceled ? null : lib.unpack(new Uint8Array(await fs.readFile(r.filePaths[0])));
  });
  h('lib:history', (id) => lib.history(id));
  h('lib:snapshot', (id, why, minAge) => lib.snapshot(id, why, minAge));
  h('lib:restore', (id, name) => lib.restore(id, name));
  h('media:put', (id, file, data) => lib.putMedia(id, file, data));
  h('media:drop', (id, file) => lib.dropMedia(id, file));

  h('file:save', async (name: string, filters: Filter[], data: Uint8Array | string) => {
    const r = await dialog.showSaveDialog(win!, { defaultPath: name, filters });
    if (r.canceled || !r.filePath) return null;
    let p = r.filePath;
    if (!path.extname(p) && filters[0]) p += `.${filters[0].extensions[0]}`; // Linux dialogs don't add one
    await writeSafe(p, data);
    return p;
  });
  h('file:saveMany', async (files: { name: string; data: Uint8Array | null; media?: [string, string] }[]) => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Save here' });
    if (r.canceled) return null;
    const dir = r.filePaths[0];
    const used = new Set<string>();
    for (const f of files) {
      const { name: stem, ext } = path.parse(path.basename(f.name));
      let name = stem + ext;
      for (let i = 2; used.has(name.toLowerCase()) || await fs.access(path.join(dir, name)).then(() => true, () => false); i++) name = `${stem} (${i})${ext}`;
      used.add(name.toLowerCase());
      if (f.media) await fs.copyFile(await lib.mediaPath(...f.media), path.join(dir, name));
      else if (f.data) await fs.writeFile(path.join(dir, name), f.data);
    }
    return dir;
  });
  h('file:open', async (filters: Filter[], multi: boolean) => {
    const r = await dialog.showOpenDialog(win!, { properties: multi ? ['openFile', 'multiSelections'] : ['openFile'], filters });
    if (r.canceled) return [];
    return Promise.all(r.filePaths.map(async (p) => ({ name: path.basename(p), data: new Uint8Array(await fs.readFile(p)) })));
  });
  h('pdf:print', (html, opts) => toPdf(html, opts ?? {}));

  h('app:settings', () => saved.ui ?? {});
  h('app:setSettings', async (ui) => {
    saved.ui = ui;
    spelling(ui);
    await keepSettings();
  });
  h('app:info', () => ({ version: app.getVersion(), library: lib.root, platform: process.platform, isDefault: lib.root === defaultLibrary(), dictionaries: tongues() }));
  h('app:showLibrary', () => shell.openPath(lib.root));
  h('app:pickLibrary', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'], defaultPath: lib.root, buttonLabel: 'Use this folder' });
    if (r.canceled) return null;
    saved.library = r.filePaths[0];
    lib.setRoot(saved.library);
    await keepSettings();
    return saved.library;
  });
  h('win:do', (what: string, arg?: unknown) => {
    if (!win) return;
    if (what === 'min') win.minimize();
    else if (what === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (what === 'close') win.close();
    else if (what === 'full') win.setFullScreen(arg === undefined ? !win.isFullScreen() : !!arg);
    else if (what === 'title') win.setTitle(String(arg));
    else if (what === 'zoom') win.webContents.setZoomFactor(Math.min(1.6, Math.max(0.7, Number(arg) || 1)));
  });
  h('win:closed', async () => { mayClose = true; await keepSettings(); win?.close(); });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
void app.whenReady().then(() => {
  if (!primary) return;
  try { saved = JSON.parse(readFileSync(settingsFile(), 'utf8')) ?? {}; } catch { /* first run */ }
  lib = new Library(FIXED || (saved.library ?? defaultLibrary()));
  protocol.handle('app', serve);
  // Nothing in Inkhorn needs the network, so nothing gets it: not a pasted picture, not a stray link.
  if (!DEV) session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, done) => done({ cancel: true }));
  spelling(saved.ui ?? {});
  session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(p === 'clipboard-sanitized-write' || p === 'fullscreen'));
  const edit: MenuItemConstructorOptions = { role: 'editMenu' };
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, edit, { role: 'windowMenu' }]) : process.env.INKHORN_DEV_URL ? Menu.getApplicationMenu() : null);
  handlers();
  createWindow();
});
