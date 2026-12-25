"""
Starts, stops and turns on the ground, cut from captures of the CMU library and fitted to the hero's legs. In the game
the body is moved by code and the clip is shown by the metres it has covered (a start) or still has to go (a stop), so
the captured travel is taken out of each clip and printed for the game as a table.
"""
from dataclasses import dataclass

import numpy as np

from body import MOVED, Body, Hero
from cmu import FPS as CAPTURE_FPS, METRES, Take
from footwork import SIDES, contacts, plant, spans
from limbs import LEG, curl, length
from skeleton import Rig, between, qmul

FPS = 30
# The takes used, and their SHA-256.
TAKES = {
    '16_57.bvh': 'b400e99a6acc63ccf04434a678c82673ad58f93f87bdaac87303c2dc2f775afc',
    '104_54.bvh': 'a4b70526424ddf18cc0341f4689457a569b99e415925c5f7a8e9b5a5b8981b74',
    '127_20.bvh': '7ce0ffd2892d52d94855c90542a7e160d3fc2dd4c11a668218eed59dc70bb11e',
    '16_33.bvh': 'e4600cd3ab9bc61ce24d15fd40d07bcd1e8782c0bccc5899a4e8bdc12c97d240',
}
# What each clip is made of: take, from, to (s), and whether it sets off or comes to rest.
CUTS = {
    'Start_Run': ('104_54', .62, 1.7, 'start'),
    'Stop_Run': ('16_57', .34, 1.9, 'stop'),
    'Stop_Sprint': ('127_20', .45, 1.85, 'stop'),
    'Stop_Walk': ('16_33', .7, 2.36, 'stop'),
}
# Stops come with either foot in front: the game takes the one that matches the foot he is on.
MIRRORED = ('Stop_Run', 'Stop_Sprint', 'Stop_Walk')
# The two skeletons rest in different poses: these bones are lined up with the capture's, [bone]: the bone that follows.
ALIGNED = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot'}
# A hand on the run is half closed: bend of the three joints of the fingers and of the thumb, rad.
FINGER_CURL, THUMB_CURL = np.radians([35, 50, 35]), np.radians([15, 25, 20])
# How many even moments of a clip the table of its travel gives.
SAMPLES = 33
# Within this of where he ends up, m, a stopping man has arrived: what is left is settling, on a root that stands.
ARRIVED = .06


@dataclass
class Travel:
    """A clip's seconds, metres of travel at even moments, when which foot lands, and (a start) the stride it ends in."""
    duration: float
    travel: tuple
    lands: tuple
    phase: float | None

    def entry(self, name):
        """The clip's line of GROUND_CLIPS in src/characters/motion/groundClips.ts."""
        lands = ', '.join(f"[{at}, '{foot}']" for at, foot in self.lands)
        phase = '' if self.phase is None else f' phase: {self.phase},'
        travel = ', '.join(str(x) for x in self.travel)
        return f'  {name}: {{\n    duration: {self.duration},{phase} lands: [{lands}],\n    travel: [{travel}],\n  }},'


def whole(hero, take, span, count):
    """The captured man's pose on the hero, every bone turned as his is; hands rest, fingers half closed."""
    body = Body(hero, count)
    for bone in MOVED:
        base, side = (bone[:-2], bone[-2:]) if bone[-2:] in SIDES else (bone, '')
        if bone not in span.turns or base == 'hand':
            continue
        align = np.array([0, 0, 0, 1.])
        if base in ALIGNED:
            child = ALIGNED[base] + side
            align = between(hero.rest_places[child] - hero.rest_places[bone], take.offsets[child])
        body.set_turn(bone, qmul(span.turns[bone], qmul(align, hero.rest_turns[bone])[None]))
    for side in SIDES:
        curl(body, side, np.tile(FINGER_CURL, (count, 1)), np.tile(THUMB_CURL, (count, 1)))
    return body


def travelled(z, kind):
    """The root's progress along the way: never backward, and for a stop standing once he has all but arrived."""
    forward = np.maximum.accumulate(z)
    if kind == 'start':
        return forward
    return np.minimum(forward, forward[np.argmax(forward[-1] - forward < ARRIVED)])


def stride_phase(down, count):
    """Where in the stride (0: left foot lands, .5: right) the last frame is, from the last landings."""
    lands = sorted((first, side) for side in SIDES for first, _ in spans(down[side]))
    (before, _), (last, side) = lands[-2:]
    return float(((0 if side == '_l' else .5) + (count - 1 - last) / (2 * (last - before))) % 1)


def cut(hero, take, start, end, kind):
    """One clip as a Body, its root's progress taken out, and its Travel."""
    count = round((end - start) * FPS) + 1
    chord = take.places[int(end * CAPTURE_FPS), 0] - take.places[int(start * CAPTURE_FPS), 0]
    span = take.span(start, end, count, heading=np.arctan2(chord[0], chord[2]))
    theirs = sum(np.linalg.norm(take.offsets[bone + '_l']) for bone in ('calf', 'foot')) * METRES
    scale = length(Body(hero, 1), LEG, '_l') / theirs
    hips = span.places['pelvis'] * scale
    balls = {side: span.places['ball' + side] * scale for side in SIDES}
    floor = np.percentile(np.concatenate([ball[:, 1] for ball in balls.values()]), 2)
    down = contacts(balls, floor, (count - 1) / (end - start))

    # The root goes straight from where he starts to where he ends, as far along at each moment as he is.
    along = travelled(hips[:, 2] - hips[0, 2], kind)
    # Over him where he stands: at the start of a start, at the end of a stop.
    over = hips[-1, 2] - along[-1] if kind == 'stop' else hips[0, 2]
    aside = hips[0, 0] + (hips[-1, 0] - hips[0, 0]) * along / along[-1]
    root = np.stack([aside, 0 * along, over + along], 1)
    body = whole(hero, take, span, count)
    body.set_hips(hips - root)
    # Stood on the floor by the foot that stands.
    ground = hero.rest_places['ball_l'][1]
    low = np.concatenate([body.place('ball' + side)[down[side], 1] for side in SIDES])
    body.set_hips(body.place('pelvis') + np.array([0, ground - np.median(low), 0]))
    plant(body, down, root, ground)

    covered = along[-1] - along if kind == 'stop' else along - along[0]
    lands = tuple(sorted((round(float(first / (count - 1)), 3), side[1]) for side in SIDES for first, _ in spans(down[side])))
    travel = tuple(round(float(x), 3) for x in np.interp(np.linspace(0, 1, SAMPLES), np.linspace(0, 1, count), covered))
    phase = None if kind == 'stop' else round(stride_phase(down, count), 3)
    return body, Travel(round((count - 1) / FPS, 3), travel, lands, phase)


def ground_clips(sources, hero_path, clip_rig):
    """Every ground clip as (R, T, seconds per frame), on `clip_rig`, and each one's Travel."""
    hero = Hero(Rig(hero_path), clip_rig)
    takes = {name[:-4]: Take(sources / name) for name in TAKES}
    clips, travels = {}, {}
    for name, (take, start, end, kind) in CUTS.items():
        body, travels[name] = cut(hero, takes[take], start, end, kind)
        clips[name] = body
        if name in MIRRORED:
            clips[name + '_Mirrored'] = body.mirrored()
    return {name: (*body.on(clip_rig), 1 / FPS) for name, body in clips.items()}, travels
