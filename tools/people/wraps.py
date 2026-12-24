"""Cloth wound about a person: turban, scarf, shawl, ribbons and hems."""

import numpy as np
from scipy.interpolate import splev, splprep
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

from cloth import drape
from figure import head_shape, rigid
from mesh import Part, adjacency, grid, normals, smooth, sweep


def turban(
    F,
    slot="turban",
    turns=6,
    height=0.115,
    bulk=0.032,
    tilt=0.20,
    tail=0.42,
    crown="main",
    cap=None,
    over=0.004,
    band=None,
    seed=2,
):
    """Cloth wound round the head: each pass is a flattened, creased roll laid over the last at its own slant."""
    c, rx, rz, top = head_shape(F)
    rng = np.random.default_rng(seed)
    parts = []
    Wh = np.zeros((1, len(F.B.bones)))
    Wh[0, F.bone("head")] = 1
    n = 80
    m = 20
    th = np.arange(m) / m * 2 * np.pi
    for k in range(turns):
        t = k / max(1, turns - 1)
        y = c[1] - 0.012 + t * height * 0.72
        s = np.sqrt(max(0.12, 1 - (max(0, y - c[1]) / (top - c[1] + 0.055)) ** 2.2))
        g = np.arange(n) / n * 2 * np.pi + rng.random()
        slant = tilt * (1 if k % 2 else -1) * (1 - 0.45 * t) + rng.uniform(-0.03, 0.03)
        lean = 0.22 * (1 - 0.6 * t)
        b = bulk * (1 - 0.28 * t) * rng.uniform(0.92, 1.08)
        r = 1 + 0.012 * np.sin(3 * g + rng.random() * 6)
        px = np.sin(g) * (rx * s + over + b * 0.45) * r
        pz = np.cos(g) * (rz * s + over + b * 0.45) * r
        path = np.stack([c[0] + px, y + px * slant + pz * lean + 0.004 * np.sin(2 * g + k), c[2] + pz], 1)
        up = np.tile([0, 1.0, 0], (n, 1)) + np.stack([px, np.zeros(n), pz], 1) * (-2.2 * t)
        # Creases run along the roll: a pinched, uneven outline that drifts as it goes round.
        sec = np.stack([np.cos(th) * b * 0.62, np.sin(th) * b * 1.02], 1)
        v, f = sweep(path, sec, up, closed=True)
        v = v.reshape(n, m, 3)
        ctr = path[:, None]
        w1 = th * 5 + g[:, None] * 1.3 + k + 0.5 * np.sin(g[:, None] * 2 + k)
        crease = (
            1.07
            - 0.27 * (1 - np.abs(np.sin(w1 * 0.5))) ** 2.5
            - 0.13 * (1 - np.abs(np.sin(th * 4.5 - g[:, None] * 1.7 + k * 2))) ** 3
        )
        v = (ctr + (v - ctr) * crease[..., None]).reshape(-1, 3)
        parts.append(Part("turban", slot, v, f, np.repeat(Wh, len(v), 0)))
    # The crown inside the rolls.
    rings = []
    g = np.arange(40) / 40 * 2 * np.pi
    for i in range(9):
        a = i / 8 * np.pi / 2
        rings.append(
            np.stack(
                [
                    c[0] + np.sin(g) * (rx + 0.012) * np.sin(a) * 0.93 * (1 + 0.02 * np.sin(g * 9)),
                    np.full(40, c[1] + 0.03 + (top - c[1] + height * 0.24) * np.cos(a) * 0.94),
                    c[2] + np.cos(g) * (rz + 0.012) * np.sin(a) * 0.93 * (1 + 0.02 * np.sin(g * 9)),
                ],
                1,
            )
        )
    v, f = grid(rings)
    parts.append(Part("turban_cap", cap or slot, v, f, np.repeat(Wh, len(v), 0)))
    if band:
        g = np.arange(n) / n * 2 * np.pi
        y = c[1] + 0.012
        r = bulk * 1.02
        path = np.stack(
            [np.sin(g) * (rx + over + r), y - np.cos(g) * (rz) * 0.10 + 0.0 * g, c[2] + np.cos(g) * (rz + over + r)], 1
        )
        v, f = sweep(
            path, np.stack([np.cos(th) * 0.004, np.sin(th) * 0.010], 1), np.tile([0, 1.0, 0], (n, 1)), closed=True
        )
        parts.append(Part("turban_band", band, v, f, np.repeat(Wh, len(v), 0), metal=0.7, rough=0.35, weave=0))
    if tail:
        nu, nt = 13, 18
        rows = []
        x = np.linspace(-0.5, 0.5, nu)
        for i in range(nt):
            t = i / (nt - 1)
            w = 0.05 + 0.07 * min(1, t * 2.5)
            z = c[2] - (rz + bulk * 0.9) - 0.012 - 0.035 * np.sin(min(1, t * 1.6) * np.pi / 2) + 0.02 * t
            y = c[1] + 0.02 - tail * t
            rows.append(
                np.stack(
                    [
                        c[0] + 0.012 + x * w,
                        np.full(nu, y) - np.abs(x) * 0.012 * (t > 0.95),
                        z + np.sin(x * 2 * np.pi * 1.8) * 0.011 * (1 - 0.3 * t) + 0.006 * np.sin(t * 8),
                    ],
                    1,
                )
            )
        v, f = grid(rows, closed=False)
        f = [q[::-1] for q in f]
        p = Part("turban_tail", slot, v, f, np.repeat(Wh, len(v), 0))
        p.extra = dict(t=np.repeat(np.arange(nt) / (nt - 1), nu))
        p.sway = "tail"
        parts.append(p)
    return parts


