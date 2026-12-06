"""Procedural ink-wash (수묵담채) painter used to make the 경상 scene backgrounds.
All output is original, generated from noise + hand-placed shapes. No external images."""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2048, 960


def hexc(h):
    if not isinstance(h, str):
        return np.asarray(h, np.float32)
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def mix(a, b, t):
    return hexc(a) * (1 - t) + hexc(b) * t


def noise(w, h, scale, octaves=4, seed=0, persistence=0.5):
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for _ in range(octaves):
        sw, sh = max(2, int(w / scale)), max(2, int(h / scale))
        a = r.random((sh, sw)).astype(np.float32)
        out += np.asarray(Image.fromarray(a, 'F').resize((w, h), Image.BICUBIC)) * amp
        tot += amp
        amp *= persistence
        scale = max(1.5, scale / 2)
    out /= tot
    out = (out - out.min()) / (out.max() - out.min() + 1e-6)
    return out


def noise_aniso(w, h, sx, sy, octaves=4, seed=0):
    """Horizontally stretched noise for mist / grain strokes."""
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for _ in range(octaves):
        a = r.random((max(2, int(h / sy)), max(2, int(w / sx)))).astype(np.float32)
        out += np.asarray(Image.fromarray(a, 'F').resize((w, h), Image.BICUBIC)) * amp
        tot += amp
        amp *= .5
        sx, sy = max(1.5, sx / 2), max(1.5, sy / 2)
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-6)


def fbm1(n, scale, octaves=5, seed=0):
    r = np.random.default_rng(seed)
    x = np.arange(n, dtype=np.float32)
    out = np.zeros(n, np.float32)
    amp, tot = 1.0, 0.0
    for _ in range(octaves):
        k = max(2, int(n / scale) + 2)
        pts = r.random(k).astype(np.float32)
        xs = np.linspace(0, n, k)
        idx = np.clip(np.searchsorted(xs, x) - 1, 0, k - 2)
        t = (x - xs[idx]) / (xs[idx + 1] - xs[idx])
        t = t * t * (3 - 2 * t)
        out += (pts[idx] * (1 - t) + pts[idx + 1] * t) * amp
        tot += amp
        amp *= .5
        scale /= 2
    return out / tot


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


