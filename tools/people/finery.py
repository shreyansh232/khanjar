"""Veil, dhoti, beads, feathers and the odds and ends that tell one person from another."""

import bpy  # noqa: F401 (mathutils comes with it)
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import csr_matrix

from figure import head_shape, rigid
from garments import shell
from mesh import Part, adjacency, boundary, compact, grid, normals, smooth, sweep


def veil(F, slot="second", back=0.78, side=0.46, trim="trim", n=96, m=44, folds=13, seed=3):
    """Odhani: a light cloth laid over the crown. It covers the hair to the ears, lies on both shoulders and falls behind.

    The cloth is laid out in lines from the crown, each as long as the cloth is wide that way. A line keeps to the head
    as far as its widest place, falls from there, and goes on over whatever stands out farther below.
    """
    c, rx, rz, top = head_shape(F)
    axis = np.array([0, c[2] - 0.012])
    skull = F.v[:13380]
    hair = skull + normals(skull, F.body_f) * (0.013 * np.clip((skull[:, 1] - c[1] + 0.09) / 0.03, 0, 1))[:, None]
    trees = [
        BVHTree.FromPolygons(np.asarray(v).tolist(), [list(map(int, q)) for q in f])
        for v, f in [*F.solid(), (hair, F.body_f)]
    ]
    heights = np.arange(top + 0.016, top - back - 0.12, -0.004)
    way = np.linspace(-np.pi, np.pi, n, endpoint=False)  # 0 is the front
    edge = np.radians(40)  # the front edge crosses the hair this far above the brow
    length = np.interp(
        np.abs(way),
        np.radians([0, 30, 45, 58, 76, 100, 150, 180]),
        [0, 0.11, 0.16, 0.25, side * 0.88, side, back, back],
    )
    v, along = [], []
    for w, long in zip(way, length):
        out = np.array([np.sin(w), 0, np.cos(w)])
        reach = np.array([outermost(trees, axis, y, out) for y in heights]) + 0.008
        reach = np.maximum.accumulate(reach)
        reach = np.maximum(reach, gaussian_filter1d(reach, 5, mode="nearest"))
        path = np.r_[[[0, heights[0]]], np.stack([reach, heights], 1)]
        gone = np.r_[0, np.cumsum(np.hypot(*np.diff(path, axis=0).T))]
        front = gone[np.argmax(heights < c[1] + (top - c[1]) * np.sin(edge)) + 1]
        far = max(front, long)
        for t in np.linspace(0, 1, m):
            r, y = np.interp(t * far, gone, path[:, 0]), np.interp(t * far, gone, path[:, 1])
            v.append([r * out[0], y, axis[1] + r * out[2]])
            along.append((t, max(0, t * far - 0.20)))
    v = np.array(v)
    along = np.array(along)
    f = [[i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k] for i in range(n) for k in range(m - 1)]
    f = [[p % (n * m) for p in q] for q in f]
    v = smooth(v, f, 6, 0.5)
    v[::m] = v[1::m].mean(0) + [0, 0.001, 0]  # all lines begin at one point
    turn = np.repeat(way, m)
    rng = np.random.default_rng(seed)
    wave = np.sin(turn * folds + 1.5 * np.sin(turn * 2.0 + rng.random() * 6)) + 0.5 * np.sin(turn * folds * 1.7 + 2)
    outward = np.stack([np.sin(turn), 0 * turn, np.cos(turn)], 1)
    v = v + outward * (0.011 * np.clip(along[:, 1] / 0.22, 0, 1) * (wave + 0.9))[:, None]
    v = clear_of(trees, v, 0.007)
    if (normals(v, f) * outward).sum(1).mean() < 0:
        f = [q[::-1] for q in f]
    W = F.weights(v, 10)
    on_head = np.clip((v[:, 1] - (F.j["neck_01"][1] + 0.03)) / 0.09, 0, 1)[:, None]
    H = np.zeros_like(W)
    H[:, F.bone("head")] = 1
    W = W * (1 - on_head) + H * on_head
    adj = adjacency(len(v), f)
    r = [i for i, s in enumerate(adj) for _ in s]
    near = csr_matrix((np.ones(len(r)), (r, [j for s in adj for j in s])), (len(v), len(v)))
    count = np.maximum(1, np.asarray(near.sum(1)))
    for _ in range(12):
        W = 0.4 * W + 0.6 * (near @ W) / count
    p = Part("veil", slot, v, f, W / W.sum(1, keepdims=True))
    p.thin = True
    if trim:
        p.slots = np.where(along[:, 0] > 0.945, trim, slot)
    return p


