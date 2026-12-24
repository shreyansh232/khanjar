"""The skin sheet (two of Makehuman's blended and toned, with the eyes in a corner) and the bare parts it covers."""

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

from makehuman import fit, proxy
from mesh import Part, normals
from paths import asset, result

# ---------- skin
RECTS = [  # source rect in MakeHuman's UV (u0,v0,u1,v1), destination in ours
    ((0.62, 0.14, 1.0, 0.86), (0, 0, 0.54, 1.0)),
    ((0.42, 0, 0.80, 0.14), (0.55, 0, 1.0, 0.166)),
    ((0, 0, 0.32, 0.14), (0.55, 0.17, 0.95, 0.345)),
    ((0, 0.14, 0.62, 0.98), (0.55, 0.35, 1.0, 0.96)),
    ((0.80, 0, 1.0, 0.14), (0.96, 0.17, 1.0, 0.2)),
]


def atlas_uv(uvf):
    c = uvf.mean(0)
    for s, d in RECTS:
        if s[0] <= c[0] <= s[2] and s[1] <= c[1] <= s[3]:
            return np.array([d[0], d[1]]) + (uvf - [s[0], s[1]]) / np.array([s[2] - s[0], s[3] - s[1]]) * np.array(
                [d[2] - d[0], d[3] - d[1]]
            )
    return uvf * 0.02 + [0.97, 0.18]


#: Parts of the sheet no garment leaves bare, and the maker's label (x0,y0,x1,y1 from the top left).
BLANK = [(0.12, 0.46, 0.66, 0.70), (0.97, 0.75, 1.0, 1.0)]


#: Where the eyes go: in the blank left by the belly, large enough to be looked into from a hand's breadth.
EYE = (0.72, 0.47, 0.885, 0.635)


PAINTED = [None]