class Canvas:
    def __init__(self, top, bottom, seed=0):
        t = (YY / H)[..., None]
        self.a = hexc(top) * (1 - t) + hexc(bottom) * t
        self.seed = seed

    def comp(self, mask, color, alpha=1.0):
        m = np.clip(mask * alpha, 0, 1)[..., None]
        c = hexc(color) if isinstance(color, str) else color
        self.a = self.a * (1 - m) + c * m

    def add(self, mask, color, alpha=1.0):
        m = np.clip(mask * alpha, 0, 1)[..., None]
        c = hexc(color) if isinstance(color, str) else color
        self.a = 1 - (1 - self.a) * (1 - c * m)  # screen

    def mul(self, mask, color, alpha=1.0):
        m = np.clip(mask * alpha, 0, 1)[..., None]
        c = hexc(color) if isinstance(color, str) else color
        self.a = self.a * (1 - m + c * m)

    # ---------- landscape layers ----------
    def ridge(self, base, amp, scale, color, seed, soft=3.0, ink=None, tex=.18, peak=1.0, x0=0, x1=W,
              fade_bottom=None, edge=None):
        h = fbm1(W, scale, 6, seed)
        h = (h - h.min()) / (h.max() - h.min() + 1e-6)
        h = h ** peak
        line = base - h * amp
        if x0 > 0 or x1 < W:
            win = smooth(x0 - 80, x0 + 80, XX[0]) * (1 - smooth(x1 - 80, x1 + 80, XX[0]))
            line = base - (base - line) * win
        d = YY - line[None, :]
        mask = smooth(-soft, soft, d)
        n = noise(W, H, 90, 5, seed + 7)
        col = hexc(color)[None, None, :] * (1 - tex / 2 + tex * n[..., None])
        if fade_bottom is not None:
            y0, y1, fc = fade_bottom
            f = smooth(y0, y1, YY)[..., None]
            col = col * (1 - f) + hexc(fc) * f
        self.comp(mask, col)
        if ink:
            # dry-brush ink accent along the crest and ragged texture strokes below it
            st = noise_aniso(W, H, 6, 40, 3, seed + 11)
            band = np.exp(-np.clip(d, 0, None) / (edge or 22)) * mask
            self.comp(band * smooth(.35, .8, st), ink, .55)
        return line

    def mist(self, yc, th, color, alpha=.7, seed=0, stretch=380):
        n = noise_aniso(W, H, stretch, 40, 4, seed)
        band = np.exp(-((YY - yc) / th) ** 2)
        self.comp(band * (.35 + .65 * n), color, alpha)

    def glow(self, cx, cy, r, color, alpha=.6):
        d = np.sqrt((XX - cx) ** 2 + (YY - cy) ** 2) / r
        self.add(np.exp(-d * d), color, alpha)

    def rays(self, cx, cy, color, alpha=.18, n=7, seed=0, spread=(.9, 2.2)):
        r = np.random.default_rng(seed)
        ang = np.arctan2(YY - cy, XX - cx)
        dist = np.sqrt((XX - cx) ** 2 + (YY - cy) ** 2)
        m = np.zeros_like(XX)
        for _ in range(n):
            a = r.uniform(*spread)
            wdt = r.uniform(.02, .06)
            m += np.exp(-((ang - a) / wdt) ** 2) * r.uniform(.4, 1)
        m *= np.exp(-dist / 1300)
        self.add(np.clip(m, 0, 1), color, alpha)

    def paper(self, strength=.06, seed=99):
        n = noise(W, H, 3, 2, seed)
        fib = noise_aniso(W, H, 60, 2, 2, seed + 1)
        g = 1 - strength / 2 + strength * (.6 * n + .4 * fib)
        self.a *= g[..., None]

    def vignette(self, s=.45, color='#0d1c24'):
        d = np.sqrt(((XX - W / 2) / (W * .62)) ** 2 + ((YY - H / 2) / (H * .7)) ** 2)
        self.comp(smooth(.55, 1.25, d), color, s)

    def grade(self, lift='#0f2530', amt=.06):
        self.a = self.a * (1 - amt) + hexc(lift) * amt

    def save(self, path, q=86):
        img = Image.fromarray((np.clip(self.a, 0, 1) * 255).astype(np.uint8))
        img.save(path, quality=q, optimize=True, progressive=True)
        return img


# ---------- mask drawing helpers (PIL) ----------

def layer():
    im = Image.new('L', (W, H), 0)
    return im, ImageDraw.Draw(im)


def to_mask(im, blur=1.0):
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, np.float32) / 255


def textured(c, mask, color, seed, tex=.25, scale=14, shade=None):
    n = noise(W, H, scale, 3, seed)
    col = hexc(color)[None, None, :] * (1 - tex / 2 + tex * n[..., None])
    if shade is not None:
        col = col * (1 - shade[..., None]) + col * .55 * shade[..., None]
    c.comp(mask, col)


