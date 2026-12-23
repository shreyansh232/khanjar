"""Makehuman base mesh, morph targets, clothes proxies and the game_engine rig (all CC0), in metres, Y up, +Z forward."""

import json
import os

import numpy as np

from paths import makehuman_data, rig_file


def obj(path):
    v = []
    vt = []
    f = []
    ft = []
    g = []
    cur = ""
    for l in open(path, encoding="utf8", errors="ignore"):
        p = l.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == "g":
            cur = p[1] if len(p) > 1 else ""
        elif p[0] == "f":
            a = [x.split("/") for x in p[1:]]
            f.append([int(x[0]) - 1 for x in a])
            ft.append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in a])
            g.append(cur)
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), f, ft, g


class Base:
    def __init__(s):
        s.v0, s.vt, s.f, s.ft, s.g = obj(makehuman_data("3dobjs/base.obj"))
        s.body = [i for i, g in enumerate(s.g) if g == "body"]
        s.joints = {}
        for i, g in enumerate(s.g):
            if g.startswith("joint-"):
                s.joints.setdefault(g, set()).update(s.f[i])
        s.rig = json.load(open(rig_file("rig.game_engine.json")))
        s.rig = s.rig.get("bones", s.rig)
        w = json.load(open(rig_file("weights.game_engine.json")))["weights"]
        s.bones = [b for b in w]
        W = np.zeros((len(s.v0), len(s.bones)))
        for k, b in enumerate(s.bones):
            for i, x in w[b]:
                W[int(i), k] = x
        s.W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)

    def target(s, name):
        d = np.zeros_like(s.v0)
        for l in open(makehuman_data(f"targets/{name}.target")):
            if l[0] == "#" or not l.strip():
                continue
            i, x, y, z = l.split()[:4]
            d[int(i)] = [float(x), float(y), float(z)]
        return d

    def shape(s, targets):
        v = s.v0.copy()
        for n, w in targets.items():
            if w:
                v += w * s.target(n)
        return v * 0.1

    def joint(s, v, spec):
        st = spec["strategy"]
        if st == "CUBE":
            return v[list(s.joints[spec["cube_name"]])].mean(0)
        if st == "MEAN":
            return v[spec["vertex_indices"]].mean(0)
        if st == "VERTEX":
            return v[spec["vertex_index"]]
        raise ValueError(st)

    def skeleton(s, v):
        return {b: (s.joint(v, r["head"]), s.joint(v, r["tail"])) for b, r in s.rig.items()}


def macro(gender, age, muscle, weight, height, race, prop=0.6):
    """Weights for MakeHuman's macro targets. age: 0 young .. 1 old; muscle, weight, height, prop: 0..1."""
    t = {}
    ages = {"young": 1 - age, "old": age}

    def tri(x, lo, mid, hi):
        return {lo: max(0, 1 - 2 * x), mid: 1 - abs(2 * x - 1), hi: max(0, 2 * x - 1)}

    M = tri(muscle, "minmuscle", "averagemuscle", "maxmuscle")
    W = tri(weight, "minweight", "averageweight", "maxweight")
    H = {"minheight": max(0, 1 - 2 * height), "maxheight": max(0, 2 * height - 1)}
    P = {"idealproportions": max(0, 2 * prop - 1), "uncommonproportions": max(0, 1 - 2 * prop)}
    for a, aw in ages.items():
        for r, rw in race.items():
            t[f"macrodetails/{r}-{gender}-{a}"] = aw * rw
        for m, mw in M.items():
            for w, ww in W.items():
                k = aw * mw * ww
                if k <= 0:
                    continue
                t[f"macrodetails/universal-{gender}-{a}-{m}-{w}"] = k
                for h, hw in H.items():
                    if hw:
                        t[f"macrodetails/height/{gender}-{a}-{m}-{w}-{h}"] = k * hw
                for p, pw in P.items():
                    if pw:
                        t[f"macrodetails/proportions/{gender}-{a}-{m}-{w}-{p}"] = k * pw
    return {k: v for k, v in t.items() if v > 0 and makehuman_data(f"targets/{k}.target").exists()}


def proxy(path):
    """A .mhclo/.proxy: its own mesh, and for each vertex the base triangle, weights and offset that place it."""
    d = os.path.dirname(path)
    T = []
    W = []
    O = []
    s = {}
    on = False
    objf = None
    for l in open(path, encoding="utf8", errors="ignore"):
        p = l.split()
        if not p or p[0][0] == "#":
            continue
        if p[0] == "obj_file":
            objf = p[1]
        elif p[0] in ("x_scale", "y_scale", "z_scale"):
            s[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
        elif p[0] == "verts":
            on = True
        elif p[0] in ("weights", "delete_verts", "faces", "material", "name"):
            on = False
        elif on:
            try:
                if len(p) == 1:
                    T.append([int(p[0])] * 3)
                    W.append([1, 0, 0])
                    O.append([0, 0, 0])
                else:
                    T.append([int(x) for x in p[:3]])
                    W.append([float(x) for x in p[3:6]])
                    O.append([float(x) for x in p[6:9]] if len(p) >= 9 else [0, 0, 0])
            except ValueError:
                on = False
    m = obj(os.path.join(d, objf))
    return dict(T=np.array(T), W=np.array(W), O=np.array(O), scale=s, vt=m[1], f=m[2], ft=m[3])


def fit(p, v):
    """Places a proxy on a body `v` (metres)."""
    sc = np.ones(3)
    for i, a in enumerate("xyz"):
        if a in p["scale"]:
            i0, i1, ref = p["scale"][a]
            sc[i] = abs(v[i0, i] - v[i1, i]) * 10 / ref
    return (v[p["T"]] * p["W"][..., None]).sum(1) + p["O"] * sc * 0.1
