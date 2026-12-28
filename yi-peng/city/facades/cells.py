"""cells.py: the 64 walls of the sheet, each a function of one Cell, in the fixed order of ROWS. What is seen, not how: tools in bits.py, fixtures in fix.py."""
import math
import numpy as np
from bits import W, H, EDGE, BAND, PROUD, PLASTER, lin, mix
from fix import *

A, B = EDGE, W-EDGE                    # inner edges of the pilasters
F0 = .10                               # shop floor above the pavement
CEIL = 2.72                            # ceiling of a shop

ROWS = [
    ('ground', 'shutter_grey shutter_green shutter_half_open folding_steel_gate folding_teak_doors shutter_two_small garage_gate plain_door_and_window'),
    ('ground', 'noodle_shop coffee_glass coffee_teak grocery fruit_stall bakery bar_restaurant_open convenience_glass'),
    ('ground', 'massage laundry_machines motorbike_rental tour_desk pharmacy tailor_clothes barber bookshop_gifts'),
    ('ground', 'guesthouse_lobby hotel_glass_lobby house_porch garden_wall_with_gate teak_house_ground office_glass clinic blank_wall_meters'),
    ('upper', 'windows_three_ac windows_grille balcony_steel_rail balcony_plants vent_blocks_window louvre_glass teak_shutters closed_wall_ac'),
    ('upper', 'hotel_balcony hotel_window glass_big french_windows brick_arch office_band balcony_concrete laundry_line'),
    ('any', 'teak_boards_window teak_boards teak_balcony school_corridor school_windows temple_wall_window temple_wall temple_door'),
    ('any', 'plaster_blank plaster_stained plaster_pipe_ac brick_bare block_wall corrugated_wall small_window painted_two_tone'),
]
NAMES = [(n, f) for f, r in ROWS for n in r.split()]
FLOOR = dict(teak_boards_window='upper', teak_boards='any', teak_balcony='upper', school_corridor='any', school_windows='any', temple_wall_window='any', temple_wall='any', temple_door='ground')


def sidewalk(c, power=6, col=WHITE, x0=.5, x1=3.5): c.lamp((x0+x1)/2, -.75, 2.45, x1-x0, .12, power, col, 'into')


def shop(c, x0=A+.02, x1=B-.02, top=CEIL, walls='#e8e2d4', back=None, floor='#b9b0a2', power=26, col=WHITE, deep=1.36, box='#b7bab8', m='matte', backm=None, day=13., open_=2.62, ceil='#efece4'):
    """an open shop: hole over the whole width, room behind, the rolled-up shutter in its box above"""
    frame(c); wall(c, [(x0, x1, F0, open_)], z0=F0); room(c, x0, x1, F0, top, .14, deep, walls, back, floor, ceil, m, backm); lit(c, x0, x1, top, .14, deep, power, col, day); sidewalk(c, power*.42, col)
    if box: hood(c, x0, x1, open_-.02, 2.93, box, y=-.02); [c.box('steel', '#9b9e9d', a, b, .02, .10, F0, open_, b=.004) for a, b in ((x0, x0+.05), (x1-.05, x1))]


# ================================================================ row 0: ground floor, closed
def shutter_grey(c):
    c.dirt = .8; frame(c); wall(c, [(A+.06, B-.06, F0, 2.60)], z0=F0); shutter(c, A+.11, B-.11, F0, 2.60, .08, '#b9bdbc', vents=2); hood(c, A+.06, B-.06, 2.56, 2.90, '#aeb2b1')
    for z, a, b in ((1.0, 2.35, B-.12), (1.60, A+.12, 1.3)): c.box('paint', '#c9cbc7' if a > 2 else '#a5a9a8', a, b, .066, .08, z-.032, z+.034, b=.012)        # slats that were changed, in another grey
    for x in (A+.35, B-.35): c.box('steel', '#8c8f8e', x-.03, x+.03, -.02, .05, F0, F0+.05, b=.004); c.box('steel', '#c9a35a', x-.018, x+.018, .02, .045, F0+.04, F0+.09, b=.005)
    for x in (.42, 1.1, 2.2, 3.3, 3.62): drip(c, x, F0+c.r.uniform(.25, .5), .3, c.r.uniform(.03, .08), .55, '#7d4a2a', y=.0605)
    c.box('steel', '#8f9291', 1.93, 2.07, .04, .066, .62, .66, b=.006); c.box('matte', '#3b3f3f', 1.985, 2.015, .045, .066, .52, .62, b=.004)
    for x, z, w, h, q in ((1.46, 1.33, .13, .085, '#e3b03a'), (1.62, 1.31, .10, .10, '#f2efe6'), (2.52, 1.30, .14, .08, '#c8433a'), (2.50, 1.20, .12, .07, '#5f9ab8')): c.box('matte', q, x, x+w, .0635, .066, z, z+h, b=0, vary=.1)       # small stickers, blank


def shutter_green(c):
    c.dirt = 1.; frame(c); wall(c, [(A+.04, B-.04, F0, 2.55)], z0=F0); hood(c, A+.04, B-.04, 2.52, 2.92, '#7ba796', m='galv')
    shutter(c, A+.09, 1.96, F0, 2.55, .08, '#80ae9c', m='galv'); shutter(c, 2.04, B-.09, F0, 2.55, .08, '#74a391', m='galv'); c.box('paint', '#5d8576', 1.95, 2.05, -.0, .12, F0, 2.55, b=.006)
    for x in (.85, 2.95): c.box('steel', '#9a9d9b', x-.07, x+.07, .03, .06, .52, .56, b=.006); c.box('matte', '#3b3f3f', x-.012, x+.012, .035, .06, .44, .52, b=.003); drip(c, x, .50, .38, .07, .6, '#7d4a2a', y=.0605)
    for _ in range(9): x = c.r.uniform(.25, 3.75); abs(x-2) > .1 and drip(c, x, c.r.uniform(1.2, 2.5), c.r.uniform(.4, 1.), c.r.uniform(.05, .2), c.r.uniform(.15, .35), '#3f5a4e', y=.0605, soft=True)


def shutter_half_open(c):
    c.dirt = .7; frame(c); wall(c, [(A+.06, B-.06, F0, 2.60)], z0=F0); room(c, A+.06, B-.06, F0, CEIL, .14, 1.3, '#cfc6b4', '#b9ae9a', '#8f877b', '#cfc9bd'); shutter(c, A+.11, B-.11, 1.42, 2.60, .08, '#c9c4b4', vents=2); hood(c, A+.06, B-.06, 2.56, 2.90, '#bdb8a9')
    lit(c, .3, 3.7, 1.9, .3, 1., 12, WARM, 7); bulb(c, 2.15, .75, 1.22, .035, 2.5); scooter(c, 3.05, .62, F0, '#3a6f9a', .98, .25)
    for x, w, h, col in ((.32, .44, .34, '#b98e5e'), (.80, .38, .30, '#c49a6a'), (.36, .40, .28, '#a97f52')): z = F0 if x != .36 else F0+.345; c.box('matte', col, x, x+w, .62, 1.0, z, z+h, b=.006); c.box('gloss', '#d9c79a', x+w*.45, x+w*.55, .615, 1.0, z, z+h+.002, b=0)
    crate(c, 1.28, 1.72, .70, 1.05, F0, F0+.28, '#c8372f'); [bottle(c, 1.34+.1*k, .86, F0+.10, .27, .036, '#cfe3e8', '#3b73a8') for k in range(4)]; stool(c, 2.25, .48, F0, .45, '#c8372f'); shelf(c, .3, 2.0, 1.12, (1.05, 1.45, 1.85), .28, '#8f7a5e', 'pj', .8)


def folding_steel_gate(c):
    c.dirt = .7; frame(c); wall(c, [(A+.04, B-.04, F0, 2.66)], z0=F0); room(c, A+.04, B-.04, F0, CEIL, .14, 1.36, '#d9d3c2', '#cfd6cc', '#a49b8d'); lit(c, .3, 3.7, CEIL, .3, 1.1, 14, COOL, 5); tube(c, 1.2, 2.1, 1.30, 2.45)
    # behind the gate: a cabinet, the little red house shrine on the floor, a table folded away
    c.box('wood', '#7b5534', .35, 1.45, 1.02, 1.46, F0, 1.75, b=.01); [c.box('glass', '#ffffff', a, a+.46, 1.0, 1.015, .95, 1.68, b=0) for a in (.42, .92)]; shelf(c, .42, 1.38, 1.03, (.98, 1.33, 1.66), .1, '#6b4a2d', 'pjc', .9)
    c.box('gloss', '#b3261f', 1.75, 2.25, 1.05, 1.42, F0, F0+.50, b=.01); c.prism('gloss', '#c8372f', [(1.68, .60), (2.32, .60), (2.18, .74), (1.82, .74)], 1.0, 1.44); c.box('gold', '#d9a441', 1.83, 2.17, 1.035, 1.06, .20, .52, b=.004); [bulb(c, x, 1.0, .50, .022, None, '#ff5a3a', 5.) for x in (1.80, 2.20)]
    c.box('gloss', '#9fc3d4', 2.72, 2.80, .95, 1.4, F0, F0+.95, b=.01); scooter(c, 3.25, .80, F0, '#2f3f55', .95, -.2)
    # the gate: channels and scissor links
    xs = np.linspace(A+.08, B-.08, 33); col = '#7f98a0'
    for i, x in enumerate(xs): c.box('paint', col, x-.013, x+.013, .02, .05, F0+.03, 2.62, b=.003, vary=.05)
    for z0 in (.28, .98, 1.68):
        for a, b in zip(xs, xs[2:]): c.rod('paint', mix(col, '#2a3a40', .25), (a, .015, z0), (b, .015, z0+.62), .006, n=5, cap=False); c.rod('paint', mix(col, '#2a3a40', .25), (b, .012, z0), (a, .012, z0+.62), .006, n=5, cap=False)
    c.box('paint', '#5e747b', A+.04, B-.04, -.01, .08, 2.60, 2.70, b=.006); c.box('steel', '#8f9493', A+.04, B-.04, .0, .07, F0, F0+.03, b=.003); c.box('steel', '#a9aca9', 1.96, 2.06, -.01, .02, 1.15, 1.32, b=.006); c.box('paint', mix(col, '#000000', .1), 1.94, 2.08, .0, .06, F0+.03, 2.62, b=.004); hood(c, A+.04, B-.04, 2.68, 2.93, '#8b8f8c')


def folding_teak_doors(c):
    c.dirt = .5; frame(c); wall(c, [(A+.02, B-.02, F0, 2.90)], z0=F0); room(c, A+.02, B-.02, F0, 2.90, .16, .9, '#b7a384', '#a89272', '#6f5a44', '#9a8468'); lit(c, .3, 3.7, 2.86, .3, .7, 9, WARM, 3)
    c.box('woodh', TEAK_DARK, A, B, -.05, .12, 2.80, 2.93, b=.01); c.box('woodh', TEAK_DARK, A, B, -.04, .12, 2.26, 2.37, b=.01); c.box('woodh', '#5b4634', A, B, -.06, .14, F0, F0+.07, b=.008); [c.box('wood', TEAK_DARK, a, b, -.04, .12, F0, 2.9, b=.008) for a, b in ((A, A+.09), (B-.09, B), (1.955, 2.045))]
    for x0, x1 in ((A+.09, 1.955), (2.045, B-.09)): scrolls(c, x0, x1, 2.37, 2.80, .03, '#6e4a2e')
    n = 8; w = (B-A-.27)/n
    for i in range(n):                                                    # eight leaves of three old boards; every leaf has weathered in its own way
        a = A+.09+w*i+(.09 if i > 3 else 0); t = .07 if i % 2 else .045; col = mix('#744b2e', '#957355', c.r.random()); c.box('matte', '#24160d', a, a+w, t+.012, t+.03, F0+.07, 2.27, b=0)
        planks(c, a+.006, a+w-.006, F0+.08, 2.265, t, .145, col, vary=.13)
        for z in (.40, 1.90): c.box('woodh', mix(col, '#2a1a10', .25), a+.014, a+w-.014, t-.034, t-.015, z, z+.10, b=.004); [c.ball('steel', '#4a4540', (x, t-.036, z+.05), .010, n=7) for x in np.linspace(a+.06, a+w-.06, 4)]
        if i % 2: [c.box('steel', '#4a4540', a-.055, a+.055, t-.05, t-.03, z, z+.04, b=.004) for z in (.43, 1.93)]
        for _ in range(3): drip(c, c.r.uniform(a+.05, a+w-.05), c.r.uniform(1.2, 2.2), c.r.uniform(.4, 1.0), c.r.uniform(.03, .10), c.r.uniform(.25, .5), '#3a2a1c', y=t-.0235, soft=True)
        for _ in range(2): drip(c, c.r.uniform(a+.05, a+w-.05), c.r.uniform(.5, 1.0), c.r.uniform(.3, .45), c.r.uniform(.06, .16), c.r.uniform(.2, .4), '#a89a86', y=t-.0237, soft=True)
    for x in (1.90, 2.10): c.turn('steel', '#6a6152', [(.034, 0), (.034, .006), (.0001, .010)], (x, .02, 1.22), n=14, axis='y'); t_ = np.linspace(0, 2*math.pi, 13); c.tube('steel', '#6a6152', [(x+.032*math.sin(q), .003, 1.19-.032+.032*math.cos(q)) for q in t_], .006, n=6)
    c.box('steel', '#8f8a80', 1.93, 2.07, -.07, -.04, 1.02, 1.05, b=.004); c.box('steel', '#c9a35a', 1.97, 2.03, -.09, -.05, .94, 1.02, b=.008)


def shutter_two_small(c):
    c.dirt = .8; frame(c); hs = [(.30, 1.82, F0, 2.42), (2.18, 3.70, F0, 2.42)]; wall(c, hs, z0=F0)
    for (a, b, p, q), col in zip(hs, ('#d8cfb8', '#9fb8c2')): shutter(c, a+.05, b-.05, p, q, .09, col, vents=1); hood(c, a, b, 2.38, 2.66, mix(col, '#ffffff', .15), y=-.045); [drip(c, c.r.uniform(a+.1, b-.1), c.r.uniform(1.4, 2.3), c.r.uniform(.4, 1.), c.r.uniform(.05, .2), c.r.uniform(.12, .3), y=.0705, soft=True) for _ in range(5)]
    breaker(c, 2.0, 1.72, .18, .25); conduit(c, [(2.0, -.02, 1.84), (2.0, -.02, 3.02)]); c.box('paint', '#b8433a', 1.88, 2.12, -.11, .0, 1.12, 1.40, b=.012); c.box('matte', '#2a2222', 1.92, 2.08, -.114, -.10, 1.33, 1.345, b=0); hoodmould(c, .30, 1.82, 2.68, out=.10); hoodmould(c, 2.18, 3.70, 2.68, out=.10)
    z = pot(c, 2.0, .0, F0, .12, .24, '#a4613f'); plant(c, 2.0, .0, z, .55, 'croton', n=40)


def car_front(c, x, y, z, col):
    """the nose of a parked pickup, no maker's sign"""
    c.prism('gloss', col, [(x-.86, z+.32), (x+.86, z+.32), (x+.89, z+.60), (x+.86, z+.90), (x+.80, z+.99), (x-.80, z+.99), (x-.86, z+.90), (x-.89, z+.60)], y, y+.5); c.prism('gloss', mix(col, '#ffffff', .15), [(x-.80, z+.97), (x+.80, z+.97), (x+.74, z+1.10), (x-.74, z+1.10)], y+.02, y+.5); c.prism('gloss', col, [(x-.76, z+1.08), (x+.76, z+1.08), (x+.60, z+1.66), (x+.52, z+1.72), (x-.52, z+1.72), (x-.60, z+1.66)], y+.45, y+.9); c.prism('gloss', '#3d5058', [(x-.68, z+1.12), (x+.68, z+1.12), (x+.54, z+1.62), (x-.54, z+1.62)], y+.43, y+.5, vary=0)
    c.prism('gloss', '#9fb4ba', [(x-.60, z+1.30), (x-.18, z+1.62), (x-.50, z+1.62)], y+.428, y+.43, vary=0); [c.rod('matte', '#16191a', (x+a, y+.42, z+1.13), (x+a+.34, y+.42, z+1.26), .008, n=5) for a in (-.52, .04)]; c.box('gloss', '#d9a63c', x-.10, x+.10, y+.424, y+.43, z+1.14, z+1.19, b=.0)
    c.box('matte', '#25282a', x-.52, x+.52, y-.02, y+.02, z+.60, z+.84, b=.02); [c.box('steel', '#c9cdcd', x-.50, x+.50, y-.035, y-.015, z+q, z+q+.022, b=.004) for q in (.645, .715, .785)]; c.box('gloss', mix(col, '#2a2a2a', .55), x-.91, x+.91, y-.07, y+.05, z+.28, z+.54, b=.04); c.box('gloss', '#e9e7df', x-.20, x+.20, y-.085, y-.06, z+.36, z+.47, b=.004)
    for s in (-1, 1): c.box('gloss', '#eef3f4', x+s*.69-.14, x+s*.69+.14, y-.03, y+.02, z+.63, z+.83, b=.03); c.ball('steel', '#dfe6e8', (x+s*.69, y-.03, z+.73), (.07, .02, .07), n=14); c.box('gloss', '#e58a2a', x+s*.86-.03, x+s*.86+.03, y-.025, y+.02, z+.63, z+.80, b=.01); c.turn('matte', '#1e1f20', [(.30, -.1), (.31, .1)], (x+s*.72, y+.25, z+.31), n=22, axis='x'); c.box('gloss', col, x+s*.98-.09, x+s*.98+.09, y+.42, y+.5, z+1.12, z+1.30, b=.03)


def garage_gate(c):
    c.dirt = .7; frame(c); wall(c, [(A+.06, B-.06, F0, 2.66)], z0=F0); room(c, A+.06, B-.06, F0, CEIL, .14, 1.5, '#cfcabd', '#c9c4b6', '#8d877c'); lit(c, .3, 3.7, CEIL, .3, 1.2, 12, WHITE, 13); sidewalk(c, 2.0, WHITE); tube(c, 1.5, 2.5, 1.35, 2.52); car_front(c, 1.72, .55, F0, '#d9dcdb')
    # what gathers behind a car: a ladder, a shelf with cans, a broom, a gas bottle
    [c.rod('wood', '#b9975a', (x, 1.45, F0), (x+.05, 1.5, 2.35), .02, n=8) for x in (3.18, 3.52)]; [c.rod('wood', '#b9975a', (3.18+.004*k, 1.46, .35+.28*k), (3.53+.004*k, 1.46, .35+.28*k), .014, n=6) for k in range(8)]; shelf(c, .28, .78, 1.3, (1.35, 1.70, 2.05), .25, '#8f7a5e', 'cp', .9, top=.2); c.turn('gloss', '#3f7f5a', [(.13, 0), (.16, .04), (.16, .42), (.10, .52), (.05, .54), (.05, .62)], (2.98, .9, F0), n=20); c.box('gloss', '#c8372f', 3.60, 3.74, .8, 1.2, F0, .55, b=.02)
    col = '#8d9aa0'; edge = '#6d7a80'
    for a, b in ((A+.08, 1.985), (2.015, B-.08)):
        for u, v, p, q in ((a, a+.055, F0+.04, 2.32), (b-.055, b, F0+.04, 2.32), (a, b, F0+.04, F0+.10), (a, b, .56, .61), (a, b, 1.42, 1.47), (a, b, 2.26, 2.32)): c.box('paint', edge, u, v, .02, .07, p, q, b=.004)
        for x in np.arange(a+.075, b-.07, .105): c.box('paint', col, x, x+.095, .038, .055, F0+.10, .56, b=.012, vary=.03)
        for x in np.linspace(a+.055, b-.055, 13)[1:-1]: c.box('paint', col, x-.011, x+.011, .035, .06, .61, 2.26, b=.003); c.turn('paint', edge, [(.001, .13), (.022, .05), (.010, .0)], (x, .047, 2.32), n=8)
        m = (a+b)/2; t = np.linspace(0, 2*math.pi, 25); c.tube('paint', edge, [(m+.20*math.cos(q), .03, 1.87+.20*math.sin(q)) for q in t], .011, n=6); c.prism('paint', edge, [(m, 1.72), (m+.10, 1.87), (m, 2.02), (m-.10, 1.87)], .02, .04)
    c.box('steel', '#a6a8a4', 1.93, 2.07, .0, .03, 1.18, 1.24, b=.006); c.box('steel', '#c9a35a', 1.975, 2.025, -.012, .02, 1.07, 1.18, b=.008); [drip(c, x, .56, .4, .05, .5, '#7d4a2a', y=.0372) for x in (.5, 1.4, 2.6, 3.4)]


def plain_door_and_window(c):
    c.dirt = .6; frame(c); wall(c, [(.62, 1.52, F0, 2.42), (2.12, 3.42, .95, 2.18)], z0=F0); room(c, A+.05, B-.05, F0, CEIL, .16, 1.2, '#ddd2bd'); lit(c, 1.6, 3.7, CEIL, .3, .9, 12, WARM, 7)
    door(c, .68, 1.46, F0, 2.06, .06, '#7d9a92', ((.07, .40), (.46, .92)), 'paint', fc='#e8e4d8'); [c.box('paint', '#e8e4d8', .66, 1.48, .05, .07, z, z+.035, b=.003) for z in np.arange(2.14, 2.40, .055)]
    slider(c, 2.12, 3.42, .95, 2.18, .11, '#cfd1cc', 2); drape(c, 2.16, 2.62, .98, 2.16, .24, '#d9b98a', 5); drape(c, 3.02, 3.40, .98, 2.16, .24, '#d9b98a', 4); bars(c, 2.12, 3.42, .95, 2.18, -.02, '#e6e4dc', .16, style='scroll'); sill(c, 2.12, 3.42, .95); hoodmould(c, 2.12, 3.42, 2.24, out=.28)
    c.box('gloss', '#3a4a4c', 1.00, 1.14, -.10, -.02, 2.50, 2.56, b=.01); c.ball('glow:6', WHITE, (1.07, -.09, 2.44), (.06, .05, .07), n=14, vary=0); c.lamp(1.07, -.16, 2.36, .12, .1, 2.2, WHITE, 'down'); shoes(c, .55, -.09+.12, F0, 3); c.box('paint', '#b8c1c0', 1.66, 1.90, -.10, .0, 1.22, 1.52, b=.01); c.box('matte', '#26292a', 1.70, 1.86, -.104, -.09, 1.44, 1.455, b=0); c.box('wood', '#a5805a', .80, 1.34, -.02, .10, F0, F0+.02, b=.004)


