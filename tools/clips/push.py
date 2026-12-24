"""
The plan of a reach up: how the hips go up, when each hand and foot leaves its hold and lands, and where it goes on
the way. None of this is captured; it is worked out from what the game's ledges and the hero's arms and legs allow.
Times are shares of the clip's length, places are from his root, which climbs under them.
"""
import numpy as np

from hang import FEET
from holds import SIDES, UP, WRIST

# The climb of this much is what the clip is made for; the game's rows are 0.7 to 1.4 m apart.
STEP_UP = 1.0
LEAD, TRAIL = '_r', '_l'
# The hips go up, in one push, between these.
PUSH = (.12, .72)
# Each hand's way to the next ledge: off the old one, onto the new one. The leading arm can only get there once the
# push is nearly done, and until then the other bears down on the old ledge.
HANDS = {LEAD: (.17, .58), TRAIL: (.57, .8)}
# Each step: off the wall, on again, and how much of the climb the foot has made by then. One leg always stands while
# the other steps. The last step is only a settling one, which the next reach may cut short.
STEPS = {
    LEAD: ((0, .16, .22), (.38, .53, 1.0)),
    TRAIL: ((.16, .38, .56), (.53, .77, .9), (.805, 1.0, 1.0)),
}


def ease(at, off, on):
    """0 up to `off`, 1 from `on`, and no jolt between."""
    u = np.clip((at - off) / (on - off), 0, 1)
    return u * u * (3 - 2 * u)


def rise_of(at):
    """How much of the climb is done: the speed is a bell over the push, nothing at either end (minimum jerk)."""
    u = np.clip((at - PUSH[0]) / (PUSH[1] - PUSH[0]), 0, 1)
    return u * u * u * (10 - 15 * u + 6 * u * u)


def bump(at, start, end, width):
    """1 between `start` and `end`, easing from and to 0 over `width` outside them."""
    return ease(at, start - width, start) * (1 - ease(at, end, end + width))


def arc(u):
    return np.sin(np.pi * u)[:, None]


def wrist_path(side, at):
    """The wrist: off the old edge, up close to the wall past it and the head, and onto the new one."""
    u = ease(at, *HANDS[side])
    # The leading hand swings a little wide of the head; the trailing one stays in front of the chest.
    out = np.array([.04 * SIDES[side], 0, -.1]) if side == LEAD else np.array([0, 0, -.07])
    return WRIST[side] + UP * (STEP_UP * (u - rise_of(at)))[:, None] + out * arc(u)


def ball_path(side, at):
    """The ball of the foot: up the wall step by step, wide enough that the knee has its room beside the hip."""
    climbed, lift, made = 0, 0, 0
    for off, on, height in STEPS[side]:
        u = ease(at, off, on)
        climbed = climbed + (height - made) * u
        # A small step barely leaves the stone.
        lift = lift + arc(u) * min(1, 3 * (height - made))
        made = height
    wide = .06 * SIDES[side] * bump(at, STEPS[side][0][1], .7, .15)
    up = UP * (STEP_UP * (climbed - rise_of(at)))[:, None]
    return FEET[side] + up + np.array([1., 0, 0]) * wide[:, None] + np.array([0, .03, -.08]) * lift


def standing(side, at):
    """1 while the foot stands on the wall, 0 while well on its way."""
    held = np.ones(len(at))
    for off, on, _ in STEPS[side]:
        u = ease(at, off, on)
        held *= 1 - ease(np.minimum(u, 1 - u), 0, .25)
    return held