def clear_of(trees, v, gap):
    """Moves points that touch or have sunk into what they lie on out to `gap` from it."""
    out = v.copy()
    for tree in trees:
        for i, p in enumerate(out):
            at, normal, _, d = tree.find_nearest(p.tolist(), 0.03)
            if at is None:
                continue
            inside = np.dot(p - np.array(at), np.array(normal)) < 0
            if inside or d < gap:
                out[i] = np.array(at) + np.array(normal) * gap
    return out


def outermost(trees, axis, y, out):
    """How far from the axis anything stands at height y in the direction `out`."""
    start = [axis[0] + out[0] * 1.5, y, axis[1] + out[2] * 1.5]
    hits = [tree.ray_cast(start, (-out).tolist(), 1.5)[3] for tree in trees]
    return max([1.5 - d for d in hits if d is not None], default=0)


def dhoti(F, waist, length=0.50, slot="pale", loose=0.035):
    """Unsewn cloth drawn between the legs: loose round each thigh, a fan of pleats down the front."""
    knee = F.j["calf_l"][1]
    W = F.tW
    hemy = max(knee - 0.21, waist - length)
    keep = (F.tv[:, 1] < waist + 0.03) & (F.tv[:, 1] > hemy) & (F.is_arm(W, "_l") + F.is_arm(W, "_r") < 0.3)
    v, f = shell(
        F,
        keep,
        lambda p, w: (
            0.010 + loose * np.clip((waist - p[:, 1]) / 0.25, 0, 1) * (1 + 0.5 * np.clip((knee - p[:, 1]) / 0.2, 0, 1))
        ),
        1,
        8,
    )
    n = normals(v, f)
    a = np.arctan2(v[:, 0] - np.sign(v[:, 0]) * 0.1, v[:, 2])
    y = np.clip((waist - v[:, 1]) / 0.3, 0, 1)
    v = v + n * (0.010 * y * np.sin(a * 9 + v[:, 1] * 14) + 0.006 * y * np.sin(a * 17 + v[:, 1] * 22))[:, None]
    P = [Part("dhoti", slot, v, f, F.weights(v))]
    F.wear(P[0])
    nu, nt = 25, 16
    c, g, R = F.ring(waist)
    rows = []
    x = np.linspace(-1, 1, nu)
    L = waist - hemy + 0.05
    for i in range(nt):
        t = i / (nt - 1)
        w = 0.045 + 0.055 * t
        rows.append(
            np.stack(
                [
                    x * w,
                    np.full(nu, waist - t * L),
                    np.full(nu, c[2] + R[0] + 0.012 + 0.02 * np.sin(np.pi * t * 0.6))
                    + np.abs(((x * 4) % 1) - 0.5) * 0.036 * (0.4 + 0.6 * t),
                ],
                1,
            )
        )
    v, f = grid(rows, closed=False)
    q = Part("sash_end", slot, v, f, np.repeat(F.weights(np.array([[0, waist, 0]])), len(v), 0))
    q.extra = dict(t=np.repeat(np.arange(nt) / (nt - 1), nu), x=np.tile(np.abs(x), nt))
    q.sway = "sash"
    P.append(q)
    return P


def bridged(h, k):
    """Heights along a taut string: hollows narrower than the span are crossed, not followed into."""
    run = lambda a, f: np.array([f(a[max(0, i - k) : i + k + 1]) for i in range(len(a))])
    h = run(run(h, np.max), np.min)
    return np.convolve(np.pad(h, 3, "edge"), np.ones(7) / 7, "valid")


