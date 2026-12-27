"""Recognisable merchandise for the Ratchadamnoen walking-street stalls.

Visual references used while simplifying the objects into small game meshes:
https://www.thailandtourismdirectory.go.th/en/attraction/5187
https://www.tourismthailand.my/ematerials/pdf/Chiangmai.pdf
https://thaiwaysmagazine.com/chiang-mai/shopping.html
https://www.nhso.chiangmai1.com/products/lacquerware.shtml
https://www.wongnai.com/restaurants/138831AA-ป้าแดง-ไส้อั่วข้าวแป้ง-วัวลาย
https://chiangmai1.com/products/handicrafts.shtml

The caller supplies a ``stock`` frame with box, rod, turn, ball, poly, and sub
methods. Coordinates are metres in a stall-local frame. Table goods use z=0
as their tabletop and floor goods use z=-0.82.
"""

import math
import random


TAU = 2 * math.pi


def _petal(stock, color, x, y, z, angle, length=.12, width=.05):
    dx, dy = math.cos(angle), math.sin(angle)
    px, py = -dy * width, dx * width
    stock.poly(color, [
        (x, y, z),
        (x + dx * length * .72 + px, y + dy * length * .72 + py, z + .018),
        (x + dx * length, y + dy * length, z),
        (x + dx * length * .72 - px, y + dy * length * .72 - py, z + .018),
    ])


def _bowl(stock, x, y, z, color='#dce8de', radius=.26):
    stock.turn(color, (x, y, z), [(radius * .52, 0), (radius, .04),
                                  (radius * .9, .16), (radius * .12, .18)], n=12)


def _ceramic_bowl(stock, x, y, z, radius=.27, band='#8f7753'):
    """Raised celadon bowl with a dark hand-painted waist and rim."""
    _bowl(stock, x, y, z, '#c6d4c6', radius)
    stock.turn(band, (x, y, z + .045), [(radius * .88, 0), (radius * .93, .025)], n=12)
    stock.turn('#dacb9e', (x, y, z + .152), [(radius * .86, 0), (radius * .9, .022)], n=12)


def _basket(stock, x, y, z, radius=.24, height=.2):
    stock.turn('wood:bamboo', (x, y, z), [(radius * .72, 0), (radius, .035),
                                          (radius * .92, height), (radius * .74, height + .025)], n=12)
    for a in range(0, 360, 45):
        q = math.radians(a)
        stock.rod('wood:#7d6336', (x, y, z + .02),
                  (x + math.cos(q) * radius * .9, y + math.sin(q) * radius * .9, z + height), .008, n=5)


def _leaf(stock, x, y, z, angle, scale=1):
    dx, dy = math.cos(angle), math.sin(angle)
    nx, ny = -dy, dx
    length, width = .16 * scale, .045 * scale
    stock.poly('leaf:leaf', [(x, y, z),
                             (x + dx * length * .55 + nx * width, y + dy * length * .55 + ny * width, z + .008),
                             (x + dx * length, y + dy * length, z),
                             (x + dx * length * .55 - nx * width, y + dy * length * .55 - ny * width, z + .008)])


def _noodle(stock, rng):
    for x in (-.72, 0, .72):
        y = .38 + rng.uniform(-.04, .04)
        # Short teak risers bring the signature bowls into kitten-height view.
        stock.turn('wood:#705035', (x, y, 0), [(.17, 0), (.19, .055), (.16, .09)], n=10)
        _ceramic_bowl(stock, x, y, .085, .28, '#85643e')
        # The curry surface sits just under the ceramic rim.
        stock.turn('#bd782b', (x, y, .255), [(.235, 0), (.225, .026), (.018, .036)], n=12)
        # Crisp noodles curl above the orange coconut curry.
        for j in range(7):
            a = j * .85 + rng.uniform(-.2, .2)
            r = .04 + j * .018
            p0 = (x + math.cos(a) * r, y + math.sin(a) * r, .292 + j * .012)
            p1 = (x + math.cos(a + 1.2) * (r + .09), y + math.sin(a + 1.2) * (r + .09), .33 + j * .008)
            stock.rod('#d6a14c', p0, p1, .009, n=5)
        # Lime, shallot and pickled mustard greens make the bowl readable.
        stock.poly('#758349', [(x + .13, y, .302), (x + .23, y, .317), (x + .16, y + .09, .312)])
        stock.ball('#89545a', (x - .13, y + .06, .302), (.045, .025, .012), n=7, rings=3)
        stock.ball('#52663a', (x - .05, y - .08, .302), (.075, .035, .018), n=7, rings=3)
    stock.box('wood:teak_dark', (1.03, .72, .045), (.18, .24, .09), rot=.12)
    for k in range(5):
        stock.rod('wood:bamboo', (.95 + k * .035, .58, .1), (1.02 + k * .03, .78, .1), .008, n=5)


