"""Spans of the takes of the CMU library (BVH), by our bones: where each joint is and how its bone is turned."""
from types import SimpleNamespace

import numpy as np

from capture import Capture, smooth, yaw_turn
from skeleton import qmul, qnorm, qrot

FPS = 120
# The BVH conversion's unit is 1/0.45 inch.
METRES = .0254 / .45
# Marker jitter is evened out over this many frames either side.
JITTER = 5
# Our bone -> the capture's joint, at which the bone starts.
JOINTS = {
    'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'Spine', 'spine_03': 'Spine1', 'neck_01': 'Neck1', 'Head': 'Head',
}
for _side, _word in (('_l', 'Left'), ('_r', 'Right')):
    for _bone, _joint in (('clavicle', 'Shoulder'), ('upperarm', 'Arm'), ('lowerarm', 'ForeArm'), ('hand', 'Hand'),
                          ('thigh', 'UpLeg'), ('calf', 'Leg'), ('foot', 'Foot'), ('ball', 'ToeBase')):
        JOINTS[_bone + _side] = _word + _joint


class Take:
    def __init__(self, path):
        capture = Capture(path)
        columns = [capture.idx[joint] for joint in JOINTS.values()]
        self.places = capture.P[:, columns] * (100 * METRES)
        turns = capture.Q[:, columns]
        # A turn and its negative are the same one; keep each joint's on one side so that frames can be averaged.
        flips = np.cumprod(np.where((turns[1:] * turns[:-1]).sum(-1, keepdims=True) < 0, -1, 1), 0)
        turns[1:] *= flips
        self.turns = turns
        # Where each bone's joint lies from the one before it, at the capture's rest.
        self.offsets = {bone: capture.offsets[capture.idx[joint]] for bone, joint in JOINTS.items()}

    def span(self, start, end, count, clock=lambda share: share, heading=None):
        """
        `count` moments from `start` to `end` s, smoothed and turned so that on average he faces +Z, or so that
        `heading` (rad about +Y, from +Z) becomes +Z. They are evenly spaced, or at the shares of the span that `clock`
        makes of even ones.
        `places[bone]` is (count, 3) in metres, `turns[bone]` (count, 4) in the world.
        """
        first, last = int(start * FPS) - JITTER, int(np.ceil(end * FPS)) + JITTER + 1
        at = (start + (end - start) * clock(np.linspace(0, 1, count))) * FPS - first

        def sample(track):
            even = smooth(track[first:last], JITTER * 2 + 1)
            i = np.minimum(at.astype(int), len(even) - 2)
            k = (at - i).reshape((-1,) + (1,) * (even.ndim - 1))
            return even[i] + (even[i + 1] - even[i]) * k

        places, turns = sample(self.places), qnorm(sample(self.turns))
        if heading is None:
            facing = qrot(turns[:, 0], np.array([0, 0, 1.]))
            heading = np.arctan2(facing[:, 0].mean(), facing[:, 2].mean())
        unturn = yaw_turn(-heading)
        return SimpleNamespace(places={bone: qrot(unturn, places[:, i]) for i, bone in enumerate(JOINTS)},
                               turns={bone: qmul(unturn, turns[:, i]) for i, bone in enumerate(JOINTS)})
