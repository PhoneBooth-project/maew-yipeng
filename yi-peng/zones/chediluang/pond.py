"""Wat Phan Tao's Yi Peng candle pond.

The builder deliberately uses linked copies for the hundreds of festival lights.
It adds no LANTERN checkpoint because the parent scene owns those five marks.
"""

import math
import random

import bmesh
import bpy
import kit
from mathutils import Vector


def _icosphere(name, material, subdivisions=2, collection="Scene"):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    kit.coll(collection).objects.link(obj)
    return obj


def _linked_between(proto, name, start, end, radius, collection="Scene"):
    """Place a linked unit cylinder between two points."""
    start, end = Vector(start), Vector(end)
    delta = end - start
    obj = bpy.data.objects.new(name, proto.data)
    obj.location = (start + end) * 0.5
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z", "Y")
    obj.scale = (radius, radius, delta.length)
    kit.coll(collection).objects.link(obj)
    return obj


def _linked(proto, loc, scale=1.0, rot=0.0, collection="Scene", name=None):
    obj = kit.copy(proto, loc, rot=rot, scale=scale, collection=collection)
    if name:
        obj.name = name
    return obj


def _lamp_ring(pot, flame, points, collection="Scene"):
    for i, (x, y, support_z) in enumerate(points):
        _linked(
            pot,
            (x, y, support_z),
            rot=(i * 1.618) % math.tau,
            scale=(1.0, 1.0, 1.0),
            collection=collection,
        )
        _linked(
            flame,
            (x, y, support_z + 0.17),
            rot=(i * 0.73) % math.tau,
            scale=(
                0.58 + 0.09 * math.sin(i * 1.17),
                0.58 + 0.08 * math.cos(i * 0.91),
                0.82 + 0.22 * (0.5 + 0.5 * math.sin(i * 1.73)),
            ),
            collection=collection,
        )


def _line_points(a, b, spacing):
    a, b = Vector(a), Vector(b)
    count = max(2, int((b - a).length / spacing) + 1)
    return [a.lerp(b, i / (count - 1)) for i in range(count)]


def _leaf_spray(name, material, rng, leaves=34, collection="Beauty"):
    """A lightweight cluster of individual Bodhi leaves for close postcard views."""
    verts, faces = [], []
    for _ in range(leaves):
        center = Vector(
            (
                rng.uniform(-1.25, 1.25),
                rng.uniform(-1.0, 1.0),
                rng.uniform(-0.7, 0.7),
            )
        )
        length = rng.uniform(0.24, 0.46)
        width = length * rng.uniform(0.38, 0.55)
        direction = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.35, 0.35))).normalized()
        side = direction.cross(Vector((0, 0, 1)))
        if side.length < 0.1:
            side = Vector((1, 0, 0))
        side.normalize()
        base = len(verts)
        verts.extend(
            (
                center - direction * length * 0.55,
                center - side * width,
                center + direction * length * 0.65,
                center + side * width,
            )
        )
        faces.extend(((base, base + 1, base + 2), (base, base + 2, base + 3)))
    return kit.obj(name, verts, faces, material, collection=collection)


def _continuous_trunk(nodes, radii, material):
    """One uncapped tapered mesh avoids the stacked-log seams of cylinder sections."""
    segments = 12
    verts, faces = [], []
    for (x, y, z), radius in zip(nodes, radii):
        for i in range(segments):
            angle = i * math.tau / segments
            wobble = 1.0 + 0.035 * math.sin(angle * 3 + z)
            verts.append(
                (
                    x + math.cos(angle) * radius * wobble,
                    y + math.sin(angle) * radius * wobble,
                    z,
                )
            )
    for ring in range(len(nodes) - 1):
        for i in range(segments):
            a = ring * segments + i
            b = ring * segments + (i + 1) % segments
            c = (ring + 1) * segments + (i + 1) % segments
            d = (ring + 1) * segments + i
            faces.append((a, b, c, d))
    faces.extend(
        (
            tuple(reversed(range(segments))),
            tuple((len(nodes) - 1) * segments + i for i in range(segments)),
        )
    )
    return kit.obj("BodhiContinuousTrunk", verts, faces, material)


