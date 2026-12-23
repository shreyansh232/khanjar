"""Garments cut from a body's own measurements: coat, skirt, trousers, sash, shoes, arm guards."""

import numpy as np

from cloth import drape, subdivide
from mesh import Part, boundary, compact, grid, noise1, normals, pnoise, smooth, sweep


def _shell(F, keep, loose, sub=1, relax=6):
    """A copy of the under-suit where keep(vertex) holds, pushed out by loose(points, weights)."""
    v, f, ids = compact(F.tv, [q for q in F.tf if keep[q].all()])
    W = F.tW[ids]
    n = normals(v, f)
    v = v + n * loose(v, W)[:, None]
    if sub:
        v, f = subdivide(v, f, sub)
    b, _ = boundary(f)
    return smooth(v, f, relax, 0.5, b), f


def coat(
    F,
    waist,
    collar=0.02,
    cuff=1.93,
    loose=0.012,
    sleeve=0.016,
    slot="main",
    frames=30,
    seam=True,
    shrink=-0.05,
    sim=True,
    armhole=None,
):
    """Fitted bodice and sleeves, waist to neck, with the slack that gathers at elbow, armpit and waist."""
    W = F.tW
    neck = F.j["neck_01"][1] + collar
    aL, aR = F.is_arm(W, "_l"), F.is_arm(W, "_r")
    hi = armhole if armhole is not None else cuff
    keep = (F.tv[:, 1] > waist - 0.05) & (F.is_leg(W, "_l") + F.is_leg(W, "_r") < 0.5) & (F.tv[:, 1] < neck + 0.03)
    for a, s in ((aL, "_l"), (aR, "_r")):
        keep &= ~((a > 0.5) & (F.arm(F.tv, s) > hi + 0.05))

    def push(p, w):
        l, r = F.is_arm(w, "_l"), F.is_arm(w, "_r")
        t = np.maximum(np.where(l > 0.5, F.arm(p, "_l"), -1), np.where(r > 0.5, F.arm(p, "_r"), -1))
        arm = np.maximum(l, r)
        return loose * (1 - arm) + arm * (sleeve * np.clip(1.25 - 0.55 * np.clip(t, 0, 2), 0.3, 1.2) + 0.002)

    v, f = _shell(F, keep, push)
    if sim:
        W2 = F.weights(v)
        b, _ = boundary(f)
        pin = np.zeros(len(v))
        pin[b] = 1
        pin[v[:, 1] < waist + 0.01] = 1
        for s in ("_l", "_r"):
            pin[(F.is_arm(W2, s) > 0.5) & (F.arm(v, s) > hi - 0.12)] = 0.8
        pin[(v[:, 1] > neck - 0.02)] = 1
        v = drape(v, f, F.solid(), pin, frames, shrink=shrink, mass=0.2, bend=0.25, gap=0.003)
        v = smooth(v, f, 1, 0.35)
    v = v + normals(v, f) * 0.001
    return Part("coat", slot, v, f, F.weights(v))


