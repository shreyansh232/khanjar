"""What Blender does for the tailor: subdividing, thinning and letting cloth fall."""

import bpy
import numpy as np


def empty_scene():
    """Blender remembers settings between figures; each starts from nothing."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def to_bpy(v, f, name="m"):
    m = bpy.data.meshes.new(name)
    m.from_pydata([(x, -z, y) for x, y, z in np.asarray(v).tolist()], [], f)
    m.update()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def from_bpy(o):
    dg = bpy.context.evaluated_depsgraph_get()
    m = o.evaluated_get(dg).to_mesh()
    v = np.empty(len(m.vertices) * 3)
    m.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    f = [list(p.vertices) for p in m.polygons]
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f


def subdivide(v, f, levels=1):
    o = to_bpy(v, f)
    s = o.modifiers.new("s", "SUBSURF")
    s.levels = levels
    s.render_levels = levels
    r = from_bpy(o)
    bpy.data.objects.remove(o)
    return r


def decimate(v, f, ratio):
    o = to_bpy(v, f)
    s = o.modifiers.new("d", "DECIMATE")
    s.ratio = ratio
    r = from_bpy(o)
    bpy.data.objects.remove(o)
    return r


def drape(
    v,
    f,
    bodies,
    pin,
    frames=35,
    mass=0.25,
    bend=0.6,
    tension=18,
    shrink=0.0,
    friction=8,
    gap=0.004,
    gravity=1.0,
    goal=1.0,
    air=1.0,
):
    """Lets a garment fall over `bodies` [(v,f)..] under gravity. pin: 0..1 per vertex. shrink<0 leaves spare cloth to fold."""
    sc = bpy.context.scene
    sc.frame_set(1)
    sc.gravity = (0, 0, -9.81 * gravity)
    cols = []
    for bv, bf in bodies:
        b = to_bpy(bv, bf, "col")
        b.modifiers.new("c", "COLLISION")
        b.collision.thickness_outer = gap
        b.collision.cloth_friction = friction
        b.collision.damping = 0.6
        cols.append(b)
    o = to_bpy(v, f, "cloth")
    g = o.vertex_groups.new(name="pin")
    for i, w in enumerate(pin):
        if w > 0:
            g.add([i], float(w), "REPLACE")
    c = o.modifiers.new("cloth", "CLOTH")
    s = c.settings
    s.quality = 5
    s.mass = mass
    s.tension_stiffness = tension
    s.compression_stiffness = tension * 0.7
    s.shear_stiffness = tension * 0.35
    s.bending_stiffness = bend
    s.tension_damping = 8
    s.compression_damping = 8
    s.air_damping = air
    s.vertex_group_mass = "pin"
    s.pin_stiffness = goal
    s.shrink_min = shrink
    c.collision_settings.collision_quality = 3
    c.collision_settings.distance_min = gap
    c.collision_settings.use_self_collision = False
    c.point_cache.frame_start = 1
    c.point_cache.frame_end = frames + 1
    for k in range(1, frames + 1):
        sc.frame_set(k)
    r = from_bpy(o)[0]
    for x in cols + [o]:
        bpy.data.objects.remove(x)
    return r
