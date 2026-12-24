"""Triangle and quad soup: parts, normals, neighbours, sweeps and noise."""

import numpy as np
from scipy.sparse import csr_matrix


class Part:
    """slot: dye slot name. rough, metal, weave: surface. sway: name of the hanging bone group, or None."""

    def __init__(
        s, name, slot, v, f, W=None, rough=0.85, metal=0.0, weave=1.0, shade=None, smooth=True, uv=None, double=True
    ):
        s.name, s.slot, s.v, s.f = name, slot, np.asarray(v, float), [list(map(int, q)) for q in f]
        s.W = W
        s.rough, s.metal, s.weave = rough, metal, weave
        s.shade = np.ones(len(s.v)) if shade is None else np.asarray(shade, float)
        s.smooth = smooth
        s.uv = uv
        s.double = double
        s.extra = {}
        s.thin = False  # muslin and silk, which let light through


def compact(v, f):
    ids = sorted({i for q in f for i in q})
    r = {a: b for b, a in enumerate(ids)}
    return np.asarray(v)[ids], [[r[i] for i in q] for q in f], np.array(ids)


def normals(v, f):
    n = np.zeros_like(v)
    for q in f:
        a = np.zeros(3)
        for i in range(1, len(q) - 1):
            a += np.cross(v[q[i]] - v[q[0]], v[q[i + 1]] - v[q[0]])
        for i in q:
            n[i] += a
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def adjacency(n, f):
    a = [set() for _ in range(n)]
    for q in f:
        for i in range(len(q)):
            a[q[i]].add(q[(i + 1) % len(q)])
            a[q[(i + 1) % len(q)]].add(q[i])
    return a


def smooth(v, f, steps=4, k=0.5, fixed=None):
    adj = adjacency(len(v), f)
    r = [i for i, s in enumerate(adj) for _ in s]
    c = [j for s in adj for j in s]
    M = csr_matrix((np.ones(len(r)), (r, c)), (len(v), len(v)))
    d = np.maximum(np.asarray(M.sum(1)).ravel(), 1)[:, None]
    v = v.copy()
    for _ in range(steps):
        w = v + k * (M @ v / d - v)
        if fixed is not None:
            w[fixed] = v[fixed]
        v = w
    return v


def boundary(f):
    e = {}
    for q in f:
        for i in range(len(q)):
            k = tuple(sorted((q[i], q[(i + 1) % len(q)])))
            e[k] = e.get(k, 0) + 1
    return sorted({i for k, c in e.items() if c == 1 for i in k}), [k for k, c in e.items() if c == 1]


def loops(f):
    """Boundary edge loops as ordered vertex lists."""
    _, E = boundary(f)
    nb = {}
    for a, b in E:
        nb.setdefault(a, []).append(b)
        nb.setdefault(b, []).append(a)
    out = []
    seen = set()
    for s in nb:
        if s in seen:
            continue
        L = [s]
        seen.add(s)
        cur = s
        while True:
            n = [x for x in nb[cur] if x not in seen]
            if not n:
                break
            cur = n[0]
            seen.add(cur)
            L.append(cur)
        out.append(L)
    return out


def grid(rows, closed=True):
    """rows: list of (n,3) rings -> vertices and quads wound outward for rings turning front -> +x, top to bottom."""
    n = len(rows[0])
    v = np.concatenate(rows)
    f = []
    for r in range(len(rows) - 1):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            a, b, c, d = r * n + i, (r + 1) * n + i, (r + 1) * n + j, r * n + j
            f.append([a, b, c, d])
    return v, f


def sweep(path, section, up, scale=None, closed=False, twist=None):
    """Runs a 2D closed section (m,2) along a path (n,3); `up` (n,3) is the section's second axis."""
    path = np.asarray(path, float)
    n = len(path)
    T = np.gradient(path, axis=0)
    if closed:
        T = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    U = np.asarray(up, float)
    U = U - (U * T).sum(1, keepdims=True) * T
    U /= np.linalg.norm(U, axis=1, keepdims=True)
    S = np.cross(U, T)
    sec = np.asarray(section, float)
    m = len(sec)
    scale = np.ones((n, 2)) if scale is None else np.asarray(scale)
    out = []
    for i in range(n):
        p = sec * scale[i]
        if twist is not None:
            c, s = np.cos(twist[i]), np.sin(twist[i])
            p = p @ np.array([[c, s], [-s, c]])
        out.append(path[i] + p[:, :1] * S[i] + p[:, 1:] * U[i])
    v = np.concatenate(out)
    f = []
    for i in range(n if closed else n - 1):
        k = (i + 1) % n
        for a in range(m):
            b = (a + 1) % m
            f.append([i * m + a, i * m + b, k * m + b, k * m + a])
    if not closed:
        f.append(list(range(m))[::-1])
        f.append([(n - 1) * m + a for a in range(m)])
    return v, f


def noise1(x, seed=0, octaves=3):
    r = np.random.default_rng(seed)
    y = np.zeros_like(x, float)
    for o in range(octaves):
        k = 2**o
        y += np.sin(2 * np.pi * (x * k * r.uniform(0.8, 1.2) + r.random())) / k
    return y / 1.75


def pnoise(p, scale, seed=0):
    """Smooth 3D noise, about -1..1."""
    r = np.random.default_rng(seed)
    q = np.asarray(p) / scale
    y = np.zeros(len(q))
    for _ in range(6):
        d = r.normal(size=3)
        y += np.sin(q @ d * 2 + r.uniform(0, 6.28))
    return y / 2.4


def tris(f):
    return np.array([[q[0], q[i], q[i + 1]] for q in f for i in range(1, len(q) - 1)], np.uint32)
