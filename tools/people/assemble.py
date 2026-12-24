"""Puts the parts of a person together: shades them, poses them, thins them, writes the GLB."""

import bpy  # noqa: F401 (mathutils comes with it)
import mathutils
import numpy as np
from mathutils.bvhtree import BVHTree

from gltf import BYTE, FLOAT, INDICES, UBYTE, Glb, indices, packed
from mesh import normals, tris
from rig import MHN, rest_pose, rest_rig
from thinning import beard_far, lighter, single, slim, split_flat

#: Kinds of material. The game dyes by these numbers: the order is that of SLOTS in src/characters/dye.ts.
SLOTS = [
    "skin",
    "main",
    "second",
    "pale",
    "sash",
    "turban",
    "trim",
    "leather",
    "strap",
    "sole",
    "steel",
    "mail",
    "gold",
    "hair",
    "fur",
    "wood",
    "red",
    "dark",
    "white",
    "legs",
    "jade",
    "lacquer",
    "green",
]


#: Muslin and silk: this much light comes through to where folds touch.
LIGHT_THROUGH = 0.36


def occlusion(parts, rays=40, reach=0.35):
    """Share of open sky at every vertex, measured on the dressed figure: under the skirt, behind the sash, inside the collar."""
    V = np.concatenate([p.v for p in parts])
    o = 0
    T = []
    for p in parts:
        T += [[i + o for i in q] for q in p.f]
        o += len(p.v)
    t = BVHTree.FromPolygons(V.tolist(), T)
    r = np.random.default_rng(0)
    d = r.normal(size=(rays * 2, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    d[:, 1] = d[:, 1] * 0.8 + 0.25
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    for p in parts:
        n = p.n
        a = np.ones(len(p.v))
        for i, (x, m) in enumerate(zip(p.v, n)):
            dd = d[d @ m > 0.12][:rays]
            o = mathutils.Vector((x + m * 0.006).tolist())
            h = 0.0
            for q in dd:
                hit = t.ray_cast(o, mathutils.Vector(q.tolist()), reach)[3]
                if hit is not None:
                    h += 1 - (hit / reach) * 0.6
            a[i] = 1 - h / max(1, len(dd))
        least = LIGHT_THROUGH if p.thin else 0.05
        p.ao = np.clip(least + (1 - least) * a * 1.12, 0, 1)


class Skeleton:
    """The game's bones on this body, with the cloth chains added, and the way from the A pose to its rest pose."""

    def __init__(s, F, chains):
        names, parents, turns, _, rotations = rest_rig()
        R, T, joints = rest_pose(F)
        links = [
            (f"{c.name}_{k}", c.parent if k == 0 else f"{c.name}_{k - 1}", at)
            for c in chains
            for k, at in enumerate(c.pts)
        ]
        s.bones = list(F.B.bones) + [name for name, _, _ in links]
        s.R, s.T = list(R), list(T)
        s.names, s.parents, s.rotations = list(names), list(parents), [list(r) for r in rotations]
        s.turns, s.at = [np.asarray(m) for m in turns], list(joints)
        for name, parent, at in links:
            s._link(name, parent, at)
        s.R, s.T = np.array(s.R), np.array(s.T)
        #: Our number of each bone the weights are given for.
        s.number = np.array([s.names.index({"Root": "root", "head": "Head"}.get(b, b)) for b in s.bones])

    def _link(s, name, parent, at):
        k = s.bones.index(parent if parent in s.bones else MHN(parent))
        s.R.append(s.R[k])
        s.T.append(s.T[k])
        above = s.names.index({"head": "Head"}.get(parent, parent))
        s.names.append(name)
        s.parents.append(above)
        s.at.append(s.R[k] @ at + s.T[k])
        s.turns.append(np.eye(3))
        q = mathutils.Matrix(s.turns[above].T.tolist()).to_quaternion()
        s.rotations.append([q.x, q.y, q.z, q.w])

    def place(s, p):
        """Sets a part's places and normals in the rest pose."""
        M = np.einsum("nb,bij->nij", p.W, s.R)
        p.rv = np.einsum("nij,nj->ni", M, p.v) + p.W @ s.T
        n = np.einsum("nij,nj->ni", M, p.n)
        p.rn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def write(s, glb):
        """Adds the bones as the file's first nodes; answers its skin."""
        inverse = []
        for i, name in enumerate(s.names):
            above = s.parents[i]
            turn = s.turns[above] if above >= 0 else np.eye(3)
            offset = turn.T @ (s.at[i] - (s.at[above] if above >= 0 else 0))
            node = dict(name=name, translation=[float(x) for x in offset], rotation=[float(x) for x in s.rotations[i]])
            children = [k for k, p in enumerate(s.parents) if p == i]
            if children:
                node["children"] = children
            glb.nodes.append(node)
            m = np.eye(4)
            m[:3, :3], m[:3, 3] = s.turns[i], s.at[i]
            inverse.append(np.linalg.inv(m).T)
        matrices = glb.put(np.array(inverse, np.float32).reshape(-1, 16), FLOAT, "MAT4", None)
        return dict(joints=list(range(len(s.names))), inverseBindMatrices=matrices, skeleton=s.parents.index(-1))


def assemble(path, F, parts, chains=(), lod=0.16, budget=None):
    """
    parts: everything the person is made of, in the A pose, weights over Makehuman's bones (and chain bones where set).
    lod: share of the faces the stand-in keeps. budget: most triangles near the camera, by group.
    """
    bones = Skeleton(F, chains)
    for p in parts:
        if getattr(p, "n", None) is None or len(p.n) != len(p.v):
            if not p.smooth:
                split_flat(p)
            p.n = normals(p.v, p.f)
        if p.W.shape[1] < len(bones.bones):
            p.W = np.pad(p.W, ((0, 0), (0, len(bones.bones) - p.W.shape[1])))
    occlusion([p for p in parts if p.name not in ("beard", "lash", "brow")])
    for p in parts:
        if not hasattr(p, "ao"):
            p.ao = np.full(len(p.v), 0.9)
        bones.place(p)
    groups = near_groups(parts, budget or {}, bones)
    groups["far"] = stand_in(parts, lod, bones)
    write(path, groups, bones, F.height)


def near_groups(parts, budget, bones):
    """What is drawn near the camera, by material, thinned to the triangles each group may have."""
    kind = lambda p: p.slot if p.slot in ("skin", "hair") else "garment"
    groups = {g: [p for p in parts if kind(p) == g] for g in ("garment", "skin", "hair")}
    for g, most in budget.items():
        size = sum(len(tris(p.f)) for p in groups[g])
        groups[g] = [slim(q, most / max(size, 1)) for p in groups[g] for q in single(p)]
        for q in groups[g]:
            bones.place(q)
    return groups


def stand_in(parts, lod, bones):
    """The whole person in a fraction of the faces and one mesh, for the distance and for shadows."""
    far = []
    for p in parts:
        if p.name in ("eyes", "lash", "brow") or (p.name == "beard" and p is not beard_far(parts)):
            continue
        ratio = lod * (1.6 if p.slot == "skin" else 1)
        far += [q for q in (lighter(one, ratio) for one in single(p)) if q is not None]
    for q in far:
        bones.place(q)
    return far


def write(path, groups, bones, height):
    glb = Glb("khanjar tailor")
    sizes = {}
    for name, parts in groups.items():
        if not parts:
            continue
        faces = joined_faces(parts)
        attributes = vertices(glb, parts, bones)
        if name in ("skin", "hair"):
            uv = np.concatenate([np.stack([p.uv[:, 0], 1 - p.uv[:, 1]], 1) for p in parts]).astype(np.float32)
            attributes["TEXCOORD_0"] = glb.put(uv, FLOAT, "VEC2")
        count = sum(len(p.v) for p in parts)
        numbers, component = indices(faces, count)
        primitive = dict(attributes=attributes, indices=glb.put(numbers, component, "SCALAR", INDICES), material=0)
        glb.meshes.append(dict(name=name, primitives=[primitive]))
        sizes[name] = (count, len(faces))
    skin = bones.write(glb)
    armature = len(glb.nodes)
    children = [skin["skeleton"]] + [armature + 1 + k for k in range(len(glb.meshes))]
    glb.nodes.append(dict(name="Armature", extras=dict(height=round(float(height), 4)), children=children))
    for k, m in enumerate(glb.meshes):
        glb.nodes.append(dict(name=m["name"], mesh=k, skin=0))
    glb.save(path, [armature], materials=[dict(name="person")], skins=[skin])
    print(path.name, path.stat().st_size // 1024, "KB", sizes)


def joined_faces(parts):
    """Triangles of all parts, numbered through."""
    out, start = [], 0
    for p in parts:
        out.append(tris(p.f) + start)
        start += len(p.v)
    return np.concatenate(out)


def vertices(glb, parts, bones):
    joints, weights = strongest(np.concatenate([p.W for p in parts]), bones.number)
    return dict(
        POSITION=glb.put(np.concatenate([p.rv for p in parts]).astype(np.float32), FLOAT, "VEC3", bounds=True),
        NORMAL=glb.put(packed(np.concatenate([p.rn for p in parts])), BYTE, "VEC3", normalized=True, stride=4),
        JOINTS_0=glb.put(joints, UBYTE, "VEC4"),
        WEIGHTS_0=glb.put(weights, UBYTE, "VEC4", normalized=True),
        _LOOK=glb.put(look(parts), UBYTE, "VEC4", normalized=True),
    )


def strongest(W, number):
    """The four strongest bones of each vertex, their weights in bytes that sum to 255."""
    top = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, top, 1)
    w /= w.sum(1, keepdims=True)
    w = np.round(w * 255).astype(int)
    w[:, 0] += 255 - w.sum(1)
    joints = number[top]
    joints[w == 0] = 0
    return joints.astype(np.uint8), w.astype(np.uint8)


def look(parts):
    """Four bytes a vertex: which material, how light, how rough (or where hair is cut), and weave or metal."""
    each = lambda value: np.concatenate([np.full(len(p.v), value(p)) for p in parts])
    slot = [
        [SLOTS.index(x) for x in p.slots] if hasattr(p, "slots") else np.full(len(p.v), SLOTS.index(p.slot))
        for p in parts
    ]
    light = np.concatenate([np.clip(p.shade, 0, 1) * p.ao for p in parts])
    rough = np.concatenate([getattr(p, "cut", np.full(len(p.v), getattr(p, "gloss", p.rough))) for p in parts])
    metal = each(lambda p: p.metal * 0.5)
    made = np.where(metal > 0, 0.5 + metal, each(lambda p: p.weave) * 0.5)
    byte = lambda x: np.round(np.clip(x, 0, 1) * 255)
    return np.stack([np.concatenate(slot), byte(light), byte(rough), byte(made)], 1).astype(np.uint8)
