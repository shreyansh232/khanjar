"""Helmet, mail curtain, plates, studs and quilting."""

import numpy as np

from figure import head_shape, rigid
from mesh import Part, grid, normals, sweep


def lathe(c, prof, n=36, rx=1.0, rz=1.0):
    """prof: (radius, y) top to bottom, turned about a vertical axis through c."""
    g = np.arange(n) / n * 2 * np.pi
    return grid([np.stack([c[0] + np.sin(g) * r * rx, np.full(n, y), c[2] + np.cos(g) * r * rz], 1) for r, y in prof])


def helmet(F, plume=True, nasal=True, lift=0.0, ribs=True):
    """Khula-khud: a fluted steel bowl with a gilt rim, spike, sliding nose bar and two plume sockets."""
    c, rx, rz, top = head_shape(F)
    P = []
    b = c[1] + 0.006 + lift
    H = top - b + 0.032
    prof = [(0.001, b + H + 0.004)] + [
        (np.sin(a) * 1.0, b + np.cos(a) ** 0.92 * H) for a in np.linspace(0.12, np.pi / 2, 16)
    ]
    g = np.arange(48) / 48 * 2 * np.pi
    rows = []
    for r, y in prof:
        k = 1 + (0.012 * np.abs(np.sin(g * 8)) if ribs else 0) * min(1, r * 1.6)
        rows.append(
            np.stack([np.sin(g) * (rx + 0.017) * r * k, np.full(48, y), c[2] + np.cos(g) * (rz + 0.017) * r * k], 1)
        )
    v, f = grid(rows)
    P.append(rigid(F, "bowl", "steel", v, f, "head", metal=0.9, rough=0.34, weave=0))
    rim = [(1.0, b + 0.014), (1.05, b + 0.012), (1.06, b - 0.002), (1.05, b - 0.012), (1.0, b - 0.014)]
    v, f = lathe([0, 0, c[2]], [(r, y) for r, y in rim], 48, rx + 0.017, rz + 0.017)
    P.append(rigid(F, "rim", "gold", v, f, "head", metal=0.9, rough=0.32, weave=0))
    v, f = lathe(
        [0, 0, c[2]],
        [
            (0.0005, b + H + 0.095),
            (0.004, b + H + 0.06),
            (0.006, b + H + 0.03),
            (0.014, b + H + 0.018),
            (0.012, b + H + 0.008),
            (0.030, b + H - 0.004),
        ],
        12,
    )
    P.append(rigid(F, "spike", "steel", v, f, "head", metal=0.9, rough=0.3, weave=0))
    if nasal:
        z = c[2] + rz + 0.028
        pts = np.array(
            [[0, b + 0.042, z - 0.006], [0, b + 0.016, z + 0.001], [0, b - 0.028, z + 0.004], [0, b - 0.064, z + 0.005]]
        )
        w = np.array([[0.5, 1], [0.6, 1], [0.9, 1], [1.5, 1]])
        v, f = sweep(
            pts,
            np.array([[-0.008, -0.002], [0.008, -0.002], [0.008, 0.002], [-0.008, 0.002]]),
            np.tile([0, 0, 1.0], (4, 1)),
            scale=w,
        )
        P.append(rigid(F, "nasal", "steel", v, f, "head", metal=0.9, rough=0.32, weave=0))
    if plume:
        for s in (-1, 1):
            x = s * (rx + 0.017) * 0.62
            z = c[2] + (rz + 0.017) * 0.80
            v, f = lathe([x, 0, z], [(0.002, b + 0.085), (0.006, b + 0.08), (0.006, b + 0.02), (0.004, b + 0.012)], 8)
            P.append(rigid(F, "socket", "gold", v, f, "head", metal=0.9, rough=0.35, weave=0))
            n = 9
            t = np.linspace(0, 1, n)
            path = np.stack([x + s * 0.02 * t, b + 0.08 + 0.12 * t - 0.03 * t**3, z - 0.05 * t**2], 1)
            v, f = sweep(
                path,
                np.array([[np.cos(a) * 0.016, np.sin(a) * 0.007] for a in np.linspace(0, 2 * np.pi, 9)[:-1]]),
                np.tile([1.0, 0, 0.2], (n, 1)),
                scale=np.stack([0.3 + 0.9 * np.sin(np.pi * np.clip(t * 0.9 + 0.05, 0, 1))] * 2, 1),
            )
            P.append(rigid(F, "plume", "dark", v, f, "head", weave=0.6))
    return P


def aventail(F, length=0.20, open_deg=62, lift=0.0, n=60, rows=9):
    """Curtain of mail from the helmet's rim to the shoulders, open at the face."""
    c, rx, rz, top = head_shape(F)
    b = c[1] - 0.002 + lift
    g = np.linspace(np.radians(open_deg) * 0.5, 2 * np.pi - np.radians(open_deg) * 0.5, n)
    out = []
    F.j["neck_01"][1]
    for k in range(rows):
        t = k / (rows - 1)
        y = b - t * length
        r = 1 + 0.10 * t + 0.75 * max(0, t - 0.62) ** 1.3
        z = 0.012 * t * np.sin(g * 9)
        out.append(
            np.stack(
                [
                    np.sin(g) * ((rx + 0.014) * r + z),
                    np.full(n, y) - 0.03 * max(0, t - 0.5) * np.abs(np.cos(g)),
                    c[2] - 0.012 * t + np.cos(g) * ((rz + 0.014) * r + z),
                ],
                1,
            )
        )
    v, f = grid(out, closed=False)
    T = np.repeat(np.arange(rows) / (rows - 1), n)
    W = np.zeros((len(v), len(F.B.bones)))
    h = np.clip((1 - T) / 0.75, 0, 1)
    h = h * h * (3 - 2 * h)
    W[:, F.bone("head")] = h
    W[:, F.bone("neck_01")] = (1 - h) * 0.7
    W[:, F.bone("spine_03")] = (1 - h) * 0.3
    return Part("aventail", "mail", v, f, W, metal=0.75, rough=0.5, weave=0)


