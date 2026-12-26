"""Builds public/assets/characters/animations.glb. See tools/README.md."""
import argparse
import hashlib
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))  # `python3 -I` leaves the script's own folder out

from body import FINGERS
from climb import TAKES, climb_clips
from fight import BONES as FIGHT_BONES, TAKES as FIGHT_TAKES, fight_clips
from ground import TAKES as GROUND_TAKES, ground_clips
from over import TAKES as OVER_TAKES, over_clips
from reshape import join, raise_hips, restride, smooth_loop
from retarget import gait
from roll import TAKES as ROLL_TAKES, roll_clips
from sneak import TAKES as SNEAK_TAKES, sneak_clips
from skeleton import Rig
from swing import SWINGS, TAKES as SWING_TAKES, swung
from write import write_glb

# The hero's model: the climbing clips are fitted to his arms and legs.
HERO = Path(__file__).resolve().parents[2] / 'public/assets/characters/arman.glb'
BASE = 'animations.base.glb'
LIBRARY_2 = 'UAL2_Standard.glb'
SOURCES = {
    BASE: '81bde943c96888685f109a314af39994edfdbf64892b0d3b9386995490d028dc',
    LIBRARY_2: '0815dd05531cae9bc313fc9c0ba81330bc72f8e19ec45f73738e74ddc5796a43',
    'Neutral_FW.bvh': '2f28800baa299547c42c257d1c926172542a1e69b46a3d3e6aa0aded0e9b40f6',
    'Neutral_FR.bvh': 'f46ca526027a3654c8939a0123413f6008906fb32125d5e885eafcaa830831cb',
    'Neutral_BW.bvh': 'cfa225ff3a29a38d11ecd1b72fa0d917ca6c3dc3b24b3d09a4cb5c28ee9dc5b9',
    'Neutral_BR.bvh': '5661951058a5ec50e02a6708a5f9d3ccd09ff768051584cac9611aee8402ea13',
    'Neutral_SW.bvh': '07225ded6df11c4eb97a7b42e6121a9e985ae7e8d0f56f9ca971429f9c507ad9',
    'Neutral_SR.bvh': '804046d4d29109515fa3f6268f85873bab1dc3d08b87dabbe644eddbf00aec71',
    **TAKES,
    **GROUND_TAKES,
    **SWING_TAKES,
    **OVER_TAKES,
    **FIGHT_TAKES,
    **ROLL_TAKES,
    **SNEAK_TAKES,
}

FPS = 60
# The ball of the foot stands this high over the ground, m.
BALL = .015

# Captured gaits: file, travel (ahead, right), stride scaled along and aside, speed, a foot always on the ground.
GAITS = {
    'Walk_Fwd': ('FW', (1, 0), 1.5, 1, 1.12, False),
    'Jog_Slow_Fwd': ('FR', (1, 0), 1.65, 1, 1.1, False),
    'Walk_Back': ('BW', (-1, 0), 1.45, 1, 1.1, False),
    'Jog_Back': ('BR', (-1, 0), 1.6, 1, 1, False),
    'Walk_Right': ('SW', (0, 1), 1, 1.4, 1.15, False),
    'Walk_Left': ('SW', (0, -1), 1, 1.4, 1.15, False),
    'Jog_Right': ('SR', (0, 1), 1, 1.35, 1, True),
    'Jog_Left': ('SR', (0, -1), 1, 1.35, 1, True),
}
# Fighting moves: how much of the lunge is left, and the clips joined, with frames where only a part is used.
CUTS = {
    'Cut_A': (.66, ['Sword_Regular_A', 'Sword_Regular_A_Rec']),
    'Cut_B': (.62, ['Sword_Regular_B', 'Sword_Regular_B_Rec']),
    'Counter_Cut': (.62, [('Sword_Block', 6, 21), 'Sword_Regular_B', 'Sword_Regular_B_Rec']),
    'Cut_C': (.66, ['Sword_Regular_C']),
    'Cut_Overhead': (.68, ['Sword_Attack']),
    'Stab_Hook': (.66, ['Melee_Hook', 'Melee_Hook_Rec']),
}
# Clips of the base file the game no longer plays.
DROPPED = {
    'Walk_Loop', 'Sword_Attack', 'Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C', 'Sword_Regular_Combo',
    'Melee_Hook', 'Melee_Hook_Rec', 'NinjaJump_Start', 'NinjaJump_Idle_Loop', 'NinjaJump_Land',
}


