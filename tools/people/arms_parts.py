"""Pieces weapons are made of: turned, bent and forged."""

import numpy as np

from mesh import Part, grid, normals, sweep
from thinning import split_flat

Y = np.array([0, 1.0, 0])


circ = lambda n, r=1.0, q=1.0: np.stack(
    [np.cos(np.arange(n) / n * 2 * np.pi) * r, np.sin(np.arange(n) / n * 2 * np.pi) * r * q], 1
)


def bit(slot, v, f, metal=0.0, rough=0.5, weave=0.0, shade=1.0, flat=False):
    p = Part(
        slot,
        slot,
        v,
        f,
        np.zeros((len(v), 1)),
        rough=rough,
        metal=metal,
        weave=weave,
        shade=np.full(len(v), shade) if np.isscalar(shade) else shade,
        smooth=not flat,
    )
    if flat:
        split_flat(p)
    p.n = normals(p.v, p.f)
    vol = sum(np.dot(p.v[q[0]], np.cross(p.v[q[i]], p.v[q[i + 1]])) for q in p.f for i in range(1, len(q) - 1))
    if vol < 0:
        p.f = [q[::-1] for q in p.f]
        p.n = -p.n
    return p


def turned(prof, n=20, rx=1.0, rz=1.0, at=(0, 0, 0), **k):
    """prof: (radius,y). A lathe-turned piece."""
    g = np.arange(n) / n * 2 * np.pi
    v, f = grid(
        [
            np.stack([at[0] + np.sin(g) * r * rx, np.full(n, y + at[1]), at[2] + np.cos(g) * r * rz], 1)
            for r, y in prof[::-1]
        ]
    )
    f += [list(range(n))[::-1], [(len(prof) - 1) * n + i for i in range(n)]]
    return bit(v=v, f=f, **k)


def rod(a, b, r, n=10, ends=None, **k):
    a, b = np.array(a, float), np.array(b, float)
    t = np.linspace(0, 1, 2 if ends is None else len(ends))
    s = np.ones((len(t), 2)) if ends is None else np.array(ends)[:, None] * [1, 1]
    d = b - a
    up = [0, 0, 1.0] if abs(d[2]) < np.linalg.norm(d) * 0.9 else [1.0, 0, 0]
    v, f = sweep(a + t[:, None] * d, circ(n, r), np.tile(up, (len(t), 1)), scale=s)
    return bit(v=v, f=f, **k)


def blade(
    length, width, thick, curve, tip=0.14, fuller=True, n=34, y0=0.06, recurve=0.0, slot="steel", edge=1, rough=0.22
):
    """A ground blade: flat, fullered or ridged section, thinning to the edges, along a curve that leans to +X."""
    t = np.linspace(0, 1, n)
    x = curve * length * t**2.1 + recurve * np.sin(t * np.pi * 1.9) * length
    y = y0 + length * (t - 0.35 * curve * curve * t**3)
    w = width * (1 - 0.18 * t) * np.clip((1 - t) / tip, 0, 1) ** 0.62
    w = np.maximum(w, 0.0008)
    lean = np.arctan2(np.gradient(x), np.gradient(y))
    th = thick * (1 - 0.45 * t) * np.clip((1 - t) / 0.05, 0.25, 1)
    sec = np.array(
        [
            [-0.5, 0],
            [-0.38, 0.55],
            [-0.12, 0.95],
            [0, 0.55 if fuller else 1.05],
            [0.14, 0.95],
            [0.34, 1.0],
            [0.5, 0.75 if edge == 1 else 0],
            [0.5, -0.75 if edge == 1 else 0],
            [0.34, -1.0],
            [0.14, -0.95],
            [0, -0.55 if fuller else -1.05],
            [-0.12, -0.95],
            [-0.38, -0.55],
        ]
    )
    m = len(sec)
    rows = []
    for i in range(n):
        c, s = np.cos(lean[i]), np.sin(lean[i])
        u = sec[:, 0] * w[i]
        rows.append(np.stack([x[i] + u * c, y[i] - u * s, sec[:, 1] * th[i] / 2], 1))
    v, f = grid(rows)
    f += [list(range(m)), [(n - 1) * m + i for i in range(m)][::-1]]
    sh = np.tile(np.where(np.abs(sec[:, 0]) < 0.05, 0.62 if fuller else 1.0, 1.0), n)
    return bit(slot, v, f, metal=0.97, rough=rough, shade=sh), x, y, lean


def ring_on(x, y, lean, w, h, slot, z=0.012, **k):
    c, s = np.cos(lean), np.sin(lean)
    q = circ(14)
    rows = []
    for d, r in ((-h / 2, 0.9), (-h / 2, 1.0), (h / 2, 1.0), (h / 2, 0.9)):
        u = q[:, 0] * w / 2 * r
        rows.append(np.stack([x + u * c + d * s, y - u * s + d * c, q[:, 1] * z * r], 1))
    v, f = grid(rows)
    f += [list(range(14)), [42 + i for i in range(14)][::-1]]
    return bit(slot, v, f, **k)


def turnz(p):
    p.v = np.stack([p.v[:, 0], -p.v[:, 2], p.v[:, 1]], 1)
    p.n = normals(p.v, p.f) * (1 if (normals(p.v, p.f) * p.n[:, [0, 2, 1]] * [1, -1, 1]).sum() > 0 else -1)
    return p
