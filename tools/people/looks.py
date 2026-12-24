"""How each kind of person is dressed: soldier, townsman, porter, woman."""

import numpy as np
from scipy.spatial import cKDTree

from armour import aventail, helmet, plates, quilt, studs
from assemble import assemble
from chains import skirt_chains, skirt_weights, strip_chain, strip_weights
from figure import Figure
from finery import beads, dhoti, hair_cap, jewel, over, veil
from garments import coat, paijama, sash, shoes, skirt, vambrace
from hair import beard, card_parts, face_marks
from makehuman import Base
from paths import asset, result
from skin import paint_kohl_and_lips, skin_parts, skin_texture
from thinning import thin, thin_uv, tuck
from wraps import hem, on_ring, ribbon, ribbon_round, scarf, shawl, turban, turra

SA = {"caucasian": 0.60, "asian": 0.20, "african": 0.20}


def skin(kind, mix, tone=(0.94, 1.0, 1.05)):
    age, g = kind.split("_")
    pick = lambda r: sorted(asset(f"skins/{age}_{r}_{g}").glob("*diffuse*.png"))[0]
    return pick("caucasian"), pick("african"), mix, tone


#: Triangles near the camera: a guard is fought at arm's length, a passer-by is walked past.
GUARD = dict(garment=11000, skin=3500, hair=2300)


PASSER = dict(garment=6200, skin=2500, hair=1400)


class Look:
    def __init__(s, name, targets, sk, faces={}):
        s.name = name
        s.B = Base()
        m = dict(targets)
        m.update(faces)
        s.F = Figure(s.B, m)
        s.P = []
        s.chains = []
        s.bones = list(s.B.bones)
        skin_texture(name, sk[0], sk[1], sk[2], tone=sk[3])
        s.sk = None
        s.wy = s.F.j["spine_01"][1] + 0.055
        s.ny = s.F.j["neck_01"][1]

    def add(s, x, worn=False):
        x = x if isinstance(x, list) else [x]
        if worn:
            s.F.wear(*x)
        s.P += x
        return x[0]

    def hang(s, sk, segs=2):
        ch = skirt_chains(s.F, sk, 8, segs)
        s.chains += ch
        s.bones += [f"{c.name}_{i}" for c in ch for i in range(len(c.pts))]
        s.sk = (sk, ch, segs)

    def finish(
        s,
        hands=1.88,
        bare_arms=False,
        bare_legs=False,
        bare_chest=False,
        lod=0.13,
        thins={},
        skin_ratio=1.0,
        budget=None,
        fine_brows=False,
    ):
        F, B = s.F, s.B
        ny = s.ny

        def keep(v):
            W = B.W[: len(v)]
            k = (v[:, 1] > ny - (0.45 if bare_chest else 0.03)) & ((np.abs(v[:, 0]) < 0.12) | bare_chest)
            for q in ("_l", "_r"):
                k |= (F.is_arm(W, q) > 0.5) & (F.arm(v, q) > (-0.5 if bare_arms is True else bare_arms or hands))
            if bare_legs:
                k |= v[:, 1] < F.j["calf_l"][1] + 0.12
            return k

        sk = skin_parts(F, keep)
        if skin_ratio < 1:
            sk[0] = thin_uv(sk[0], skin_ratio)
        s.P += sk + card_parts(F, fine=fine_brows)
        i = 0
        for p in [p for p in s.P if p.name == "sash_end"]:
            c = strip_chain(F, p, f"sash{i}", "pelvis")
            s.chains.append(c)
            s.bones += [f"sash{i}_{k}" for k in range(3)]
            i += 1
        t = [p for p in s.P if p.name == "turban_tail"]
        if t:
            s.chains.append(strip_chain(F, t[0], "tail", "head"))
            s.bones += [f"tail_{k}" for k in range(3)]
        one = lambda b, n: np.eye(len(B.bones))[[B.bones.index(b)] * n]
        i = 0
        if s.sk:
            skirt_weights(F, s.sk[0], s.sk[1], s.bones, s.sk[2])
        for p in s.P:
            if p.name == "sash_end":
                strip_weights(p, f"sash{i}", one("pelvis", len(p.v)), s.bones)
                i += 1
            if p.name == "turban_tail":
                strip_weights(p, "tail", one("head", len(p.v)), s.bones)
        s.P = [thin(p, thins[p.name]) if p.name in thins else p for p in s.P]
        assemble(result(f"{s.name}.glb"), F, s.P, s.chains, lod=lod, budget=budget)


