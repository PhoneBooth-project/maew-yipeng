"""Picture-only market visitors and an export-safe sleeping ginger cat.

Visitors are deliberately anonymous, seen from behind, and built from broad
low-poly silhouettes. Their placement follows the surveyed Ratchadamnoen
centreline without importing the Blender build module.
"""

import math
import random


PI = math.pi
TAU = math.tau
ROAD = [(-133.7, 12.6), (-122.5, 12.5), (-109.5, 11.3), (69.7, -8.1),
        (111.6, -11.3), (119.8, -11.9), (153.8, -14.5)]


def _lane(x):
    for (a, b), (u, v) in zip(ROAD, ROAD[1:]):
        if x <= u:
            return b + (v - b) * (x - a) / (u - a), math.atan2(v - b, u - a)
    raise ValueError(x)


def _at(frame, x, offset=0, z=0, west=True):
    y, angle = _lane(x)
    f = frame.sub(x, y, z, angle)
    return f.sub(0, offset, 0, PI if west else 0)


def _limb(frame, color, a, elbow, b, radius):
    frame.rod(color, a, elbow, radius, n=6)
    frame.rod(color, elbow, b, radius * .9, n=6)


def _satchel(frame, side=1, color='cloth:#7c573c', child=False):
    scale = .72 if child else 1
    x = -.086
    y = side * (.23 if child else .3)
    z = .82 * scale
    frame.box(color, (x, y, z), (.28 * scale, .14, .34 * scale), rot=-.08 * side)
    frame.rod('cloth:#5e4435', (-.2, -side * .19, 1.42 * scale),
              (x, y, .95 * scale), .018, n=5)
    frame.rod('gold:#a9854a', (x - .08 * scale, y - side * .075, z + .04),
              (x + .08 * scale, y - side * .075, z + .04), .012, n=5)


def _basket(frame, side=1, z=.48):
    y = side * .38
    frame.turn('wood:#917248', (.02, y, z), [(.13, 0), (.18, .035), (.17, .25), (.13, .28)], n=10)
    for a in range(0, 360, 45):
        q = math.radians(a)
        frame.rod('wood:#705839', (.02, y, z + .03),
                  (.02 + math.cos(q) * .15, y + math.sin(q) * .15, z + .25), .007, n=5)
    frame.rod('wood:#624a30', (.02, y - .14, z + .22), (.02, y, z + .46), .012, n=5)
    frame.rod('wood:#624a30', (.02, y, z + .46), (.02, y + .14, z + .22), .012, n=5)


