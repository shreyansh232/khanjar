"""Photographed surfaces, packed in pairs: <name>_c is colour, <name>_n holds the normal's x and y and the roughness."""

import numpy as np
from PIL import Image


#: Name in the game: Poly Haven's name, the resolution taken, our size, how strongly crevices are darkened.
SETS = {
    "ashlar": ("sandstone_blocks_08", "2k", 2048, 0.8),
    "rubble": ("medieval_blocks_03", "2k", 1024, 0.9),
    "slabs": ("stone_pavers", "2k", 2048, 0.9),
    "limewash": ("white_plaster_02", "2k", 1024, 0.7),
    "brick": ("medieval_red_brick", "2k", 1024, 0.9),
    "earth": ("dirt_floor", "2k", 2048, 0.8),
    "gravel": ("brown_mud_dry", "1k", 1024, 0.8),
    "planks": ("dark_wooden_planks", "1k", 1024, 0.9),
    "timber": ("wood_table_worn", "1k", 1024, 0.7),
    "weave": ("rough_linen", "1k", 512, 0.8),
    "sacking": ("hessian_230", "1k", 512, 0.9),
    "iron": ("rusty_metal_02", "1k", 512, 0.7),
    "thatch": ("thatch_roof_angled", "1k", 1024, 0.9),
    "turf": ("leafy_grass", "1k", 1024, 0.8),
    "bark": ("bark_brown_02", "1k", 1024, 0.9),
    "tiles": ("patio_tiles", "1k", 1024, 0.8),
    "leather": ("brown_leather", "1k", 512, 0.8),
}
#: Contrast of light and dark, where not left as photographed.
CONTRAST = {"ashlar": 2.3, "marble": 0.6, "limewash": 1.25}


def picture(folder, kind, size):
    for end in ("jpg", "png"):
        path = folder / f"{kind}_{size}.{end}"
        if path.exists():
            return Image.open(path)
    raise FileNotFoundError(f"no {kind}_{size} in {folder}")


def shrunk(im, mode, size):
    return np.asarray(im.convert(mode).resize((size, size), Image.LANCZOS), np.float32)


def save(out, name, colour, normal, rough, shade, size, depth):
    """Writes the pair and answers the mean colour, which src/world/surfaces.ts divides by."""
    c = shrunk(colour, "RGB", size) / 255
    light = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    light = light * (1 - depth + depth * (shrunk(shade, "L", size)[..., None] / 255 if shade else 1))
    contrast = CONTRAST.get(name, 1)
    if contrast != 1:
        mean = light.mean((0, 1)).mean()
        grey = light.mean(2, keepdims=True) / light.mean()
        light = light * np.clip(grey, 0.05, 8) ** (contrast - 1)
        light *= mean / light.mean()
    # Brighten dark sets so eight bits hold them well; the shader divides by the mean anyway.
    light = np.clip(light * min(1 / np.percentile(light, 99.7), 6), 0, 1)
    s = np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)
    Image.fromarray((s * 255 + 0.5).astype(np.uint8)).save(out / f"{name}_c.webp", quality=84, method=6)
    n = np.concatenate([shrunk(normal, "RGB", size)[..., :2], shrunk(rough, "L", size)[..., None]], 2)
    Image.fromarray(n.astype(np.uint8)).save(out / f"{name}_n.webp", quality=86, method=6)
    return [round(float(v), 4) for v in light.mean((0, 1))]


def textures(sources, out):
    for name, (theirs, resolution, size, depth) in SETS.items():
        folder = sources / "textures" / theirs
        shade, rough, _ = picture(folder, "arm", resolution).convert("RGB").split()
        colour, normal = picture(folder, "diff", resolution), picture(folder, "nor", resolution)
        print(f"  {name}: {save(out, name, colour, normal, rough, shade, size, depth)},")
    marble = lambda kind: Image.open(sources / "Marble012" / f"Marble012_1K-JPG_{kind}.jpg")
    print(f"  marble: {save(out, 'marble', marble('Color'), marble('NormalGL'), marble('Roughness'), None, 1024, 0)},")
