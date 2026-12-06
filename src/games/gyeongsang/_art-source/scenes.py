import sys, os
import numpy as np
from paint import *

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
ONLY = sys.argv[2:] if len(sys.argv) > 2 else None
os.makedirs(OUT, exist_ok=True)


def ground(c, y, top, bottom, seed, tex=.25):
    t = smooth(y, H, YY)[..., None]
    col = hexc(top) * (1 - t) + hexc(bottom) * t
    n = noise(W, H, 40, 5, seed)
    col = col * (1 - tex / 2 + tex * n[..., None])
    c.comp(smooth(y - 4, y + 4, YY), col)


def forest():
    """Intro: misty forest clearing in the morning."""
    c = Canvas('#c9d6cc', '#8fa79c', 1)
    c.glow(1500, 90, 700, '#fff2cf', .55)
    c.ridge(470, 160, 300, '#9db3ad', 11, soft=4, peak=.8)
    for i, x in enumerate(np.linspace(-40, W + 40, 14)):
        pine(c, x + (i * 37 % 60), 560, 300 + (i * 53 % 120), '#8fa8a0', 100 + i, ink='#7b958d', trunk='#8a9892')
    c.mist(520, 90, '#dfe7dc', .75, 2)
    c.ridge(600, 70, 120, '#6f8c80', 12, soft=5, peak=.9)
    for i, x in enumerate(np.linspace(80, W - 60, 11)):
        if 760 < x < 1300:
            continue
        pine(c, x, 680, 440 + (i * 71 % 160), '#5d7a6d', 200 + i, ink='#4a6459', trunk='#5b5f58')
    c.mist(640, 70, '#e3eadf', .55, 3)
    ground(c, 655, '#7a8f6c', '#3f5240', 4)
    c.mist(690, 40, '#dfe5d4', .35, 5)
    stones(c, 700, 900, '#6f7466', 6, 14, size=(12, 30))
    grass(c, 660, 960, '#3e5a3d', 7, 3500, 10, 46, light='#9fb48a')
    # framing foreground pines
    pine(c, 140, 1010, 1050, '#2d4638', 31, lean=.05, ink='#13231c', trunk='#2e2a26', spread=1.2)
    pine(c, 1930, 1010, 1100, '#2b4436', 32, lean=-.06, ink='#13231c', trunk='#2e2a26', spread=1.2)
    foliage(c, 300, 930, 260, 90, '#2f4a35', 33, 70, dark='#17271d', light='#6f8d63')
    foliage(c, 1760, 940, 280, 90, '#2f4a35', 34, 70, dark='#17271d', light='#6f8d63')
    c.rays(1560, -60, '#fff4d6', .22, 9, 8, spread=(1.75, 2.55))
    # soft sunlit clearing where the explorer lands
    c.glow(1000, 800, 420, '#f6e7c0', .22)
    c.grade('#123040', .05)
    finish(c, 1)
    return c


