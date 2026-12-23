"""What plants are made of: cards with pictures of leaves on them, and wood drawn along curves."""

import numpy as np
from numpy.linalg import norm

from leaves import CELLS, SIZE

W, H = SIZE


unit = lambda v: v / np.maximum(norm(v, axis=-1, keepdims=True), 1e-9)


class Leaves:
    def __init__(s):
        s.p = []
        s.n = []
        s.uv = []
        s.c = []
        s.i = []

    def card(s, centre, right, up, cell, shade=1.0, bend=0.0, rows=1, normal=None, flip=False):
        """A quad (or a bent strip) spanning ±right, ±up round centre."""
        x, y, w, h = CELLS[cell]
        m = 3
        o = sum(map(len, s.p))
        P = []
        U = []
        fwd = unit(np.cross(right, up))
        for r in range(rows + 1):
            t = r / rows
            for q in (-1, 1):
                P.append(centre + right * q + up * (2 * t - 1) - fwd * bend * norm(up) * (2 * t - 1) ** 2)
                u = (q + 1) / 2
                u = 1 - u if flip else u
                U.append([(x + m + u * (w - 2 * m)) / W, (y + h - m - t * (h - 2 * m)) / H])
        s.p.append(np.array(P))
        s.uv.append(np.array(U))
        s.n.append(np.repeat((normal if normal is not None else fwd)[None], len(P), 0))
        s.c.append(np.full(len(P), shade))
        s.i += [[o + 2 * r + a for a in t] for r in range(rows) for t in ((0, 1, 3), (0, 3, 2))]

    def data(s):
        return np.concatenate(s.p), unit(np.concatenate(s.n)), np.concatenate(s.uv), np.concatenate(s.c), np.array(s.i)


class Wood:
    def __init__(s):
        s.p = []
        s.n = []
        s.uv = []
        s.c = []
        s.limbs = []

    def limb(s, path, rad, sides=7, shade=1.0, flare=None):
        path = np.array(path, float)
        T = unit(np.gradient(path, axis=0))
        ref = np.array([1, 0, 0.0]) if abs(T[0][0]) < 0.9 else np.array([0, 0, 1.0])
        o = sum(map(len, s.p))
        L = np.r_[0, np.cumsum(norm(np.diff(path, axis=0), axis=1))]
        g = np.arange(sides + 1) / sides * 2 * np.pi
        k = max(1, round(2 * np.pi * rad[0] / 1.3))
        for i, c in enumerate(path):
            a = unit(np.cross(T[i], ref))
            b = np.cross(T[i], a)
            f = 1 if flare is None else 1 + flare[i] * (0.5 + 0.5 * np.cos(g * 4 + 0.7))
            r = rad[i] * f
            d = np.outer(np.cos(g), a) + np.outer(np.sin(g), b)
            s.p.append(c + d * np.reshape(r, (-1, 1)))
            s.n.append(d)
            s.uv.append(np.stack([g / (2 * np.pi) * k * 1.3, np.full(sides + 1, L[i])], 1))
            s.c.append(np.full(sides + 1, shade))
        s.limbs.append(
            (
                rad[0],
                [
                    t
                    for i in range(len(path) - 1)
                    for j in range(sides)
                    for q in [o + i * (sides + 1) + j]
                    for t in ([q, q + sides + 2, q + 1], [q, q + sides + 1, q + sides + 2])
                ],
            )
        )

    def data(s):
        return s.sorted()

    def sorted(s):
        np.r_[0, np.cumsum([len(x) for x in s.p])]
        p, n, uv, c = (np.concatenate(x) for x in (s.p, s.n, s.uv, s.c))
        return p, unit(n), uv, c, np.array([t for _, limb in sorted(s.limbs, key=lambda q: -q[0]) for t in limb])


def curve(a, d, length, rise, n, rng, wob=0.06):
    """A limb from a, setting off along d, bending up (or down) as it goes."""
    P = [a]
    d = unit(d)
    for i in range(n):
        d = unit(d + np.array([0, rise / n, 0]) + rng.normal(0, wob, 3))
        P.append(P[-1] + d * length / n)
    return np.array(P), d