# ================================================================ row 1: food and shops
def noodle_shop(c):
    shop(c, walls='#e9e4d6', back='#e9e6dc', power=30, col=COOL, box='#a9b3b2'); c.face('tile:.2:.2:0', '#dfe8e4', [(A+.02, 1.49, F0), (B-.02, 1.49, F0), (B-.02, 1.49, 1.45), (A+.02, 1.49, 1.45)], vary=0); c.box('gloss', '#5f9aa8', A, B, 1.475, 1.49, 1.45, 1.49, b=0)
    tube(c, 1.0, 2.1, .9, 2.55); tube(c, 2.6, 3.6, .9, 2.55); fan(c, 1.86, 1.36, 2.12); picture(c, 3.18, 3.62, 1.72, 2.10, 1.49, 2, '#c9a24a'); c.box('gloss', '#c8372f', 2.10, 2.32, 1.44, 1.49, 1.72, 2.12, b=.004); c.box('gloss', '#f4efe2', 2.12, 2.30, 1.435, 1.45, 1.74, 1.96, b=0)
    # way to the kitchen: dark opening with a short cloth, a shelf with bowls beside it
    c.box('matte', '#4a4640', 2.50, 3.08, 1.47, 1.492, F0, 2.05, b=0); [drape(c, 2.50+.29*k, 2.78+.29*k, 1.42, 2.02, 1.45, q, 3, .012) for k, q in enumerate(('#33476b', '#33476b'))]; c.box('wood', '#8a6a48', 2.45, 2.50, 1.45, 1.49, F0, 2.10, b=.004); c.box('wood', '#8a6a48', 3.08, 3.13, 1.45, 1.49, F0, 2.10, b=.004); c.box('woodh', '#8a6a48', 2.45, 3.13, 1.45, 1.49, 2.05, 2.11, b=.004)
    c.box('steel', '#c3c7c7', 1.66, 2.40, 1.22, 1.46, 1.18, 1.20, b=.003)
    for k in range(4): [c.turn('gloss', '#f2efe6' if k % 2 else '#dfe9ea', [(.05, 0), (.085, .05), (.088, .056)], (1.76+k*.18, 1.33, 1.20+j*.026), n=18) for j in range(6)]
    # the noodle cart: steel, glass case with noodles and toppings, the big pot
    x0, x1 = .24, 1.62; c.box('steel', STEEL, x0, x1, .10, .62, .42, .98, b=.008); c.box('paint', '#4f93a8', x0+.04, x1-.04, .092, .11, .48, .90, b=.004); [c.box('gloss', '#e9d9a0', x0+.04, x1-.04, .086, .10, z, z+.02, b=0) for z in (.53, .83)]; [c.turn('gloss', q, [(.10, 0), (.0001, .003)], (x, .088, .69), n=22, axis='y') for x, q in ((.60, '#e9d9a0'), (.93, '#e9d9a0'), (1.26, '#e9d9a0'))]; [c.turn('gloss', q, [(.07, 0), (.0001, .003)], (x, .083, .69), n=20, axis='y') for x, q in ((.60, '#c8563a'), (.93, '#d9913a'), (1.26, '#c8563a'))]
    for x in (x0+.10, x1-.10): c.turn('matte', '#26282a', [(.10, .02), (.135, .02), (.145, 0), (.135, -.02)], (x, .14, F0+.145), n=26, axis='y'); [c.rod('steel', '#a9adad', (x, .125, F0+.145), (x+math.cos(a)*.11, .125, F0+.145+math.sin(a)*.11), .006, n=5) for a in np.arange(0, 6.2, math.pi/4)]; c.turn('steel', '#a9adad', [(.03, .03), (.0001, .035)], (x, .13, F0+.145), n=14, axis='y')
    c.box('steel', '#d9dcdc', x0-.03, x1+.03, .06, .64, .97, 1.0, b=.005); [c.box('steel', '#cfd2d2', x-.012, x+.012, .10, .125, 1.0, 1.62, b=.002) for x in (x0+.02, .72, 1.02)]; c.box('steel', '#d9dcdc', x0, 1.05, .08, .55, 1.60, 1.64, b=.004); c.box('steel', '#cfd2d2', x0, 1.05, .11, .52, 1.29, 1.305, b=.002); c.box('gloss', '#f2ead4', x0+.05, .98, .30, .50, 1.0, 1.02, b=0); [sack(c, .36+.16*k, .22, 1.64, .15, .12, '#eef2f2') for k in range(4)]
    for x in (.33, .47, .61): heap(c, x-.06, x+.07, .18, 1.02, 'egg', 2, .6)
    for x in np.arange(.80, 1.0, .055): c.ball('gloss', '#c98a5a', (x, .2, 1.05), .026, n=10); c.ball('gloss', '#d9a06a', (x+.02, .25, 1.09), .026, n=10)
    for x in np.arange(.32, .72, .10): c.box('matte', '#b5583a', x-.022, x+.022, .25, .30, 1.33, 1.56, b=.014, vary=.15); c.rod('steel', '#9da1a1', (x, .27, 1.55), (x, .27, 1.60), .004, n=4)
    for x in np.arange(.78, 1.0, .07): c.ball('cloth', '#eddca0', (x, .28, 1.36), (.036, .05, .036), n=12)
    for x, r in ((1.22, .13), (1.48, .11)): c.turn('steel', '#dadddd', [(r, 0), (r, .24), (r+.012, .25), (r, .26)], (x, .34, 1.0), n=26); c.turn('steel', '#c3c7c7', [(r*1.02, .26), (r*.7, .31), (.03, .335), (.03, .36), (.0001, .365)], (x, .34, 1.0), n=26)
    c.tube('steel', '#b9bcbc', [(1.05, .12, 1.8), (1.62, .12, 1.8)], .008); [c.rod('steel', '#b9bcbc', (x, .12, 1.0), (x, .12, 1.8), .008, n=6) for x in (1.05, 1.62)]; [c.rod('steel', '#c9cccc', (x, .11, 1.79), (x, .11, 1.60), .005) or c.ball('steel', '#d5d8d8', (x, .10, 1.58), (.045, .02, .045), n=12) for x in (1.18, 1.32, 1.46)]
    # tables, stools, jars, tissues, the water jug
    for x, y, col in ((2.30, .34, '#c8372f'), (3.22, .50, '#2f7fb8')):
        table(c, x-.36, x+.36, y, y+.55, top='#e4dfcf' if x < 3 else '#cfe0dc'); [stool(c, x+s, y-.10, F0, .45, col) for s in (-.24, .24)]; [stool(c, x+s, y+.72, F0, .45, col) for s in (-.2, .2)]
        for k in range(4): can(c, x-.1+k*.055, y+.2, .84, .07, .024, ['#d9dbd8', '#c8372f', '#e9c65a', '#8fae3a'][k])
        c.turn('gloss', '#e8e4d8', [(.035, 0), (.045, .13)], (x+.2, y+.2, .84), n=12); [c.rod('gloss', '#c9372f', (x+.2+k*.008-.015, y+.2, .90), (x+.2+k*.016-.03, y+.2, 1.06), .003, n=4) for k in range(5)]; c.box('gloss', '#e88aa0' if x < 3 else '#8fc3d4', x-.30, x-.17, y+.16, y+.26, .84, .92, b=.012); c.box('cloth', '#f7f5ee', x-.25, x-.22, y+.19, y+.22, .92, .97, b=.004)
    c.turn('steel', '#c9cdcd', [(.13, 0), (.14, .02), (.14, .30), (.10, .34), (.02, .36), (.0001, .38)], (2.02, 1.30, 1.0-.9+.02), n=20) if 0 else None
    c.box('gloss', '#c8372f', 3.55, 3.86, 1.0, 1.4, F0, .62, b=.02); c.box('gloss', '#f2efe6', 3.54, 3.87, .99, 1.41, .62, .69, b=.02)


def espresso(c, x, y, z, col='#d5d8d8'):
    c.box('steel', col, x-.34, x+.34, y, y+.45, z+.10, z+.46, b=.02); c.box('matte', '#26282a', x-.31, x+.31, y-.02, y+.02, z+.20, z+.34, b=.006); c.box('steel', '#b9bdbd', x-.34, x+.34, y-.06, y+.45, z+.02, z+.07, b=.008); [c.turn('matte', '#1f2021', [(.034, 0), (.034, .05)], (q, y-.03, z+.20), n=14) or c.rod('wood', '#5a3a22', (q, y-.05, z+.21), (q, y-.17, z+.20), .012, n=8) for q in (x-.17, x+.17)]
    [c.turn('gloss', '#f2efe6', [(.020, 0), (.032, .05), (.035, .055)], (x-.27+k*.075, y+.1, z+.46), n=12) for k in range(8)]; [c.ball('steel', '#e9ecec', (q, y-.03, z+.40), .018, n=10) for q in (x-.29, x+.29)]


def cakecase(c, x0, x1, y, z, h, kinds, col='#e9e6de', levels=2):
    """glass case with cakes and bread"""
    c.box('gloss', col, x0, x1, y, y+.5, z, z+h*.42, b=.006); zt = z+h*.42; c.face('matte', '#f6f1e4', [(x0, y+.45, zt), (x1, y+.45, zt), (x1, y+.45, z+h), (x0, y+.45, z+h)], vary=0); [c.box('steel', '#cfd2d2', a-.008, a+.008, y, y+.016, zt, z+h, b=.002) for a in (x0+.008, x1-.008)]; c.box('steel', '#d9dcdc', x0, x1, y, y+.5, z+h-.015, z+h, b=.002)
    for l in range(levels):
        zz = zt+(h*.58-.03)*l/levels; l and c.box('glass', '#ffffff', x0+.01, x1-.01, y+.03, y+.4, zz-.008, zz, b=0); x = x0+.10
        while x < x1-.08: kind = c.r.choice(kinds); cake(c, x, y+.16, zz+.004, kind); x += c.r.uniform(.15, .19)
    c.face('glass', '#ffffff', [(x0, y+.005, zt), (x1, y+.005, zt), (x1, y+.005, z+h), (x0, y+.005, z+h)], vary=0); c.lamp((x0+x1)/2, y+.22, z+h-.03, (x1-x0)*.9, .1, 2.4, WHITE, 'down', 1.4); c.rod('glow:3', WHITE, (x0+.04, y+.06, z+h-.025), (x1-.04, y+.06, z+h-.025), .006, n=6)


def cake(c, x, y, z, kind):
    if kind == 'loaf': c.ball('matte', c.r.choice(['#c98a48', '#b9753a', '#d9a05a']), (x, y, z+.045), (.075, .06, .045), n=14); [c.rod('matte', '#e9c48a', (x-.04+k*.035, y-.045, z+.07), (x-.02+k*.035, y-.05, z+.05), .004, n=4) for k in range(3)]
    elif kind == 'round': c.turn('matte', '#f4e6cf', [(.075, 0), (.075, .06), (.07, .065), (.0001, .065)], (x, y, z), n=22); c.turn('gloss', c.r.choice(['#7a4630', '#d6455a', '#f2d36b', '#f7f2e8']), [(.077, .045), (.077, .062), (.07, .07), (.0001, .07)], (x, y, z), n=22); [c.ball('gloss', '#c8303a', (x+math.cos(k*1.05)*.05, y+math.sin(k*1.05)*.05, z+.078), .012, n=8) for k in range(6)]
    elif kind == 'bun': [c.ball('matte', c.r.choice(['#d49a56', '#c4853f']), (x+dx, y, z+.028), (.038, .038, .03), n=12) for dx in (-.04, .04)]
    elif kind == 'cup': c.turn('matte', c.r.choice(['#7a5233', '#e9d9c0']), [(.026, 0), (.038, .05)], (x, y, z), n=14); c.ball('gloss', c.r.choice(['#f2c9d2', '#f7f0e2', '#7a4a30', '#a9cfa8']), (x, y, z+.06), (.04, .04, .035), n=12); c.ball('gloss', '#c8303a', (x, y, z+.095), .01, n=8)
    elif kind == 'crois': [c.ball('matte', mix('#c98a40', '#e0ab62', c.r.random()), (x-.05+.025*k, y-.01*math.sin(k*.8), z+.025+.012*math.sin(k*.78)), (.022, .03, .026+.01*math.sin(k*.78)), n=10) for k in range(5)]
    else: c.prism('gloss', c.r.choice(['#8a5030', '#f2dba0', '#e8a0ac']), [(x-.055, z), (x+.055, z), (x+.055, z+.07), (x-.055, z+.07)], y-.04, y+.05); c.box('gloss', '#fbf6ea', x-.056, x+.056, y-.042, y+.05, z+.062, z+.075, b=.003); c.box('gloss', '#fbf6ea', x-.056, x+.056, y-.042, y+.05, z+.03, z+.038, b=0)


def coffee_glass(c):
    c.dirt = .35; frame(c); wall(c, [(A+.04, B-.04, F0, 2.72)], z0=F0); room(c, A+.04, B-.04, F0, 2.86, .20, 1.34, '#e9e5da', '#d9cdb8', '#a99c8a', '#e6e2d8'); lit(c, .3, 3.7, 2.86, .4, 1., 22, WHITE, 27); sidewalk(c, 5, WHITE); fc = '#25282a'
    planks(c, .3, 3.72, F0+.02, 2.84, 1.53, .12, '#c79d70', 'wood', vary=.08); counter(c, .34, 2.42, .85, 1.3, front='#d9b48a', top='#efece4', kick='#2b2b2b'); espresso(c, 1.02, .90, 1.05); cakecase(c, 1.62, 2.36, .86, 1.05, .42, ['round', 'crois', 'slice', 'cup'])
    shelf(c, .4, 2.3, 1.30, (1.78, 2.10, 2.42), .2, '#7a5535', 'jc', .85, sides=False, top=.0, pal=COFFEE, lid='#3a2a20'); c.box('paint', '#23282a', 2.52, 2.62, 1.44, 1.5, 1.6, 2.5, b=.004) if 0 else None
    for x in (.75, 1.4, 2.05): pendant(c, x, .95, 1.98, .15, .15, 2.84, '#2c3436', 'dome')
    for x in (2.75, 3.4): c.turn('woodh', '#a97a4e', [(.27, .72), (.28, .74), (.27, .76), (.0001, .76)], (x-.02, .70, F0), n=26); c.rod('paint', fc, (x-.02, .70, F0), (x-.02, .70, F0+.72), .02); c.turn('paint', fc, [(.2, 0), (.19, .02), (.02, .03)], (x-.02, .70, F0), n=22); c.turn('gloss', '#f2efe6', [(.025, 0), (.04, .06)], (x-.08, .62, F0+.76), n=14)
    chair(c, 2.62, 1.12, F0, '#2f3436', .36, 'paint', h=.80); chair(c, 3.28, 1.12, F0, '#2f3436', .36, 'paint', h=.80); picture(c, 2.72, 3.12, 1.70, 2.22, 1.50, 5, '#26292b'); picture(c, 3.24, 3.60, 1.78, 2.14, 1.50, 3, '#26292b'); z = pot(c, 3.60, 1.2, F0, .14, .30, '#e6e2d8', 'tall'); plant(c, 3.60, 1.2, z, .95, 'monstera')
    # black steel front: door on the right, three tall panes, a line of panes above
    for a, b, p, q in ((A+.04, A+.10, F0, 2.72), (B-.10, B-.04, F0, 2.72), (A+.04, B-.04, 2.66, 2.72), (A+.04, B-.04, 2.18, 2.235), (A+.04, 2.62, F0, F0+.07), (2.60, 2.66, F0, 2.72), (3.56, 3.61, F0, 2.22), (1.32, 1.36, F0, 2.72), (3.10, 3.13, 2.2, 2.7), (.72, .745, 2.2, 2.7), (1.98, 2.005, 2.2, 2.7)): c.box('paint', fc, a, b, .08, .15, p, q, b=.004)
    c.box('paint', fc, 2.68, 3.54, .09, .13, F0+.01, F0+.12, b=.003); [c.box('paint', fc, a, b, .09, .13, F0+.01, 2.17, b=.003) for a, b in ((2.68, 2.73), (3.50, 3.55))]; c.box('paint', fc, 2.68, 3.55, .09, .13, 2.11, 2.17, b=.003); c.box('steel', '#c9a35a', 2.785, 2.805, .03, .05, .85, 1.55, b=.006)
    for a, b, p, q in ((A+.10, 1.32, F0+.07, 2.18), (1.36, 2.60, F0+.07, 2.18), (2.73, 3.50, F0+.12, 2.11), (A+.10, 2.60, 2.235, 2.66), (2.66, B-.10, 2.235, 2.66)): c.face('glass', '#ffffff', [(a, .11, p), (b, .11, p), (b, .11, q), (a, .11, q)])
    c.box('woodh', '#9a7046', .42, 1.95, -.09, .06, .46, .51, b=.006); [c.box('paint', fc, x-.02, x+.02, -.08, .05, F0, .46, b=.003) for x in (.55, 1.82)]; z = pot(c, 2.26, -.02, F0, .13, .30, '#5a5450', 'tall'); plant(c, 2.26, -.02, z, .55, 'snake', n=13)


def coffee_teak(c):
    c.dirt = .4; frame(c, post=('wood', TEAK_DARK), bandcol=TEAK_DARK); wall(c, [(A, B, F0, BAND)], z0=F0); room(c, A, B, F0, 2.86, .14, 1.36, '#c9ab82', '#b08a60', '#7a5a40', '#8a6a4a', m='wood'); lit(c, .3, 3.7, 2.86, .3, 1.1, 18, WARM, 13)
    c.box('woodh', TEAK_DARK, A, B, -.03, .12, 2.60, 3.02, b=.008); [c.box('wood', TEAK_DARK, a, b, -.02, .12, F0, 2.62, b=.008) for a, b in ((A, A+.10), (2.52, 2.64), (3.52, 3.62), (B-.08, B))]
    # serving window with a bar outside, on the right the open door
    planks(c, A+.10, 2.52, F0, 1.02, .06, .16, '#8a5c38', vary=.12); c.box('woodh', '#a9784a', A+.06, 2.56, -.10, .16, 1.02, 1.07, b=.008); [barstool(c, x, -.0, F0, .66, '#3a2a1e', '#a9784a', .15) for x in (.62, 1.36, 2.10)]
    counter(c, .35, 2.4, .72, 1.2, front='#9a6a42', top='#5a3a24'); espresso(c, .95, .76, 1.05, '#c9b27a'); shelf(c, .4, 2.35, 1.22, (1.45, 1.80, 2.15, 2.45), .24, '#6b4529', 'jjc', .9, m='woodh', top=.22, pal=COFFEE+['#8f3f2a', '#5f7a55'], lid='#2f2018'); [c.turn('gloss', q, [(.05, 0), (.056, .015), (.056, .16), (.045, .18), (.045, .2), (.0001, .2)], (1.52+k*.14, .86, 1.05), n=16) for k, q in enumerate(('#6a3f22', '#8a5a30', '#4a2a18', '#a97a4a', '#5a3520'))]
    for i, x in enumerate((.55, 1.30, 2.05, 3.08)): pendant(c, x, .55, 1.98+(i % 2)*.12, .13, .20, 2.84, '#d9b37a', 'basket')
    for a, b, s in ((A+.10, .62, 1), (2.02, 2.52, -1)): planks(c, a+.02, b, 1.10, 2.55, .02 if s else 0, .13, '#7d5232', vary=.1); [c.box('woodh', '#5a3a24', a+.03, b-.01, -.02, .0, z, z+.07, b=.004) for z in (1.22, 2.36)]
    c.box('woodh', '#7a5030', 2.70, 3.46, 1.0, 1.36, .52, .56, b=.006); c.box('woodh', '#7a5030', 2.70, 3.46, 1.34, 1.38, .60, 1.10, b=.006); [c.box('wood', '#6a4428', x-.02, x+.02, 1.0, 1.04, F0, .52, b=.003) for x in (2.76, 3.40)]; c.box('cloth', '#c96a3a', 2.80, 3.10, 1.12, 1.3, .60, .92, b=.05); c.box('cloth', '#3f6f7a', 3.08, 3.36, 1.10, 1.28, .60, .90, b=.05); picture(c, 2.80, 3.38, 1.45, 1.95, 1.49, 4, '#4a2e1a')
    planks(c, 3.62, B-.08, F0, 2.6, .05, .12, '#8a5c38'); z = pot(c, 2.78, .02, F0, .13, .26, '#8d4f33'); plant(c, 2.78, .02, z, .62, 'fern'); c.box('wood', '#5a3a24', .22, .60, -.05, -.02, .20, .96, b=.004) if 0 else None
    for k in range(9): x = .3+k*.425; z = 2.52-.10*math.sin(math.pi*((k*.425) % 1.7)/1.7); bulb(c, x, -.09, z, .024, None, WARM, 7.)
    c.tube('matte', '#1d1a18', [(.12+q*.075, -.09, 2.60-.10*math.sin(math.pi*((q*.075) % 1.7)/1.7)) for q in range(51)], .004, n=5); c.lamp(2., -.12, 2.44, 3.2, .05, 3., WARM, 'down')
    [(plant(c, x, -.02, 2.42, .55, 'hang', n=14), c.turn('woodh', '#b98d54', [(.05, 0), (.09, .08)], (x, -.02, 2.40), n=14)) for x in (3.72,)]


def grocery(c):
    shop(c, walls='#dfe6dc', back='#d5dccf', power=28, col=COOL, box='#c2b9a4'); tube(c, .9, 2.0, .6, 2.58); tube(c, 2.3, 3.4, .6, 2.58)
    shelf(c, .22, 1.62, 1.12, (.30, .68, 1.04, 1.38, 1.70, 2.02), .32, '#c9c2ae', 'pcbj', .97, back='#b9b19c', top=.30); shelf(c, 1.72, 2.62, 1.12, (.95, 1.28, 1.60, 1.92, 2.22), .32, '#c9c2ae', 'pcs', .97, back='#b9b19c', top=.26)
    c.box('gloss', '#e8eaea', 2.76, 3.72, 1.40, 1.46, F0, 2.20, b=.01); [c.box('gloss', '#e8eaea', a, b, .98, 1.46, F0, 2.20, b=.01) for a, b in ((2.76, 2.80), (3.68, 3.72))]; c.box('gloss', '#e8eaea', 2.76, 3.72, .97, 1.46, 1.97, 2.20, b=.01); c.box('gloss', '#c8372f', 2.80, 3.68, .955, .975, 2.02, 2.15, b=.004); c.box('gloss', '#e8eaea', 2.76, 3.72, .97, 1.46, F0, .42, b=.01); [c.box('steel', '#d0d3d3', a, b, .955, .98, .42, 1.96, b=.004) for a, b in ((2.80, 2.84), (3.22, 3.26), (3.64, 3.68))]
    for z in (.44, .80, 1.14, 1.46): c.box('steel', '#c3c6c6', 2.84, 3.64, 1.02, 1.36, z-.012, z, b=0); row(c, 2.85, 3.23, 1.03, z, .30, 'bbc', 1.); row(c, 3.27, 3.63, 1.03, z, .30, 'bbc', 1.)
    c.lamp(3.24, 1.0, 1.95, .7, .05, 4., COOL, 'down', 3.); c.face('glass', '#ffffff', [(2.84, .965, .42), (3.64, .965, .42), (3.64, .965, 1.96), (2.84, .965, 1.96)])
    # in front: glass counter, rice sacks, water, eggs, brooms, strips of snacks from the beam
    c.box('wood', '#9a7a52', .30, 1.52, .66, .72, F0, .92, b=.004); [c.box('wood', '#9a7a52', a, b, .34, .72, F0, .92, b=.004) for a, b in ((.28, .32), (1.50, 1.54))]; c.box('woodh', '#9a7a52', .28, 1.54, .33, .72, F0, .18, b=.004); shelf(c, .33, 1.49, .37, (.18, .43, .67), .27, '#cbb58d', 'pps', .99, m='gloss', sides=False, top=.20); c.lamp(.9, .36, .88, 1.0, .05, 1.2, WHITE, 'down', 1.4); c.face('glass', '#ffffff', [(.33, .335, .18), (1.49, .335, .18), (1.49, .335, .90), (.33, .335, .90)]); c.box('gloss', '#b9a47c', .26, 1.56, .30, .74, .90, .94, b=.005)
    [c.turn('gloss', q, [(.05, 0), (.055, .02), (.055, .15), (.045, .18)], (.42+k*.15, .48, .94), n=14) or c.turn('gloss', '#c8372f', [(.05, .18), (.05, .21), (.0001, .21)], (.42+k*.15, .48, .94), n=14) for k, q in enumerate(('#e9a23a', '#d9455a', '#8fae3a', '#f2e2b0', '#b9753a'))]
    for x, col in ((1.80, '#efe6cf'), (2.12, '#e9dcc0'), (2.44, '#dfe6e2')): c.turn('matte', col, [(.12, 0), (.155, .05), (.15, .38), (.13, .44)], (x, .55, F0), n=18); c.turn('matte', '#f7f3e6' if x < 2.4 else '#b98a4a', [(.13, .44), (.07, .50), (.0001, .53)], (x, .55, F0), n=18)
    [bottle(c, 2.78+q*.085, .42, F0+.31*j, .30, .038, '#cfe6f0', '#3b73a8') for q in range(5) for j in range(2)]; crate(c, 3.28, 3.70, .36, .70, F0, F0+.27, '#3f9a55'); crate(c, 3.28, 3.70, .36, .70, F0+.28, F0+.55, '#c8372f'); [c.box('gloss', '#d9b78c', 3.30, 3.68, .38, .68, .66+.055*q, .70+.055*q, b=.01) for q in range(3)]; [c.ball('gloss', '#e6b98f', (3.33+q*.047, .37, .865), .022, n=8) for q in range(8)]
    for x in np.arange(.40, 3.6, .30):
        if 1.6 < x < 1.75: continue
        col = c.r.choice(GOODS); [sack(c, x, .10, 2.36-.17*k, .13, .165, col) for k in range(c.r.randint(1, 3))]
    c.rod('steel', '#a9acac', (.18, .12, 2.54), (3.82, .12, 2.54), .008); c.rod('gloss', '#c8372f', (1.66, .24, 1.0), (1.68, .24, 2.1), .012); c.prism('cloth', '#d9b45a', [(1.57, F0+.02), (1.75, F0+.02), (1.70, .72), (1.63, .72)], .20, .26)


def fruit_stall(c):
    shop(c, walls='#e0dccb', back='#cfd5c0', power=26, col=WHITE, box='#8fa39a'); [bulb(c, x, .42, 2.02, .045, 2.7, WHITE, 8.) for x in (.75, 2.0, 3.25)]; c.lamp(2., .35, 2.1, 3., .1, 7, WHITE, 'down', 2.)
    kinds = [['orange', 'apple', 'mango', 'dragon', 'pear', 'lime', 'orange'], ['mangosteen', 'rambutan', 'guava', 'mangogreen', 'longan', 'grape', 'tomato'], ['papaya', 'coconut', 'melon', 'melon', 'mango']]
    for l, (z, y, n) in enumerate(((1.12, .78, 7), (.78, .50, 7), (.36, .18, 5))):
        c.box('woodh', '#9a7650', .20, 3.80, y-.02, y+.02, z-.11, z+.015, b=.006); c.box('wood', '#8a6844', .20, 3.80, y+.02, y+.42, F0, z, b=0); w = 3.56/n
        for k, kind in enumerate(kinds[l]):
            a = .22+k*w; c.box('gloss', ['#d9452f', '#2f7fb8', '#3f9a55', '#f0c23c'][(k+l) % 4], a+.01, a+w-.01, y+.0, y+.03, z, z+.05, b=.006); heap(c, a+.03, a+w-.03, y+.02, z+.03, kind, 3 if FRUIT[kind][1] < .06 else 2, .9 if FRUIT[kind][1] > .06 else 1.15)
            if l < 2: c.box('gloss', '#f7f3e6', a+w*.5-.05, a+w*.5+.05, y-.03, y-.022, z-.085, z-.015, b=0)
    shelf(c, .25, 1.55, 1.2, (1.62, 1.98, 2.30), .26, '#b9a27a', 'jbp', .9, top=.2); picture(c, 2.85, 3.45, 1.66, 2.12, 1.49, 2, None)
    c.rod('wood', '#7a5a3a', (.22, .12, 2.42), (3.78, .12, 2.42), .018, n=8)
    for x, col, n in ((.62, '#e8c33a', 9), (1.05, '#e2bb34', 8), (2.72, '#9db33f', 9), (3.42, '#e8c33a', 8)):          # hands of bananas
        c.rod('matte', '#6a5a3a', (x, .10, 2.42), (x, .10, 2.26), .010, n=6)
        for t in range(3):
            for k in range(n): a = (k/(n-1)-.5)*2.4; z = 2.27-.12*t; c.tube('gloss', mix(col, '#8a7a2a', c.r.random()*.2), [(x+math.sin(a)*.025, .10-math.cos(a)*.02, z), (x+math.sin(a)*.085, .09-math.cos(a)*.05, z-.045), (x+math.sin(a)*.105, .09-math.cos(a)*.06, z-.12)], .017, n=8)
    [c.ball('gloss', '#8a5a34', (1.62+c.r.uniform(-.05, .05), .10+c.r.uniform(-.02, .02), 2.34-.030*k), .019, n=8) for k in range(14)]
    # the hanging scale: dial without figures, three chains, a pan
    x, y = 2.06, .12; c.turn('gloss', '#d8dcda', [(.095, -.03), (.10, 0), (.095, .03)], (x, y, 2.20), n=24, axis='y'); c.turn('gloss', '#f7f6f0', [(.085, .032), (.0001, .033)], (x, y, 2.20), n=24, axis='y'); [c.box('matte', '#2a2c2d', x+math.sin(a)*.07-.004, x+math.sin(a)*.07+.004, y-.036, y-.03, 2.20+math.cos(a)*.07-.004, 2.20+math.cos(a)*.07+.004, b=0) for a in np.arange(0, 6.2, math.pi/6)]; c.rod('gloss', '#c8303a', (x, y-.038, 2.20), (x+.045, y-.038, 2.245), .004, n=4)
    c.rod('steel', '#9da1a1', (x, y, 2.30), (x, y, 2.42), .006, n=6); [c.rod('steel', '#9da1a1', (x, y, 2.10), (x+s*.14, y, 1.86), .003, n=4) for s in (-1, 0, 1)]; c.turn('steel', '#c9cdcd', [(.0001, 0), (.10, .012), (.155, .05), (.16, .055)], (x, y, 1.81), n=26)
    for x in (.45, .82, 3.10, 3.52): basket(c, x, .05, F0, .15, .12); [c.ball('gloss', mix('#8f7a3a', '#b99a4a', c.r.random()), (x+dx, .05, F0+.17), (.07, .07, .11), n=12) or plant(c, x+dx, .05, F0+.26, .16, 'snake', n=7) for dx in (-.06, .07)]