def _sausage(stock, rng):
    # Black charcoal brazier, metal grate and three herb-flecked coils.
    stock.box('metal:#272421', (0, .4, .035), (2.28, .65, .07), rot=.01)
    for x in [-1.0 + i * .18 for i in range(12)]:
        stock.rod('metal:#8c8377', (x, .1, .09), (x, .72, .09), .009, n=5)
    for row, cy in enumerate((.25, .48, .65)):
        radius = .17 - row * .012
        color = ('#a55728', '#b9652e', '#8d4725')[row]
        for coil in (-.72, 0, .72):
            pts = []
            turns = 11
            for i in range(turns + 1):
                a = i * TAU / turns
                pts.append((coil + math.cos(a) * radius, cy + math.sin(a) * radius * .52, .14 + rng.uniform(-.006, .006)))
            for a, b in zip(pts, pts[1:]):
                stock.rod(color, a, b, .038, n=7)
            for a in (1.1, 3.8, 5.4):
                stock.ball('#6f6d2e', (coil + math.cos(a) * radius, cy + math.sin(a) * radius * .52, .178), (.012, .012, .007), n=6, rings=2)
    stock.box('wood:teak', (1.12, .16, .18), (.1, .5, .06), rot=-.05)
    for i in range(5):
        stock.ball('#b45c2b', (1.08 + rng.uniform(-.04, .04), .05 + i * .09, .23), (.05, .06, .035), n=7, rings=3)


def _rice(stock, rng):
    for x in (-.82, -.26, .31, .87):
        _basket(stock, x, .43, 0, .22, .18)
        stock.ball('#f3ead0', (x, .43, .19), (.17, .17, .08), n=10, rings=4)
        # Pyramidal woven lid leans beside each basket.
        stock.turn('wood:#9d844b', (x + .22, .63, .025), [(.2, 0), (.14, .08), (.03, .2), (0, .22)], n=10)
    for i in range(9):
        x = -1.05 + i * .25
        stock.ball('#eee3c4', (x, .08 + rng.uniform(-.02, .03), .025), (.025, .018, .012), n=6, rings=2)