def skirt(
    F,
    waist,
    length,
    flare,
    slot="main",
    gathers=22,
    depth=0.02,
    frames=45,
    n=144,
    rows=26,
    sim=True,
    over=0.012,
    legs=None,
    open_front=0.0,
    shrink=0.0,
):
    """A full skirt set into the waist, gathered, falling to `length` below it."""
    c, g, R = F.ring(waist, n)
    R = R + over
    np.random.default_rng(3)
    ph = noise1(g / (2 * np.pi), 5) * 1.4
    out = []
    hipc = [F.ring(waist - d, n, centre=c)[2] + over + 0.004 for d in np.linspace(0, min(length, 0.22), 6)]
    for k in range(rows):
        t = k / (rows - 1)
        y = waist - t * length
        hip = hipc[min(5, int(t * length / 0.22 * 5))] if t * length < 0.22 else hipc[5]
        amp = depth * min(1, t * 3.5) * (0.6 + 0.8 * t)
        fold = np.sin(g * gathers + ph * gathers * 0.12) + 0.45 * np.sin(g * gathers * 0.5 + ph * 5)
        r = np.maximum(R + flare * t**0.85, hip) + amp * fold
        out.append(np.stack([c[0] + np.sin(g) * r, np.full(n, y), c[2] + np.cos(g) * r], 1))
    v, f = grid(out)
    if sim:
        pin = np.zeros(len(v))
        pin[: n * 2] = 1
        v = drape(v, f, F.solid(), pin, frames, mass=0.3, bend=0.5, gap=0.006, friction=4, shrink=shrink)
        v = smooth(v, f, 1, 0.3)
    p = Part("skirt", slot, v, f, None)
    t = np.repeat(np.arange(rows) / (rows - 1), n)
    a = np.tile(g, rows)
    W = np.zeros((len(v), len(F.B.bones)))
    W[:, F.bone("pelvis")] = 1
    p.W = W
    p.extra = dict(t=t, a=a, n=n, rows=rows, waist=waist, length=length)
    p.sway = "skirt"
    return p


def paijama(F, waist, slot="pale", loose=0.03, ankle=0.07, churi=0.006, frames=0):
    """Drawstring trousers: full at the thigh, close at the calf with the cloth pushed up in rings above the ankle."""
    W = F.tW
    F.is_leg(W, "_l") + F.is_leg(W, "_r")
    keep = (F.tv[:, 1] < waist + 0.03) & (F.tv[:, 1] > ankle) & (F.is_arm(W, "_l") + F.is_arm(W, "_r") < 0.3)
    knee = F.j["calf_l"][1]

    def push(p, w):
        h = np.clip((p[:, 1] - knee + 0.1) / 0.35, 0, 1)
        return 0.006 + loose * h**1.2

    v, f = _shell(F, keep, push, 1, 5)
    n = normals(v, f)
    y = v[:, 1]
    band = np.clip((knee - 0.02 - y) / 0.22, 0, 1)
    ang = np.arctan2(v[:, 0] - np.sign(v[:, 0]) * 0.17, v[:, 2])
    v = (
        v
        + n
        * (churi * band * (np.sin(y * 2 * np.pi / 0.024 + 1.3 * np.sin(ang * 2) + pnoise(v, 0.05, 3) * 1.8) + 0.2))[
            :, None
        ]
    )
    v = v + n * (pnoise(v * [1, 0.45, 1], 0.045, 9) * 0.004 * np.clip((y - knee + 0.05) / 0.2, 0, 1))[:, None]
    return Part("paijama", slot, v, f, F.weights(v))


