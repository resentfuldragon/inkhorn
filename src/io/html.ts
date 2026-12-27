import { esc } from '../model/text.ts';
import { notesFor, toHtml, type Block } from './blocks.ts';
import type { Doc, Section } from './docs.ts';
import { b64, type Pics } from './pics.ts';
import garamond from '../assets/fonts/garamond.woff2?url';
import garamondI from '../assets/fonts/garamond-italic.woff2?url';
import fell from '../assets/fonts/fell.woff2?url';
import fellI from '../assets/fonts/fell-italic.woff2?url';
import fellSC from '../assets/fonts/fell-sc.woff2?url';
import great from '../assets/fonts/fell-great.woff2?url';
import pirata from '../assets/fonts/pirata.woff2?url';
import courier from '../assets/fonts/courier.woff2?url';
import courierI from '../assets/fonts/courier-italic.woff2?url';
import courierB from '../assets/fonts/courier-bold.woff2?url';

const abs = (u: string) => new URL(u, location.href).href;
const data = async (u: string) => `data:font/woff2;base64,${b64(new Uint8Array(await (await fetch(u)).arrayBuffer()))}`;
const FACES: [string, string, string][] = [['Garamond', garamond, 'font-weight:400 800'], ['Garamond', garamondI, 'font-weight:400 800;font-style:italic'], ['Fell', fell, ''], ['Fell', fellI, 'font-style:italic'], ['Fell SC', fellSC, ''], ['Fell Great', great, ''], ['Pirata', pirata, '']];
const COURIER: [string, string, string][] = [['Courier Prime', courier, ''], ['Courier Prime', courierI, 'font-style:italic'], ['Courier Prime', courierB, 'font-weight:700']];
const faces = async (l: typeof FACES, embed: boolean) => (await Promise.all(l.map(async ([f, u, x]) => `@font-face{font-family:'${f}';src:url(${embed ? await data(u) : abs(u)}) format('woff2');${x}}`))).join('');

export type PageSize = 'trade' | 'pocket' | 'a5' | 'a4' | 'letter';
export const PAGES: Record<PageSize, { name: string; size: string; m: [string, string, string, string]; pt: number }> = {
  trade: { name: 'Trade paperback, 6 × 9 in', size: '6in 9in', m: ['0.8in', '0.68in', '0.85in', '0.8in'], pt: 11.5 }, pocket: { name: 'Pocket, 5 × 8 in', size: '5in 8in', m: ['0.7in', '0.58in', '0.75in', '0.7in'], pt: 10.75 },
  a5: { name: 'A5', size: '148mm 210mm', m: ['19mm', '16mm', '20mm', '19mm'], pt: 11 }, a4: { name: 'A4', size: '210mm 297mm', m: ['26mm', '30mm', '28mm', '34mm'], pt: 12 }, letter: { name: 'US Letter', size: '8.5in 11in', m: ['1in', '1.15in', '1.1in', '1.3in'], pt: 12 },
};
export interface PdfOpts { page: PageSize; look: 'book' | 'manuscript'; contents: boolean; caps: boolean }

const q = (s: string) => `"${s.replace(/["\\]/g, '\\$&').replace(/\n/g, ' ')}"`;
const BODY = `h1,h2,h3,h4,h5,h6{font-weight:400;font-family:Fell,Garamond,serif;break-after:avoid;margin:1.3em 0 .4em;line-height:1.15;text-align:left}h2{font-size:1.45em}h3{font-size:1.18em;font-style:italic}h4,h5,h6{font-size:1em;font-style:italic}
p{margin:0;orphans:2;widows:2}p+p{text-indent:1.35em}blockquote{margin:.8em 1.4em;font-style:italic}ul,ol{margin:.6em 0;padding-left:1.7em}ul{list-style:'❧  '}ul.flat{list-style:none;margin:.3em 0 .6em;padding-left:1.2em}.flat>li{text-indent:-1.2em;margin-bottom:.1em}li p+p{text-indent:0}
.orn{text-align:center;margin:1em 0;text-indent:0;break-after:avoid;font-size:1.1em}figure{margin:1.1em auto;text-align:center;break-inside:avoid}figure img{max-width:100%;max-height:6.6in}figure[data-align=left]{float:left;max-width:45%;margin:.3em 1.2em .5em 0}figure[data-align=right]{float:right;max-width:45%;margin:.3em 0 .5em 1.2em}figcaption{font-style:italic;font-size:.92em;margin-top:.35em}
table{border-collapse:collapse;width:100%;margin:.8em 0;font-size:.95em}td,th{border:.5pt solid #17130d;padding:.2em .5em;vertical-align:top;text-align:left}th{font-weight:400;font-variant-caps:small-caps}td p+p{text-indent:0}pre{font:.85em 'Courier Prime',monospace;white-space:pre-wrap;margin:.8em 0}code{font:.88em 'Courier Prime',monospace}mark{background:#f0dca4;color:inherit}a{color:inherit}.fn{text-decoration:none}sup{font-size:.7em;line-height:0}.notes{margin-top:1.6em;font-size:.88em;clear:both}.notes::before{content:'';display:block;width:22%;border-top:.6pt solid #17110b;margin-bottom:.5em;break-after:avoid}.notes p{text-indent:0!important;margin:0 0 .15em}.notes a{text-decoration:none;font-size:.8em;vertical-align:.35em;line-height:0;margin-right:.15em}`;
const facts = (s: Section) => (s.facts?.length ? `<div class="facts">${s.facts.map(([k, v]) => `<p><b>${esc(k)}</b> ${esc(v).replace(/\n/g, '<br>')}</p>`).join('')}</div>` : '');
const figure = (pics: Pics, src: (id: string) => string, xml = false) => (b: Extract<Block, { k: 'img' }>) => { const p = pics.get(b.media); return p ? `<figure data-align="${esc(b.align ?? 'center')}"><img src="${esc(src(b.media))}" alt="${esc(p.name)}"${xml ? '/' : ''}>${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>` : ''; };
const lines = (s: string) => esc(s).replace(/\n/g, '<br>');