def bakery(c):
    c.dirt = .4; frame(c); wall(c, [(A+.04, B-.04, F0, 2.66)], z0=F0); room(c, A+.04, B-.04, F0, CEIL, .22, 1.3, '#f0e6d2', '#ead9bd', '#b59c7c', '#f2ecdf'); lit(c, .3, 3.7, CEIL, .4, 1., 24, WHITE, 28); sidewalk(c, 6, WHITE); fc = '#efe6d6'
    c.face('tile:.15:.075:.5', '#f3efe6', [(A+.05, 1.51, 1.0), (B-.05, 1.51, 1.0), (B-.05, 1.51, 2.66), (A+.05, 1.51, 2.66)], vary=0)
    for z in (1.42, 1.80, 2.16):
        c.box('woodh', '#b98a58', .35, 2.55, 1.20, 1.50, z-.025, z, b=.004); x = .46
        while x < 2.45: k = c.r.choice(['loaf', 'loaf', 'bun', 'crois']); cake(c, x, 1.27, z, k); c.r.random() < .6 and cake(c, x+.02, 1.34, z+.05, k); x += c.r.uniform(.15, .19)
    c.box('woodh', '#a97a4c', 2.95, 3.6, 1.2, 1.5, 1.90, 1.925, b=.004); [c.turn('gloss', q, [(.05, 0), (.05, .12), (.0001, .13)], (3.04+k*.13, 1.33, 1.925), n=14) for k, q in enumerate(('#e8a0ac', '#a9cfa8', '#f2d36b', '#9fc3d4'))]; picture(c, 2.98, 3.56, 2.12, 2.45, 1.50, 2, '#b98a58')
    cakecase(c, .36, 2.56, .62, F0, 1.18, ['round', 'round', 'slice', 'cup', 'crois'], '#c99a68', 3); c.box('gloss', '#f4f0e6', 1.7, 2.2, .75, 1.0, 1.28, 1.30, b=.004); [cake(c, x, .85, 1.30, 'round') for x in (1.80, 2.06)]; [pendant(c, x, .85, 1.95, .14, .14, CEIL, '#e8b9a0', 'dome', WARM) for x in (.8, 1.5, 2.2)]
    c.box('gloss', '#e9e2d2', 3.0, 3.5, .95, 1.25, 1.0, 1.32, b=.02); c.box('matte', '#2a2624', 3.04, 3.38, .94, .96, 1.05, 1.27, b=.01); counter(c, 2.9, 3.68, .9, 1.35, F0, .9, '#c99a68', '#f1ece0')
    # painted wooden front, a row of small panes above
    for a, b, p, q in ((A+.04, A+.13, F0, 2.66), (B-.13, B-.04, F0, 2.66), (A+.04, B-.04, 2.56, 2.66), (A+.04, B-.04, 2.10, 2.17), (2.66, 2.75, F0, 2.66), (A+.04, 2.70, F0+.44, F0+.52), (1.43, 1.50, F0, 2.6)): c.box('paint', fc, a, b, .06, .15, p, q, b=.008)
    [c.box('paint', '#dba48c', a, b, .09, .13, F0, F0+.46, b=.003) or c.box('paint', '#e6b9a2', a+.06, b-.06, .078, .10, F0+.06, F0+.40, b=.012) for a, b in ((A+.12, 1.45), (1.48, 2.68))]; [c.box('paint', fc, x-.012, x+.012, .09, .13, 2.15, 2.58, b=.002) for x in np.arange(.55, 3.7, .42)]
    [c.box('paint', '#dba48c', a, b, .08, .13, p, q, b=.005) for a, b, p, q in ((2.75, 2.83, F0+.01, 2.10), (3.68, 3.77, F0+.01, 2.10), (2.75, 3.77, 2.01, 2.10), (2.75, 3.77, F0+.01, F0+.34))]; c.box('steel', '#d9b36a', 2.87, 2.89, .03, .05, .95, 1.45, b=.006)
    for a, b, p, q in ((A+.13, 1.44, F0+.52, 2.10), (1.49, 2.66, F0+.52, 2.10), (2.83, 3.68, F0+.34, 2.01), (A+.13, B-.13, 2.17, 2.56)): c.face('glass', '#ffffff', [(a, .11, p), (b, .11, p), (b, .11, q), (a, .11, q)])
    z = pot(c, .42, -.0, F0, .12, .24, '#e8e2d4', 'tall'); plant(c, .42, -.0, z, .42, 'flower', '#e8899a')


def bar_restaurant_open(c):
    c.dirt = .4; shop(c, walls='#a9583e', back='#8d4a36', floor='#8a7460', power=17, col=WARM, box=None, open_=2.80, top=2.84, ceil='#6a4a34', day=17)
    c.box('woodh', '#5a3a24', A, B, -.04, .10, 2.72, 2.84, b=.008); planks(c, A+.02, B-.02, 2.45, 2.84, 1.44, .14, '#7a5030')
    counter(c, .28, 2.02, .90, 1.3, front='#3f7f86', top='#d9b98a', kick='#2a2624'); pal = ['#e9a23a', '#d9743a', '#c9493c', '#8fae3a', '#efe6d6', '#5f9a96', '#d9c3a0', '#7a5236']
    for z in (1.42, 1.74): c.box('woodh', '#6b4529', .36, 1.94, 1.24, 1.46, z-.025, z, b=.004); [c.box('wood', '#6b4529', a, a+.025, 1.24, 1.46, 1.40, 2.10, b=.003) for a in (.335, 1.94)]; c.box('woodh', '#6b4529', .33, 1.97, 1.24, 1.46, 2.08, 2.105, b=.004)
    row(c, .38, 1.92, 1.26, 1.74, .28, 'j', 1., pal=pal, lid='#d9b36a'); [[c.turn('gloss', q, [(.05, 0), (.085, .045), (.088, .05)], (.46+k*.2, 1.34, 1.42+j*.024), n=18) for j in range(5)] for k, q in enumerate(('#efe6d6', '#3f7f86', '#efe6d6', '#c96a3a'))]; [c.turn('gloss', '#cfe0e2', [(.028, 0), (.036, .11)], (1.26+k*.085, 1.32, 1.42), n=12) for k in range(8)]; [c.turn('gloss', '#8a5636', [(.05, 0), (.075, .06), (.07, .13), (.045, .17), (.05, .18)], (x, 1.34, 2.105), n=16) for x in (.55, .82)]; plant(c, 1.55, 1.34, 2.10, .30, 'fern', n=12)
    # fruit for juice and coconuts on the bar
    [c.turn('gloss', q, [(.024, .0), (.034, .10), (.0001, .10)], (.42+k*.09, 1.0, 1.05), n=12) for k, q in enumerate(('#ee8a1f', '#d6455a', '#8fae3a', '#f2d36b'))]; heap(c, 1.42, 1.94, .95, 1.05, 'lime', 2, .9); basket(c, 1.20, 1.05, 1.05, .13, .08); heap(c, 1.10, 1.30, .98, 1.10, 'orange', 2, .8); heap(c, .78, 1.05, .95, 1.05, 'coconut', 1); picture(c, 2.28, 2.80, 1.45, 2.05, 1.49, 4, '#3a2418'); picture(c, 3.02, 3.62, 1.50, 1.98, 1.49, 3, '#3a2418')
    for x, y, cl in ((2.62, .78, '#3f7f86'), (3.36, .80, '#c96a3a')): table(c, x-.30, x+.30, y, y+.5, top='#a9784a', leg='#2b2e30', m='woodh', brace=False); chair(c, x-.18, y-.18, F0, cl, .34, 'paint', h=.82); chair(c, x+.18, y+.66, F0, cl, .34, 'paint', h=.82); c.turn('gloss', '#d9e6ea', [(.02, 0), (.035, .05), (.012, .1), (.016, .12)], (x, y+.2, .84), n=12); plant(c, x, y+.2, .94, .16, 'flower', '#f2d36b', n=10)
    # low wall towards the street with stools and a plank to lean on
    c.box('tile:.1:.1:0', '#3f8f94', A+.02, 1.72, .02, .14, F0, 1.0, b=.0); c.box('woodh', '#a9784a', A+.02, 1.78, -.10, .22, 1.0, 1.05, b=.008); [barstool(c, x, .02, F0, .68, '#2b2e30', '#c96a3a', .15) for x in (.48, 1.0, 1.50)]
    for k in range(8): x = .35+k*.47; lantern(c, x, .30+.12*(k % 2), 2.22+.08*(k % 3), .095, .19, ['#ffd9a0', '#ff9a6a', '#fff0d0', '#ffb0a0'][k % 4], 2.8, True, 1.1)
    c.lamp(2., .35, 2.3, 3.2, .1, 6, WARM, 'down', 1.); z = pot(c, 2.02, .04, F0, .14, .32, '#4a4e50', 'tall'); plant(c, 2.02, .04, z, .85, 'palm'); z = pot(c, 3.62, .05, F0, .12, .26, '#a4613f'); plant(c, 3.62, .05, z, .5, 'croton')
    for x in (.9, 3.2): plant(c, x, .06, 2.70, .5, 'hang', n=16)


def convenience_glass(c):
    c.dirt = .3; frame(c); wall(c, [(A+.02, B-.02, F0, 2.94)], z0=F0); room(c, A+.02, B-.02, F0, 2.60, .20, 1.42, '#f4f6f4', '#eef2f2', '#d9dcda', '#ffffff'); lit(c, .2, 3.8, 2.60, .3, 1.2, 46, COOL, 34, .03); sidewalk(c, 9, COOL); [c.box('glow:3', COOL, x, x+.9, .5, .62, 2.575, 2.59, b=0, vary=0) for x in (.4, 1.55, 2.7)]
    # cold shelves along the back, a gondola of snacks in front, the till on the right
    for a, b in ((.24, 1.10), (1.14, 2.0), (2.04, 2.72)):
        for z in (.42, .78, 1.12, 1.46, 1.80): c.box('steel', '#d5dada', a, b, 1.22, 1.58, z-.012, z, b=0); row(c, a+.01, b-.01, 1.25, z, .30, 'bbcb', 1.)
        c.lamp((a+b)/2, 1.21, 2.10, b-a, .04, 4., '#ffffff', 'down', 2.); c.box('gloss', '#dfe6e8', a-.02, a, 1.2, 1.6, F0, 2.2, b=.0); c.box('steel', '#c9cece', a, a+.03, 1.18, 1.2, .35, 2.12, b=.002)
    c.box('gloss', '#2f8fa0', .22, 2.74, 1.17, 1.6, 2.12, 2.34, b=.004); c.box('gloss', '#e9eeee', .22, 2.74, 1.165, 1.175, 2.20, 2.26, b=0)
    for a, b in ((.34, 1.28), (1.42, 2.36)): shelf(c, a, b, .62, (.18, .50, .80, 1.08), .34, '#eef0ee', 'psspc', 1., m='gloss', top=.24)
    counter(c, 2.86, 3.76, .78, 1.2, F0, .98, '#e9eeee', '#f7f8f6', 'gloss', .3, '#8a9294'); c.box('gloss', '#2f8fa0', 2.86, 3.76, .77, .785, .62, .72, b=0); c.box('matte', '#2c3336', 3.02, 3.28, .86, 1.0, 1.10, 1.32, b=.01); c.box('steel', '#d0d5d5', 3.42, 3.70, .82, 1.1, 1.08, 1.42, b=.01); [cake(c, 3.49+.12*k, .84, 1.12+.13*j, 'bun') for k in range(2) for j in range(2)]; shelf(c, 2.86, 3.74, 1.36, (1.45, 1.78, 2.10), .2, '#eef0ee', 'pcc', 1., m='gloss', top=.24)
    fc = '#d3d8d8'
    for a, b, p, q in ((A+.02, A+.09, F0, 2.94), (B-.09, B-.02, F0, 2.94), (A+.02, B-.02, 2.52, 2.60), (1.16, 1.22, F0, 2.56), (2.78, 2.84, F0, 2.56), (A+.02, 1.2, F0, F0+.10), (2.8, B-.02, F0, F0+.10), (1.975, 2.025, F0, 2.36), (1.22, 1.26, F0, 2.36), (2.74, 2.78, F0, 2.36), (1.2, 2.8, 2.34, 2.40), (1.22, 2.78, F0, F0+.05)): c.box('steel', fc, a, b, .09, .15, p, q, b=.003, vary=.02)
    for a, b, p, q in ((A+.09, 1.16, F0+.10, 2.52), (1.26, 1.975, F0+.05, 2.34), (2.025, 2.74, F0+.05, 2.34), (2.84, B-.09, F0+.10, 2.52)): c.face('glass', '#ffffff', [(a, .12, p), (b, .12, p), (b, .12, q), (a, .12, q)])
    c.box('gloss', '#f1f4f4', A+.02, B-.02, .02, .16, 2.60, 2.94, b=.006); c.box('glow:1.1', '#e9f4ff', A+.05, B-.05, .008, .03, 2.64, 2.90, b=.004, vary=0); [c.box('glow:.9', q, A+.05, B-.05, .003, .02, z, z+h, b=0, vary=0) for z, h, q in ((2.69, .05, '#2a6f9a'), (2.76, .025, '#5fc3c9'))]; [c.box('matte', '#8fbfcb', a, b, .112, .118, 1.02, 1.07, b=0) for a, b in ((1.28, 1.96), (2.04, 2.72))]
    c.box('matte', '#4a5052', 1.35, 2.65, -.09, .05, F0, F0+.012, b=.003); c.box('gloss', '#e9eeee', .30, 1.02, -.09, .06, F0, F0+.62, b=.02); c.box('gloss', '#3f9fb4', .32, 1.0, -.094, -.08, F0+.16, F0+.30, b=0); c.box('gloss', '#c9d2d4', .29, 1.03, -.095, .07, F0+.62, F0+.68, b=.015)


# ================================================================ row 2: services
def massage(c):
    c.dirt = .35; frame(c); wall(c, [(A+.02, B-.02, F0, 2.76)], z0=F0); room(c, A+.02, B-.02, F0, 2.80, .16, 1.38, '#d9b98a', '#c59a66', '#8a6a4a', '#d9c3a0'); lit(c, .3, 3.7, 2.80, .4, 1., 17, WARM, 24)
    planks(c, A+.04, B-.04, F0, 1.15, 1.50, .12, '#8a5a36'); [c.box('wood', '#6b4427', x, x+.03, 1.46, 1.5, 1.15, 2.78, b=.003) for x in np.arange(.2, 3.8, .24)]; picture(c, 1.55, 2.45, 1.55, 2.20, 1.46, 2, '#4a2e1a')
    for x in (.62, 1.50, 2.38):                                           # three deep foot-massage chairs with towels
        c.box('cloth', '#7a3f38', x-.36, x+.36, .95, 1.35, .34, 1.28, b=.07); c.box('cloth', '#8a4a40', x-.24, x+.24, .62, 1.05, .34, .60, b=.05); [c.box('cloth', '#7a3f38', x+s*.30-.07, x+s*.30+.07, .60, 1.2, .28, .78, b=.04) for s in (-1, 1)]; c.box('cloth', '#f2ead8', x-.20, x+.20, .93, 1.0, .86, 1.22, b=.03); c.box('cloth', '#d9a648', x-.22, x+.22, .60, .68, .56, .64, b=.02); c.box('cloth', '#8a4a40', x-.17, x+.17, .30, .55, F0, .42, b=.04); c.box('cloth', '#f2ead8', x-.16, x+.16, .29, .54, .41, .45, b=.015)
    counter(c, 2.98, 3.72, .95, 1.3, F0, .95, '#7a4a2a', '#4a2e1a'); c.turn('gloss', '#d9c08a', [(.03, 0), (.06, .06), (.035, .16), (.045, .18)], (3.2, 1.05, 1.05), n=16); plant(c, 3.2, 1.05, 1.2, .34, 'flower', '#e6e0ee', n=26); shelf(c, 3.0, 3.7, 1.30, (1.55, 1.85, 2.15), .2, '#6b4427', 'jb', .9, m='woodh', top=.2, pal=BATH, lid='#8a6240')
    [lantern(c, x, .55, 2.10, .12, .26, '#ffcf8a', 2.78, False, 1.3) for x in (1.06, 1.94, 3.35)]; [drape(c, a, b, F0+.02, 2.62, .26, '#c9803f', 5, .035, gather=(g, 1.15)) for a, b, g in ((A+.10, .62, .18), (2.38, 2.86, 2.82))]
    # dark wooden front with lattice, a water bowl with flowers, towels on the rail
    for a, b, p, q in ((A+.02, A+.12, F0, 2.76), (B-.12, B-.02, F0, 2.76), (A+.02, B-.02, 2.64, 2.76), (A+.02, B-.02, 2.24, 2.32), (2.86, 2.95, F0, 2.76), (A+.02, 2.9, F0, F0+.36)): c.box('wood' if b-a < .2 else 'woodh', '#5a3822', a, b, .05, .14, p, q, b=.006)
    for x in np.arange(.30, 3.75, .13): c.box('wood', '#6b4429', x, x+.022, .07, .10, 2.32, 2.64, b=.002)
    for z in (2.42, 2.53): c.box('woodh', '#6b4429', A+.1, B-.1, .065, .09, z, z+.02, b=.002)
    c.face('glass', '#ffffff', [(A+.12, .10, F0+.36), (2.86, .10, F0+.36), (2.86, .10, 2.24), (A+.12, .10, 2.24)]); planks(c, A+.12, 2.86, F0+.04, F0+.33, .055, .13, '#7a4e2f', vary=.08)
    pot(c, 3.70, -.0+.05, F0, .15, .40, '#3f4f4a', 'jar'); [c.ball('leaf', q, (3.62+.055*k, .0, F0+.41), (.035, .035, .02), n=8) for k, q in enumerate(('#f2ead8', '#e88aa0', '#f2d36b', '#f2ead8'))]; shoes(c, 2.98, .0, F0, 2)


def washer(c, x, z, y=.62, w=.62, h=.86, col='#c9cdcd', band='#2f9fc4', open_=False):
    c.box('steel', col, x-w/2, x+w/2, y, y+.6, z, z+h, b=.012); r = w*.31; cz = z+h*.46; c.turn('steel', '#e3e6e6', [(r, 0), (r+.01, .02), (r+.045, .02), (r+.05, 0)], (x, y, cz), n=30, axis='y'); c.turn('gloss', '#20282c', [(r, .004), (r*.8, .0), (.0001, -.02)], (x, y-.004, cz), n=26, axis='y')
    for k in range(3): a = c.r.uniform(0, 6.3); c.ball('cloth', c.r.choice(CLOTHS), (x+math.cos(a)*r*.4, y+.0, cz-r*.35+math.sin(a)*r*.2), (r*.36, .02, r*.3), n=10)
    c.box('gloss', '#e8ecec', x+r+.015, x+r+.05, y-.035, y, cz-.05, cz+.05, b=.008); c.box('matte', '#2a2f32', x-w*.44, x+w*.44, y-.006, y+.002, z+h-.15, z+h-.03, b=.004); c.box('screen:1.4', '#ff5a3a', x-.05, x+.05, y-.010, y-.004, z+h-.115, z+h-.07, b=0); [c.ball('gloss', '#e9eeee', (x+.12+.055*k, y-.008, z+h-.09), .014, n=8) for k in range(3)]; c.box('gloss', band, x-w/2+.01, x+w/2-.01, y-.004, y+.002, z+.02, z+.12, b=.0)


def laundry_machines(c):
    shop(c, walls='#f1f3ef', back='#dfe8ea', power=40, col=COOL, box=None, open_=2.70, day=18, floor='#cfd3d2'); planks(c, A+.04, B-.04, 1.86, CEIL, 1.42, .16, '#c49a6a', 'wood', vary=.06); [tube(c, x, x+1.0, .7, 2.60) for x in (.45, 2.5)]
    for k in range(5):
        x = .52+k*.70; washer(c, x, F0+.08, .82, .64, .84, '#cfd3d3', '#2f9fc4'); washer(c, x, F0+.94, .82, .64, .84, '#d5d9d9', '#f0b52e')
    c.box('concrete', '#8f9492', A+.03, B-.03, .78, 1.45, F0, F0+.08, b=.004)
    for k in range(5): c.turn('gloss', ['#2f9fc4', '#f0b52e', '#e2702c', '#3f9a55', '#d6455a'][k], [(.12, 0), (.0001, .004)], (.52+k*.70, 1.385, 2.22), n=26, axis='y'); c.turn('gloss', '#f7f8f6', [(.075, .002), (.0001, .006)], (.52+k*.70, 1.383, 2.22), n=22, axis='y')
    table(c, 1.45, 2.55, .22, .66, h=.80, top='#e9edee', leg='#9aa0a0'); [c.box('cloth', q, 1.60+.0*k, 1.95, .30, .58, .90+.035*k, .93+.035*k, b=.012) for k, q in enumerate(('#e8dfcf', '#8fb3bd', '#e3a33a', '#f2f0ea', '#c9493c'))]; crate(c, 2.08, 2.46, .28, .56, .90, 1.10, '#7fb8c9'); [c.box('cloth', c.r.choice(CLOTHS), 2.10+.08*k, 2.2+.08*k, .32, .5, 1.06, 1.14, b=.03) for k in range(4)]
    for x in (.62, 3.30): c.box('gloss', '#e2702c' if x < 1 else '#2f9fc4', x-.42, x+.42, .25, .55, .50, .54, b=.01); [c.rod('steel', '#a5a9a9', (x+s*.34, .4, F0), (x+s*.34, .4, .5), .016, n=8) for s in (-1, 1)]
    crate(c, 1.62, 2.02, .30, .60, F0, F0+.24, '#d6455a'); [c.box('paint', '#f3f5f2', a, b, -.0, .12, F0, 2.70, b=.004) for a, b in ((A+.02, A+.09), (B-.09, B-.02))]; c.box('gloss', '#2f9fc4', A+.02, B-.02, -.02, .14, 2.68, 2.93, b=.006); c.box('gloss', '#f0b52e', A+.02, B-.02, -.024, .0, 2.70, 2.735, b=.0)


def helmet(c, x, y, z, col): c.ball('gloss', col, (x, y, z), (.12, .13, .125), n=22, rows=12); c.ball('gloss', '#20262a', (x, y-.024, z+.020), (.106, .124, .060), n=22, rows=10); c.box('matte', '#2a2c2d', x-.10, x+.10, y-.09, y+.09, z-.125, z-.09, b=.01); c.box('gloss', mix(col, '#ffffff', .55), x-.018, x+.018, y-.10, y+.0, z+.095, z+.128, b=.01)


def motorbike_rental(c):
    shop(c, walls='#e6dfcc', back='#d9cfb8', power=26, col=COOL, box='#7f8f94', floor='#9d978c'); [tube(c, x, x+1.0, .8, 2.56) for x in (.6, 2.2)]
    for z in (1.62, 1.98): c.box('woodh', '#9a7650', .25, 2.75, 1.22, 1.48, z-.025, z, b=.004); [helmet(c, .42+k*.29, 1.34, z+.12, c.r.choice(['#d8432f', '#f3efe4', '#2f7fb8', '#20262a', '#f0b52e', '#e88aa0', '#3f9a55'])) for k in range(8)]
    counter(c, 2.92, 3.74, 1.0, 1.35, F0, 1.0, '#b98d5c', '#e9e4d6'); picture(c, 2.98, 3.68, 1.55, 2.2, 1.49, 0, '#6b4529'); c.box('matte', '#26292b', 3.12, 3.42, 1.1, 1.12, 1.12, 1.32, b=.01); [c.box('gloss', q, 3.50+.04*k, 3.53+.04*k, 1.02, 1.05, 1.10, 1.30, b=0) for k, q in enumerate(('#d8432f', '#2f7fb8', '#f0b52e', '#3f9a55'))]
    for k, (x, col) in enumerate(((.56, '#d8432f'), (1.22, '#f1efe8'), (1.88, '#2f6fa8'), (2.54, '#2a2d30'), (3.20, '#e9a9b4'))): scooter(c, x, .36+.02*(k % 2), F0, col, 1.02, .16)
    c.box('matte', '#d9d2be', 3.55, 3.80, .10, .13, F0, 1.0, b=.004) if 0 else None


