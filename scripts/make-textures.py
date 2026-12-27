"""Generates every surface texture used by Inkhorn. Run once; the results are committed.
   Requires numpy, scipy, pillow.  python3 scripts/make-textures.py"""
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree

OUT = Path(__file__).resolve().parent.parent / "src/assets/textures"
rng = np.random.default_rng(1623)


def cloud(h, w, beta=1.8, ax=1.0, ay=1.0, lo=0.0):
    """Seamless fractal noise: white noise shaped in the frequency domain is periodic by construction."""
    f = np.fft.fft2(rng.standard_normal((h, w)))
    fy, fx = np.fft.fftfreq(h)[:, None] * h * ay, np.fft.fftfreq(w)[None, :] * w * ax
    r = np.hypot(fx, fy)
    r[0, 0] = 1
    a = r ** (-beta / 1.0)
    a[r < lo] = 0
    a[0, 0] = 0
    n = np.fft.ifft2(f * a).real
    return (n - n.mean()) / n.std()


def save(a, name, q=82):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(OUT / name, quality=q, method=6)


def lerp(a, b, t):
    return a + (b - a) * t[..., None]


def paper(name, base, shade, fox, strength=1.0, fox_n=70, laid_k=1.0):
    """Rag paper from a mould: close laid lines, chain lines every 27 mm or so, uneven pulp, a few rusty spots."""
    n = 1024
    big, mid, fine = cloud(n, n, 2.1), cloud(n, n, 1.2), cloud(n, n, .3)
    yy, xx = np.mgrid[0:n, 0:n]
    wob = cloud(n, n, 2.4) * 1.1
    wire = np.sin(2 * np.pi * (yy + wob) / (n / 204)) * (.8 + .25 * mid)
    d = np.abs(((xx + 64 + cloud(n, n, 2.6) * 1.4) % 128) - 64)
    chain = np.exp(-(d / 1.5) ** 2) * 1.5 - np.exp(-(d / 7) ** 2) * .8
    t = np.clip(.34 + .15 * big + .07 * mid, 0, 1)
    img = lerp(np.array(base, float), np.array(shade, float), t)
    img += (fine * 1.7 + wire * 1.5 * laid_k + chain * 2.6 * laid_k)[..., None] * strength
    fib = Image.new("L", (n, n), 0)
    dr = ImageDraw.Draw(fib)
    for _ in range(520):
        x, y, a, l = *rng.uniform(0, n, 2), rng.uniform(0, 2 * np.pi), rng.uniform(4, 20)
        pts, k = [], rng.uniform(-.12, .12)
        for s in range(8):
            pts.append((x, y))
            x += np.cos(a) * l / 8
            y += np.sin(a) * l / 8
            a += k
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                dr.line([(p[0] + ox, p[1] + oy) for p in pts], fill=int(rng.uniform(20, 95)))
    img -= (np.asarray(fib, float) / 255 * 22)[..., None] * strength
    m = np.zeros((n, n))
    warp = cloud(n, n, 1.1)
    for _ in range(fox_n):
        cx, cy = rng.uniform(0, n, 2)
        r = rng.gamma(1.1, 3.0) + .8
        dx = np.abs(xx - cx); dx = np.minimum(dx, n - dx)
        dy = np.abs(yy - cy); dy = np.minimum(dy, n - dy)
        m = np.maximum(m, np.clip(1.1 - np.hypot(dx, dy) / r - .3 * warp, 0, 1) * rng.uniform(.1, .5))
    img = lerp(img, np.array(fox, float), m)
    save(img, name, 86)


def edges(name, colour, strength, seed):
    """Handled margins: thumbed, damp-stained edges with a hard brown tide line here and there. Cut in nine by CSS so it fits any page."""
    global rng
    rng = np.random.default_rng(seed)
    n = 1200
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    e = np.minimum.reduce([xx, yy, n - 1 - xx, n - 1 - yy])
    w1, w2, w3 = cloud(n, n, 1.7), cloud(n, n, 1.0), cloud(n, n, .5)
    grime = np.clip(1 - (e + 13 * w1 + 5 * w2) / 46, 0, 1) ** 2.1 * (.62 + .2 * w2)
    # two damp stains creeping in from the corners; each dried with a dark rim
    tide = np.zeros((n, n))
    for cx, cy, r in ((n * 1.0, n * 1.02, 250), (-20, -30, 150)):
        q = np.hypot(xx - cx, (yy - cy) * 1.15) + 30 * w1 + 7 * w2
        body = np.clip((r - q) / 26, 0, 1) * .20
        rim = np.exp(-((q - r + 6) / 5.5) ** 2) * (.36 + .16 * w2)
        tide = np.maximum(tide, body + np.clip(rim, 0, 1))
    a = np.clip((grime + tide) * strength + w3 * .01, 0, 1)
    out = np.dstack([np.full((n, n), c) for c in colour] + [a * 255])
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA").save(OUT / name, quality=55, alpha_quality=78, method=6)


def sugar():
    """The coarse blue-grey wrapping paper booksellers used for unbound sheets."""
    n = 768
    img = np.array([117, 131, 140.]) + (cloud(n, n, 1.6) * 4 + cloud(n, n, .25) * 4.5)[..., None]
    f = Image.new("RGB", (n, n), (128, 128, 128))
    d = ImageDraw.Draw(f)
    for _ in range(2600):
        x, y, a, l = *rng.uniform(0, n, 2), rng.uniform(0, 6.28), rng.uniform(3, 15)
        c = [(166, 170, 172), (70, 84, 96), (150, 120, 104), (196, 194, 184)][rng.choice(4, p=[.4, .42, .08, .1])]
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                d.line([x + ox, y + oy, x + ox + np.cos(a) * l, y + oy + np.sin(a) * l], fill=c)
    img += (np.asarray(f, float) - 128) * .34
    save(img, "sugar.webp", 72)


def leather():
    """Pebbled calf grain, stored as neutral grey so CSS can tint it to any binding colour."""
    n, k = 768, 5200
    p = rng.uniform(0, n, (k, 2))
    tiled = np.concatenate([p + [dx * n, dy * n] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    yy, xx = np.mgrid[0:n, 0:n]
    q = np.stack([xx, yy], -1).reshape(-1, 2) + np.stack([cloud(n, n, 1.6), cloud(n, n, 1.6)], -1).reshape(-1, 2) * 1.6
    d, _ = cKDTree(tiled).query(q, k=2)
    h = np.tanh((d[:, 1] - d[:, 0]).reshape(n, n) / 2.6) * 1.0 + cloud(n, n, .7) * .07 + cloud(n, n, 2) * .10
    gx, gy = np.roll(h, 1, 1) - np.roll(h, -1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0)
    light = 150 - gx * 30 - gy * 38 + (h - .7) * 34 + cloud(n, n, 2.0) * 9
    save(np.repeat(light[..., None], 3, 2), "leather.webp", 78)


paper("vellum.webp", (232, 230, 219), (219, 214, 198), (176, 128, 78), fox_n=34)
paper("foxed.webp", (222, 209, 179), (200, 182, 145), (140, 88, 46), 1.25, fox_n=130)
paper("candle.webp", (33, 31, 28), (25, 23, 21), (46, 37, 28), .5, fox_n=26)
edges("edge.webp", (112, 74, 36), .8, 11)
sugar()
leather()
for f in sorted(OUT.iterdir()): print(f.name, f.stat().st_size // 1024, "KB")
