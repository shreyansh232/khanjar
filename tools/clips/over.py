"""
Running over something low, cut from a running jump of the CMU library and fitted to the hero's legs. The game carries
him over and lifts him as high as the thing stands; the clip has the shape of the leap, from the step he takes off from
to the frame his feet touch down. Over something high the same leap is laid on its side, so that a hand reaches the top.
"""
from dataclasses import dataclass

import numpy as np

from body import Body, Hero
from cmu import FPS as CAPTURE_FPS, METRES, Take
from ground import whole
from limbs import LEG, length
from skeleton import Rig, qaxis

FPS = 30
# The take used, and its SHA-256.
TAKES = {'127_28.bvh': '69cf8b3d5b3129c8844e0b775000daff4985bf4409e6051b5d40fd2c5fa05a7b'}
# The take-off foot comes down, leaves the ground, and both feet touch down again, s into the take.
STEPS, LIFTS, LANDS = .38, .53, 1.04
# The take leads with the right leg: the left takes off, and it is the left hand that goes on a high top.
OFF, HAND = '_l', '_l'
# Over something high: how far his hips roll onto the hand's side, and how much of that his back and his head take back.
BANK, BACK, NECK = np.radians(64), np.radians(14), np.radians(20)


@dataclass
class Leap:
    """What the game has to know of one clip: its moments, and where the man in it is at two of them, m from his root."""
    duration: float
    lift: float
    peak: float
    # His take-off ankle as the clip begins: to his left, up, ahead.
    plant: tuple
    # At the peak: how high his lowest foot or knee is, and where the shoulder of the hand's side is (to his left, up).
    clear: float
    shoulder: tuple

    def entry(self, name):
        """The clip's line of VAULT_CLIPS in src/characters/motion/vaultClips.ts."""
        pair = lambda values: ', '.join(str(x) for x in values)
        return (f'  {name}: {{ duration: {self.duration}, lift: {self.lift}, peak: {self.peak}, plant: [{pair(self.plant)}], '
                f'clear: {self.clear}, shoulder: [{pair(self.shoulder)}] }},')


def cut(hero, take):
    """The leap over the spot he stands on, and how high the take has his hips above where they would be on the ground."""
    count = round((LANDS - STEPS) * FPS) + 1
    at = np.linspace(STEPS, LANDS, count)
    chord = take.places[int(LANDS * CAPTURE_FPS), 0] - take.places[int(STEPS * CAPTURE_FPS), 0]
    span = take.span(STEPS, LANDS, count, heading=np.arctan2(chord[0], chord[2]))
    theirs = sum(np.linalg.norm(take.offsets[bone + '_l']) for bone in ('calf', 'foot')) * METRES
    hips = span.places['pelvis'] * (length(Body(hero, 1), LEG, '_l') / theirs)
    # The game carries him along and across: only his height is left in the clip.
    aside = hips[:, 0] - np.linspace(hips[0, 0], hips[-1, 0], count)
    body = whole(hero, take, span, count)
    body.set_hips(np.stack([aside, hips[:, 1], 0 * aside], 1))
    standing = at < LIFTS - .05
    rest = hero.rest_places['ball' + OFF][1]
    body.set_hips(body.place('pelvis') + np.array([0, rest - np.median(body.place('ball' + OFF)[standing, 1]), 0]))
    # In the air the game gives him the height: the clip keeps the line from where he left the ground to where he lands.
    height = body.place('pelvis')[:, 1]
    flying = at > LIFTS
    line = np.where(flying, np.interp(at, [LIFTS, LANDS], [np.interp(LIFTS, at, height), height[-1]]), height)
    rise = np.maximum(0, height - line)
    body.set_hips(body.place('pelvis') - rise[:, None] * np.array([0, 1., 0]))
    return body, rise


def laid_over(body, rise):
    """The leap banked onto the hand's side as he goes over: hips and legs swung out to the other, his head level."""
    peak = int(rise.argmax())
    step = np.arange(len(body))
    ease = lambda share: share * share * (3 - 2 * share)
    lift = (LIFTS - STEPS) * FPS
    banked = np.where(step <= peak, ease(np.clip((step - lift + 2) / (peak - lift + 2), 0, 1)),
                      ease(np.clip((len(body) - 1 - step) / (len(body) - 1 - peak), 0, 1)))
    # About the way ahead: to the left is a turn the negative way.
    toward = -1 if HAND == '_l' else 1
    body.rotate('pelvis', qaxis([0, 0, 1], toward * BANK * banked))
    body.rotate('spine_01', qaxis([0, 0, 1], -toward * BACK * banked))
    for bone in ('neck_01', 'Head'):
        body.rotate(bone, qaxis([0, 0, 1], -toward * NECK * banked))
    return body


def leap(body, peak, hand=HAND, off=OFF):
    legs = [body.place(bone + side)[peak, 1] for bone in ('calf', 'foot', 'ball') for side in ('_l', '_r')]
    shoulder = body.place('upperarm' + hand)[peak]
    number = lambda x: round(float(x), 3)
    return Leap(number((len(body) - 1) / FPS), number(LIFTS - STEPS), number(peak / FPS),
                tuple(number(x) for x in body.place('foot' + off)[0]), number(min(legs)),
                (number(shoulder[0]), number(shoulder[1])))


def over_clips(sources, hero_path, clip_rig):
    """Every clip that goes over something as (R, T, seconds per frame), on `clip_rig`, and each one's Leap."""
    hero = Hero(Rig(hero_path), clip_rig)
    take = Take(sources / next(iter(TAKES)))
    plain, rise = cut(hero, take)
    banked = laid_over(cut(hero, take)[0], rise)
    peak = int(rise.argmax())
    bodies, leaps = {}, {}
    # Named by the leg that leads.
    for name, body in (('Vault', plain), ('Vault_Hand', banked)):
        for lead, posed, hand, off in (('_R', body, HAND, OFF), ('_L', body.mirrored(), '_r', '_r')):
            bodies[name + lead] = posed
            leaps[name + lead] = leap(posed, peak, hand, off)
    return {name: (*body.on(clip_rig), 1 / FPS) for name, body in bodies.items()}, leaps