def tour_desk(c):
    shop(c, walls='#e9e0cb', back='#e2d5ba', power=25, col=WHITE, box='#c9a36a', floor='#a08a70'); tube(c, 1.4, 2.6, .8, 2.58)
    c.face('gloss', '#a9cbd6', [(1.10, 1.485, 1.38), (2.62, 1.485, 1.38), (2.62, 1.485, 2.36), (1.10, 1.485, 2.36)]); c.prism('gloss', '#6f9a58', [(1.34, 1.45), (1.62, 1.42), (1.92, 1.50), (2.16, 1.46), (2.38, 1.60), (2.42, 1.86), (2.28, 2.10), (2.02, 2.27), (1.74, 2.22), (1.48, 2.06), (1.30, 1.80)], 1.478, 1.485); [c.prism('gloss', q, p, 1.470-.001*k, 1.478) for k, (q, p) in enumerate((('#8fb46a', [(1.5, 1.6), (1.9, 1.62), (2.1, 1.9), (1.8, 2.05), (1.55, 1.9)]), ('#c9b56a', [(1.95, 1.7), (2.25, 1.75), (2.2, 1.98), (2.0, 1.95)]))) ]
    c.tube('gloss', '#3f86a8', [(1.70, 1.468, 1.46), (1.76, 1.468, 1.66), (1.70, 1.468, 1.82), (1.80, 1.468, 2.02), (1.78, 1.468, 2.2)], .007, n=5); [c.ball('gloss', '#c8303a', p, .018, n=10) for p in ((1.74, 1.46, 1.72), (1.98, 1.46, 1.86), (2.14, 1.46, 1.64), (1.58, 1.46, 1.94))]; c.box('wood', '#6b4529', 1.07, 2.65, 1.47, 1.49, 2.36, 2.40, b=.004); c.box('wood', '#6b4529', 1.07, 2.65, 1.47, 1.49, 1.34, 1.38, b=.004)
    for i in range(3):                                                    # pictures of the tours, a rack of leaflets
        for j in range(3): picture(c, 2.92+i*.29, 3.17+i*.29, 1.42+j*.36, 1.72+j*.36, 1.49, i+j*3+c.r.randint(0, 2), None)
    for i in range(2): picture(c, .28+i*.36, .60+i*.36, 1.75, 2.28, 1.49, i*3+1, '#6b4529')
    for j in range(4):
        c.box('woodh', '#9a7046', .26, .98, .98-.06*j, 1.02-.06*j, .46+.30*(3-j)-.02, .46+.30*(3-j)+.07, b=.004); [picture(c, .285+k*.117, .385+k*.117, .47+.30*(3-j), .69+.30*(3-j), 1.02-.06*j+.02, c.r.randint(0, 11), None) for k in range(6)]
    c.box('wood', '#8a6240', .24, .27, .74, 1.05, F0, 1.72, b=.004); c.box('wood', '#8a6240', .97, 1.0, .74, 1.05, F0, 1.72, b=.004)
    counter(c, 1.40, 2.92, .55, 1.05, F0, .78, '#9a6a42', '#c79d70'); c.box('matte', '#26292b', 2.20, 2.62, .74, .76, .98, 1.24, b=.01); c.box('matte', '#3a3d40', 2.38, 2.44, .75, .8, .88, 1.0, b=.0); c.ball('gloss', '#4f9ab8', (1.66, .72, 1.03), .105, n=20, rows=12); [c.ball('gloss', '#7fa05a', (1.66+a, .65, 1.03+b), (r, .04, r*.8), n=10) for a, b, r in ((-.03, .03, .05), (.045, -.02, .035))]; c.turn('steel', '#c9a35a', [(.06, 0), (.05, .012), (.012, .03), (.012, .05)], (1.66, .72, .88), n=16); [c.box('gloss', q, 1.88, 2.10, .66, .8, .88+.012*k, .89+.012*k, b=0) for k, q in enumerate(('#d8432f', '#f3efe4', '#2f7fb8', '#f0b52e'))]
    [chair(c, x, .26, F0, '#3f7f86', .40, 'paint', cushion='#d9c9a0', h=.82) for x in (1.78, 2.50)]; fan(c, 3.50, 1.36, 2.50-.12) if 0 else None; z = pot(c, 3.48, .35, F0, .16, .34, '#e6e2d8', 'tall'); plant(c, 3.48, .35, z, .9, 'palm')


def pharmacy(c):
    c.dirt = .3; shop(c, walls='#eef3ee', back='#dfeee6', power=38, col=COOL, box=None, open_=2.70, day=18, floor='#cfd6d2'); [tube(c, x, x+1.1, .7, 2.60) for x in (.5, 2.4)]
    for a, b in ((.22, 1.32), (1.38, 2.48), (2.54, 3.76)):
        c.box('gloss', '#f2f5f2', a, b, 1.18, 1.48, F0, .92, b=.004); [c.box('gloss', '#dfe6e2', a+.03+(b-a)/2*k, a-.03+(b-a)/2*(k+1), 1.17, 1.19, F0+.06, .88, b=.004) for k in range(2)]; shelf(c, a+.02, b-.02, 1.22, (.95, 1.20, 1.45, 1.70, 1.95, 2.20), .24, '#f4f6f4', 'ppppj', 1., m='gloss', top=.22, pal=PHARMA, lid='#f7f8f6')
    c.box('gloss', '#3f9a68', A+.03, B-.03, 1.16, 1.2, 2.42, 2.50, b=0)
    c.box('gloss', '#eef3f0', .60, 3.05, .50, .92, F0, .46, b=.006); shelf(c, .64, 3.01, .54, (.46, .74, .98), .32, '#f4f6f4', 'pppj', 1., m='gloss', pal=PHARMA, lid='#4f9ab8'); c.face('glass', '#ffffff', [(.62, .505, .46), (3.03, .505, .46), (3.03, .505, 1.0), (.62, .505, 1.0)]); c.box('gloss', '#f7f8f6', .58, 3.07, .47, .95, .99, 1.03, b=.005); c.box('gloss', '#3f9a68', .60, 3.05, .492, .51, .20, .30, b=0); c.box('matte', '#2c3336', 2.55, 2.85, .62, .7, 1.05, 1.27, b=.01); row(c, .75, 1.6, .56, 1.03, .16, 'ppj', .8, pal=PHARMA, lid='#f7f8f6')
    # the green cross stands for a pharmacy everywhere
    c.box('gloss', '#f7f8f6', 1.66, 2.34, -.03, .02, 2.64+.02, 2.98, b=.006) if 0 else None; c.box('gloss', '#3f9a68', A+.02, B-.02, -.02, .14, 2.68, 2.93, b=.006); [c.box('glow:1.6', '#8fffc0', *q, -.04, -.01, *r, b=.003, vary=0) for q, r in (((1.96, 2.04), (2.71, 2.90)), ((1.905, 2.095), (2.765, 2.845)))]
    [stool(c, x, .24, F0, .45, '#3f9a68') for x in (1.2, 2.1)]; shelf(c, 3.22, 3.72, .40, (.20, .48, .76, 1.02), .28, '#f4f6f4', 'pbj', 1., m='gloss', top=.2, pal=PHARMA, lid='#4f9ab8')


def torso(c, x, y, z, col, kind='shirt', s=1.):
    """a tailor's dummy on a stand with a jacket, a dress or a blouse"""
    c.rod('wood', '#6b4529', (x, y, z), (x, y, z+.75*s), .016); c.turn('wood', '#6b4529', [(.14, 0), (.13, .02), (.03, .04)], (x, y, z), n=18); p = dict(shirt=[(.12, .70), (.155, .80), (.135, .98), (.175, 1.16), (.165, 1.27), (.06, 1.34)], dress=[(.30, .30), (.24, .60), (.15, .86), (.125, .98), (.165, 1.15), (.15, 1.27), (.06, 1.34)], jacket=[(.18, .62), (.18, .78), (.15, .98), (.20, 1.18), (.19, 1.28), (.06, 1.35)])[kind]
    with c.at(x, y, z, k=(1.*s, .62*s, 1.*s)):
        c.turn('cloth', col, p, n=24); c.turn('cloth', '#e6d3b4', [(.055, 1.33), (.045, 1.42), (.03, 1.45), (.0001, 1.45)], n=16)
        if kind != 'dress': c.prism('cloth', '#f4f0e6', [(0, 1.02), (.045, 1.30), (-.045, 1.30)], -.205, -.19); [c.prism('cloth', mix(col, '#000000', .25), [(s_*.005, 1.0), (s_*.09, 1.24), (s_*.045, 1.31)][::(1 if s_ > 0 else -1)], -.212, -.19) for s_ in (-1, 1)]; kind == 'jacket' and c.prism('cloth', '#8a2f3a', [(-.014, 1.05), (.014, 1.05), (.018, 1.27), (-.018, 1.27)], -.214, -.2)
        if kind != 'dress':
            for s_ in (-1, 1): c.tube('cloth', col, [(s_*.17, 0, 1.24), (s_*.23, 0, 1.08), (s_*.235, -.02, .80)], .048, n=10)
        else: c.turn('cloth', mix(col, '#000000', .25), [(.128, .95), (.13, .985), (.128, 1.01)], n=22)


def tailor_clothes(c):
    shop(c, walls='#efe6d4', back='#e4d6bd', power=27, col=WHITE, box='#b9a78a', floor='#a08a70'); [tube(c, x, x+1.0, .7, 2.60) for x in (.5, 2.4)]; bright = ['#c9493c', '#e3a33a', '#3d8f9a', '#efe6d4', '#6a9a55', '#b56a9a', '#4a62a0', '#e0854f', '#9cc3cd', '#f2ead8', '#d9b45a', '#c7d2d6', '#8a4a6a', '#5f8f8a', '#e8a0ac', '#d6455a']
    for z in (1.22, 1.55, 1.88, 2.21):                                    # bolts of cloth lying in the shelf, their folded fronts towards the street
        c.box('woodh', '#8a6240', .24, 1.80, 1.14, 1.48, z-.02, z, b=.003); x = .27
        while x < 1.74:
            w = c.r.uniform(.17, .24); w = min(w, 1.79-x); h = z+.004
            while h < z+.235: t = c.r.uniform(.026, .042); c.box('cloth', c.r.choice(bright), x+.004, x+w-.004, 1.16+c.r.uniform(-.01, .01), 1.44, h, h+t-.002, b=t*.45, vary=.05); h += t
            x += w
    [c.box('wood', '#8a6240', a, b, 1.13, 1.48, 1.0, 2.48, b=.003) for a, b in ((.21, .24), (1.80, 1.83))]
    c.rod('steel', '#b9bcbc', (1.98, 1.15, 2.12), (3.74, 1.15, 2.12), .012)
    for k in range(17): x = 2.04+k*.10; col = c.r.choice(bright+['#2a3450']); l = c.r.uniform(.55, 1.0); c.tube('steel', '#c9cccc', [(x, 1.15, 2.12), (x, 1.15, 2.06)], .004, n=4); c.prism('cloth', col, [(x-.032, 2.05-l), (x+.036, 2.05-l), (x+.034, 2.0), (x+.008, 2.06), (x-.03, 2.0)], .98, 1.28)
    c.box('woodh', '#9a6f48', .34, 1.50, .62, 1.02, .82, .86, b=.006); [c.box('paint', '#2b2e30', x-.02, x+.02, .66, .98, F0, .82, b=.003) for x in (.44, 1.40)]; c.box('paint', '#2b2e30', .44, 1.40, .80, .83, .24, .27, b=.003); c.box('gloss', '#2a2d30', .70, 1.18, .74, .84, .86, .92, b=.01); c.box('gloss', '#2a2d30', 1.06, 1.16, .74, .84, .92, 1.16, b=.02); c.box('gloss', '#2a2d30', .72, 1.14, .75, .83, 1.10, 1.19, b=.03); c.rod('steel', '#d5d8d8', (.77, .79, 1.11), (.77, .79, .92), .007); c.turn('gloss', '#c9a35a', [(.055, .0), (.055, .02), (.0001, .02)], (1.19, .79, 1.06), n=16, axis='x'); drape(c, .42, .80, .60, .915, .66, '#d6455a', 4, .015); stool(c, .92, .40, F0, .45, '#2f7fb8')
    c.tube('cloth', '#f0d23c', [(1.30, .60, .87), (1.34, .58, .70), (1.36, .58, .55)], .008, n=6)
    torso(c, 2.02, .50, F0, '#2f3f63', 'jacket', 1.10); torso(c, 2.62, .46, F0, '#c9493c', 'dress', 1.10); torso(c, 3.18, .50, F0, '#8d8574', 'jacket', 1.10); torso(c, 3.62, .62, F0, '#3d7f8a', 'dress', 1.0); c.box('woodh', '#7a5535', 1.76, 3.82, .22, .85, F0, F0+.05, b=.006)


def barber(c):
    c.dirt = .35; frame(c); wall(c, [(A+.04, B-.04, F0, 2.66)], z0=F0); room(c, A+.04, B-.04, F0, CEIL, .20, 1.32, '#dfe8e6', '#cfdedc', '#b9b3a6', '#f2f0ea'); lit(c, .3, 3.7, CEIL, .4, 1., 27, WHITE, 24); [tube(c, x, x+1., .8, 2.58) for x in (.6, 2.2)]; fc = '#a8362c'
    c.face('tile:.1:.1:0', '#eef2ee', [(A+.05, 1.51, F0), (B-.05, 1.51, F0), (B-.05, 1.51, 1.08), (A+.05, 1.51, 1.08)], vary=0)
    for x in (.98, 2.10):
        c.box('wood', '#6b4027', x-.40, x+.40, 1.46, 1.51, 1.20, 2.22, b=.01); c.box('steel', '#dfe9ec', x-.35, x+.35, 1.45, 1.47, 1.25, 2.17, b=.002); c.box('gloss', '#f2f0ea', x-.48, x+.48, 1.22, 1.50, 1.04, 1.08, b=.006); [bottle(c, x-.36+.09*k, 1.32, 1.08, c.r.uniform(.12, .2), .026, c.r.choice(['#9ed0dc', '#e8c33a', '#e9e4d6', '#7fb07a']), '#26292b') for k in range(5)]; [bulb(c, x+s*.44, 1.42, 1.35+.2*k, .03, None, WHITE, 4.) for s in (-1, 1) for k in range(4)]
        c.box('steel', '#c9cccc', x-.05, x+.05, .82, .92, F0+.06, .52, b=.01); c.turn('steel', '#d5d8d8', [(.26, 0), (.25, .04), (.06, .07)], (x, .86, F0), n=26); c.box('gloss', fc, x-.27, x+.27, .62, 1.05, .52, .66, b=.04); c.box('gloss', fc, x-.25, x+.25, 1.0, 1.12, .64, 1.22, b=.05); c.box('gloss', fc, x-.13, x+.13, 1.02, 1.10, 1.24, 1.44, b=.04); [c.box('steel', '#d5d8d8', x+s*.31-.025, x+s*.31+.025, .66, 1.05, .60, .84, b=.015) or c.box('gloss', '#2a2624', x+s*.31-.04, x+s*.31+.04, .62, 1.02, .84, .88, b=.012) for s in (-1, 1)]; c.box('steel', '#c9cccc', x-.18, x+.18, .42, .50, .24, .30, b=.01)
    c.box('gloss', '#2f5a68', 2.86, 3.62, 1.02, 1.42, .30, .58, b=.05); c.box('gloss', '#2f5a68', 2.86, 3.62, 1.30, 1.48, .55, 1.0, b=.05); picture(c, 2.95, 3.5, 1.45, 2.0, 1.51, 5, '#26292b'); z = pot(c, 3.68, .5, F0, .1, .2, '#e6e2d8'); plant(c, 3.62, .55, z, .5, 'snake')
    for a, b, p, q in ((A+.04, A+.12, F0, 2.66), (B-.12, B-.04, F0, 2.66), (A+.04, B-.04, 2.56, 2.66), (A+.04, B-.04, 2.12, 2.18), (2.70, 2.77, F0, 2.6), (A+.04, 2.72, F0, F0+.42), (1.40, 1.45, F0, 2.6), (2.77, 2.84, F0, 2.12), (3.68, 3.76, F0, 2.12), (2.77, 3.76, F0, F0+.2)): c.box('paint', fc, a, b, .07, .15, p, q, b=.006, vary=.02)
    for a, b, p, q in ((A+.12, 1.40, F0+.42, 2.12), (1.45, 2.70, F0+.42, 2.12), (2.84, 3.68, F0+.2, 2.12), (A+.12, 2.70, 2.18, 2.56), (2.77, B-.12, 2.18, 2.56)): c.face('glass', '#ffffff', [(a, .11, p), (b, .11, p), (b, .11, q), (a, .11, q)])
    c.box('steel', '#d0b27a', 2.90, 2.92, .03, .06, .9, 1.35, b=.006)
    # the turning pole: red, white, blue
    x, y, z0, z1, r = .30, -.12+.02, 1.35, 2.05, .062; c.turn('steel', '#d5d8d8', [(.0001, -.09), (.05, -.08), (.08, -.02), (.08, .0)], (x, y, z0), n=20); c.turn('steel', '#d5d8d8', [(.08, 0), (.08, .02), (.05, .08), (.0001, .1)], (x, y, z1), n=20)
    for q in range(8):                                                    # eight ribbons that wind once and a half round the pole
        t = np.linspace(0, 1, 40); P = np.array([[(x+math.cos(a)*r, y+math.sin(a)*r, z0+(z1-z0)*v) for a in np.linspace(q*math.pi/4, (q+1)*math.pi/4, 5)+v*3*math.pi] for v in t]); c.grid('glow:.9', ('#c8303a', '#f4f1ea', '#2f5f9a', '#f4f1ea')[q % 4], P, vary=0)
    c.box('steel', '#b9bcbc', x-.02, x+.02, y, .1, z0+.3, z0+.34, b=.004)


def umbrella(c, x, y, z, r, col, tilt=0., ribs=14):
    """a paper umbrella, seen a little from the front"""
    with c.at(x, y, z, rx=tilt):
        P = np.array([[(math.cos(a)*r*q, math.sin(a)*r*q, r*.42*(1-q**1.25)) for a in np.linspace(0, 2*math.pi, ribs*2+1)] for q in (.02, .35, .7, 1.)]); c.grid('paper', col, P, smooth=False); c.grid('paper', '#f2e2b8', P[1:3]*np.array((.96, .96, 1.))+np.array((0, 0, .012)), smooth=False); c.rod('wood', '#4a2e1a', (0, 0, -r*.5), (0, 0, r*.5), .008); [c.rod('wood', '#4a2e1a', (0, 0, r*.42), (math.cos(k*2*math.pi/ribs)*r, math.sin(k*2*math.pi/ribs)*r, .0), .0035, n=4, cap=False) for k in range(ribs)]


def bookshop_gifts(c):
    c.dirt = .35; shop(c, walls='#e2cfa9', back='#cfb58a', power=22, col=WARM, box=None, open_=2.76, top=2.80, floor='#8a6a4a', day=16)
    c.box('woodh', '#6b4529', A, B, -.03, .12, 2.66, 2.80, b=.008); [c.box('wood', '#6b4529', a, b, -.02, .12, F0, 2.70, b=.006) for a, b in ((A+.01, A+.11), (B-.11, B-.01))]
    for a, b in ((.26, 1.26), (1.32, 2.32)):                              # books
        c.box('wood', '#7a5030', a-.03, a, 1.14, 1.48, F0, 2.36, b=.004); c.box('wood', '#7a5030', b, b+.03, 1.14, 1.48, F0, 2.36, b=.004)
        for z in (.18, .54, .88, 1.22, 1.56, 1.90, 2.34):
            c.box('woodh', '#7a5030', a, b, 1.14, 1.48, z-.022, z, b=.003); x = a+.01
            if z > 2.3: continue
            while x < b-.03:
                if c.r.random() < .06: x += .05; continue
                w, h = c.r.uniform(.016, .042), c.r.uniform(.19, .29); col = c.r.choice(GOODS+['#33476b', '#6a4a37', '#5a2f3a', '#2f5f5a', '#c9b98a']); c.box('matte', col, x, x+w, 1.19, 1.4, z, z+h, b=.002, vary=.1); c.r.random() < .5 and c.box('matte', '#e9d9a8', x, x+w, 1.187, 1.2, z+h*.72, z+h*.80, b=0); x += w+.0015
    for i in range(5):                                                    # cards, fans, little lanterns, cloth elephants
        for j in range(5): picture(c, 2.50+i*.135, 2.61+i*.135, .98+j*.24, 1.16+j*.24, 1.20, c.r.randint(0, 11), None)
    c.box('wood', '#8a6240', 2.44, 3.22, 1.20, 1.24, F0, 2.24, b=.004); shelf(c, 3.30, 3.74, 1.10, (.50, .86, 1.22, 1.58, 1.94), .3, '#8a6240', 'jc', .8, m='woodh', top=.2)
    c.box('woodh', '#8a6240', .42, 2.10, .42, .86, .78, .82, b=.006); [c.box('wood', '#6b4529', x-.03, x+.03, .44, .50, F0, .78, b=.004) for x in (.50, 2.02)]; [c.box('matte', c.r.choice(GOODS), .50+.24*k, .70+.24*k, .50, .70, .82+.022*j, .84+.022*j, b=.002) for k in range(4) for j in range(c.r.randint(2, 6))]
    for k, q in enumerate(('#c9493c', '#3d7f8a', '#e3a33a')): x = 1.52+.18*k; c.ball('cloth', q, (x, .52, .90), (.062, .05, .05), n=12); c.ball('cloth', q, (x-.055, .50, .935), (.036, .034, .036), n=10); c.tube('cloth', q, [(x-.085, .48, .93), (x-.105, .47, .89), (x-.095, .46, .85)], .010, n=6); [c.rod('cloth', q, (x+s, .5, .88), (x+s, .5, .82), .014, n=6) for s in (-.035, .035)]
    for x, z, r, q, t in ((.72, 2.34, .30, '#c9493c', 1.25), (1.42, 2.40, .26, '#e3a33a', 1.2), (3.40, 2.36, .28, '#3d7f8a', 1.25)): umbrella(c, x, .28, z, r, q, t)
    [lantern(c, x, .24, 2.16+.05*(k % 2), .10, .21, q, 2.7, True, 1.2) for k, (x, q) in enumerate(((2.0, '#ffd9a0'), (2.36, '#ffb0a0'), (2.72, '#fff0d0'), (3.04, '#ffc0d0')))]
    c.box('wood', '#8a6240', 2.50, 3.30, .28, .34, F0, .95, b=.004); [drape(c, 2.52+.2*k, 2.70+.2*k, .30, .97, .27, q, 2, .008) for k, q in enumerate(('#33476b', '#c9493c', '#e8dfcf', '#5a7a4a'))]


# ================================================================ row 3: houses and stays
def guesthouse_lobby(c):
    c.dirt = .4; shop(c, walls='#efe3c8', back='#d9c39a', power=20, col=WARM, box=None, open_=2.70, floor='#8a6547', day=16)
    c.box('woodh', '#6b4529', A, B, -.03, .10, 2.60, 2.74, b=.008); [c.box('wood', '#6b4529', x-.05, x+.05, .0, .12, F0, 2.62, b=.008) for x in (A+.07, 2.46, B-.07)]; planks(c, A, B, F0, .30, -.02, .14, '#8a5c38', 'wood', vary=.08); c.box('woodh', '#9a6a42', A, B, -.09, .14, .28, .32, b=.006)
    counter(c, .40, 1.74, .90, 1.32, .32, .98, '#9a6a42', '#5a3a24'); c.box('woodh', '#7a5030', .42, 1.70, 1.42, 1.47, 1.66, 2.28, b=.004)
    for i in range(8):                                                    # the board of keys
        for j in range(3): x, z = .52+i*.155, 2.16-j*.19; c.ball('steel', '#c9a35a', (x, 1.41, z), .009, n=8); c.r.random() < .75 and (c.box('gloss', c.r.choice(['#c8372f', '#e9d9a0', '#3d7f8a']), x-.018, x+.018, 1.40, 1.41, z-.10, z-.03, b=.004), c.rod('steel', '#c9a35a', (x, 1.405, z), (x, 1.405, z-.05), .004, n=4))
    c.turn('gloss', '#c9a35a', [(.05, 0), (.045, .03), (.01, .045), (.0001, .06)], (1.50, 1.0, 1.30), n=16); c.box('matte', '#26292b', .72, 1.06, 1.05, 1.08, 1.32, 1.56, b=.01); pendant(c, 1.08, .95, 2.10, .17, .2, 2.70, '#e0b070', 'basket')
    c.box('woodh', '#7a5030', 2.66, 3.66, .95, 1.36, .62, .68, b=.01); c.box('woodh', '#7a5030', 2.66, 3.66, 1.36, 1.42, .70, 1.24, b=.01); [c.box('wood', '#6b4529', x-.03, x+.03, .95, 1.0, .32, .64, b=.004) for x in (2.74, 3.58)]; [c.box('cloth', q, 2.72+.31*k, 3.0+.31*k, 1.18, 1.34, .72, 1.02, b=.05) for k, q in enumerate(('#c9493c', '#e3a33a', '#3d7f8a'))]; picture(c, 2.80, 3.52, 1.50, 2.12, 1.49, 1, '#4a2e1a'); lantern(c, 3.16, .60, 2.12, .13, .28, '#fff0d0', 2.7, True, 1.2)
    # bicycle outside, plants, sandals on the step
    for x in (2.80, 3.50): c.turn('matte', '#1f2021', [(.235, -.012), (.25, 0), (.235, .012)], (x, .02, F0+.25), n=30, axis='y'); [c.rod('steel', '#c9cccc', (x, .02, F0+.25), (x+math.cos(k*math.pi/6)*.235, .02, F0+.25+math.sin(k*math.pi/6)*.235), .0018, n=3, cap=False) for k in range(12)]
    fr = '#2f7f86'; P = dict(b=(2.80, .02, .35), f=(3.50, .02, .35), s=(3.02, .02, .80), h=(3.40, .02, .84), p=(3.10, .02, .33)); [c.rod('gloss', fr, P[a], P[b], .012, n=8) for a, b in ('bs', 'bp', 'ps', 'ph', 'sh', 'fh')]; c.box('matte', '#3a2a20', 2.93, 3.13, -.03, .07, .83, .87, b=.02); c.tube('steel', '#b9bcbc', [(3.40, .02, .84), (3.39, .02, .98), (3.30, -.02, 1.0)], .010); basket(c, 3.52, .02, .72, .12, .15); z = pot(c, .30, .0, F0+.0, .13, .28, '#a4613f'); plant(c, .30, .0, z, .8, 'palm'); z = pot(c, 2.42, .0, F0, .11, .24, '#4a6f74'); plant(c, 2.42, .0, z, .5, 'fern'); shoes(c, 1.2, -.02, F0, 4)


