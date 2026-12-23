"""Every plant of the city in one file: leaves, wood and blossom of each as a mesh one unit tall."""

import numpy as np

from gltf import BYTE, FLOAT, INDICES, UBYTE, Glb, indices, packed
from species import broadleaf, bush, cypress, grass, hedge, palm


def write(path, models):
    glb = Glb("khanjar gardener")
    for name, (part, height) in models.items():
        place, normal, uv, light, faces = part.data()
        place = (place / height).astype(np.float32)
        grey = np.stack([np.round(light.clip(0, 1) * 255)] * 3 + [np.full(len(light), 255)], 1).astype(np.uint8)
        attributes = dict(
            POSITION=glb.put(place, FLOAT, "VEC3", bounds=True),
            NORMAL=glb.put(packed(normal), BYTE, "VEC3", normalized=True, stride=4),
            TEXCOORD_0=glb.put(uv.astype(np.float32), FLOAT, "VEC2"),
            COLOR_0=glb.put(grey, UBYTE, "VEC4", normalized=True),
        )
        numbers, component = indices(faces, len(place))
        primitive = dict(attributes=attributes, indices=glb.put(numbers, component, "SCALAR", INDICES))
        glb.meshes.append(dict(name=name, primitives=[primitive]))
        glb.nodes.append(dict(name=name, mesh=len(glb.meshes) - 1))
        print(name, "tris", len(faces), "size", np.round((place.max(0) - place.min(0)) * height, 1))
    glb.save(path, list(range(len(glb.nodes))))


def plants(sources, out):
    M = {}
    for name, (l, w, h, *b) in dict(
        neem=broadleaf(3, 9.0, 2.6, 0.24, 2.9, "neem", 1.2, bough=5, cards=7, limit=2000),
        neem2=broadleaf(11, 9.0, 2.2, 0.26, 3.2, "neem", 1.2, bough=4, cards=8, limit=2000),
        pipal=broadleaf(21, 13.0, 2.4, 0.62, 5.2, "broad", 1.3, bough=6, cards=8, flare=1.1, limit=2900),
        mango=broadleaf(31, 7.0, 1.7, 0.24, 2.4, "mango", 1.05, bough=6, cards=7, limit=1900, flare=0.4),
        fig=broadleaf(41, 12.0, 2.2, 0.8, 5.6, "fig", 1.3, bough=6, cards=8, flare=1.3, limit=2900),
        palm=palm(),
        cypress=cypress(),
        rose=bush(51, "fig", 0.30, 64, "petal", fl=12),
        marigold=bush(61, "neem", 0.30, 40, "marigold", R=0.45, fl=16),
        hedge=hedge(),
    ).items():
        M[name + "_leaves"] = (l, h)
        M[name + "_wood"] = (w, h)
        if b and b[0]:
            M[name + "_bloom"] = (b[0], h)
    M["grass_leaves"] = (grass(71), 1.0)
    M["reed_leaves"] = (grass(72, 34, 1.0, 0.5, 0.35), 1.0)
    write(out / "plants.glb", M)
