"""A morphed body with everything a tailor measures from it."""

import numpy as np
from scipy.spatial import cKDTree

from cloth import decimate
from mesh import Part, compact, normals


class Figure:
    """A morphed body with everything a tailor measures from it."""

    def __init__(s, base, targets):
        s.B = base
        v = base.shape(targets)
        v[:, 1] -= v[:13380, 1].min()
        s.v = v
        s.sk = base.skeleton(v)
        s.body_f = [base.f[k] for k in base.body]
        s.body_ft = [base.ft[k] for k in base.body]
        t = [base.f[k] for k, g in enumerate(base.g) if g == "helper-tights"]
        s.tv, s.tf, s.tid = compact(v, t)
        s.tW = base.W[s.tid]
        s.tn = normals(s.tv, s.tf)
        s.tree = cKDTree(s.tv)
        s.j = {b: h for b, (h, _) in s.sk.items()}
        s.height = v[:13380, 1].max()
        s.bodyset = (v[:13380], s.body_f)
        s.layers = [(s.tv, s.tf, s.is_arm(s.tW, "_l") + s.is_arm(s.tW, "_r"))]

    def wear(s, *parts):
        """Remembers garments already on the body, so the next one goes over them."""
        for p in parts:
            s.layers.append((p.v, p.f, s.is_arm(p.W, "_l") + s.is_arm(p.W, "_r")))
        return list(parts)

    def solid(s):
        """What the next garment falls on, coarsened: cloth does not need every fold of what it covers."""
        return [(v, f) if len(f) < 3500 else decimate(v, f, 2800 / len(f)) for v, f, _ in s.layers]

    def bone(s, n):
        return s.B.bones.index(n)

    def weights(s, p, k=6):
        """Skin weights for points near the body, blended from the smooth under-suit."""
        d, i = s.tree.query(p, k=k)
        w = 1 / np.maximum(d, 0.004) ** 2
        w /= w.sum(1, keepdims=True)
        W = (s.tW[i] * w[..., None]).sum(1)
        return W / W.sum(1, keepdims=True)

    def arm(s, p, side):
        """0 at the shoulder, 1 at the elbow, 2 at the wrist, for points on an arm."""
        a, b, c = (s.j[n + side] for n in ("upperarm", "lowerarm", "hand"))

        def t(x, y):
            d = y - x
            return ((p - x) @ d) / (d @ d)

        u = t(a, b)
        l = t(b, c)
        return np.where(l > 0, 1 + np.clip(l, 0, 1.5), np.clip(u, -1, 1))

    def is_arm(s, W, side):
        n = [
            i
            for i, b in enumerate(s.B.bones)
            if b.endswith(side) and any(k in b for k in ("arm", "hand", "thumb", "index", "middle", "ring", "pinky"))
        ]
        return W[:, n].sum(1)

    def is_leg(s, W, side):
        n = [
            i
            for i, b in enumerate(s.B.bones)
            if b.endswith(side) and any(k in b for k in ("thigh", "calf", "foot", "ball"))
        ]
        return W[:, n].sum(1)

    def ring(s, y, n=96, which=None, centre=None):
        """Outline of the torso at height y as n points by angle (0 = front, turning to +x), smoothed."""
        c = centre
        g = np.arange(n) / n * 2 * np.pi
        best = np.zeros(n)
        for v, f, arms in s.layers:
            q = np.array([x if len(x) == 4 else [*x, x[-1]] for x in f if len(x) < 5])
            q = q[(arms[q] < 0.5).all(1)]
            P = []
            for i in range(4):
                p0, p1 = v[q[:, i]], v[q[:, (i + 1) % 4]]
                m = (p0[:, 1] - y) * (p1[:, 1] - y) < 0
                p0, p1 = p0[m], p1[m]
                P.append(p0 + (p1 - p0) * ((y - p0[:, 1]) / (p1[:, 1] - p0[:, 1]))[:, None])
            P = np.concatenate(P)
            if len(P) < 8:
                continue
            if c is None:
                c = P.mean(0)
                c[0] = 0
            th = np.arctan2(P[:, 0] - c[0], P[:, 2] - c[2])
            r = np.hypot(P[:, 0] - c[0], P[:, 2] - c[2])
            d = np.abs((th[None] - g[:, None] + np.pi) % (2 * np.pi) - np.pi)
            near = d < 0.10
            R = np.array([np.quantile(r[k], 0.85) if k.any() else 0 for k in near])
            best = np.maximum(best, R)
        bad = best == 0
        if bad.any() and not bad.all():
            best[bad] = np.interp(g[bad], g[~bad], best[~bad], period=2 * np.pi)
        k = np.exp(-((np.arange(-6, 7) / 3.0) ** 2))
        k /= k.sum()
        R = np.convolve(np.r_[best[-6:], best, best[:6]], k, "valid")
        return c, g, np.maximum(R, best - 0.004)


def head_shape(F):
    """Centre and radii of the skull at the brow, and the crown's height."""
    v = F.v[:13380]
    W = F.B.W[:13380, F.bone("head")] > 0.8
    h = v[W]
    top = h[:, 1].max()
    brow = top - 0.066
    band = h[np.abs(h[:, 1] - brow) < 0.008]
    c = np.array([0, brow, (band[:, 2].min() + band[:, 2].max()) / 2])
    return c, np.abs(band[:, 0]).max(), (band[:, 2].max() - band[:, 2].min()) / 2, top


def rigid(F, name, slot, v, f, bone, **k):
    W = np.zeros((len(v), len(F.B.bones)))
    W[:, F.bone(bone)] = 1
    return Part(name, slot, v, f, W, **k)