def plates(F, y0, y1, slot="steel", trim="gold", half=(0.115, 0.105), lift=0.010):
    """Char-aina: breast and back plates strapped over the mail."""
    P = []
    n = 13
    m = 11
    c, g0, _ = F.ring((y0 + y1) / 2)
    for a, hw in ((0, half[0]), (np.pi, half[0])):
        side = abs(np.sin(a)) > 0.5
        Y0, Y1 = (y0 + 0.0, y1 - 0.075) if side else (y0, y1)
        rows = []
        for i in range(m):
            t = i / (m - 1)
            y = Y1 + (Y0 - Y1) * t
            _, gg, R = F.ring(y, centre=c)
            r = lambda q: np.interp(q % (2 * np.pi), np.r_[gg, 2 * np.pi], np.r_[R, R[0]])
            base = max(r(a), 0.09)
            w = hw * (1 - 0.12 * max(0, (t - 0.6) / 0.4) ** 2) if not side else hw
            x = np.linspace(-1, 1, n) * w
            ang = a + np.arctan2(x, base)
            rr = np.maximum(np.array([r(q) for q in ang]), base * 0.0) + lift + 0.004 * (1 - (x / w) ** 2)
            rows.append(np.stack([c[0] + np.sin(ang) * rr, np.full(n, y), c[2] + np.cos(ang) * rr], 1))
        G = np.array(rows)
        G = 0.5 * G + 0.5 * np.array(
            [
                np.stack(
                    [np.interp(np.arange(n), [0, n // 2, n - 1], G[i][[0, n // 2, n - 1], k]) for k in range(3)], 1
                )
                for i in range(m)
            ]
        )
        G += np.array([np.sin(a), 0, np.cos(a)]) * 0.006
        v, f = grid(list(G), closed=False)
        f = f if a == a else f
        P.append(
            Part(
                "plate",
                slot,
                v,
                f,
                np.repeat(F.weights(G[m // 2, n // 2][None], 12), len(v), 0),
                metal=0.9,
                rough=0.3,
                weave=0,
            )
        )
        e = np.concatenate([G[0], G[1:-1, -1], G[-1][::-1], G[1:-1, 0][::-1]])
        nn = np.tile([np.sin(a), 0.0, np.cos(a)], (len(e), 1))
        sec = np.array([[np.cos(t) * 0.006, np.sin(t) * 0.005] for t in np.linspace(0, 2 * np.pi, 7)[:-1]])
        v, f = sweep(e, sec, nn, closed=True)
        P.append(Part("plate_rim", trim, v, f, np.repeat(P[-1].W[:1], len(v), 0), metal=0.9, rough=0.35, weave=0))
        # A raised boss at the middle.
        ctr = G[m // 2, n // 2]
        o = np.array([np.sin(a), 0, np.cos(a)])
        u = np.array([np.cos(a), 0, -np.sin(a)])
        q = np.arange(16) / 16 * 2 * np.pi
        rg = [
            ctr + o * h + np.outer(np.cos(q) * r, u) + np.outer(np.sin(q) * r, [0, 1.0, 0])
            for r, h in ((0.030, 0.002), (0.027, 0.009), (0.012, 0.013), (0.001, 0.016))
        ]
        v, f = grid(rg)
        P.append(Part("boss", trim, v, f[::1], np.repeat(P[-2].W[:1], len(v), 0), metal=0.9, rough=0.35, weave=0))
    return P


def studs(F, y0, y1, rows=5, per=26, slot="gold", size=0.006):
    """Gilt nail-heads over quilting."""
    v = []
    f = []
    q = np.arange(6) / 6 * 2 * np.pi
    for k in range(rows):
        y = y0 + (y1 - y0) * k / (rows - 1)
        c, g, R = F.ring(y)
        for i in range(per):
            a = (i + 0.5 * (k % 2)) / per * 2 * np.pi
            r = np.interp(a, np.r_[g, 2 * np.pi], np.r_[R, R[0]]) + 0.002
            o = np.array([np.sin(a), 0, np.cos(a)])
            u = np.array([np.cos(a), 0, -np.sin(a)])
            ctr = np.array([c[0], y, c[2]]) + o * r
            b = len(v)
            v += list(ctr + np.outer(np.cos(q) * size, u) + np.outer(np.sin(q) * size, [0, 1.0, 0]))
            v.append(ctr + o * 0.004)
            f += [[b + j, b + (j + 1) % 6, b + 6] for j in range(6)]
    v = np.array(v)
    return Part("studs", slot, v, f, F.weights(v), metal=0.9, rough=0.35, weave=0)


def quilt(p, step=0.032, deep=0.0035, vertical=True):
    """Stitched channels: the cloth bellies between lines of running stitch."""
    v = p.v
    ang = np.arctan2(v[:, 0], v[:, 2])
    s = ang * 0.17 if vertical else v[:, 1]
    n = normals(v, p.f)
    arm = np.abs(v[:, 0]) > 0.23
    s = np.where(arm, v[:, 1] * 0.7 + v[:, 2], s)
    w = np.abs(np.sin(np.pi * s / step))
    p.v = v + n * (deep * (w**0.5 - 0.5))[:, None]
    p.shade = p.shade * (0.72 + 0.28 * np.clip(w * 2.2, 0, 1))
    return p