def crossroads():
    """Q1: path splitting. Right: valley with distant cottages (smoke layer added in CSS). Left: endless thicket."""
    c = Canvas('#cfd8cc', '#a9b9ad', 2)
    c.glow(1450, 160, 650, '#fff0cc', .45)
    c.ridge(400, 150, 420, '#a8bab4', 21, soft=4)
    c.mist(400, 70, '#e7ece2', .7, 22)
    c.ridge(500, 120, 260, '#8ba297', 23, soft=4, ink='#6d877d')
    c.mist(500, 60, '#e2e8de', .55, 24)
    # right valley floor with fields
    vm = smooth(495, 505, YY) * smooth(1050, 1200, XX)
    c.comp(vm, '#a5b28f', .9)
    for k in range(6):
        y = 515 + k * 18
        im, d = layer()
        d.line([(1150 + k * 20, y), (2100, y - 10 + k * 3)], fill=255, width=3)
        c.comp(to_mask(im, 1.5), '#8b9876', .5)
    # distant hamlet (right): two small cottages, smoke anchor ~ (1630, 430)
    thatched_hut(c, 1620, 520, 150, 25, roof='#9b8a68', wall='#cbbf9f')
    thatched_hut(c, 1790, 530, 120, 26, roof='#978664', wall='#c6ba9a')
    foliage(c, 1520, 505, 70, 40, '#71886d', 27, 25)
    foliage(c, 1900, 515, 80, 40, '#71886d', 28, 25)
    # left: endless thicket of reeds / bushes rising
    for i, x in enumerate(np.linspace(-60, 900, 16)):
        foliage(c, x, 520 + (i % 3) * 30, 150, 110, mix('#4d6a50', '#6f8a6c', (i % 4) / 4), 40 + i, 50,
                dark='#22352a', light='#9bb08a')
    c.mist(560, 50, '#dbe3d6', .35, 41)
    # ground and paths
    ground(c, 600, '#8a9670', '#55654a', 42)
    # left thicket covering the ground at left
    for i, x in enumerate(np.linspace(-80, 760, 12)):
        foliage(c, x, 700 + (i % 2) * 60, 170, 150, mix('#3b5640', '#557055', (i % 3) / 3), 60 + i, 60,
                dark='#17271e', light='#88a07a')
    grass(c, 600, 980, '#3a5a3c', 43, 2600, 30, 120, x0=0, x1=820, light='#93aa7d', lean=.4)
    # the forked dirt path
    path = poly_mask([(900, 960), (1240, 960), (1130, 760), (1080, 700), (1010, 700), (980, 760)], 6)
    right = poly_mask([(1080, 700), (1130, 720), (1500, 600), (1560, 585), (1520, 580), (1420, 600), (1060, 690)], 5)
    left = poly_mask([(1010, 700), (1060, 690), (880, 640), (760, 625), (720, 632), (840, 655)], 5)
    pm = np.clip(path + right + left * .8, 0, 1)
    n = noise(W, H, 20, 4, 44)
    pc = hexc('#c3b28c')[None, None, :] * (.8 + .35 * n[..., None])
    c.comp(pm, pc, .95)
    c.comp(left, '#4d6a50', .45)  # left path swallowed by grass
    grass(c, 600, 960, '#44613f', 45, 1400, 12, 40, x0=820, x1=W, light='#a5b886')
    stones(c, 760, 940, '#878270', 46, 10, 880, 1300, size=(10, 24))
    # signpost: weathered wooden post at the fork
    im, d = layer()
    d.line([(1050, 790), (1046, 640)], fill=255, width=12)
    d.polygon([(1046, 660), (1150, 650), (1160, 668), (1150, 684), (1046, 690)], fill=255)
    d.polygon([(1046, 700), (950, 694), (938, 710), (950, 726), (1046, 728)], fill=255)
    textured(c, to_mask(im, .8), '#6d5640', 47, .4, 3)
    # framing
    pine(c, 1960, 1000, 980, '#2e4737', 48, lean=-.05, ink='#13231c', trunk='#2e2a26')
    foliage(c, 1850, 940, 250, 80, '#30493a', 49, 60, dark='#17271d', light='#728f66')
    c.rays(1500, -40, '#fff1d2', .14, 6, 50, spread=(1.7, 2.4))
    c.grade('#123040', .05)
    finish(c, 2)
    return c


