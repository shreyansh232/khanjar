"""Bow, arrow and quiver."""

import numpy as np

from arms_parts import bit, circ, rod, turned
from mesh import grid, normals, sweep
from rig import turned_by


def bow():
    P = []
    pts = np.array(
        [
            [0, 0, 0],
            [0, 0.10, 0.012],
            [0, 0.22, -0.010],
            [0, 0.36, -0.075],
            [0, 0.48, -0.135],
            [0, 0.57, -0.170],
            [0, 0.63, -0.185],
            [0, 0.665, -0.180],
        ]
    )
    from scipy.interpolate import splprep, splev

    for s in (1, -1):
        tck, _ = splprep((pts * [1, s, 1]).T, s=0)
        u = np.linspace(0, 1, 26)
        p = np.array(splev(u, tck)).T
        w = np.interp(u, [0, 0.12, 0.3, 0.7, 0.85, 1], [0.013, 0.015, 0.0215, 0.017, 0.010, 0.007])
        d = np.interp(u, [0, 0.12, 0.3, 0.8, 1], [0.0145, 0.012, 0.0065, 0.006, 0.006])
        v, f = sweep(p, circ(10), np.tile([0, 0, 1.0], (26, 1)), scale=np.stack([w, d], 1))
        sh = np.repeat(np.where((u > 0.30) & (u < 0.34) | (u > 0.66) & (u < 0.70), 0.4, 1.0), 10)
        P.append(bit("lacquer", v, f, rough=0.28, shade=sh))
        P.append(
            rod(
                p[-1] - [0, s * 0.02, -0.002],
                p[-1] + [0, s * 0.012, 0.004],
                0.0075,
                8,
                ends=[1, 1.1, 0.6],
                slot="white",
                rough=0.35,
            )
        )
    P.append(
        turned(
            [(0.0165, -0.055), (0.0185, -0.05), (0.0175, 0), (0.0185, 0.05), (0.0165, 0.055)],
            12,
            0.9,
            1.0,
            slot="leather",
            rough=0.6,
        )
    )
    return P


def arrow(L=0.76):
    """Along +Z, centred: reed shaft, bodkin head, three feathers."""
    h = L / 2
    P = [rod((0, 0, -h), (0, 0, h), 0.0042, 8, slot="pale", rough=0.55)]
    P.append(
        rod(
            (0, 0, h - 0.012),
            (0, 0, h + 0.075),
            0.0085,
            4,
            ends=[0.55, 0.6, 1.0, 0.7, 0.05],
            slot="steel",
            metal=0.95,
            rough=0.3,
        )
    )
    P.append(rod((0, 0, h - 0.03), (0, 0, h - 0.004), 0.0052, 8, slot="gold", metal=0.9, rough=0.4))
    for k in range(3):
        a = k * 2 * np.pi / 3 + np.pi / 2
        o = np.array([np.cos(a), np.sin(a), 0])
        t = np.linspace(0, 1, 9)
        H = 0.004 + 0.017 * np.sin(np.pi * np.clip(t**0.7 * 1.02, 0, 1)) ** 0.8
        z = -h + 0.022 + 0.125 * t
        lo = np.outer(np.full(9, 0.0035), o) + np.outer(z, [0, 0, 1])
        hi = np.outer(H, o) + np.outer(z - 0.012 * H / 0.02, [0, 0, 1])
        v = np.concatenate([lo, hi])
        f = [[i, i + 1, 10 + i, 9 + i] for i in range(8)]
        b = bit("red", v, f, rough=0.8, weave=0.4, shade=np.r_[np.full(9, 0.7), 1 - 0.25 * (np.arange(9) % 2)])
        P.append(b)
    P.append(rod((0, 0, -h - 0.006), (0, 0, -h + 0.012), 0.0048, 8, slot="dark", rough=0.5))
    return P


def quiver():
    t = np.linspace(0, 1, 12)
    rows = [
        np.stack(
            [
                circ(18)[:, 0] * (0.050 + 0.022 * k**1.5),
                np.full(18, -0.26 + 0.48 * k),
                circ(18)[:, 1] * (0.030 + 0.012 * k),
            ],
            1,
        )
        for k in t
    ]
    v, f = grid(rows[::-1])
    n = len(rows)
    f.append([(n - 1) * 18 + i for i in range(18)])
    P = [bit("leather", v, f, rough=0.55)]
    g = dict(metal=0.9, rough=0.35)
    for k in (0.02, 0.30, 0.62, 0.985):
        r = (0.050 + 0.022 * k**1.5) * 1.03
        q = (0.030 + 0.012 * k) * 1.05
        P.append(turned([(1.0, -0.006), (1.03, 0), (1.0, 0.006)], 18, r, q, (0, -0.26 + 0.48 * k, 0), slot="gold", **g))
    rng = np.random.default_rng(2)
    for i in range(9):
        a = arrow(0.60)
        x = (i % 5 - 2) * 0.022 + rng.uniform(-0.004, 0.004)
        z = (i // 5 - 0.5) * 0.026
        lean = rng.uniform(-0.09, 0.09)
        R = turned_by(np.array([1.0, 0, 0]), np.pi / 2) @ np.eye(3)
        for b in a:
            if b.slot in ("steel", "gold"):
                continue
            w = b.v @ R.T
            w = np.stack([w[:, 0] + lean * (w[:, 1]), w[:, 1], w[:, 2]], 1)
            b.v = w + [x, 0.045 + rng.uniform(-0.015, 0.015), z]
            b.n = normals(b.v, b.f)
            P.append(b)
    return P