def hotel_glass_lobby(c):
    c.dirt = .2; frame(c); wall(c, [(A+.02, B-.02, F0, 2.90)], z0=F0); room(c, A+.02, B-.02, F0, 2.96, .20, 1.44, '#e9dfcb', '#cdb48c', '#c9bba4', '#f2ecdf'); lit(c, .3, 3.7, 2.96, .4, 1.1, 27, WARM, 27)
    planks(c, .2, 3.8, F0, 2.94, 1.62, .22, '#a97a4c', 'wood', vary=.05); [c.box('gold', '#c9a35a', x, x+.02, 1.58, 1.6, F0, 2.94, b=0) for x in (1.08, 2.90)]; c.box('gloss', '#efe9dc', 1.20, 2.80, 1.05, 1.5, F0, 1.10, b=.01); c.box('gloss', '#4a3a30', 1.16, 2.84, 1.0, 1.5, 1.10, 1.15, b=.006); [c.box('gold', '#c9a35a', 1.24, 2.76, 1.04, 1.055, z, z+.012, b=0) for z in (.35, .60, .85)]; c.box('matte', '#26292b', 2.28, 2.62, 1.2, 1.22, 1.15, 1.38, b=.01)
    for k in range(9): a = k*2.4; r = .05+.05*(k % 3); pendant(c, 2.0+math.cos(a)*r*3.2, .92+math.sin(a)*r, 1.92+.10*(k % 4), .075, .13, 2.94, '#f0d9a8', 'drum', WARM, 5.)
    for x in (.62, 3.38): c.box('cloth', '#5f7a78', x-.34, x+.34, .85, 1.3, .28, .52, b=.05); c.box('cloth', '#5f7a78', x-.34, x+.34, 1.2, 1.36, .5, .92, b=.05); c.box('cloth', '#d9a648', x-.14, x+.14, 1.1, 1.22, .54, .80, b=.04)
    fc = '#4a3f34'
    for a, b, p, q in ((A+.02, A+.09, F0, 2.90), (B-.09, B-.02, F0, 2.90), (A+.02, B-.02, 2.83, 2.90), (1.12, 1.17, F0, 2.9), (2.83, 2.88, F0, 2.9), (1.12, 2.88, 2.32, 2.38), (A+.02, 1.15, F0, F0+.08), (2.85, B-.02, F0, F0+.08), (1.985, 2.015, F0, 2.35)): c.box('gloss', fc, a, b, .08, .15, p, q, b=.004, vary=.01)
    for a, b, p, q in ((A+.09, 1.12, F0+.08, 2.83), (1.17, 1.985, F0+.02, 2.32), (2.015, 2.83, F0+.02, 2.32), (2.88, B-.09, F0+.08, 2.83), (1.17, 2.83, 2.38, 2.83)): c.face('glass', '#ffffff', [(a, .11, p), (b, .11, p), (b, .11, q), (a, .11, q)])
    [c.rod('gold', '#d0a85a', (x, .03, .70), (x, .03, 1.75), .015) or [c.rod('gold', '#d0a85a', (x, .03, z), (x, .1, z), .010) for z in (.8, 1.65)] for x in (1.90, 2.10)]
    for x in (.46, 3.54): c.box('concrete', '#5a5450', x-.17, x+.17, -.09, .06, F0, F0+.46, b=.01); plant(c, x, -.0, F0+.46, .95, 'palm', n=11)
    for x in (1.145, 2.855): c.box('gloss', '#3a322a', x-.05, x+.05, -.0, .08, 1.62, 1.98, b=.006); c.box('glow:3', WARM, x-.032, x+.032, -.012, .01, 1.66, 1.94, b=.004, vary=0)


def house_porch(c):
    c.dirt = .5; frame(c); wall(c, [(A+.02, B-.02, F0, 2.66)], z0=F0); room(c, A+.02, B-.02, F0, CEIL, .14, 1.10, PLASTER, None, '#b98d74', '#efece4', m='wash', open_back=True); y = 1.24                # the house wall stands a metre back
    wall(c, [(.45, 1.45, F0, 2.20), (1.95, 3.45, .85, 2.10)], m='wash', col='#dfe6d8', y=y, thick=.1, z0=F0, z1=CEIL); room(c, A+.05, B-.05, F0, CEIL, y+.12, .5, '#ddd2bd'); lit(c, 1.6, 3.7, CEIL, y+.12, .5, 6, WARM, 4); c.lamp(2., .7, 2.62, 1.2, .3, 7, WHITE, 'down', 0.); c.lamp(2., .7, 2.69, 3.2, .9, 0., WHITE, 'down', 10.)
    c.box('wood', '#8a5c38', .45, 1.45, y-.02, y+.05, F0, F0+.03); door(c, .50, .94, F0, 2.14, y+.03, '#8a5c38', ((.06, .36), (.42, .93)), frame_=.04); door(c, .97, 1.41, F0, 2.14, y+.03, '#8a5c38', ((.06, .36), (.42, .93)), frame_=.04, knob=-1); slider(c, 1.95, 3.45, .85, 2.10, y+.05, '#d5d6d0', 3); [drape(c, a, b, .88, 2.08, y+.16, '#a9c3b0', 4) for a, b in ((1.98, 2.4), (3.0, 3.42))]; bars(c, 1.95, 3.45, .85, 2.10, y-.03, '#eceae2', .15, style='diamond')
    c.turn('gloss', '#efece4', [(.13, 0), (.13, -.03), (.10, -.07), (.0001, -.08)], (2., .7, 2.70), n=20); c.ball('glow:3', WHITE, (2., .7, 2.63), (.11, .11, .05), n=16, vary=0)
    for x in (A+.12, B-.12): c.box('wash', PLASTER, x-.10, x+.10, -.0, .20, F0, 2.66, b=.008, vary=0)
    # a low rail with pots, plastic chairs, a broom, shoes
    c.box('wash', '#dfe6d8', .32, 1.98, .02, .12, F0, .52, b=.006); c.box('gloss', '#b98d74', .30, 2.0, -.0, .14, .52, .56, b=.005)
    for x, k, q in ((.52, 'croton', '#a4613f'), (.94, 'snake', '#e6e2d8'), (1.36, 'fern', '#4a6f74'), (1.76, 'flower', '#a4613f')): z = pot(c, x, .06, .56, .095, .16, q); plant(c, x, .06, z, .46, k, n=None if k != 'flower' else 34)
    for x in (2.55, 3.15): c.box('gloss', '#3f8f86', x-.22, x+.22, .62, .66, .42, .46, b=.01); c.box('gloss', '#3f8f86', x-.23, x+.23, .45, .90, .44, .48, b=.015); [c.box('gloss', '#3f8f86', x-.22+.095*k, x-.16+.095*k, .88, .92, .50, .92, b=.01) for k in range(5)]; c.box('gloss', '#3f8f86', x-.23, x+.23, .88, .93, .86, .94, b=.015); [c.box('gloss', '#3f8f86', x+s*.21-.02, x+s*.21+.02, .46, .50, F0, .66, b=.008) for s in (-1, 1)]; [c.box('gloss', '#3f8f86', x+s*.23-.03, x+s*.23+.03, .46, .90, .64, .67, b=.01) for s in (-1, 1)]
    shoes(c, 2.15, .10, F0, 3); c.rod('wood', '#b98d54', (3.62, .3, F0+.32), (3.60, .3, 1.5), .012); c.prism('cloth', '#d9b45a', [(3.50, F0+.02), (3.76, F0+.02), (3.66, F0+.36), (3.58, F0+.36)], .28, .33)


def garden_wall_with_gate(c):
    c.dirt = .9; frame(c); y = 1.35
    c.face('wash', '#d9d3c0', [(A, y, F0), (B, y, F0), (B, y, 3.02), (A, y, 3.02)], vary=0); [c.face('matte', '#b9b4a4', p, vary=0) for p in ([(A, .14, F0), (A, y, F0), (A, y, 3.02), (A, .14, 3.02)], [(B, .14, F0), (B, .14, 3.02), (B, y, 3.02), (B, y, F0)])]; c.lamp(1.4, .25, 2.9, 1.2, .3, 3., WARM, 'down', 5.); c.box('glow:1.5', '#ffd9a0', 2.70, 3.42, y-.012, y, 2.10, 2.70, b=0, vary=0); [c.box('paint', '#efece4', a, b, y-.035, y, p, q, b=.003) for a, b, p, q in ((2.66, 2.70, 2.06, 2.74), (3.42, 3.46, 2.06, 2.74), (3.04, 3.08, 2.08, 2.72), (2.66, 3.46, 2.04, 2.08), (2.66, 3.46, 2.70, 2.74))]; c.box('wash', '#cfc8b4', A, B, y-.05, y, 2.86, 2.95, b=.004)
    # the garden behind: dark leaves first, light ones in front, in round crowns
    for cx, cz, rx, rz, n, d in ((.62, 2.45, .60, .52, 620, .55), (1.62, 2.72, .62, .34, 420, .75), (2.35, 2.10, .42, .42, 260, .85), (3.70, 2.05, .34, .45, 200, .70), (3.05, 1.80, .75, .16, 220, .60)):
        for _ in range(n):
            a, q = c.r.uniform(0, 6.3), c.r.random()**.55; x, z = cx+math.cos(a)*rx*q, cz+math.sin(a)*rz*q; e = c.r.random(); up = (z-cz)/rz*.5+.5; y0 = d+.25*(1-e)
            if A+.03 < x < B-.03 and 1.5 < z < 2.98: leaf(c, (x, y0, z), (x+math.cos(a)*.075, y0-.05, z+math.sin(a)*.06-.05), .062, mix('#2f5228', '#8fb04a', min(1, max(0, e*.55+up*.45))))
    [plant(c, x, .52, 1.40, h, 'palm', n=9) for x, h in ((1.35, .9), (2.55, .85))]
    # the wall: 1.7 m, coping, pillars with lamps, iron gate of two leaves
    for a, b in ((A, .52), (2.16, B)): c.face('plaster', PLASTER, [(a, .0, F0), (b, .0, F0), (b, .0, 1.62), (a, .0, 1.62)], vary=0); c.box('concrete', '#a9a294', a, b, -.04, .16, 1.62, 1.70, b=.01); [drip(c, c.r.uniform(a+.08, b-.08), 1.62, c.r.uniform(.2, .9), c.r.uniform(.05, .14), c.r.uniform(.3, .75)) for _ in range(int((b-a)*9))]
    for x in (.62, 2.06): c.box('plaster', PLASTER, x-.14, x+.14, -.05, .20, F0, 1.86, b=.006, vary=0); [drip(c, x+dx, 1.86, l, .06, .5, y=-.052) for dx, l in ((-.09, .5), (.02, .8), (.10, .35))]; c.box('concrete', '#a9a294', x-.18, x+.18, -.09, .24, 1.86, 1.93, b=.01); c.turn('glow:2.2', '#ffe2b0', [(.05, 0), (.085, .06), (.085, .14), (.04, .20)], (x, .07, 1.95), n=16, vary=0); c.turn('paint', '#2b2e30', [(.06, -.02), (.05, .0)], (x, .07, 1.95), n=16); c.turn('paint', '#2b2e30', [(.095, .19), (.03, .24), (.0001, .27)], (x, .07, 1.95), n=16); c.lamp(x, -.10, 1.98, .08, .08, 1.4, '#ffe2b0', 'down')
    c.box('matte', '#4a5a3a', .78, 1.90, .85, .9, F0, 1.7, b=0)
    for a, b in ((.78, 1.335), (1.345, 1.90)):
        for u, v, p, q in ((a, a+.035, F0+.04, 1.66), (b-.035, b, F0+.04, 1.66), (a, b, F0+.04, F0+.085), (a, b, .72, .755), (a, b, 1.50, 1.535)): c.box('paint', '#2f4a44', u, v, .05, .085, p, q, b=.003)
        c.box('paint', '#3a5a52', a+.03, b-.03, .06, .07, F0+.08, .72, b=.002)
        for x in np.linspace(a+.035, b-.035, 7)[1:-1]: c.rod('paint', '#2f4a44', (x, .067, .75), (x, .067, 1.68), .008, n=6); c.turn('paint', '#c9a35a', [(.0001, .06), (.016, .02), (.008, 0)], (x, .067, 1.68), n=8)
        t = np.linspace(0, 2*math.pi, 17); c.tube('paint', '#2f4a44', [((a+b)/2+.11*math.cos(q), .055, 1.12+.11*math.sin(q)) for q in t], .008, n=6)
    # bougainvillea over the wall
    for k in range(560):
        u = c.r.random(); x = 2.35+u*1.5; z = 1.80+.22*math.sin(u*7)-abs(c.r.gauss(0, .22)); d = -.05-c.r.random()*.09; a = c.r.uniform(0, 6.3); q = c.r.random(); col = mix('#d63f8a', '#e86aa8', c.r.random()) if q < .5 else mix('#3f6b33', '#7a9f45', c.r.random()); leaf(c, (x, d, z), (x+math.cos(a)*.065, d-.02, z+math.sin(a)*.05-.03), .055, col)


def teak_house_ground(c):
    c.dirt = .5; frame(c, post=('wood', TEAK_DARK), bandcol='#5b3d28', plinth='#8f8576'); y = 1.45; room(c, A, B, F0, BAND, .0, 1.5, '#8a6c50', '#7a5e44', '#a59a88', '#7a5638', m='wood'); lit(c, .6, 3.4, 2.72, .2, 1.0, 10, WARM, 17); bulb(c, 2.05, .6, 2.12, .04, 2.98); c.lamp(2., -.6, 2.4, 3., .2, 2.5, WARM, 'into')
    # open to the garden behind through a fence of split bamboo in the upper half
    for k in range(int(3.7/.052)): x = .16+k*.052; c.rod('wood', mix('#a98f5e', '#7f6a42', c.r.random()), (x, y, F0), (x+c.r.uniform(-.01, .01), y, 2.34+c.r.uniform(-.05, .05)), .024, n=6, cap=False, vary=.12)
    [c.box('woodh', '#6b5234', A, B, y-.05, y-.03, z, z+.05, b=.004) for z in (.55, 1.35, 2.12)]; c.face('matte', '#6f8a4a', [(A, y+.03, 2.2), (B, y+.03, 2.2), (B, y+.03, 2.9), (A, y+.03, 2.9)], vary=0)
    for _ in range(260): x, z, a = c.r.uniform(.16, 3.84), c.r.uniform(2.30, 2.86), c.r.uniform(0, 6.3); leaf(c, (x, y, z), (x+math.cos(a)*.09, y-.04, z+math.sin(a)*.07), .055, mix('#3f6b33', '#9ab858', c.r.random()))
    [c.box('woodh', '#4a2e1c', A, B, .02+q, .14+q, 2.86, 3.02, b=.008) for q in (0, .7)]; [c.box('wood', '#5b3d28', x-.03, x+.03, .1, 1.4, 2.76, 2.86, b=.004) for x in np.arange(.4, 3.8, .42)]
    for x, d in ((1.36, .04), (2.66, .04), (.5, .95), (2.02, .95), (3.5, .95)): c.turn('wood', '#6b4a30', [(.085, .30), (.080, 2.80)], (x, d+.08, 0), n=14); c.turn('concrete', '#a59d8f', [(.15, F0), (.13, .34), (.09, .36)], (x, d+.08, 0), n=4, smooth=False)
    # bamboo bench with mat and triangular cushion, water jars, firewood, hammock, hens' basket, tools on the fence
    c.box('woodh', '#c9a868', 1.52, 2.54, .36, 1.0, .46, .50, b=.004); [c.rod('woodh', mix('#c9a868', '#a98548', c.r.random()), (1.50, .34, .44-.035*q), (2.56, .34, .44-.035*q), .014, n=8) for q in range(2)]; [c.rod('wood', '#b9975a', (x, .40, F0), (x, .40, .46), .024, n=8) for x in (1.60, 2.06, 2.46)]; c.box('cloth', '#a5382c', 1.56, 2.50, .37, .95, .50, .52, b=.006); c.prism('cloth', '#8a2f3a', [(1.62, .52), (2.02, .52), (1.82, .84)], .50, .92); [c.prism('cloth', q, [(1.82-.13*k, .55+.0*k), (1.82+.13*k, .55), (1.82, .55+.21*k)], .49-.002*(3-k*10), .505) for k, q in ((1., '#e3a33a'), (.6, '#33476b'))]; c.turn('gloss', '#e8e4d8', [(.05, 0), (.07, .05), (.05, .11), (.03, .12)], (2.32, .6, .52), n=16)
    for x, r, h in ((.42, .23, .62), (.92, .19, .50)): pot(c, x, .34, F0, r, h, '#8a5636', 'jar'); c.turn('woodh', '#9a7650', [(r*.9, h), (r*.9, h+.02), (.03, h+.03), (.03, h+.06), (.0001, h+.06)], (x, .34, F0), n=20)
    c.turn('steel', '#c9cdcd', [(.05, 0), (.065, .05), (.068, .055)], (.96, .30, F0+.53), n=14)
    for j in range(5):
        for k in range(8-(j % 2)): c.rod('wood', mix('#8a6a4a', '#b0906a', c.r.random()), (2.96+.105*k+.05*(j % 2), .62, F0+.055+.095*j), (2.96+.105*k+.05*(j % 2), 1.05, F0+.055+.095*j), .048, n=9, vary=.12)
    t = np.linspace(0, 1, 17); P = np.array([[(2.70+1.02*u, .20+v*.26, 1.60-.52*math.sin(math.pi*u)-(.26-.30*v)*math.sin(math.pi*u)**.7) for u in t] for v in np.linspace(0, 1, 7)]); [c.grid('cloth', q, P[i:i+2]) for i, q in enumerate(('#c9493c', '#e3a33a', '#c9493c', '#3d7f8a', '#c9493c', '#e3a33a'))]; c.tube('matte', '#c9b98a', [(2.67, .12, 1.80), (2.70, .3, 1.60)], .009); c.tube('matte', '#c9b98a', [(3.72, .3, 1.60), (3.80, .3, 1.80)], .009)
    c.turn('woodh', '#b98d54', [(.21, 0), (.23, .12), (.16, .28), (.06, .33)], (3.22, .28, F0), n=16); [c.rod('matte', '#8a6a3a', (3.22+math.cos(a)*.22, .28+math.sin(a)*.22, F0), (3.22+math.cos(a)*.07, .28+math.sin(a)*.07, F0+.33), .005, n=4) for a in np.arange(0, 6.3, .4)]; plant(c, .24, .02, F0, .4, 'croton', n=20)
    c.turn('woodh', '#c9a868', [(.24, 0), (.20, .03), (.05, .13), (.0001, .14)], (1.0, y-.08, 1.62), n=22, axis='y'); c.turn('woodh', '#b98d54', [(.20, 0), (.19, .03), (.0001, .02)], (.52, y-.08, 1.72), n=22, axis='y'); c.rod('wood', '#8a6a48', (2.42, y-.1, .9), (2.46, y-.1, 1.9), .014); c.box('steel', '#8f9494', 2.36, 2.52, y-.12, y-.09, .74, .92, b=.01)


def office_glass(c):
    c.dirt = .3; frame(c); wall(c, [(A+.02, B-.02, F0, 2.80)], z0=F0); room(c, A+.02, B-.02, F0, 2.66, .20, 1.4, '#eef0ee', '#dfe4e4', '#8f9698', '#ffffff'); lit(c, .2, 3.8, 2.66, .3, 1.2, 32, COOL, 25, .03); [c.box('glow:3', COOL, x, x+.62, .45, 1.0, 2.64, 2.655, b=0, vary=0) for x in (.5, 1.7, 2.9)]
    c.box('gloss', '#3f6a86', A+.04, 1.4, 1.55, 1.6, F0, 2.66, b=0)
    for x in (.95, 2.05, 3.10):
        c.box('gloss', '#e9e4d8', x-.45, x+.45, .8, 1.3, .80, .84, b=.004); c.box('gloss', '#c9cfd0', x-.44, x+.44, .82, .84, F0+.2, .80, b=0); c.box('matte', '#26292b', x-.24, x+.24, 1.0, 1.02, .96, 1.26, b=.01); c.box('matte', '#3a3d40', x-.03, x+.03, 1.0, 1.03, .84, .97, b=0); c.box('cloth', '#2f3d48', x-.22, x+.22, 1.34, 1.42, .75, 1.32, b=.05)
    shelf(c, 3.05, 3.76, 1.40, (1.36, 1.70, 2.04), .2, '#e9ecec', 'ppp', 1., m='gloss', top=.25, pal=OFFICE); picture(c, 1.75, 2.55, 1.55, 2.10, 1.59, 0, '#26292b'); z = pot(c, .36, .55, F0, .15, .4, '#f0eee8', 'tall'); plant(c, .36, .55, z, .9, 'monstera')
    fc = '#b9bebf'
    for x in np.linspace(A+.05, B-.05, 5): c.box('steel', fc, x-.028, x+.028, .07, .15, F0, 2.80, b=.003, vary=.01)
    for z in (F0+.04, 2.22, 2.76): c.box('steel', fc, A+.02, B-.02, .08, .15, z-.035, z+.035, b=.003, vary=.01)
    xs = np.linspace(A+.05, B-.05, 5)
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        c.face('glass', '#ffffff', [(a+.03, .11, F0+.075), (b-.03, .11, F0+.075), (b-.03, .11, 2.72), (a+.03, .11, 2.72)]); c.face('frost', '#e8eef0', [(a+.03, .118, 1.0), (b-.03, .118, 1.0), (b-.03, .118, 1.30), (a+.03, .118, 1.30)], vary=0); [c.box('frost', '#e8eef0', a+.03, b-.03, .115, .119, z, z+.03, b=0, vary=0) for z in (.92, 1.35)]
        if i in (0, 3): blind(c, a+.04, b-.04, 1.55+.2*(i % 2), 2.18, .17, '#eceae2')
    c.box('steel', '#8f9596', xs[2]+.07, xs[2]+.09, .02, .05, .85, 1.5, b=.006); c.box('paint', '#5f6b70', A+.02, B-.02, .0, .16, 2.79, 2.95, b=.006)


def clinic(c):
    c.dirt = .25; frame(c); wall(c, [(A+.02, B-.02, F0, 2.70)], z0=F0); room(c, A+.02, B-.02, F0, 2.66, .20, 1.4, '#f3f6f4', '#e2efee', '#c9d2d2', '#ffffff'); lit(c, .2, 3.8, 2.66, .3, 1.2, 36, COOL, 26, .03); [c.box('glow:3', COOL, x, x+.62, .5, .9, 2.64, 2.655, b=0, vary=0) for x in (.7, 2.6)]
    counter(c, .40, 1.85, .95, 1.4, F0, 1.0, '#e9f0ef', '#6fb0b4', 'gloss', .37, '#9aa5a5'); c.box('gloss', '#6fb0b4', .40, 1.85, .94, .955, .70, .78, b=0); c.box('matte', '#26292b', 1.18, 1.52, 1.1, 1.12, 1.12, 1.36, b=.01); shelf(c, .45, 1.80, 1.36, (1.52, 1.84, 2.16), .22, '#ffffff', 'ppj', .9, m='gloss', top=.2, pal=PHARMA, lid='#6fb0b4'); c.box('gloss', '#f5f6f2', 1.98, 2.62, 1.52, 1.6, F0, 2.15, b=.006); c.box('steel', '#b9bcbc', 2.06, 2.10, 1.49, 1.52, 1.0, 1.2, b=.004)
    for k in range(3): x = 2.92+k*.34; c.box('gloss', '#4f9aa0', x-.15, x+.15, .92, 1.25, .52, .56, b=.015); c.box('gloss', '#4f9aa0', x-.15, x+.15, 1.26, 1.30, .62, .96, b=.02)
    c.box('steel', '#a9aeae', 2.76, 3.76, 1.05, 1.10, .44, .50, b=.004); [c.rod('steel', '#a9aeae', (x, 1.08, F0), (x, 1.08, .46), .018, n=8) for x in (2.86, 3.66)]; picture(c, 2.80, 3.60, 1.40, 1.95, 1.59, 5, '#d9dedd'); z = pot(c, 2.44, .6, F0, .14, .36, '#f0eee8', 'tall'); plant(c, 2.44, .6, z, .85, 'palm')
    fc = '#eef0ee'
    for a, b, p, q in ((A+.02, A+.10, F0, 2.70), (B-.10, B-.02, F0, 2.70), (A+.02, B-.02, 2.62, 2.70), (1.28, 1.35, F0, 2.7), (2.65, 2.72, F0, 2.7), (1.30, 2.70, 2.14, 2.21), (A+.02, 1.32, F0, F0+.30), (2.68, B-.02, F0, F0+.30), (1.985, 2.02, F0, 2.16), (1.35, 1.40, F0, 2.14), (2.60, 2.65, F0, 2.14)): c.box('paint', fc, a, b, .08, .15, p, q, b=.004, vary=.01)
    for a, b, p, q in ((A+.10, 1.28, F0+.30, 2.62), (1.40, 1.985, F0+.04, 2.14), (2.02, 2.60, F0+.04, 2.14), (2.72, B-.10, F0+.30, 2.62), (1.35, 2.65, 2.21, 2.62)): c.face('glass', '#ffffff', [(a, .11, p), (b, .11, p), (b, .11, q), (a, .11, q)]); (q-p) > 1 and [c.box('frost', '#f4f8f8', a, b, .112, .118, z, z+h, b=0, vary=0) for z, h in ((.88, .44), (1.36, .05), (.78, .05))]
    c.box('gloss', '#6fb0b4', A+.02, B-.02, -.01, .15, 2.70, 2.95, b=.006); [c.box('glow:1.5', '#ffffff', *q, -.03, .0, *r, b=.003, vary=0) for q, r in (((1.965, 2.035), (2.735, 2.915)), ((1.91, 2.09), (2.79, 2.86)))]; [c.box('steel', '#a9aeae', x-.01, x+.01, .02, .05, .95, 1.35, b=.004) for x in (1.94, 2.065)]