def hut(variant='noon'):
    """Q2 (noon) / Q4 (dawn): the explorer's humble cottage. Pot object at ~ (1270, 770); plants foreground."""
    dawn = variant == 'dawn'
    if dawn:
        c = Canvas('#a9b7c6', '#d9cfba', 3)
        c.glow(420, 330, 600, '#ffe2b8', .55)
    else:
        c = Canvas('#c5d5d0', '#e2e2cf', 3)
        c.glow(1000, -100, 900, '#fff7dc', .55)
    c.ridge(430, 200, 500, '#9aafb0' if not dawn else '#8e9cad', 31, soft=4)
    c.mist(440, 70, '#e8ece3' if not dawn else '#e6ddd0', .7, 32)
    c.ridge(520, 140, 280, '#7f9a8d' if not dawn else '#71828a', 33, soft=4, ink='#5f7a70' if not dawn else '#55646d')
    c.mist(530, 50, '#e6ebe0' if not dawn else '#ddd7cc', .55, 34)
    ground(c, 560, '#a4a47f' if not dawn else '#8f9283', '#6b6b4f' if not dawn else '#525a52', 35)
    # bamboo / brush fence behind yard
    im, d = layer()
    r = np.random.default_rng(36)
    for x in np.arange(40, 820, 11):
        d.line([(x, 640 + r.normal(0, 3)), (x + r.normal(0, 2), 560 + r.normal(0, 8))], fill=255, width=4)
    for y in (585, 620):
        d.line([(40, y), (820, y + 6)], fill=255, width=5)
    textured(c, to_mask(im, .8), '#8b7a5c' if not dawn else '#6e6658', 36, .4, 3)
    trunk(c, 1700, 600, 380, 34, '#4a4139', 37, lean=.04)
    foliage(c, 1720, 260, 260, 170, '#62806a' if not dawn else '#566a68', 38, 120, dark='#2c3f35', light='#a8c09a' if not dawn else '#d8c4a6')
    thatched_hut(c, 1060, 640, 760, 39, roof='#b09466' if not dawn else '#9c8a6c', wall='#d6c49c' if not dawn else '#c2b6a0',
                 light='#f5e2b2' if not dawn else '#ffd9a8', warm_window=dawn)
    # firewood stack + jars (onggi)
    for i, (x, y, s) in enumerate([(1560, 690, 60), (1630, 700, 48), (1505, 705, 40)]):
        im, d = layer()
        d.ellipse([x - s * .6, y - s * 1.2, x + s * .6, y], fill=255)
        d.ellipse([x - s * .3, y - s * 1.32, x + s * .3, y - s * 1.12], fill=255)
        m = to_mask(im, 1)
        textured(c, m, '#5a3c2c', 41 + i, .3, 6)
        c.comp(m * np.exp(-(((XX - x + s * .25) / (s * .25)) ** 2 + ((YY - y + s * .8) / (s * .25)) ** 2)), '#d9b38f', .5)
    im, d = layer()
    for k in range(7):
        d.line([(560 + k * 6, 700 - k * 9), (760 - k * 6, 690 - k * 9)], fill=255, width=12)
    textured(c, to_mask(im, 1), '#6f5844', 44, .4, 4)
    grass(c, 600, 960, '#5a7346' if not dawn else '#4a5e4a', 45, 1500, 8, 34, light='#b5c08f' if not dawn else '#c9b993')
    # yard dirt
    ym = np.exp(-(((XX - 1150) / 700) ** 2 + ((YY - 790) / 150) ** 2))
    n = noise(W, H, 25, 4, 40)
    c.comp(ym * .95, hexc('#c8b892' if not dawn else '#aba08c')[None, None, :] * (.85 + .25 * n[..., None]))
    grass(c, 880, 990, '#3e5734', 46, 1000, 30, 90, light='#9aae7a' if not dawn else '#b9a98b', lean=.35)
    pine(c, 120, 1000, 900, '#38533f' if not dawn else '#33473f', 47, lean=.06, ink='#15241c', trunk='#2e2a26')
    if dawn:
        c.mist(700, 120, '#f0e2cf', .35, 48)
        c.rays(420, 330, '#ffe3bb', .22, 8, 49, spread=(-.5, .7))
    else:
        c.rays(1100, -120, '#fff6da', .12, 6, 49, spread=(1.3, 2.1))
    c.grade('#123040', .05)
    finish(c, 3 if not dawn else 4)
    return c