def sash(
    F,
    y,
    height=0.14,
    slot="sash",
    over=0.034,
    turns=5,
    ends=((0.35, 0.5, 0.13), (0.55, 0.42, 0.11)),
    border="gold",
    seed=1,
):
    """A long cloth wound round the waist, its folds riding over each other, two ends hanging at one side."""
    n = 120
    parts = []
    m = 30
    ys = np.linspace(height / 2, -height / 2, m)
    rings = []
    for k, dy in enumerate(ys):
        c, g, R = F.ring(y + dy, n)
        t = k / (m - 1)
        wrap = (
            t * turns + 0.35 * np.sin(g + 0.6) + 0.18 * np.sin(2 * g + 1.1) + 0.05 * noise1(g / (2 * np.pi), seed + 3)
        )
        ridge = np.abs(np.sin(np.pi * wrap)) ** 0.6
        belly = np.sin(np.pi * np.clip(t, 0.02, 0.98)) ** 0.45
        r = R + over * 0.35 + belly * (over * 0.75 + 0.011 * ridge) + 0.0015 * noise1(g * 3 + k, seed)
        yy = y + dy + 0.012 * np.sin(g * 1 + 2.2) + 0.004 * np.sin(3 * g)
        rings.append(np.stack([c[0] + np.sin(g) * r, yy, c[2] + np.cos(g) * r], 1))
    v, f = grid(rings)
    W = F.weights(v)
    parts.append(Part("sash", slot, v, f, W))
    c, g, R = F.ring(y, n)
    # The knot, then the hanging ends fanning out of it.
    a0 = ends[0][0] if ends else 0.3
    k = int(a0 / (2 * np.pi) * n) % n
    pos = np.array([c[0] + np.sin(a0) * (R[k] + over * 1.5), y + 0.005, c[2] + np.cos(a0) * (R[k] + over * 1.5)])
    u, vv = np.mgrid[0:9, 0:12]
    th = u / 8 * np.pi
    ph = vv / 12 * 2 * np.pi
    s = np.stack([np.sin(th) * np.cos(ph) * 0.034, np.cos(th) * 0.03, np.sin(th) * np.sin(ph) * 0.026], -1).reshape(
        -1, 3
    )
    s *= (1 + 0.18 * np.sin(ph.ravel() * 3 + th.ravel() * 2))[:, None]
    kv, kf = grid([s[i * 12 : (i + 1) * 12] for i in range(9)])
    if ends:
        parts.append(Part("knot", slot, kv + pos, [q[::-1] for q in kf], np.repeat(F.weights(pos[None]), len(kv), 0)))
    for e, (ang, length, width) in enumerate(ends):
        nu, nt = 17, 24
        k = int(ang / (2 * np.pi) * n) % n
        rows = []
        for i in range(nt):
            t = i / (nt - 1)
            w = width * (0.35 + 0.65 * min(1, t * 2.2))
            x = np.linspace(-0.5, 0.5, nu)
            fold = np.sin(x * 2 * np.pi * 2.5 + e) * 0.012 * (1 - 0.45 * t) + np.sin(x * 9 + e * 2) * 0.004
            out = R[k] + over * 1.2 + 0.012 + 0.05 * t + 0.022 * e
            cx = c[0] + np.sin(ang) * out
            cz = c[2] + np.cos(ang) * out
            side = np.array([np.cos(ang), 0, -np.sin(ang)])
            outv = np.array([np.sin(ang), 0, np.cos(ang)])
            rows.append(
                np.array([cx, y - 0.01 - length * t, cz])
                + x[:, None] * w * side
                + (fold + 0.006 * np.sin(t * 7 + x * 2))[:, None] * outv
            )
        ev, ef = grid(rows, closed=False)
        np.ones(len(ev))
        p = Part("sash_end", slot, ev, ef, np.repeat(F.weights(pos[None] * 0 + [[0, y, 0]]), len(ev), 0))
        T = np.repeat(np.arange(nt) / (nt - 1), nu)
        X = np.tile(np.abs(np.linspace(-1, 1, nu)), nt)
        p.extra = dict(t=T, x=X, border=border)
        p.sway = "sash"
        p.slots = np.where((T > 0.86) | (X > 0.86), border, slot)
        parts.append(p)
    return parts


