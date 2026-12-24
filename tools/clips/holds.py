"""
The wall a climber hangs on, as the game has it (src/player/ledgePose.ts, src/world/ledgeRows.ts), and the fitting of
a posed trunk's hands and feet to it. Metres from his root: +X his left, +Y up, +Z into the wall.
"""
import numpy as np

from limbs import ARM, LEG, bend, curl, hand_turn, lay, length, loose_turn, stand
from skeleton import qmix
from reshape import smooth

WALL = .34
# The top edge of the ledge he hangs from: this high, and this far short of the wall.
GRIP = 1.72
EDGE = WALL - .12
UP = np.array([0, 1., 0])
SIDES = {'_l': 1, '_r': -1}
# A wrist under its hold, the palm on the edge.
WRIST = {side: np.array([.21 * sign, GRIP - .065, EDGE]) for side, sign in SIDES.items()}
# A ball joint rides this far out of the stone with the sole on it.
BALL_OUT = .03
# Neither a knee nor an elbow comes nearer the wall's face than this.
KNEE_LIMIT, ELBOW_LIMIT = WALL - .07, WALL - .05


def on_wall(across, height):
    """Where the ball of a foot stands on the stone."""
    return np.array([across, height, WALL - BALL_OUT])


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def blend(a, b, k):
    """Directions: `a` turned to `b` as far as `k`, a number a frame."""
    return unit(a + (b - a) * k[:, None])


def clear_of_wall(body, chain, side, goal, pole, limit, aside):
    """Bends the limb, its middle joint swung aside as far as it takes to keep it out of the stone."""
    joint = chain[1] + side
    pole = np.broadcast_to(pole, goal.shape).copy()
    swung = np.zeros(len(goal))
    for _ in range(40):
        bend(body, chain, side, goal, unit(pole + swung[:, None] * aside))
        deep = body.place(joint)[:, 2] > limit
        if not deep.any():
            return
        swung += .1 * deep
    bend(body, chain, side, goal, unit(pole + np.maximum(smooth(swung, 7), swung)[:, None] * aside))


def fit_arm(body, side, wrist, elbow, grip, press=0):
    """
    The wrist on `wrist`. `grip` (0..1 a frame) is how much the hand holds the ledge rather than travels, `press`
    how much it bears down on it from above, the arm below the shoulder, rather than hanging from it.
    """
    sign, frames = SIDES[side], len(body)
    aside = np.array([sign, -.3, -.8])
    clear_of_wall(body, ARM, side, wrist, elbow, ELBOW_LIMIT, aside)
    press = np.broadcast_to(press, frames)

    def every(direction):
        return np.broadcast_to(unit(np.array(direction, float)), (frames, 3))

    # Hanging, the palm lies up the ledge's face, the hands turned in a little, and the fingers bend over its edge.
    hung = hand_turn(body, side, every([-.12 * sign, 1, .03]), every([0, -.03, 1]))
    # Bearing down, the heel of the hand is on its edge and the fingers lie over the top.
    flat = hand_turn(body, side, every([-.8 * sign, .6, .1]), every([0, -.15, 1]))
    held = qmix(hung, flat, press[:, None])
    # Travelling, the hand is between the wrist as it falls and fingers up toward the hold, so they miss his head.
    travelling = qmix(loose_turn(body, side), hand_turn(body, side, every([0, 1, .15]), every([0, -.15, 1])), .7)
    lay(body, side, qmix(travelling, held, grip[:, None]))
    relaxed, hooked = np.radians([14, 22, 14]), np.radians([74, 40, 28])
    fingers = relaxed + (hooked * (1 - .8 * press[:, None]) - relaxed) * grip[:, None]
    curl(body, side, fingers, np.broadcast_to(np.radians([8, 16, 16]), (frames, 3)))


def foot_placing(body, side, ball, planted):
    """Where the ankle goes for the ball to be on `ball`, and which way the foot and its sole then face."""
    sign, frames = SIDES[side], len(body)
    rest = body.hero.rest_places
    up_the_wall = unit(np.array([.22 * sign, .66, .72]))
    hanging = unit(np.array([.15 * sign, -.6, .8]))
    toes = blend(np.broadcast_to(hanging, (frames, 3)), np.broadcast_to(up_the_wall, (frames, 3)), planted)
    against = unit(np.array([0, 0, 1.]) - up_the_wall * up_the_wall[2])
    sole = blend(np.broadcast_to([0, -1., 0], (frames, 3)), np.broadcast_to(against, (frames, 3)), planted)
    return ball - toes * np.linalg.norm(rest['ball' + side] - rest['foot' + side]), toes, sole


def fit_leg(body, side, ball, knee, planted):
    """The ball of the foot on `ball`; `planted` (0..1 a frame) is how much it stands on the wall."""
    sign, frames = SIDES[side], len(body)
    ankle, toes, sole = foot_placing(body, side, ball, planted)
    clear_of_wall(body, LEG, side, ankle, knee, KNEE_LIMIT, np.array([sign, .1, -.5]))
    spread = blend(toes, np.broadcast_to(unit(np.array([.22 * sign, 1., .1])), (frames, 3)), planted)
    stand(body, side, toes, sole, spread)


def keep_in_reach(body, holds):
    """
    Moves the hips so that every hand and foot that holds on can be reached. `holds` lists
    (ARM or LEG, side, where the wrist or ankle is a frame, how much it holds a frame).
    """
    origin = body.place('pelvis')
    shift = np.zeros((len(body), 3))
    for _ in range(5):
        need = np.zeros_like(shift)
        for chain, side, goal, held in holds:
            way = goal - body.place(chain[0] + side)
            far = np.linalg.norm(way, axis=1)
            short = np.maximum(0, far - length(body, chain, side) * .985) * held
            need += way / far[:, None] * short[:, None]
        # Mostly by rising or sinking: toward the wall there is little room.
        shift += need * [1, 1, .4]
        shift = np.stack([smooth(shift[:, axis], 3) for axis in range(3)], 1)
        body.set_hips(origin + shift)
