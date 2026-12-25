"""
Shimmy: one step along the ledge. The leading hand goes out, the hips swing under it, the other hand closes up, and the
feet follow one at a time. The travel, the order of the hands and the footwork are planned. Captured, from a man
swinging as he hangs (01_12): how his hips go from side to side and toward the wall, and how trunk and head turn with
it (and the legs, in the free hang); one swing of 2.1 s, played in the time of the step and scaled down.
The steps chain, so a clip ends in the pose it begins with.
"""
from dataclasses import dataclass

import numpy as np

from body import Body
from hang import ELBOWS, FEET, FPS, KNEES, LEGS, TRUNK, captured, from_usual, posed
from holds import EDGE, GRIP, SIDES, UP, WRIST, fit_arm, fit_leg, foot_placing, keep_in_reach
from limbs import ARM, LEG
from push import bump, ease
from reach import gaze, holding
from skeleton import qaxis, qmix, qmul, qnorm

# How far one step takes him, m (LEDGE.shimmyStep in the game), and its frames.
STEP, FRAMES = .45, 13
# Planned as he goes to his left, +X; the step to his right is its mirror image.
LEAD, TRAIL = '_l', '_r'
# When each hand, and each foot, leaves its hold and lands, as shares of the step.
HANDS = {LEAD: (.08, .42), TRAIL: (.55, .9)}
STEPS = {LEAD: (.18, .48), TRAIL: (.62, .92)}
# How much slower than on average he travels as a step begins and ends, and faster halfway.
UNEVEN = .25
# The share of the captured swing that falls on the start of the step: his hips trail furthest as the hand goes out.
PHASE = .31
# The way of a hand on its way: below and out from the lip, so that the arm that moves is bent; a sole barely leaves
# the stone, and stays turned as it stands, or the knee would be thrown out to the side.
HAND_WAY, SOLE_WAY, SOLE_TURN = np.array([0, -.07, -.11]), np.array([0, .04, -.04]), .85
X = np.array([1., 0, 0])
Z = np.array([0, 0, 1.])


@dataclass
class Timing:
    """Seconds a step lasts, when each limb leaves its hold and lands (0..1), and the travel at even moments."""
    duration: float
    lead: tuple
    trail: tuple
    feet: dict
    travel: list


def travel_of(phase):
    """How much of the step he has travelled."""
    return phase - UNEVEN * np.sin(2 * np.pi * phase) / (2 * np.pi)


def at_phase(track, phase):
    """A loop (its last frame the first again) read at the shares `phase` of its length."""
    x = (phase % 1) * (len(track) - 1)
    i = np.floor(x).astype(int)
    k = (x - i)[:, None]
    if track.shape[-1] == 4:
        return qmix(track[i], track[i + 1], k)
    return track[i] + (track[i + 1] - track[i]) * k


def arc(k):
    return np.sin(np.pi * k)[:, None]


def limb_path(home, gone, lift, k):
    """Where a hand or foot is, from his root: `gone` of its step ahead of the root, lifted `lift` on the way."""
    return home + X * (STEP * gone)[:, None] + lift * arc(k)


def trunk(phase, swing, gain):
    """The captured turns of the swing, and the shoulder of the hand that travels rising to it."""
    changes = {bone: at_phase(from_usual(swing[bone], gain), phase + PHASE) for bone in TRUNK}
    reaching, closing = bump(phase, *HANDS[LEAD], .08), bump(phase, *HANDS[TRAIL], .1)
    for limb, lift in ((LEAD, 15 * reaching - 4 * closing), (TRAIL, 15 * closing - 4 * reaching)):
        bone = 'clavicle' + limb
        changes[bone] = qnorm(qmul(qaxis(Z, np.radians(lift) * SIDES[limb]), changes[bone]))
    changes['spine_03'] = qnorm(qmul(qaxis(UP, np.radians(7) * SIDES[LEAD]), changes['spine_03']))
    return changes


def step(hero, stance, swing, under, braced):
    """One step as a Body, to his left. Three are posed and the middle one kept, so that its ends join."""
    at = np.arange(-FRAMES, 2 * FRAMES + 1) / FRAMES
    phase = at % 1
    travel = travel_of(phase)
    changes = trunk(phase, swing, .35 if braced else .55)
    if not braced:
        changes.update({bone: at_phase(from_usual(swing[bone], .45), phase + PHASE) for bone in LEGS})
    body = posed(hero, stance.turns, len(at), changes)
    weight = (bump(phase, *HANDS[LEAD], .08) + bump(phase, *HANDS[TRAIL], .1))[:, None]
    body.set_hips(stance.hips + (.36 if braced else .55) * at_phase(under - under.mean(0), phase + PHASE)
                  - UP * .025 * weight)

    hands = {side: ease(phase, *HANDS[side]) for side in SIDES}
    wrists = {side: limb_path(WRIST[side], hands[side] - travel, HAND_WAY, hands[side])
              for side in SIDES}
    feet = {side: ease(phase, *STEPS[side]) for side in SIDES}
    balls = {side: limb_path(FEET[side], feet[side] - travel, SOLE_WAY, feet[side]) for side in SIDES}
    turned = {side: np.maximum(SOLE_TURN, holding(feet[side])) for side in SIDES}
    held = np.ones(len(at))
    holds = [(ARM, side, wrists[side], held) for side in SIDES]
    if braced:
        holds += [(LEG, side, foot_placing(body, side, balls[side], turned[side])[0], holding(feet[side])) for side in SIDES]
    keep_in_reach(body, holds)

    # He looks where he is going, most as the hand sets out.
    ahead = np.array([0, GRIP - .2, EDGE + .2]) + X * (.55 + STEP * (1 - travel))[:, None]
    gaze(body, ahead, .55 + .25 * np.cos(2 * np.pi * (phase - .1)))
    for side in SIDES:
        fit_arm(body, side, wrists[side], ELBOWS[side], holding(hands[side]))
        if braced:
            fit_leg(body, side, balls[side], KNEES[side], turned[side])
    middle = Body(hero, FRAMES + 1)
    middle.R, middle.T = body.R[FRAMES:2 * FRAMES + 1].copy(), body.T[FRAMES:2 * FRAMES + 1].copy()
    middle.R[-1], middle.T[-1] = middle.R[0], middle.T[0]
    return middle


def shimmy_clips(hero, take, braced, free, start, end, seconds, fade):
    """The four steps as Bodies, and the timing of the one to his left."""
    swing, under = captured(take, start, end, seconds, fade)
    bodies = {}
    for name, stance, on_wall in (('Shimmy', braced, True), ('Shimmy_Free', free, False)):
        left = step(hero, stance, swing, under, on_wall)
        bodies[f'{name}_L'], bodies[f'{name}_R'] = left, left.mirrored()
    shares = lambda pair: tuple(float(x) for x in pair)
    return bodies, Timing(FRAMES / FPS, shares(HANDS[LEAD]), shares(HANDS[TRAIL]),
                          {'L': shares(STEPS[LEAD]), 'R': shares(STEPS[TRAIL])},
                          [round(float(x), 3) for x in travel_of(np.linspace(0, 1, 21))])
