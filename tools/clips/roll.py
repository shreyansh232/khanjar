"""
A roll over the shoulder, cut from a take of the CMU library and fitted to the hero: from the crouch as his hands go
forward to the rise from his knee. The game drives him along, so the clip stays where it is; and it lays whatever of
him is lowest on the ground (ON_THE_FLOOR in src/characters/motion/bakedClip.ts).
"""
import numpy as np

from body import Body, Hero
from cmu import FPS as CAPTURE_FPS, METRES, Take
from ground import whole
from limbs import LEG, length
from skeleton import Rig

FPS = 30
# The take used, and its SHA-256.
TAKES = {'127_24.bvh': 'a707c094b8f213c1e641da584357eb7402fdb75ab55e224bf9113cec89cb8bab'}
# Seconds into the take.
START, END = .4, 1.74


def roll_clips(sources, hero_path, clip_rig):
    """The roll as (R, T, seconds per frame), on `clip_rig`."""
    hero = Hero(Rig(hero_path), clip_rig)
    take = Take(sources / next(iter(TAKES)))
    count = round((END - START) * FPS) + 1
    chord = take.places[int(END * CAPTURE_FPS), 0] - take.places[int(START * CAPTURE_FPS), 0]
    span = take.span(START, END, count, heading=np.arctan2(chord[0], chord[2]))
    theirs = sum(np.linalg.norm(take.offsets[bone + '_l']) for bone in ('calf', 'foot')) * METRES
    hips = span.places['pelvis'] * (length(Body(hero, 1), LEG, '_l') / theirs)
    body = whole(hero, take, span, count)
    body.set_hips(hips * np.array([0, 1., 0]))
    return {'Roll_Shoulder': (*body.on(clip_rig), 1 / FPS)}