def scarf(F, slot="main", bulk=0.022, turns=3, y=0.0, wide=0.03, seed=5):
    """Loose cloth round the neck and over the collar."""
    np.random.default_rng(seed)
    parts = []
    ny = F.j["neck_01"][1]
    n = 64
    m = 12
    th = np.arange(m) / m * 2 * np.pi
    for k in range(turns):
        yy = ny + 0.012 + y + k * 0.021
        _c, g, _R = None, np.arange(n) / n * 2 * np.pi, None
        q = F.tv[(np.abs(F.tv[:, 1] - (yy - 0.0)) < 0.02) & (np.abs(F.tv[:, 0]) < 0.12)]
        cz = (q[:, 2].min() + q[:, 2].max()) / 2
        rx = np.abs(q[:, 0]).max()
        rz = (q[:, 2].max() - q[:, 2].min()) / 2
        rx = min(rx, 0.085 - 0.004 * k)
        rz = min(rz, 0.085)
        b = bulk * (1 - 0.16 * k)
        px = np.sin(g) * (rx + b * 0.55 + wide * (1 - k / turns))
        pz = np.cos(g) * (rz + b * 0.55 + wide * 0.8 * (1 - k / turns))
        path = np.stack([px, yy - 0.030 * np.cos(g) * (1.2 - k * 0.2) + 0.006 * np.sin(3 * g + k * 2), cz + pz], 1)
        up = np.tile([0, 1.0, 0], (n, 1))
        sec = np.stack([np.cos(th) * b * 0.8, np.sin(th) * b], 1)
        v, f = sweep(path, sec, up, closed=True)
        v = v.reshape(n, m, 3)
        cr = 1 + 0.16 * np.sin(th * 3 + g[:, None] * 2 + k) + 0.08 * np.sin(th * 6 - g[:, None] * 3 + k)
        v = (path[:, None] + (v - path[:, None]) * cr[..., None]).reshape(-1, 3)
        W = F.weights(v)
        parts.append(Part("scarf", slot, v, f, W))
    return parts