def skin_texture(name, light, dark, mix, size=1024, tone=(1, 1, 1), eye="brown"):
    load = lambda p: np.asarray(Image.open(p).convert("RGB").resize((2048, 2048)), np.float32) / 255
    a = load(light) ** 2.2
    b = load(dark) ** 2.2
    t = np.exp((1 - mix) * np.log(a + 0.002) + mix * np.log(b + 0.002))
    t = t * np.array(tone)
    out = np.zeros((size, size, 3), np.float32) + t[1200, 1200]
    plain = np.median(t[1180:1230, 1000:1300].reshape(-1, 3), 0)
    for x0, y0, x1, y1 in BLANK:
        t[int(y0 * 2048) : int(y1 * 2048), int(x0 * 2048) : int(x1 * 2048)] = plain
    im = Image.fromarray((np.clip(t, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    O = Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    for s, d in RECTS[::-1]:
        c = im.crop((int(s[0] * 2048), int((1 - s[3]) * 2048), int(s[2] * 2048), int((1 - s[1]) * 2048)))
        w, h = int((d[2] - d[0]) * size + 0.5), int((d[3] - d[1]) * size + 0.5)
        O.paste(c.resize((w, h), Image.LANCZOS), (int(d[0] * size + 0.5), int((1 - d[3]) * size + 0.5)))
    e = dark_iris(Image.open(asset(f"eyes/materials/{eye}_eye.png")).convert("RGB"))
    w = int((EYE[2] - EYE[0]) * size)
    O.paste(e.resize((w, w), Image.LANCZOS), (int(EYE[0] * size), int((1 - EYE[3]) * size)))
    O.save(result(f"{name}_skin.webp"), quality=86, method=6)
    PAINTED[0] = (name, O)
    return O


def dark_iris(im):
    """The maker's brown is a wine red under a warm sun; Agra's eyes are the brown of coffee."""
    a = np.asarray(im, np.float32) / 255
    iris = np.clip((0.42 - a[..., 1]) / 0.16, 0, 1)[..., None]
    light = (0.55 * a[..., 0] + 0.45 * a[..., 1])[..., None]
    return Image.fromarray(
        (np.clip(a * (1 - iris) + iris * light * np.array([1.12, 0.70, 0.42]), 0, 1) * 255).astype(np.uint8)
    )


def on_sheet(F, mask, size, blur):
    """A value per vertex of the body, spread over the skin sheet."""
    M = np.zeros((size, size), np.float32)
    for q, t in zip(F.body_f, F.body_ft):
        if mask[q].max() < 0.02:
            continue
        U = atlas_uv(F.B.vt[t]) * [size, size]
        U[:, 1] = size - U[:, 1]
        for tri in ((0, 1, 2), (0, 2, 3)) if len(q) == 4 else ((0, 1, 2),):
            p = U[list(tri)]
            m = mask[np.array(q)[list(tri)]]
            x0, y0 = np.floor(p.min(0) - 1).astype(int)
            x1, y1 = np.ceil(p.max(0) + 1).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, size - 1), min(y1, size - 1)
            X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
            if abs(d) < 1e-6:
                continue
            b = ((X - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (Y - p[0, 1])) / d
            c = ((p[1, 0] - p[0, 0]) * (Y - p[0, 1]) - (X - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
            k = (b >= -0.08) & (c >= -0.08) & (b + c <= 1.08)
            v = m[0] * (1 - b - c) + m[1] * b + m[2] * c
            w = M[y0 : y1 + 1, x0 : x1 + 1]
            w[k] = np.maximum(w[k], v[k])
    return gaussian_filter(M, blur)


def repaint(change):
    """Changes the sheet painted last; `change` gets it in linear light."""
    name, O = PAINTED[0]
    a = change((np.asarray(O, np.float32) / 255) ** 2.2)
    O = Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    O.save(result(f"{name}_skin.webp"), quality=88, method=6)
    PAINTED[0] = (name, O)


#: The root of a hair under the skin, in linear light: black, and gone grey.
BLACK_ROOT = (0.030, 0.021, 0.016)
GREY_ROOT = (0.34, 0.31, 0.28)


def paint_stubble(F, mask, strength=0.62, root=BLACK_ROOT):
    """Shadow of the shaven or short hair under a beard, painted on the skin so its edge fades into the cheek hair by hair."""
    S = PAINTED[0][1].width
    M = on_sheet(F, mask, S, 2.2)
    r = np.random.default_rng(7)
    hairs = gaussian_filter(r.random((S, S)), (1.5, 0.5))
    hairs = (hairs - hairs.min()) / (hairs.max() - hairs.min())
    rank = np.argsort(np.argsort(hairs.ravel())).reshape(S, S) / S**2
    k = np.clip(M * strength + np.clip((M * 1.05 - rank) * 4, 0, 1) * 0.38 * M**0.5, 0, 0.94)[..., None]
    repaint(lambda a: a * (1 - k) + np.array(root) * k)


def lips(F, nose):
    """Height and depth of where the lips meet, and how far either reaches: from the two fullest points below the nose."""
    v = F.v[:13380]
    middle = v[(np.abs(v[:, 0]) < 0.0006) & (v[:, 2] > nose[2] - 0.035)]

    def fullest(most, least):
        p = middle[(middle[:, 1] < nose[1] - least) & (middle[:, 1] > nose[1] - most)]
        return p[np.argmax(p[:, 2])]

    upper, lower = fullest(0.025, 0.016), fullest(0.042, 0.030)
    return (upper[1] + lower[1]) / 2, min(upper[2], lower[2]), (upper[1] - lower[1]) / 2 + 0.005


def paint_kohl_and_lips(F, lids, nose):
    """Kohl along the lids (`lids`: points on their edge) and lips red from betel, both in fashion at every age."""
    v = F.v[:13380]
    S = PAINTED[0][1].width
    d, _ = cKDTree(lids).query(v)
    kohl = on_sheet(F, np.clip(1.5 - d / 0.0024, 0, 1), S, 0.8)[..., None] * 0.8
    height, depth, half = lips(F, nose)
    front = v[:, 2] > depth - 0.022
    away = np.hypot(v[:, 0] / 0.028, (v[:, 1] - height) / half)
    red = on_sheet(F, np.clip((1.0 - away) * 3.5, 0, 1) * front, S, 1.2)[..., None] * 0.75
    coal = np.array([0.012, 0.010, 0.010])
    repaint(lambda a: a * (1 - red + red * [1.02, 0.50, 0.48]) * (1 - kohl) + coal * kohl)


def _inside(uv):
    """Gums, tongue socket and the like, by where they lie on the sheet."""
    x, y = uv[0], 1 - uv[1]
    return (
        (x < 0.155 and 0.355 < y < 0.46)
        or (0.25 < x < 0.44 and 0.635 < y < 0.835 and not (x < 0.36 and y > 0.80))
        or (0.75 < x < 0.93 and y > 0.855)
    )


def skin_parts(F, keep):
    """Visible skin (keep(points) per vertex) with atlas UVs, split where the UVs are."""
    out = []
    k = keep(F.v[:13380])
    f = [(q, t) for q, t in zip(F.body_f, F.body_ft) if k[q].all() and not _inside(F.B.vt[t].mean(0))]
    W = F.B.W
    key = {}
    v = []
    uv = []
    w = []
    fs = []
    nn = normals(F.v[:13380], F.body_f)
    no = []
    for q, t in f:
        U = atlas_uv(F.B.vt[t])
        r = []
        for i, u in zip(q, U):
            kk = (i, round(u[0], 5), round(u[1], 5))
            if kk not in key:
                key[kk] = len(v)
                v.append(F.v[i])
                uv.append(u)
                w.append(W[i])
                no.append(nn[i])
            r.append(key[kk])
        fs.append(r)
    p = Part("skin", "skin", v, fs, np.array(w), uv=np.array(uv))
    p.n = np.array(no)
    out.append(p)
    e = proxy(asset("eyes/high-poly/high-poly.mhclo"))
    ev = fit(e, F.v)
    uvs = e["vt"] * [EYE[2] - EYE[0], EYE[3] - EYE[1]] + [EYE[0], EYE[1]]
    key = {}
    v = []
    uv = []
    fs = []
    ids = []
    for q, t in zip(e["f"], e["ft"]):
        if (e["vt"][t].mean(0) * [1, -1] + [0, 1] > [0.84, 0.84]).all():
            continue  # the clear cornea, which would hide the iris
        r = []
        for i, j in zip(q, t):
            if (i, j) not in key:
                key[(i, j)] = len(v)
                v.append(ev[i])
                uv.append(uvs[j])
                ids.append(i)
            r.append(key[(i, j)])
        fs.append(r)
    W1 = np.zeros((len(v), len(F.B.bones)))
    W1[:, F.bone("head")] = 1
    p = Part("eyes", "skin", v, fs, W1, uv=np.array(uv))
    p.gloss = 0.12
    out.append(p)
    return out
