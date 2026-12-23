"""Changes a clip's footwork with its legs solved again, and joins clips."""
import numpy as np

from skeleton import between, qinv, qmul, qnorm, qrot

SIDES = (('_l', 1), ('_r', -1))
# A foot is this far beside the middle when he stands, m.
BESIDE = .10


def smooth(x, width):
    kernel = np.hanning(width + 2)[1:-1]
    kernel /= kernel.sum()
    return np.convolve(np.pad(x, width, 'edge'), kernel, 'same')[width:-width]


def smooth_loop(x, width):
    """`x` ends on the frame it began with."""
    n = len(x) - 1
    return smooth(np.concatenate([x[:-1]] * 3 + [x[:1]]), width)[n:2 * n + 1]


def raise_hips(rig, R, T, by):
    """Moves the pelvis `by` metres in the world, per frame."""
    pelvis = rig.idx['pelvis']
    above = rig.world(R, T)[1][:, rig.parent[pelvis]]
    T[:, pelvis] = T[:, pelvis] + qrot(qinv(above), by)


def restride(rig, R, T, along, aside, loop=False, tall=False):
    """
    Scales how far the feet are from under the pelvis, fore and aft (`along`) and sideways (`aside`); the legs are
    solved again and the hips follow. `tall`: the straighter leg stays as straight as it was, so a shorter lunge
    stands higher; else no leg grows.
    """
    P, Q = rig.world(R, T)
    pelvis = P[:, rig.idx['pelvis']]
    legs, rises, limits = {}, [], []
    for side, sign in SIDES:
        hip, knee, ankle = (P[:, rig.idx[bone + side]] for bone in ('thigh', 'calf', 'foot'))
        goal = ankle.copy()
        off = sign * BESIDE
        goal[:, 2] = pelvis[:, 2] + (ankle[:, 2] - pelvis[:, 2]) * along
        goal[:, 0] = pelvis[:, 0] + off + (ankle[:, 0] - pelvis[:, 0] - off) * aside
        rise, limit = hip_rise(hip, knee, ankle, goal, tall)
        rises.append(rise)
        limits.append(limit)
        legs[side] = (hip, knee, ankle, goal)
    if tall:
        h = np.minimum(np.maximum(rises[0], rises[1]), np.minimum(limits[0], limits[1]))
    else:
        h = np.minimum(rises[0], rises[1])
    h = smooth_loop(h, 7) if loop else smooth(h, 7)
    up = np.stack([0 * h, h, 0 * h], 1)
    R, T = R.copy(), T.copy()
    raise_hips(rig, R, T, up)
    for side, leg in legs.items():
        solve_leg(rig, R, Q, side, *leg, up)
    return R, T


def hip_rise(hip, knee, ankle, goal, tall):
    """How far the hips may rise for this leg to be as long as it was, and the most it can bear, m."""
    lifted = np.clip((ankle[:, 1] - .10) / .25, 0, 1)
    length = np.linalg.norm(ankle - hip, axis=1)
    full = np.linalg.norm(knee - hip, axis=1) + np.linalg.norm(ankle - knee, axis=1)
    out = np.hypot(goal[:, 0] - hip[:, 0], goal[:, 2] - hip[:, 2])
    kept = np.minimum(length, full * .992)
    height = np.sqrt(np.maximum(.01, kept ** 2 - np.minimum(out, kept * .95) ** 2))
    now = hip[:, 1] - goal[:, 1]
    limit = np.sqrt(np.maximum(.01, (full * .97) ** 2 - out ** 2)) - now + lifted * .3
    return height - now + (0 if tall else lifted * .3), limit


def solve_leg(rig, R, Q, side, hip, knee, ankle, goal, up):
    """Two-bone IK: the ankle on `goal`, the hips raised by `up`, the knee on the side it was, the foot turned as it was."""
    thigh, shin = np.linalg.norm(knee - hip, axis=1), np.linalg.norm(ankle - knee, axis=1)
    hip, knee_up = hip + up, knee + up
    way = goal - hip
    length = np.linalg.norm(way, axis=1)
    reach = np.clip(length, .05, (thigh + shin) * .9995)
    way = way / length[:, None]
    before = ankle + up - hip
    before /= np.linalg.norm(before, axis=1, keepdims=True)
    turned = np.stack([between(a, b) for a, b in zip(before, way)])
    pole = qrot(turned, knee_up - hip)
    pole -= way * (pole * way).sum(1)[:, None]
    size = np.linalg.norm(pole, axis=1, keepdims=True)
    pole = np.where(size > 1e-3, pole / np.maximum(size, 1e-9), np.array([0, 0, 1.]))
    cos = (thigh * thigh + reach * reach - shin * shin) / (2 * thigh * reach)
    sin = np.sqrt(np.maximum(0, 1 - cos * cos))
    new_knee = hip + way * (cos * thigh)[:, None] + pole * (sin * thigh)[:, None]
    new_ankle = hip + way * reach[:, None]
    I = rig.idx
    q_thigh = qmul(np.stack([between(a, b) for a, b in zip(knee_up - hip, new_knee - hip)]), Q[:, I['thigh' + side]])
    q_calf = qmul(np.stack([between(a, b) for a, b in zip(ankle - knee, new_ankle - new_knee)]), Q[:, I['calf' + side]])
    R[:, I['thigh' + side]] = qmul(qinv(Q[:, I['pelvis']]), q_thigh)
    R[:, I['calf' + side]] = qmul(qinv(q_thigh), q_calf)
    R[:, I['foot' + side]] = qmul(qinv(q_calf), Q[:, I['foot' + side]])


def join(first, second, blend=6):
    """`second` follows `first`; what differs at the seam is spread over `blend` frames of `second`."""
    (Ra, Ta), (Rb, Tb) = first, second
    Rb, Tb = Rb.copy(), Tb.copy()
    turn, shift = qmul(Ra[-1], qinv(Rb[0])), Ta[-1] - Tb[0]
    none = np.zeros_like(turn)
    none[..., 3] = 1
    sign = np.sign((none * turn).sum(-1, keepdims=True))
    sign[sign == 0] = 1
    for i in range(min(blend, len(Rb))):
        k = 1 - (i + 1) / (blend + 1)
        Rb[i] = qmul(qnorm(none * (1 - k) + turn * sign * k), Rb[i])
        Tb[i] += shift * k
    return np.concatenate([Ra, Rb[1:]]), np.concatenate([Ta, Tb[1:]])
