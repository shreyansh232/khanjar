"""Puts a captured gait on the game's skeleton: the most alike strides averaged, looped, walking on the spot."""
import numpy as np

from capture import FRAMES, Capture
from skeleton import between, qinv, qmul, qnorm, qrot

# Our bone -> the capture's joint.
JOINTS = {'pelvis': 'Hips', 'spine_01': 'Chest', 'spine_02': 'Chest3', 'spine_03': 'Chest4', 'neck_01': 'Neck', 'Head': 'Head'}
for _side, _word in (('_l', 'Left'), ('_r', 'Right')):
    for _bone, _joint in (('clavicle', 'Collar'), ('upperarm', 'Shoulder'), ('lowerarm', 'Elbow'), ('hand', 'Wrist'),
                          ('thigh', 'Hip'), ('calf', 'Knee'), ('foot', 'Ankle'), ('ball', 'Toe')):
        JOINTS[_bone + _side] = _word + _joint
# The two skeletons rest in different poses: these bones are lined up with the capture's, [our next bone, its next joint].
ALIGNED = {'upperarm': ('lowerarm', 'Elbow'), 'lowerarm': ('hand', 'Wrist'), 'thigh': ('calf', 'Knee'), 'calf': ('foot', 'Ankle')}
COMPARED = ('thigh_l', 'calf_l', 'thigh_r', 'calf_r', 'spine_03', 'upperarm_l', 'upperarm_r')
KEPT = 10


def average(turns):
    signs = np.sign((turns * turns[0]).sum(-1, keepdims=True))
    signs[signs == 0] = 1
    return qnorm((turns * signs).mean(0))


def most_alike(strides, joints):
    """The KEPT strides nearest to the average pose and the usual speed."""
    poses = np.stack([s['Q'][:, joints] for s in strides])
    mean = average(poses)
    usual = np.median([s['speed'] for s in strides])
    odd = [1 - np.abs((p * mean).sum(-1)).mean() + .02 * abs(s['speed'] - usual) for p, s in zip(poses, strides)]
    return [strides[i] for i in np.argsort(odd)[:KEPT]]


def close_loop(turns, hip):
    """Spreads what the last frame differs from the first over the stride."""
    share = np.linspace(-.5, .5, FRAMES + 1)[:, None]
    hip = hip - share * (hip[-1] - hip[0])
    last = np.where((turns[-1] * turns[0]).sum(-1, keepdims=True) < 0, -turns[-1], turns[-1])
    middle = qnorm(turns[0] + last)
    for k in range(FRAMES + 1):
        near = max(0, 1 - min(k, FRAMES - k) / 8)
        if near:
            sign = np.sign((turns[k] * middle).sum(-1, keepdims=True))
            turns[k] = qnorm(turns[k] * (1 - near) + middle * sign * near)
    return turns, hip


def leg_ratio(rig, rest, capture):
    ours = sum(np.linalg.norm(rest[rig.idx[b]] - rest[rig.idx[a]]) for a, b in (('thigh_l', 'calf_l'), ('calf_l', 'foot_l')))
    theirs = sum(np.linalg.norm(capture.offsets[capture.idx[joint]]) / 100 for joint in ('LeftKnee', 'LeftAnkle'))
    return ours / theirs


def gait(rig, path, ahead, right):
    """A stride along (ahead, right) as (R, T) per frame, and how long it takes, s."""
    capture = Capture(path)
    strides = capture.strides(ahead, right)
    if not strides:
        raise SystemExit(f'no steady strides in {path}')
    kept = most_alike(strides, [capture.idx[JOINTS[bone]] for bone in COMPARED])
    turns, hip = close_loop(average(np.stack([s['Q'] for s in kept])), np.mean([s['hip'] for s in kept], 0))
    rest, rest_turns = (x[0] for x in rig.world(rig.R[None], rig.T[None]))
    world = {}
    for bone, joint in JOINTS.items():
        base, side = (bone[:-2], bone[-2:]) if bone[-2:] in ('_l', '_r') else (bone, '')
        align = np.array([0, 0, 0, 1.])
        if base in ALIGNED:
            ours, theirs = ALIGNED[base]
            along = rest[rig.idx[ours + side]] - rest[rig.idx[bone]]
            align = between(along, capture.offsets[capture.idx[('Left' if side == '_l' else 'Right') + theirs]])
        world[bone] = qmul(turns[:, capture.idx[joint]], qmul(align[None], rest_turns[rig.idx[bone]][None]))
    R, T = np.repeat(rig.R[None], FRAMES + 1, 0), np.repeat(rig.T[None], FRAMES + 1, 0)
    for i in rig.order:
        if rig.names[i] in world:
            above = rig.parent[i]
            parent = world.get(rig.names[above])
            if parent is None:
                parent = np.repeat(rest_turns[above][None], FRAMES + 1, 0)
            R[:, i] = qmul(qinv(parent), world[rig.names[i]])
    pelvis = rig.idx['pelvis']
    above = rig.parent[pelvis]
    place = hip * leg_ratio(rig, rest, capture)
    place[:, [0, 2]] += rest[pelvis][[0, 2]]
    T[:, pelvis] = qrot(qinv(rest_turns[above])[None], place - rest[above])
    return R, T, np.mean([s['time'] for s in kept])