def _person(frame, rng, scale=1.0, style=0, pose=0, child=False, hat=False,
            satchel=False, basket=False, shawl=False, hands=None):
    """One naturally asymmetrical shopper, local +X facing away to the west."""
    skin = rng.choice(('#a96f50', '#956044', '#bd8060', '#83563f'))
    cotton = rng.choice(('#536b6a', '#6c594f', '#71555a', '#7b744f', '#415a69', '#8a674d'))
    woven = rng.choice(('#b58a55', '#94704b', '#a67058', '#7f6661', '#afa071'))
    dark = rng.choice(('#2d2928', '#332824', '#343033', '#292f32'))
    s = scale * (.72 if child else 1)
    hip, shoulder = .92 * s, 1.47 * s
    # Split stance reads more naturally from behind than a centred mannequin.
    leading = -1 if pose%2 else 1
    step = (.21 + .023*(pose%3))*s
    for side in (-1, 1):
        forward = side==leading
        y = side*.103*s
        knee = ((.18 if forward else .024)*s, y*1.1, .47*s)
        ankle = (step if forward else -step, y*1.31, (.075 if forward else .164)*s)
        _limb(frame,'cloth:'+dark,(0,y,hip),knee,ankle,.075*s)
        # The leading foot takes the weight while the trailing heel lifts.
        toe = (ankle[0]+.137*s,ankle[1]+side*.025*s,.045*s)
        frame.rod('wood:#432f28',ankle,toe,.052*s,n=7)
        frame.ball('cloth:'+dark,toe,(.092*s,.067*s,.046*s),n=7,rings=4)
    frame = frame.sub(.059*s,0,0,leading*.115)
    # Woven wrap skirt or loose northern cotton trousers.
    if style % 2:
        frame.turn('cloth:'+cotton, (0, 0, .74 * s), [(.19 * s, 0), (.23 * s, .48 * s), (.18 * s, .72 * s)], n=9)
        for k in (-.1, .1):
            frame.rod('cloth:'+woven, (-.2 * s, k, 1.04 * s), (.2 * s, k, 1.04 * s), .018, n=5)
    else:
        frame.ball('cloth:'+cotton, (0, 0, 1.25 * s), (.25 * s, .2 * s, .39 * s), n=9, rings=5)
        frame.box('cloth:'+woven, (0, -.205 * s, 1.02 * s), (.42 * s, .035, .1 * s))
    # Neck and head, with back hair shapes. No facial details are made.
    frame.rod('base:'+skin, (0, 0, 1.48 * s), (0, 0, 1.62 * s), .075 * s, n=7)
    frame.ball('base:'+skin, (0, 0, 1.74 * s), (.14 * s, .13 * s, .18 * s), n=9, rings=5)
    hair = rng.choice(('#27211e', '#352721', '#232426'))
    if style % 3 == 0:
        frame.ball('base:'+hair, (-.035 * s, .02 * s, 1.84 * s), (.14 * s, .135 * s, .13 * s), n=8, rings=4)
        frame.ball('base:'+hair, (-.1 * s, .02 * s, 1.69 * s), (.085 * s, .09 * s, .1 * s), n=8, rings=4)
    elif style % 3 == 1:
        frame.ball('base:'+hair, (-.02 * s, .02 * s, 1.85 * s), (.15 * s, .14 * s, .11 * s), n=8, rings=4)
        frame.turn('base:'+hair, (-.08 * s, 0, 1.48 * s), [(.13 * s, 0), (.115 * s, .28 * s), (.04 * s, .42 * s)], n=8)
    else:
        frame.ball('base:'+hair, (-.02 * s, .02 * s, 1.84 * s), (.145 * s, .135 * s, .13 * s), n=8, rings=4)
        frame.turn('base:'+hair, (-.13 * s, 0, 1.86 * s), [(.07 * s, 0), (.095 * s, .08 * s), (.025 * s, .14 * s)], n=8)
    if hat:
        frame.turn('wood:#aa8a58', (0, 0, 1.87 * s), [(.27 * s, 0), (.28 * s, .035 * s),
                   (.14 * s, .09 * s), (.05 * s, .25 * s)], n=12)
        frame.turn('cloth:#876440', (0, 0, 1.96 * s), [(.145 * s, 0), (.145 * s, .035 * s)], n=10)
    bag_side = 1 if pose%2 else -1
    if hands and bag_side in hands:
        bag_side = -bag_side
    for side in (-1,1):
        shoulder_at=(.015,side*.18*s,shoulder)
        if hands and side in hands:
            # Express the common grip in this shopper's local coordinates.
            x,y,z = hands[side]
            dx,dy=x-frame.origin[0],y-frame.origin[1]
            hand=(frame.c*dx+frame.s*dy,frame.c*dy-frame.s*dx,z-frame.origin[2])
            arm=(shoulder_at,(-.064*s+.3*hand[0],side*.32*s,(shoulder+hand[2])*.5),hand)
        elif basket and side==bag_side:
            arm=(shoulder_at,(-.15*s,side*.318*s,1.18*s),(.02,side*.38,.44*s+.46))
        else:
            # Swing the forearm opposite the leg and away from the torso.
            reach = .32 if side!=leading else -.18
            arm=(shoulder_at,((reach-.15)*s,side*.31*s,1.18*s),
                 ((reach+.12)*s,side*.39*s,(.98+.09*(pose%3))*s))

        _limb(frame, 'cloth:'+cotton, *arm, .063*s)
        frame.ball('base:'+skin, arm[2], (.055 * s, .045 * s, .065 * s), n=7, rings=3)
    if shawl:
        # Broad back-facing textile with a subtle handwoven cross-stripe.
        frame.poly('cloth:'+woven, [(-.14 * s, -.24 * s, 1.54 * s), (-.14 * s, .24 * s, 1.54 * s),
                                   (-.03 * s, .28 * s, 1.06 * s), (.04 * s, -.28 * s, 1.06 * s)])
        for z in (1.18, 1.34, 1.49):
            frame.rod('cloth:#c0a574', (-.13 * s, -.245 * s, z * s),
                      (-.13 * s, .245 * s, z * s), .008, n=5)
    if not satchel and not basket:
        satchel = True
    if satchel:
        _satchel(frame, -1 if pose % 2 else 1, 'cloth:'+woven, child)
    if basket:
        _basket(frame, bag_side, .44 * s)


def _couple(frame, rng, style=0):
    grip = frame.xyz((0,0,.994))
    _person(frame.sub(-.13,-.307,0,-.08),rng,.96,style,style,satchel=True,
            shawl=style%2==0,hands={1:grip})
    _person(frame.sub(.14,.307,0,.08),rng,1.01,style+1,style+3,
            basket=style%3==0,hat=style%4==1,hands={-1:grip})


def _family(frame, rng, style=0):
    """Adults hold their child's raised hands as the three walk west."""
    a,b = frame.xyz((.025,-.23,.975)),frame.xyz((.08,.23,.94))
    _person(frame.sub(-.15,-.558,0,.14),rng,.973,style,5,satchel=True,
            shawl=True,hands={1:a})
    _person(frame.sub(.19,.552,0,-.22),rng,.884,style+2,7,basket=True,hands={-1:b})
    _person(frame.sub(.03,0,0,.075),rng,.858,style+4,4,child=True,satchel=True,
            hands={-1:a,1:b})


