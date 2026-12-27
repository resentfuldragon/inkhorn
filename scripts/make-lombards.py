"""Cuts a small font of Lombardic capitals from a plate in F. G. Delamotte's "The Book of Ornamental Alphabets" (London, 1879; public domain).
usage: python3 make-lombards.py <illo025.jpg> <out.woff2>   needs: potrace, pillow, numpy, scipy, fonttools, brotli"""
import re, subprocess, sys, tempfile, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen

ROWS = ['ABCDEFGHIJK', 'LMNOPQRSTU', 'VWXYZ']
SKIP = 'HTV'  # their old forms read as N, G and J today; headings fall back to the blackletter for these
src = Image.open(sys.argv[1]).convert('L')
K = 5
big = src.resize((src.width * K, src.height * K), Image.LANCZOS)
ink = nd.gaussian_filter(np.asarray(big, float), 2.4) < 118
# letters are found by the white gaps between them, row by row
rows = [s for s in nd.find_objects(nd.label(nd.binary_dilation(ink.sum(1) > 6, iterations=1))[0])]
rows = [r[0] for r in rows if r[0].stop - r[0].start > 60 * K]
assert len(rows) == 3, [(r.start, r.stop) for r in rows]
lab, n = nd.label(ink)
box = nd.find_objects(lab)
size = nd.sum(ink, lab, range(1, n + 1))
glyphs = {}
for r, letters in zip(rows, ROWS):
    parts = sorted(((b[1].start, b[1].stop, i + 1) for i, b in enumerate(box) if size[i] > 40 * K and b[0].start >= r.start - 4 and b[0].stop <= r.stop + 4))
    # join pieces that overlap sideways until there is one cluster per letter
    cl = [[a, b, {i}] for a, b, i in parts]
    while len(cl) > len(letters):
        g = [(cl[k + 1][0] - cl[k][1], k) for k in range(len(cl) - 1)]
        _, k = min(g)
        cl[k] = [cl[k][0], max(cl[k][1], cl[k + 1][1]), cl[k][2] | cl[k + 1][2]]
        del cl[k + 1]
    for ch, (a, b, ids) in zip(letters, cl):
        if ch not in SKIP: glyphs[ch] = (np.isin(lab[r], list(ids))[:, a:b], r)

def trace(m):
    m = np.pad(m, 12)
    with tempfile.TemporaryDirectory() as t:
        Image.fromarray(~m).convert('1').save(f'{t}/a.pbm')
        subprocess.run(['potrace', '-s', '-t', '60', '-a', '1.15', '-O', '0.6', '--flat', '-o', f'{t}/a.svg', f'{t}/a.pbm'], check=True)
        s = open(f'{t}/a.svg').read()
    d = re.search(r'<path d="([^"]+)"', s)[1]
    return d, m.shape

def draw(pen, d, k, ox, oy):
    """potrace writes only M/m l c z, relative after the first move, in tenths of a pixel"""
    toks = re.findall(r'[MmLlCcZz]|-?\d+(?:\.\d+)?', d)
    i, x, y, cmd, sx, sy, up = 0, 0., 0., None, 0., 0., False
    P = lambda a, b: (round(a * k + ox), round(b * k + oy))
    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]; i += 1
            if cmd in 'Zz':
                pen.closePath(); up = False; x, y = sx, sy; continue
        def num(n):
            global_i = [float(t) for t in toks[i:i + n]]
            return global_i
        if cmd in 'Mm':
            a, b = num(2); i += 2
            x, y = (a, b) if cmd == 'M' else (x + a, y + b)
            sx, sy = x, y
            pen.moveTo(P(x, y)); cmd = 'l' if cmd == 'm' else 'L'
        elif cmd in 'Ll':
            a, b = num(2); i += 2
            x, y = (a, b) if cmd == 'L' else (x + a, y + b); pen.lineTo(P(x, y))
        elif cmd in 'Cc':
            v = num(6); i += 6
            q = v if cmd == 'C' else [v[0] + x, v[1] + y, v[2] + x, v[3] + y, v[4] + x, v[5] + y]
            pen.curveTo(P(q[0], q[1]), P(q[2], q[3]), P(q[4], q[5])); x, y = q[4], q[5]

UPM, CAP = 1000, 700
fb = FontBuilder(UPM, isTTF=False)
names = ['.notdef', 'space'] + list(glyphs)
fb.setupGlyphOrder(names)
fb.setupCharacterMap({32: 'space', **{ord(c): c for c in glyphs}, **{ord(c.lower()): c for c in glyphs}})
cs, adv = {}, {}
for g in ('.notdef', 'space'):
    p = T2CharStringPen(300, None); cs[g] = p.getCharString(); adv[g] = (300, 0)
for c, (m, r) in glyphs.items():
    d, (h, w) = trace(m)
    ys = np.where(m.any(1))[0]
    # every capital is brought to one height; tails that hang below stay below
    top, bot = ys[0] + 12, ys[-1] + 13
    k = CAP / (bot - top) / 10
    p = T2CharStringPen(round((w - 24) * k * 10 + 60), None)
    draw(p, d, k, 30 - 12 * 10 * k, -(h - bot) * 10 * k)
    cs[c] = p.getCharString(); adv[c] = (round((w - 24) * k * 10 + 60), 30)
fb.setupCFF('InkhornLombards', {'FullName': 'Inkhorn Lombards', 'FamilyName': 'Inkhorn Lombards', 'Weight': 'Regular'}, cs, {})
fb.setupHorizontalMetrics(adv)
fb.setupHorizontalHeader(ascent=780, descent=-120)
fb.setupNameTable({'familyName': 'Inkhorn Lombards', 'styleName': 'Regular', 'copyright': 'Traced from plates published in 1879. Public domain.'})
fb.setupOS2(sTypoAscender=780, sTypoDescender=-120, usWinAscent=800, usWinDescent=140, sCapHeight=700)
fb.setupPost()
f = fb.font
f.flavor = 'woff2'
f.save(sys.argv[2])
print(len(glyphs), 'letters', os.path.getsize(sys.argv[2]), 'bytes')
