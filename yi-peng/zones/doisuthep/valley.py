"""Picture-only dream over the actual city, plus matching mist points in the game."""

import json
import random
from math import cos, hypot, sin, tau

import bpy
import kit
import props

from forms import Mesh

# Each layer intersects the line of sight to a different part of the valley.
# The gap follows the ray toward Chiang Mai's old city rather than a camera.
BANKS = [(1380, -270, 560), (2440, -380, 890), (3950, -507, 1350), (6570, -636, 1550)]


def markers():
    for i, (x, z, w) in enumerate(BANKS):
        for j in (-1, 1):
            kit.mark(
                f"FX_bank{i}_{j}",
                (x, -0.27 * x + j * 0.41 * x, z),
                kind="mist",
                size=float(w),
                height=45.0 + 16 * i,
                width=x * 0.47,
            )


def self_lit(name, col, power):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree
    s = n.nodes.new("ShaderNodeEmission")
    s.inputs[0].default_value = (*kit.lin(col), 1)
    s.inputs[1].default_value = power
    n.links.new(s.outputs[0], n.nodes.get("Material Output").inputs[0])
    return m


def veils(night):
    for i, (x, z, w) in enumerate(BANKS):
        material = self_lit("Cold air", "#53639d" if night else "#b2c6e3", 0.58 if night else 1.1)
        n = material.node_tree

        def math_node(op, a, b, n=n):
            q = n.nodes.new("ShaderNodeMath")
            q.operation = op
            for k, o in enumerate((a, b)):
                if hasattr(o, "links"):
                    n.links.new(o, q.inputs[k])
                else:
                    q.inputs[k].default_value = o
            return q.outputs[0]

        geo = n.nodes.new("ShaderNodeNewGeometry")
        xyz = n.nodes.new("ShaderNodeSeparateXYZ")
        n.links.new(geo.outputs["Position"], xyz.inputs[0])
        u, v = xyz.outputs[0], xyz.outputs[1]

        def abs_scale(src, origin, r):
            return math_node("MULTIPLY", math_node("ABSOLUTE", math_node("SUBTRACT", src, origin), 0), 1 / r)

        def clamp(o):
            return math_node("MINIMUM", 1, math_node("MAXIMUM", 0, o))

        # Feathered edges and a break down the line of sight to the moat.
        feather = clamp(math_node("SUBTRACT", 1, abs_scale(u, x, w)))
        gap = abs_scale(v, math_node("MULTIPLY", u, -0.271), x * 0.155)
        mask = clamp(math_node("SUBTRACT", gap, 0.39))
        noise = n.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.004
        noise.inputs["Detail"].default_value = 8
        noise.inputs["Distortion"].default_value = 0.45
        n.links.new(geo.outputs["Position"], noise.inputs[0])
        wisps = clamp(math_node("MULTIPLY", math_node("SUBTRACT", noise.outputs[0], 0.32), 5.8))
        opacity = math_node("MULTIPLY", math_node("MULTIPLY", mask, feather), wisps)
        mix = n.nodes.new("ShaderNodeMixShader")
        n.links.new(opacity, mix.inputs[0])
        n.links.new(n.nodes.new("ShaderNodeBsdfTransparent").outputs[0], mix.inputs[1])
        n.links.new(n.nodes.get("Emission").outputs[0], mix.inputs[2])
        n.links.new(mix.outputs[0], n.nodes.get("Material Output").inputs[0])
        obj = kit.obj(
            "Inversion layer",
            [(x + u * w, v * 12500, z) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
            [(0, 1, 2, 3)],
            material,
            "Beauty",
        )
        obj.visible_shadow = obj.visible_diffuse = obj.visible_glossy = False


def horizons(night):
    # Long overlapping spurs beyond the flat basin. Measured from the
    # observer, the highest crest is about 0.085 radians above the plain.
    q = Mesh("Eastern ranges")
    for k, (radius, c) in enumerate(
        zip((11600, 10800, 10060, 9250, 8590), ("#c2bed0", "#a4acc4", "#818fad", "#607699", "#425a7c"))
    ):
        blue = self_lit("Distant haze", c, 0.118 if night else 0.76)
        profile = []
        for j in range(1201):
            a = (j - 600) * 0.00238
            slope = 0.002 - 0.015 * k
            slope += 0.009 * sin(6.2 * a + 2.3 * k) + 0.005 * sin(13 * a - 1.62 * k)
            slope += 0.0024 * sin(24 * a + 3.5 * k) + 0.0014 * sin(38 * a - 1.25 * k)
            slope += sum(0.00092 * sin(a * f + f * k) / (1 + idx) for idx, f in enumerate((82, 151, 270, 532)))
            x, y = radius * cos(a), radius * sin(a)
            profile.extend([(x, y, -757), (x, y, radius * slope)])
        q.add(profile, [(j, j + 1, j + 3, j + 2) for j in range(0, 2400, 2)], blue)
    q.emit("Beauty").visible_shadow = False


def moat():
    # Map water polygons, accented a little wider and brighter for the 7 km view.
    plan = json.loads((kit.WORLD / "city/city.json").read_text())
    q = Mesh("Moat lights")
    gold = self_lit("Sodium reflection", "#ffb748", 10)
    cool = self_lit("Deep reflection", "#4796c2", 0.84)
    for poly in plan["water"]:
        if max(max(abs(x), abs(y)) for x, y in poly) > 885:
            continue
        if max(max(abs(x), abs(y)) for x, y in poly) < 740:
            continue
        vs = [(6780 + x, -1840 - y, -751.8) for x, y in poly]
        q.add(vs, [range(len(vs))], cool)
        for a, b in zip(vs, vs[1:] + vs[:1]):
            dx, dy = b[0] - a[0], b[1] - a[1]
            length = hypot(dx, dy)
            if length > 2:
                q.beam((a[0], a[1], -740), (b[0], b[1], -740), 6, 5, gold)
    q.emit("Beauty")
    light = bpy.data.materials["CtxLamps"].node_tree.nodes.get("Principled BSDF")
    light.inputs["Emission Strength"].default_value = 8


def lights(night):
    rng = random.Random(412)
    q = Mesh("Floating hopes")
    paper = [
        self_lit("Rice paper", c, p * (1 if night else 1.32))
        for c, p in [("#ff6620", 3.6), ("#ff963d", 4.6), ("#ffae58", 6.3), ("#ff8440", 2.4)]
    ]
    wick = self_lit("Candles", "#ffdf88", 16)
    for i in range(2550):
        # A small stream just beyond the balustrade, then many lifting in the basin.
        near = i < 115
        x = rng.uniform(45, 205) if near else rng.uniform(205, 2800)
        y = rng.gauss(-x * 0.42, 0.205 * x) if near else rng.uniform(-1.28, 0.94) * x
        z = rng.uniform(-9, 42) if near else x * (rng.betavariate(1.35, 3.2) * 0.63 - 0.127)
        r = rng.uniform(0.35, 0.82) if near else max(0.37, x * rng.uniform(0.00028, 0.00117))
        p = (x, y, z)
        if near:
            if x > 62 or z > 1:
                props.place("sky_lantern", p, rng.uniform(0, tau), min(1.36, 2.3 * r), dense=True)
            continue
        q.turn(
            p,
            [(0.68 * r, 0), (r, 0.46 * r), (0.98 * r, 2.58 * r), (0.7 * r, 2.9 * r)],
            rng.choice(paper),
            8 if near else 4,
        )
        q.turn(p, [(r * 0.65, -0.06 * r), (r * 0.94, r * 0.47), (0.91 * r, r * 0.78)], wick, 6 if near else 3)
    obj = q.emit("Beauty")
    obj.visible_shadow = obj.visible_diffuse = False


def vista(mood):
    kit.context()
    night = mood == "night"
    horizons(night)
    veils(night)
    moat()
    lights(night)
