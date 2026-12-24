"""Puts the hero's limbs where they are wanted: two-bone IK with elbows and knees that are hinges, hands, feet."""
import numpy as np

from body import FINGERS
from skeleton import qaxis, qbasis, qinv, qmix, qmul, qnorm

ARM = ('upperarm', 'lowerarm', 'hand')
LEG = ('thigh', 'calf', 'foot')
DOWN = np.array([0, -1., 0])
# The furthest a limb stretches. A knee stops short of straight: there it would snap out at the smallest bend.
STRAIGHT = {ARM: .998, LEG: .982}
# The share of a hand's turn about the forearm that the forearm takes, as the two bones of a real one do.
PRONATION = .6


def aim(from_x, from_y, to_x, to_y):
    """The turn that takes the pair of directions `from` onto the pair `to`."""
    return qmul(qbasis(to_x, to_y), qinv(qbasis(from_x, from_y)))


def hinge_at_rest(chain, side):
    """The axis the elbow or knee bends about in the rest pose, so that its bend is a positive turn."""
    if chain is LEG:
        return np.array([1., 0, 0])
    return np.array([0, -1. if side == '_l' else 1., 0])


def length(body, chain, side):
    """From the root of the limb to its end, stretched straight, m."""
    a, b, c = (body.hero.rest_places[bone + side] for bone in chain)
    return np.linalg.norm(b - a) + np.linalg.norm(c - b)


def bend(body, chain, side, goal, pole):
    """Reaches the hand or ankle to `goal` (a place a frame), the elbow or knee out toward `pole` (a direction)."""
    hero = body.hero
    upper, lower, end = (bone + side for bone in chain)
    a, b = (np.linalg.norm(hero.rest_places[y] - hero.rest_places[x]) for x, y in ((upper, lower), (lower, end)))
    root = body.place(upper)
    way = goal - root
    far = np.linalg.norm(way, axis=1, keepdims=True)
    along = way / far
    far = np.clip(far, abs(a - b) + .02, (a + b) * STRAIGHT[chain])
    across = pole - along * (pole * along).sum(1, keepdims=True)
    across /= np.linalg.norm(across, axis=1, keepdims=True)
    cos = (a * a + far * far - b * b) / (2 * a * far)
    middle = root + a * (cos * along + np.sqrt(np.maximum(0, 1 - cos * cos)) * across)
    hinge = np.cross(across, along)
    rest_hinge = np.broadcast_to(hinge_at_rest(chain, side), hinge.shape)
    for bone, child, direction in ((upper, lower, middle - root), (lower, end, root + far * along - middle)):
        rest = np.broadcast_to(hero.rest_places[child] - hero.rest_places[bone], direction.shape)
        body.set_turn(bone, qmul(aim(rest, rest_hinge, direction, hinge), hero.rest_turns[bone]))


def hand_at_rest(body, side):
    """Which way the fingers point and the palm faces at rest."""
    places = body.hero.rest_places
    return places['middle_01' + side] - places['hand' + side], DOWN


def hand_turn(body, side, fingers, palm):
    """The turn in the world of a hand whose fingers point along `fingers` with the palm facing `palm`."""
    rest_fingers, rest_palm = hand_at_rest(body, side)
    turn = aim(np.broadcast_to(rest_fingers, fingers.shape), np.broadcast_to(rest_palm, palm.shape), fingers, palm)
    return qmul(turn, body.hero.rest_turns['hand' + side])


def loose_turn(body, side):
    """The turn in the world of a hand that hangs from its wrist as at rest."""
    return qmul(body.turn('lowerarm' + side), body.rig.R[body.rig.idx['hand' + side]])


def lay(body, side, turn):
    """Turns the hand to `turn`; the forearm follows."""
    body.set_turn('hand' + side, turn)
    share_twist(body, side)


def share_twist(body, side):
    """Hands the forearm its share of the hand's turn about it, so that the wrist is not wrung."""
    fore, hand = body.rig.idx['lowerarm' + side], body.rig.idx['hand' + side]
    wrist = qmul(body.R[:, hand], qinv(body.rig.R[hand]))
    # A forearm runs along its own Y: the part of the wrist's turn about that axis.
    twist = qnorm(wrist * np.array([0, 1., 0, 1.]) + np.array([0, 0, 0, 1e-9]))
    taken = qmix(np.broadcast_to([0, 0, 0, 1.], twist.shape), twist, PRONATION)
    body.R[:, fore] = qmul(body.R[:, fore], taken)
    body.R[:, hand] = qmul(qinv(taken), body.R[:, hand])


def curl(body, side, fingers, thumb):
    """Bends the fingers toward the palm: `fingers` and `thumb` hold, a frame, the angle at each of three joints, rad."""
    hero = body.hero
    forward, palm = hand_at_rest(body, side)
    thumbward = hero.rest_places['thumb_02' + side] - hero.rest_places['thumb_01' + side]
    for finger in FINGERS:
        along, angles = (thumbward, thumb) if finger == 'thumb' else (forward, fingers)
        axis = np.cross(along, palm)
        axis /= np.linalg.norm(axis)
        above = 'hand' + side
        for n in (1, 2, 3):
            bone = f'{finger}_0{n}{side}'
            turned = qmul(qaxis(axis, angles[:, n - 1]), hero.rest_turns[bone])
            body.R[:, body.rig.idx[bone]] = qmul(qinv(hero.rest_turns[above]), turned)
            above = bone


def stand(body, side, toes, sole, spread):
    """
    Turns the foot so that it runs from ankle to ball along `toes` with the sole facing `sole`, the toes then bent
    to run along `spread`.
    """
    places, turns = body.hero.rest_places, body.hero.rest_turns
    foot, ball = 'foot' + side, 'ball' + side
    for bone, rest, direction in ((foot, places[ball] - places[foot], toes), (ball, np.array([0, 0, 1.]), spread)):
        turn = aim(np.broadcast_to(rest, direction.shape), np.broadcast_to(DOWN, sole.shape), direction, sole)
        body.set_turn(bone, qmul(turn, turns[bone]))
