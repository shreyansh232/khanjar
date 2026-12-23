"""Arman: his body and face, his clothes from the skin outwards, and the bones his skirt, sash and turban swing on."""

import numpy as np

from assemble import assemble
from chains import skirt_chains, skirt_weights, strip_chain, strip_weights
from figure import Figure
from garments import coat, paijama, sash, shoes, skirt, vambrace
from hair import beard, card_parts
from makehuman import Base, macro
from mesh import normals
from paths import asset, result
from skin import skin_parts, skin_texture
from thinning import thin, tuck
from wraps import hem, on_ring, ribbon, scarf, shawl, turban


def body(base):
    m = macro("male", 0.12, 0.74, 0.46, 0.52, {"caucasian": 0.62, "asian": 0.20, "african": 0.18}, 0.75)
    m.update(
        {
            "head/head-oval": 0.3,
            "chin/chin-bones-incr": 0.35,
            "chin/chin-prominent-incr": 0.15,
            "nose/nose-hump-incr": 0.25,
            "nose/nose-scale-vert-incr": 0.15,
            "cheek/l-cheek-bones-incr": 0.3,
            "cheek/r-cheek-bones-incr": 0.3,
            "eyes/l-eye-scale-incr": 0.12,
            "eyes/r-eye-scale-incr": 0.12,
            "eyes/l-eye-eyefold-down": 0.2,
            "eyes/r-eye-eyefold-down": 0.2,
        }
    )
    return Figure(base, m)


def show_sleeves(F, c):
    """The coat has no sleeves: the white shirt shows from the shoulder, so his arms read against the indigo."""
    arm = np.maximum(
        np.where(F.is_arm(c.W, "_l") > 0.5, F.arm(c.v, "_l"), -1),
        np.where(F.is_arm(c.W, "_r") > 0.5, F.arm(c.v, "_r"), -1),
    )
    c.slots = np.where(arm > 0.10, "pale", np.where(arm > 0.055, "trim", "main"))
    cuffed = np.clip((arm - 1.30) / 0.12, 0, 1) * np.clip((1.95 - arm) / 0.05, 0, 1)
    c.v = c.v - normals(c.v, c.f) * (0.011 * cuffed)[:, None]


def bare(F, v):
    """The skin his clothes leave open: hands, neck and face."""
    W = F.B.W[: len(v)]
    k = (v[:, 1] > F.j["neck_01"][1] - 0.03) & (np.abs(v[:, 0]) < 0.12)
    for s in ("_l", "_r"):
        k |= (F.is_arm(W, s) > 0.5) & (F.arm(v, s) > 1.88)
    return k


def dressed(F):
    """Every part of him, and his skirt."""
    wy = F.j["spine_01"][1] + 0.055
    P = []
    P += F.wear(paijama(F, wy, "legs"))
    c = coat(F, wy)
    P += F.wear(c)
    show_sleeves(F, c)
    sk = skirt(F, wy, 0.53, 0.16, gathers=20)
    hem(sk, "trim", 0.93, 0.975)
    P.append(sk)
    ny = F.j["neck_01"][1]
    front = [
        on_ring(F, wy + 0.03, 0.55),
        on_ring(F, wy + 0.17, 0.42),
        on_ring(F, ny - 0.16, 0.25),
        on_ring(F, ny - 0.07, -0.05),
        np.array([-0.055, ny + 0.02, 0.05]),
    ]
    P.append(ribbon(F, front, 0.024, 0.004, "trim", name="placket"))
    F.wear(sk)
    P += sash(F, wy - 0.012, height=0.135, over=0.016, ends=((0.62, 0.42, 0.12), (0.86, 0.52, 0.10)))
    P += shoes(F) + vambrace(F, "_l") + vambrace(F, "_r")
    P += F.wear(shawl(F, "second", front=0.13, back=0.38, sides=0.18))
    P += scarf(F, "second", bulk=0.020, turns=3, wide=0.018)
    P += turban(F, "turban", turns=5, height=0.092, tail=0.46)
    P += skin_parts(F, lambda v: bare(F, v)) + card_parts(F) + beard(F, length=0.007, moustache=0.0055, neck=-0.008)
    return P, sk


def swinging(F, P, sk):
    """Hangs skirt, sash ends and turban tail on bones of their own."""
    ch = skirt_chains(F, sk, 8, 2)
    ends = [p for p in P if p.name == "sash_end"]
    tail = next(p for p in P if p.name == "turban_tail")
    for i, e in enumerate(ends):
        ch.append(strip_chain(F, e, f"sash{i}", "pelvis"))
    ch.append(strip_chain(F, tail, "tail", "head"))
    bones = list(F.B.bones) + [f"{c.name}_{i}" for c in ch for i in range(len(c.pts))]
    skirt_weights(F, sk, ch[:8], bones, 2)
    for i, e in enumerate(ends):
        strip_weights(e, f"sash{i}", np.eye(len(F.B.bones))[[F.B.bones.index("pelvis")] * len(e.v)], bones)
    strip_weights(tail, "tail", np.eye(len(F.B.bones))[[F.B.bones.index("head")] * len(tail.v)], bones)
    return ch


def arman():
    F = body(Base())
    skin_texture(
        "arman",
        asset("skins/young_caucasian_male/young_lightskinned_male_diffuse.png"),
        asset("skins/young_african_male/young_darkskinned_male_diffuse.png"),
        0.52,
        tone=(0.94, 1.0, 1.05),
    )
    P, sk = dressed(F)
    ch = swinging(F, P, sk)
    tuck(P[0], sk)
    P[0] = thin(P[0], 0.4)
    P[1] = thin(P[1], 0.45)
    assemble(result("arman.glb"), F, P, ch)
    return P