class Builder:
    def __init__(self, sources):
        self.sources = sources
        self.rig = Rig(sources / BASE)
        self.library = Rig(sources / LIBRARY_2)

    def take(self, name, fps=FPS):
        """A clip of either library on the game's skeleton, `fps` frames a second."""
        rig = self.rig
        source = rig if name in rig.clips else self.library
        R0, T0 = source.bake(name, fps)
        R, T = np.repeat(rig.R[None], len(R0), 0), np.repeat(rig.T[None], len(R0), 0)
        for bone, i in rig.idx.items():
            if bone in source.idx:
                R[:, i] = R0[:, source.idx[bone]]
                if bone == 'pelvis':
                    T[:, i] = T0[:, source.idx[bone]]
        return R, T

    def gait(self, capture, travel, along, aside, rate, grounded):
        rig = self.rig
        R, T, time = gait(rig, self.sources / f'Neutral_{capture}.bvh', *travel)
        R, T = restride(rig, R, T, along, aside, loop=True)
        self.lower(R, T, np.full(len(R), self.balls(R, T).min() - BALL))
        if grounded:
            self.lower(R, T, smooth_loop(self.balls(R, T) - BALL, 7))
        # The captures have no fingers.
        hands = self.take('Walk_Loop')[0]
        for bone, i in rig.idx.items():
            if bone.startswith(FINGERS):
                R[:, i] = hands[0, i]
        return R, T, time / rate / (len(R) - 1)

    def library_gait(self, name):
        """A gait of the base file as it is, with its seconds per frame."""
        R, T = self.take(name, 30)
        length = max(self.rig.accessor(sampler['input'])[-1, 0] for sampler in self.rig.clips[name]['samplers'])
        return R, T, length / (len(R) - 1)

    def balls(self, R, T):
        """Height of the lower foot's ball, per frame."""
        P, _ = self.rig.world(R, T)
        return np.minimum(P[:, self.rig.idx['ball_l'], 1], P[:, self.rig.idx['ball_r'], 1])

    def lower(self, R, T, by):
        raise_hips(self.rig, R, T, np.stack([0 * by, -by, 0 * by], 1))

    def cut(self, lunge, parts):
        clip = None
        for part in parts:
            name, first, last = part if isinstance(part, tuple) else (part, 0, None)
            R, T = self.take(name)
            piece = (R[first:last], T[first:last])
            clip = join(clip, piece) if clip else piece
        return (*restride(self.rig, *clip, lunge, 1, tall=True), 1 / FPS)

    def clips(self):
        """Every new clip as (R, T, seconds per frame)."""
        made = {name: self.gait(*recipe) for name, recipe in GAITS.items()}
        made.update({name: self.library_gait(name) for name in SWINGS if name not in made})
        armed = swung(self.sources, HERO, self.rig, {name: made[name][:2] for name in SWINGS})
        made.update({name: (*clip, made[name][2]) for name, clip in armed.items()})
        made.update({name: self.cut(*recipe) for name, recipe in CUTS.items()})
        return made


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sources', type=Path, help='folder with the source files listed in tools/README.md')
    parser.add_argument('output', type=Path, help='the GLB to write')
    args = parser.parse_args()
    if args.output.name.startswith('-') or args.output.suffix != '.glb':
        parser.error(f'not a file name for a GLB: {args.output}')
    for name, digest in SOURCES.items():
        path = args.sources / name
        if not path.is_file():
            parser.error(f'missing {path}')
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            parser.error(f'{path} is not the file this was made from')
    return args


def main():
    args = arguments()
    builder = Builder(args.sources)
    climbing, timings = climb_clips(args.sources, HERO, builder.rig)
    ground, travels = ground_clips(args.sources, HERO, builder.rig)
    over, leaps = over_clips(args.sources, HERO, builder.rig)
    creeping, creep = sneak_clips(args.sources, HERO, builder.rig)
    fighting = fight_clips(args.sources, HERO, builder.rig)
    rolling = roll_clips(args.sources, HERO, builder.rig)
    made = {**builder.clips(), **climbing, **ground, **over, **rolling, **creeping, **fighting}
    size, count = write_glb(args.output, builder.rig, DROPPED | set(made), made, dict.fromkeys(fighting, FIGHT_BONES))
    print(f'{args.output}: {count} clips, {size} bytes')
    for name, timing in timings.items():
        print(f'{name} in src/characters/motion/climbClips.ts:')
        print(timing)
    print('GROUND_CLIPS in src/characters/motion/groundClips.ts:')
    print('\n'.join(travel.entry(name) for name, travel in travels.items()))
    print('VAULT_CLIPS in src/characters/motion/vaultClips.ts:')
    print('\n'.join(leap.entry(name) for name, leap in leaps.items()))
    print('In src/characters/motion/gaits.ts:')
    print(creep)


if __name__ == '__main__':
    main()
