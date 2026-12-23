"""The sky: a photographed panorama turned so its sun is in the middle, cut a little below the horizon, log-encoded in eight bits."""

import numpy as np
from PIL import Image


def radiance(path):
    """Linear light from a run-length encoded Radiance picture."""
    d = open(path, "rb").read()
    i = d.index(b"\n\n") + 2
    j = d.index(b"\n", i)
    dims = d[i:j].split()
    h, w = int(dims[1]), int(dims[3])
    p = j + 1
    b = np.frombuffer(d, np.uint8)
    out = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        assert b[p] == 2 and b[p + 1] == 2
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(b[p])
                p += 1
                if n > 128:
                    n -= 128
                    out[y, x : x + n, c] = b[p]
                    p += 1
                else:
                    out[y, x : x + n, c] = b[p : p + n]
                    p += n
                x += n
    e = out[..., 3].astype(np.float32)
    s = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(int)), 0)
    return out[..., :3].astype(np.float32) * s[..., None]


def sky(sources, out):
    a = radiance(sources / "kloppenheim_06_puresky_4k.hdr")
    h, w, _ = a.shape
    light = a[: h // 2].mean(2)
    y, x = np.unravel_index(light.argmax(), light.shape)
    print("sun at", x / w * 360, "round,", 90 - 180 * y / h, "up (degrees)")
    a = np.roll(a, w // 2 - x, 1)
    top = a[: h // 2 + h // 2 // 16]  # rows from the zenith to a sixteenth below the horizon
    e = np.log2(1 + 8 * np.clip(top, 0, 15.8)) / 7.0
    # A little noise hides the steps eight bits would leave in a smooth sky.
    e = e * 255 + np.random.default_rng(1).uniform(-0.5, 0.5, e.shape)
    Image.fromarray(np.clip(np.round(e), 0, 255).astype(np.uint8)).save(out / "sky_4k.webp", quality=90, method=6)
