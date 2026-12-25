"""
Captured arms, shoulders and trunk for the gaits: one stride of a man's upper body from the CMU library, laid over a
gait's own legs and pelvis in step with them, so that his arms swing and his shoulders turn against his hips.
"""
import numpy as np

from body import MOVED, Body, Hero
from cmu import FPS as CAPTURE_FPS, Take
from ground import whole
from skeleton import Rig, qaxis, qinv, qmul, qnorm

# The takes used, and their SHA-256.
TAKES = {
    '08_01.bvh': '4e6cc1e0aa8b6b112be25b6aab5db8f176094181280b2c8ebcf903ede66e6e98',
    '104_57.bvh': '5bff7fc7246ec12e7ed08ce766347d94ce22e880be1a7690d01660afc158ed5f',
}
# A walk, and a run at 3.8 m/s: take, one stride of it (from, to, s), how much further than the captured man his arms
# swing, how far they are held out from his sides and behind his own, and how much higher the forearms come, degrees.
# The hero's coat is wide and his shoulders ride ahead of his hips: without these the hands are lost in its skirt, and
# leant as far as he runs they never come up past it.
WALK = ('08_01', .64, 1.65, .85, 7, 12, 0)
RUN = ('104_57', .10, .76, 1, 6, 4, 12)
SPRINT = ('104_57', .10, .76, 1.15, 6, 6, 12)
SWINGS = {'Walk_Fwd': WALK, 'Jog_Slow_Fwd': RUN, 'Jog_Fwd_Loop': RUN, 'Sprint_Loop': SPRINT}
# Of the trunk, upward; these keep the lean the gait had.
TRUNK = ('spine_01', 'spine_02', 'spine_03', 'neck_01', 'clavicle_l', 'clavicle_r')
ARMS = ('upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r')
TAKEN = [bone for bone in MOVED if bone in (*TRUNK, *ARMS, 'Head')]
# The stride is held at this many moments, the left foot's landing first and the right's half way.
FRAMES = 48


def contacts(ahead):
    """Where in a stride (0..1) each foot is furthest in front of the pelvis, its swing taken as one smooth wave:
    `ahead[side]`, a frame each, m."""
    def peak(forward):
        turn = np.exp(2j * np.pi * np.arange(len(forward)) / len(forward))
        return float(np.angle((forward * turn).sum()) / (2 * np.pi) % 1)
    return peak(ahead['_l']), peak(ahead['_r'])


def shares(phases, left, right):
    """Where in a stride with these contacts each phase is (0: the left foot lands, .5: the right)."""
    half = (right - left) % 1
    return (left + np.where(phases < .5, phases * 2 * half, half + (phases - .5) * 2 * (1 - half))) % 1


def phases_at(at, left, right):
    """The other way: which phase each share of a stride with these contacts is."""
    half = (right - left) % 1
    past = (at - left) % 1
    return np.where(past < half, past / half * .5, .5 + (past - half) / (1 - half) * .5)


def closed(turns):
    """`turns` (frames, 4) with what the last differs from the first spread over them all."""
    miss = qmul(turns[0], qinv(turns[-1]))
    miss = miss if miss[3] >= 0 else -miss
    share = np.linspace(0, 1, len(turns))[:, None]
    return qmul(qnorm(np.array([0, 0, 0, 1.]) * (1 - share) + miss * share), turns)


def cyclic(turns, at):
    """A loop of turns (frames, 4), its first frame not repeated, read at the shares `at`."""
    where = at * len(turns)
    i = where.astype(int) % len(turns)
    j = (i + 1) % len(turns)
    k = (where - np.floor(where))[:, None]
    a, b = turns[i], turns[j]
    return qnorm(a + (np.where((a * b).sum(-1, keepdims=True) < 0, -b, b) - a) * k)