def _lantern_accent(material):
    """Fit the star to one sloping face of the octagonal paper shade."""
    verts = [(0, 0, 0)]
    for i in range(8):
        angle = i * math.tau / 8
        radius = 0.18 if i % 2 == 0 else 0.075
        z = math.sin(angle) * radius
        verts.append((math.cos(angle) * radius * 0.7, z * 0.08 / 0.67 * math.cos(math.pi / 8), z))
    faces = [(0, i + 1, (i + 1) % 8 + 1) for i in range(8)]
    return kit.obj("LanternCutPaperRosette", verts, faces, material)


def _paper_tail(material):
    """A narrow, slightly crooked ceremonial paper streamer."""
    verts = []
    for i in range(6):
        z = -i * 0.14
        x = math.sin(i * 1.7) * 0.025
        width = 0.035 * (1.0 - i * 0.08)
        verts.extend(((x - width, 0, z), (x + width, 0, z)))
    faces = []
    for i in range(5):
        a = i * 2
        faces.append((a, a + 1, a + 3, a + 2))
    return kit.obj("LanternPaperTail", verts, faces, material)


def _floating_lotus(name, material, rng, petals=28, collection="Beauty"):
    verts, faces = [], []
    for i in range(petals):
        ring = 0 if i < petals // 2 else 1
        angle = i * math.tau / (petals // 2) + ring * 0.21
        inner = 0.045 + ring * 0.035
        outer = 0.31 - ring * 0.09
        width = 0.075 - ring * 0.018
        z0 = 0.012 + ring * 0.03
        tangent = Vector((-math.sin(angle), math.cos(angle), 0))
        radial = Vector((math.cos(angle), math.sin(angle), 0))
        base = len(verts)
        verts.extend(
            (
                radial * inner - tangent * width,
                radial * outer - tangent * width * 0.2 + Vector((0, 0, z0 + 0.07)),
                radial * (outer + rng.uniform(0.03, 0.08)) + Vector((0, 0, z0 + 0.12)),
                radial * inner + tangent * width,
            )
        )
        faces.extend(((base, base + 1, base + 2), (base, base + 2, base + 3)))
    return kit.obj(name, verts, faces, material, collection=collection)


def _soft_lantern_emission(material, strength):
    """Bright near the inner flame, softly dimmed toward paper edges and corners."""
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    texcoord = nodes.new("ShaderNodeTexCoord")
    distance = nodes.new("ShaderNodeVectorMath")
    distance.operation = "DISTANCE"
    # Object space preserves the shade's tall proportions on every linked copy.
    distance.inputs[1].default_value = (0, 0, -0.015)
    remap = nodes.new("ShaderNodeMapRange")
    remap.interpolation_type = "SMOOTHERSTEP"
    remap.clamp = True
    remap.inputs["From Min"].default_value = 0.32
    remap.inputs["From Max"].default_value = 0.575
    remap.inputs["To Min"].default_value = 1.0
    remap.inputs["To Max"].default_value = 0.12
    multiply = nodes.new("ShaderNodeMath")
    multiply.operation = "MULTIPLY"
    multiply.inputs[1].default_value = strength
    links.new(texcoord.outputs["Object"], distance.inputs[0])
    links.new(distance.outputs["Value"], remap.inputs["Value"])
    links.new(remap.outputs["Result"], multiply.inputs[0])
    links.new(multiply.outputs["Value"], principled.inputs["Emission Strength"])


def _delete_prototypes(*objects):
    """Remove off-stage source objects while preserving meshes used by linked copies."""
    for obj in objects:
        if obj and obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)