def blank_wall_meters(c):
    c.dirt = 1.; frame(c); wall(c, [(3.05, 3.45, 2.25, 2.65)], z0=F0); c.face('matte', '#3a3a38', [(3.05, .13, 2.25), (3.45, .13, 2.25), (3.45, .13, 2.65), (3.05, .13, 2.65)]); [c.box('paint', '#a9aba6', 3.05, 3.45, .02+.0*z, .10, z, z+.02, b=.002) for z in np.arange(2.27, 2.64, .055)]
    c.box('wood', '#7d6a54', .62, 1.98, -.02, .0, 1.42, 1.98, b=.004); [meter(c, x, 1.72, -.02) for x in (.80, 1.14, 1.48, 1.80)]; breaker(c, 1.08, 1.16, .34, .30); breaker(c, 1.62, 1.18, .22, .28, '#c9c5b4')
    for x in (.80, 1.14, 1.48, 1.80): conduit(c, [(x, -.025, 1.54), (x, -.025, 1.36), (1.10+(x-1.3)*.2, -.025, 1.32)] if x < 1.4 else [(x, -.025, 1.54), (x, -.025, 1.34)], .009, '#4a4c4c'); conduit(c, [(x, -.025, 1.93), (x, -.025, 2.30+.04*(x-1)), (.46, -.025, 2.30+.04*(x-1))], .009, '#2f3133')
    conduit(c, [(.46, -.03, .1), (.46, -.03, 3.02)], .024, '#d9b45a'); conduit(c, [(2.55, -.04, F0), (2.55, -.04, 2.0), (2.55, .02, 2.05)], .038, '#a9b4ba'); conduit(c, [(2.42, -.03, F0), (2.42, -.03, .62), (2.18, -.03, .62), (2.18, -.03, .28), (2.02, -.03, .28)], .013, '#4f8fb0'); c.turn('gloss', '#3f7fa8', [(.0001, .075), (.05, .07), (.055, 0)], (2.30, -.03, .62), n=18, axis='y'); c.rod('steel', '#c9a35a', (2.02, -.03, .28), (2.02, -.10, .28), .014); c.box('steel', '#c9a35a', 1.99, 2.05, -.10, -.085, .30, .315, b=.003); c.turn('gloss', '#2f7fb8', [(.10, 0), (.135, .22), (.14, .23)], (1.92, -.02+.1, F0), n=18) if 0 else None
    ac(c, 3.18, 1.18, pipe=2.3); conduit(c, [(3.70, -.03, F0), (3.70, -.03, 2.6)], .03, '#c9c6bb'); [plant(c, x, -.05, F0-.02, .22, 'fern', n=8) for x in (2.75, .32)]


# ================================================================ row 4: upper floors of a shophouse
def home(c, col=WARM, power=13, walls='#ddd6c8', back=None, deep=1.15, day=6., y0=.20):
    """the one room behind the windows of an upper floor, with a few things in it"""
    room(c, A+.02, B-.02, .02, 2.96, y0, deep, walls, back, '#9a7a5a', '#efece4'); lit(c, .4, 3.6, 2.96, y0, deep, power, col, day)


def windows_three_ac(c):
    c.dirt = .8; frame(c); hs = [(x-.50, x+.50, 1.12, 2.46) for x in (.72, 2.0, 3.28)]; wall(c, hs); home(c); c.box('wood', '#7a5535', 2.7, 3.5, .95, 1.35, .02, 2.1, b=.01); picture(c, 1.75, 2.2, 1.6, 2.1, 1.34, 0)
    for i, (a, b, p, q) in enumerate(hs): slider(c, a, b, p, q, .12, '#c4c6c2', 2, .36); sill(c, a, b, p); hoodmould(c, a, b, q+.04, out=.12)
    drape(c, .24, .62, 1.16, 2.10, .26, '#c9b48a', 5); drape(c, .86, 1.20, 1.16, 2.10, .26, '#c9b48a', 4); drape(c, 2.80, 3.74, 1.16, 2.10, .26, '#8fa8a0', 11); ac(c, 1.36, .32, pipe=None); ac(c, 3.02, .32); [conduit(c, [(x+.44, -.03, .5), (x+.44, -.03, 1.0), (x+.62, -.03, 1.02), (x+.62, -.03, 1.10)], .018, '#dedbd2') for x in (1.36, 3.02)]


def windows_grille(c):
    c.dirt = .8; frame(c); hs = [(.42, 1.78, .85, 2.40), (2.22, 3.58, .85, 2.40)]; wall(c, hs); home(c, COOL, 13, '#d5dccf'); tube(c, 1.4, 2.6, .9, 2.7)
    for i, (a, b, p, q) in enumerate(hs): slider(c, a, b, p, q, .12, '#8a6a4a' if i else '#8a6a4a', 2, .42); sill(c, a, b, p, out=.10); hoodmould(c, a, b, q+.05, out=.30); bars(c, a-.03, b+.03, p-.02, q+.03, -.16, '#e9e7df' if not i else '#e9e7df', .115, style='cage'); [c.box('paint', '#e9e7df', x-.008, x+.008, -.16, .0, z-.008, z+.008, b=0) for x in (a-.03, b+.03) for z in (p-.02, q+.03, (p+q)/2)]; c.box('paint', '#d9d6cc', a-.03, b+.03, -.16, .0, p-.035, p-.02, b=.002)
    drape(c, .46, .80, .9, 1.96, .26, '#a9583e', 4); drape(c, 2.26, 3.54, .9, 1.96, .27, '#d9c08a', 12); z = pot(c, .62, -.09, .84, .06, .10, '#a4613f'); plant(c, .62, -.09, z, .30, 'croton', n=22); z = pot(c, 1.52, -.09, .84, .06, .10, '#4a6f74'); plant(c, 1.52, -.09, z, .28, 'snake', n=7); c.box('cloth', '#e9e4d6', 2.40, 2.68, -.14, -.13, 1.45, 2.05, b=.0); c.box('cloth', '#3d7f8a', 2.80, 3.02, -.14, -.13, 1.60, 2.05, b=.0); c.rod('steel', '#b9bcbc', (2.24, -.13, 2.06), (3.56, -.13, 2.06), .006, n=6)


def recess(c, z1=2.90, deep=1.05, col='#e4e0d2', floorcol='#a59b8d', x0=A+.02, x1=B-.02, z0=.12, holes=(), wallcol=None, lampcol=WHITE, power=7, inner=6, innercol=WARM, day=9.):
    """a balcony set back into the house: opening over the whole width, a wall with door and window a metre behind"""
    frame(c); wall(c, [(x0, x1, z0, z1, .12)]); c.box('plaster', PLASTER, x0-.02, x1+.02, -PROUD, .1, .0, z0, b=.004, vary=0); y = .12+deep; room(c, x0, x1, z0, z1, .12, deep, col, None, floorcol, '#efece4', m='wash', open_back=True); wall(c, holes, 'wash', wallcol or col, y, .1, z0, z1, x0, x1); room(c, x0, x1, z0, z1, y+.14, .55, '#ddd2bd'); lit(c, x0, x1, z1, y+.14, .5, inner, innercol, 4)
    c.lamp((x0+x1)/2, .12+deep*.5, z1-.05, .3, .3, power, lampcol, 'down', 0.); c.lamp((x0+x1)/2, .12+deep*.5, z1-.03, (x1-x0)*.9, deep*.8, 0., lampcol, 'down', day*1.15); c.ball('glow:4', lampcol, ((x0+x1)/2, .12+deep*.5, z1-.03), (.09, .09, .05), n=16, vary=0); return y


def balcony_steel_rail(c):
    c.dirt = .7; y = recess(c, holes=[(.55, 1.42, .12, 2.26), (2.0, 3.40, .95, 2.26)], col='#d9e2d6'); door(c, .60, 1.37, .12, 2.20, y+.03, '#a9805a', ((.06, .36), (.42, .93)), frame_=.05); slider(c, 2.0, 3.40, .95, 2.26, y+.06, '#c9cbc6', 2, .34); drape(c, 2.05, 2.6, 1., 1.9, y+.16, '#c98a6a', 6)
    railing(c, A+.02, B-.02, .12, .95, .03, '#7a8a90', .11, 'curl'); c.box('gloss', '#3f8f86', 2.72, 3.12, .55, .95, .50, .54, b=.01); c.box('gloss', '#3f8f86', 2.72, 3.12, .93, .97, .56, .98, b=.02); [c.rod('gloss', '#3f8f86', (x, .6, .12), (x, .6, .52), .018, n=6) for x in (2.76, 3.08)]; ac(c, 1.82, .16, y=y-.40, stand=False); c.turn('gloss', '#c8372f', [(.12, 0), (.15, .24), (.155, .25)], (.36, .75, .12), n=18); c.rod('steel', '#b9bcbc', (A+.02, .45, 2.42), (B-.02, .45, 2.42), .008); [drape(c, x, x+w, 2.42-l, 2.43, .45, q, 2, .012) for x, w, l, q in ((2.9, .34, .7, '#e8dfcf'), (3.28, .30, .55, '#c9493c'))]
    # a dish clamped to the rail
    with c.at(.62, -.10, 1.38, rx=.35, rz=-.25): c.turn('paint', '#c9453a', [(.0001, 0), (.12, .012), (.22, .045), (.29, .085)], n=26, axis='y'); c.rod('steel', '#8f9494', (0, -.02, -.24), (0, -.30, .0), .008, n=6); c.box('gloss', '#e4e2da', -.03, .03, -.36, -.28, -.035, .035, b=.01)
    c.rod('steel', '#8f9494', (.62, -.02, .98), (.62, -.04, 1.36), .014, n=8)


def balcony_plants(c):
    c.dirt = .6; y = recess(c, holes=[(1.35, 2.65, .12, 2.24)], col='#e9dfc6'); casement(c, 1.35, 2.65, .12, 2.24, y+.04, '#7d9a92', (1, 4), 'paint'); drape(c, 1.42, 1.95, .16, 2.2, y+.16, '#efe6d0', 6); railing(c, A+.02, B-.02, .12, .92, .03, '#e9e7df', .12, 'cross')
    for x, k, q in ((.42, 'palm', '#a4613f'), (.95, 'croton', '#8d4f33'), (2.92, 'monstera', '#4a6f74'), (3.52, 'palm', '#a4613f')): z = pot(c, x, .38, .12, .16, .30, q); plant(c, x, .38, z, 1.15 if k == 'palm' else .85, k)
    for x, k, q in ((.62, 'flower', '#d63f8a'), (1.18, 'fern', None), (1.74, 'flower', '#e8542c'), (2.30, 'fern', None), (2.86, 'flower', '#f2c23c'), (3.42, 'flower', '#d63f8a')): c.box('gloss', '#8d4f33', x-.20, x+.20, -.11, .0, .78, .93, b=.012); [plant(c, x+d, -.05, .92, .28, k, q, n=26 if k == 'flower' else 9) for d in (-.12, 0, .12)]
    for x in (.7, 2.0, 3.3): plant(c, x, .30, 2.55, .75, 'hang', n=24); c.turn('woodh', '#b98d54', [(.06, 0), (.12, .10)], (x, .30, 2.50), n=16); [c.rod('matte', '#6a5a4a', (x+s*.11, .3, 2.6), (x, .3, 2.88), .003, n=4) for s in (-1, 1)]
    for k in range(170): u = c.r.random(); x = 3.0+u*.85; z = 2.9-abs(c.r.gauss(0, .30))*(.4+u); a = c.r.uniform(0, 6.3); leaf(c, (x, -.03-c.r.random()*.05, z), (x+math.cos(a)*.06, -.08, z+math.sin(a)*.05-.03), .05, mix('#d63f8a', '#e86aa8', c.r.random()) if c.r.random() < .5 else mix('#3f6b33', '#7a9f45', c.r.random()))


def ventblock(c, x, z, s=.19, kind=0, col='#dcd8cc', y=.03, d=.10):
    """one concrete ventilation block, open in the middle"""
    t = s*.10; m = 'wash'
    for a, b, p, q in ((x, x+s, z, z+t), (x, x+s, z+s-t, z+s), (x, x+t, z, z+s), (x+s-t, x+s, z, z+s)): c.box(m, col, a, b, y, y+d, p, q, b=.004, vary=.05)
    cx, cz, h = x+s/2, z+s/2, s/2-t*.6; k = t*.9
    if kind == 0: [c.prism(m, col, [(cx+dx*0-dz*k*.5, cz+dz*0+dx*k*.5)[::1], (cx-dx*0+dz*k*.5, cz-dx*k*.5), (cx+dx*h+dz*k*.5, cz+dz*h-dx*k*.5), (cx+dx*h-dz*k*.5, cz+dz*h+dx*k*.5)][::-1], y+.008, y+d, vary=.04) for dx, dz in ((.9, .9), (-.9, .9), (.9, -.9), (-.9, -.9))]
    elif kind == 1:
        t_ = np.linspace(0, 2*math.pi, 21); r0, r1 = h*.62, h*.62+k; [c.prism(m, col, [(cx+r0*math.cos(a), cz+r0*math.sin(a)), (cx+r1*math.cos(a), cz+r1*math.sin(a)), (cx+r1*math.cos(b), cz+r1*math.sin(b)), (cx+r0*math.cos(b), cz+r0*math.sin(b))], y+.006, y+d, vary=.0) for a, b in zip(t_, t_[1:])]
    else: [c.prism(m, col, [(cx+u*h, cz+v*h), (cx+u*h*.12, cz+v*h*.55), (cx, cz), (cx+u*h*.55, cz+v*h*.12)], y+.006, y+d, vary=.04) for u, v in ((1, 1), (-1, -1))]; [c.prism(m, col, [(cx+u*h, cz+v*h), (cx+u*h*.55, cz+v*h*.12), (cx, cz), (cx+u*h*.12, cz+v*h*.55)], y+.006, y+d, vary=.04) for u, v in ((-1, 1), (1, -1))]


def vent_blocks_window(c):
    c.dirt = .8; frame(c); s = .196; hs = [(.32, .32+7*s, .25, .25+13*s), (2.18, 3.62, 1.0, 2.40)]; wall(c, hs); room(c, .2, 1.95, .02, 2.96, .20, 1.1, '#cfc9b8', '#bdb6a4', '#8d877c'); room(c, 2.0, B-.02, .02, 2.96, .20, 1.1, '#ddd2bd'); lit(c, .5, 1.6, 2.96, .2, 1., 9, COOL, 5)
    # somebody watches television: the set hangs on the back wall, its blue lights the room
    c.box('gloss', '#1d2022', 2.62, 3.22, 1.24, 1.29, 1.42, 1.80, b=.01); c.box('screen:.75', '#5f96ff', 2.645, 3.195, 1.232, 1.24, 1.445, 1.775, b=0, vary=0); c.box('screen:.9', '#ffc48a', 2.70, 2.92, 1.228, 1.232, 1.50, 1.70, b=0, vary=0); c.box('screen:.6', '#3f8a5a', 2.645, 3.195, 1.229, 1.232, 1.445, 1.50, b=0, vary=0); c.lamp(2.92, 1.20, 1.62, .5, .3, 5, TV, 'front', 0.); c.lamp(2.9, .8, 2.9, .8, .6, 2.6, TV, 'down', 6)
    for i in range(7):
        for j in range(13): ventblock(c, .32+i*s, .25+j*s, s, 2)
    slider(c, 2.18, 3.62, 1.0, 2.40, .12, '#c4c6c2', 3, .36); sill(c, 2.18, 3.62, 1.0); hoodmould(c, 2.18, 3.62, 2.46, out=.25); drape(c, 2.22, 2.60, 1.04, 2.02, .27, '#8fa8c0', 5); drape(c, 3.24, 3.58, 1.04, 2.02, .27, '#8fa8c0', 5); ac(c, 2.95, .22)


def louvre_glass(c):
    c.dirt = .7; frame(c); hs = [(.30, 1.36, .90, 2.50), (1.47, 2.53, .90, 2.50), (2.64, 3.70, .90, 2.50)]; wall(c, hs); home(c, COOL, 14, '#d5dccf', day=8); tube(c, 1.4, 2.6, .8, 2.75); c.box('wood', '#8a6a4a', .6, 1.4, 1.0, 1.35, .02, 1.95, b=.01)
    for a, b, p, q in hs:
        col = '#8d9a94'; zt = 2.12; [c.box('paint', col, u, v, .04, .13, r, s, b=.004) for u, v, r, s in ((a, a+.05, p, q), (b-.05, b, p, q), (a, b, p, p+.05), (a, b, q-.05, q), (a, b, zt-.025, zt+.025), ((a+b)/2-.022, (a+b)/2+.022, p, zt))]; c.face('glass', '#ffffff', [(a+.05, .09, zt+.02), (b-.05, .09, zt+.02), (b-.05, .09, q-.05), (a+.05, .09, q-.05)])
        for u, v in ((a+.05, (a+b)/2-.022), ((a+b)/2+.022, b-.05)):
            n = 10
            for k in range(n): z = p+.06+(zt-p-.10)*(k+.5)/n; h = (zt-p-.10)/n; c.face('glass:#a9c3bb', '#ffffff', [(u, .055, z-h*.46), (v, .055, z-h*.46), (v, .115, z+h*.40), (u, .115, z+h*.40)]); c.box('gloss', '#c9dcd6', u, v, .048, .056, z-h*.50, z-h*.42, b=0, vary=.04)
            c.box('steel', '#9aa09e', u+.0, u+.012, .05, .08, p+.05, zt-.03, b=0)
    c.box('plaster', PLASTER, .22, 3.78, -.10, .06, .84, .90, b=.008, vary=0); c.box('plaster', PLASTER, .22, 3.78, -.30, .04, 2.54, 2.60, b=.006, vary=0)


def leafshutter(c, x0, x1, z0, z1, y, col, m='wood', slats=True):
    for a, b, p, q in ((x0, x0+.06, z0, z1), (x1-.06, x1, z0, z1), (x0, x1, z0, z0+.08), (x0, x1, z1-.08, z1), (x0, x1, (z0+z1)/2-.04, (z0+z1)/2+.04)): c.box(m if b-a < .2 else ('woodh' if m == 'wood' else m), col, a, b, y-.02, y+.02, p, q, b=.005, vary=.04)
    if slats:
        for z in np.arange(z0+.10, z1-.09, .042):
            if abs(z-(z0+z1)/2) < .05: continue
            c.face('woodh' if m == 'wood' else m, col, [(x0+.055, y-.014, z-.012), (x1-.055, y-.014, z-.012), (x1-.055, y+.012, z+.026), (x0+.055, y+.012, z+.026)], vary=.08)
    else: planks(c, x0+.05, x1-.05, z0+.07, z1-.07, y+.004, .10, col, m, vary=.08)


def teak_shutters(c):
    """the upper floor of an old shop: one wide opening in a teak frame, three pairs of louvred leaves under a lattice"""
    c.dirt = .8; frame(c); wall(c, [(.30, 3.70, .80, 2.62)]); home(c, WARM, 15); dark, col = '#57402e', '#80603f'; xs = np.linspace(.36, 3.64, 4)
    c.box('woodh', dark, .22, 3.78, -.055, .12, 2.55, 2.68, b=.01); c.box('woodh', dark, .20, 3.80, -.095, .12, .74, .83, b=.01); c.box('woodh', dark, .30, 3.70, -.035, .10, 2.12, 2.19, b=.006); [c.box('wood', dark, x-.055, x+.055, -.04, .12, .80, 2.60, b=.008) for x in xs]; [drip(c, c.r.uniform(.3, 3.7), .74, c.r.uniform(.12, .6), c.r.uniform(.04, .14), c.r.uniform(.3, .6)) for _ in range(12)]; [c.prism('wood', dark, [(x-.04, .50), (x+.04, .50), (x+.04, .74), (x-.04, .74)], -.07, .0) for x in xs]
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        a, b = a+.055, b-.055; m = (a+b)/2; n = 7; w = (b-a)/n
        for k in range(-3, n+1):                                          # lattice that lets the warm air out
            for s in (0, 1): p, q = (a+w*k, 2.19), (a+w*(k+3.2), 2.55); (x0, z0), (x1, z1) = (p, q) if not s else ((a+b-p[0], p[1]), (a+b-q[0], q[1])); t0, t1 = [min(1, max(0, ((a if (x1 > x0) == (e == 0) else b)-x0)/(x1-x0))) if (not a <= (x0 if e == 0 else x1) <= b) else float(e) for e in (0, 1)]; t1 > t0 and c.rod('wood', mix(col, '#a08058', .3), (x0+(x1-x0)*t0, .03+.012*s, z0+(z1-z0)*t0), (x0+(x1-x0)*t1, .03+.012*s, z0+(z1-z0)*t1), .010, n=4, cap=False)
        if i != 1: leafshutter(c, a+.004, m-.003, .84, 2.115, .02, mix(col, '#9a8468', c.r.random()*.5)); leafshutter(c, m+.003, b-.004, .84, 2.115, .02, mix(col, '#9a8468', c.r.random()*.5)); c.box('steel', '#4a4540', m-.05, m+.05, -.02, .0, 1.30, 1.335, b=.004)
        else: casement(c, a, b, .84, 2.115, .10, '#6b4a30', (1, 3), 'wood'); drape(c, a+.05, a+.36, .88, 2.10, .22, '#c9b48a', 4); [c.box('wood', col, x-.018, x+.018, -.50, .02, .84, 2.115, b=.004) for x in (a+.012, b-.012)]; c.box('cloth', '#c9d2cc', m-.20, m+.05, -.115, -.10, .50, .84, b=.0)


def closed_wall_ac(c):
    c.dirt = 1.; frame(c); hs = [(2.75, 3.45, 1.45, 2.25)]; wall(c, hs); room(c, 2.4, 3.8, .8, 2.96, .20, 1., '#ddd2bd'); lit(c, 2.6, 3.6, 2.9, .2, .8, 9, TV, 4); slider(c, 2.75, 3.45, 1.45, 2.25, .12, '#c4c6c2', 2); sill(c, 2.75, 3.45, 1.45); hoodmould(c, 2.75, 3.45, 2.31, out=.20); c.face('frost', '#dfe6e2', [(2.78, .16, 1.48), (3.42, .16, 1.48), (3.42, .16, 2.22), (2.78, .16, 2.22)], vary=0)
    c.box('plaster', '#d9d5c9', .55, 1.55, -.004, .0, 1.05, 2.30, b=0, vary=0); ac(c, 1.05, 1.62, pipe=.0); ac(c, 1.05, .55, pipe=.0, col='#d5d1c4'); ac(c, 2.35, .45, pipe=.0); conduit(c, [(2.05, -.04, 0), (2.05, -.04, 3.02)], .04, '#b9bcb8'); cables(c, .24, 3.72, 2.86, 3); c.box('paint', '#8f9490', 1.72, 1.90, -.10, .0, 2.50, 2.70, b=.008); c.tube('matte', '#1f2021', [(1.81, -.03, 2.70), (1.80, -.03, 2.80)], .008, n=6)


# ================================================================ row 5: stays and modern
def hotel_balcony(c):
    c.dirt = .3; y = recess(c, holes=[(.55, 2.95, .12, 2.40)], col='#e9e1d0', deep=1.1, inner=12, power=5, lampcol=WARM); planks(c, A+.04, .55, .14, 2.86, y-.01, .11, '#a97a4c'); planks(c, 2.95, B-.04, .14, 2.86, y-.01, .11, '#a97a4c'); slider(c, .55, 2.95, .12, 2.40, y+.06, '#4a3f34', 2, 0, bar=.055); drape(c, .60, 1.05, .16, 2.36, y+.17, '#efe9dc', 6); drape(c, 2.45, 2.90, .16, 2.36, y+.17, '#efe9dc', 6); c.box('cloth', '#f2efe6', 1.2, 2.4, y+.30, y+.62, .30, .62, b=.05); c.box('cloth', '#8a6a4a', 1.15, 2.45, y+.60, y+.66, .3, 1.1, b=.03)
    c.box('gloss', '#3a322a', 3.24, 3.40, y-.14, y-.04, 1.62, 1.92, b=.006); c.box('glow:4', WARM, 3.27, 3.37, y-.15, y-.13, 1.65, 1.89, b=.003, vary=0)
    for a, b in ((A+.03, 1.38), (1.40, 2.60), (2.62, B-.03)): c.face('clear:#c9e0da', '#ffffff', [(a, .03, .20), (b, .03, .20), (b, .03, 1.06), (a, .03, 1.06)]); [c.box('steel', '#c9cccc', x-.02, x+.02, .0, .05, .10, .26, b=.004) for x in (a+.12, b-.12)]
    c.box('woodh', '#8a5c38', A+.02, B-.02, -.01, .06, 1.06, 1.115, b=.008)
    for x in (1.12, 2.40): c.box('woodh', '#8a5c38', x-.26, x+.26, .5, .95, .46, .50, b=.008); c.box('woodh', '#8a5c38', x-.26, x+.26, .93, .97, .55, .92, b=.01); [c.box('wood', '#8a5c38', x+s*.24-.02, x+s*.24+.02, .5, .54, .12, .68, b=.004) for s in (-1, 1)]; c.box('cloth', '#d9a648', x-.2, x+.2, .84, .92, .52, .84, b=.03)
    c.turn('woodh', '#8a5c38', [(.2, .42), (.2, .45), (.0001, .45)], (1.76, .7, .12), n=20); c.rod('wood', '#6b4529', (1.76, .7, .12), (1.76, .7, .55), .02); z = pot(c, 3.45, .55, .12, .15, .36, '#e6e2d8', 'tall'); plant(c, 3.45, .55, z, .95, 'palm')


