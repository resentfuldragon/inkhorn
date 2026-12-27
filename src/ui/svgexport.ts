import { bridge } from '../store/bridge.ts';
import { toast } from '../store/app.ts';
import { loadImage } from '../store/world.ts';
import { fileName } from '../model/text.ts';
import garamond from '../assets/fonts/garamond.woff2?url';
import garamondI from '../assets/fonts/garamond-italic.woff2?url';
import fell from '../assets/fonts/fell.woff2?url';
import fellI from '../assets/fonts/fell-italic.woff2?url';
import fellSC from '../assets/fonts/fell-sc.woff2?url';
import great from '../assets/fonts/fell-great.woff2?url';
import pirata from '../assets/fonts/pirata.woff2?url';
import lombards from '../assets/fonts/lombards.woff2?url';

async function dataUrl(url: string): Promise<string> {
  const b = await (await fetch(url)).blob();
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(b); });
}
let css: Promise<string> | null = null;
export const fontCss = () => (css ??= (async () => (await Promise.all(([['Garamond', garamond, ''], ['Garamond', garamondI, 'font-style:italic;'], ['Fell', fell, ''], ['Fell', fellI, 'font-style:italic;'], ['Fell SC', fellSC, ''], ['Fell Great', great, ''], ['Pirata', pirata, ''], ['Lombards', lombards, '']] as const)
  .map(async ([f, u, x]) => `@font-face{font-family:'${f}';src:url(${await dataUrl(u)});${x}${f === 'Garamond' ? 'font-weight:400 800;' : ''}}`))).join('\n'))());

const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'font-family', 'font-size', 'font-style', 'font-weight', 'font-variant-caps', 'letter-spacing', 'text-anchor', 'paint-order', 'color', 'line-height', 'text-align', 'white-space', 'padding', 'background-color', 'display', 'object-fit', 'width', 'height', 'overflow', 'margin', 'border', 'font-variant-numeric', 'text-indent'];
/** Makes a drawing stand on its own: styles written in, fonts and pictures embedded. */
export async function standalone(src: SVGSVGElement, box: { x: number; y: number; w: number; h: number }, bg: string): Promise<string> {
  const out = src.cloneNode(true) as SVGSVGElement;
  const a = src.querySelectorAll<HTMLElement | SVGElement>('*'), b = out.querySelectorAll<HTMLElement | SVGElement>('*');
  a.forEach((el, i) => {
    if (el instanceof SVGDefsElement || el.closest('defs')) return;
    const s = getComputedStyle(el), html = el instanceof HTMLElement;
    let t = '';
    for (const p of PROPS) { if (!html && ['width', 'height', 'display', 'padding', 'margin', 'border', 'overflow'].includes(p)) continue; const v = s.getPropertyValue(p); if (v) t += `${p}:${v};`; }
    b[i].setAttribute('style', t);
  });
  out.querySelectorAll('.no-export').forEach((n) => n.remove());
  await Promise.all([...out.querySelectorAll('image, img')].map(async (n) => {
    const k = n.tagName.toLowerCase() === 'img' ? 'src' : 'href', u = n.getAttribute(k);
    if (u && !u.startsWith('data:')) try { n.setAttribute(k, await dataUrl(u)); } catch { n.remove(); }
  }));
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  for (const [k, v] of Object.entries({ x: box.x, y: box.y, width: box.w, height: box.h, fill: bg })) g.setAttribute(k, String(v));
  out.insertBefore(g, out.firstChild);
  const st = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  st.textContent = await fontCss();
  out.insertBefore(st, out.firstChild);
  out.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
  out.setAttribute('width', String(Math.round(box.w))); out.setAttribute('height', String(Math.round(box.h)));
  out.removeAttribute('style'); out.removeAttribute('class');
  return new XMLSerializer().serializeToString(out);
}
export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<Uint8Array> {
  const k = Math.min(scale, 12000 / Math.max(w, h));
  // a data: address, not blob:, so that embedded text boxes do not taint the canvas
  {
    const img = await loadImage(`data:image/svg+xml;base64,${btoa(Array.from(new TextEncoder().encode(svg), (c) => String.fromCharCode(c)).join(''))}`);
    const c = new OffscreenCanvas(Math.round(w * k), Math.round(h * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
  }
}
export const pageColour = () => getComputedStyle(document.documentElement).getPropertyValue('--solid').trim() || '#efe3c6';
/** Offers the drawing as a PNG picture or a scalable SVG. */
export async function saveDrawing(svg: SVGSVGElement, box: { x: number; y: number; w: number; h: number }, name: string) {
  const s = await standalone(svg, box, pageColour());
  const png = await svgToPng(s, box.w, box.h);
  const p = await bridge.saveFile(`${fileName(name)}.png`, [{ name: 'PNG picture', extensions: ['png'] }], png);
  if (p) toast(`Saved to ${p}`);
}
export async function saveSvg(svg: SVGSVGElement, box: { x: number; y: number; w: number; h: number }, name: string) {
  const p = await bridge.saveFile(`${fileName(name)}.svg`, [{ name: 'SVG drawing', extensions: ['svg'] }], await standalone(svg, box, pageColour()));
  if (p) toast(`Saved to ${p}`);
}