def stride(hero, take, start, end):
    """{bone: its turns in the world} over one stride of the take, by phase, the same for either side."""
    count = round((end - start) * CAPTURE_FPS) + 1
    chord = take.places[int(end * CAPTURE_FPS), 0] - take.places[int(start * CAPTURE_FPS), 0]
    span = take.span(start, end, count, heading=np.arctan2(chord[0], chord[2]))
    raw = whole(hero, take, span, count)
    left, right = contacts({side: (span.places['foot' + side] - span.places['pelvis'])[:-1, 2] for side in ('_l', '_r')})
    at = shares(np.arange(FRAMES) / FRAMES, left, right)
    body = Body(hero, FRAMES)
    for bone in TAKEN:
        body.set_turn(bone, cyclic(closed(raw.turn(bone))[:-1], at))
    # A man is not quite the same on both sides; half a stride on, one side does what the other did.
    mirrored = body.mirrored()
    turns = {}
    for bone in TAKEN:
        a, b = body.turn(bone), np.roll(mirrored.turn(bone), -FRAMES // 2, 0)
        turns[bone] = qnorm(a + np.where((a * b).sum(-1, keepdims=True) < 0, -b, b))
    return turns


def carried(turns, width, out, back, lift):
    """Each arm swung `width` times as far about its mean over the stride, held `out` and `back` degrees more, its
    forearm `lift` degrees higher."""
    for side, sign in (('_l', 1), ('_r', -1)):
        upper = turns['upperarm' + side]
        signed = upper * np.sign((upper * upper[0]).sum(-1, keepdims=True))
        mean = qnorm(signed.mean(0))
        off = qmul(signed, qinv(mean))
        off = off * np.sign(off[:, 3:])
        rest = np.array([0, 0, 0, 1.])
        further = qmul(qmul(qnorm(rest + (off - rest) * width), mean), qinv(upper))
        aside = qaxis(np.array([0, 0, 1.]), sign * np.radians(out))
        behind = qaxis(np.array([1, 0, 0.]), np.radians(back))
        # The forearm and hand go with the upper arm.
        by = qmul(qmul(aside, behind)[None], further)
        for bone in ('upperarm', 'lowerarm', 'hand'):
            turns[bone + side] = qmul(by, turns[bone + side])
        for bone in ('lowerarm', 'hand'):
            turns[bone + side] = qmul(qaxis(np.array([1, 0, 0.]), -np.radians(lift)), turns[bone + side])
    return turns


def lean(hero, rig, R):
    """Forward lean of the hero's trunk in the poses R of the clips' skeleton, rad, as a mean over the frames."""
    body = Body(hero, len(R))
    for bone in MOVED:
        body.R[:, hero.rig.idx[bone]] = R[:, rig.idx[bone]]
    up = body.place('neck_01') - body.place('pelvis')
    return float(np.arctan2(up[:, 2], up[:, 1]).mean())


def lay(hero, rig, R, T, turns):
    """The gait (R, T, its last frame the first again) with the stride `turns` for its upper body."""
    places, world = rig.world(R, T)
    pelvis = places[:, rig.idx['pelvis']]
    left, right = contacts({side: (places[:, rig.idx['foot' + side]] - pelvis)[:-1, 2] for side in ('_l', '_r')})
    phase = phases_at(np.arange(len(R) - 1) / (len(R) - 1), left, right)
    phase = np.append(phase, phase[0])
    taken = {bone: cyclic(turns[bone], phase) for bone in TAKEN}

    def put(taken):
        out, now = R.copy(), {}
        for i in rig.order:
            name = rig.names[i]
            if name in taken:
                parent = now.get(rig.parent[i], world[:, rig.parent[i]])
                out[:, i] = qmul(qinv(parent), taken[name])
                now[i] = taken[name]
            elif rig.parent[i] in now:
                now[i] = qmul(now[rig.parent[i]], out[:, i])
        return out

    had = lean(hero, rig, R)
    short = 0
    # Not all of the trunk turns with its bones above the pelvis: come at the lean the gait had in a few goes.
    for _ in range(4):
        tip = qaxis(np.array([1, 0, 0.]), short)
        out = put({bone: qmul(tip, turn) if bone in TRUNK else turn for bone, turn in taken.items()})
        short += had - lean(hero, rig, out)
    return out, T


def swung(sources, hero_path, rig, gaits):
    """`gaits` ({name: (R, T)} on `rig`) with captured upper bodies."""
    hero = Hero(Rig(hero_path), rig)
    out = {}
    for name, (R, T) in gaits.items():
        take, start, end, *held = SWINGS[name]
        turns = carried(stride(hero, Take(sources / (take + '.bvh')), start, end), *held)
        out[name] = lay(hero, rig, R, T, turns)
    return out
