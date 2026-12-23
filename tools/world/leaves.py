"""Paints leaves.webp: one atlas of sprigs drawn leaf by leaf. Rows (v up): see CELLS."""

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CELLS = dict(
    neem=(0, 0, 512, 512),
    broad=(512, 0, 512, 512),
    palm=(0, 512, 256, 1024),
    cypress=(256, 512, 256, 512),
    mango=(512, 512, 512, 512),
    fig=(256, 1024, 512, 512),
    petal=(768, 1024, 256, 256),
    marigold=(768, 1280, 256, 256),
)
SIZE = (1024, 1536)
SS = 3
rng = np.random.default_rng(7)


def leaf(im, p, ang, length, width, col, shape="lance", fold=0.5, vein=True):
    """One leaf from its stalk at p, pointing along ang (radians, 0 = right, y down)."""
    n = 18
    t = np.linspace(0, 1, n)
    prof = dict(
        lance=np.sin(np.pi * t**0.8) ** 0.9 * (1 - 0.25 * t),
        oval=np.sin(np.pi * t**0.72) ** 0.75,
        heart=np.clip(np.sin(np.pi * t**0.55), 0, 1) ** 0.7
        * np.where(t > 0.72, np.clip((1 - t) / 0.28, 0, 1) ** 0.8, 1),
        needle=np.minimum(1, (1 - t) * 3) * np.minimum(1, t * 8 + 0.3),
    )[shape]
    prof = prof / prof.max()
    bend = rng.uniform(-0.35, 0.35)
    a = ang + bend * t
    x = p[0] + np.cumsum(np.cos(a)) * length / n
    y = p[1] + np.cumsum(np.sin(a)) * length / n
    nx, ny = -np.sin(a), np.cos(a)
    w = width * prof / 2
    d = ImageDraw.Draw(im)
    c = np.array(col, float)
    L = np.stack([x + nx * w, y + ny * w], 1)
    R = np.stack([x - nx * w, y - ny * w], 1)
    M = np.stack([x, y], 1)
    up = ny.mean() < 0
    for side, k in ((L, 1.10 if up else 0.80), (R, 0.80 if up else 1.10)):
        for i in range(n - 1):
            shade = k * (0.86 + 0.22 * t[i])
            d.polygon(
                [tuple(M[i]), tuple(M[i + 1]), tuple(side[i + 1]), tuple(side[i])],
                fill=tuple((c * shade).clip(0, 255).astype(int)) + (255,),
            )
    if vein:
        d.line(
            [tuple(q) for q in M[:-1]],
            fill=tuple((c * 1.28 + [8, 10, 4]).clip(0, 255).astype(int)) + (255,),
            width=max(1, int(width * 0.07)),
        )


def shadow(base, over, k=0.55, blur=10, off=6):
    """Lays `over` on `base` with a soft shade under it, so leaves sit one over another."""
    a = np.asarray(over)[..., 3]
    s = Image.fromarray(a).filter(ImageFilter.GaussianBlur(blur))
    s = np.roll(np.asarray(s, float) / 255, (off, off), (0, 1))
    b = np.asarray(base, float).copy()
    b[..., :3] *= (1 - k * s)[..., None]
    out = Image.fromarray(b.clip(0, 255).astype(np.uint8), "RGBA")
    out.alpha_composite(over)
    return out


def tone(base, dv=0.16, dh=10):
    v = 1 + rng.uniform(-dv, dv)
    return [
        base[0] * v + rng.uniform(-dh, dh),
        base[1] * v + rng.uniform(-dh, dh) * 0.6,
        base[2] * v + rng.uniform(-dh, dh) * 0.5,
    ]


def blank(w, h):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def neem():
    im = blank(512, 512)
    c = np.array([256, 300]) * SS
    for ring in range(3):
        for k in range(7):
            o = blank(512, 512)
            d = ImageDraw.Draw(o)
            a = k / 7 * 2 * np.pi + ring * 0.45 + rng.uniform(-0.2, 0.2)
            L = (235 - ring * 48) * SS * rng.uniform(0.85, 1.05)
            n = 9
            bend = rng.uniform(-0.5, 0.5) + 0.25 * np.cos(a)
            t = np.linspace(0.12, 1, n)
            an = a + bend * t
            X = c[0] + np.cumsum(np.cos(an)) * L / n
            Y = c[1] + np.cumsum(np.sin(an)) * L / n
            base = tone((96, 118, 52) if rng.random() < 0.8 else (140, 146, 66))
            d.line(list(zip(X, Y)), fill=(112, 104, 58, 255), width=3 * SS)
            for i in range(n):
                for s in (-1, 1):
                    leaf(
                        o,
                        (X[i], Y[i]),
                        an[i] + s * rng.uniform(0.75, 1.0) * (1 - 0.3 * t[i]),
                        (66 - 22 * abs(t[i] - 0.45)) * SS * rng.uniform(0.85, 1.1),
                        15 * SS,
                        tone(base, 0.1, 5),
                    )
            leaf(o, (X[-1], Y[-1]), an[-1], 52 * SS, 14 * SS, tone(base))
            im = shadow(im, o, 0.45, 8 * SS, 3 * SS)
    return im


