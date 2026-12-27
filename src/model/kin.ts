import type { Id, Relation } from './types.ts';
const PARENT = /^(parent|mother|father|ancestor|adoptive (parent|mother|father)|step(mother|father))( of)?$/i, CHILD = /^(child|son|daughter|heir|descendant|adopted (child|son|daughter)|step(son|daughter|child))( of)?$/i;
const SPOUSE = /^(spouse|wife|husband|partner|consort|betrothed|widow|widower|ex-?(wife|husband)|former (wife|husband|spouse))( of)?$/i, SIB = /^(sibling|brother|sister|twin|half-?(brother|sister))( of)?$/i;
export interface Kin { parents: Map<Id, Set<Id>>; kids: Map<Id, Set<Id>>; mates: Map<Id, Set<Id>>; sibs: Map<Id, Set<Id>> }
/** Reads parents, children, marriages and siblings out of the relationships, whatever words were used for them. */
export function kinOf(rels: Relation[]): Kin {
  const k: Kin = { parents: new Map(), kids: new Map(), mates: new Map(), sibs: new Map() };
  const put = (m: Map<Id, Set<Id>>, a: Id, b: Id) => (m.get(a) ?? m.set(a, new Set()).get(a)!).add(b);
  for (const r of rels) {
    const l = r.label.trim(), b = r.back.trim();
    if (PARENT.test(l) || (CHILD.test(b) && !CHILD.test(l))) { put(k.kids, r.a, r.b); put(k.parents, r.b, r.a); }
    else if (CHILD.test(l) || PARENT.test(b)) { put(k.kids, r.b, r.a); put(k.parents, r.a, r.b); }
    else if (SPOUSE.test(l)) { put(k.mates, r.a, r.b); put(k.mates, r.b, r.a); }
    else if (SIB.test(l)) { put(k.sibs, r.a, r.b); put(k.sibs, r.b, r.a); }
  }
  return k;
}
export interface TreeNode { id: Id; gen: number; x: number }
export interface Union { parents: Id[]; kids: Id[] }
/** Sets a family out in rows by generation, each couple centred over their children. */
export function layTree(root: Id, k: Kin): { nodes: Map<Id, TreeNode>; unions: Union[] } {
  const gen = new Map<Id, number>([[root, 0]]), q = [root];
  while (q.length) {
    const i = q.shift()!, g = gen.get(i)!;
    for (const [m, d] of [[k.parents, -1], [k.kids, 1], [k.mates, 0], [k.sibs, 0]] as const) for (const j of m.get(i) ?? []) if (!gen.has(j)) { gen.set(j, g + d); q.push(j); }
  }
  const un = new Map<string, Union>();
  for (const [i] of gen) { const ps = [...(k.parents.get(i) ?? [])].filter((p) => gen.has(p)).sort(); if (ps.length) (un.get(ps.join()) ?? un.set(ps.join(), { parents: ps, kids: [] }).get(ps.join())!).kids.push(i); }
  for (const [i] of gen) for (const j of k.mates.get(i) ?? []) { const ps = [i, j].sort(); if (gen.get(i) === gen.get(j) && !un.has(ps.join())) un.set(ps.join(), { parents: ps, kids: [] }); }
  const unions = [...un.values()], rows = new Map<number, Id[][]>(), placed = new Set<Id>();
  // people joined by marriage or shared children stand together as one block
  for (const [i, g] of gen) {
    if (placed.has(i)) continue;
    const block: Id[] = [], st = [i]; placed.add(i);
    while (st.length) { const a = st.pop()!; block.push(a); for (const u of unions) if (u.parents.includes(a)) for (const b of u.parents) if (!placed.has(b) && gen.get(b) === g) { placed.add(b); st.push(b); } }
    (rows.get(g) ?? rows.set(g, []).get(g)!).push(block);
  }
  const x = new Map<Id, number>(), gens = [...rows.keys()].sort((a, b) => a - b);
  for (const g of gens) { let n = 0; for (const b of rows.get(g)!) { for (const i of b) x.set(i, n++); n += .35; } }
  const mean = (a: number[]) => a.reduce((p, c) => p + c, 0) / a.length;
  const settle = (g: number, want: (b: Id[]) => number | null) => {
    const bs = rows.get(g)!.map((b) => { const now = mean(b.map((i) => x.get(i)!)); return { b, t: want(b) ?? now }; }).sort((p, c) => p.t - c.t);
    let edge = -Infinity; const at: number[] = [];
    for (const { b, t } of bs) { const w = b.length, l = Math.max(edge + .3, t - (w - 1) / 2); at.push(l); edge = l + w - 1 + 1; }
    const slip = mean(bs.map(({ b, t }, i) => at[i] + (b.length - 1) / 2 - t)); // spread the push both ways
    bs.forEach(({ b }, i) => b.forEach((p, n) => x.set(p, at[i] - slip + n)));
    rows.set(g, bs.map((p) => p.b));
  };
  const up = (b: Id[]) => { const v = b.flatMap((i) => unions.filter((u) => u.kids.includes(i)).map((u) => mean(u.parents.map((p) => x.get(p)!)))); return v.length ? mean(v) : null; };
  const down = (b: Id[]) => { const v = unions.filter((u) => u.kids.length && u.parents.some((p) => b.includes(p))).map((u) => mean(u.kids.map((c) => x.get(c)!))); return v.length ? mean(v) : null; };
  for (let n = 0; n < 10; n++) { for (const g of gens) settle(g, up); for (const g of [...gens].reverse()) settle(g, down); }
  const min = Math.min(...x.values());
  return { nodes: new Map([...gen].map(([i, g]) => [i, { id: i, gen: g - gens[0], x: x.get(i)! - min }])), unions };
}
