import { useCallback, useEffect, useState } from 'react';
import { bridge, type Listing } from '../store/bridge.ts';
import { loadWorld, toParts } from '../store/world.ts';
import { confirm, during, resetRoute, setSettings, toast, useApp } from '../store/app.ts';
import { BINDINGS, newWorld } from '../model/defaults.ts';
import type { Binding } from '../model/types.ts';
import { fileName, plural } from '../model/text.ts';
import { hash } from '../model/id.ts';
import { Btn, Cut, cutUrl, Fld, Modal, Rub, useMenu } from '../ui/kit.tsx';
import { BORDERS } from './Home.tsx';
import arabesque from '../assets/cuts/arabesque.svg';
import lozenge from '../assets/cuts/lozenge.svg';
import rosette from '../assets/cuts/rosette.svg';
import tail from '../assets/cuts/tail.svg';

const TOOLS = [arabesque, lozenge, rosette, tail];

const at = (m?: number) => (m ? new Date(m).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function Shelf() {
  const [all, setAll] = useState<Listing[] | null>(null);
  const [making, setMaking] = useState(false);
  const [show, menu] = useMenu();
  const load = useCallback(async () => {
    try {
      setAll((await bridge.list()).sort((a, b) => (b.meta.updated ?? 0) - (a.meta.updated ?? 0)));
    } catch (e) { setAll([]); toast(`The library folder could not be read: ${(e as Error).message}`, { bad: true }); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const open = (id: string) => during('Opening', async () => {
    const fixed = await loadWorld(id);
    resetRoute();
    if (fixed.length) toast(`Part of this world (${fixed.join(', ')}) was damaged on disk and has been put back from the last good copy. The damaged file was kept beside it.`, { bad: true });
  });
  const specimen = () => during('Making the example', async () => {
    const { buildSpecimen } = await import('../sample/specimen.ts');
    const { world, media } = await buildSpecimen();
    await bridge.create(toParts(world));
    for (const m of media) await bridge.putMedia(world.meta.id, m.file, m.data);
    await open(world.meta.id);
  });
  const books = all?.filter((x) => x.id) ?? [];
  const more = (e: React.MouseEvent, b: Listing, how: 'button' | 'point') => show(e, [
    { label: 'Export as one file…', run: () => void during('Packing', async () => { const p = await bridge.packTo(b.id, fileName(b.meta.title)); if (p) toast(`Saved to ${p}`); }) },
    { label: 'Make a copy', run: () => void during('Copying', async () => { await bridge.duplicate(b.id); await load(); }) },
    { label: 'Move to the wastebasket…', bad: true, sep: true, run: async () => { if (await confirm(`Throw away “${b.meta.title}”?`, 'The whole world, pictures included, goes to your computer’s wastebasket. You can still fetch it back from there.', 'Throw away')) void during('Removing', async () => { await bridge.trash(b.id); await load(); }); } },
  ], how);
  return (
    <div className="shelfroom">
      <div className="front"><div className="scroll"><div>
        <h1><Rub>Inkhorn</Rub></h1>
        <Cut n="library" />
        <ul>
          <li><button onClick={() => setMaking(true)}>New world</button></li>
          <li><button onClick={() => void during('Unpacking', async () => { if (await bridge.unpack()) await load(); })}>Open an .inkhorn file</button></li>
          <li><button onClick={() => void specimen()}>{books.length ? 'Add the example world' : 'Look through a finished example'}</button></li>
          <li><button onClick={async () => { const p = await bridge.pickLibrary(); if (p) { toast(`Now using ${p}`); void load(); } }}>Choose library folder</button></li>
          <li><button onClick={() => void bridge.showLibrary()}>Show it on disk</button></li>
        </ul>
        {all?.some((b) => b.broken) && <p className="red" style={{ marginTop: 10 }}>{plural(all.filter((b) => b.broken).length, 'folder')} could not be read</p>}
      </div></div></div>
      <div className="table"><div className="covers">
        {books.map((b) => {
          const h = hash(b.id), c = BINDINGS[b.meta.binding as Binding] ?? BINDINGS.oxblood;
          return <div key={b.id}>
            <button className="cover" style={{ '--l': c.hex, '--t': `url("${TOOLS[h % TOOLS.length]}")` } as React.CSSProperties} onClick={() => void open(b.id)} onContextMenu={(e) => more(e, b, 'point')} title={b.meta.title}><span className={`tl${b.meta.title.length > 26 ? ' long' : ''}`}>{b.meta.title}</span><i /></button>
            <div className="under"><span>{plural(b.counts.entries, 'entry', 'entries')}, {plural(b.counts.words, 'word')}<br /><span className="it">{at(b.meta.updated)}</span></span><button aria-label={`Copy, export or throw away ${b.meta.title}`} title="Copy, export or throw away" onClick={(e) => more(e, b, 'button')}>…</button></div>
          </div>;
        })}
        {all && <button className="cover none" onClick={() => setMaking(true)}><span className="tl">{books.length ? 'New world' : 'Begin a world'}</span></button>}
      </div></div>
      {making && <NewWorld onClose={() => setMaking(false)} onMake={(id) => { setMaking(false); void open(id); }} />}
      {menu}
    </div>
  );
}

function NewWorld({ onClose, onMake }: { onClose(): void; onMake(id: string): void }) {
  const known = useApp((s) => s.settings.author);
  const [title, setTitle] = useState(''), [author, setAuthor] = useState(known), [binding, setB] = useState<Binding>('oxblood'), [border, setBorder] = useState<(typeof BORDERS)[number][0]>('strapwork');
  const make = async () => {
    const id = await during('Making it', () => bridge.create(toParts(newWorld(title.trim(), { author: author.trim(), binding, border }))));
    if (id) { if (author.trim() !== known) setSettings({ author: author.trim() }); onMake(id); }
  };
  return (
    <Modal onClose={onClose} width={560}>
      <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) void make(); }}>
        <h2>A new world</h2>
        <div className="col" style={{ gap: 18, marginTop: 14 }}>
          <Fld label="Its name" hint="You can change this whenever you like."><input className="line" style={{ fontSize: 24, fontFamily: 'var(--head)' }} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Fld>
          <Fld label="Your name, as it should appear on the title page"><input className="line" value={author} onChange={(e) => setAuthor(e.target.value)} /></Fld>
          <div><span className="fld"><span className="cap">Binding: {BINDINGS[binding].name.toLowerCase()}</span></span><div className="row" style={{ gap: 9, marginTop: 6 }}>{(Object.keys(BINDINGS) as Binding[]).map((b) => <button type="button" key={b} aria-label={BINDINGS[b].name} aria-pressed={b === binding} title={BINDINGS[b].name} onClick={() => setB(b)} className="swatch" style={{ '--l': BINDINGS[b].hex, outline: b === binding ? '2px solid var(--rubric)' : 'none' } as React.CSSProperties} />)}</div></div>
          <div><span className="fld"><span className="cap">Border of the title page</span></span><div className="borders">{BORDERS.map(([b, n]) => <button type="button" key={b} aria-label={n} title={n} aria-pressed={b === border} onClick={() => setBorder(b)}><img src={cutUrl(`frame-${b}`)} alt="" /></button>)}</div></div>
        </div>
        <div className="foot"><Btn onClick={onClose}>Cancel</Btn><Btn label type="submit" disabled={!title.trim()}>Begin</Btn></div>
      </form>
    </Modal>
  );
}
