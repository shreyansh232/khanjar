"""Talwar, khanjar, spear, dhal, bow, arrow, quiver and throwing knife, after seventeenth-century Mughal arms."""

import numpy as np

from arms_parts import bit, blade, circ, ring_on, rod, turned, turnz
from assemble import SLOTS, joined_faces, occlusion
from bows import arrow, bow, quiver
from gltf import BYTE, FLOAT, INDICES, UBYTE, Glb, indices, packed
from mesh import grid, sweep
from paths import result


def talwar_hilt():
    P = []
    g = dict(metal=0.95, rough=0.3)
    P.append(
        turned(
            [(0.010, -0.052), (0.0135, -0.035), (0.0175, -0.004), (0.0135, 0.026), (0.012, 0.040)],
            16,
            1.0,
            0.72,
            slot="gold",
            **g,
        )
    )
    for y in (-0.028, -0.012, 0.004, 0.02):
        P.append(turned([(0.0175, y - 0.0016), (0.0192, y), (0.0175, y + 0.0016)], 16, 1.0, 0.74, slot="gold", **g))
    P.append(
        turned(
            [
                (0.004, -0.088),
                (0.007, -0.080),
                (0.012, -0.074),
                (0.031, -0.066),
                (0.034, -0.062),
                (0.033, -0.058),
                (0.016, -0.053),
                (0.010, -0.050),
            ],
            24,
            slot="gold",
            **g,
        )
    )
    P.append(
        rod(
            (-0.062, 0.048, 0),
            (0.062, 0.048, 0),
            0.0062,
            10,
            ends=[1.75, 1.9, 1.2, 0.9, 1.1, 1.5, 1.1, 0.9, 1.2, 1.9, 1.75],
            slot="gold",
            **g,
        )
    )
    P.append(turned([(0.016, 0.040), (0.019, 0.048), (0.016, 0.058), (0.007, 0.082)], 14, 1.0, 0.42, slot="gold", **g))
    t = np.linspace(0, 1, 16)
    path = np.stack([-0.060 - 0.018 * np.sin(t * np.pi) - 0.0 * t + 0.052 * t**5, 0.046 - 0.108 * t, np.zeros(16)], 1)
    v, f = sweep(path, circ(8, 0.0042, 0.6), np.tile([0, 0, 1.0], (16, 1)))
    P.append(bit("gold", v, f, **g))
    return P


def scabbard(length=0.80, width=0.040, curve=0.105, slot="red", n=26):
    t = np.linspace(0, 1, n)
    x = curve * length * t**2.1
    y = 0.056 + length * t
    lean = np.arctan2(np.gradient(x), np.gradient(y))
    w = width * (1 - 0.20 * t)
    w[-1] *= 0.35
    w[-2] *= 0.8
    q = circ(14)
    s = np.sign(q) * np.abs(q) ** 0.8
    rows = []
    for i in range(n):
        u = s[:, 0] * w[i] / 2
        rows.append(
            np.stack(
                [
                    x[i] + u * np.cos(lean[i]),
                    y[i] - u * np.sin(lean[i]),
                    s[:, 1] * 0.0095 * (1 - 0.25 * t[i]) * (1 if i < n - 1 else 0.4),
                ],
                1,
            )
        )
    v, f = grid(rows)
    f += [list(range(14)), [(n - 1) * 14 + i for i in range(14)][::-1]]
    P = [bit(slot, v, f, rough=0.75, weave=0.7)]
    g = dict(metal=0.95, rough=0.32)
    at = lambda k: (np.interp(k, t, x), np.interp(k, t, y), np.interp(k, t, lean))
    for k, h in ((0.02, 0.045), (0.17, 0.014), (0.36, 0.014), (0.93, 0.10)):
        a = at(k)
        P.append(ring_on(*a, width * (1 - 0.2 * k) * 1.10, h, "gold", 0.0112, **g))
    for k in (0.17, 0.36):
        a = at(k)
        P.append(rod((a[0] + 0.018, a[1], 0), (a[0] + 0.030, a[1] + 0.02, 0), 0.004, 8, slot="gold", **g))
    return P