def neighbor():
    """Q3: dusk. Unplowed field at left, neighbor's walled house at right with a closed gate.
    Gate (door object) opening centred at x=1390, bottom y=760, width ~150, height ~220.
    Ox object stands in the pen at ~ (1730, 770)."""
    c = Canvas('#5e6b8a', '#e7b98d', 5)
    c.glow(560, 520, 520, '#ffc98c', .75)
    c.glow(560, 520, 120, '#fff0d0', .7)
    c.ridge(470, 160, 450, '#6c6f88', 51, soft=4)
    c.mist(480, 60, '#e2b9a0', .55, 52)
    c.ridge(560, 110, 260, '#4f5670', 53, soft=4, ink='#3c4157')
    c.mist(560, 40, '#d8ad97', .45, 54)
    ground(c, 580, '#7c6a58', '#3f3732', 55)
    # unplowed hard field on the left with faint furrow marks & clods
    fm = np.clip(poly_mask([(0, 600), (980, 610), (1120, 960), (0, 960)], 8), 0, 1)
    n = noise(W, H, 12, 4, 56)
    c.comp(fm, hexc('#6e5a49')[None, None, :] * (.75 + .4 * n[..., None]), .85)
    stones(c, 620, 940, '#5a4b40', 57, 40, 0, 1000, size=(6, 18))
    grass(c, 590, 960, '#4d4a36', 58, 900, 6, 24, x0=0, x1=1050, light='#c49a6c')
    # wall (담장) with tile cap, from x=1120 to 2048, gate gap 1315..1465
    wall_top = 560
    for (x0, x1) in ((1120, 1315), (1465, 2048)):
        m = poly_mask([(x0, 770), (x1, 770), (x1, wall_top + 40), (x0, wall_top + 40)], 1)
        n2 = noise(W, H, 6, 3, 59)
        col = hexc('#a7896d')[None, None, :] * (.75 + .4 * n2[..., None])
        c.comp(m, col)
        # stone pattern
        im, d = layer()
        rr = np.random.default_rng(x0)
        for y in range(wall_top + 60, 770, 34):
            for x in range(x0 + int(rr.integers(0, 30)), x1, 52):
                d.ellipse([x, y, x + 44 + rr.integers(-6, 8), y + 26], outline=255, width=2)
        c.comp(to_mask(im, .8) * m, '#5d4a3b', .45)
        cap = poly_mask([(x0 - 14, wall_top + 44), (x1 + 14, wall_top + 44), (x1 + 4, wall_top + 18), (x0 - 4, wall_top + 18)], 1)
        c.comp(cap, '#363a44')
        c.comp(poly_mask([(x0 - 4, wall_top + 20), (x1 + 4, wall_top + 20), (x1 - 6, wall_top + 6), (x0 + 6, wall_top + 6)]), '#4b4f5a')
    # house behind the wall
    hm = poly_mask([(1500, 600), (1980, 600), (1980, 470), (1500, 470)], 1)
    c.comp(hm, '#b79d7e')
    im, d = layer()
    for x in range(1500, 1990, 80):
        d.line([(x, 600), (x, 470)], fill=255, width=7)
    c.comp(to_mask(im, .7), '#4a3a2f', .8)
    c.comp(poly_mask([(1580, 560), (1660, 560), (1660, 495), (1580, 495)]), '#ffd48f', .85)  # lit paper window
    c.glow(1620, 530, 90, '#ffbf73', .35)
    tiled_roof(c, 1740, 480, 640, 150, 60, color='#3e4253', light='#c69a80')
    # gate frame & small roof over gate (the door leaves are a separate object)
    im, d = layer()
    d.rectangle([1300, 540, 1318, 772], fill=255)
    d.rectangle([1462, 540, 1480, 772], fill=255)
    d.rectangle([1292, 540, 1488, 556], fill=255)
    textured(c, to_mask(im, .8), '#4b3628', 61, .35, 3)
    c.comp(poly_mask([(1318, 556), (1462, 556), (1462, 770), (1318, 770)]), '#20191a', .95)
    tiled_roof(c, 1390, 545, 300, 70, 62, color='#3a3f4f', light='#c69a80')
    # ox pen fence on the right (ox object sits between rails)
    im, d = layer()
    for x in range(1560, 2048, 70):
        d.line([(x, 860), (x + 4, 700)], fill=255, width=12)
    textured(c, to_mask(im, .8), '#4a3a2d', 63, .35, 3)
    # straw on the ground
    grass(c, 760, 960, '#8a7148', 64, 700, 6, 18, x0=1150, x1=2048, light='#e2b57a')
    # front fence rails are drawn by the client on top of the ox (fence-front layer)
    pine(c, 1000, 640, 420, '#3b4446', 65, lean=.03, ink='#1d2224', trunk='#2a2526')
    c.rays(560, 520, '#ffcf98', .16, 8, 66, spread=(-.4, .6))
    c.grade('#20233a', .07)
    finish(c, 5, vignette=.5)
    return c


