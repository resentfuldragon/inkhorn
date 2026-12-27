import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { bridge } from './store/bridge.ts';
import { closeWorld, edit, flush, onSaveFail, redo, undo, useW, useWorld } from './store/world.ts';
import { go, goAhead, goBack, setSettings, toast, useApp } from './store/app.ts';
import { BINDINGS } from './model/defaults.ts';
import type { Route } from './model/types.ts';
import { uid } from './model/id.ts';
import { nodeTitle } from './model/text.ts';
import { INKS } from './model/defaults.ts';
import { Blank, typing, useMenu } from './ui/kit.tsx';
import { Asking, Busy, Finder, Peek, PLACES, Toasts } from './ui/overlays.tsx';
import { MentionPop } from './ui/rich.tsx';
import { Shelf } from './views/Shelf.tsx';
import { Contents } from './views/Contents.tsx';
import { Home } from './views/Home.tsx';
import { KindIndex } from './views/KindIndex.tsx';
import { EntryPage } from './views/EntryPage.tsx';
import { TimelineView } from './views/Timeline.tsx';
import { CalendarView } from './views/CalendarView.tsx';
import { Webs } from './views/Webs.tsx';
import { Family } from './views/Family.tsx';
import { Boards } from './views/Boards.tsx';
import { Manuscript } from './views/Manuscript.tsx';
import { PlotGrid } from './views/PlotGrid.tsx';
import { Concordance } from './views/Concordance.tsx';
import { Plates } from './views/Plates.tsx';
import { Notes } from './views/Notes.tsx';
import { Tongues } from './views/Tongues.tsx';
import { Oracle } from './views/Oracle.tsx';
import { Ledger } from './views/Ledger.tsx';
import { ErrataPage } from './views/Errata.tsx';
import { Tales } from './views/Tales.tsx';
import { StatSheets } from './views/Stats.tsx';
import { Settings } from './views/Settings.tsx';
const Maps = lazy(() => import('./views/Maps.tsx'));
const MapEditor = lazy(() => import('./views/MapEditor.tsx'));
const Sketchbook = lazy(() => import('./views/Sketchbook.tsx'));
const Press = lazy(() => import('./views/Press.tsx'));

const FONTS = { garamond: "Garamond, serif", fell: "Fell, serif", courier: "'Courier Prime', monospace", atkinson: "Atkinson, sans-serif" };