def build(site):
    rng = random.Random(9047)
    scene = "Scene"
    beauty = "Beauty"
    kit.coll(beauty)

    water = kit.mat("WATER_phan_tao_pond", "#194f57", rough=0.035)
    water_principled = next(node for node in water.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    water_principled.inputs["Roughness"].default_value = 0.035
    if "Coat Weight" in water_principled.inputs:
        water_principled.inputs["Coat Weight"].default_value = 0.24
        water_principled.inputs["Coat Roughness"].default_value = 0.018
    if "Specular IOR Level" in water_principled.inputs:
        water_principled.inputs["Specular IOR Level"].default_value = 0.62
    for node in water.node_tree.nodes:
        if node.type == "BUMP":
            node.inputs["Strength"].default_value = min(node.inputs["Strength"].default_value, 0.09)
            node.inputs["Distance"].default_value = min(node.inputs["Distance"].default_value, 0.018)
    stone = kit.mat("M_pond_laterite", "#856955", rough=0.88, detail="stone")
    soil = kit.mat("M_pond_island_soil", "#684e36", rough=0.96, detail="soil")
    submerged_moss = kit.mat("M_pond_submerged_moss", "#273e2c", rough=0.9, detail="soil")
    bark = kit.mat("M_bodhi_bark", "#55402f", rough=0.93, detail="wood")
    bark_light = kit.mat("M_bodhi_old_bark", "#765c43", rough=0.91, detail="wood")
    leaf = kit.mat("LEAF_bodhi", "#284f31", rough=0.82, detail="leaf")
    leaf_light = kit.mat("LEAF_bodhi_tips", "#53733a", rough=0.8, detail="leaf")
    clay = kit.mat("M_phang_prateep_clay", "#9a5235", rough=0.92, detail="stone")
    gold = kit.mat("GOLD_lantern_ribs", "#d89c2f", rough=0.3)
    cutpaper = kit.mat("GLOW_lantern_cutpaper", "#fff0ba", rough=0.28, glow=8.5)
    lantern_strip = kit.mat("CLOTH_lantern_ivory_strips", "#f3d7a0", rough=0.58, detail="cloth")
    flame_mat = kit.mat("GLOW_phang_prateep", "#f47a32", rough=0.25, glow=4.2)
    lantern_mats = [
        kit.mat("GLOW_pond_lantern_amber", "#d96f32", glow=2.7),
        kit.mat("GLOW_pond_lantern_red", "#b63f32", glow=2.3),
        kit.mat("GLOW_pond_lantern_gold", "#d99c46", glow=2.5),
    ]
    for material, strength in zip(lantern_mats, (3.25, 2.8, 3.0)):
        _soft_lantern_emission(material, strength)
    lily = kit.mat("LEAF_pond_lily", "#3e704c", rough=0.73, detail="leaf")
    flower = kit.mat("CLOTH_lotus_pale", "#efb7b2", rough=0.8, detail="cloth")

    # The northeast bite leaves a respectful clearing around the real gold chedi.
    pond_outline = [
        (78.0, 63.0, 0.10),
        (109.0, 63.0, 0.10),
        (109.0, 77.8, 0.10),
        (107.4, 79.2, 0.10),
        (105.2, 79.7, 0.10),
        (103.3, 79.2, 0.10),
        (101.4, 78.1, 0.10),
        (99.1, 78.0, 0.10),
        (97.0, 79.0, 0.10),
        (95.8, 81.8, 0.10),
        (78.0, 81.8, 0.10),
    ]
    kit.obj(
        "PhanTaoReflectingPond",
        pond_outline,
        [tuple(range(len(pond_outline)))],
        water,
        collection=scene,
    )

    # Old irregular stone coping, deliberately varied so the water does not feel tiled.
    edge_proto = kit.box(
        "PondEdgeStone",
        (0.65, 0.41, 0.295),
        (0, 0, -20),
        stone,
        collection=scene,
    )
    edge_proto.hide_render = True
    segments = list(zip(pond_outline, pond_outline[1:] + pond_outline[:1]))
    for a, b in segments:
        av, bv = Vector(a), Vector(b)
        length = (bv - av).length
        n = max(1, int(length / 0.58))
        angle = math.atan2(bv.y - av.y, bv.x - av.x)
        for j in range(n):
            p = av.lerp(bv, (j + 0.5) / n)
            c = _linked(
                edge_proto,
                (p.x, p.y, 0.115 + rng.uniform(-0.008, 0.008)),
                scale=(
                    rng.uniform(0.97, 1.06),
                    rng.uniform(0.88, 1.12),
                    rng.uniform(0.92, 1.08),
                ),
                rot=angle,
                collection=scene,
            )
            c.hide_render = False

    # Low island and venerable Bodhi tree. The root flare keeps the trunk visually weighted.
    kit.lathe(
        "PondIsland",
        [(5.5, 0.0), (5.5, 0.1), (5.0, 0.18), (4.2, 0.43), (3.35, 0.58), (2.7, 0.66)],
        soil,
        loc=(92.0, 72.8, 0),
        seg=48,
        smooth=True,
    )
    kit.lathe(
        "PondIslandSubmergedSkirt",
        [(5.62, -0.16), (5.62, 0.10), (5.46, 0.18), (5.18, 0.16), (5.18, -0.16)],
        submerged_moss,
        loc=(92.0, 72.8, 0),
        seg=48,
        smooth=True,
    )
    root_proto = kit.lathe("BodhiRoot", [(0.9, -0.5), (0.62, 0.5)], bark_light, loc=(0, 0, -20), seg=9)
    root_proto.hide_render = True
    for i in range(11):
        angle = i * math.tau / 11 + rng.uniform(-0.14, 0.14)
        start = (92 + math.cos(angle) * 0.3, 72.8 + math.sin(angle) * 0.3, 0.55)
        end = (
            92 + math.cos(angle) * rng.uniform(2.3, 3.6),
            72.8 + math.sin(angle) * rng.uniform(2.3, 3.6),
            0.38,
        )
        root = _linked_between(root_proto, "BodhiRootFlare", start, end, rng.uniform(0.18, 0.34), scene)
        root.hide_render = False
        # Narrow fingers continue beyond the heavy root flare into the island soil.
        for side in (-1, 1):
            finger_angle = angle + side * rng.uniform(0.12, 0.28)
            finger_end = (
                end[0] + math.cos(finger_angle) * rng.uniform(0.8, 1.55),
                end[1] + math.sin(finger_angle) * rng.uniform(0.8, 1.55),
                0.34,
            )
            finger = _linked_between(
                root_proto,
                "BodhiRootFinger",
                end,
                finger_end,
                rng.uniform(0.055, 0.1),
                scene,
            )
            finger.hide_render = False

    branch_proto = kit.lathe("BodhiBranch", [(1, -0.5), (1, 0.5)], bark, loc=(0, 0, -20), seg=9)
    branch_proto.hide_render = True
    trunk_nodes = [
        (92.0, 72.8, 0.55),
        (91.8, 72.9, 2.8),
        (92.2, 72.7, 5.4),
        (91.9, 72.9, 8.3),
        (92.4, 72.8, 11.0),
    ]
    _continuous_trunk(trunk_nodes, (1.08, 1.0, 0.83, 0.64, 0.46), bark)

    crowns = []
    branch_tips = []
    for level, z in enumerate((5.2, 7.4, 9.4, 10.8)):
        count = 7 if level < 3 else 5
        for i in range(count):
            angle = i * math.tau / count + level * 0.52 + rng.uniform(-0.2, 0.2)
            start = (
                92.0 + rng.uniform(-0.25, 0.25),
                72.8 + rng.uniform(-0.25, 0.25),
                z - 1.2,
            )
            reach = rng.uniform(4.2, 7.1) * (1.0 - level * 0.06)
            end = (
                92 + math.cos(angle) * reach,
                72.8 + math.sin(angle) * reach,
                z + rng.uniform(-0.15, 1.45),
            )
            obj = _linked_between(branch_proto, "BodhiBranch", start, end, rng.uniform(0.15, 0.29), scene)
            obj.hide_render = False
            branch_tips.append(end)
            crowns.append((end[0], end[1], end[2] + 0.5))
            # Secondary boughs create the botanical, umbrella-shaped silhouette.
            for side in (-1, 1):
                mid = Vector(start).lerp(Vector(end), 0.58)
                aa = angle + side * rng.uniform(0.35, 0.72)
                tip = (
                    mid.x + math.cos(aa) * rng.uniform(2.0, 3.5),
                    mid.y + math.sin(aa) * rng.uniform(2.0, 3.5),
                    mid.z + rng.uniform(0.2, 1.3),
                )
                twig = _linked_between(branch_proto, "BodhiBough", mid, tip, rng.uniform(0.07, 0.12), scene)
                twig.hide_render = False
                branch_tips.append(tip)
                crowns.append((tip[0], tip[1], tip[2] + 0.35))
                # Fine forked tips read through gaps after the render spheres are hidden.
                for fork in (-1, 1):
                    fork_angle = aa + fork * rng.uniform(0.28, 0.62)
                    fork_end = (
                        tip[0] + math.cos(fork_angle) * rng.uniform(0.9, 1.8),
                        tip[1] + math.sin(fork_angle) * rng.uniform(0.9, 1.8),
                        tip[2] + rng.uniform(-0.15, 0.65),
                    )
                    fine = _linked_between(
                        branch_proto,
                        "BodhiFineBranch",
                        tip,
                        fork_end,
                        rng.uniform(0.025, 0.055),
                        scene,
                    )
                    fine.hide_render = False
                    branch_tips.append(fork_end)
                    crowns.append((fork_end[0], fork_end[1], fork_end[2] + 0.22))

    leaf_proto = _icosphere("BodhiLeafMass", leaf, subdivisions=2, collection=scene)
    leaf_proto.location.z = -20
    leaf_proto.hide_render = True
    light_leaf_proto = _icosphere("BodhiSunlitLeafMass", leaf_light, subdivisions=1, collection=scene)
    light_leaf_proto.location.z = -20
    light_leaf_proto.hide_render = True
    spray_proto = _leaf_spray("BodhiLeafSpray", leaf, rng, leaves=38, collection=beauty)
    spray_proto.hide_render = True
    spray_tip_proto = _leaf_spray("BodhiLeafTipSpray", leaf_light, rng, leaves=22, collection=beauty)
    spray_tip_proto.hide_render = True
    for i, p in enumerate(crowns):
        obj = _linked(
            leaf_proto,
            p,
            scale=(rng.uniform(2.2, 3.4), rng.uniform(1.7, 2.7), rng.uniform(1.1, 1.9)),
            rot=rng.random() * math.tau,
            collection=scene,
        )
        # Compact game canopy remains exportable; postcard foliage uses leaf sprays.
        obj.hide_render = True
        spray = _linked(
            spray_proto,
            p,
            scale=(
                rng.uniform(0.9, 1.3),
                rng.uniform(0.8, 1.2),
                rng.uniform(0.75, 1.05),
            ),
            rot=rng.random() * math.tau,
            collection=beauty,
        )
        spray.hide_render = False
        if i % 3 == 0:
            tip = (
                p[0] + rng.uniform(-1.1, 1.1),
                p[1] + rng.uniform(-1.1, 1.1),
                p[2] + 0.6,
            )
            hi = _linked(
                light_leaf_proto,
                tip,
                scale=(
                    rng.uniform(0.7, 1.2),
                    rng.uniform(0.6, 1.0),
                    rng.uniform(0.45, 0.8),
                ),
                rot=rng.random() * math.tau,
                collection=scene,
            )
            hi.hide_render = True
            tip_spray = _linked(
                spray_tip_proto,
                tip,
                scale=(
                    rng.uniform(0.55, 0.9),
                    rng.uniform(0.5, 0.85),
                    rng.uniform(0.45, 0.7),
                ),
                rot=rng.random() * math.tau,
                collection=beauty,
            )
            tip_spray.hide_render = False

    # Hanging Lanna lanterns use one shared mesh per coloured paper material.
    lantern_protos = []
    for mi, material in enumerate(lantern_mats):
        proto = kit.lathe(
            f"PondLantern{mi}",
            [(0.0, -0.58), (0.30, -0.42), (0.38, 0.25), (0.26, 0.48), (0, 0.63)],
            material,
            loc=(0, 0, -20),
            seg=8,
            smooth=False,
        )
        proto.hide_render = True
        lantern_protos.append(proto)
    cord_proto = kit.lathe("LanternCord", [(0.012, -0.5), (0.012, 0.5)], gold, loc=(0, 0, -20), seg=5)
    cord_proto.hide_render = True
    strip_proto = kit.box(
        "LanternIvoryStrip",
        (0.035, 0.045, 0.92),
        (0, 0, -20),
        lantern_strip,
        collection=scene,
    )
    strip_proto.hide_render = True
    tassel_proto = kit.lathe(
        "LanternGoldTassel",
        [(0.045, 0), (0.065, -0.16), (0.09, -0.28), (0, -0.44)],
        gold,
        loc=(0, 0, -20),
        seg=7,
    )
    tassel_proto.hide_render = True
    accent_proto = _lantern_accent(cutpaper)
    accent_proto.location.z = -20
    accent_proto.hide_render = True
    tail_proto = _paper_tail(lantern_strip)
    tail_proto.location.z = -20
    tail_proto.hide_render = True
    for i, tip in enumerate(branch_tips):
        if i % 4:
            continue
        drop = rng.uniform(0.8, 2.8)
        end = (tip[0], tip[1], max(2.2, tip[2] - drop))
        cord = _linked_between(cord_proto, "LanternCord", tip, end, 0.9, scene)
        cord.hide_render = False
        lantern_scale = rng.uniform(0.68, 1.0)
        lantern_center = (
            end[0],
            end[1],
            end[2] - 0.63 * lantern_scale + 0.055,
        )
        turn = rng.uniform(-0.14, 0.14)
        lantern = _linked(
            lantern_protos[i % len(lantern_protos)],
            lantern_center,
            scale=lantern_scale,
            rot=turn - math.pi / 8,
            collection=scene,
        )
        lantern.hide_render = False
        # Four pale ribs and a gold tassel give the small silhouette a Lanna cadence.
        for rib in range(4):
            face_angle = turn + rib * math.pi / 2
            rib_angle = face_angle + math.pi / 8
            rib_obj = _linked(
                strip_proto,
                (
                    lantern_center[0] + math.cos(rib_angle) * 0.355 * lantern_scale,
                    lantern_center[1] + math.sin(rib_angle) * 0.355 * lantern_scale,
                    lantern_center[2] - 0.01,
                ),
                scale=(
                    lantern_scale,
                    lantern_scale,
                    lantern_scale * rng.uniform(0.9, 1.08),
                ),
                rot=rib_angle,
                collection=scene,
            )
            rib_obj.hide_render = False
            accent = _linked(
                accent_proto,
                (
                    lantern_center[0] + math.cos(face_angle) * 0.33 * lantern_scale,
                    lantern_center[1] + math.sin(face_angle) * 0.33 * lantern_scale,
                    lantern_center[2] + 0.03 * lantern_scale,
                ),
                scale=lantern_scale,
                rot=face_angle - math.pi / 2,
                collection=scene,
            )
            accent.hide_render = False
            tail_angle = rib_angle + math.pi / 4
            tail = _linked(
                tail_proto,
                (
                    lantern_center[0] + math.cos(tail_angle) * 0.16 * lantern_scale,
                    lantern_center[1] + math.sin(tail_angle) * 0.16 * lantern_scale,
                    lantern_center[2] - 0.58 * lantern_scale,
                ),
                scale=(lantern_scale, lantern_scale, lantern_scale * 1.15),
                rot=tail_angle - math.pi / 2,
                collection=scene,
            )
            tail.hide_render = False
        tassel = _linked(
            tassel_proto,
            (
                lantern_center[0],
                lantern_center[1],
                lantern_center[2] - 0.57 * lantern_scale,
            ),
            scale=lantern_scale * rng.uniform(0.85, 1.15),
            rot=rng.random() * math.tau,
            collection=scene,
        )
        tassel.hide_render = False

    # Hundreds of phang prateep clay oil lamps: a bright path, then a reflected halo.
    pot = kit.lathe(
        "PhangPrateep",
        [(0.16, 0), (0.19, 0.05), (0.16, 0.14), (0.10, 0.18)],
        clay,
        loc=(0, 0, -20),
        seg=8,
    )
    pot.hide_render = True
    flame = kit.lathe(
        "PrateepFlame",
        [(0, -0.08), (0.036, -0.025), (0.026, 0.09), (0.012, 0.17), (0, 0.25)],
        flame_mat,
        loc=(0, 0, -20),
        seg=5,
    )
    flame.hide_render = True
    lamp_points = []
    for a, b in segments:
        # Coping tops vary around 0.26 m; nest the foot of each bowl into its stone.
        lamp_points.extend((p.x, p.y, 0.224) for p in _line_points(a, b, 0.48)[:-1])
    # Three close concentric arcs on the island make the signature sea of flame.
    for radius, support_z, count, offset in (
        (3.15, 0.59, 48, 0.0),
        (3.75, 0.483, 58, 0.12),
        (4.45, 0.33, 68, 0.04),
    ):
        for i in range(count):
            angle = i * math.tau / count + offset
            lamp_points.append(
                (
                    92 + math.cos(angle) * radius,
                    72.8 + math.sin(angle) * radius,
                    support_z,
                )
            )
    _lamp_ring(pot, flame, lamp_points, collection=scene)

    # Lily pads and a handful of pale flowers make the surface legible in dusk shots.
    pad = kit.lathe("LilyPad", [(0, 0), (0.42, 0.015), (0.45, 0.025)], lily, loc=(0, 0, -20), seg=14)
    pad.hide_render = True
    lotus = kit.lathe(
        "LotusFlower",
        [(0, 0), (0.15, 0.02), (0.25, 0.11), (0.09, 0.23), (0, 0.28)],
        flower,
        loc=(0, 0, -20),
        seg=10,
    )
    lotus.hide_render = True
    beauty_lotus_proto = _floating_lotus("FloatingLotusBeauty", flower, rng, petals=28, collection=beauty)
    beauty_lotus_proto.hide_render = True
    for i in range(24):
        x, y = rng.uniform(79.5, 107.5), rng.uniform(64.3, 80.7)
        if (x - 92) ** 2 + (y - 72.8) ** 2 < 29 or (x > 96 and y > 77.7):
            continue
        p = _linked(
            pad,
            (x, y, 0.108),
            scale=rng.uniform(0.65, 1.25),
            rot=rng.random() * math.tau,
            collection=scene,
        )
        p.hide_render = False
        if i % 4 == 0:
            f = _linked(
                lotus,
                (x + 0.15, y - 0.07, 0.112),
                scale=rng.uniform(0.65, 0.9),
                rot=rng.random() * math.tau,
                collection=scene,
            )
            f.hide_render = True
            bloom = _linked(
                beauty_lotus_proto,
                (x + 0.15, y - 0.07, 0.115),
                scale=rng.uniform(0.8, 1.15),
                rot=rng.random() * math.tau,
                collection=beauty,
            )
            bloom.hide_render = False

    # Three subtle local lights produce the reflections without flattening the night.
    for i, (loc, energy, size) in enumerate(
        (
            ((86.0, 68.5, 2.2), 650, 3.0),
            ((98.0, 69.0, 2.0), 720, 3.2),
            ((92.0, 76.5, 2.4), 800, 3.5),
        ),
        1,
    ):
        data = bpy.data.lights.new(f"PondGlow{i}", "POINT")
        data.energy = energy
        data.color = (1.0, 0.40, 0.11)
        data.shadow_soft_size = min(size, 0.72)
        obj = bpy.data.objects.new(f"PondGlow{i}", data)
        obj.location = loc
        if hasattr(obj, "visible_glossy"):
            obj.visible_glossy = False
        if hasattr(obj, "visible_transmission"):
            obj.visible_transmission = False
        kit.coll(beauty).objects.link(obj)

    # Keep the kitten off the water while leaving every bank and viewing path open.
    for start, end in segments:
        a, b = Vector(start), Vector(end)
        axis = b - a
        middle = a.lerp(b, 0.5)
        kit.collide(
            "WALL",
            (axis.length + 0.1, 0.38, 2.1),
            (middle.x, middle.y, 1.05),
            rot=(0, 0, math.atan2(axis.y, axis.x)),
        )

    kit.mark("LAMP_pond1", (86.0, 68.5, 0.35), color="#ff9a46", reach=12.0)
    kit.mark("LAMP_pond2", (98.0, 69.0, 0.35), color="#ffb057", reach=13.0)
    kit.mark("LAMP_pond3", (92.0, 76.5, 0.35), color="#ffc46c", reach=14.0)
    kit.mark("FX_pond_fireflies", (92.0, 72.8, 4.0), kind="fireflies")
    kit.mark("FX_pond_incense", (96.2, 80.3, 0.45), kind="incense")

    _delete_prototypes(
        edge_proto,
        root_proto,
        branch_proto,
        leaf_proto,
        light_leaf_proto,
        spray_proto,
        spray_tip_proto,
        *lantern_protos,
        cord_proto,
        strip_proto,
        tassel_proto,
        accent_proto,
        tail_proto,
        pot,
        flame,
        pad,
        lotus,
        beauty_lotus_proto,
    )

    return {
        "lantern_5": (83.0, 59.5, 0.6),
        "lantern_5_aim": (92.0, 72.8, 4.3),
        "night_camera": (72.0, 55.0, 4.1),
        "night_aim": (92.3, 73.2, 4.2),
        "night_lens": 38,
        "footprint": (77.8, 62.8, 109.2, 82.1),
    }
