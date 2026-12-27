import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons.tsx';
import { hash, rng } from '../model/id.ts';
import { INKS } from '../model/defaults.ts';

export function Btn({ children, onClick, label, small, disabled, title, type = 'button' }: { children: ReactNode; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void; label?: boolean; small?: boolean; disabled?: boolean; title?: string; type?: 'button' | 'submit' }) {
  return <button type={type} className={`btn${label ? ' label' : ''}${small ? ' small' : ''}`} {...{ onClick, disabled, title }}>{children}</button>;
}
export function Lnk({ children, onClick, quiet, title }: { children: ReactNode; onClick(e: React.MouseEvent<HTMLButtonElement>): void; quiet?: boolean; title?: string }) {
  return <button type="button" className={`lnk${quiet ? ' quiet' : ''}`} onClick={onClick} title={title}>{children}</button>;
}
export function Ico({ n, title, onClick, on, small, disabled }: { n: string; title: string; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void; on?: boolean; small?: boolean; disabled?: boolean }) {
  return <button type="button" className={`ico${on ? ' on' : ''}${small ? ' small' : ''}`} title={title} aria-label={title} aria-pressed={on} onClick={onClick} disabled={disabled}><Icon n={n} /></button>;
}
export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [NoInfer<T>, string])[]; onChange(v: NoInfer<T>): void; label?: string }) {
  return <div className="choice" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>;
}
const CUTS = import.meta.glob<string>('../assets/cuts/*.webp', { eager: true, query: '?url', import: 'default' });
export const cutUrl = (n: string) => CUTS[`../assets/cuts/${n}.webp`];
/** A woodcut from an early printed book, hand-coloured for Inkhorn. `band` shows a strip of it; `at` says which part. */
export function Cut({ n, band, at = '50% 30%' }: { n: string; band?: boolean; at?: string }) {
  return <span className={`cut${band ? ' band' : ''}`}><img src={cutUrl(n) ?? cutUrl('lore')} alt="" draggable={false} style={band ? { objectPosition: at } : undefined} /></span>;
}
/** The cut that opens each kind of entry; kinds the writer has made up share a few general ones. */
const KIND_CUTS: Record<string, string> = { character: 'characters', place: 'places', event: 'events', faction: 'factions', creature: 'creatures', item: 'objects', culture: 'cultures', faith: 'faiths', magic: 'magic', lore: 'lore', quest: 'quests' };
export const kindCut = (id: string) => KIND_CUTS[id] ?? ['lore', 'quests', 'objects', 'tales'][hash(id) % 4];
/** Text whose first letter is a coloured Lombardic capital, as a rubricator would have painted it. */
export function Rub({ children: t, blue }: { children: string; blue?: boolean }) {
  return /^[A-Za-z](?!\p{M})/u.test(t) ? <><span className={`lom${blue ? ' b' : ''}`}>{t[0]}</span>{t.slice(1)}</> : <>{t}</>;
}
export function Opening({ title, sub, blue }: { title: string; sub?: ReactNode; blue?: boolean }) {
  return <header className="opening"><h1><Rub blue={blue}>{title}</Rub></h1>{sub && <div className="sub">{sub}</div>}</header>;
}
/** A page with its woodcut in the outer column and whatever sorts or searches it underneath. */
export function Sided({ title, sub, blue, cut, side, children }: { title: string; sub?: ReactNode; blue?: boolean; cut: string; side?: ReactNode; children: ReactNode }) {
  return <div className="scroll"><div className="sheet"><div className="sided"><Opening {...{ title, sub, blue }} /><div className="cutcol"><Cut n={cut} />{side}</div><div className="body">{children}</div></div></div></div>;
}
/** The top of a page that needs its whole width: title and controls, with a strip of the woodcut beside them. */
export function Banded({ title, sub, blue, cut, at, children }: { title: string; sub?: ReactNode; blue?: boolean; cut: string; at?: string; children?: ReactNode }) {
  return <div className="banded"><div><Opening {...{ title, sub, blue }} />{children && <div className="controls">{children}</div>}</div><Cut band n={cut} at={at} /></div>;
}
export function Fld({ label, hint, children, style }: { label: string; hint?: string; children: ReactNode; style?: CSSProperties }) {
  return <label className="fld" style={style}><span className="cap">{label}</span>{children}{hint && <span className="hint">{hint}</span>}</label>;
}
export function Blank({ title, children, cut, actions }: { title: string; children?: ReactNode; cut?: string; actions?: ReactNode }) {
  return <div className="blank">{cut && <Cut n={cut} />}<div><h2>{title}</h2>{children && <p>{children}</p>}{actions && <div className="row wrap">{actions}</div>}</div></div>;
}