def hotel_window(c):
    c.dirt = .3; frame(c); hs = [(1.02, 3.62, .50, 2.58)]; wall(c, hs, thick=.22); room(c, A+.02, B-.02, .02, 2.96, .26, 1.15, '#e6d9c0', '#cdb48c', '#8a6a4a'); lit(c, .6, 3.4, 2.96, .3, 1., 7, WARM, 8); planks(c, .3, 3.7, .9, 1.7, 1.40, .3, '#8a5c38'); [c.box('cloth', '#f4f1ea', x-.38, x+.38, 1.15, 1.35, .95, 1.22, b=.06) for x in (1.75, 2.65)]; [pendant(c, x, 1.15, 1.42, .11, .18, 2.9, '#f2dcb0', 'drum', WARM, 6.) for x in (1.22, 3.25)]; c.lamp(2.3, 1.1, 1.9, 1.6, .1, 5., WARM, 'back', 1.)
    slider(c, 1.02, 3.62, .50, 2.58, .18, '#4a3f34', 3, .46, bar=.045); drape(c, 1.06, 1.50, .55, 2.10, .30, '#b58f62', 6); drape(c, 3.16, 3.58, .55, 2.10, .30, '#b58f62', 6); drape(c, 1.42, 2.62, .55, 2.10, .27, '#f6f3ea', 12, .02)
    [c.box('plaster', PLASTER, a, b, -.07, .02, .40, 2.68, b=.006, vary=0) for a, b in ((.92, 1.02), (3.62, 3.72))]; [c.box('plaster', PLASTER, .90, 3.74, -.078, .02, p, q, b=.006, vary=0) for p, q in ((2.58, 2.69), (.39, .50))]; sill_drips(c, .92, 3.72, .39, .3)
    # a screen of teak laths, the mark of the small hotels, with its rails behind the laths
    c.box('matte', '#3a2a1e', .20, .80, -.012, .0, .06, 3.0, b=0); [c.box('woodh', '#6b4529', .18, .82, -.035, .0, z, z+.05, b=.003) for z in (.45, 1.5, 2.55)]
    for k in range(9): c.box('wood', '#96683f', .20+.069*k, .245+.069*k, -.075, -.03, .05, 3.01, b=.005, vary=.12)


def glass_big(c):
    c.dirt = .15; frame(c); wall(c, [(A, B, .12, 2.94)]); room(c, A, B, .30, 2.78, .20, 1.35, '#e9e4d6', '#d9cdb4', '#8a7a66', '#f2efe6'); lit(c, .3, 3.7, 2.78, .4, 1.1, 22, WARM, 24); [pendant(c, x, .75, 2.02, .19, .19, 2.76, q, k) for x, q, k in ((.68, '#26292b', 'dome'), (1.78, '#d9b37a', 'basket'), (2.75, '#26292b', 'dome'))]
    planks(c, A, B, .30, 1.35, 1.545, .16, '#a97a4c', vary=.1); [c.box('woodh', '#8a5c38', .22, 1.28, 1.36, 1.54, z-.025, z, b=.003) for z in (1.62, 1.98, 2.32)]; row(c, .25, 1.25, 1.38, 1.62, .26, 'jj', .85, pal=COFFEE, lid='#d9b36a'); row(c, .25, .80, 1.38, 1.98, .26, 'pp', 1., pal=['#c9493c', '#e9d9a8', '#33476b', '#5f9a96', '#efe6d6']); [plant(c, x, 1.42, z, l, 'hang', n=16) for x, z, l in ((1.08, 2.02, .4), (.45, 2.36, .35), (.95, 2.36, .45))]
    for x in (1.05, 2.45): c.turn('woodh', '#a97a4e', [(.30, .72), (.31, .75), (.0001, .75)], (x, .75, .30), n=24); c.rod('paint', '#26292b', (x, .75, .3), (x, .75, 1.03), .022); [chair(c, x+s*.42, .85, .30, '#3f7f86' if x < 2 else '#c96a3a', .34, 'paint', h=.8) for s in (-1, 1)]; c.turn('gloss', '#f2efe6', [(.025, 0), (.04, .06)], (x-.08, .65, 1.05), n=14)
    z = pot(c, 3.45, .6, .30, .17, .36, '#e6e2d8', 'tall'); plant(c, 3.45, .6, z, 1.25, 'monstera', n=16); picture(c, 1.62, 2.42, 1.62, 2.28, 1.54, 3, '#26292b'); fc = '#3a4144'; xs = np.linspace(A+.02, B-.02, 4)
    for x in xs: c.box('steel', fc, x-.03, x+.03, .0, .14, .12, 2.94, b=.004, vary=0)
    for z in (.14, .84, 2.92): c.box('steel', fc, A, B, .02, .14, z-.03, z+.03, b=.004, vary=0)
    for a, b in zip(xs, xs[1:]): c.face('glass', '#ffffff', [(a+.03, .08, .87), (b-.03, .08, .87), (b-.03, .08, 2.89), (a+.03, .08, 2.89)]); c.face('gloss', '#5f7a80', [(a+.03, .075, .17), (b-.03, .075, .17), (b-.03, .075, .81), (a+.03, .075, .81)], vary=.04)
    c.box('steel', fc, xs[1]+.03, xs[2]-.03, .03, .1, 1.98, 2.02, b=.003, vary=0)


def french_windows(c):
    c.dirt = .4; frame(c); hs = [(.62, 1.52, .10, 2.55), (2.48, 3.38, .10, 2.55)]; wall(c, hs); home(c, WARM, 14)
    for a, b, p, q in hs:
        casement(c, a, b, p, 2.12, .10, '#efece2', (1, 4), 'paint'); m = (a+b)/2; c.box('paint', '#efece2', a, b, .06, .14, 2.10, 2.17, b=.004)
        c.face('glass', '#ffffff', [(a+.03, .11, 2.17), (b-.03, .11, 2.17), (b-.03, .11, 2.52), (a+.03, .11, 2.52)]); [c.rod('paint', '#efece2', (m, .10, 2.17), (m+math.cos(t)*.52, .10, 2.17+math.sin(t)*.42), .012, n=6) for t in np.linspace(.25, math.pi-.25, 5)]; [c.box('paint', '#efece2', u, v, .06, .14, 2.17, 2.55, b=.003) for u, v in ((a, a+.04), (b-.04, b))]; c.box('paint', '#efece2', a, b, .06, .14, 2.51, 2.55, b=.003)
        leafshutter(c, a-.46, a-.03, p+.02, 2.52, -.02, '#5f8a7c', 'paint'); leafshutter(c, b+.03, b+.46, p+.02, 2.52, -.02, '#5f8a7c', 'paint'); c.box('plaster', PLASTER, a-.10, b+.10, -.07, .02, 2.58, 2.68, b=.01, vary=0); c.box('plaster', PLASTER, a-.14, b+.14, -.11, .02, 2.68, 2.73, b=.01, vary=0); c.prism('plaster', PLASTER, [(m-.09, 2.56), (m+.09, 2.56), (m+.13, 2.76), (m-.13, 2.76)], -.13, .0, vary=0)
        drape(c, a+.06, a+.30, .15, 2.08, .22, '#f2e6cc', 3); drape(c, b-.30, b-.06, .15, 2.08, .22, '#f2e6cc', 3); railing(c, a-.06, b+.06, .08, .86, -.14, '#2b3032', .085, 'curl'); [c.rod('paint', '#2b3032', (x, -.14, z), (x, .0, z), .010, n=6) for x in (a-.05, b+.05) for z in (.17, .92)]; c.box('plaster', PLASTER, a-.10, b+.10, -.17, .02, .0, .08, b=.008, vary=0)
    c.box('gloss', '#2b2e30', 1.95, 2.05, -.16, .0, 1.92, 1.96, b=.004); c.turn('glow:2.5', WARM, [(.045, 0), (.07, .12), (.05, .17)], (2.0, -.11, 1.72), n=8, vary=0); c.turn('gloss', '#2b2e30', [(.075, .16), (.02, .23)], (2.0, -.11, 1.72), n=8); c.lamp(2.0, -.12, 1.70, .1, .1, 1.6, WARM, 'down')


def bricks(c, holes=(), col='#a9654a', x0=A, x1=B, z0=0., z1=BAND, y=0., bw=.215, bh=.062, j=.011, mortar='#b9ab98', arches=()):
    """a wall of single bricks; arches = (x, z of the springing, radius, foot)"""
    def cut(x, z):
        for a, b, p, q in holes:
            if a < x < b and p < z < q: return True
        for ax, az, r, foot in arches:
            if abs(x-ax) < r and foot < z <= az or (x-ax)**2+(z-az)**2 < (r+.10)**2 and z > az: return True
        return False
    hs = list(holes)+[(ax-r, ax+r, foot, az+r) for ax, az, r, foot in arches]; wall(c, hs, 'concrete', mortar, y+.012, .2, z0, z1, x0, x1, reveal='#8d6a55'); n = int((z1-z0)/(bh+j))+1
    for k in range(n):
        z = z0+k*(bh+j); x = x0-(bw+j)*.5*(k % 2); top = min(z+bh, z1)
        while x < x1:
            a, b = max(x, x0), min(x+bw, x1); x += bw+j
            if b-a < .03 or top-z < .02: continue
            pts = np.linspace(a+.005, b-.005, 7); ok = [not cut(p, z+bh/2) and not cut(p, z+.004) and not cut(p, top-.004) for p in pts]
            if all(ok): seg = (a, b)
            elif any(ok): q = [p for p, o in zip(pts, ok) if o]; seg = (min(q), max(q)) if (q[0] == pts[0] or q[-1] == pts[-1]) else None
            else: seg = None
            if seg and seg[1]-seg[0] > .03: t = c.r.random(); d = c.r.uniform(-.004, .004); c.box('brick', mix(col, '#7d4433' if t < .4 else '#c98a68', c.r.random()*(.7 if t < .75 else 1.)), seg[0], seg[1], y+d, y+.03, z, top, b=.005, vary=.08)


def brick_arch(c):
    c.dirt = .4; frame(c); ar = [(1.12, 1.85, .52, .70), (2.88, 1.85, .52, .70)]; bricks(c, arches=ar); home(c, WARM, 14, '#e2d2b4', y0=.28)
    for ax, az, r, foot in ar:
        for k in range(17): t0, t1 = k*math.pi/17, (k+1)*math.pi/17-.012; R = r+.13; c.prism('brick', mix('#8d4f38', '#b9795a', c.r.random()), [(ax+r*math.cos(t0), az+r*math.sin(t0)), (ax+R*math.cos(t0), az+R*math.sin(t0)), (ax+R*math.cos(t1), az+R*math.sin(t1)), (ax+r*math.cos(t1), az+r*math.sin(t1))], -.025, .2, vary=.08)
        N_ = 24; arc = [(ax+(r-.0)*math.cos(t), az+(r-.0)*math.sin(t)) for t in np.linspace(0, math.pi, N_)]; ins = [(ax+(r-.07)*math.cos(t), az+(r-.07)*math.sin(t)) for t in np.linspace(0, math.pi, N_)]; [c.prism('wood', '#4a2e1c', [ins[k], arc[k], arc[k+1], ins[k+1]], .10, .17, vary=0) for k in range(N_-1)]; back = [(ax-r-.12, az+r+.12), (ax+r+.12, az+r+.12)]
        for k in range(N_-1): (x0, z0), (x1, z1) = arc[k], arc[k+1]; c.face('concrete', '#b9ab98', [(x0, .013, z0), (x0, .013, az+r+.02), (x1, .013, az+r+.02), (x1, .013, z1)][::-1], vary=0)
        [c.box('wood', '#4a2e1c', a, b, .10, .17, foot, az, b=.004) for a, b in ((ax-r, ax-r+.07), (ax+r-.07, ax+r), (ax-.03, ax+.03))]; c.box('wood', '#4a2e1c', ax-.025, ax+.025, .11, .16, az, az+r-.03, b=.004); [c.box('woodh', '#4a2e1c', ax-r, ax+r, .10, .17, z-.028, z+.028, b=.004) for z in (foot+.03, az, 1.27)]; c.prism('glass', '#ffffff', [(ax-r+.03, foot), (ax+r-.03, foot)]+[(ax+(r-.03)*math.cos(t), az+(r-.03)*math.sin(t)) for t in np.linspace(0, math.pi, 20)], .135, .136); c.box('concrete', '#b9ab98', ax-r-.10, ax+r+.10, -.07, .1, foot-.07, foot, b=.01); drape(c, ax-r+.06, ax-.1, foot+.04, az+.3, .30, '#f2e6cc', 4)
    c.box('gloss', '#2b2e30', 1.94, 2.06, -.12, .0, 1.95, 1.99, b=.004); c.turn('glow:2.5', WARM, [(.05, 0), (.05, .18)], (2., -.07, 1.74), n=14, vary=0); c.lamp(2., -.09, 1.70, .1, .1, 2., WARM, 'down'); c.lamp(2., -.09, 1.98, .1, .1, 1.4, WARM, 'up')


def office_band(c):
    c.dirt = .4; frame(c); hs = [(A, B, 1.02, 2.46)]; wall(c, hs, thick=.18); room(c, A, B, .30, 2.70, .22, 1.3, '#eef0ee', '#dfe4e4', '#8f9698', '#ffffff'); lit(c, .2, 3.8, 2.70, .3, 1.1, 28, COOL, 20, .03); [c.box('glow:3', COOL, x, x+.62, .5, .95, 2.68, 2.695, b=0, vary=0) for x in (.4, 1.7, 3.0)]
    shelf(c, .3, 1.5, 1.22, (.95, 1.28, 1.6), .24, '#c9cdcd', 'ppp', .97, m='gloss', top=.25, pal=OFFICE); [c.box('matte', '#26292b', x, x+.5, .9, .92, 1.1, 1.4, b=.01) for x in (2.1, 3.1)]; c.box('cloth', '#2f3d48', 2.72, 3.02, 1.1, 1.2, .8, 1.5, b=.05); z = pot(c, 1.80, .6, .75, .10, .25, '#f0eee8', 'tall'); plant(c, 1.80, .6, z, .6, 'snake', n=9)
    xs = np.linspace(A, B, 5); [slider(c, a+.02, b-.02, 1.02, 2.46, .15, '#7a8285', 1, .40, bar=.03, handle=False) for a, b in zip(xs, xs[1:])]; [blind(c, a+.05, b-.05, z, 2.42, .24, '#eceae2') for a, b, z in ((xs[0], xs[1], 1.80), (xs[1], xs[2], 1.42), (xs[3], xs[4], 1.98))]
    for x in xs[1:-1]: c.box('plaster', PLASTER, x-.045, x+.045, -.26, .12, .92, 2.56, b=.006, vary=0)                      # concrete fins against the sun
    c.box('plaster', PLASTER, A, B, -.28, .05, 2.48, 2.57, b=.006, vary=0); c.box('plaster', PLASTER, A, B, -.10, .05, .92, 1.02, b=.006, vary=0); sill_drips(c, .2, 3.8, .92, .5)
    for x in np.arange(A+.02, B-.03, .0745): c.box('plaster', PLASTER, x, x+.050, -.022, .0, .10, .86, b=.010, vary=0)                                              # fluted parapet


def balcony_concrete(c):
    c.dirt = .8; y = recess(c, holes=[(.40, 1.20, .12, 2.24), (1.55, 3.45, 1.0, 2.24)], col='#dcdccb', z0=.0); door(c, .45, 1.15, .02, 2.18, y+.03, '#7a8f96', ((.06, .40), (.46, .93)), 'paint', frame_=.05); [louv(c, a, b, 1.0, 2.24, y+.04) for a, b in ((1.55, 2.18), (2.19, 2.82), (2.83, 3.45))]
    # turned concrete balusters between a foot and a broad handrail, as on every second balcony of the old town
    c.box('plaster', PLASTER, A, B, -.03, .14, .0, .20, b=.006, vary=0); c.box('plaster', PLASTER, A, B, -.045, .155, .20, .235, b=.008, vary=0); c.box('plaster', PLASTER, A, B, -.05, .16, .86, .97, b=.012, vary=0); c.box('plaster', PLASTER, A, B, -.03, .14, .82, .86, b=.006, vary=0)
    prof = [(.052, 0), (.052, .035), (.028, .05), (.036, .075), (.066, .16), (.070, .21), (.058, .28), (.034, .39), (.027, .44), (.040, .465), (.027, .49), (.034, .53), (.050, .55), (.050, .585)]
    for x in np.linspace(A+.17, B-.17, 19): c.turn('plaster', PLASTER, prof, (x, .055, .235), n=14, vary=0)
    [c.box('plaster', PLASTER, x-.09, x+.09, -.04, .15, .235, .82, b=.008, vary=0) for x in (2.0,)]; [drip(c, x, .82, c.r.uniform(.15, .5), .05, .5, y=-.042) for x in (1.95, 2.05)]; [drip(c, c.r.uniform(A+.1, B-.1), .20, c.r.uniform(.08, .19), c.r.uniform(.03, .10), .5, y=-.032) for _ in range(16)]
    for x in (1.15, 3.0): c.box('concrete', '#b0a898', x-.35, x+.35, -.05, .13, .97, 1.13, b=.01); [plant(c, x+d, .03, 1.12, .32, 'flower', '#e8542c' if x < 2 else '#f2c23c', n=26) for d in (-.22, 0, .22)]


def louv(c, a, b, p, q, y, col='#8d9a94', n=11):
    for u, v, r, s in ((a, a+.04, p, q), (b-.04, b, p, q), (a, b, p, p+.04), (a, b, q-.04, q)): c.box('paint', col, u, v, y-.04, y+.04, r, s, b=.003)
    for k in range(n): h = (q-p-.08)/n; z = p+.04+h*(k+.5); c.face('glass:#a9c3bb', '#ffffff', [(a+.04, y-.03, z-h*.46), (b-.04, y-.03, z-h*.46), (b-.04, y+.03, z+h*.4), (a+.04, y+.03, z+h*.4)]); c.box('gloss', '#c9dcd6', a+.04, b-.04, y-.036, y-.03, z-h*.50, z-h*.42, b=0, vary=.04)


def garment(c, x, y, z, kind, col, s=1.):
    """washing on a hanger: shirt, trousers, sarong, towel"""
    c.tube('steel', '#b9bcbc', [(x, y, z), (x, y, z-.05)], .004, n=4)
    if kind == 'shirt': c.tube('gloss', '#e9e6de', [(x-.17*s, y, z-.10), (x, y, z-.05), (x+.17*s, y, z-.10)], .006, n=5); c.prism('cloth', col, [(x-.19*s, z-.66*s), (x+.19*s, z-.66*s), (x+.18*s, z-.30*s), (x+.29*s, z-.34*s), (x+.33*s, z-.22*s), (x+.18*s, z-.09), (x+.06*s, z-.07), (x, z-.12), (x-.06*s, z-.07), (x-.18*s, z-.09), (x-.33*s, z-.22*s), (x-.29*s, z-.34*s), (x-.18*s, z-.30*s)], y-.015, y+.015)
    elif kind == 'trousers': c.prism('cloth', col, [(x-.17*s, z-.06), (x-.19*s, z-.88*s), (x-.04*s, z-.88*s), (x, z-.36*s), (x+.04*s, z-.88*s), (x+.19*s, z-.88*s), (x+.17*s, z-.06)][::1], y-.012, y+.012)
    else: l = .75 if kind == 'sarong' else .55; drape(c, x-.24*s, x+.24*s, z-l*s, z-.0, y, col, 3, .015); kind == 'sarong' and drape(c, x-.24*s, x+.24*s, z-l*s, z-l*s+.12, y-.008, mix(col, '#f2d36b', .7), 3, .015)


def laundry_line(c):
    c.dirt = .8; y = recess(c, holes=[(.55, 1.35, .12, 2.22), (2.05, 3.35, 1.0, 2.22)], col='#dfe0d2', lampcol=COOL); door(c, .60, 1.30, .12, 2.16, y+.03, '#8f9a8c', ((.06, .40), (.46, .93)), 'paint', frame_=.05); slider(c, 2.05, 3.35, 1.0, 2.22, y+.05, '#c9cbc6', 2); railing(c, A+.02, B-.02, .12, .92, .03, '#8a5a48', .12)
    c.rod('gloss', '#3f7fa8', (A+.02, .18, 2.46), (B-.02, .18, 2.46), .008); c.rod('steel', '#b9bcbc', (A+.02, .62, 2.52), (B-.02, .62, 2.52), .008)
    for x, k, q, s in ((.48, 'shirt', '#e8e6de', .95), (.98, 'sarong', '#33476b', 1.), (1.52, 'shirt', '#c9493c', .92), (2.08, 'towel', '#8fb3bd', 1.), (2.62, 'shirt', '#e3a33a', .85), (3.10, 'trousers', '#4a5a6a', .95), (3.56, 'towel', '#efe0c4', .8)): garment(c, x, .18, 2.46, k, q, s)
    for x, k, q, s in ((.75, 'towel', '#5a7a4a', .9), (1.85, 'sarong', '#a35b86', 1.), (2.9, 'towel', '#e8dfcf', 1.), (3.4, 'shirt', '#6a8fa8', .9)): garment(c, x, .62, 2.52, k, q, s)
    c.turn('gloss', '#3f8f86', [(.17, 0), (.22, .20), (.23, .21)], (2.95, .55, .12), n=20); c.box('gloss', '#e9ecec', 1.55, 2.0, .55, .98, .12, .92, b=.03); c.box('gloss', '#9aa5a8', 1.58, 1.97, .56, .96, .92, .95, b=.01); c.box('cloth', '#c96a3a', .30, .62, -.03, .06, .60, 1.05, b=.01)


# ================================================================ row 6: wood, school, temple
def woodframe(c): frame(c, post=('wood', TEAK_DARK), bandcol='#5b3d28')
def woodback(c, holes=()): wall(c, holes, 'matte', '#3a2618', .03, .02)                # what is seen through the joints


def teak_boards_window(c):
    c.dirt = .4; woodframe(c); woodback(c, [(1.10, 2.90, .80, 2.40)]); room(c, A, B, .02, 2.96, .20, 1.1, '#a98560', '#9a7650', '#6b4a30', '#8a6844', m='wood'); lit(c, .6, 3.4, 2.9, .3, .9, 11, WARM, 11); hs = [(1.15, 2.85, .86, 2.30)]
    [planks(c, a, b, p, q, .02, .20, '#8a5f3e', 'woodh', lap=.15, vary=.20, t=.034) for a, b, p, q in ((A, 1.10, .02, 3.0), (2.90, B, .02, 3.0), (1.10, 2.90, .02, .82), (1.10, 2.90, 2.40, 3.0))]
    for a, b, p, q in ((1.08, 1.17, .80, 2.40), (2.83, 2.92, .80, 2.40), (1.0, 3.0, 2.30, 2.42), (1.0, 3.0, .76, .86), (1.98, 2.02, .86, 2.30)): c.box('wood' if b-a < .2 else 'woodh', '#5a3822', a, b, -.06, .16, p, q, b=.008)
    for a, b, s in ((.60, 1.07, -1), (2.93, 3.40, 1)): planks(c, a, b, .90, 2.28, -.05, .155, '#7a5030', vary=.14); [c.box('woodh', '#5a3822', a+.02, b-.02, -.095, -.07, z, z+.07, b=.004) for z in (1.05, 2.05)]
    c.box('woodh', '#6b4529', 1.17, 2.83, -.02, .02, 1.26, 1.30, b=.004); c.box('woodh', '#6b4529', 1.17, 2.83, -.02, .02, .90, .94, b=.004); [c.turn('wood', '#8a5f3e', [(.018, 0), (.018, .05), (.028, .11), (.014, .17), (.028, .23), (.018, .30), (.018, .33)], (x, .0, .94), n=10) for x in np.arange(1.25, 2.82, .098)]
    drape(c, 1.20, 1.62, 1.0, 2.28, .22, '#d9c08a', 5, gather=(1.24, 1.5)); drape(c, 2.40, 2.80, 1.0, 2.28, .22, '#d9c08a', 5, gather=(2.78, 1.5)); lantern(c, 2.0, .4, 1.70, .10, .22, '#ffe2b0', 2.9, True, 1.2); [c.box('wood', '#5b3d28', x-.04, x+.04, -.055, .02, .0, 3.02, b=.006) for x in (.52, 3.48)]


def fret(c, x0, x1, z0, z1, y, col='#7a5030', n=None, m='wood'):
    """a carved ventilation board: rows of cut leaf shapes in front of dark"""
    c.box('matte', '#1f1712', x0, x1, y+.02, y+.03, z0, z1, b=0); n = n or max(2, round((x1-x0)/(z1-z0))); w = (x1-x0)/n; h = z1-z0
    for a, b, p, q in ((x0, x1, z0, z0+.03), (x0, x1, z1-.03, z1)): c.box('woodh', col, a, b, y-.02, y+.02, p, q, b=.004)
    for k in range(n):
        x = x0+w*k; c.box(m, col, x-.012, x+.012, y-.015, y+.02, z0, z1, b=.003); cx, cz = x+w/2, z0+h/2
        for s in (-1, 1):
            for v in (-1, 1): t = np.linspace(0, 1, 7); o = [(cx+s*w*.42*math.sin(q*math.pi*.5)**1.2, cz+v*h*.42*(1-q)) for q in t]; i = [(cx+s*w*.20*math.sin(q*math.pi*.5), cz+v*h*.30*(1-q)) for q in t]; p = o+i[::-1]; ar = sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1])); c.prism(m, col, p if ar > 0 else p[::-1], y-.012, y+.02, vary=.05)
        c.ball(m, col, (cx, y, cz), (.028, .02, .028), n=10)


def teak_boards(c):
    c.dirt = .4; woodframe(c); woodback(c); planks(c, A, B, .02, 2.46, .0, .19, '#85593a', vary=.17); [c.box('woodh', '#5a3822', A, B, -.04, .02, z, z+.09, b=.006) for z in (.02, 1.24, 2.40)]; c.box('wood', '#5b3d28', 1.96, 2.04, -.05, .02, .0, 3.02, b=.006); fret(c, A+.02, 1.95, 2.50, 2.98, -.0, n=5); fret(c, 2.05, B-.02, 2.50, 2.98, -.0, n=5)