def _roti(stock, rng):
    # Brass-ring burner and lifted steel pan make the cooking action legible.
    stock.turn('metal:#665d50', (-.2, .42, 0), [(.64, 0), (.7, .07), (.62, .13)], n=14)
    stock.turn('gold:#a9823d', (-.2, .42, .11), [(.58, 0), (.64, .035), (.59, .07)], n=14)
    stock.box('metal:#45413e', (-.2, .42, .165), (1.7, .68, .06))
    stock.poly('#bf8b45', [(-.62, .12, .2), (-.1, .12, .202), (-.06, .55, .202), (-.57, .58, .2)])
    stock.poly('#d8aa5b', [(.14, .16, .203), (.55, .13, .203), (.62, .5, .203), (.23, .55, .203)])
    # Folded roti parcels and a pan spatula.
    for i in range(5):
        x = .76 + (i % 2) * .24
        y = .18 + (i // 2) * .19
        stock.box('#c3944e', (x, y, .19 + i * .006), (.19, .15, .035), rot=rng.uniform(-.12, .12))
    stock.poly('metal:#aba79f', [(-1.13, .18, .2), (-.85, .17, .2), (-.78, .37, .2), (-1.08, .4, .2)])
    stock.rod('wood:teak', (-1.12, .29, .21), (-1.26, .63, .23), .022, n=6)
    for x in (-.78, .84):
        stock.turn('metal:#c4c0b8', (x, .68, .04), [(.12, 0), (.1, .2), (.035, .25), (.04, .31)], n=10)


def _tea(stock, rng):
    for row in range(2):
        for i in range(6):
            x = -1.03 + i * .4
            y = .23 + row * .38
            level = rng.choice(('#d97621', '#e58a2d', '#ce631d'))
            stock.turn('metal:#c6bda8', (x, y, 0), [(.1, 0), (.12, .03), (.11, .3), (.1, .33)], n=10)
            stock.turn(level, (x, y, .03), [(.092, 0), (.09, .25), (.085, .27)], n=10)
            stock.turn('#f1e2bc', (x, y, .3), [(.087, 0), (.08, .035), (.02, .05)], n=10)
            stock.rod('#e9d9b5', (x + .045, y, .34), (x + .06, y, .53), .008, n=5)
    stock.turn('metal:#a9aaa5', (1.18, .63, 0), [(.13, 0), (.18, .05), (.17, .42), (.11, .49)], n=10)
    stock.rod('metal:#999b98', (1.28, .51, .3), (1.48, .35, .35), .025, n=6)


def _mango(stock, rng):
    # Green leaves and piled ripe mangoes in shallow bamboo trays.
    for x in (-.78, 0, .78):
        stock.turn('wood:bamboo', (x, .43, 0), [(.34, 0), (.36, .035), (.33, .08), (.28, .1)], n=12)
        for i in range(8):
            a = i * 2.4
            r = .04 + .11 * (i % 3)
            xx, yy = x + math.cos(a) * r, .43 + math.sin(a) * r * .68
            stock.ball(rng.choice(('#e6b82f', '#efc541', '#d9a328')), (xx, yy, .12 + .06 * (i // 5)), (.115, .065, .06), n=8, rings=4)
            if i in (1, 4): _leaf(stock, xx, yy, .18, a + .7, .7)
    stock.poly('#f1cf50', [(.88, .08, .025), (1.18, .08, .025), (1.09, .36, .03)])
    stock.poly('#fff3cf', [(.93, .1, .029), (1.14, .11, .029), (1.08, .31, .033)])


def _parasol(stock, rng):
    colors = ('cloth:#a55e4b', 'cloth:#b98a4d', 'cloth:#627b80', 'cloth:#a76e78', 'cloth:#d8caa9')
    # A teak display rack makes every open canopy feel deliberately supported.
    for x in (-1.16, 1.16):
        stock.rod('wood:#65462f', (x, .76, 0), (x, .76, .92), .028, n=7)
    stock.rod('wood:#65462f', (-1.16, .76, .26), (1.16, .76, .26), .026, n=7)
    stock.rod('wood:#65462f', (-1.16, .76, .83), (1.16, .76, .83), .026, n=7)
    for i, (x, y, r) in enumerate(((-.78, .45, .46), (0, .37, .42), (.76, .5, .48))):
        color = colors[(rng.randrange(len(colors)) + i) % len(colors)]
        z = .11 + i * .07
        stock.rod('wood:bamboo', (x, y, -.02), (x, y, z + .55), .018, n=7)
        hub = (x, y, z + .42)
        for j in range(16):
            a = j * TAU / 16
            edge = (x + math.cos(a) * r, y + math.sin(a) * r * .58, z + .25)
            stock.rod('wood:#80662f', hub, edge, .007, n=5)
        for j in range(16):
            a, b = j * TAU / 16, (j + 1) * TAU / 16
            stock.poly(color, [hub,
                (x + math.cos(a) * r, y + math.sin(a) * r * .58, z + .25),
                (x + math.cos(b) * r, y + math.sin(b) * r * .58, z + .25)])
        # Warm painted bands and a central cap tame the paper-cone silhouette.
        for j in range(16):
            a, b = j * TAU / 16, (j + 1) * TAU / 16
            inner = r * .48
            stock.poly('cloth:#c2a568', [hub,
                (x + math.cos(a) * inner, y + math.sin(a) * inner * .58, z + .345),
                (x + math.cos(b) * inner, y + math.sin(b) * inner * .58, z + .345)])
        stock.turn('gold:#b5914b', (x, y, z + .41), [(.045, 0), (.065, .035), (.018, .08)], n=8)
        # Five-petal painted flower.
        for a in range(0, 360, 72):
            _petal(stock, 'cloth:#f3d486', x, y, z + .435, math.radians(a), .12, .035)
    # A closed parasol stands in a weighted holder at the front of the rack.
    stock.turn('metal:#766e60', (1.04, .12, 0), [(.11, 0), (.14, .045), (.1, .14)], n=10)
    stock.rod('wood:bamboo', (1.04, .12, .08), (1.04, .12, .78), .016, n=6)
    stock.turn('cloth:#75606f', (1.04, .12, .32), [(.035, 0), (.15, .18), (.11, .4), (.025, .48)], n=10)


def _cotton(stock, rng):
    colors = ('cloth:#304e72', 'cloth:#456992', 'cloth:#d7c39c', 'cloth:#7f3c3d', 'cloth:#63744f')
    # Bolts stand at the back; folded indigo cloth forms an inviting foreground stack.
    for i in range(7):
        x = -1.08 + i * .35
        c = colors[i % len(colors)]
        stock.box(c, (x, .68, .25), (.25, .14, .5), rot=rng.uniform(-.04, .04))
        for k in range(3): stock.rod('cloth:#e9dfc6', (x - .1, .6, .11 + k * .14), (x + .1, .6, .11 + k * .14), .008, n=5)
    for i in range(12):
        x = -.92 + (i % 4) * .58
        y = .12 + (i // 4) * .17
        stock.box(colors[(i + 1) % len(colors)], (x, y, .042), (.46, .25, .075), rot=rng.uniform(-.04, .04))
        for k in (-.12, .12): stock.rod('cloth:#e6d18e', (x + k, y - .13, .085), (x + k, y + .13, .085), .007, n=5)


def _silver(stock, rng):
    # Hammered bowls and repoussé plates with concentric floral detail.
    for x in (-.88, -.3, .3, .88):
        stock.turn('metal:#bbbfc1', (x, .25, 0), [(.12, 0), (.24, .06), (.2, .17), (.035, .2)], n=14)
        for j in range(8):
            a = j * TAU / 8
            stock.ball('metal:#d5d5d0', (x + math.cos(a) * .16, .25 + math.sin(a) * .16, .13), (.018, .012, .012), n=6, rings=2)
    for i, x in enumerate((-.75, 0, .75)):
        y, z, r = .72, .38, .3
        # Back plates are upright on visible A-frame teak stands.
        stock.rod('wood:#65442e', (x - .18, y + .06, 0), (x, y, z - .05), .022, n=6)
        stock.rod('wood:#65442e', (x + .18, y + .06, 0), (x, y, z - .05), .022, n=6)
        stock.rod('wood:#65442e', (x, y, z - .06), (x, y + .16, 0), .022, n=6)
        points = [(x + math.cos(j * TAU / 18) * r, y, z + math.sin(j * TAU / 18) * r) for j in range(18)]
        stock.poly('metal:#bfc2c0', points)
        # Raised repoussé flower and a warm-gold center sit on the front face.
        for ring in (.11, .21):
            for j in range(12):
                a = j * TAU / 12
                stock.ball('metal:#8f9493', (x + math.cos(a) * ring, y - .012, z + math.sin(a) * ring), (.012, .009, .012), n=6, rings=2)
        stock.ball('gold:#b79850', (x, y - .018, z), (.04, .018, .04), n=8, rings=3)


def _elephant(stock, rng):
    colors = ('wood:teak', 'wood:#704329', 'wood:#8a5938')
    for i in range(9):
        x = -.94 + (i % 3) * .94
        y = .18 + (i // 3) * .27
        s = .75 + rng.random() * .35
        c = colors[i % 3]
        stock.ball(c, (x, y, .14 * s), (.18 * s, .105 * s, .13 * s), n=8, rings=4)
        stock.ball(c, (x + .18 * s, y, .18 * s), (.1 * s, .09 * s, .1 * s), n=8, rings=4)
        for yy in (-.065, .065):
            stock.rod(c, (x + .16 * s, y + yy * s, .14 * s), (x + .26 * s, y + yy * s, .33 * s), .03 * s, n=6)
        stock.rod(c, (x + .25 * s, y, .18 * s), (x + .3 * s, y, .03 * s), .028 * s, n=6)
        for xx in (-.1, .1):
            for yy in (-.055, .055): stock.rod(c, (x + xx * s, y + yy * s, .12 * s), (x + xx * s, y + yy * s, 0), .027 * s, n=6)
        stock.ball('#171512', (x + .23 * s, y - .075 * s, .21 * s), (.009, .006, .009), n=5, rings=2)


def _flowers(stock, rng):
    # Rolled mulberry-paper stems, bouquets, and loose fallen blossoms.
    for bx in (-.78, -.25, .28, .82):
        wrap = rng.choice(('cloth:#c7a26d', 'cloth:#d6c4a0', 'cloth:#a59b78'))
        stock.turn(wrap, (bx, .54, 0), [(.11, 0), (.17, .2), (.24, .48)], n=9)
        for j in range(7):
            a = j * 2.4
            x, y = bx + math.cos(a) * .13, .54 + math.sin(a) * .08
            stock.rod('leaf:#4f7137', (bx, .54, .18), (x, y, .52 + .03 * (j % 2)), .008, n=5)
            color = ('cloth:#e06c7e', 'cloth:#f1c863', 'cloth:#e4d5c4', 'cloth:#9b63a0')[j % 4]
            for k in range(5): _petal(stock, color, x, y, .53, k * TAU / 5, .07, .025)
            stock.ball('#d79b31', (x, y, .54), (.025, .025, .018), n=7, rings=3)
    for i in range(10):
        x, y = -1.1 + (i % 5) * .52, .04 + (i // 5) * .16
        for k in range(5): _petal(stock, 'cloth:#d96471', x, y, .012, k * TAU / 5, .055, .02)


def _lacquer(stock, rng):
    for i, (x, y, r, h) in enumerate(((-.9, .25, .22, .18), (-.35, .25, .27, .22), (.28, .25, .2, .28), (.84, .25, .25, .2),
                                      (-.65, .65, .2, .18), (-.05, .65, .25, .23), (.62, .65, .23, .26))):
        base = '#171514' if i % 2 else '#7c201c'
        stock.turn(base, (x, y, 0), [(r * .75, 0), (r, .035), (r * .94, h), (r * .72, h + .035)], n=12)
        stock.turn('gold:#c69a35', (x, y, h + .036), [(r * .74, 0), (r * .95, .025), (r * .86, .055)], n=12)
        for j in range(8):
            a = j * TAU / 8
            stock.ball('gold:#c69a35', (x + math.cos(a) * r * .78, y + math.sin(a) * r * .78, h * .55), (.014, .008, .012), n=6, rings=2)
            if j % 2 == 0: _petal(stock, 'gold:#d6ad45', x + math.cos(a)*r*.6, y + math.sin(a)*r*.6, h*.6, a, .055, .016)


def _massage(stock, rng):
    # Three reclining foot-massage chairs with cushions, stools and wash bowls.
    for i, x in enumerate((-.82, 0, .82)):
        y = .58 + (i % 2) * .08
        stock.box('wood:teak_dark', (x, y, -.45), (.62, .95, .12), rot=0)
        for xx in (-.24, .24):
            for yy in (y - .35, y + .35):
                stock.rod('wood:#4d3327', (x + xx, yy, -.49), (x + xx, yy, -.79), .035, n=6)
        stock.box('wood:teak_dark', (x, y + .39, -.06), (.62, .12, .8), rot=0)
        stock.box(('cloth:#8e4939', 'cloth:#526d67', 'cloth:#7d5a73')[i], (x, y, -.35), (.54, .82, .16))
        stock.box('cloth:#d8b984', (x, y + .29, .01), (.42, .16, .2), rot=rng.uniform(-.08, .08))
        stock.box('wood:teak', (x, -.05, -.7), (.4, .36, .18))
        stock.turn('metal:#a9ada9', (x, -.23, -.81), [(.18, 0), (.24, .04), (.2, .15), (.03, .18)], n=12)
    stock.box('cloth:#b54a36', (-1.15, 1.24, -.1), (.16, .16, 1.45))
    stock.box('cloth:#d29b43', (1.15, 1.24, -.1), (.16, .16, 1.45))


def _music(stock, rng):
    # Low rug and cushions create a clear performance corner.
    stock.box('cloth:#7e3033', (0, .64, -.8), (2.46, 1.48, .04))
    for x, y, c in ((-.95, .1, '#d5a145'), (.85, .15, '#496778'), (0, 1.18, '#8b483a')):
        stock.box('cloth:' + c, (x, y, -.7), (.42, .42, .18), rot=rng.uniform(-.2, .2))
    # Sueng: round fretted plucked lute with a long neck and four strings.
    stock.turn('wood:#866042', (-.45, .58, -.78), [(.28, 0), (.34, .08), (.28, .18), (.07, .21)], n=14)
    stock.rod('wood:#754326', (-.45, .58, -.56), (-.45, .58, .65), .055, n=8)
    stock.box('wood:#8a522f', (-.45, .58, .72), (.18, .11, .22))
    for xx in (-.47, -.43):
        stock.rod('metal:#d7c89e', (xx, .522, -.56), (xx, .522, .77), .004, n=5)
    for z in [-.34 + i * .12 for i in range(8)]: stock.rod('wood:#38271d', (-.52, .51, z), (-.38, .51, z), .006, n=5)
    for z in (.66, .74):
        stock.rod('wood:#56301e', (-.52, .58, z), (-.68, .58, z + .06), .023, n=6)
        stock.rod('wood:#56301e', (-.38, .58, z), (-.22, .58, z + .06), .023, n=6)
    # Salo: coconut-shell spike fiddle with a bow and small resonator skin.
    stock.ball('wood:#4b2d1d', (.55, .62, -.58), (.22, .16, .2), n=12, rings=6)
    stock.poly('cloth:#d7c59d', [(.34, .45, -.58), (.76, .45, -.58), (.68, .49, -.39), (.42, .49, -.39)])
    stock.rod('wood:#7d4f2c', (.55, .62, -.39), (.55, .62, .79), .035, n=7)
    stock.box('wood:#6a3c23', (.55, .62, .83), (.12, .09, .18))
    stock.rod('metal:#d9cfae', (.55, .455, -.48), (.55, .455, .84), .004, n=5)
    stock.rod('wood:#7d4a2a', (.18, .36, -.76), (.98, .36, .52), .017, n=6)
    stock.rod('cloth:#d0bd91', (.19, .34, -.77), (.97, .34, .5), .004, n=5)
    # Open instrument basket for tips and a few fallen petals.
    _basket(stock, 1.03, 1.08, -.79, .16, .12)
    for i in range(7):
        a = rng.random() * TAU
        _petal(stock, 'cloth:#e9a55c', rng.uniform(-1.1, 1.1), rng.uniform(.02, 1.35), -.77, a, .055, .018)


def goods(stock, kind, seed=0):
    """Populate one transformed stall frame with its recognisable merchandise."""
    rng = random.Random(seed)
    builders = {
        'noodle': _noodle,
        'sausage': _sausage,
        'rice': _rice,
        'roti': _roti,
        'tea': _tea,
        'mango': _mango,
        'umbrella': _parasol,
        'cotton': _cotton,
        'silver': _silver,
        'elephant': _elephant,
        'flower': _flowers,
        'lacquer': _lacquer,
        'massage': _massage,
        'music': _music,
    }
    try:
        builder = builders[kind]
    except KeyError as exc:
        raise ValueError(f'unknown stall-goods kind: {kind}') from exc
    builder(stock, rng)