def pine(c, x, base, h, color, seed, lean=0.0, ink='#16262a', tiers=None, spread=1.0, trunk='#3b3430'):
    r = np.random.default_rng(seed)
    im, d = layer()
    pts = []
    for i in range(14):
        t = i / 13
        pts.append((x + math.sin(t * 2.4 + seed) * h * .04 + lean * h * t, base - h * t))
    for i in range(len(pts) - 1):
        wdt = max(2, int(h * .03 * (1 - i / 16) + 2))
        d.line([pts[i], pts[i + 1]], fill=255, width=wdt)
    imb, db = layer()
    im2, d2 = layer()
    im3, d3 = layer()
    tiers = tiers or int(r.integers(5, 8))
    for k in range(tiers):
        t = .42 + .56 * k / max(1, tiers - 1) + r.uniform(-.03, .03)
        t = min(t, .99)
        i = min(12, int(t * 13))
        px, py = pts[i]
        side = (1 if (k + seed) % 2 else -1) if k < tiers - 1 else 0
        L = h * r.uniform(.07, .16) * spread * (1.2 - t * .6)
        ex, ey = px + side * L, py - r.uniform(0, .04) * h
        if side:
            db.line([(px, py), (px + side * L * .5, py - h * .01), (ex, ey)], fill=255, width=max(2, int(h * .008)))
        cw = (L * .9 if side else h * .05) + h * .045
        ch = h * .03
        for _ in range(int(60 + h / 5)):
            ox = r.normal(0, cw * .42)
            oy = r.normal(0, ch * .5) - (1 - abs(ox) / (cw + 1)) * ch * .4
            rw = r.uniform(.012, .03) * h
            rh = rw * r.uniform(.35, .6)
            d2.ellipse([ex + ox - rw, ey + oy - rh, ex + ox + rw, ey + oy + rh], fill=255)
            if oy < -ch * .25 and r.random() < .6:
                d3.ellipse([ex + ox - rw * .8, ey + oy - rh, ex + ox + rw * .8, ey + oy], fill=255)
    tm = np.clip(to_mask(im, .8) + to_mask(imb, .6), 0, 1)
    tex = noise_aniso(W, H, 3, 25, 2, seed + 3)
    c.comp(tm, hexc(trunk)[None, None, :] * (.75 + .5 * tex[..., None]))
    nm = to_mask(im2, 1.0)
    feather = noise(W, H, 3, 2, seed + 4)
    nm = nm * smooth(.15, .45, feather + nm * .5)
    tex2 = noise(W, H, 5, 3, seed + 9)
    col = hexc(color)[None, None, :] * (.7 + .5 * tex2[..., None])
    c.comp(nm, col)
    c.comp(to_mask(im3, 1.5) * nm, mix(color, '#b9c9a8', .35), .4)
    c.comp(nm * smooth(.55, .9, tex2), ink, .35)


def foliage(c, x, y, rw, rh, color, seed, n=60, dark=None, light=None, blobr=(.12, .3)):
    r = np.random.default_rng(seed)
    im, d = layer()
    imh, dh = layer()
    for _ in range(n):
        ox, oy = r.normal(0, rw * .42), r.normal(0, rh * .38)
        rr = r.uniform(*blobr) * min(rw, rh) * 1.4
        for _ in range(4):
            jx, jy, jr = r.normal(0, rr * .7), r.normal(0, rr * .5), rr * r.uniform(.25, .45)
            d.ellipse([x + ox + jx - jr, y + oy + jy - jr, x + ox + jx + jr, y + oy + jy + jr], fill=255)
        d.ellipse([x + ox - rr, y + oy - rr * .8, x + ox + rr, y + oy + rr * .8], fill=255)
        if oy < 0:
            dh.ellipse([x + ox - rr * .7, y + oy - rr * .8, x + ox + rr * .5, y + oy], fill=255)
    m = to_mask(im, 2.5)
    fe = noise(W, H, 4, 3, seed + 2)
    edge = m * (1 - m) * 4
    m = np.clip(m - edge * smooth(.35, .75, fe) * .9, 0, 1)
    tex = noise(W, H, 5, 3, seed + 1)
    col = hexc(color)[None, None, :] * (.68 + .55 * tex[..., None])
    c.comp(m * smooth(.6, .9, tex), mix(color, '#0e1a14', .5), .35)
    c.comp(m, col)
    if light:
        c.comp(to_mask(imh, 4) * m, light, .45)
    if dark:
        lower = smooth(y - rh * .1, y + rh * .6, YY)
        c.comp(m * lower, dark, .45)
    return m


def trunk(c, x, base, h, wdt, color, seed, lean=0):
    im, d = layer()
    r = np.random.default_rng(seed)
    pts = [(x + lean * h * t + math.sin(t * 3 + seed) * wdt * .6, base - h * t) for t in np.linspace(0, 1, 10)]
    for i in range(9):
        d.line([pts[i], pts[i + 1]], fill=255, width=int(wdt * (1 - i / 14)))
    for _ in range(3):
        t = r.uniform(.5, .9)
        px, py = pts[int(t * 9)]
        s = r.choice([-1, 1])
        d.line([(px, py), (px + s * h * .15, py - h * .12)], fill=255, width=max(2, int(wdt * .3)))
    m = to_mask(im, .8)
    tex = noise_aniso(W, H, 4, 30, 2, seed)
    c.comp(m, hexc(color)[None, None, :] * (.7 + .5 * tex[..., None]))


