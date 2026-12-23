"""Tileable water ripples from a wind-sea spectrum: slope x, slope y, and slope squared (so mip levels know how rough they average)."""

import numpy as np
from PIL import Image

N = 512


def ripples(sources, out):
    r = np.random.default_rng(11)
    k = np.fft.fftfreq(N) * N
    kx, ky = np.meshgrid(k, k)
    K = np.hypot(kx, ky)
    K[0, 0] = 1
    wind = np.array([0.45, 0.89])
    al = np.abs((kx * wind[0] + ky * wind[1]) / K)
    P = K**-3.1 * np.exp(-((3.2 / K) ** 2)) * np.exp(-((K / 95) ** 2)) * (0.18 + 0.82 * al**2)
    P[0, 0] = 0
    H = np.fft.ifft2(np.sqrt(P) * (r.normal(size=(N, N)) + 1j * r.normal(size=(N, N))))
    sx = np.fft.ifft2(np.fft.fft2(H.real) * 1j * kx).real
    sy = np.fft.ifft2(np.fft.fft2(H.real) * 1j * ky).real
    s = np.quantile(np.hypot(sx, sy), 0.998)
    sx /= s
    sy /= s
    im = np.stack([sx * 0.5 + 0.5, sy * 0.5 + 0.5, np.clip(sx**2 + sy**2, 0, 1)], -1)
    Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)).save(out / "ripples.webp", quality=90, method=6)
