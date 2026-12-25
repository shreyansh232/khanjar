"""Where a captured man's feet stood, and the hero's feet kept on those spots while his root is moved along."""
import numpy as np

from limbs import LEG, STRAIGHT, bend, length
from reshape import smooth
from skeleton import qrot

SIDES = ('_l', '_r')
# A ball of a foot this near the floor and this slow stands on it: m, m/s. Shorter stands than this many frames are noise.
NEAR, STILL, SHORTEST = .06, .7, 3
# Frames either side of a landing or a lift over which a planted foot takes hold or lets go.
EASE = 2


def spans(down):
    """[(first, after last)] of each unbroken run of True."""
    return np.flatnonzero(np.diff(np.r_[0, down.astype(int), 0])).reshape(-1, 2)


def contacts(balls, floor, fps):
    """{side: a bool a frame}: the captured ball of that foot (`balls[side]`, (frames, 3), m) stands on the floor."""
    standing = {}
    for side, ball in balls.items():
        speed = np.linalg.norm(np.gradient(ball, 1 / fps, axis=0), axis=1)
        down = (ball[:, 1] - floor < NEAR) & (speed < STILL)
        for first, after in spans(down):
            if after - first < SHORTEST:
                down[first:after] = False
        standing[side] = down
    return standing


def held(body, side, down, root, ground):
    """How far the ankle has to move, a frame, for the ball to stay where it stood: `root` carries the body."""
    ball = body.place('ball' + side)
    world = ball + root
    move = np.zeros_like(ball)
    weight = np.zeros(len(body))
    at = np.arange(len(body))
    for first, after in spans(down):
        spot = np.median(world[first:after], axis=0)
        spot[1] = ground
        share = np.clip(np.minimum(at - first, after - 1 - at) / (2 * EASE) + .5, 0, 1)
        nearer = share > weight
        move[nearer] = spot - world[nearer]
        weight = np.maximum(weight, share)
    return move * weight[:, None], weight


def lowering(body, side, goal, weight):
    """How far the pelvis must come down for a leg to reach a foot that stands, a frame, m."""
    hip = body.place('thigh' + side)
    leg = length(body, LEG, side) * STRAIGHT[LEG]
    aside = np.minimum(leg * .95, np.hypot(*(goal - hip)[:, [0, 2]].T))
    return np.maximum(0, hip[:, 1] - goal[:, 1] - np.sqrt(leg * leg - aside * aside)) * weight


def solve(body, side, goal):
    """The leg bent again so that the ankle is on `goal`, the knee the way it was and the foot turned as it was."""
    hip, knee, ankle = (body.place(bone + side) for bone in LEG)
    ahead = qrot(body.turn('pelvis'), np.array([0, 0, 1.])) - qrot(body.hero.rest_turns['pelvis'], np.array([0, 0, 1.]))
    # A straight knee has no side of its own: it bends forward.
    pole = knee - (hip + ankle) / 2 + .02 * (ahead + np.array([0, 0, 1.]))
    foot, ball = body.turn('foot' + side), body.turn('ball' + side)
    bend(body, LEG, side, goal, pole / np.linalg.norm(pole, axis=1, keepdims=True))
    body.set_turn('foot' + side, foot)
    body.set_turn('ball' + side, ball)


def plant(body, down, root, ground):
    """
    Keeps each standing foot on one spot of the world while the root moves by `root` (frames, 3), solving the legs
    again; the pelvis comes down where a leg is too short for its spot. `ground` is the ball's height when it stands.
    """
    goals, weights, drop = {}, {}, 0
    for side in SIDES:
        move, weights[side] = held(body, side, down[side], root, ground)
        goals[side] = body.place('foot' + side) + move
    for side in SIDES:
        drop = np.maximum(drop, lowering(body, side, goals[side], weights[side]))
    drop = np.maximum(drop, smooth(drop, 5))
    body.set_hips(body.place('pelvis') - drop[:, None] * np.array([0, 1., 0]))
    for side in SIDES:
        solve(body, side, goals[side])