def khanjar_hilt(slot="jade"):
    """Pistol-shaped jade grip, inlaid with gold and small rubies."""
    t = np.linspace(0, 1, 18)
    path = np.stack(
        [
            0.004 * np.sin(t * 3) - 0.030 * np.clip((t - 0.62) / 0.38, 0, 1) ** 1.6,
            0.045 - 0.118 * t + 0.016 * np.clip((t - 0.8) / 0.2, 0, 1),
            np.zeros(18),
        ],
        1,
    )
    w = 0.0125 + 0.0035 * np.sin(t * np.pi * 1.1) + 0.006 * np.clip((t - 0.7) / 0.3, 0, 1)
    w[-1] *= 0.35
    w[0] *= 1.25
    v, f = sweep(path, circ(14, 1.0, 0.70), np.tile([0, 0, 1.0], (18, 1)), scale=np.stack([w, w], 1))
    P = [bit(slot, v, f, rough=0.16)]
    g = dict(metal=0.95, rough=0.28)
    P.append(ring_on(0.0005, 0.046, 0, 0.050, 0.010, "gold", 0.011, **g))
    P.append(ring_on(0.002, 0.034, 0, 0.034, 0.005, "gold", 0.0122, **g))
    for k, (a, b) in enumerate(((-0.010, 0.0), (0.012, 0.001), (-0.034, 0.003))):
        for z in (-1, 1):
            P.append(
                bit(
                    "red" if k % 2 else "gold",
                    *grid(
                        [
                            np.stack([b + circ(8, r)[:, 0], a + circ(8, r)[:, 1], np.full(8, z * (0.0112 + h))], 1)
                            for r, h in ((0.0042, 0), (0.0034, 0.0016), (0.0006, 0.0022))
                        ]
                    ),
                    rough=0.15,
                    metal=0.9 if k % 2 == 0 else 0.0,
                )
            )
    return P


def spear():
    P = []
    y = np.linspace(-0.90, 1.16, 46)
    r = 0.0128 + 0.0012 * (np.abs(((np.arange(46)) % 6) - 0) < 1)
    P.append(turned(list(zip(r, y)), 10, slot="wood", rough=0.6))
    g = dict(metal=0.92, rough=0.32)
    P.append(
        turned(
            [(0.0145, 1.10), (0.018, 1.12), (0.0165, 1.15), (0.019, 1.17), (0.013, 1.20), (0.010, 1.24)],
            14,
            slot="gold",
            **g,
        )
    )
    b, *_ = blade(0.30, 0.052, 0.013, 0.0, tip=0.62, fuller=False, y0=1.22, edge=0)
    w = b.v
    k = np.clip((w[:, 1] - 1.22) / 0.07, 0, 1)
    b.v[:, 0] *= 0.42 + 0.58 * np.sin(k * np.pi / 2)
    P.append(b)
    P.append(
        turned(
            [(0.004, -0.965), (0.012, -0.94), (0.0165, -0.90), (0.0165, -0.86), (0.0135, -0.85)],
            12,
            slot="steel",
            metal=0.9,
            rough=0.4,
        )
    )
    q = np.arange(18) / 18 * 2 * np.pi
    rows = [
        np.stack(
            [
                np.cos(q) * r * (1 + 0.16 * np.sin(q * 6) * t),
                np.full(18, h),
                np.sin(q) * r * (1 + 0.16 * np.sin(q * 6) * t),
            ],
            1,
        )
        for h, r, t in ((1.105, 0.013, 0), (1.09, 0.024, 0.4), (1.05, 0.030, 1), (0.985, 0.034, 1), (0.975, 0.012, 1))
    ]
    v, f = grid(rows)
    P.append(bit("red", v, f, rough=0.9, weave=0.5))
    return P


