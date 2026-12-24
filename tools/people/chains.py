"""Bones for cloth that swings: skirts in panels, sash ends and turban tails in strips."""

import numpy as np


class Chain:
    """A hanging bone chain: joints from the anchor to the tip, in the A pose, and the bone it hangs from."""

    def __init__(s, name, parent, pts):
        s.name, s.parent, s.pts = name, parent, [np.asarray(p, float) for p in pts]


def skirt_chains(F, p, count=8, segs=1, hang=0.10):
    e = p.extra
    n, rows = e["n"], e["rows"]
    V = p.v.reshape(rows, n, 3)
    out = []
    c = V[2].mean(0)
    r0 = max(1, int(rows * hang / e["length"]))
    for k in range(count):
        i = int(k * n / count) % n
        L = V[:, i]
        idx = np.linspace(r0, rows - 1, segs + 1).astype(int)
        pts = [L[j].copy() for j in idx]
        pts[0] = pts[0] * 0.88 + np.array([c[0], pts[0][1], c[2]]) * 0.12
        out.append(Chain(f"skirt{k}", "pelvis", pts))
    return out


def between_chains(p, chains):
    """Where each point of a skirt stands round the body, counted in chains: 2.5 is halfway from the third to the fourth.

    Taken from where the cloth lies, not from its place in the weave: folds that touch then hang from the same bones,
    and the skirt cannot tear when the bones part.
    """
    axis = p.v[2 * p.extra["n"] : 3 * p.extra["n"]].mean(0)
    turn = lambda q: np.arctan2(q[..., 0] - axis[0], q[..., 2] - axis[2]) % (2 * np.pi)
    at = np.unwrap(turn(np.array([np.mean(c.pts, 0) for c in chains])))
    here = (turn(p.v) - at[0]) % (2 * np.pi) + at[0]
    return np.interp(here, np.append(at, at[0] + 2 * np.pi), np.arange(len(chains) + 1)) % len(chains)


def skirt_weights(F, p, chains, bones, segs, hang=0.10):
    e = p.extra
    count = len(chains)
    t = e["t"]
    a = between_chains(p, chains)
    i0 = np.floor(a).astype(int) % count
    i1 = (i0 + 1) % count
    w1 = a - np.floor(a)
    w1 = w1 * w1 * (3 - 2 * w1)
    t0 = hang / e["length"]
    W = np.zeros((len(p.v), len(bones)))
    W[:, bones.index("pelvis")] = 0
    u = np.clip((t - t0 * 0.3) / (1 - t0 * 0.3), 0, 1)
    on = np.clip(u / 0.30, 0, 1)
    on = on * on * (3 - 2 * on)
    W[:, bones.index("pelvis")] = 1 - on
    for s in range(segs):
        lo = s / segs
        share = (
            np.ones(len(t))
            if segs == 1
            else (
                np.clip(1 - (u - lo - 0.35 / segs) / (1 / segs * 0.7), 0, 1)
                if s == 0
                else np.clip((u - (lo - 0.65 / segs + 0 / segs)) / (1 / segs * 0.7), 0, 1)
            )
        )
        if segs == 2:
            x = np.clip((u - 0.35) / 0.3, 0, 1)
            x = x * x * (3 - 2 * x)
            share = (1 - x) if s == 0 else x
        for i, w in ((i0, 1 - w1), (i1, w1)):
            for k in range(count):
                m = i == k
                W[m, bones.index(f"skirt{k}_{s}")] += on[m] * w[m] * share[m]
    p.W = W


def strip_chain(F, p, name, parent, segs=2):
    t = p.extra["t"]
    return Chain(name, parent, [p.v[np.abs(t - x) <= 0.5 / 20].mean(0) for x in np.linspace(0.02, 1, segs + 1)])


def strip_weights(p, name, parentW, bones, segs=2):
    t = p.extra["t"]
    on = np.clip(t / 0.12, 0, 1)
    W = np.zeros((len(p.v), len(bones)))
    W[:, : parentW.shape[1]] = parentW * (1 - on[:, None])
    for s in range(segs):
        x = np.clip((t * segs - 0.8) / 0.4, 0, 1)
        w = np.ones(len(t)) if segs == 1 else ((1 - x) if s == 0 else x)
        W[:, bones.index(f"{name}_{s}")] += on * w
    p.W = W