export function App() {
  const s = useApp((a) => a.settings), world = useWorld((w) => w.world), focus = useApp((a) => a.focus);
  const leather = world ? BINDINGS[world.meta.binding]?.hex ?? '#6b1f1c' : '#2b2520';
  useEffect(() => {
    const d = document.documentElement;
    Object.assign(d.dataset, { page: s.page, motion: s.motion ? 'on' : 'off', caps: s.dropcaps ? 'on' : 'off', grain: s.grain ? 'on' : 'off', heads: s.heads });
    d.style.setProperty('--leather', leather);
    d.style.setProperty('--write', FONTS[s.font]);
    d.style.setProperty('--wsize', `${s.font === 'courier' ? s.size - 2 : s.font === 'atkinson' ? s.size - 2.5 : s.size}px`);
  }, [s, leather]);
  useEffect(() => { void bridge.win('title', world ? `${world.meta.title} – Inkhorn` : 'Inkhorn'); }, [world?.meta.title]);
  useEffect(() => {
    onSaveFail((e) => toast(`Inkhorn could not save: ${(e as Error).message}. It will keep trying; your work is still open here.`, { bad: true }));
    const off = bridge.onClose(async () => { try { await flush(); await bridge.closing(); } catch { /* the main process asks what to do */ } });
    const stop = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    addEventListener('dragover', stop); addEventListener('drop', stop);
    const blur = () => void flush().catch(() => {});
    addEventListener('blur', blur);
    return () => { off(); removeEventListener('dragover', stop); removeEventListener('drop', stop); removeEventListener('blur', blur); };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const c = e.ctrlKey || e.metaKey, open = !!useWorld.getState().world, key = e.key.toLowerCase();
      if (c && (key === '=' || key === '+')) { e.preventDefault(); setSettings({ zoom: Math.min(1.6, +(useApp.getState().settings.zoom + .1).toFixed(1)) }); }
      else if (c && key === '-') { e.preventDefault(); setSettings({ zoom: Math.max(.7, +(useApp.getState().settings.zoom - .1).toFixed(1)) }); }
      else if (c && key === '0') { e.preventDefault(); setSettings({ zoom: 1 }); }
      else if (key === 'f11') { e.preventDefault(); void bridge.win('full'); }
      if (!open) return;
      if (c && (key === 'k' || (key === 'p' && !e.shiftKey))) { e.preventDefault(); useApp.setState((a) => ({ finder: !a.finder })); }
      else if (c && key === 's') { e.preventDefault(); void flush().then(() => toast('Saved. (Inkhorn also saves by itself as you work.)')).catch(() => {}); }
      else if (e.altKey && key === 'arrowleft') { e.preventDefault(); goBack(); }
      else if (e.altKey && key === 'arrowright') { e.preventDefault(); goAhead(); }
      else if (c && !typing(e.target) && key === 'z' && !e.defaultPrevented) { e.preventDefault(); const l = e.shiftKey ? redo() : undo(); if (l && l !== 'edit') toast(`${e.shiftKey ? 'Redid' : 'Undid'}: ${l}`); }
      else if (c && !typing(e.target) && key === 'y' && !e.defaultPrevented) { e.preventDefault(); redo(); }
      else if (key === 'escape' && useApp.getState().focus && !e.defaultPrevented) useApp.setState({ focus: false });
    };
    const m = (e: MouseEvent) => { if (e.button === 3) goBack(); if (e.button === 4) goAhead(); };
    addEventListener('keydown', k); addEventListener('mouseup', m);
    return () => { removeEventListener('keydown', k); removeEventListener('mouseup', m); };
  }, []);
  return (
    <div className={`binding${s.systemFrame ? ' framed' : ''}`}>
      <Spinebar />
      {world ? <>
        <main className={`open${focus ? ' focus' : ''}`}>
          <nav className="page verso" aria-label="Contents" inert={focus}>{!focus && <Contents />}</nav>
          <div className="page recto"><Guard><Suspense fallback={null}><Pages /></Suspense></Guard></div>
        </main>
        <Ribbons /><Finder /><Peek /><MentionPop />
      </> : <Shelf />}
      <Asking /><Busy /><Toasts />
    </div>
  );
}

function Pages() {
  const r = useApp((a) => a.route);
  switch (r.v) {
    case 'home': return <Home />;
    case 'kind': return <KindIndex key={r.id} id={r.id} />;
    case 'entry': return <EntryPage key={r.id} id={r.id} />;
    case 'timeline': return <TimelineView mode={r.mode ?? 'chart'} />;
    case 'calendar': return <CalendarView />;
    case 'maps': return <Maps />;
    case 'map': return <MapEditor key={r.id} id={r.id} />;
    case 'webs': return <Webs id={r.id} />;
    case 'family': return <Family id={r.id} />;
    case 'boards': return <Boards id={r.id} />;
    case 'write': return <Manuscript id={r.id} book={r.book} />;
    case 'plot': return <PlotGrid book={r.book} />;
    case 'concordance': return <Concordance />;
    case 'plates': return <Plates />;
    case 'sketch': return <Sketchbook key={r.id ?? ''} id={r.id} />;
    case 'notes': return <Notes id={r.id} />;
    case 'tongues': return <Tongues id={r.id} />;
    case 'oracle': return <Oracle />;
    case 'errata': return <ErrataPage />;
    case 'tales': return <Tales id={r.id} />;
    case 'sheets': return <StatSheets id={r.id} />;
    case 'ledger': return <Ledger />;
    case 'press': return <Press />;
    case 'settings': return <Settings />;
  }
}

/** One broken page must not take the rest of the book, or unsaved work, with it. */
class Guard extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  off?: () => void;
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidMount() { this.off = useApp.subscribe((a, b) => { if (a.route !== b.route && this.state.err) this.setState({ err: null }); }); }
  componentWillUnmount() { this.off?.(); }
  componentDidCatch(e: Error) { console.error(e); }
  render() {
    return this.state.err ? <div className="scroll"><div className="sheet"><Blank cut="errata" title="This page could not be shown" actions={<button className="btn" onClick={() => this.setState({ err: null })}>Try again</button>}>Nothing has been lost: your work is saved separately from the page that draws it, and every other page still works. The fault was: {this.state.err.message}</Blank></div></div> : this.props.children;
  }
}

