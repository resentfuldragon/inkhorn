import type { Id, MNode, NodeKind, World } from './types.ts';
import { byOrder } from './text.ts';
import { uid } from './id.ts';
export const RANK: Record<NodeKind, number> = { part: 0, chapter: 1, scene: 2 };
export const kidsOf = (w: World, book: Id, parent: Id | null) => Object.values(w.nodes).filter((n) => n.book === book && (n.parent && w.nodes[n.parent] ? n.parent : null) === parent).sort(byOrder);
const settle = (a: MNode[]) => a.forEach((n, i) => { n.order = i; });
/** Moves a part, chapter or scene beside or into another. Works on a draft of the world; returns false if it can't go there. */
export function moveNode(w: World, id: Id, target: Id, where: 'before' | 'after' | 'in'): boolean {
  const n = w.nodes[id]; let t: MNode | undefined = w.nodes[target], side = where;
  if (!n || !t || id === target || n.book !== t.book) return false;
  for (let p: MNode | undefined = t; p; p = p.parent ? w.nodes[p.parent] : undefined) if (p.id === id) return false;
  if (side === 'in' && RANK[t.kind] >= RANK[n.kind]) side = 'after';
  // a chapter dropped on a scene goes beside that scene's chapter
  while (side !== 'in' && t.parent && w.nodes[t.parent] && RANK[w.nodes[t.parent].kind] >= RANK[n.kind]) { t = w.nodes[t.parent]; side = 'after'; }
  const parent = side === 'in' ? t.id : t.parent && w.nodes[t.parent] ? t.parent : null;
  const sib = kidsOf(w, n.book, parent).filter((x) => x.id !== id);
  sib.splice(side === 'in' ? sib.length : sib.findIndex((x) => x.id === t!.id) + (side === 'after' ? 1 : 0), 0, n);
  n.parent = parent;
  settle(sib);
  return true;
}
/** Adds a node after another, at the level its kind belongs to. */
export function placeAfter(w: World, n: MNode, after: Id | null): void {
  let a = after ? w.nodes[after] : undefined;
  w.nodes[n.id] = n;
  if (!a) { const sib = kidsOf(w, n.book, null).filter((x) => x.id !== n.id); n.parent = null; settle([...sib, n]); return; }
  if (RANK[a.kind] < RANK[n.kind] ) { n.parent = a.id; settle([...kidsOf(w, n.book, a.id).filter((x) => x.id !== n.id), n]); return; }
  while (RANK[a.kind] > RANK[n.kind] && a.parent && w.nodes[a.parent]) a = w.nodes[a.parent];
  n.parent = a.parent && w.nodes[a.parent] ? a.parent : null;
  const sib = kidsOf(w, n.book, n.parent).filter((x) => x.id !== n.id);
  sib.splice(sib.findIndex((x) => x.id === a!.id) + 1, 0, n);
  settle(sib);
}
/** A copy of a piece with everything inside it, put after the original. */
export function copyNode(w: World, id: Id, title: string): Id {
  const was = w.nodes[id], c: MNode = { ...plainCopy(was), id: uid(), title };
  placeAfter(w, c, id);
  const inside = (from: Id, to: Id) => { for (const k of kidsOf(w, was.book, from)) { const x: MNode = { ...plainCopy(k), id: uid(), parent: to }; w.nodes[x.id] = x; inside(k.id, x.id); } };
  inside(id, c.id);
  return c.id;
}
const plainCopy = (n: MNode): MNode => JSON.parse(JSON.stringify(n));
/** Moves one step up or down among siblings, or into the neighbouring chapter at the ends. */
export function nudge(w: World, id: Id, d: -1 | 1): boolean {
  const n = w.nodes[id]; if (!n) return false;
  const p = n.parent && w.nodes[n.parent] ? n.parent : null, sib = kidsOf(w, n.book, p), i = sib.findIndex((x) => x.id === id), o = sib[i + d];
  if (o) { sib[i] = o; sib[i + d] = n; settle(sib); return true; }
  if (!p) return false;
  const up = w.nodes[p], uncles = kidsOf(w, n.book, up.parent && w.nodes[up.parent] ? up.parent : null), q = uncles[uncles.findIndex((x) => x.id === p) + d];
  if (!q || RANK[q.kind] >= RANK[n.kind]) return false;
  const next = kidsOf(w, n.book, q.id); n.parent = q.id; settle(d > 0 ? [n, ...next] : [...next, n]); return true;
}