def broad(shape="oval", base=(74, 104, 44), n=26, length=150, width=60, young=(128, 140, 60), size=512):
    im = blank(size, size)
    c = np.array([size / 2, size / 2]) * SS
    for i in range(n):
        o = blank(size, size)
        r = 1 - i / n
        a = i * 2.39996 + rng.uniform(-0.3, 0.3)
        st = r * size * 0.22 * SS
        p = c + np.array([np.cos(a), np.sin(a)]) * st
        q = p - np.array([np.cos(a), np.sin(a)]) * 24 * SS
        ImageDraw.Draw(o).line([tuple(q), tuple(p)], fill=(112, 100, 56, 255), width=3 * SS)
        leaf(
            o,
            p,
            a + rng.uniform(-0.35, 0.35),
            length * SS * rng.uniform(0.75, 1.08) * (0.65 + 0.35 * r),
            width * SS * rng.uniform(0.85, 1.1) * (0.7 + 0.3 * r),
            tone(base if rng.random() < 0.82 else young),
            shape,
        )
        im = shadow(im, o, 0.5, 9 * SS, 4 * SS)
    return im


def palm():
    w, h = 256, 1024
    im = blank(w, h)
    n = 58
    for layer in (0, 1):
        o = blank(w, h)
        for i in range(n):
            t = (i + 0.5) / n
            y = (h - 30 - t * (h - 70)) * SS
            sp = np.sin(np.pi * (0.14 + 0.78 * t)) ** 0.6
            for s in (-1, 1):
                a = -np.pi / 2 + s * (1.22 - 0.72 * t + rng.uniform(-0.09, 0.09))
                leaf(
                    o,
                    (w / 2 * SS, y),
                    a,
                    118 * sp * SS * rng.uniform(0.85, 1.05),
                    11 * SS,
                    tone((104, 122, 62) if layer else (84, 100, 48), 0.14, 6),
                    "needle",
                )
        ImageDraw.Draw(o).line(
            [(w / 2 * SS, (h - 4) * SS), (w / 2 * SS, 44 * SS)], fill=(150, 142, 84, 255), width=6 * SS
        )
        im = shadow(im, o, 0.4, 5 * SS, 2 * SS)
    return im


def cypress():
    w, h = 256, 512
    im = blank(w, h)
    for i in range(46):
        o = blank(w, h)
        t = i / 46
        side = rng.choice([-1, 1])
        y0 = (h - 12 - (1 - t) * h * 0.62 * rng.uniform(0.2, 1)) * SS
        x0 = (w / 2 + side * rng.uniform(0, 34)) * SS
        a = -np.pi / 2 + side * rng.uniform(0.05, 0.55)
        L = rng.uniform(150, 240) * SS * (0.7 + 0.3 * t)
        base = tone((58, 80, 46), 0.2, 6)
        m = 15
        X = x0 + np.cumsum(np.full(m, np.cos(a))) * L / m
        Y = y0 + np.cumsum(np.full(m, np.sin(a))) * L / m
        for k in range(m):
            for s in (-1, 1):
                leaf(
                    o,
                    (X[k], Y[k]),
                    a + s * 0.5,
                    34 * SS * (1 - 0.6 * k / m),
                    8 * SS,
                    tone(base, 0.12, 5),
                    "needle",
                    vein=False,
                )
        im = shadow(im, o, 0.45, 5 * SS, 2 * SS)
    return im


def flower(base, petals, rings, centre):
    im = blank(256, 256)
    c = np.array([128, 128]) * SS
    for r in range(rings):
        o = blank(256, 256)
        k = 1 - r / rings
        for i in range(petals):
            a = i / petals * 2 * np.pi + r * 0.5
            leaf(
                o,
                c + np.array([np.cos(a), np.sin(a)]) * 6 * SS,
                a,
                (108 * k + 10) * SS,
                (150 / petals * 3.0 * k + 10) * SS,
                tone(base, 0.10, 8),
                "oval",
                vein=False,
            )
        im = shadow(im, o, 0.35, 4 * SS, 1 * SS)
    d = ImageDraw.Draw(im)
    d.ellipse([c[0] - 9 * SS, c[1] - 9 * SS, c[0] + 9 * SS, c[1] + 9 * SS], fill=centre + (255,))
    return im


def leaves(sources, out):
    A = np.zeros((SIZE[1], SIZE[0], 4), float)
    for name, make in dict(
        neem=neem,
        broad=lambda: broad("heart", (92, 112, 48), 24, 150, 96, (150, 150, 70)),
        palm=palm,
        cypress=cypress,
        mango=lambda: broad("lance", (62, 88, 40), 34, 205, 44, (126, 92, 56)),
        fig=lambda: broad("oval", (66, 92, 40), 24, 150, 82, (120, 128, 62)),
        petal=lambda: flower((226, 226, 226), 7, 4, (230, 200, 110)),
        marigold=lambda: flower((236, 236, 236), 13, 6, (200, 190, 170)),
    ).items():
        x, y, w, h = CELLS[name]
        im = make().resize((w, h), Image.LANCZOS)
        a = np.asarray(im, float)
        al = a[..., 3:] / 255
        rgb = a[..., :3]
        mean = (rgb * al).sum((0, 1)) / al.sum()
        # Bleed leaf colour into the gaps so no edge ever shows the background.
        k = Image.fromarray(np.uint8((rgb * al).clip(0, 255))).filter(ImageFilter.GaussianBlur(10))
        wa = np.asarray(Image.fromarray(np.uint8(al[..., 0] * 255)).filter(ImageFilter.GaussianBlur(10)), float) / 255
        fill = np.where(wa[..., None] > 0.02, np.asarray(k, float) / np.maximum(wa[..., None], 0.02), mean)
        A[y : y + h, x : x + w, :3] = np.where(al > 0.5, rgb, fill)
        A[y : y + h, x : x + w, 3] = a[..., 3]
        print(name, "cover", round(float(al.mean()), 2), mean.astype(int))
    im = Image.fromarray(A.clip(0, 255).astype(np.uint8), "RGBA")
    im.save(out / "leaves.webp", quality=88, method=6, exact=True, alpha_quality=90)