def shawl(
    F,
    slot="second",
    front=0.20,
    back=0.44,
    over=0.012,
    frames=45,
    n=96,
    rows=20,
    open_front=False,
    trim="trim",
    neck=0.075,
    shrink=-0.02,
    seed=4,
    edge=0.05,
    sides=1.0,
    scoop=0.0,
):
    """A cloth laid round the shoulders: cut as a deep collar, longer behind, and left to fall.

    `scoop`: how much lower it lies at the throat than at the nape, so that it never comes up over a chin that sinks.
    """
    ny = F.j["neck_01"][1]
    q = F.tv[(np.abs(F.tv[:, 1] - ny) < 0.02) & (np.abs(F.tv[:, 0]) < 0.12)]
    cz = (q[:, 2].min() + q[:, 2].max()) / 2
    g = np.arange(n) / n * 2 * np.pi
    rings = []
    sh = abs(F.j["upperarm_l"][0]) + 0.06
    for k in range(rows):
        t = k / (rows - 1)
        drop = (front + (back - front) * (0.5 - 0.5 * np.cos(g)) ** 1.3) * (
            sides + (1 - sides) * np.abs(np.cos(g)) ** 1.5
        )
        s = t * (drop + 0.18)
        rx = neck + np.minimum(s, sh - neck + 0.03) + np.maximum(0, s - (sh - neck + 0.03)) * 0.25
        rz = neck * 0.95 + np.minimum(s, 0.13) + np.maximum(0, s - 0.13) * 0.22
        throat = scoop * np.maximum(np.cos(g), 0) ** 1.5 * (1 - t) ** 2
        y = ny + 0.055 - throat - np.minimum(s, 0.16) * 0.42 * (1 - 0.0 * np.abs(np.sin(g))) - np.maximum(0, s - 0.16) * 0.95
        fold = 0.012 * t * np.sin(g * 13 + 2 * np.sin(g * 3 + seed))
        rings.append(
            np.stack(
                [np.sin(g) * (rx + fold), y + 0.05 * np.abs(np.sin(g)) * t * (t < 0.5), cz + np.cos(g) * (rz + fold)], 1
            )
        )
    v, f = grid(rings)
    pin = np.zeros(len(v))
    pin[:n] = 1
    pin[n : 2 * n] = 0.5
    v = drape(v, f, F.solid(), pin, frames, shrink=shrink, mass=0.28, bend=0.35, gap=over * 0.5, friction=12)
    v = smooth(v, f, 1, 0.3)
    v = v + normals(v, f) * 0.002
    W = F.weights(v, 12)
    adj = adjacency(len(v), f)
    r = [i for i, s in enumerate(adj) for _ in s]
    c = [j for s in adj for j in s]
    M = csr_matrix((np.ones(len(r)), (r, c)), (len(v), len(v)))
    d = np.asarray(M.sum(1))
    for _ in range(10):
        W = 0.4 * W + 0.6 * (M @ W) / d
    # Over the shoulder blades it lies loose and goes a little with the arm: an elbow drawn back would come through a cloth that only knew the spine.
    N = normals(v, f)
    rear = np.clip((-N[:, 2] + 0.1) / 0.6, 0, 1)
    beside = np.clip((np.abs(v[:, 0]) - 0.08) / 0.10, 0, 1)
    v = v + N * (0.010 * beside * rear)[:, None]
    for q, sign in (("_l", 1), ("_r", -1)):
        k = 0.25 * beside * np.maximum(rear, 0.35) * (v[:, 0] * sign > 0)
        W = W * (1 - k)[:, None]
        W[:, F.B.bones.index("upperarm" + q)] += k
    p = Part("shawl", slot, v, f, W / W.sum(1, keepdims=True))
    T = np.repeat(np.arange(rows) / (rows - 1), n)
    if trim:
        p.slots = np.where((T > 1 - edge * 1.6) & (T < 1 - edge * 0.35), trim, slot)
    return p


def ribbon(
    F, pts, width=0.022, thick=0.004, slot="trim", lift=0.003, layer=-1, metal=0.0, weave=1.0, n=60, name="ribbon"
):
    """A flat band laid on the outermost cloth along a path of rough points."""
    V = np.concatenate([v for v, _, _ in F.layers[1:]]) if len(F.layers) > 1 else F.tv
    N = np.concatenate([normals(v, f) for v, f, _ in F.layers[1:]]) if len(F.layers) > 1 else F.tn
    tr = cKDTree(V)
    pts = np.asarray(pts, float)
    tck, _ = splprep(pts.T, s=0, k=min(3, len(pts) - 1))
    p = np.array(splev(np.linspace(0, 1, n), tck)).T
    d, i = tr.query(p, k=6)
    w = 1 / np.maximum(d, 0.003) ** 2
    w /= w.sum(1, keepdims=True)
    c = (V[i] * w[..., None]).sum(1)
    nn = (N[i] * w[..., None]).sum(1)
    nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    np.array([0.25, 0.5, 0.25])
    for _ in range(3):
        c[1:-1] = 0.25 * c[:-2] + 0.5 * c[1:-1] + 0.25 * c[2:]
        nn[1:-1] = 0.25 * nn[:-2] + 0.5 * nn[1:-1] + 0.25 * nn[2:]
    c = c + nn * (lift + thick / 2)
    sec = np.array(
        [
            [-0.5 * width, -0.5 * thick],
            [0.5 * width, -0.5 * thick],
            [0.5 * width, 0.5 * thick],
            [-0.5 * width, 0.5 * thick],
        ]
    )
    v, f = sweep(c, sec, nn)
    return Part(name, slot, v, f, F.weights(v), metal=metal, weave=weave)