def dhal(R=0.23):
    """Hide shield: a shallow dome, gilt rim, four bosses and a crescent."""
    prof = (
        [(0.001, 0.0)]
        + [
            (R * np.sin(a) / np.sin(1.05), -0.075 * (1 - np.cos(a)) / (1 - np.cos(1.05)))
            for a in np.linspace(0.1, 1.05, 10)
        ]
        + [(R * 1.045, -0.071), (R * 1.05, -0.079), (R * 1.0, -0.081)]
    )
    g = np.arange(40) / 40 * 2 * np.pi
    v, f = grid([np.stack([np.sin(g) * r, np.cos(g) * r, np.full(40, z)], 1) for r, z in prof])
    back = [np.stack([np.sin(g) * r, np.cos(g) * r, np.full(40, z - 0.006)], 1) for r, z in prof[-1::-1]]
    v, f = grid([np.stack([np.sin(g) * r, np.cos(g) * r, np.full(40, z)], 1) for r, z in prof] + back)
    P = [bit("leather", v, f, rough=0.38)]
    h = dict(metal=0.95, rough=0.3)
    e = np.stack([np.sin(g) * R * 1.04, np.cos(g) * R * 1.04, np.full(40, -0.074)], 1)
    v, f = sweep(e, circ(8, 0.0062), np.tile([0, 0, 1.0], (40, 1)), closed=True)
    P.append(bit("gold", v, f, **h))
    for a in np.arange(4) / 4 * 2 * np.pi + np.pi / 4:
        x, y = np.sin(a) * R * 0.42, np.cos(a) * R * 0.42
        q = circ(14)
        v, f = grid(
            [
                np.stack([x + q[:, 0] * r, y + q[:, 1] * r, np.full(14, -0.075 * 0.16 + z)], 1)
                for r, z in ((0.030, 0.0), (0.028, 0.006), (0.016, 0.011), (0.012, 0.019), (0.001, 0.023))
            ]
        )
        P.append(bit("gold", v, f, **h))
    return P


def knife():
    b, *_ = blade(0.135, 0.024, 0.0055, 0.0, tip=0.55, fuller=False, y0=-0.01, edge=0, n=18)
    P = [
        b,
        turned(
            [(0.0095, -0.085), (0.0105, -0.075), (0.0075, -0.05), (0.0085, -0.02), (0.0125, -0.008), (0.006, 0.0)],
            12,
            1.0,
            0.75,
            slot="wood",
            rough=0.45,
        ),
        turned([(0.0125, -0.010), (0.0145, -0.006), (0.012, -0.001)], 12, 1.0, 0.6, slot="gold", metal=0.9, rough=0.35),
    ]
    return [turnz(p) for p in P]


ARMS = dict(
    talwar_hilt=talwar_hilt,
    talwar_blade=lambda: [blade(1.0, 0.036, 0.0062, 0.105, n=40)[0]],
    scabbard=scabbard,
    khanjar_hilt=khanjar_hilt,
    khanjar_blade=lambda: [
        blade(0.215, 0.036, 0.0075, 0.12, tip=0.5, fuller=False, n=26, y0=0.05, recurve=0.035, edge=0, rough=0.2)[0]
    ],
    khanjar_sheath=lambda: scabbard(0.225, 0.042, 0.14, slot="green", n=16),
    spear=spear,
    dhal=dhal,
    bow=bow,
    arrow=arrow,
    quiver=quiver,
    knife=knife,
)


def look(p):
    """Four bytes a vertex, as for people: which material, how light, how rough, and weave or metal."""
    n = len(p.v)
    made = 0.5 + p.metal / 2 if p.metal else p.weave / 2
    light = p.shade * (0.35 + 0.65 * p.ao) * 255
    return np.stack([np.full(n, SLOTS.index(p.slot)), light, np.full(n, p.rough * 255), np.full(n, made * 255)], 1)


def arms():
    """Writes every weapon into one file, a mesh and a node of its name for each."""
    glb = Glb("khanjar tailor")
    made = {name: make() for name, make in ARMS.items()}
    for name, parts in made.items():
        occlusion(parts, 24, 0.05)
        normal = np.concatenate([p.n for p in parts])
        normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
        place = np.concatenate([p.v for p in parts]).astype(np.float32)
        looks = np.concatenate([look(p) for p in parts]).round().clip(0, 255).astype(np.uint8)
        attributes = dict(
            POSITION=glb.put(place, FLOAT, "VEC3", bounds=True),
            NORMAL=glb.put(packed(normal), BYTE, "VEC3", normalized=True, stride=4),
            _LOOK=glb.put(looks, UBYTE, "VEC4", normalized=True),
        )
        faces = joined_faces(parts)
        numbers, component = indices(faces, len(place))
        primitive = dict(attributes=attributes, indices=glb.put(numbers, component, "SCALAR", INDICES))
        glb.meshes.append(dict(name=name, primitives=[primitive]))
        glb.nodes.append(dict(name=name, mesh=len(glb.meshes) - 1))
        print(name, len(place), len(faces))
    glb.save(result("arms.glb"), list(range(len(glb.nodes))))