def shoppers(beauty):
    """Populate stall edges while preserving the entire central vanishing line."""
    rng = random.Random(18431)
    # Place the nearer visitors individually, leaving both postcard cameras clear.
    # Offsets around +/-1.36 are browsing strips at the counter fronts, leaving
    # a clear corridor on both sides of the centreline.
    groups = [
        (-108, -1.37, 'couple'), (-96, 1.36, 'single'), (-84, -1.35, 'family'),
        (-74, 1.02, 'couple'), (-58, -1.36, 'single'), (-44, 1.35, 'family'),
        (-28, -1.38, 'couple'), (-16, 1.36, 'single'),
        (21, -1.35, 'family'), (30, 1.37, 'couple'), (35, -1.38, 'single'),
        (44, 1.36, 'family'),
        (81, 1.37, 'family'), (94, -1.38, 'couple'), (105, 1.36, 'single'),
    ]
    _family(_at(beauty,53.4,-.87,.02), random.Random(392),5)
    _person(_at(beauty,-.87,1.03,.02), random.Random(391), .88, 1, 2, basket=True, shawl=True)
    _person(_at(beauty,-1.74,.74,.02), random.Random(393), .8, 3, 0, child=True, hat=True)
    for i, (x, offset, kind) in enumerate(groups):
        offset *= {'family':.61,'couple':.75,'single':.9}[kind]
        if x == 44:
            offset = 1.34  # Gap between the north counters, clear of the temple sightline.
        f = _at(beauty, x, offset, .02, west=True).sub(rng.uniform(-.12, .12), 0, 0, rng.uniform(-.06, .06))
        if kind == 'family':
            _family(f, rng, i)
        elif kind == 'couple':
            _couple(f, rng, i)
        else:
            _person(f, rng, rng.uniform(.94, 1.07), i, i, hat=i % 3 == 0,
                    satchel=i % 2 == 0, basket=i % 4 == 1, shawl=i % 3 == 2)


def sleeper(frame):
    """One grounded, curled ginger cat on a woven mat, under 2,000 triangles."""
    # Flat woven mat and striped edge. Its bottom is exactly local ground z=0.
    frame.box('cloth:#9a7650', (0, 0, .018), (1.3, .86, .036), rot=-.04)
    for y in (-.36, -.24, -.12, 0, .12, .24, .36):
        frame.rod('cloth:#c19a63', (-.61, y, .038), (.61, y, .038), .008, n=5)
    for x in (-.58, -.46, -.34, -.22, -.1, .02, .14, .26, .38, .5, .58):
        frame.rod('cloth:#6f593f', (x, -.39, .039), (x, .39, .039), .006, n=5)
    # The body, head, and haunch overlap into one compact sleeping curl.
    ginger = 'base:#b86f35'
    pale = 'base:#d9a06b'
    stripe = 'base:#744025'
    frame.ball(ginger, (-.08, .02, .32), (.48, .3, .28), n=12, rings=6)
    frame.ball(ginger, (-.36, -.05, .34), (.28, .25, .27), n=11, rings=6)
    frame.ball(ginger, (.34, -.04, .27), (.27, .24, .23), n=11, rings=6)
    frame.ball(pale, (-.28, -.22, .31), (.19, .07, .15), n=9, rings=5)
    # Ears fold softly back into the curled silhouette.
    frame.poly(ginger, [(-.49, -.08, .5), (-.42, -.06, .72), (-.31, -.07, .52)])
    frame.poly(ginger, [(-.32, .07, .52), (-.2, .09, .69), (-.14, .08, .49)])
    frame.poly(pale, [(-.455, -.071, .52), (-.415, -.066, .65), (-.35, -.072, .53)])
    # Curled tail closes the circle and visibly rests on the mat.
    tail = []
    for i in range(13):
        a = -.25 + i * 1.42 * PI / 12
        r = .48 - i * .018
        tail.append((.06 + math.cos(a) * r, .02 + math.sin(a) * r * .63, .12 + .06 * math.sin(i * PI / 12)))
    for i, (a, b) in enumerate(zip(tail, tail[1:])):
        frame.rod(ginger if i % 3 else stripe, a, b, .075 - i * .0027, n=7)
    # Folded forepaws, closed eyes, nose, whiskers, and broad tabby stripes.
    for x in (-.34, -.18):
        frame.ball(pale, (x, -.29, .14), (.14, .075, .075), n=8, rings=4)
    for x in (-.39, -.24):
        frame.rod('base:#352821', (x - .055, -.286, .39), (x + .055, -.292, .39), .009, n=5)
    frame.ball('base:#5a3428', (-.31, -.303, .335), (.028, .014, .02), n=7, rings=3)
    for side in (-1, 1):
        for dz in (-.018, .018):
            frame.rod('base:#d8cab1', (-.3, -.31, .32 + dz),
                      (-.3 + side * .29, -.34, .31 + dz + side * .012), .006, n=5)
    for x in (-.17, .02, .19):
        frame.rod(stripe, (x, -.26, .48), (x + .06, -.28, .29), .026, n=6)