def city():
    """Success (city): road leading to a walled town gate in the morning."""
    c = Canvas('#bccbd3', '#ead9bd', 6)
    c.glow(1300, 220, 700, '#fff0cf', .6)
    c.ridge(380, 180, 520, '#99a8b4', 71, soft=4)
    c.mist(400, 60, '#ebe6dc', .7, 72)
    c.ridge(470, 100, 300, '#7f8f98', 73, soft=4, ink='#66757e')
    c.mist(480, 40, '#ebe4d6', .6, 74)
    # town roofs beyond the wall
    r = np.random.default_rng(75)
    for i in range(26):
        x = 300 + i * 62 + r.normal(0, 15)
        tiled_roof(c, x, 500 + r.normal(0, 6), 140 + r.normal(0, 20), 40, 80 + i, color=mix('#4f5866', '#6d7682', r.random()), light='#e6d5b5')
    # fortress wall
    wm = poly_mask([(200, 640), (1848, 640), (1848, 525), (200, 525)], 1)
    n = noise(W, H, 6, 3, 76)
    c.comp(wm, hexc('#b6aa94')[None, None, :] * (.78 + .35 * n[..., None]))
    im, d = layer()
    for y in range(532, 640, 18):
        off = (y // 18) % 2 * 22
        for x in range(200 + off, 1848, 44):
            d.rectangle([x, y, x + 42, y + 16], outline=255, width=1)
    c.comp(to_mask(im, .5) * wm, '#6f6555', .45)
    # crenellations
    im, d = layer()
    for x in range(200, 1848, 46):
        d.rectangle([x, 506, x + 32, 528], fill=255)
    textured(c, to_mask(im, .8), '#9f937e', 77, .3, 4)
    # gate tower base
    gm = poly_mask([(870, 650), (1180, 650), (1180, 470), (870, 470)], 1)
    c.comp(gm, hexc('#a79a83')[None, None, :] * (.8 + .3 * n[..., None]))
    arch = np.zeros((H, W), np.float32)
    im, d = layer()
    d.rectangle([965, 560, 1085, 652], fill=255)
    d.ellipse([965, 500, 1085, 620], fill=255)
    c.comp(to_mask(im, 1), '#2c2a2a', .95)
    # two tier gate pavilion
    im, d = layer()
    for x in range(900, 1160, 52):
        d.rectangle([x, 395, x + 9, 472], fill=255)
    c.comp(to_mask(im, .6), '#6b3a2c', .9)
    tiled_roof(c, 1025, 410, 420, 90, 78, color='#3a4250', light='#f2dcb7')
    im, d = layer()
    for x in range(940, 1120, 46):
        d.rectangle([x, 318, x + 8, 362], fill=255)
    c.comp(to_mask(im, .6), '#6b3a2c', .9)
    tiled_roof(c, 1025, 335, 330, 80, 79, color='#3a4250', light='#f2dcb7')
    c.mist(640, 40, '#efe6d6', .45, 80)
    ground(c, 650, '#b7ad8a', '#77724f', 81)
    # road towards the gate
    road = poly_mask([(700, 960), (1460, 960), (1080, 650), (970, 650)], 6)
    n = noise(W, H, 18, 4, 82)
    c.comp(road, hexc('#d3c4a0')[None, None, :] * (.82 + .3 * n[..., None]), .95)
    grass(c, 650, 960, '#6c7a4c', 83, 1600, 8, 40, light='#d2c792')
    foliage(c, 220, 640, 220, 140, '#647a5c', 84, 70, dark='#2f3f2e', light='#c4c79a')
    foliage(c, 1860, 640, 240, 150, '#647a5c', 85, 70, dark='#2f3f2e', light='#c4c79a')
    pine(c, 1950, 1000, 960, '#35503d', 86, lean=-.06, ink='#15241c', trunk='#2e2a26')
    c.rays(1300, 200, '#fff3d6', .16, 8, 87, spread=(1.0, 2.2))
    c.grade('#123040', .04)
    finish(c, 6)
    return c


def nature():
    """Success (nature): wide sunlit valley with stream; small hut, flowers."""
    c = Canvas('#bcd3d6', '#e7e2c8', 7)
    c.glow(700, 180, 700, '#fff3d4', .6)
    c.ridge(330, 220, 520, '#9ab0b8', 91, soft=4)
    c.mist(360, 70, '#eef0e6', .75, 92)
    c.ridge(460, 200, 330, '#7d9a92', 93, soft=4, ink='#5e7a72', peak=1.3)
    c.mist(470, 60, '#eaeee2', .6, 94)
    c.ridge(580, 110, 240, '#5f7f63', 95, soft=4, ink='#45604a')
    c.mist(580, 40, '#e7ecdf', .45, 96)
    ground(c, 600, '#93a070', '#55663f', 97)
    # stream winding to the foreground
    pts_l, pts_r = [], []
    for i in range(30):
        t = i / 29
        y = 600 + t * 360
        x = 1500 - t * 700 + math.sin(t * 5) * 90
        wd = 10 + t * 170
        pts_l.append((x - wd, y))
        pts_r.append((x + wd, y))
    sm = poly_mask(pts_l + pts_r[::-1], 4)
    ripple = noise_aniso(W, H, 80, 3, 3, 98)
    c.comp(sm, hexc('#a7c5c8')[None, None, :] * (.82 + .3 * ripple[..., None]))
    c.comp(sm * smooth(.6, .9, ripple), '#f8f6ea', .55)
    stones(c, 640, 950, '#7b7f72', 99, 26, 600, 1700, size=(10, 30))
    thatched_hut(c, 420, 640, 260, 100, roof='#b39a6b', wall='#d9c8a2')
    foliage(c, 230, 610, 120, 90, '#5d7b58', 101, 40, dark='#2c3e2a', light='#b8c690')
    grass(c, 600, 960, '#55713f', 102, 2500, 8, 44, light='#c7cf8f')
    # wildflowers
    r = np.random.default_rng(103)
    im, d = layer()
    imp, dp = layer()
    for _ in range(260):
        x, y = r.uniform(0, W), r.uniform(700, 960)
        s = r.uniform(3, 7) * (.5 + (y - 700) / 260)
        (d if r.random() < .6 else dp).ellipse([x - s, y - s, x + s, y + s], fill=255)
    c.comp(to_mask(im, .8), '#f4ecd8', .9)
    c.comp(to_mask(imp, .8), '#e9a7b4', .85)
    pine(c, 1880, 1000, 900, '#35503d', 104, lean=-.05, ink='#15241c', trunk='#2e2a26')
    foliage(c, 1700, 900, 260, 90, '#3a5638', 105, 70, dark='#1a2a1c', light='#8aa56f')
    c.rays(700, 120, '#fff6dc', .18, 8, 106, spread=(.3, 1.6))
    c.grade('#123040', .04)
    finish(c, 7)
    return c


JOBS = {'forest': forest, 'crossroads': crossroads, 'hut': lambda: hut('noon'), 'hut-dawn': lambda: hut('dawn'),
        'neighbor': neighbor, 'city': city, 'nature': nature}
for k, f in JOBS.items():
    if ONLY and k not in ONLY:
        continue
    f().save(f'{OUT}/{k}.jpg')
    print('ok', k, os.path.getsize(f'{OUT}/{k}.jpg') // 1024, 'KB')
