import type { WorldKey } from '../model/types.ts';

export type Parts = Partial<Record<WorldKey, string>>;
export interface Listing { id: string; dir: string; meta: { title: string; subtitle?: string; author?: string; binding?: string; updated?: number; endpaper?: string }; counts: { entries: number; words: number }; broken?: string }
export interface Filter { name: string; extensions: string[] }
export interface Bridge {
  list(): Promise<Listing[]>; create(p: Parts): Promise<string>; open(id: string): Promise<{ parts: Parts; repaired: string[] }>; save(id: string, p: Parts): Promise<void>;
  trash(id: string): Promise<void>; duplicate(id: string): Promise<string>; packTo(id: string, name: string): Promise<string | null>; unpack(): Promise<string | null>;
  history(id: string): Promise<{ name: string; at: number; why: string }[]>; snapshot(id: string, why: string, minAge?: number): Promise<string | null>; restore(id: string, name: string): Promise<void>;
  putMedia(id: string, file: string, data: Uint8Array): Promise<void>; dropMedia(id: string, file: string): Promise<void>;
  saveFile(name: string, filters: Filter[], data: Uint8Array | string): Promise<string | null>;
  saveMany(files: { name: string; data: Uint8Array | null; media?: [string, string] }[]): Promise<string | null>;
  openFiles(filters: Filter[], multi: boolean): Promise<{ name: string; data: Uint8Array }[]>;
  pdf(html: string, opts?: { landscape?: boolean }): Promise<Uint8Array>;
  settings(): Promise<Record<string, unknown>>; setSettings(s: unknown): Promise<void>; info(): Promise<{ version: string; library: string; platform: string; isDefault: boolean; dictionaries: string[] }>;
  pickLibrary(): Promise<string | null>; showLibrary(): Promise<void>;
  win(what: 'min' | 'max' | 'close' | 'full' | 'title' | 'zoom', arg?: unknown): Promise<void>; closing(): Promise<void>;
  onClose(fn: () => void): () => void; onMaximize(fn: (v: unknown) => void): () => void;
}
declare global { interface Window { inkhorn: Bridge } }
export const bridge: Bridge = window.inkhorn;
export const IMAGES: Filter = { name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg', 'bmp'] };