def grass(c, y0, y1, color, seed, n=2500, hmin=10, hmax=40, x0=0, x1=W, light=None, width=(1, 3), lean=.3):
    r = np.random.default_rng(seed)
    im, d = layer()
    iml, dl = layer()
    for _ in range(n):
        x = r.uniform(x0, x1)
        y = r.uniform(y0, y1)
        persp = .5 + (y - y0) / max(1, (y1 - y0))
        hh = r.uniform(hmin, hmax) * persp
        bend = r.normal(0, lean) * hh
        pts = [(x, y), (x + bend * .3, y - hh * .55), (x + bend, y - hh)]
        wd = int(r.integers(width[0], width[1] + 1))
        d.line(pts, fill=255, width=wd)
        if light and r.random() < .35:
            dl.line(pts[1:], fill=255, width=max(1, wd - 1))
    c.comp(to_mask(im, .6), color, .9)
    if light:
        c.comp(to_mask(iml, .6), light, .6)


def poly_mask(points, blur=1.0):
    im, d = layer()
    d.polygon(points, fill=255)
    return to_mask(im, blur)


def stones(c, y0, y1, color, seed, n=30, x0=0, x1=W, size=(10, 40)):
    r = np.random.default_rng(seed)
    im, d = layer()
    imh, dh = layer()
    for _ in range(n):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        s = r.uniform(*size) * (.6 + (y - y0) / max(1, y1 - y0))
        d.ellipse([x - s, y - s * .55, x + s, y + s * .35], fill=255)
        dh.ellipse([x - s * .7, y - s * .5, x + s * .4, y - s * .1], fill=255)
    m = to_mask(im, 1)
    textured(c, m, color, seed, .35, 5)
    c.comp(to_mask(imh, 3) * m, mix(color, '#e8dcc0', .45), .4)