def on_ring(F, y, ang, out=0.0):
    c, g, R = F.ring(y)
    k = int(round((ang % (2 * np.pi)) / (2 * np.pi) * len(g))) % len(g)
    return np.array([c[0] + np.sin(ang) * (R[k] + out), y, c[2] + np.cos(ang) * (R[k] + out)])


def hem(p, slot="trim", lo=0.90, hi=0.975):
    """Dyes a band near a skirt's edge."""
    t = p.extra["t"]
    p.slots = np.where((t > lo) & (t < hi), slot, p.slot)


def turra(F, slot="turban", edge="trim", side=1):
    """The tied end of the cloth: a pleated fan standing up behind the ear from a small knot."""
    c, rx, rz, top = head_shape(F)
    nu, nt = 25, 10
    o = np.array([side * (rx + 0.030), c[1] + 0.035, c[2] - rz * 0.55])
    u = np.array([side * 0.35, 0, -0.94])
    u /= np.linalg.norm(u)
    out = np.array([side * 0.94, 0, 0.35])
    rows = []
    x = np.linspace(-1, 1, nu)
    for i in range(nt):
        t = i / (nt - 1)
        a = x * np.radians(38) * min(1, t * 3)
        r = 0.012 + 0.125 * t
        rows.append(
            o
            + np.outer(np.sin(a) * r + x * 0.008, u)
            + np.outer(np.cos(a) * r, [0, 1.0, 0])
            + np.outer(np.abs(((x * 5) % 1) - 0.5) * 0.022 * (0.3 + t) + 0.02 * t * t, out)
        )
    v, f = grid(rows, closed=False)
    T = np.repeat(np.arange(nt) / (nt - 1), nu)
    p = rigid(F, "turra", slot, v, f, "head")
    p.slots = np.where((T > 0.8) & (T < 0.97), edge, slot)
    q, g = np.mgrid[0:7, 0:10]
    th = q / 6 * np.pi
    ph = g / 10 * 2 * np.pi
    k = (
        np.stack([np.sin(th) * np.cos(ph) * 0.017, np.cos(th) * 0.02, np.sin(th) * np.sin(ph) * 0.019], -1).reshape(
            -1, 3
        )
        * (1 + 0.2 * np.sin(ph.ravel() * 3))[:, None]
    )
    kv, kf = grid([k[i * 10 : (i + 1) * 10] for i in range(7)])
    return [p, rigid(F, "turra_knot", slot, kv + o, [x[::-1] for x in kf], "head")]


def ribbon_round(F, turban_points, slot="gold", up=0.022, width=0.010):
    """A gold band following the turban's own bulges, dipping to the brow."""
    c, rx, rz, top = head_shape(F)
    n = 80
    g = np.arange(n) / n * 2 * np.pi
    V = turban_points
    th = np.arctan2(V[:, 0], V[:, 2] - c[2])
    r = np.hypot(V[:, 0], V[:, 2] - c[2])
    y = c[1] + up - 0.016 * np.cos(g)
    R = np.array(
        [
            np.quantile(
                r[(np.abs((th - a + np.pi) % (2 * np.pi) - np.pi) < 0.12) & (np.abs(V[:, 1] - h) < 0.012)], 0.97
            )
            for a, h in zip(g, y)
        ]
    )
    k = np.array([0.1, 0.2, 0.4, 0.2, 0.1])
    R = np.convolve(np.r_[R[-2:], R, R[:2]], k, "valid") + 0.002
    path = np.stack([np.sin(g) * R, y, c[2] + np.cos(g) * R], 1)
    o = np.stack([np.sin(g), np.zeros(n), np.cos(g)], 1)
    v, f = sweep(
        path,
        np.array([[-0.5 * width, -0.0015], [0.5 * width, -0.0015], [0.5 * width, 0.0015], [-0.5 * width, 0.0015]]),
        o,
        closed=True,
    )
    return rigid(F, "turban_band", slot, v, f, "head", metal=0.9, rough=0.3, weave=0)