def teak_balcony(c):
    c.dirt = .4; woodframe(c); y = 1.15; room(c, A, B, .10, 3.0, .0, y, '#8a6240', None, '#7a5535', '#6b4a30', m='wood', open_back=True); wall(c, [(1.10, 2.10, .14, 2.34), (2.45, 3.55, .95, 2.34)], 'matte', '#2c1b10', y+.012, .03); c.box('woodh', '#5a3822', A, B, -.05, .12, .0, .14, b=.008); planks(c, A, 1.12, .14, 3.0, y, .2, '#8a5f3e'); planks(c, 2.08, 2.45, .14, 3.0, y, .2, '#8a5f3e'); planks(c, 3.55, B, .14, 3.0, y, .2, '#8a5f3e'); planks(c, 1.10, 2.10, 2.34, 3.0, y, .2, '#8a5f3e'); planks(c, 2.45, 3.55, 2.34, 3.0, y, .2, '#8a5f3e'); planks(c, 2.45, 3.55, .14, .95, y, .2, '#8a5f3e')
    room(c, .9, 3.8, .14, 2.5, y+.06, .5, '#b08a60', m='wood'); lit(c, 1.2, 3.5, 2.5, y+.06, .45, 7, WARM, 4); c.lamp(2., .55, 2.7, .4, .3, 6, WARM, 'down', 0.); c.lamp(2., .55, 2.9, 3.2, .8, 0., WARM, 'down', 12.)
    for a, b in ((1.16, 1.59), (1.61, 2.04)): door(c, a, b, .14, 2.28, y-.01, '#7a4e2f', ((.05, .30), (.35, .62), (.67, .95)), frame_=.03, knob=1 if a < 1.3 else -1)
    casement(c, 2.45, 3.55, .95, 2.34, y+.0, '#7a4e2f', (1, 3), 'wood'); drape(c, 2.5, 2.9, 1., 2.3, y+.10, '#e6d3b0', 4); lantern(c, 2.0, .55, 2.36, .13, .28, '#ffe2b0', 2.98, True, 1.4)
    c.box('woodh', '#6b4529', A, B, -.03, .05, .96, 1.03, b=.01); c.box('woodh', '#6b4529', A, B, -.015, .035, .24, .29, b=.005); [c.turn('wood', '#8a5f3e', [(.022, 0), (.022, .07), (.036, .17), (.016, .30), (.030, .42), (.016, .54), (.022, .62), (.022, .67)], (x, .01, .29), n=12) for x in np.arange(.20, 3.85, .128)]; fret(c, A, B, 2.62, 3.0, -.01, n=11); [c.box('wood', '#5a3822', x-.05, x+.05, -.03, .08, .1, 3.0, b=.008) for x in (2.0,)]
    z = pot(c, .42, .5, .14, .15, .28, '#7a4a30', 'jar'); plant(c, .42, .5, z, .9, 'palm'); c.box('woodh', '#7a5030', 2.75, 3.5, .7, 1.05, .52, .57, b=.006); [c.box('wood', '#6b4529', x-.02, x+.02, .72, .76, .14, .53, b=.004) for x in (2.82, 3.43)]


def school_corridor(c):
    c.dirt = .6; frame(c); y = 1.40; wall(c, [(A, B, .0, 2.88, .10)]); room(c, A, B, .0, 2.88, .1, y-.1, '#e9e4cf', None, '#b0a898', '#efece4', m='wash', open_back=True); hs = [(.36, 1.22, .02, 2.30), (1.55, 3.62, 1.02, 2.30)]; wall(c, hs, 'wash', '#ece6cf', y, .1, 1.0, 2.88, A, B); wall(c, hs, 'wash', '#7fa58c', y-.001, .1, .0, 1.0, A, B); room(c, A, B, .0, 2.88, y+.12, .5, '#dfe6da'); lit(c, .3, 3.7, 2.85, y+.12, .45, 11, COOL, 5); c.lamp(2., .8, 2.80, 1.4, .2, 9, COOL, 'down', 0.); c.lamp(2., .8, 2.86, 3.4, 1.0, 0., COOL, 'down', 11.); tube(c, 1.4, 2.6, .8, 2.80)
    door(c, .40, .78, .02, 2.24, y+.03, '#8a6a48', ((.05, .42), (.50, .94)), frame_=.03); door(c, .80, 1.18, .02, 2.24, y+.03, '#8a6a48', ((.05, .42), (.50, .94)), frame_=.03, knob=-1); [casement(c, a, a+.67, 1.02, 2.30, y+.03, '#7fa58c', (1, 3), 'paint') for a in (1.56, 2.25, 2.94)]; [picture(c, a, a+.22, 2.42, 2.72, y, k+2, None) for k, a in enumerate(())]
    for x in (A+.10, 2.0, B-.10): c.box('plaster', PLASTER, x-.10, x+.10, -.02, .18, .0, 2.90, b=.006, vary=0)
    c.box('wash', '#7fa58c', A, B, .02, .12, .0, .62, b=.004, vary=0); c.box('plaster', PLASTER, A, B, -.0, .14, .62, .70, b=.008, vary=0); [c.rod('paint', '#e9e7df', (A, .06, z), (B, .06, z), .02, n=10) for z in (.84, 1.0)]; [c.rod('paint', '#e9e7df', (x, .06, .7), (x, .06, 1.0), .014, n=8) for x in np.arange(.4, 3.8, .53)]; c.box('woodh', '#9a7650', 1.75, 3.45, 1.08, 1.32, .42, .46, b=.005); [c.box('wood', '#8a6844', x-.03, x+.03, 1.1, 1.3, .0, .42, b=.003) for x in (1.9, 3.3)]


def school_windows(c):
    c.dirt = .7; frame(c); hs = [(.22, 3.78, 1.0, 2.52)]; wall(c, hs, z0=1.0); wall(c, [], 'wash', '#86ab93', z0=.0, z1=1.0); home(c, COOL, 16, '#e3e6d6', day=9); [tube(c, x, x+1., .8, 2.70) for x in (.5, 2.4)]; c.box('gloss', '#2f5a48', 1.1, 2.9, 1.32, 1.34, 1.35, 2.25, b=.004); c.box('woodh', '#9a7650', 1.05, 2.95, 1.30, 1.34, 1.28, 1.35, b=.004)
    xs = np.linspace(.22, 3.78, 5)
    for k, (a, b) in enumerate(zip(xs, xs[1:])):
        casement(c, a+.03, b-.03, 1.0, 2.16, .10, '#efeadb', (1, 3), 'paint'); [c.box('paint', '#efeadb', a+.03, b-.03, .06, .13, z, z+.03, b=.003) for z in np.arange(2.20, 2.50, .06)]; k and c.box('plaster', PLASTER, a-.05, a+.05, -.02, .14, 1.0, 2.52, b=.004, vary=0)
    c.box('plaster', PLASTER, A, B, -.10, .06, .95, 1.02, b=.008, vary=0); c.box('plaster', PLASTER, A, B, -.34, .05, 2.54, 2.62, b=.008, vary=0); [c.box('plaster', PLASTER, x-.03, x+.03, -.30, .02, 2.44, 2.54, b=.004, vary=0) for x in (.3, 2.0, 3.7)]; c.box('wash', '#6f967e', A, B, -.015, .0, .0, .16, b=.004, vary=0)


GOLD, RED = '#d9a63c', '#8a1f1c'


def lai(c, x0, x1, z0, z1, y, col=GOLD, step=.13, m='gold'):
    """gold stencil pattern on lacquer: a field of four-petalled flowers with small lozenges between them"""
    nx, nz = max(1, round((x1-x0)/step)), max(1, round((z1-z0)/step)); a, b = (x1-x0)/nx, (z1-z0)/nz
    for i in range(nx):
        for j in range(nz):
            cx, cz = x0+a*(i+.5), z0+b*(j+.5); r = min(a, b)*.43
            for k in range(4): t = k*math.pi/2+(math.pi/4 if (i+j) % 2 else 0); d = np.array((math.cos(t), math.sin(t))); n = np.array((-d[1], d[0])); o = np.array((cx, cz)); p = [o+d*r*.16, o+d*r*.42-n*r*.21, o+d*r*.70-n*r*.17, o+d*r, o+d*r*.70+n*r*.17, o+d*r*.42+n*r*.21]; c.prism(m, col, [tuple(q) for q in p], y-.004, y, vary=.08)
            c.ball(m, col, (cx, y-.002, cz), (r*.17, .006, r*.17), n=8, rows=5)
    for i in range(1, nx):
        for j in range(1, nz): cx, cz, r = x0+a*i, z0+b*j, min(a, b)*.10; c.prism(m, col, [(cx, cz-r*1.3), (cx+r, cz), (cx, cz+r*1.3), (cx-r, cz)], y-.004, y, vary=.08)


def flame(c, x, z, w, h, y, col=GOLD, m='gold', d=.05):
    """a pointed northern gable ornament: steps of flames up to a tip"""
    p = [(x-w/2, z), (x-w*.56, z+h*.10), (x-w*.42, z+h*.16), (x-w*.44, z+h*.28), (x-w*.30, z+h*.33), (x-w*.31, z+h*.46), (x-w*.18, z+h*.50), (x-w*.17, z+h*.64), (x-w*.07, z+h*.68), (x, z+h)]; q = [(2*x-a, b) for a, b in p[::-1][1:]]; c.prism(m, col, (p+q)[::-1], y-d, y)


def gilded(c, x0, x1, z0, z1, y=.0, peak=.55, w=.13):
    """the gilded frame of a temple window or door: stepped jambs, sill of lotus leaves, pointed top"""
    for k, (d, t) in enumerate(((w, .05), (w*.66, .08), (w*.33, .11))):
        for a, b in ((x0-d, x0-d+w*.34), (x1+d-w*.34, x1+d)): c.box('gold', mix(GOLD, '#8a5a1a', .12*k), a, b, y-t, y+.05, z0, z1, b=.006)
        c.box('gold', mix(GOLD, '#8a5a1a', .12*k), x0-d, x1+d, y-t, y+.05, z1+d-w*.34, z1+d, b=.006)
    for s, x in ((-1, x0-w/2), (1, x1+w/2)): c.box('gold', GOLD, x-w*.72, x+w*.72, y-.13, y+.02, z0-.02, z0+.06, b=.01); c.box('gold', GOLD, x-w*.72, x+w*.72, y-.13, y+.02, z1-.10, z1-.03, b=.01)
    m = (x0+x1)/2; W_ = x1-x0+2*w; flame(c, m, z1+w, W_*1.02, peak, y-.02, GOLD, d=.06); flame(c, m, z1+w+.02, W_*.72, peak*.72, y-.07, RED, 'gloss', .02); flame(c, m, z1+w+.04, W_*.5, peak*.5, y-.09, GOLD, d=.02); c.ball('gloss', '#2f7d5a', (m, y-.115, z1+w+.12), (.035, .02, .045), n=12)
    for x in np.arange(x0-w, x1+w-.02, .085): c.prism('gold', GOLD, [(x, z0-.02), (x+.02, z0-.11), (x+.0425, z0-.14), (x+.065, z0-.11), (x+.085, z0-.02)], y-.10, y)


def temple_base(c, dirt=.3):
    """white wall with the mouldings every northern viharn stands on"""
    c.dirt = dirt; frame(c); return PLASTER


def mouldings(c, white, a=A, b=B): [c.box('plaster', white, a, b, -d, .02, p, q, b=.01, vary=0) for d, p, q in ((.10, .0, .16), (.075, .16, .24), (.05, .24, .30), (.03, .52, .57))]; [c.box('gold', GOLD, a, b, -.052, .0, .305, .325, b=.003)]


def temple_frame(c, white, xs):
    """what the three temple walls share so that they stand side by side as one viharn: mouldings, lacquer frieze, pilasters with gilded lotus leaves"""
    c.box('gloss', RED, A, B, -.02, .0, 2.68, 2.98, b=.004, vary=0); lai(c, A+.04, B-.04, 2.71, 2.95, -.0225, step=.24); [c.box('gold', GOLD, A, B, -.035, .0, z, z+.025, b=.003) for z in (2.66, 2.985)]
    for x in xs:
        c.box('plaster', white, x-.15, x+.15, -.06, .02, .30, 2.60, b=.008, vary=0); [c.box('gold', GOLD, x-.17, x+.17, -.08, .0, z, z+h, b=.006) for z, h in ((.57, .03), (2.30, .035), (2.60, .05))]
        for k in range(5): u = x-.15+.06*k+.03; c.prism('gold', GOLD, [(u-.03, 2.60), (u-.034, 2.48), (u, 2.38), (u+.034, 2.48), (u+.03, 2.60)], -.085, -.05)
        for k in range(4): u = x-.15+.075*k+.0375; c.prism('gold', GOLD, [(u-.035, .60), (u+.035, .60), (u+.038, .70), (u, .80), (u-.038, .70)], -.075, -.05)


def temple_wall_window(c):
    white = temple_base(c); wall(c, [(1.45, 2.55, .95, 2.10)], col=white); room(c, 1.0, 3.0, .6, 2.6, .16, .7, '#a5382c', '#8a2a20', '#6b3a2a', '#7a2a20'); lit(c, 1.2, 2.8, 2.5, .2, .6, 7, WARM, 6); mouldings(c, white); temple_frame(c, white, (A+.16, B-.16)); gilded(c, 1.45, 2.55, .95, 2.10, .0, .62)
    for a, b in ((1.45, 1.80), (2.20, 2.55)): c.box('gloss', RED, a, b, .05, .08, .95, 2.10, b=.004); lai(c, a+.03, b-.03, .99, 2.06, .048, step=.115); [c.box('gold', GOLD, u, v, .04, .06, .95, 2.10, b=.003) for u, v in ((a, a+.015), (b-.015, b))]
    [c.turn('gloss', '#a5382c', [(.018, 0), (.018, .12), (.032, .25), (.014, .42), (.034, .58), (.014, .75), (.032, .90), (.018, 1.05), (.018, 1.15)], (x, .10, .95), n=12) for x in (1.87, 1.96, 2.04, 2.13)]; [c.box('gold', GOLD, 1.80, 2.20, .08, .12, z, z+.02, b=.002) for z in (1.30, 1.70)]


def temple_wall(c):
    white = temple_base(c); wall(c, [], col=white); mouldings(c, white); temple_frame(c, white, (A+.16, 2.0, B-.16))
    for x in (1.10, 2.90):                                                # a pot of plenty in gold on red, as painted on Lanna walls
        c.box('gloss', RED, x-.42, x+.42, -.012, .0, .95, 2.20, b=.004, vary=0); [c.box('gold', GOLD, a, b, -.025, .0, p, q, b=.003) for a, b, p, q in ((x-.44, x-.415, .93, 2.22), (x+.415, x+.44, .93, 2.22), (x-.44, x+.44, .93, .955), (x-.44, x+.44, 2.195, 2.22))]
        prof = [(.07, 1.02), (.085, 1.05), (.06, 1.09), (.13, 1.15), (.175, 1.23), (.165, 1.31), (.10, 1.38), (.06, 1.42), (.075, 1.45), (.115, 1.47)]; c.prism('gold', GOLD, [(x+a, b) for a, b in prof]+[(x-a, b) for a, b in prof[::-1]], -.022, -.01); [c.prism('gloss', RED, [(x-.16, z), (x+.16, z), (x+.16, z+.012), (x-.16, z+.012)], -.0235, -.022) for z in (1.19, 1.28)]
        for t, l in ((0, .62), (.5, .52), (-.5, .52), (.95, .40), (-.95, .40)): e = (x+math.sin(t)*l, 1.45+math.cos(t)*l); c.tube('gold', GOLD, [(x, -.018, 1.45), (x+math.sin(t*.6)*l*.55, -.018, 1.45+math.cos(t*.5)*l*.55), (e[0], -.018, e[1])], .009, n=6); [c.prism('gold', GOLD, [(e[0], e[1]), (e[0]+math.cos(a-.35)*.05, e[1]+math.sin(a-.35)*.05), (e[0]+math.cos(a)*.085, e[1]+math.sin(a)*.085), (e[0]+math.cos(a+.35)*.05, e[1]+math.sin(a+.35)*.05)], -.020, -.012) for a in np.arange(0, 6.2, math.pi/3)]; [leafg(c, x+math.sin(t*.7)*l*q, 1.45+math.cos(t*.6)*l*q, s) for q in (.35, .6) for s in (-1, 1)]


def leafg(c, x, z, s): c.prism('gold', GOLD, ([(x, z), (x+.05*s, z+.012), (x+.09*s, z+.06), (x+.03*s, z+.045)] if s > 0 else [(x, z), (x-.03, z+.045), (x-.09, z+.06), (x-.05, z+.012)]), -.019, -.012)


def temple_door(c):
    white = temple_base(c); wall(c, [(1.10, 2.90, .16, 2.26)], col=white); mouldings(c, white, A, .92); mouldings(c, white, 3.08, B); temple_frame(c, white, (A+.16, B-.16)); c.box('concrete', '#c9c2b4', .92, 3.08, -.14, .1, .0, .10, b=.01); c.box('concrete', '#d5cfc2', 1.0, 3.0, -.08, .14, .10, .17, b=.008); gilded(c, 1.10, 2.90, .17, 2.26, .0, .60, .15)
    c.face('gloss', '#3a120f', [(1.10, .13, .16), (2.90, .13, .16), (2.90, .13, 2.26), (1.10, .13, 2.26)])
    for a, b in ((1.11, 1.99), (2.01, 2.89)):
        c.box('gloss', RED, a, b, .05, .11, .17, 2.255, b=.006, vary=0)
        for p, q in ((.23, .72), (.78, 1.62), (1.68, 2.20)): [c.box('gold', GOLD, u, v, .035, .06, r, s, b=.004) for u, v, r, s in ((a+.05, a+.075, p, q), (b-.075, b-.05, p, q), (a+.05, b-.05, p, p+.025), (a+.05, b-.05, q-.025, q))]; lai(c, a+.10, b-.10, p+.05, q-.05, .048, step=.155)
        x = b-.03 if a < 1.5 else a+.03; c.turn('gold', GOLD, [(.05, 0), (.045, .015), (.02, .02)], (x+(-.05 if a < 1.5 else .05), .05, 1.20), n=16, axis='y')
    c.box('gold', GOLD, 1.985, 2.015, .02, .06, .17, 2.255, b=.006)
    for x in (.665, 3.335): c.box('gloss', RED, x-.13, x+.13, -.012, .0, .90, 2.25, b=.004, vary=0); lai(c, x-.115, x+.115, .93, 2.22, -.0145, step=.23); [c.box('gold', GOLD, u, v, -.03, .0, p, q, b=.003) for u, v, p, q in ((x-.15, x-.125, .88, 2.27), (x+.125, x+.15, .88, 2.27), (x-.15, x+.15, .88, .905), (x-.15, x+.15, 2.245, 2.27))]
    c.lamp(2.0, -.4, 2.95, 1.6, .1, 3., WARM, 'down')


# ================================================================ row 7: sides and backs
def plaster_blank(c): c.dirt = .45; frame(c); wall(c); c.box('plaster', PLASTER, 1.995, 2.005, .0, .01, .0, 3.02, b=0, vary=0) if 0 else None


def plaster_stained(c):
    c.dirt = 1.35; frame(c); wall(c, [(2.92, 3.18, 2.30, 2.56)]); c.box('matte', '#2c2c2a', 2.92, 3.18, .10, .13, 2.30, 2.56, b=0); [c.box('concrete', '#cfcabd', 2.92, 3.18, .02, .06, z, z+.018, b=.002) for z in (2.35, 2.41, 2.47)]; [drip(c, x, 2.30, l, .05, .55) for x, l in ((2.95, .5), (3.08, .8), (3.15, .35))]
    bare(c, .78, .86, .82, .56); bare(c, 2.40, 1.84, .46, .34); bare(c, 3.42, .34, .50, .40)
    x = 1.55; z = 2.9; p = [(x, -.001, z)]
    while z > .5: x += c.r.uniform(-.07, .08); z -= c.r.uniform(.05, .12); p.append((x, -.001, z))
    for k, (a, b) in enumerate(zip(p, p[1:])): t = k/len(p); c.rod('matte', '#6f6a60', a, b, .0052*(1-t)+.0014, r2=.0052*(1-t-1/len(p))+.0014, n=4, cap=False)
    q = [p[7], (p[7][0]+.10, -.001, p[7][2]-.07), (p[7][0]+.17, -.001, p[7][2]-.20), (p[7][0]+.29, -.001, p[7][2]-.30)]; c.tube('matte', '#7a746a', q, .0022, n=4)


def plaster_pipe_ac(c): c.dirt = .95; frame(c); wall(c); conduit(c, [(.72, -.05, 0), (.72, -.05, 3.02)], .05, '#c5c3b8'); conduit(c, [(.90, -.03, .0), (.90, -.03, 1.9), (1.4, -.03, 1.9)], .02, '#7fa3b4'); drip(c, 1.4, 1.88, 1.1, .12, .7, '#4a5a44'); ac(c, 2.35, 1.42, pipe=.0); ac(c, 3.20, .62, pipe=.0, col='#d9d5c8'); cables(c, .24, 3.74, 2.80, 2); c.turn('concrete', '#cfcabd', [(.10, 0), (.10, .03), (.07, .03), (.07, .0)], (1.4, .0, 2.35), n=20, axis='y'); c.turn('matte', '#262624', [(.07, .012), (.0001, .012)], (1.4, .0, 2.35), n=20, axis='y'); drip(c, 1.4, 2.26, .7, .13, .6)


def brick_bare(c):
    c.dirt = .6; frame(c, m='concrete', col='#bdb6a8'); bricks(c, col='#a9674c', mortar='#c3b7a4', bw=.165, bh=.055, j=.014)
    for _ in range(46): x, z = c.r.uniform(.2, 3.8), c.r.randint(1, 42)*.069-.007; c.ball('concrete', '#c3b8a6', (x, .002, z), (c.r.uniform(.03, .11), .008, c.r.uniform(.007, .013)), n=9)       # mortar that swelled out
    [drip(c, c.r.uniform(.2, 3.8), 3.0, c.r.uniform(.3, 1.2), c.r.uniform(.08, .4), c.r.uniform(.2, .4), '#4a3a30', y=-.006) for _ in range(12)]


def block_wall(c):
    c.dirt = .7; frame(c, m='concrete', col='#b5b0a4'); wall(c, [], 'concrete', '#a8a397', y=.012); bw, bh, j = .39, .19, .012
    for k in range(15):
        z = k*(bh+j); x = A-(bw+j)*.5*(k % 2)
        while x < B: a, b = max(x, A), min(x+bw, B); x += bw+j; b-a > .04 and z+.03 < 3.02 and c.box('concrete', mix('#aeb0ab', '#c9c7bf', c.r.random()), a, b, -.0+c.r.uniform(-.003, .003), .05, z+j/2, min(z+bh, 3.01), b=.004, vary=.06)
        for q in range(0): pass
    for _ in range(30): x, z = c.r.uniform(.2, 3.7), c.r.randint(1, 14)*(bh+j); w = c.r.uniform(.04, .16); c.ball('concrete', '#b9b4a8', (x, .004, z), (w, .012, c.r.uniform(.010, .018)), n=10)
    [drip(c, c.r.uniform(.2, 3.8), 3.0, c.r.uniform(.3, 1.4), c.r.uniform(.06, .3), c.r.uniform(.2, .45), y=-.006) for _ in range(12)]


def corrugated_wall(c):
    c.dirt = 1.; frame(c, post=('wood', '#7a6a58'), bandcol='#7a6a58')
    for k, (z0, z1) in enumerate(((.02, 1.60), (1.50, 3.03))):
        for i in range(5):
            a, b = A+(B-A)*i/5-.03, A+(B-A)*(i+1)/5+.03; n = int((b-a)/.076*10); x = np.linspace(a, b, n); d = .012*np.cos((x-a)/.076*2*math.pi); t = -.004*(i % 2)-.012*k; col = c.r.choice(['#b9c0c0', '#b0b8ba', '#c3c6c2', '#a9b4b4', '#8fa5a8']); c.grid('galv', col, np.stack([np.stack([x, d+t, np.full_like(x, z)], -1) for z in (z0+c.r.uniform(-.01, .01), z1)], 0), rnd=c.r.random())
            for z in (z0+.12, z1-.10): [c.ball('steel', '#8f8a80', (q, t-.014, z), .010, n=8) for q in np.arange(a+.076, b, .228)]


def small_window(c):
    c.dirt = .85; frame(c); hs = [(1.55, 2.45, 1.55, 2.25)]; wall(c, hs); room(c, 1.1, 2.9, .9, 2.9, .20, .9, '#d5dcd6'); lit(c, 1.3, 2.7, 2.85, .2, .8, 7, COOL, 4); [c.box('paint', '#a9b0ac', a, b, .05, .13, p, q, b=.004) for a, b, p, q in ((1.55, 1.60, 1.55, 2.25), (2.40, 2.45, 1.55, 2.25), (1.55, 2.45, 1.55, 1.60), (1.55, 2.45, 2.20, 2.25), (1.98, 2.02, 1.55, 2.25))]
    for u, v in ((1.60, 1.98), (2.02, 2.40)): [c.face('frost', '#cfe0da', [(u, .07, z-.045), (v, .07, z-.045), (v, .11, z+.035), (u, .11, z+.035)], vary=.03) for z in np.arange(1.65, 2.2, .085)]
    sill(c, 1.55, 2.45, 1.55); hoodmould(c, 1.55, 2.45, 2.30, out=.18); bars(c, 1.55, 2.45, 1.55, 2.25, -.01, '#6a7274', .15); conduit(c, [(3.25, -.045, .0), (3.25, -.045, 3.02)], .045, '#c5c3b8'); conduit(c, [(2.75, -.03, 1.35), (3.25, -.03, 1.28)], .03, '#c5c3b8')


def painted_two_tone(c): c.dirt = .9; c.foot = .9; frame(c); wall(c, [], z0=1.18); wall(c, [], 'plaster', '#8f8d86', z0=.0, z1=1.18); c.box('plaster', '#6f6d67', A, B, -.004, .0, 1.16, 1.20, b=0, vary=0); c.box('plaster', '#77756e', A, B, -.012, .0, .0, .14, b=.004, vary=0)

# 2026 renovations keep ROWS/FLOOR and the original geometry toolkit stable.
from modern_shell import *
from modern_upper import *
from modern_ground import *