/** A text box that keeps its own draft and hands it over as you type, without fighting the cursor. */
export function Text({ value, onChange, area, className = 'line', onDone, ...rest }: { value: string; onChange(v: string): void; area?: boolean; className?: string; onDone?: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, set] = useState(value);
  const own = useRef(value);
  useEffect(() => { if (value !== own.current) { own.current = value; set(value); } }, [value]);
  const p = {
    ...rest, className, value: v,
    onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => { own.current = e.target.value; set(e.target.value); onChange(e.target.value); },
    onBlur: () => onDone?.(own.current),
  } as Record<string, unknown>;
  return area ? <textarea rows={1} {...p} /> : <input {...p} onKeyDown={(e) => { rest.onKeyDown?.(e); if (e.key === 'Enter' && !e.defaultPrevented) e.currentTarget.blur(); }} />;
}
export function Num({ value, onChange, width = 90, min, max, step, title, empty, place }: { value: number | undefined; onChange(v: number): void; width?: number; min?: number; max?: number; step?: number; title?: string; empty?: () => void; place?: string }) {
  const [v, set] = useState(value == null ? '' : String(value));
  const own = useRef(value);
  useEffect(() => { if (value !== own.current) { own.current = value; set(value == null ? '' : String(value)); } }, [value]);
  return <input className="line" type="number" style={{ width, fontVariantNumeric: 'lining-nums' }} {...{ min, max, step, title }} aria-label={title} placeholder={place} value={v} onChange={(e) => {
    set(e.target.value);
    if (e.target.value === '') { empty?.(); return; }
    let n = Number(e.target.value);
    if (!Number.isFinite(n)) return;
    if (min != null) n = Math.max(min, n);
    if (max != null) n = Math.min(max, n);
    own.current = n; onChange(n);
  }} onBlur={() => set(own.current == null ? '' : String(own.current))} />;
}
export function Inks({ value, onChange }: { value: string; onChange(v: string): void }) {
  return <span className="row tight" role="group" aria-label="Ink">{INKS.map((i) => <button key={i.hex} type="button" title={i.name} aria-label={i.name} aria-pressed={value === i.hex} onClick={() => onChange(i.hex)}
    style={{ width: 21, height: 21, borderRadius: '47% 53% 50% 50% / 52% 48% 54% 46%', background: `radial-gradient(circle at 38% 32%, #fff4, transparent 55%), ${i.hex}`, outline: value === i.hex ? '1.5px solid var(--rubric)' : undefined, outlineOffset: 2 }} />)}</span>;
}

