"""Threads for the garments, from the world's cloth texture: slope in red and green, light and dark in blue."""

import numpy as np
from PIL import Image

from paths import result, shipped

SIZE = 512


def weave():
    n = np.asarray(Image.open(shipped("world/weave_n.webp")).convert("RGB"), float) / 255
    c = Image.open(shipped("world/weave_c.webp")).convert("RGB").resize(n.shape[1::-1])
    c = np.asarray(c, float).mean(-1)
    light = np.clip((c - c.mean()) / c.std() * 0.16 + 0.5, 0, 1)
    slope = (n[..., :2] - 0.5) * 1.6 + 0.5
    im = np.stack([slope[..., 0], slope[..., 1], light], -1)
    im = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((SIZE, SIZE), Image.LANCZOS)
    im.save(result("weave.webp"), quality=88, method=6)