/** HTML laid out for the printing press inside the app. `folios` are page numbers found on a first pass. */
export async function printHtml(d: Doc, pics: Pics, o: PdfOpts, folios?: Map<number, number>): Promise<string> {
  const ms = o.look === 'manuscript', P = PAGES[ms && !['a4', 'letter'].includes(o.page) ? 'letter' : o.page], uri = new Map([...pics].map(([k, p]) => [k, `data:${p.type};base64,${b64(p.data)}`]));
  const h = { img: figure(pics, (id) => uri.get(id)!), hr: `<p class="orn">${ms ? '#' : '❦'}</p>`, shift: 1, mention: (r: { t: string }) => esc(r.t) }, guide = d.kind === 'guide', many = d.sections.length > 1;
  const surname = d.author.trim().split(/\s+/).pop() ?? '', short = d.title.replace(/^(the|a|an) /i, '').split(/\s+/).slice(0, 3).join(' ').toUpperCase(), [t, r, b, l] = ms ? ['1in', '1in', '1in', '1in'] : P.m;
  const head = ms ? `@page{size:${P.size};margin:1in;@top-right{content:${q(`${surname ? `${surname} / ` : ''}${short} / `)} counter(page);font:12pt 'Courier Prime';vertical-align:middle}}@page front{@top-right{content:none}}`
    : `@page{size:${P.size};margin:${t} ${r} ${b} ${l};@bottom-center{content:counter(page);font:${P.pt}pt Garamond;font-feature-settings:'onum';vertical-align:top;padding-top:.16in}}
@page:left{margin-left:${r};margin-right:${l};@top-center{content:${q(d.author || d.title)};font:italic ${P.pt * .92}pt Garamond;vertical-align:bottom;padding-bottom:.14in}}@page:right{@top-center{content:${q(d.title)};font:italic ${P.pt * .92}pt Garamond;vertical-align:bottom;padding-bottom:.14in}}
@page front{@top-center{content:none}@bottom-center{content:none}}`;
  const css = `${await faces([...FACES, ...COURIER], false)}${head}
html{font:${ms ? "12pt/2 'Courier Prime',monospace" : `${P.pt}pt/${guide ? 1.36 : 1.42} Garamond,serif`};font-feature-settings:${ms ? 'normal' : "'onum','liga','kern'"};color:#17110b;hyphens:${ms ? 'manual' : 'auto'}}body{margin:0;text-align:${ms ? 'left' : 'justify'}}${BODY}
.front{page:front;break-after:page;text-align:center}.title{padding-top:${ms ? '2.6in' : '26%'}}.title h1{font:${guide ? "46pt/.98 Pirata" : "33pt/1.06 'Fell Great'"},serif;margin:0;text-align:center}.title.g h1::first-letter,.guide .op h1::first-letter{color:#a92314}.title .st{font-style:italic;font-size:1.3em;margin:.5em 0 0;text-indent:0}.title .by{font-size:1.25em;margin-top:2.6em;text-indent:0}.title .sw{margin:1.3em auto;width:40%;display:block}
.ded{padding-top:32%;font-style:italic;font-size:1.1em}.ded p{text-indent:0;margin-bottom:2em}.toc{page:front;break-after:page}.toc h1{font:${guide ? '2.2em Pirata' : '1.7em Fell'},serif;text-align:center;margin:0 0 1.2em}.toc a{display:flex;text-decoration:none;align-items:baseline;break-inside:avoid;margin:.1em 0}.toc a.s{padding-left:1.4em;font-size:.95em}.toc a.pt{font-family:${guide ? 'Fell' : "'Fell SC'"};margin-top:.7em}.toc i{flex:1;min-width:1em;margin:0 .35em;border-bottom:1pt dotted #8a7455}
section.pg{break-before:page}section.pg.one{break-before:auto}.op{text-align:center;padding-top:${ms ? '2.4in' : guide ? '4%' : '15%'};margin-bottom:${ms ? '1em' : '1.7em'};break-after:avoid}.op h1{font:${ms ? "12pt/2 'Courier Prime'" : guide ? '2.7em/1 Pirata,serif' : '1.95em/1.12 Fell,serif'};margin:0;text-align:center}.op .lb{font:${ms ? 'inherit' : "1.05em 'Fell SC'"};letter-spacing:.06em;margin:0 0 .5em;text-indent:0}.op .sb{font-style:italic;text-indent:0;margin-top:.3em}.op.part{padding-top:36%}
${ms ? 'p+p,p{text-indent:.5in}.op p,.orn,.front p{text-indent:0}h2,h3,h4{font:inherit}' : ''}
${o.caps && !ms ? `.open>p:first-child::first-letter{font:3.25em/.76 'Fell Great';float:left;padding:.07em .07em 0 0;color:#a92314}` : ''}
.en{margin-top:1.5em}.en>h2{font:1.95em/1 Pirata,serif;margin:0}.en>.ep{font-style:italic;margin:.1em 0 .5em;text-indent:0;color:#463e32}.en .pt{float:right;width:34%;margin:.2em 0 .6em 1.1em}.en .pt img{width:100%;border:.8pt solid #17130d;box-sizing:border-box}.en>h2,.en>.ep{break-after:avoid}.facts{margin:.4em 0 .7em;font-size:.95em}.facts p{margin:0 0 .12em;padding-left:1.2em;text-indent:-1.2em;text-align:left}.facts p:nth-child(-n+2){break-after:avoid}.facts b{font:italic 1em Fell,serif;color:#a92314;margin-right:.35em}.en::after{content:'';display:block;clear:right}`;
  let n = 0;
  const body = d.sections.map((s, i) => {
    const id = `s${i}`, k = notesFor(id), inner = toHtml(s.blocks, { ...h, note: k.note }) + k.list();
    if (s.level > 1) return `<section class="en" id="${id}"><h2>${esc(s.title)}</h2>${s.sub ? `<p class="ep">${esc(s.sub)}</p>` : ''}${s.pic && uri.has(s.pic) ? `<div class="pt"><img src="${uri.get(s.pic)}" alt=""></div>` : ''}${facts(s)}${inner}</section>`;
    return `<section class="pg${n++ ? '' : ' one'}" id="${id}">${s.quiet ? '' : `<div class="op${s.part ? ' part' : ''}">${s.label ? `<p class="lb">${esc(s.label)}</p>` : ''}${s.title ? `<h1>${esc(s.title)}</h1>` : ''}${s.sub ? `<p class="sb">${esc(s.sub)}</p>` : ''}</div>`}${s.pic && uri.has(s.pic) ? `<figure><img src="${uri.get(s.pic)}" alt="" style="max-height:3.6in"></figure>` : ''}${facts(s)}<div class="open">${inner}</div></section>`;
  }).join('\n');
  const sw = '<svg class="sw" viewBox="0 0 260 9"><path d="M0 4.500C60 4.300 92 3.700 122 2.200 126 1.200 128 .4 130 .2c2 .2 4 1 8 2 30 1.500 62 2.100 122 2.300-60 .2-92 .8-122 2.300-4 1-6 1.800-8 2-2-.2-4-1-8-2C92 5.300 60 4.700 0 4.500z"/></svg>';
  const front = `<div class="front title${guide ? ' g' : ''}">${ms ? `<p>${esc(d.title.toUpperCase())}</p>${d.subtitle ? `<p>${esc(d.subtitle)}</p>` : ''}<p>by</p><p>${esc(d.author)}</p>` : `<h1>${esc(d.title)}</h1>${d.subtitle ? `<p class="st">${esc(d.subtitle)}</p>` : ''}${sw}${d.author ? `<p class="by">${esc(d.author)}</p>` : ''}`}</div>`;
  const ded = d.dedication || d.epigraph ? `<div class="front ded">${[d.dedication, d.epigraph].filter(Boolean).map((x) => `<p>${lines(x!)}</p>`).join('')}</div>` : '';
  const toc = o.contents && many ? `<div class="toc"><h1>Contents</h1>${d.sections.map((s, i) => (s.level > 1 && !guide ? '' : `<a href="#s${i}" class="${s.level > 1 ? 's' : s.part || guide ? 'pt' : ''}"><span>${esc([s.label, s.title].filter(Boolean).join('. '))}</span><i></i><span>${folios?.get(i) ?? ''}</span></a>`)).join('')}</div>` : '';
  const about = d.about ? `<div class="front" style="text-align:left;padding-top:12%">${toHtml(d.about, h)}</div>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>${css}</style></head><body>${many || d.kind === 'book' ? front + ded + about + toc : ''}<main${guide ? ' class="guide"' : ''}>${body}</main></body></html>`;
}

/** A single web page that carries its own type and pictures. */
export async function webPage(d: Doc, pics: Pics): Promise<string> {
  const uri = new Map([...pics].map(([k, p]) => [k, `data:${p.type};base64,${b64(p.data)}`])), ids = new Map(d.sections.map((s, i) => [s.id, i])), guide = d.kind === 'guide';
  const h = { img: figure(pics, (id) => uri.get(id)!), hr: '<p class="orn">❦</p>', shift: 1, mention: (r: { t: string; id?: string }) => (ids.has(r.id) ? `<a href="#s${ids.get(r.id)}">${esc(r.t)}</a>` : esc(r.t)) };
  const css = `${await faces(FACES, true)}html{background:#1b2a47;color:#17130d;font:clamp(17px,1.15vw + 11px,21px)/1.5 Garamond,Georgia,serif;font-feature-settings:'onum','kern'}body{margin:0 auto;max-width:36em;padding:8vh 2.4em 14vh;background:#e9e6da;box-shadow:0 0 40px #0008;min-height:100vh;box-sizing:border-box}${BODY}header{text-align:center;margin-bottom:3em}header h1{font:${guide ? '4em/.95 Pirata' : "2.7em/1.05 'Fell Great'"},serif;text-align:center;margin:0}${guide ? 'header h1::first-letter,section>h1::first-letter{color:#a92314}' : ''}header p{text-indent:0!important;font-style:italic;margin-top:.5em}nav{margin:2em 0 4em;columns:2 15em;column-gap:2.6em}nav a{display:block;text-decoration:none;color:inherit;border-bottom:1px solid #b8281a55;padding:.1em 0}nav a:hover{color:#a92314}nav a.s{padding-left:1.4em}section{margin-top:4em;clear:both}section.en{margin-top:2.2em}section>h1{font:${guide ? '2.8em/1 Pirata' : '1.9em/1.12 Fell'},serif;text-align:center;margin-bottom:.8em}section>h2{margin:0;${guide ? 'font:2em/1 Pirata,serif' : 'font-size:1.5em'}}.lb{text-align:center;font-family:'Fell SC';margin:0;text-indent:0!important}.ep{font-style:italic;color:#463e32;text-indent:0!important}.pt{float:right;width:34%;margin:.3em 0 .6em 1.2em}.pt img{width:100%;border:1.5px solid #17130d;box-sizing:border-box}.facts{font-size:.95em;margin-bottom:.8em}.facts p{margin:0 0 .15em;padding-left:1.2em;text-indent:-1.2em!important;text-align:left}.facts b{font:italic 1em Fell,serif;color:#a92314;margin-right:.35em}section a{color:inherit;text-decoration-color:#a92314;text-underline-offset:3px}figure img{max-height:80vh}`;
  const nav = d.sections.length > 1 ? `<nav>${d.sections.map((s, i) => `<a href="#s${i}"${s.level > 1 ? ' class="s"' : ''}>${esc([s.label, s.title].filter(Boolean).join('. ') || '❦')}</a>`).join('')}</nav>` : '';
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)}</title><style>${css}</style></head><body><header><h1>${esc(d.title)}</h1>${d.subtitle ? `<p>${esc(d.subtitle)}</p>` : ''}${d.author ? `<p>${esc(d.author)}</p>` : ''}</header>${d.dedication ? `<p class="orn"><em>${lines(d.dedication)}</em></p>` : ''}${d.epigraph ? `<blockquote><p>${lines(d.epigraph)}</p></blockquote>` : ''}${d.about ? toHtml(d.about, h) : ''}${nav}${d.sections.map((s, i) => `<section id="s${i}"${s.level > 1 ? ' class="en"' : ''}>${s.label ? `<p class="lb">${esc(s.label)}</p>` : ''}${s.title && !s.quiet ? `<h${Math.min(2, s.level)}>${esc(s.title)}</h${Math.min(2, s.level)}>` : ''}${s.sub ? `<p class="ep">${esc(s.sub)}</p>` : ''}${s.pic && uri.has(s.pic) ? `<div class="pt"><img src="${uri.get(s.pic)}" alt=""></div>` : ''}${facts(s)}${((k) => toHtml(s.blocks, { ...h, note: k.note }) + k.list())(notesFor(`s${i}`))}</section>`).join('\n')}</body></html>`;
}
