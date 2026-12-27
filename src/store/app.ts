import { create } from 'zustand';
import type { Route } from '../model/types.ts';
import { bridge } from './bridge.ts';

export interface Settings {
  page: 'vellum' | 'foxed' | 'candle'; font: 'garamond' | 'fell' | 'courier' | 'atkinson'; size: number; measure: number; zoom: number;
  author: string; systemFrame: boolean; spelling: boolean; dictionary: string; motion: boolean; typewriter: boolean; dropcaps: boolean; grain: boolean; heads: 'black' | 'roman'; made?: number; quotes: 'curly' | 'german' | 'french' | 'swedish' | 'plain';
}
export const DEFAULTS: Settings = { page: 'vellum', font: 'fell', size: 19, measure: 66, zoom: 1, author: '', systemFrame: false, spelling: true, dictionary: '', motion: true, typewriter: false, dropcaps: true, grain: true, heads: 'black', quotes: 'curly' };

export interface Toast { id: number; text: string; bad?: boolean; act?: { label: string; run(): void } }
export interface Ask { title: string; body?: string; yes: string; no?: string; danger?: boolean; input?: { label: string; value: string; place?: string }; done(v: string | boolean | null): void }
interface AppState { route: Route; back: Route[]; ahead: Route[]; settings: Settings; toasts: Toast[]; ask: Ask | null; finder: boolean; focus: boolean; busy: string | null }
export const useApp = create<AppState>(() => ({ route: { v: 'home' }, back: [], ahead: [], settings: DEFAULTS, toasts: [], ask: null, finder: false, focus: false, busy: null }));

const same = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b);
/** Leaving the manuscript or a map ends "writing only" and "more room", which would otherwise hide the contents of a page that needs them. */
const still = (r: Route) => { const s = useApp.getState(); return { focus: s.focus && r.v === s.route.v }; };
export function go(r: Route, replace = false) {
  const s = useApp.getState();
  if (same(s.route, r)) { useApp.setState({ finder: false }); return; }
  useApp.setState({ route: r, back: replace ? s.back : [...s.back.slice(-60), s.route], ahead: replace ? s.ahead : [], finder: false, ...still(r) });
}
export function goBack() { const s = useApp.getState(), r = s.back[s.back.length - 1]; if (r) useApp.setState({ route: r, back: s.back.slice(0, -1), ahead: [s.route, ...s.ahead], ...still(r) }); }
export function goAhead() { const s = useApp.getState(), r = s.ahead[0]; if (r) useApp.setState({ route: r, ahead: s.ahead.slice(1), back: [...s.back, s.route], ...still(r) }); }
export const resetRoute = (r: Route = { v: 'home' }) => useApp.setState({ route: r, back: [], ahead: [], focus: false, finder: false });

let n = 0;
export function toast(text: string, x: Omit<Toast, 'id' | 'text'> = {}) {
  const id = ++n;
  useApp.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, ...x }] }));
  setTimeout(() => dropToast(id), x.bad || x.act ? 9000 : 4200);
}
export const dropToast = (id: number) => useApp.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

export const confirm = (title: string, body: string, yes: string, danger = true) => new Promise<boolean>((ok) => useApp.setState({ ask: { title, body, yes, danger, done: (v) => ok(v === true) } }));
export const askText = (title: string, label: string, value = '', yes = 'Save', place?: string) =>
  new Promise<string | null>((ok) => useApp.setState({ ask: { title, yes, input: { label, value, place }, done: (v) => ok(typeof v === 'string' && v.trim() ? v.trim() : null) } }));

export function setSettings(p: Partial<Settings>) {
  const settings = { ...useApp.getState().settings, ...p };
  useApp.setState({ settings });
  void bridge.setSettings(settings);
  if (p.zoom) void bridge.win('zoom', p.zoom);
}
export async function loadSettings() {
  const old = (await bridge.settings()) as Partial<Settings>;
  // 0.1 wrote its own default typeface into the settings; those who never chose one get the new default
  const settings = { ...DEFAULTS, ...old, ...(!old.made && old.font === 'garamond' ? { font: DEFAULTS.font } : {}), made: 2 };
  useApp.setState({ settings });
  void bridge.win('zoom', settings.zoom);
}
/** Runs something slow behind a "please wait" leaf, and reports plainly if it fails. */
export async function during<T>(what: string, fn: () => Promise<T>): Promise<T | undefined> {
  useApp.setState({ busy: what });
  await new Promise((r) => setTimeout(r, 30));
  try { return await fn(); } catch (e) {
    console.error(e);
    toast(String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), { bad: true });
    return undefined;
  } finally { useApp.setState({ busy: null }); }
}