def soldier(
    name,
    targets,
    sk,
    mail=False,
    plate=False,
    helm=False,
    quilted=False,
    length=0.52,
    flare=0.15,
    beardy=(0.022, 0.014),
    tail=0.0,
    turns=6,
    height=0.105,
    faces={},
    cuffs=True,
    sash_h=0.12,
):
    L = Look(name, targets, sk, faces)
    F = L.F
    wy = L.wy
    ny = L.ny
    pj = L.add(paijama(F, wy, "legs"), 1)
    ct = coat(F, wy)
    if quilted:
        quilt(ct)
    L.add(ct, 1)
    if mail:  # a mail shirt over the coat: short sleeves, skirt split off by the sash
        L.add(over(F, ct, "mailshirt", "mail", metal=0.75, rough=0.45, weave=0), 1)
    if plate:
        L.add(plates(F, wy + 0.09, ny - 0.10))
    if quilted:
        L.add(studs(F, wy + 0.05, ny - 0.10, 6, 28))
    s = skirt(F, wy, length, flare, gathers=18, slot="main")
    if quilted:
        quilt(s, step=0.045, deep=0.004)
    hem(s, "trim", 0.93, 0.98)
    L.add(s)
    L.hang(s)
    F.wear(s)
    L.add(sash(F, wy - 0.012, height=sash_h, over=0.018, ends=((-0.62, 0.36, 0.11), (-0.85, 0.44, 0.09))))
    L.add(shoes(F))
    if cuffs:
        for q in ("_l", "_r"):
            L.add(vambrace(F, q, slot="steel" if plate else "leather", a=1.34 if plate else 1.4, straps=2))
    if plate:
        for p in L.P:
            if p.name == "vambrace":
                p.metal, p.rough = 0.9, 0.32
    if helm:
        L.add(helmet(F))
        L.add(aventail(F))
    else:
        L.add(turban(F, "turban", turns=turns, height=height, tail=tail, seed=len(name)))
        L.add(scarf(F, "second", bulk=0.017, turns=2, wide=0.012))
    L.P += beard(F, length=beardy[0], moustache=beardy[1], shells=6)
    tuck(pj, s)
    L.finish(
        thins=dict(paijama=0.25, coat=0.35 if (mail or plate) else 0.5, mailshirt=0.5), skin_ratio=0.55, budget=GUARD
    )
    return L


def townsman(
    name,
    targets,
    sk,
    length=0.60,
    flare=0.16,
    shawled=None,
    beardy=(0.014, 0.012),
    faces={},
    tail=0.0,
    turns=6,
    height=0.105,
    trim_hem=True,
    sashed=True,
    jew=False,
    open_=None,
    chest=0,
    seed=2,
    skirt_slot="main",
    grey=False,
):
    L = Look(name, targets, sk, faces)
    F = L.F
    wy = L.wy
    ny = L.ny
    pj = L.add(paijama(F, wy, "legs"), 1)
    L.add(coat(F, wy), 1)
    s = skirt(F, wy, length, flare, gathers=24 if jew else 19)
    if trim_hem:
        hem(s, "trim", 0.94, 0.98)
    L.add(s)
    L.hang(s)
    L.add(
        ribbon(
            F,
            [
                on_ring(F, wy + 0.03, 0.55),
                on_ring(F, wy + 0.17, 0.42),
                on_ring(F, ny - 0.16, 0.25),
                on_ring(F, ny - 0.07, -0.05),
                np.array([-0.055, ny + 0.02, 0.05]),
            ],
            0.018,
            0.003,
            "trim",
            name="placket",
        )
    )
    F.wear(s)
    if sashed:
        L.add(
            sash(
                F,
                wy - 0.012,
                height=0.12,
                over=0.016,
                ends=((0.10, 0.46, 0.13), (0.34, 0.40, 0.11)) if jew else ((0.62, 0.38, 0.10),),
            )
        )
    L.add(shoes(F, toe=0.035 if jew else 0.022))
    if shawled:
        cloth = L.add(shawl(F, "second", front=shawled[0], back=shawled[1], scoop=0.05 if jew else 0), 1)
    if jew:
        for string in (beads(F, ny - 0.12, 0.11, fine=True), beads(F, ny - 0.12, 0.17, 0.004, "gold", fine=True)):
            lie_on(string, cloth)
            L.add(string)
    tb = turban(F, "turban", turns=turns, height=height, tail=tail, seed=seed)
    L.add(tb)
    if jew:
        F._turban = np.concatenate([p.v for p in tb])
        L.add(jewel(F))
        L.add(turra(F))
        L.add(ribbon_round(F, F._turban))
    elif not tail:
        L.add(turra(F, edge="turban"))
    L.P += beard(F, length=beardy[0], moustache=beardy[1], shells=6, slot="hair", grey=grey)
    tuck(pj, s)
    L.finish(
        thins=dict(paijama=0.25, coat=0.5) if jew else dict(paijama=0.25, coat=0.5),
        skin_ratio=1.0 if jew else 0.6,
        budget=None if jew else PASSER,
    )
    return L