def thatched_hut(c, cx, base, w, seed, light='#e9d6a8', wall='#cdb991', roof='#a88d5f', ink='#2a2521', door_dark=True,
                 smoke=False, warm_window=False):
    """Small 초가 (thatched cottage) front-3/4 view."""
    r = np.random.default_rng(seed)
    h = w * .42
    # stone base
    bm = poly_mask([(cx - w * .46, base), (cx + w * .46, base), (cx + w * .44, base - h * .12), (cx - w * .44, base - h * .12)])
    textured(c, bm, '#6d6a60', seed, .5, 3)
    # walls
    wy = base - h * .12
    wm = poly_mask([(cx - w * .4, wy), (cx + w * .4, wy), (cx + w * .4, wy - h * .62), (cx - w * .4, wy - h * .62)])
    textured(c, wm, wall, seed + 1, .3, 6)
    # wooden posts & beams
    im, d = layer()
    for px in np.linspace(cx - w * .4, cx + w * .4, 5):
        d.line([(px, wy), (px, wy - h * .62)], fill=255, width=max(3, int(w * .018)))
    d.line([(cx - w * .41, wy - h * .6), (cx + w * .41, wy - h * .6)], fill=255, width=max(3, int(w * .02)))
    d.line([(cx - w * .41, wy - h * .02), (cx + w * .41, wy - h * .02)], fill=255, width=max(2, int(w * .012)))
    textured(c, to_mask(im, .7), '#4d3b2c', seed + 2, .3, 3)
    # door & window
    dx = cx - w * .1
    dm = poly_mask([(dx - w * .07, wy - h * .02), (dx + w * .07, wy - h * .02), (dx + w * .07, wy - h * .5), (dx - w * .07, wy - h * .5)])
    textured(c, dm, '#2c2722' if door_dark else '#8a7556', seed + 3, .2, 3)
    wx = cx + w * .2
    winm = poly_mask([(wx - w * .06, wy - h * .25), (wx + w * .06, wy - h * .25), (wx + w * .06, wy - h * .47), (wx - w * .06, wy - h * .47)])
    c.comp(winm, '#f2dfae' if warm_window else '#d8cdb2', .95)
    im, d = layer()
    for k in range(1, 4):
        d.line([(wx - w * .06 + k * w * .03, wy - h * .25), (wx - w * .06 + k * w * .03, wy - h * .47)], fill=255, width=2)
    d.line([(wx - w * .06, wy - h * .36), (wx + w * .06, wy - h * .36)], fill=255, width=2)
    c.comp(to_mask(im, .5) * winm, '#5a4836', .8)
    # roof: rounded mound of straw with overhang
    pts = []
    ry = wy - h * .58
    for i in range(41):
        t = i / 40
        x = cx - w * .54 + t * w * 1.08
        bulge = math.sin(t * math.pi) ** .7
        y = ry - bulge * h * .62 + r.normal(0, 1.5)
        pts.append((x, y))
    pts += [(cx + w * .54, ry + h * .06), (cx - w * .54, ry + h * .06)]
    rm = poly_mask(pts, 1.4)
    streaks = noise_aniso(W, H, 3, 18, 3, seed + 5)
    col = hexc(roof)[None, None, :] * (.7 + .5 * streaks[..., None])
    shade = smooth(ry - h * .2, ry + h * .06, YY)
    col = col * (1 - .35 * shade[..., None])
    c.comp(rm, col)
    # straw rope lines across roof
    im, d = layer()
    for k in range(5):
        t = (k + .5) / 5
        x = cx - w * .5 + t * w
        d.line([(x, ry + h * .04), (x + (t - .5) * w * .1, ry - math.sin(t * math.pi) ** .7 * h * .6)], fill=255, width=2)
    c.comp(to_mask(im, .6) * rm, '#6e5a3c', .5)
    # eave shadow on wall
    c.comp(wm * smooth(ry + h * .2, ry + h * .02, YY) * 1.0, '#000000', .25)
    # lit top
    c.comp(rm * (1 - smooth(ry - h * .62, ry - h * .25, YY)), light, .35)
    # thin ink outline of roof
    o = np.clip(to_mask(Image.fromarray((rm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), 0) - rm, 0, 1)
    c.comp(o, ink, .35)
    return (cx + w * .3, ry - h * .5)  # chimney-ish smoke anchor


def tiled_roof(c, cx, y, w, h, seed, color='#3b4650', light='#7e8a8f', ink='#1a2025'):
    """Upturned-eave giwa roof seen from the front."""
    pts = []
    for i in range(41):
        t = i / 40
        x = cx - w / 2 + t * w
        e = (abs(t - .5) * 2) ** 3
        pts.append((x, y - e * h * .35))
    top = []
    for i in range(41):
        t = 1 - i / 40
        x = cx - w * .36 + t * w * .72
        top.append((x, y - h + (abs(t - .5) * 2) ** 4 * h * .12))
    m = poly_mask(pts + top, 1.0)
    stripes = (np.sin((XX - cx) / (w * .012)) * .5 + .5)
    tex = noise(W, H, 5, 2, seed)
    col = hexc(color)[None, None, :] * (.75 + .25 * stripes[..., None] + .2 * tex[..., None])
    c.comp(m, col)
    # ridge
    rm = poly_mask([(cx - w * .37, y - h + 4), (cx + w * .37, y - h + 4), (cx + w * .39, y - h - h * .1), (cx - w * .39, y - h - h * .1)])
    c.comp(rm, ink, .9)
    c.comp(m * (1 - smooth(y - h, y - h * .6, YY)), light, .25)
    # eave edge
    im, d = layer()
    d.line(pts, fill=255, width=max(3, int(h * .06)))
    c.comp(to_mask(im, .8), ink, .85)
    return m


def finish(c, seed, vignette=.45, paper=.07, contrast=.18):
    a = c.a
    c.a = np.clip(a + (a - a.mean()) * contrast, 0, 1)
    c.paper(paper, seed)
    c.vignette(vignette)
