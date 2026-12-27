import { useState } from 'react';
import { mediaUrl, useW } from '../store/world.ts';
import { Btn, Modal } from './kit.tsx';

/** Choose a picture already in the world, or fetch one from disk. */
export function PlatePicker({ onPick, onFile, onClose }: { onPick(id: string): void; onFile(): void; onClose(): void }) {
  const media = useW((w) => w.media);
  const [q, setQ] = useState('');
  const all = Object.values(media).filter((m) => !m.hidden && `${m.name} ${m.caption} ${m.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.added - a.added);
  return (
    <Modal onClose={onClose} width={760}>
      <h2>Choose a picture</h2>
      <div className="row" style={{ marginBottom: 16 }}><input className="line grow" placeholder="Search your pictures" value={q} onChange={(e) => setQ(e.target.value)} /><Btn onClick={onFile}>From a file…</Btn></div>
      {all.length ? <div className="plates" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', maxHeight: '54vh', overflow: 'auto', padding: 4 }}>{all.map((m) => <button key={m.id} className="plate" onClick={() => onPick(m.id)}><span className="engr"><img src={mediaUrl(m)} alt="" loading="lazy" /></span><span className="cap clip">{m.caption || m.name}</span></button>)}</div>
        : <p className="hint">{q ? 'No picture matches that.' : 'There are no pictures in this world yet.'}</p>}
      <div className="foot"><Btn onClick={onClose}>Cancel</Btn></div>
    </Modal>
  );
}