function Spinebar() {
  const world = useWorld((w) => w.world), saving = useWorld((w) => w.saving), sys = useApp((a) => a.settings.systemFrame);
  const back = useApp((a) => a.back.length), ahead = useApp((a) => a.ahead.length), focus = useApp((a) => a.focus);
  const [max, setMax] = useState(false);
  useEffect(() => bridge.onMaximize((v) => setMax(!!v)), []);
  return (
    <header className="spinebar">
      {world && <>
        <button className="tool" onClick={() => void closeWorld().then(() => useApp.setState({ focus: false })).catch(() => {})}>All worlds</button>
        <button className="tool" disabled={!back} title="Back (Alt+Left)" aria-label="Back" onClick={goBack}>☜</button>
        <button className="tool" disabled={!ahead} title="Forward (Alt+Right)" aria-label="Forward" onClick={goAhead}>☞</button>
        {focus && <button className="tool" onClick={() => useApp.setState({ focus: false })}>Show contents</button>}
      </>}
      <span className="name clip">{world ? world.meta.title : 'Inkhorn'}</span>
      <span className="grow" />
      {world && <span className={`saved ${saving}`} role="status">{{ clean: 'saved', dirty: '', saving: '', failed: 'not saved' }[saving]}</span>}
      {world && <button className="tool" title="Find anything (Ctrl+K)" onClick={() => useApp.setState({ finder: true })}>Find</button>}
      {!sys && <div className="wctl">
        <button aria-label="Minimise" onClick={() => void bridge.win('min')}><svg viewBox="0 0 12 12"><path d="M1 6.500h10" stroke="currentColor" strokeWidth="1.300" /></svg></button>
        <button aria-label={max ? 'Restore' : 'Maximise'} onClick={() => void bridge.win('max')}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.200">{max ? <path d="M1.500 3.500h7v7h-7zM3.500 3.500v-2h7v7h-2" /> : <path d="M1.500 1.500h9v9h-9z" />}</svg></button>
        <button className="x" aria-label="Close" onClick={() => void bridge.win('close')}><svg viewBox="0 0 12 12"><path d="M1.500 1.500l9 9M10.500 1.500l-9 9" stroke="currentColor" strokeWidth="1.300" /></svg></button>
      </div>}
    </header>
  );
}

const label = (r: Route): string => {
  const w = useWorld.getState().world!;
  if (r.v === 'entry') return w.entries[r.id]?.name || 'Unnamed';
  if (r.v === 'kind') return w.kinds[r.id]?.plural ?? '';
  if (r.v === 'map') return w.maps[r.id]?.name ?? '';
  if (r.v === 'write' && r.id) return nodeTitle(w, w.nodes[r.id]);
  if (r.v === 'notes' && r.id) return w.notes[r.id]?.title || 'Note';
  if (r.v === 'boards' && r.id) return w.boards[r.id]?.name ?? 'Board';
  if (r.v === 'webs' && r.id) return w.webs[r.id]?.name ?? 'Relationships';
  return PLACES.find((p) => p[1].v === r.v)?.[0] ?? '';
};
/** Ribbon markers: pages the author wants to keep a finger in. */
function Ribbons() {
  const ribbons = useW((w) => w.meta.ribbons), route = useApp((a) => a.route);
  useW((w) => w.entries); useW((w) => w.nodes);
  const [show, menu] = useMenu();
  const here = ribbons.some((r) => JSON.stringify(r.route) === JSON.stringify(route));
  return (
    <div className="ribbons" role="group" aria-label="Ribbons">
      {ribbons.map((r) => <button key={r.id} className="ribbon clip" style={{ '--c': r.color } as React.CSSProperties} onClick={() => go(r.route)} onContextMenu={(e) => show(e, [
        ...INKS.slice(0, 6).filter((i) => i.hex !== r.color).map((i) => ({ label: `${i.name} ribbon`, run: () => edit('ribbon', (w) => { w.meta.ribbons.find((x) => x.id === r.id)!.color = i.hex; }) })),
        { label: 'Take this ribbon out', bad: true, sep: true, run: () => edit('ribbon', (w) => { w.meta.ribbons = w.meta.ribbons.filter((x) => x.id !== r.id); }) },
      ], 'point')} title="Right-click to recolour or remove">{label(r.route)}</button>)}
      {!here && ribbons.length < 7 && route.v !== 'home' && <button className="add" onClick={() => edit('ribbon', (w) => { w.meta.ribbons.push({ id: uid(6), route, label: '', color: INKS[w.meta.ribbons.length % 6].hex }); })}>mark this page</button>}
      {menu}
    </div>
  );
}