def shoes(F, slot="leather", toe=0.022, tall=0.075, trim="gold", sole="sole", loose=0.005):
    """Leather jutti lofted heel to toe over the whole foot: a plain upper, a stitched rim, a flat sole, a toe that curls up."""
    parts = []
    W0 = F.B.W[:13380]
    for s in ("_l", "_r"):
        sel = (F.is_leg(W0, s) > 0.5) & (F.v[:13380, 1] < 0.14)
        p = F.v[:13380][sel]
        a, b = F.j["foot" + s], F.j["ball" + s]
        d = (b - a) * [1, 0, 1]
        d /= np.linalg.norm(d)
        side = np.array([d[2], 0, -d[0]])
        u = (p - a) @ d
        w = (p - a) @ side
        low = p[:, 1] < 0.09
        u0, u1 = u[low].min(), u[low].max()
        L = u1 - u0
        n = 26
        ts = np.r_[0, 0.02, 0.06, np.linspace(0.12, 0.9, 12), 0.95, 0.985, 1.0]
        hw = []
        mid = []
        top = []
        for t in ts:
            m = low & (np.abs(u - (u0 + t * L)) < 0.012)
            q = w[m]
            hw.append((q.max() - q.min()) / 2 if m.sum() > 3 else 0)
            mid.append((q.max() + q.min()) / 2 if m.sum() > 3 else 0)
            top.append(min(tall, p[np.abs(u - (u0 + t * L)) < 0.012][:, 1].max()))
        fit = lambda y, d_: np.polyval(np.polyfit(ts, y, d_), ts)
        hw = fit(hw, 4) + loose
        mid = fit(mid, 3)
        top = np.minimum(fit(top, 4) + loose, tall + 0.01)
        end = np.sqrt(np.clip(1 - np.clip((ts - 0.80) / 0.215, 0, 1) ** 2.4, 0, 1))
        heel = np.sqrt(np.clip(1 - np.clip((0.07 - ts) / 0.075, 0, 1) ** 2, 0, 1))
        hw = hw * end * heel + 0.002
        top = np.maximum(top * (0.25 + 0.75 * end) * (0.86 + 0.14 * heel), 0.012)
        lift = toe * np.clip((ts - 0.78) / 0.22, 0, 1) ** 2.2
        g = np.arange(n) / n * 2 * np.pi
        rows = []
        for i, t in enumerate(ts):
            c = np.cos(g)
            q = np.sin(g)
            x = np.sign(c) * np.abs(c) ** 0.75 * hw[i]
            y = np.where(q > 0, np.abs(q) ** 0.8 * top[i], 0.0) + 0.010
            pt = a + d * (u0 + t * L + (0.014 * np.clip((t - 0.93) / 0.07, 0, 1)))
            rows.append(np.stack([pt[0] + side[0] * (x + mid[i]), y + lift[i], pt[2] + side[2] * (x + mid[i])], 1))
        v, f = grid(rows)
        f = [x[::-1] for x in f] if _inward(v, f) else f
        parts.append(Part("shoe", slot, v, f, F.weights(v, 3), rough=0.48, weave=0))
        sec = []
        for h, k in ((0.012, 1.04), (0.0, 1.04)):
            sec.append(
                np.concatenate(
                    [
                        [
                            a[0] + d[0] * (u0 + t * L) + side[0] * (e * hw[i] * k + mid[i]),
                            h + lift[i],
                            a[2] + d[2] * (u0 + t * L) + side[2] * (e * hw[i] * k + mid[i]),
                        ]
                        for e in (1, -1)
                        for i, t in (list(enumerate(ts)) if e > 0 else list(enumerate(ts))[::-1])
                    ]
                ).reshape(-1, 3)
            )
        sv, sf = grid(sec)
        m = len(sec[0])
        sf += [[m + i, m + i + 1, 2 * m - 2 - i, 2 * m - 1 - i] for i in range(m // 2 - 1)]
        parts.append(Part("sole", sole, sv, sf, F.weights(sv, 3), rough=0.85, weave=0))
        # Piping where the upper is cut away for the instep.
        k = int(np.argmin(np.abs(ts - 0.50)))
        arc = rows[k][: n // 2 + 1]
        rows[2][: n // 2 + 1]
        rim = np.concatenate([arc + [0, 0.001, 0]])
        th = np.linspace(0, 2 * np.pi, 7)[:-1]
        rv, rf = sweep(
            rim, np.stack([np.cos(th) * 0.003, np.sin(th) * 0.003], 1), np.tile(d + [0, 0.01, 0], (len(rim), 1))
        )
        parts.append(Part("shoe_rim", trim, rv, rf, F.weights(rv, 3), rough=0.4, metal=0.6, weave=0))
    return parts


def _inward(v, f):
    c = v.mean(0)
    n = normals(v, f)
    return ((v - c) * n).sum() < 0


def vambrace(F, side, slot="leather", a=1.30, b=1.86, over=0.004, trim="gold", straps=3, bulge=0.0):
    """A hide guard laced round the forearm, over whatever sleeve is there."""
    e, h = F.j["lowerarm" + side], F.j["hand" + side]
    ax = h - e
    L = np.linalg.norm(ax)
    ax /= L
    u = np.cross(ax, [0, 0, 1.0])
    u /= np.linalg.norm(u)
    w = np.cross(ax, u)
    n = 28
    parts = []
    g = np.arange(n) / n * 2 * np.pi
    P = np.concatenate([v[F.is_arm(F.weights(v, 2), side) > 0.5] for v, _, _ in F.layers])
    al = (P - e) @ ax / L
    P = P[(al > a - 1.15) & (al < b - 0.9)]
    al = (P - e) @ ax / L
    body = F.tv[F.is_arm(F.tW, side) > 0.5]
    bl = (body - e) @ ax / L
    T = np.linspace(a - 1.05, b - 0.95, 9)
    C = np.array([(body[np.abs(bl - t) < 0.08] - e - np.outer(bl[np.abs(bl - t) < 0.08] * L, ax)).mean(0) for t in T])
    cf = np.polyfit(T, C, 1)
    centre = lambda t: e + ax * t * L + cf[0] * t + cf[1]
    R = np.array(
        [
            [
                np.quantile(x, 0.9) if len(x) > 2 else np.nan
                for x in [
                    (
                        ((P - e - np.outer(al * L, ax) - (cf[0] * t + cf[1])) @ np.array([u, w]).T)
                        @ [np.cos(k), np.sin(k)]
                    )[np.abs(al - t) < 0.06]
                    for k in (0, np.pi / 2, np.pi, 1.5 * np.pi)
                ]
            ]
            for t in T
        ]
    )
    R = np.stack([(R[:, 0] + R[:, 2]) / 2, (R[:, 1] + R[:, 3]) / 2], 1)
    rf = [np.polyfit(T, R[:, k], 1) for k in (0, 1)]

    def ring(t, x):
        ru, rw = (np.polyval(rf[k], t) + over + x for k in (0, 1))
        return centre(t) + np.outer(np.cos(g) * ru, u) + np.outer(np.sin(g) * rw, w)

    ts = np.linspace(a - 1, b - 1, 10)
    prof = (
        [(ts[0], -0.008), (ts[0], 0.002)]
        + [(t, 0.002 + bulge * np.sin(np.pi * i / 9)) for i, t in enumerate(ts)]
        + [(ts[-1], 0.002), (ts[-1], -0.008)]
    )
    flip = np.linalg.det(np.stack([ax, u, w])) < 0

    def add(name, sl, rings, **k):
        v, f = grid(rings)
        f = [x[::-1] for x in f] if flip else f
        parts.append(Part(name, sl, v, f, F.weights(v), **k))

    add("vambrace", slot, [ring(t, x) for t, x in prof], rough=0.5, weave=0)
    for i in range(straps):
        t = ts[0] + (ts[-1] - ts[0]) * (i + 0.5) / straps
        k = 0.008 / L
        add(
            "strap",
            "strap",
            [ring(t - k, 0.001), ring(t - k, 0.0055), ring(t + k, 0.0055), ring(t + k, 0.001)],
            rough=0.42,
            weave=0,
        )
    for t in (ts[0], ts[-1]):
        k = 0.004 / L
        add(
            "vtrim",
            trim,
            [ring(t - k, -0.002), ring(t - k, 0.0055), ring(t + k, 0.0055), ring(t + k, -0.002)],
            rough=0.38,
            metal=0.7,
            weave=0,
        )
    return parts
