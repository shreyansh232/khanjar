"""Fewer triangles: for a person near the camera, and for the stand-in seen from afar."""

import bpy
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from cloth import decimate, from_bpy, to_bpy
from mesh import Part, compact, normals, tris


def same_sheet(v, n, to, faces, among=16):
    """For each point of the thinned mesh (`to`, `faces`) the nearest one of the full mesh that faces the same way.

    Where two folds touch, the nearest of all may lie in the other fold. That one hangs from another bone, and the skirt
    tears into shards as soon as the two bones part.
    """
    near = cKDTree(v).query(to, k=min(among, len(v)))[1]
    alike = np.einsum("pkc,pc->pk", n[near], normals(to, faces)) > 0.2
    return near[np.arange(len(to)), np.argmax(alike, 1)]  # the nearest of all where none faces the same way


def split_flat(p):
    """Hard-edged pieces keep their own corners."""
    v = []
    f = []
    ids = []
    for q in p.f:
        f.append(list(range(len(v), len(v) + len(q))))
        ids += q
        v += [p.v[i] for i in q]
    p.v = np.array(v)
    p.f = f
    p.W = p.W[ids]
    p.shade = p.shade[ids]
    for k in ("slots",):
        if hasattr(p, k):
            setattr(p, k, getattr(p, k)[ids])
    if p.uv is not None:
        p.uv = p.uv[ids]


def tuck(under, skirt, by=0.012):
    """Draws trousers in where a skirt covers them, so no pleat ever shows the leg."""
    low = skirt.v[:, 1].min() + 0.06
    k = np.clip((under.v[:, 1] - low) / 0.08, 0, 1)
    under.v = under.v - normals(under.v, under.f) * (by * k)[:, None]


def thin(p, ratio):
    """Fewer faces where nobody looks closely (under a shawl, inside a skirt), same weights and dye."""
    v, f = decimate(p.v, p.f, ratio)
    i = same_sheet(p.v, normals(p.v, p.f), v, f)
    q = Part(p.name, p.slot, v, f, p.W[i], p.rough, p.metal, p.weave, p.shade[i], p.smooth)
    q.extra = p.extra
    if hasattr(p, "slots"):
        q.slots = np.asarray(p.slots)[i]
    return q


def single(p):
    """The piece cut into one part for each of its dyes, so that thinning it cannot smear a gold hem up the skirt."""
    if not hasattr(p, "slots"):
        return [p]
    dyes = np.asarray(p.slots)
    out = []
    for c in dict.fromkeys(dyes[[q[0] for q in p.f]].tolist()):
        v, f, ids = compact(p.v, [q for q in p.f if dyes[q[0]] == c])
        q = Part(
            p.name,
            c,
            v,
            f,
            p.W[ids],
            p.rough,
            p.metal,
            p.weave,
            p.shade[ids],
            p.smooth,
            None if p.uv is None else p.uv[ids],
        )
        q.n = p.n[ids]
        q.ao = p.ao[ids]
        for k in ("cut", "gloss"):
            if hasattr(p, k):
                setattr(q, k, getattr(p, k)[ids] if np.ndim(getattr(p, k)) else getattr(p, k))
        out.append(q)
    return out


def studs(p, size):
    """Many small separate pieces (stitches, rivets): thinned they would vanish, not simplify."""
    e = np.array([(q[i], q[i - 1]) for q in p.f for i in range(len(q))])
    n = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(p.v),) * 2))[0]
    return n > 20 and size / n < 40


def slim(p, ratio):
    """A part with a share of its faces. Its folds stay as normals, taken from the full one."""
    size = len(tris(p.f))
    if ratio >= 1 or size < 150 or p.name in ("eyes", "lash", "brow", "beads") or studs(p, size):
        return p
    ratio = max(ratio, min(1, 120 / size))
    if p.uv is not None:
        q = thin_uv(p, ratio)
    else:
        o = to_bpy(p.v, p.f)
        m = o.modifiers.new("w", "WELD")
        m.merge_threshold = 0.0003
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio = ratio
        v, f = from_bpy(o)
        bpy.data.objects.remove(o)
        q = Part(p.name, p.slot, v, f, None, p.rough, p.metal, p.weave)
    i = same_sheet(p.v, p.n, q.v, q.f)
    q.W = p.W[i]
    q.shade = p.shade[i]
    q.n = p.n[i]
    q.ao = p.ao[i]
    for k in ("cut", "gloss"):
        if hasattr(p, k):
            setattr(q, k, getattr(p, k)[i] if np.ndim(getattr(p, k)) else getattr(p, k))
    return q


def thin_uv(p, ratio):
    """Fewer faces, seams and picture coordinates kept."""
    o = to_bpy(p.v, p.f)
    l = o.data.uv_layers.new(name="u")
    l.data.foreach_set("uv", p.uv[[i for q in p.f for i in q]].ravel())
    s = o.modifiers.new("d", "DECIMATE")
    s.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    m = o.evaluated_get(dg).to_mesh()
    V = np.empty(len(m.vertices) * 3)
    m.vertices.foreach_get("co", V)
    V = V.reshape(-1, 3)
    V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
    u = np.empty(len(m.loops) * 2)
    m.uv_layers["u"].data.foreach_get("uv", u)
    u = u.reshape(-1, 2)
    key = {}
    v = []
    uv = []
    f = []
    for q in m.polygons:
        r = []
        for li in q.loop_indices:
            i = m.loops[li].vertex_index
            k = (i, round(u[li][0], 4), round(u[li][1], 4))
            if k not in key:
                key[k] = len(v)
                v.append(V[i])
                uv.append(u[li])
            r.append(key[k])
        f.append(r)
    bpy.data.objects.remove(o)
    v = np.array(v)
    i = cKDTree(p.v).query(v)[1]
    q = Part(p.name, p.slot, v, f, p.W[i], p.rough, p.metal, p.weave, p.shade[i], uv=np.array(uv))
    q.n = p.n[i]
    return q


def beard_far(parts):
    b = [p for p in parts if p.name == "beard"]
    return b[len(b) // 2] if b else None


def lighter(p, ratio):
    """A coarser copy for the distance, carrying the original's weights and look."""
    f = p.f
    if p.name == "beard":
        ok = p.cut < 0.55
        f = [q for q in p.f if ok[q].all()]
        if len(f) < 6:
            return None
    v0, f0, ids = compact(p.v, f)
    if len(f0) < 12:
        return None
    o = to_bpy(v0, f0)
    s = o.modifiers.new("w", "WELD")
    s.merge_threshold = 0.0004
    s = o.modifiers.new("d", "DECIMATE")
    s.ratio = max(ratio, min(1, 30 / len(f0)))
    v, f = from_bpy(o)
    bpy.data.objects.remove(o)
    if len(f) < 4:
        return None
    i = ids[same_sheet(v0, normals(v0, f0), v, f)]
    q = Part(p.name, p.slot, v, f, p.W[i], p.rough, p.metal, p.weave, p.shade[i])
    q.n = normals(v, f)
    q.ao = p.ao[i]
    return q
