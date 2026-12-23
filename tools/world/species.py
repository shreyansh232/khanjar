"""Trees, palms, shrubs, hedges and grass, each grown from a seed."""

import numpy as np
from numpy.linalg import norm

from growth import Leaves, Wood, curve, unit
from leaves import CELLS, SIZE

W, H = SIZE


def broadleaf(
    seed, h, clear, trunk, spread, cell, size, bough=5, levels=3, cards=4, flat=0.8, flare=0.5, droop=0.0, limit=1100
):
    """A spreading tree: h tall, first boughs at `clear`, crown `spread` across the middle."""
    rng = np.random.default_rng(seed)
    wood = Wood()
    leaves = Leaves()
    base, d = curve(
        np.array([0, -0.15, 0]),
        np.array([rng.normal(0, 0.08), 1, rng.normal(0, 0.08)]),
        clear + 0.15,
        0.2,
        7,
        rng,
        0.035,
    )
    t = np.linspace(0, 1, 8)
    wood.limb(base, trunk * (1 - 0.32 * t) + trunk * 0.55 * np.exp(-t * 9), 10, 0.9, flare=flare * np.exp(-t * 5))
    spots = []

    def grow(a, d, L, r, lv, turn):
        P, e = curve(a, d, L, 0.45 if lv == levels else 0.18 - droop, 5, rng, 0.10)
        q = P if lv > 1 else P[[0, 2, 5]]
        wood.limb(q, np.linspace(r, r * 0.5, len(q)), max(3, 8 - 2 * (levels - lv)), 0.8)
        if lv < levels:
            spots.extend([(P[i], lv) for i in range(2 if lv > 1 else 1, 6)])
        if lv == 0:
            return
        n = 3 if lv == levels else rng.integers(2, 4)
        for k in range(n):
            az = turn + k * 2 * np.pi / n + rng.uniform(-0.4, 0.4)
            side = unit(np.cross(e, [0, 1, 0]) + 1e-6)
            up = np.cross(side, e)
            at = P[-1] if k == 0 else P[rng.integers(3, 6)]
            q = unit(
                e * (0.95 if k == 0 else 0.55) + (side * np.cos(az) + up * np.sin(az) * flat) * rng.uniform(0.55, 0.95)
            )
            grow(at, q, L * rng.uniform(0.58, 0.76), r * 0.52, lv - 1, az)

    base[-1]
    reach = (h - clear) * 0.50
    for k in range(bough):
        a = k * 2 * np.pi / bough + rng.uniform(-0.3, 0.3)
        tilt = rng.uniform(0.55, 1.05) if k % 2 else rng.uniform(0.3, 0.6)
        grow(
            base[-1 - (k % 2)],
            np.array([np.cos(a) * spread / reach * 0.40, tilt, np.sin(a) * spread / reach * 0.40]),
            reach * rng.uniform(0.85, 1.1),
            trunk * 0.55,
            levels,
            a,
        )
    S = np.array([p for p, _ in spots])
    c = np.array([0, S[:, 1].min() * 0.45 + S[:, 1].max() * 0.55, 0])
    R = np.array([np.quantile(norm(S[:, [0, 2]], axis=1), 0.97), (S[:, 1].max() - S[:, 1].min()) / 2, 0])
    R[2] = R[0]
    todo = [(p, k) for p, lv in spots for k in range(cards if lv <= 1 else cards // 2)]
    pickd = rng.permutation(len(todo))[:limit]
    for p, k in (todo[i] for i in pickd):
        if True:
            q = p + rng.normal(0, size * 0.38, 3)
            o = (q - c) / R
            far = min(1.15, norm(o))
            out = unit(o * [1, 1.2, 1] + [0, 0.35, 0])
            lie = unit(out * 0.6 + rng.normal(0, 0.75, 3))
            right = unit(np.cross(lie, rng.normal(0, 1, 3)))
            up = np.cross(right, lie)
            z = size * rng.uniform(0.75, 1.2) / 2
            low = np.clip((q[1] - (c[1] - R[1])) / (2 * R[1]), 0, 1)
            leaves.card(
                q,
                right * z,
                up * z,
                cell,
                shade=np.clip(0.30 + 0.62 * far**1.6, 0, 1) * (0.70 + 0.30 * low),
                rows=1,
                normal=unit(out + 0.30 * lie * np.sign(lie @ out)),
                flip=rng.random() < 0.5,
            )
    return leaves, wood, h


def palm(seed=5, h=10.0):
    rng = np.random.default_rng(seed)
    wood = Wood()
    leaves = Leaves()
    P, _ = curve(np.array([0, -0.15, 0]), np.array([0.10, 1, 0.04]), h * 0.80, 0.12, 14, rng, 0.018)
    n = len(P)
    path = []
    rad = []
    for i in range(n - 1):  # old frond bases ring the trunk
        for q, r in ((0.0, 0.155), (0.30, 0.175), (0.34, 0.15), (0.64, 0.17), (0.68, 0.15)):
            path.append(P[i] * (1 - q) + P[i + 1] * q)
            rad.append(r * (1.35 - 0.3 * min(1, i / 3) if i < 3 else 1.0) + (0.05 if i > n - 4 else 0))
    path.append(P[-1])
    rad.append(0.12)
    wood.limb(path, rad, 9, 0.85)
    top = P[-1]
    for k in range(34):
        t = k / 34
        a = k * 2.39996 + rng.uniform(-0.15, 0.15)
        el = 1.25 - 1.95 * t**1.1
        L = h * 0.30 * rng.uniform(0.9, 1.1) * (0.85 + 0.3 * np.sin(np.pi * min(1, t + 0.15)))
        d = np.array([np.cos(a) * np.cos(el), np.sin(el), np.sin(a) * np.cos(el)])
        m = 6
        Q, _ = curve(top + d * 0.10, d, L, -1.15 - 0.5 * t, m, rng, 0.02)
        T = unit(np.gradient(Q, axis=0))
        x, y, w, hh = CELLS["palm"]
        for s in (-1, 1):
            o = sum(map(len, leaves.p))
            V = []
            U = []
            N = []
            for i in range(m + 1):
                side = unit(np.cross(T[i], [0, 1, 0]))
                up = np.cross(side, T[i])
                wd = L * 0.155
                V += [Q[i], Q[i] + (side * s * 0.90 - up * 0.42) * wd]
                v = 1 - i / m
                U += [
                    [(x + w / 2) / W, (y + 4 + v * (hh - 8)) / H],
                    [(x + w / 2 + s * (w / 2 - 4)) / W, (y + 4 + v * (hh - 8)) / H],
                ]
                nn = unit(up + side * s * 0.35 + [0, 0.4, 0])
                N += [nn, nn]
            leaves.p.append(np.array(V))
            leaves.uv.append(np.array(U))
            leaves.n.append(np.array(N))
            leaves.c.append(np.repeat(np.linspace(0.62, 1.0, m + 1), 2) * (1 - 0.35 * t))
            leaves.i += [[o + 2 * i + j for j in q] for i in range(m) for q in ((0, 1, 3), (0, 3, 2))]
    return leaves, wood, h


def cypress(seed=9, h=8.0):
    rng = np.random.default_rng(seed)
    wood = Wood()
    leaves = Leaves()
    wood.limb([[0, -0.1, 0], [0, 0.5, 0], [0, 1.4, 0], [0.03, h * 0.9, 0]], [0.17, 0.12, 0.10, 0.02], 7, 0.7)
    n = 330
    for i in range(n):
        t = (i + 0.5) / n
        y = 0.35 + t * (h - 1.0)
        R = 0.82 * np.sin(np.pi * np.clip(0.16 + 0.80 * (1 - t), 0, 1)) ** 0.75 * (1 - t * 0.25) * (1 - 0.93 * t**3)
        a = i * 2.39996
        k = rng.uniform(0.62, 1.0)
        o = np.array([np.cos(a), 0, np.sin(a)])
        c = o * R * k + [0, y + 0.35, 0]
        side = unit(np.cross([0, 1, 0], o) + o * rng.uniform(-0.5, 0.5))
        up = unit(np.array([0, 1.0, 0]) + o * rng.uniform(0.0, 0.28))
        z = 0.42 * rng.uniform(0.8, 1.15) * (1 - 0.35 * t)
        leaves.card(
            c,
            side * z,
            up * z * 1.7,
            "cypress",
            shade=0.35 + 0.65 * k**2,
            bend=-0.08,
            rows=2,
            normal=unit(o + [0, 0.35, 0]),
            flip=rng.random() < 0.5,
        )
    return leaves, wood, h


def bush(seed, cell, size, n, flower=None, h=1.0, R=0.42, fl=0):
    rng = np.random.default_rng(seed)
    wood = Wood()
    leaves = Leaves()
    bloom = Leaves()
    for k in range(5):
        a = k * 1.3
        wood.limb(
            [
                [0, -0.03, 0],
                [np.cos(a) * R * 0.25, h * 0.35, np.sin(a) * R * 0.25],
                [np.cos(a) * R * 0.6, h * 0.72, np.sin(a) * R * 0.6],
            ],
            [0.018, 0.013, 0.006],
            4,
            0.7,
        )
    for i in range(n + fl):
        d = unit(rng.normal(0, 1, 3) * [1, 0.8, 1] + [0, 0.45, 0])
        k = rng.uniform(0.55, 1) ** 0.6
        top = i >= n
        c = d * [R, h * 0.5, R] * (1.02 if top else k) + [0, h * 0.48, 0]
        lie = unit(d + rng.normal(0, 0.35 if top else 0.6, 3))
        r = unit(np.cross(lie, rng.normal(0, 1, 3)))
        z = (0.052 if top else size / 2) * rng.uniform(0.8, 1.2)
        (bloom if top else leaves).card(
            c,
            r * z,
            np.cross(r, lie) * z,
            flower if top else cell,
            shade=1.0 if top else 0.35 + 0.65 * k * k,
            normal=unit(d + [0, 0.4, 0]),
            rows=1,
        )
    return leaves, wood, h, bloom if fl else None


def hedge(seed=81, h=1.0):
    """A metre of clipped hedge: leaves laid over a box, a little ragged at the top."""
    rng = np.random.default_rng(seed)
    leaves = Leaves()
    wood = Wood()
    wood.limb([[0, 0, 0], [0, 0.5, 0]], [0.03, 0.02], 4, 0.5)
    for i in range(170):
        f = rng.choice(4, p=[0.34, 0.33, 0.33, 0])
        q = rng.uniform(-0.5, 0.5, 3)
        d = np.array([[0, 1, 0], [0, 0, 1], [0, 0, -1]][f], float)
        c = np.array([q[0] * 1.1, q[1] * 0.92 + 0.5, q[2] * 0.86])
        c = c * (1 - np.abs(d)) + d * [0, 0.95, 0.43] + [0, 0, 0]
        lie = unit(d + rng.normal(0, 0.42, 3))
        r = unit(np.cross(lie, rng.normal(0, 1, 3)))
        z = 0.17 * rng.uniform(0.8, 1.25)
        leaves.card(
            c - d * rng.uniform(0, 0.06),
            r * z,
            np.cross(r, lie) * z,
            "fig",
            shade=0.45 + 0.55 * c[1],
            normal=unit(d + [0, 0.45, 0]),
        )
    return leaves, wood, h


def grass(seed, n=26, h=1.0, lean=0.35, spread=0.55):
    """A tuft of real blades, for lawns and verges."""
    rng = np.random.default_rng(seed)
    L = Leaves()
    for i in range(n):
        a = rng.uniform(0, 2 * np.pi)
        r = spread * np.sqrt(rng.random())
        b = np.array([np.cos(a) * r, 0, np.sin(a) * r])
        f = rng.uniform(0, 2 * np.pi)
        d = np.array([np.cos(f), 0, np.sin(f)])
        s = np.array([-d[2], 0, d[0]])
        hh = h * rng.uniform(0.55, 1.0)
        w = 0.030 * rng.uniform(0.8, 1.3)
        o = sum(map(len, L.p))
        k = lean * rng.uniform(0.5, 1.6) * hh
        P = [
            b - s * w,
            b + s * w,
            b + d * k * 0.35 - s * w * 0.8 + [0, hh * 0.55, 0],
            b + d * k * 0.35 + s * w * 0.8 + [0, hh * 0.55, 0],
            b + d * k + [0, hh, 0],
        ]
        L.p.append(np.array(P))
        L.n.append(np.repeat(unit(np.array([d[0] * 0.25, 1, d[2] * 0.25]))[None], 5, 0))
        L.uv.append(np.array([[0.12, 0.2]] * 5))
        L.c.append(np.array([0.35, 0.35, 0.75, 0.75, 1.0]))
        L.i += [[o, o + 1, o + 3], [o, o + 3, o + 2], [o + 2, o + 3, o + 4]]
    return L