export function Modal({ children, onClose, width = 520 }: { children: ReactNode; onClose(): void; width?: number }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = r.current!;
    if (!d.open) d.showModal();
    // begin in the first thing to be filled in, or on the button that says yes
    const f = d.querySelector<HTMLInputElement>('input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file]), textarea');
    if (f) { f.focus(); f.select(); } else (d.querySelector<HTMLElement>('.foot .btn:last-child') ?? d.querySelector<HTMLElement>('button, select'))?.focus();
    return () => d.close();
  }, []);
  return createPortal(
    <dialog ref={r} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === r.current) onClose(); }} onKeyDown={(e) => e.stopPropagation()}>
      <div className="leaf" style={{ width: `min(${width}px, 92vw)` }}>{children}</div>
    </dialog>, document.body);
}
export interface MenuItem { label: string; run(): void; bad?: boolean; note?: string; sep?: boolean }
/** A small list hung from a button or a point. */
export function useMenu() {
  const [m, set] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const show = useCallback((e: { currentTarget?: EventTarget | null; clientX: number; clientY: number; preventDefault?(): void; stopPropagation?(): void }, items: MenuItem[], at: 'button' | 'point' = 'button') => {
    e.preventDefault?.(); e.stopPropagation?.();
    const b = at === 'button' && e.currentTarget instanceof Element ? e.currentTarget.getBoundingClientRect() : null;
    set({ x: b ? b.left : e.clientX, y: b ? b.bottom + 4 : e.clientY, items });
  }, []);
  const list = useRef<HTMLDivElement>(null), from = useRef<Element | null>(null);
  useEffect(() => {
    if (!m) return;
    from.current = document.activeElement;
    const key = (e: KeyboardEvent) => {
      const l = [...(list.current?.querySelectorAll('button') ?? [])], at = l.indexOf(document.activeElement as HTMLButtonElement);
      const to = { ArrowDown: (at + 1) % l.length, ArrowUp: at < 1 ? l.length - 1 : at - 1, Home: 0, End: l.length - 1 }[e.key];
      if (to != null) { e.preventDefault(); e.stopPropagation(); l[to]?.focus(); } else if (e.key === 'Tab') set(null);
    };
    addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); if (list.current?.contains(document.activeElement) || document.activeElement === document.body) (from.current as HTMLElement | null)?.focus?.({ preventScroll: true }); };
  }, [m]);
  const node = m && <Pop x={m.x} y={m.y} onClose={() => set(null)}><div ref={list} role="menu">{m.items.map((i, n) => <div key={n} role="none">{i.sep && n > 0 && <hr />}<button role="menuitem" className={i.bad ? 'bad' : ''} onClick={() => { set(null); i.run(); }}>{i.label}{i.note && <span className="hint" style={{ marginLeft: 'auto' }}>{i.note}</span>}</button></div>)}</div></Pop>;
  return [show, node] as const;
}
export function Pop({ x, y, onClose, children, style, className = 'menu' }: { x: number; y: number; onClose(): void; children: ReactNode; style?: CSSProperties; className?: string }) {
  const r = useRef<HTMLDivElement>(null);
  const [p, set] = useState({ x, y });
  useLayoutEffect(() => {
    const b = r.current!.getBoundingClientRect();
    set({ x: Math.max(8, Math.min(x, innerWidth - b.width - 10)), y: y + b.height > innerHeight - 10 ? Math.max(8, Math.min(y - b.height - 30, innerHeight - b.height - 10)) : y });
  }, [x, y]);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!r.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose(); } };
    addEventListener('mousedown', away, true); addEventListener('keydown', key, true);
    return () => { removeEventListener('mousedown', away, true); removeEventListener('keydown', key, true); };
  }, [onClose]);
  const host = (document.querySelector('dialog[open]') as HTMLElement | null) ?? document.body;
  return createPortal(<div ref={r} className={className} style={{ left: p.x, top: p.y, ...style }} onMouseDown={(e) => e.stopPropagation()}>{children}</div>, host);
}

const WASHES = ['#b8341e', '#3f6a94', '#5c8054', '#cf9428', '#97623a', '#7c6a8c'];
/** A woodcut capital on a criblé (dotted) ground, for anything that has no picture yet. The ornament is washed with colour; the letter is left as bare paper. */
export function Initial({ name, size, style }: { name: string; size?: number; style?: CSSProperties }) {
  const art = useMemo(() => initialArt(name), [name]);
  const c = (name.trim().replace(/^(the|a|an)\s+/i, '').normalize('NFD')[0] ?? '?').toUpperCase(), lom = /[A-Z]/.test(c);
  return (
    <svg className="initial" viewBox="0 0 100 100" width={size} height={size} preserveAspectRatio="xMidYMid slice" style={style} aria-hidden>
      <rect x="-30" y="-30" width="160" height="160" fill="#17130d" />
      <path d={art.dots} stroke="#e7e3d6" strokeWidth="1.050" strokeLinecap="round" fill="none" opacity=".75" />
      <path d={art.vines} stroke="#17130d" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d={art.vines} stroke={art.wash} strokeWidth="2.300" strokeLinecap="round" fill="none" />
      <path d={art.leaves} fill={art.wash} stroke="#17130d" strokeWidth=".8" />
      <text x="50" y={lom ? 77 : 75} textAnchor="middle" fontFamily="Lombards, Pirata, Fell, serif" fontSize={lom ? 78 : 74} fill="#ebe7db" stroke="#17130d" strokeWidth="7" paintOrder="stroke" strokeLinejoin="round">{c}</text>
    </svg>
  );
}
function initialArt(name: string) {
  const r = rng(hash(name || '?'));
  let dots = '', vines = '', leaves = '';
  for (let y = -28; y < 130; y += 5.4) for (let x = -28 + ((y / 5.4) % 2) * 2.7; x < 130; x += 5.4) dots += `M${(x + r() - .5).toFixed(1)} ${(y + r() - .5).toFixed(1)}h.01`;
  const spin = r() > .5 ? 1 : -1;
  for (const [cx, cy, R, dir, a0] of [[22, 24, 17, 1, 2.6], [78, 24, 17, -1, .5], [22, 76, 17, -1, 3.700], [78, 76, 17, 1, 5.700], [50, 8, 8, 1, 1], [50, 93, 8, -1, 4]] as const) {
    const turns = 2.100 + r() * .7, st = 34, s = dir * spin;
    let d = '';
    for (let i = 0; i <= st; i++) {
      const t = i / st, a = a0 + r() * .02 + s * t * turns * Math.PI, q = R * (1 - t * .86);
      const x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q;
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      if (i % 7 === 3 && t < .75) {
        const o = a + s * .5, l = 5.500 + r() * 3.500, w = 2.300;
        const tx = x + Math.cos(o) * l, ty = y + Math.sin(o) * l, nx = -Math.sin(o) * w, ny = Math.cos(o) * w, mx = (x + tx) / 2, my = (y + ty) / 2;
        leaves += `M${x.toFixed(1)} ${y.toFixed(1)}Q${(mx + nx).toFixed(1)} ${(my + ny).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}Q${(mx - nx).toFixed(1)} ${(my - ny).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}z`;
      }
    }
    vines += d;
    const e = a0 + s * turns * Math.PI, q = R * .14;
    leaves += `M${(cx + Math.cos(e) * q - 2.400).toFixed(1)} ${(cy + Math.sin(e) * q).toFixed(1)}a2.400 2.400 0 1 0 4.800 0a2.400 2.400 0 1 0-4.800 0z`;
  }
  return { dots, vines, leaves, wash: WASHES[hash(`${name} wash`) % WASHES.length] };
}

