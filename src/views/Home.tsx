import { useMemo, useState } from 'react';
import { edit, mediaUrl, today, useW } from '../store/world.ts';
import { go } from '../store/app.ts';
import { byOrder, clip, nodeTitle, num, plain, plural } from '../model/text.ts';
import { Btn, Choice, cutUrl, Lnk, Text } from '../ui/kit.tsx';
import { Rich } from '../ui/rich.tsx';
import { EntLink } from '../ui/fields.tsx';
import { NewEntryBtn } from './KindIndex.tsx';

export function Home() {
  const w = useW((x) => x);
  const m = w.meta;
  const set = (p: Partial<typeof m>, key: string) => edit('title page', (d) => { Object.assign(d.meta, p); }, { key });
  const recent = useMemo(() => Object.values(w.entries).sort((a, b) => b.updated - a.updated).slice(0, 7), [w.entries]);
  const scene = useMemo(() => Object.values(w.nodes).filter((n) => n.words).sort((a, b) => b.updated - a.updated)[0] ?? Object.values(w.nodes)[0], [w.nodes]);
  const loose = useMemo(() => Object.values(w.entries).filter((e) => !plain(e.body) && !e.epithet && !Object.keys(e.fields).length), [w.entries]);
  const front = Object.values(w.maps).sort(byOrder)[0];
  const [ask, setAsk] = useState(() => Math.random());
  const prompt = useMemo(() => {
    const some = Object.values(w.entries).filter((e) => w.kinds[e.kind]?.prompts?.length);
    if (!some.length) return null;
    const e = some[Math.floor(ask * some.length)], ps = w.kinds[e.kind].prompts!;
    return { e, q: ps[Math.floor(ask * 7919) % ps.length] };
  }, [ask, w.entries, w.kinds]);
  const done = Math.max(0, w.log[today()] ?? 0), empty = !Object.keys(w.entries).length;
  return (
    <div className="scroll"><div className="sheet"><div className="homegrid">
      <div>
        <TitleFrame title={m.title} border={m.border}>
          <Text area className="ttl" aria-label="World title" value={m.title} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} onChange={(v) => set({ title: v.replace(/\s*\n\s*/g, ' ') || 'Untitled' }, 'title')} />
          <Text area className="stl" aria-label="Subtitle" placeholder="a line beneath the title" value={m.subtitle} onChange={(v) => set({ subtitle: v }, 'sub')} />
          <Text className="aut" aria-label="Author" placeholder="your name" value={m.author} onChange={(v) => set({ author: v }, 'author')} />
        </TitleFrame>
        <div className="faint" style={{ marginTop: 6, fontSize: 16 }}><Choice label="Border" value={m.border ?? 'strapwork'} options={BORDERS} onChange={(border) => edit('title page', (d) => { d.meta.border = border; })} /></div>
      </div>
      <div className="margin" style={{ fontSize: 17.5 }}>
        {empty && <section><h4>Begin anywhere</h4><p className="dim" style={{ marginBottom: 12 }}>With a person, a place, a map, or the first line of the story. Type @ while writing to link a name to its page.</p>
          <div className="row wrap" style={{ gap: 9 }}><NewEntryBtn kind="character" /><NewEntryBtn kind="place" /><Btn onClick={() => go({ v: 'maps' })}>Draw a map</Btn><Btn onClick={() => go({ v: 'write' })}>Write</Btn></div></section>}
        <section><h4>About this world</h4><Rich short docKey="about" value={m.about} onChange={(v) => edit('about', (d) => { d.meta.about = v; }, { silent: true })} place="What is this world about? A paragraph is plenty." /></section>
        {scene && <section><h4>Last scene<span className="faint it" style={{ marginLeft: 'auto', fontSize: 16 }}>{num(done)} of {plural(m.dailyGoal, 'word')} today</span></h4><Lnk onClick={() => go({ v: 'write', id: scene.id })}>{nodeTitle(w, scene)}</Lnk><p className="dim">{clip(plain(scene.body).split('\n').filter(Boolean).pop() ?? scene.synopsis, 130) || 'Nothing written yet.'}</p></section>}
        {recent.length > 0 && <section><h4>Recently changed</h4><ul>{recent.map((e) => <li key={e.id}><EntLink id={e.id} /><span className="it faint">, {w.kinds[e.kind]?.name.toLowerCase()}</span></li>)}</ul></section>}
        {prompt && <section><h4>A question<button onClick={() => setAsk(Math.random())}>another</button></h4><p><EntLink id={prompt.e.id} />. {prompt.q}</p></section>}
        {loose.length > 0 && <section><h4>Still empty</h4><p>{loose.slice(0, 8).map((e, i) => <span key={e.id}>{i > 0 && ', '}<EntLink id={e.id} /></span>)}{loose.length > 8 && ` and ${loose.length - 8} more`}</p></section>}
        {front && <button className="plate" onClick={() => go({ v: 'map', id: front.id })}><MapThumb id={front.id} /><span className="cap">{front.name}</span></button>}
      </div>
    </div></div></div>
  );
}
export const BORDERS = [['strapwork', 'Strapwork'], ['knotwork', 'Knotwork'], ['whitevine', 'White vine']] as const;
const PANEL = { strapwork: [.205, .165, .8, .835], knotwork: [.2, .14, .795, .86], whitevine: [.2, .12, .83, .79] };
/** The title inside a printed border, set as large as its longest word and its length allow. */
function TitleFrame({ title, border = 'strapwork', children }: { title: string; border?: keyof typeof PANEL; children: React.ReactNode }) {
  const [x0, y0, x1, y1] = PANEL[border], wide = (x1 - x0) * 100 - 7, tall = (y1 - y0) * 140 * .56, long = Math.max(...title.split(/\s+/).map((x) => x.length), 1);
  let ts = Math.min(17, wide / (long * .46));
  while (ts > 5 && Math.ceil((title.length * .44 * ts) / wide) * ts > tall) ts -= .5;
  return <div className="titleframe"><img src={cutUrl(`frame-${border}`)} alt="" draggable={false} /><div style={{ left: `${x0 * 100}%`, top: `${y0 * 100}%`, right: `${100 - x1 * 100}%`, bottom: `${100 - y1 * 100}%`, '--ts': `${ts.toFixed(1)}cqw` } as React.CSSProperties}>{children}</div></div>;
}
/** Maps keep a small finished picture of themselves; until one exists, show their base or nothing. */
export function MapThumb({ id }: { id: string }) {
  const m = useW((w) => w.maps[id]), pic = useW((w) => w.media[`mapthumb-${id}`] ?? (m?.base ? w.media[m.base] : undefined));
  return <span className="engr" style={{ aspectRatio: `${m.w} / ${m.h}`, overflow: 'hidden' }}>{pic ? <img src={`${mediaUrl(pic)}?${pic.added}`} alt="" /> : null}</span>;
}
