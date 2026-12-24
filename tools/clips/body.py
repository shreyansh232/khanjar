"""
The hero's own skeleton as the game builds him, over many frames at once: climbing poses are fitted on his bone
lengths, then handed to the skeleton the clips are made on. See src/characters/factory.ts and build.ts.
"""
import numpy as np

from reshape import raise_hips
from skeleton import qinv, qmul

# The game stands him 1.78 m tall; the figure is the height noted in his model.
HEIGHT = 1.78 / 1.7644
# What the game adds to his hips on top of the clips' scaled by his legs (`raise` of buildOf), in the rig's units.
RAISE = np.array([0, 0, .012])
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')
# Every bone a climbing clip poses, parents before children.
MOVED = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']
for _side in ('_l', '_r'):
    MOVED += [bone + _side for bone in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball')]
    MOVED += [f'{finger}_0{n}{_side}' for finger in FINGERS for n in (1, 2, 3)]


class Hero:
    def __init__(self, rig, clip_rig):
        """`rig` is the hero's skeleton, `clip_rig` the one the clips are made on."""
        self.leg_ratio = leg(rig) / leg(clip_rig)
        rig.T = rig.T * HEIGHT
        self.rig = rig
        places, turns = (x[0] for x in rig.world(rig.R[None], rig.T[None]))
        self.rest_places = {name: places[i] for name, i in rig.idx.items()}
        self.rest_turns = {name: turns[i] for name, i in rig.idx.items()}


def leg(rig):
    places = rig.world(rig.R[None], rig.T[None])[0][0]
    return places[rig.idx['thigh_l'], 1] - places[rig.idx['foot_l'], 1]


class Body:
    """A pose per frame. Every change of a bone takes what hangs from it along."""

    def __init__(self, hero, frames):
        self.hero, self.rig = hero, hero.rig
        self.R = np.repeat(hero.rig.R[None], frames, 0)
        self.T = np.repeat(hero.rig.T[None], frames, 0)

    def __len__(self):
        return len(self.R)

    def place(self, bone):
        return self.rig.world(self.R, self.T)[0][:, self.rig.idx[bone]]

    def turn(self, bone):
        return self.rig.world(self.R, self.T)[1][:, self.rig.idx[bone]]

    def set_turn(self, bone, turn):
        """Turns the bone to `turn` in the world."""
        i = self.rig.idx[bone]
        above = self.rig.world(self.R, self.T)[1][:, self.rig.parent[i]]
        self.R[:, i] = qmul(qinv(above), turn)

    def rotate(self, bone, by):
        """Turns the bone further by the world turn `by`."""
        self.set_turn(bone, qmul(by, self.turn(bone)))

    def set_hips(self, places):
        raise_hips(self.rig, self.R, self.T, places - self.place('pelvis'))

    def mirrored(self):
        """The same poses seen in a glass: left for right."""
        _, turns = self.rig.world(self.R, self.T)
        other = Body(self.hero, len(self))
        rest = self.hero.rest_turns
        for name in (self.rig.names[i] for i in self.rig.order):
            twin = name[:-2] + {'_l': '_r', '_r': '_l'}[name[-2:]] if name[-2:] in ('_l', '_r') else name
            if twin not in self.rig.idx or name not in MOVED:
                continue
            from_rest = qmul(turns[:, self.rig.idx[twin]], qinv(rest[twin]))
            other.set_turn(name, qmul(from_rest * np.array([1, -1, -1, 1]), rest[name]))
        other.set_hips(self.place('pelvis') * np.array([-1, 1, 1]))
        return other

    def on(self, clip_rig):
        """(R, T) per frame for the skeleton the clips are made on."""
        R = np.repeat(clip_rig.R[None], len(self), 0)
        T = np.repeat(clip_rig.T[None], len(self), 0)
        for name in MOVED:
            R[:, clip_rig.idx[name]] = self.R[:, self.rig.idx[name]]
        pelvis = self.rig.idx['pelvis']
        T[:, clip_rig.idx['pelvis']] = (self.T[:, pelvis] / HEIGHT - RAISE) / self.hero.leg_ratio
        return R, T
