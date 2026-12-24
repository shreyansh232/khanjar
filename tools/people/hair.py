"""Brows, lashes and beards, all from one small alpha picture."""

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

from makehuman import fit, proxy
from mesh import Part, compact, normals
from paths import asset, result
from skin import BLACK_ROOT, GREY_ROOT, paint_stubble

# ---------- hair: brows, lashes, beard shells, all from one small alpha texture
HAIR = {"brow": (0, 0.75, 0.5, 1.0), "lash": (0.5, 0.75, 1.0, 1.0), "strand": (0, 0, 1.0, 0.74)}


def hair_atlas(brow="eyebrow012", lash="eyelashes01"):
    S = 512
    O = np.zeros((S, S, 4), np.float32)
    r = np.random.default_rng(4)
    for k, p in (("brow", asset(f"eyebrows/{brow}/{brow}.png")), ("lash", asset(f"eyelashes/{lash}/{lash}.png"))):
        d = HAIR[k]
        im = Image.open(p).convert("RGBA").resize((int((d[2] - d[0]) * S), int((d[3] - d[1]) * S)), Image.LANCZOS)
        a = np.asarray(im, np.float32) / 255
        y0 = int((1 - d[3]) * S)
        x0 = int(d[0] * S)
        O[y0 : y0 + a.shape[0], x0 : x0 + a.shape[1], 3] = a[..., 3]
        O[y0 : y0 + a.shape[0], x0 : x0 + a.shape[1], :3] = 0.8
    h = int(0.74 * S)
    g = r.random((h // 2, S // 2))
    g = np.maximum(gaussian_filter(r.random((h, S)), (4, 0.55), mode="wrap"), 0)
    g = (g - g.min()) / (g.max() - g.min())
    rank = np.argsort(np.argsort(g.ravel())).reshape(g.shape) / g.size
    O[S - h :, :, 3] = rank
    O[S - h :, :, :3] = (0.55 + 0.45 * rank)[..., None]
    Image.fromarray((O * 255).astype(np.uint8), "RGBA").save(
        result("hair.webp"), quality=90, method=6, exact=True, alpha_quality=95
    )


def card_parts(F, brow="eyebrow012", lash="eyelashes01", brows=True, fine=False):
    out = []
    for k, p in (("brow", asset(f"eyebrows/{brow}/{brow}.mhclo")), ("lash", asset(f"eyelashes/{lash}/{lash}.mhclo"))):
        if k == "brow" and not brows:
            continue
        m = proxy(p)
        v0 = fit(m, F.v)
        d = HAIR[k]
        key = {}
        v = []
        uv = []
        fs = []
        for q, t in zip(m["f"], m["ft"]):
            r = []
            for i, j in zip(q, t):
                if (i, j) not in key:
                    key[(i, j)] = len(v)
                    v.append(v0[i])
                    uv.append(m["vt"][j] * [d[2] - d[0], d[3] - d[1]] + [d[0], d[1]])
                r.append(key[(i, j)])
            fs.append(r)
        W = np.zeros((len(v), len(F.B.bones)))
        W[:, F.bone("head")] = 1
        q = Part(k, "hair", v, fs, W, uv=np.array(uv))
        q.cut = np.full(len(v), 0.35)
        out.append(q)
    if fine:
        pluck(out[0])
    return out


def pluck(brow, thickness=0.72, lift=0.0030):
    """Makes a man's brows a woman's: narrower, higher, and arched towards the temple."""
    x = np.abs(brow.v[:, 0])
    t = (x - x.min()) / np.ptp(x)
    middle = np.poly1d(np.polyfit(t, brow.v[:, 1], 2))(t)
    arch = lift * (0.55 + np.sin(np.pi * np.clip(t * 1.15 - 0.15, 0, 1)) - 0.25 * t)
    brow.v[:, 1] = middle + (brow.v[:, 1] - middle) * thickness + arch
    brow.f = [q for q in brow.f if t[q].min() > 0.12]  # no stray hairs above the nose


def face_marks(F):
    v = F.v
    J = F.B.joints
    m = v[list(J["joint-mouth"])].mean(0) if "joint-mouth" in J else None
    h = v[:13380][F.B.W[:13380, F.bone("head")] > 0.5]
    mid = h[np.abs(h[:, 0]) < 0.006]
    front = mid[mid[:, 2] > mid[:, 2].max() - 0.06]
    nose = front[np.argmax(front[:, 2])]
    return m, nose, h


def beard(F, length=0.02, moustache=0.012, cheek=1.0, chin=1.0, shells=8, droop=0.55, slot="hair", neck=0.0, pts=0.0, grey=False):
    """Layered shells of strands over the jaw and lip. Lengths in metres; `cheek` 0..1 how high it grows; `pts` turns the tips of the moustache up."""
    m, nose, _ = face_marks(F)
    v = F.v[:13380]
    normals(v, F.body_f)
    x = np.abs(v[:, 0])
    y = v[:, 1]
    z = v[:, 2]
    ears = F.j["head"]
    th = np.degrees(np.arctan2(x, z - ears[2] - 0.01))
    face = F.B.W[:13380, F.bone("head")] > 0.45
    mouth_y = nose[1] - 0.040
    lip = mouth_y
    ss = lambda a, b, t: np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1))
    top = np.interp(
        th,
        [0, 14, 24, 40, 62, 80, 96, 110],
        [
            lip - 0.017,
            lip - 0.014,
            lip + 0.002,
            lip - 0.002 + 0.010 * cheek,
            lip + 0.004 + 0.016 * cheek,
            lip + 0.05,
            lip + 0.062,
            lip + 0.0,
        ],
    )
    low = np.interp(
        th, [0, 40, 80, 110], [nose[1] - 0.112 - neck, nose[1] - 0.108 - neck, nose[1] - 0.085 - neck, nose[1] - 0.06]
    )
    B = ss(0.016, -0.018, y - top) * ss(-0.012, 0.006, y - low) * ss(106, 84, th) * face
    # The moustache parts under the nose, is fullest a finger's width out and thins to a point past the corner of the mouth.
    under = np.interp(x, [0, 0.02, 0.03, 0.042], [lip + 0.0065, lip + 0.0045, lip + 0.0005, lip - 0.006])
    over = np.interp(
        x,
        [0, 0.008, 0.02, 0.03, 0.042],
        [nose[1] - 0.0135, nose[1] - 0.0125, nose[1] - 0.0165, lip + 0.0075, lip - 0.001],
    )
    M = (
        ss(-0.0025, 0.003, y - under)
        * ss(0.003, -0.004, y - over)
        * ss(0.043, 0.034, x)
        * (1 - 0.6 * np.exp(-((x / 0.0035) ** 2)))
        * (z > nose[2] - 0.055)
        * face
        * (moustache > 0)
    )
    L = B * length * (1 + (chin - 1) * ss(0.045, 0.0, x) * ss(lip - 0.02, lip - 0.05, y))
    L *= 1 - 0.75 * ss(62, 92, th)
    L = np.maximum(L, M * moustache)
    mask = np.maximum(B, M * 1.0)
    paint_stubble(F, np.maximum(B * 0.92, M * 0.6), root=GREY_ROOT if grey else BLACK_ROOT)
    key = mask > 0.03
    fs = [q for q in F.body_f if key[q].any()]
    bv, bf, ids = compact(v, fs)
    bf2 = bf
    tree = cKDTree(v[ids])
    d, i = tree.query(bv, k=3)
    w = 1 / np.maximum(d, 1e-4) ** 2
    w /= w.sum(1, keepdims=True)
    L = (L[ids][i] * w).sum(1)
    mk = (mask[ids][i] * w).sum(1)
    Mm = (M[ids][i] * w).sum(1)
    N = normals(bv, bf2)
    out = []
    down = np.array([0, -1.0, 0.12])
    ang = np.arctan2(bv[:, 0], bv[:, 2] - ears[2])
    uv = np.stack([ang * 2.4, 0.01 + 0.72 * (bv[:, 1] - bv[:, 1].min()) / max(0.17, np.ptp(bv[:, 1]))], 1)
    side = np.sign(bv[:, 0])[:, None] * np.array([1.0, -0.25, 0.0])
    W = np.zeros((len(bv), len(F.B.bones)))
    W[:, F.bone("head")] = 1
    for k in range(shells):
        t = (k + 0.35) / shells
        dirn = N * (1 - droop * t) + (down * (1 - Mm[:, None]) + side * Mm[:, None] * 1.1) * droop * t * 1.25
        p = bv + dirn * (L * t)[:, None] + N * 0.0016
        q = Part("beard", slot, p, bf2, W, uv=uv + [0.13 * k, 0])
        q.cut = np.clip(1.02 - mk * (1 - 0.80 * t**1.1) * (1 - 0.25 * np.clip(Mm, 0, 1)), 0.02, 1.02)
        q.shade = np.full(len(p), 0.45 + 0.55 * t)
        out.append(q)
    return out