def lie_on(piece, cloth):
    """Moves a small piece with the cloth beneath it. Tied to the body itself it would stand off when the shoulders turn."""
    far, i = cKDTree(cloth.v).query(piece.v, k=40)
    share = np.exp(-((far / 0.02) ** 2) / 2) + 1e-9
    piece.W = np.einsum("pk,pkb->pb", share / share.sum(1, keepdims=True), cloth.W[i])


def porter(name, targets, sk, faces={}):
    L = Look(name, targets, sk, faces)
    F = L.F
    wy = L.wy - 0.02
    L.P += dhoti(F, wy, length=0.68)
    c = coat(F, wy, cuff=0.62, loose=0.014, sleeve=0.020, slot="main")
    L.add(c, 1)
    L.add(sash(F, wy - 0.0, height=0.09, over=0.014, ends=()))
    L.add(shoes(F, tall=0.055, toe=0.012))
    L.add(turban(F, "turban", turns=4, height=0.085, bulk=0.036, tail=0.22, seed=9))
    L.add(shawl(F, "second", front=0.10, back=0.16, neck=0.085))
    L.P += beard(F, length=0.004, moustache=0.013, shells=5, cheek=0.3)
    L.finish(bare_arms=0.55, bare_legs=True, thins=dict(dhoti=0.4, coat=0.5), skin_ratio=0.5, budget=PASSER)
    return L


def woman(name, targets, sk, peshwaz=False, faces={}):
    L = Look(name, targets, sk, faces)
    F = L.F
    wy = L.wy + (0.05 if peshwaz else -0.03)
    ny = L.ny
    c = coat(F, wy if peshwaz else wy - 0.0, cuff=1.9 if peshwaz else 0.75, loose=0.007, sleeve=0.008, slot="main")
    L.add(c, 1)
    fl = wy - 0.035
    s = skirt(
        F,
        wy,
        fl - 0.03 if not peshwaz else fl - 0.10,
        0.30 if not peshwaz else 0.24,
        slot="second" if not peshwaz else "main",
        gathers=30,
        depth=0.016,
        rows=30,
        over=0.008,
    )
    hem(s, "trim", 0.93, 0.985)
    s.thin = True
    L.add(s)
    L.hang(s)
    if peshwaz:
        pj = L.add(paijama(F, wy, "legs", loose=0.012), 1)
        tuck(pj, s)
    F.wear(s)
    if peshwaz:
        belt = L.add(sash(F, wy - 0.01, height=0.07, over=0.010, ends=((0.05, 0.42, 0.10),)))
    else:
        belt = L.add(sash(F, wy - 0.005, height=0.045, over=0.010, ends=(), slot="trim"))
    L.add(shoes(F, tall=0.05, toe=0.02))
    L.P += hair_cap(F, line=0.010, length=0.010)
    necklace = L.add(beads(F, ny - 0.09, 0.06, 0.0045, "gold"))
    for q in ("_l", "_r"):
        L.add([p for p in vambrace(F, q, a=1.80, b=1.93, straps=2, slot="gold") if p.name != "strap"])
    F.wear(belt, necklace)
    L.add(veil(F, "sash", back=0.70 if peshwaz else 0.86, side=0.46 if peshwaz else 0.54, seed=3 if peshwaz else 8))
    lids = next(p for p in card_parts(F) if p.name == "lash").v
    paint_kohl_and_lips(F, lids, face_marks(F)[1])
    L.finish(
        bare_arms=False if peshwaz else 0.68,
        thins=dict(paijama=0.2, coat=0.5),
        skin_ratio=0.6,
        budget=PASSER,
        fine_brows=True,
    )
    return L