export function useSize<T extends HTMLElement>(): [React.RefObject<T | null>, { w: number; h: number }] {
  const r = useRef<T>(null);
  const [s, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => set({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(r.current!);
    return () => o.disconnect();
  }, []);
  return [r, s];
}
/** When the space around a sheet changes, a sheet shown whole stays whole, and one being looked at closely stays where it was. */
export function useKeep(dim: { w: number; h: number }, sheet: { w: number; h: number }, pad: number, v: { x: number; y: number; k: number }, setV: (v: { x: number; y: number; k: number }) => void) {
  const old = useRef(dim);
  useEffect(() => {
    const o = old.current; old.current = dim;
    if (!o.w || !dim.w || !v.k || (o.w === dim.w && o.h === dim.h)) return;
    const whole = (d: typeof dim) => Math.min((d.w - pad) / sheet.w, (d.h - pad) / sheet.h), k = Math.abs(v.k - whole(o)) < 1e-6 ? whole(dim) : 0;
    setV(k ? { k, x: (dim.w - sheet.w * k) / 2, y: (dim.h - sheet.h * k) / 2 } : { ...v, x: v.x + (dim.w - o.w) / 2, y: v.y + (dim.h - o.h) / 2 });
  }, [dim.w, dim.h]);
}
/** Follow the pointer from a press until release. */
export function drag(e: React.PointerEvent | PointerEvent, move: (dx: number, dy: number, e: PointerEvent) => void, end?: (moved: boolean, e: PointerEvent) => void) {
  const { clientX: x, clientY: y } = e;
  let moved = false;
  const m = (v: PointerEvent) => { if (!moved && Math.hypot(v.clientX - x, v.clientY - y) < 4) return; moved = true; move(v.clientX - x, v.clientY - y, v); };
  const u = (v: PointerEvent) => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); end?.(moved, v); };
  addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u);
}
/** Pan and zoom for the large drawing surfaces. */
export interface View { x: number; y: number; k: number }
export function useWheelZoom(ref: React.RefObject<HTMLElement | null>, set: (fn: (v: View) => View) => void, min = .1, max = 6) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = (e: WheelEvent) => {
      if ((e.target as Element).closest?.('.noz')) return;
      e.preventDefault();
      const b = el.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
      if (e.shiftKey || (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey)) { set((v) => ({ ...v, x: v.x - (e.deltaX || e.deltaY) })); return; }
      set((v) => { if (!v.k) return v; const k = Math.min(max, Math.max(min, v.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)))); return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k }; });
    };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, [ref, set, min, max]);
}
export const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
