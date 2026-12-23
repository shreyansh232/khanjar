"""The game's skeleton, and how a body is turned from Makehuman's pose into its rest pose."""

from functools import lru_cache

import numpy as np

from gltf import load as load_glb
from paths import source


# ---------- the game's skeleton (names, parents, rest rotations)
@lru_cache(maxsize=1)
def rest_rig():
    j, _ = load_glb(source("male_body.glb"))
    ns = j["nodes"]
    par = {c: i for i, n in enumerate(ns) for c in n.get("children", [])}

    def R(n):
        x, y, z, w = n.get("rotation", [0, 0, 0, 1])
        return np.array(
            [
                [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
            ]
        )

    def M(i):
        m = np.eye(4)
        m[:3, :3] = R(ns[i])
        m[:3, 3] = ns[i].get("translation", [0, 0, 0])
        return (M(par[i]) if i in par else np.eye(4)) @ m

    J = j["skins"][0]["joints"]
    name = [ns[i]["name"] for i in J]
    P = [J.index(par[i]) if par.get(i) in J else -1 for i in J]
    W = np.array([M(i) for i in J])
    return name, P, W[:, :3, :3], W[:, :3, 3], [ns[i].get("rotation", [0, 0, 0, 1]) for i in J]


MHN = lambda n: {"root": "Root", "Head": "head"}.get(n, n)


#: The clips carry the head low, eyes on the ground; bodies are built looking up by this much to make up for it (degrees).
HEAD_UP = 8


def swing(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def turned_by(axis, ang):
    axis = axis / np.linalg.norm(axis)
    K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def rest_pose(F):
    """World rotation and translation that carry each MakeHuman bone into the game's rest pose."""
    names, par, RW, PW, _ = rest_rig()
    B = F.B
    Rb = {}
    Tb = {}
    new = {}
    tgt = {n: RW[i][:, 1] for i, n in enumerate(names)}
    at = dict(zip(names, PW))
    unit = lambda x: x / np.linalg.norm(x)
    # The clips were made for hands whose knuckles lie a little to the palm's side of the bone: aim ours the same way, or every grip is bent back.
    for q in ("_l", "_r"):
        tgt["hand" + q] = unit(at["middle_01" + q] - at["hand" + q])
    for i, n in enumerate(names):
        m = MHN(n)
        if m not in F.sk:  # leaf bones
            continue
        p = MHN(names[par[i]]) if par[i] >= 0 else None
        h, t = F.sk[m]
        Rp, Tp = (Rb[p], Tb[p]) if p else (np.eye(3), np.zeros(3))
        nh = Rp @ h + Tp
        s = n[-2:]
        R = Rp
        if any(
            k in n
            for k in (
                "upperarm",
                "lowerarm",
                "thigh",
                "calf",
                "foot",
                "ball",
                "index",
                "middle",
                "ring",
                "pinky",
                "thumb",
            )
        ):
            kids = [names[k] for k in range(len(names)) if par[k] == i and MHN(names[k]) in F.sk]
            tip = F.sk[MHN(kids[0])][0] if kids else t
            R = swing(Rp @ (tip - h), tgt[n]) @ Rp
        if "lowerarm" in n or "hand" in n:
            if "hand" in n:
                R = swing(Rp @ (F.sk["middle_01" + s][0] - h), tgt[n]) @ Rp
            row = R @ (F.sk["index_01" + s][0] - F.sk["pinky_01" + s][0])
            ax = tgt[n]
            row -= ax * (row @ ax)
            want = np.array([0, 0, 1.0]) if "lowerarm" in n else at["index_01" + s] - at["pinky_01" + s]
            want = want - ax * (want @ ax)
            a = np.arctan2(np.cross(row, want) @ ax, row @ want)
            R = turned_by(ax, a * (0.5 if "lowerarm" in n else 1)) @ R
        if n == "Head":
            R = turned_by(np.array([1.0, 0, 0]), np.radians(-HEAD_UP)) @ R
        elif n == "neck_01":
            R = turned_by(np.array([1.0, 0, 0]), np.radians(-HEAD_UP * 0.3)) @ R
        Rb[m] = R
        Tb[m] = nh - R @ h
        new[n] = nh
    joints = []
    for i, n in enumerate(names):
        if n in new:
            joints.append(new[n])
            continue
        pn = names[par[i]]
        m = MHN(pn)
        h, t = F.sk[m]
        joints.append(Rb[m] @ t + Tb[m])
    return np.array([Rb[b] for b in B.bones]), np.array([Tb[b] for b in B.bones]), np.array(joints)


def carry(v, W, R, T):
    return np.einsum("ni,nij->nj", W, np.einsum("bij,nj->nbi", R, v) + T[None])
