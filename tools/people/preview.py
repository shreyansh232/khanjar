"""A quick Cycles picture of a figure, to look at before it goes into the game."""

import bpy
import math
import numpy as np

from paths import shipped


def mesh(name, v, f, uv=None, ftuv=None, smooth=True):
    """Y-up arrays -> Blender object (Z up)."""
    m = bpy.data.meshes.new(name)
    m.from_pydata([(x, -z, y) for x, y, z in np.asarray(v).tolist()], [], [list(map(int, q)) for q in f])
    if uv is not None:
        l = m.uv_layers.new(name="UVMap")
        fl = [i for q in (ftuv if ftuv is not None else f) for i in q]
        l.data.foreach_set("uv", np.asarray(uv)[fl].ravel())
    if smooth:
        m.polygons.foreach_set("use_smooth", [True] * len(m.polygons))
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def render(path, cams, size=(520, 900), samples=24, lens=50):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.transparent_max_bounces = 64
    s.cycles.use_denoising = True
    s.cycles.device = "CPU"
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.62, 0.75, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    l = bpy.data.lights.new("sun", "SUN")
    l.energy = 4
    l.angle = 0.05
    l.color = (1, 0.86, 0.7)
    lo = bpy.data.objects.new("sun", l)
    lo.rotation_euler = (math.radians(50), 0, math.radians(35))
    s.collection.objects.link(lo)
    from PIL import Image

    ims = []
    for i, (eye, at) in enumerate(cams):
        c = bpy.data.cameras.new("c")
        c.lens = lens
        co = bpy.data.objects.new("c", c)
        s.collection.objects.link(co)
        import mathutils

        e = mathutils.Vector((eye[0], -eye[2], eye[1]))
        a = mathutils.Vector((at[0], -at[2], at[1]))
        co.location = e
        co.rotation_euler = (a - e).to_track_quat("-Z", "Y").to_euler()
        s.camera = co
        s.render.filepath = path + f".{i}.png"
        bpy.ops.render.render(write_still=True)
        ims.append(Image.open(s.render.filepath).convert("RGB"))
    W = sum(i.width for i in ims)
    S = Image.new("RGB", (W, ims[0].height))
    x = 0
    for i in ims:
        S.paste(i, (x, 0))
        x += i.width
    S.save(path)


PAL = dict(
    skin=(0.42, 0.25, 0.16),
    main=(0.030, 0.045, 0.115),
    second=(0.05, 0.07, 0.15),
    pale=(0.62, 0.57, 0.46),
    sash=(0.36, 0.055, 0.035),
    turban=(0.04, 0.055, 0.12),
    trim=(0.55, 0.36, 0.12),
    leather=(0.10, 0.05, 0.026),
    strap=(0.045, 0.025, 0.015),
    sole=(0.07, 0.045, 0.03),
    steel=(0.5, 0.5, 0.5),
    mail=(0.25, 0.25, 0.26),
    gold=(0.75, 0.5, 0.2),
    hair=(0.012, 0.009, 0.007),
    fur=(0.3, 0.2, 0.12),
    wood=(0.2, 0.1, 0.05),
    red=(0.3, 0.03, 0.02),
    dark=(0.02, 0.018, 0.018),
    white=(0.75, 0.72, 0.65),
    legs=(0.62, 0.56, 0.44),
    jade=(0.36, 0.46, 0.33),
    lacquer=(0.30, 0.05, 0.02),
    green=(0.03, 0.09, 0.05),
)


def preview(path, parts, tex=None, cams=None, size=(600, 900), samples=14, pal=None, attr="rv"):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    P = {**PAL, **(pal or {})}
    ims = {}

    def material(slot, p):
        k = (slot, p.metal, p.rough)
        if k in ims:
            return ims[k]
        m = bpy.data.materials.new(slot)
        m.use_nodes = True
        nt = m.node_tree
        b = nt.nodes["Principled BSDF"]
        b.inputs["Roughness"].default_value = p.rough
        b.inputs["Metallic"].default_value = p.metal
        ca = nt.nodes.new("ShaderNodeVertexColor")
        ca.layer_name = "c"
        if slot in ("skin", "hair") and p.uv is not None:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(
                str(tex if slot == "skin" else shipped("characters/hair.webp")), check_existing=True
            )
            if slot == "skin":
                x = nt.nodes.new("ShaderNodeMix")
                x.data_type = "RGBA"
                x.blend_type = "MULTIPLY"
                x.inputs[0].default_value = 1
                nt.links.new(t.outputs["Color"], x.inputs[6])
                nt.links.new(ca.outputs["Color"], x.inputs[7])
                nt.links.new(x.outputs[2], b.inputs["Base Color"])
            else:
                nt.links.new(ca.outputs["Color"], b.inputs["Base Color"])
                c = nt.nodes.new("ShaderNodeMath")
                c.operation = "GREATER_THAN"
                nt.links.new(t.outputs["Alpha"], c.inputs[0])
                nt.links.new(ca.outputs["Alpha"], c.inputs[1])
                nt.links.new(c.outputs[0], b.inputs["Alpha"])
        else:
            nt.links.new(ca.outputs["Color"], b.inputs["Base Color"])
        ims[k] = m
        return m

    for p in parts:
        o = mesh(p.name, getattr(p, attr), p.f, p.uv, p.f if p.uv is not None else None, smooth=p.smooth)
        col = np.ones((len(p.v), 4))
        sl = p.slots if hasattr(p, "slots") else np.full(len(p.v), p.slot)
        base = np.array([[1, 1, 1] if x == "skin" and p.uv is not None else P[x] for x in sl])
        col[:, :3] = base * (p.shade * p.ao)[:, None]
        col[:, 3] = getattr(p, "cut", 1.0)
        a = o.data.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", col.ravel())
        o.data.materials.append(material(p.slot, p))
    render(
        path,
        cams
        or [((1.1, 1.35, 3.7), (0, 0.93, 0)), ((-0.9, 1.5, -3.7), (0, 0.93, 0)), ((0.42, 1.66, 1.05), (0, 1.57, 0))],
        size=size,
        samples=samples,
    )