def laid(line, layers, out, rounds=90):
    """A string drawn down onto what is worn beneath it, `out` above the cloth, and smoothed as a taut thread would be."""
    trees = [BVHTree.FromPolygons(v.tolist(), [list(map(int, q)) for q in f]) for v, f, _ in layers]
    line = line.copy()
    for _ in range(rounds):
        line[1:-1] = 0.5 * line[1:-1] + 0.25 * (line[:-2] + line[2:])
        for i, p in enumerate(line):
            spot, up, _, off = min((t.find_nearest(p.tolist()) for t in trees), key=lambda hit: hit[3])
            away = np.array(up) if np.dot(p - spot, up) > 0 else -np.array(up)
            pull = 0.6 if off < out else 0.12  # it cannot sink in, but it may cross a fold
            line[i] = (1 - pull) * p + pull * (np.array(spot) + away * out)
    return line


def beads(F, y, drop=0.10, size=0.005, slot="white", fine=False, out=0.006):
    """A string of pearls lying on the breast, over the shoulders and on to the nape, where turban or hair hides the join."""
    c, g, R = F.ring(y)
    ny = F.j["neck_01"][1]
    V = np.concatenate([q for q, _, _ in F.layers])
    front = []
    wide = 0.080 + (drop - 0.10) * 0.30
    for q in np.linspace(-1, 1, 81):
        p = np.array([np.sin(q * np.pi * 0.5) * wide, y + 0.09 - (drop + 0.06) * (1 - abs(q) ** 2.2), 0])
        near = V[(np.hypot(V[:, 0] - p[0], V[:, 1] - p[1]) < 0.020) & (V[:, 2] > 0)]
        p[2] = (near[:, 2].max() if len(near) else c[2] + 0.1) + out
        front.append(p)
    front = np.array(front)
    front[:, 2] = bridged(front[:, 2], 10)
    sides = []
    for side in (-1, 1):
        a = front[0] if side < 0 else front[-1]
        rows = []
        for q in np.linspace(0, 1, 34)[1:]:
            p = np.array([side * (wide - (wide - 0.063) * q**2), 0, a[2] + (c[2] - 0.075 - a[2]) * q])
            near = V[np.hypot(V[:, 0] - p[0], V[:, 2] - p[2]) < 0.018]
            near = near[near[:, 1] < ny + 0.035]
            p[1] = (near[:, 1].max() if len(near) else ny) + out * 0.6
            rows.append(p)
        rows = np.array(rows)
        rows[:, 1] = bridged(rows[:, 1], 8)
        sides.append(rows)
    line = np.concatenate([sides[0][::-1], front, sides[1]])
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    even = np.arange(0, far[-1], 0.004)
    line = np.stack(
        [np.convolve(np.pad(np.interp(even, far, line[:, k]), 7, "edge"), np.ones(15) / 15, "valid") for k in range(3)],
        1,
    )
    line = laid(line, F.layers, out)
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    at = np.arange(0, far[-1], size * 2.06)
    pts = np.stack([np.interp(at, far, line[:, k]) for k in range(3)], 1)
    if not fine:  # eight faces each: round enough on somebody walked past
        eight = np.array([[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) * 1.12 * size
        v = (pts[:, None] + eight).reshape(-1, 3)
        f = [
            [6 * b + i, 6 * b + (i + 1) % 4, 6 * b + k][:: 1 if k == 5 else -1]
            for b in range(len(pts))
            for i in range(4)
            for k in (4, 5)
        ]
        return Part("beads", slot, v, f, F.weights(v), rough=0.25, weave=0)
    n = 7
    levels = (-0.95, -0.45, 0.15, 0.75)
    sp = np.array(
        [
            [np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)]
            for b in levels
            for a in np.arange(n) / n * 2 * np.pi
        ]
    )
    v = []
    f = []
    for p in pts:
        b = len(v)
        v += list(p + sp * size)
        f += [
            [b + r * n + i, b + r * n + (i + 1) % n, b + (r + 1) * n + (i + 1) % n, b + (r + 1) * n + i]
            for r in range(len(levels) - 1)
            for i in range(n)
        ] + [[b + i for i in range(n)][::-1], [b + (len(levels) - 1) * n + i for i in range(n)]]
    v = np.array(v)
    return Part("beads", slot, v, f, F.weights(v), rough=0.25, weave=0)


def feather(base, reach=0.17, rise=0.20, width=0.020, droop=0.6, n=22, barbs=2):
    """A plume as (v,f): a tapering quill that climbs, leans back and nods over at the tip, with a vane frayed along both edges."""
    t = np.linspace(0, 1, n)
    path = (
        np.stack(
            [
                np.zeros(n) + 0.010 * np.sin(t * 2.2),
                rise * (t - 0.42 * droop * t**3.2),
                -reach * (0.18 * t + 0.82 * t**1.9),
            ],
            1,
        )
        + base
    )
    T = np.gradient(path, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.tile([1.0, 0, 0], (n, 1))
    N = np.cross(S, T)
    v = []
    f = []
    w = width * np.sin(np.pi * np.clip(0.10 + 0.86 * t, 0, 1)) ** 0.7 * (1 - 0.25 * t)
    for side in (-1, 1):
        o = len(v)
        for i in range(n):
            fray = 0.72 + 0.28 * ((i * 5 + (side > 0) * 3) % 7) / 6
            tip = path[i] + S[i] * side * w[i] * fray + T[i] * w[i] * 0.55 - N[i] * w[i] * 0.30
            mid = path[i] + S[i] * side * w[i] * 0.45 + T[i] * w[i] * 0.18 - N[i] * w[i] * 0.02
            v += [path[i] + N[i] * 0.0012, mid, tip]
        for i in range(n - 1):
            for k in (0, 1):
                q = [o + i * 3 + k, o + i * 3 + k + 1, o + i * 3 + k + 4, o + i * 3 + k + 3]
                f.append(q if side > 0 else q[::-1])
    q = np.linspace(0, 2 * np.pi, 7)[:-1]
    qv, qf = sweep(
        path, np.stack([np.cos(q) * 0.0016, np.sin(q) * 0.0016], 1), S, scale=np.stack([1.4 - 1.1 * t] * 2, 1)
    )
    o = len(v)
    v = np.concatenate([np.array(v), qv])
    return v, f + [[i + o for i in x] for x in qf]


def jewel(F, plume="white"):
    """Sarpech and kalgi: a jewelled plaque on the turban's front, tilted with it, holding a heron plume that sweeps back."""
    c, rx, rz, top = head_shape(F)
    P = []
    q = np.arange(16) / 16 * 2 * np.pi
    lean = np.radians(-20)
    turn = lambda p, o: (
        (np.asarray(p) - o) @ np.array([[1, 0, 0], [0, np.cos(lean), np.sin(lean)], [0, -np.sin(lean), np.cos(lean)]])
        + o
    )
    V = np.concatenate([p for p, _, _ in F.layers] + [F._turban])
    near = V[(np.abs(V[:, 0]) < 0.02) & (V[:, 1] > c[1] + 0.02) & (V[:, 1] < c[1] + 0.07) & (V[:, 2] > c[2])]
    z = near[:, 2].max()
    y = c[1] + 0.044
    o = np.array([0, y, z])

    def disc(x0, y0, rows, slot, **k):
        v, f = grid(
            [
                np.stack([x0 + np.cos(q) * r * 0.78, y + y0 + np.sin(q) * r * 1.2, np.full(16, z + h)], 1)
                for r, h in rows
            ]
        )
        f = f + [[(len(rows) - 1) * 16 + i for i in range(16)]]
        P.append(rigid(F, "jewel", slot, turn(v, o), f, "head", weave=0, **k))

    gold = dict(metal=0.95, rough=0.25)
    disc(0, 0, ((0.023, -0.010), (0.023, 0.002), (0.019, 0.005), (0.0145, 0.004)), "gold", **gold)
    disc(0, 0, ((0.013, 0.003), (0.011, 0.009), (0.004, 0.0115)), "red", rough=0.08)
    for i, (x0, y0, r) in enumerate(
        (
            (-0.030, -0.006, 0.012),
            (0.030, -0.006, 0.012),
            (-0.050, -0.010, 0.008),
            (0.050, -0.010, 0.008),
            (0, 0.030, 0.010),
        )
    ):
        disc(x0, y0, ((r, -0.010), (r, 0.001), (r * 0.7, 0.004)), "gold", **gold)
        disc(x0, y0, ((r * 0.55, 0.003), (r * 0.4, 0.007), (r * 0.1, 0.008)), "white" if i < 4 else "red", rough=0.12)
    base = turn(np.array([[0, y + 0.036, z - 0.002]]), o)[0]
    v, f = feather(base)
    P.append(rigid(F, "kalgi", plume, v, f, "head", weave=0.35, rough=0.7))
    v, f = feather(base + [0.004, 0, -0.004], reach=0.13, rise=0.155, width=0.014, droop=0.75)
    P.append(rigid(F, "kalgi", "dark", v, f, "head", weave=0.35, rough=0.7))
    return P


def hair_cap(F, line=0.0, length=0.012, bun=False, shells=1, slot="hair"):
    """Hair drawn smoothly over the skull (for heads mostly under cloth, or cropped short)."""
    v = F.v[:13380]
    W = F.B.W[:13380, F.bone("head")]
    c, rx, rz, top = head_shape(F)
    th = np.degrees(np.arctan2(np.abs(v[:, 0]), v[:, 2] - c[2]))
    low = (
        np.interp(
            th,
            [0, 30, 55, 75, 95, 120, 180],
            [c[1] + 0.020, c[1] + 0.014, c[1] - 0.004, c[1] - 0.040, c[1] - 0.030, c[1] - 0.060, c[1] - 0.095],
        )
        + line
    )
    k = np.clip((v[:, 1] - low) / 0.012, 0, 1) * (W > 0.5)
    ear = (np.abs(v[:, 0]) > rx * 0.93) & (v[:, 1] < c[1] - 0.004) & (v[:, 1] > c[1] - 0.075)
    k[ear] = 0
    n = normals(v, F.body_f)
    fs = [q for q in F.body_f if (k[q] > 0).any() and not ear[q].any()]
    P = []
    v0, f0, ids = compact(v, fs)
    H = np.zeros((len(v0), len(F.B.bones)))
    H[:, F.bone("head")] = 1
    a = np.arctan2(v0[:, 0], v0[:, 2] - c[2])
    for s in range(shells):
        t = (s + 1) / shells
        p = v0 + n[ids] * (length * t * k[ids])[:, None]
        q = Part("hair", slot, p, f0, H, uv=np.stack([a * 1.6, v0[:, 1] * 4], 1))
        q.cut = np.clip(1 - k[ids] * 1.0 + 0.55 * (t - 1 / shells), 0.02, 1.0)
        q.shade = np.full(len(p), 0.7 + 0.3 * t)
        P.append(q)
    return P


def over(F, under, name, slot, upto=0.72, low=None, by=0.009, **k):
    """A garment cut to lie on top of another: the same cloth, let out, ending part-way down the sleeve."""
    W = under.W
    v = under.v
    keep = np.ones(len(v), bool)
    for q in ("_l", "_r"):
        keep &= ~((F.is_arm(W, q) > 0.5) & (F.arm(v, q) > upto))
    if low is not None:
        keep &= v[:, 1] > low
    f = [q for q in under.f if keep[q].all()]
    v0, f0, ids = compact(v, f)
    b, _ = boundary(f0)
    w = smooth(v0, f0, 6, 0.5, b)
    w = w + normals(w, f0) * by
    # Wherever smoothing sank below the cloth beneath, bring it back out.
    n = normals(v0, f0)
    d = ((w - v0) * n).sum(1)
    w = w + n * np.maximum(0, by * 0.7 - d)[:, None]
    # Nobody sees the cloth beneath, except near the edges: leave it out rather than let it show through.
    deep = keep.copy()
    for q in ("_l", "_r"):
        deep &= ~((F.is_arm(W, q) > 0.5) & (F.arm(v, q) > upto - 0.10))
    f1 = [q for q in under.f if not deep[q].all()]
    N = len(v)
    under.v, under.f, at = compact(v, f1)
    for a, x in list(vars(under).items()):
        if a not in ("v", "f") and isinstance(x, np.ndarray) and x.ndim and len(x) == N:
            setattr(under, a, x[at])
    return Part(name, slot, w, f0, W[ids], **k)
