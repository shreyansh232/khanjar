"""
Reach_Up: from the braced hang, one hand and then the other goes up to the next ledge and the root follows. The order,
the timing, the sway of hips and trunk and the steps of the feet are those of a captured climb; where hands and feet
come to rest is the game's. Both clips begin and end in the first pose of Hang_Loop.
"""
from dataclasses import dataclass

import numpy as np

from cmu import FPS as CAPTURE_FPS
from hang import ELBOWS, FEET, FPS, KNEES, TRUNK, posed
from holds import EDGE, SIDES, UP, WRIST, fit_arm, fit_leg, foot_placing, keep_in_reach, unit
from limbs import ARM, LEG
from reshape import smooth
from skeleton import between, qaxis, qinv, qmix, qmul, qnorm, qrot

# The climb of this much is what the clip is made for; the game's rows are 0.7 to 1.4 m apart.
STEP_UP = 1.0
# How much of the rise is done: as the leading hand lets go, as it takes the next ledge, as the other one does. The
# captured climber's ledges were nearer, so his hips say nothing about how far a man must be up to reach these.
RISE_AT = (.08, .76, .95)
# Of a foot's two steps, how much of the climb the first one takes.
FIRST_STEP = {'_l': .85, '_r': .73}
# No nearer to the wall (m) than this may the head's joint be while it passes a ledge: the face is in front of it.
HEAD_LIMIT = EDGE - .15
LEAD, TRAIL = '_r', '_l'
X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])


@dataclass
class Timing:
    """Seconds the clip lasts, when each limb leaves its hold and lands (0..1), and the rise at even moments."""
    duration: float
    lead: tuple
    trail: tuple
    feet: dict
    rise: np.ndarray


def rounded(shares):
    return tuple(round(float(x), 3) for x in shares)


def travels(take, joint, start, end, least):
    """[(off, on)] as shares of the span: the times the hand or foot goes at least `least` m to another hold."""
    first = int(start * CAPTURE_FPS)
    places = take.places[first - 8:int(end * CAPTURE_FPS) + 9, joint]
    speed = smooth(np.linalg.norm(np.gradient(places, 1 / CAPTURE_FPS, axis=0), axis=1), 9)[8:-8]
    moving = np.concatenate([[False], speed > .3, [False]])
    edges = np.flatnonzero(moving[1:] != moving[:-1]).reshape(-1, 2)
    span = (end - start) * CAPTURE_FPS
    return [(a / span, min(1, b / span)) for a, b in edges
            if np.linalg.norm(places[min(b, len(speed) - 1) + 8] - places[a + 8]) >= least]


def progress(path, at, off, on, evened):
    """
    0..1 along its way from hold to hold, as the captured one sped up and slowed; `evened` (0..1) spreads that over
    the whole of the move, where the captured flick would look like a jump.
    """
    first, last = (int(round(share * (len(path) - 1))) for share in (off, on))
    chord = path[last] - path[first]
    along = np.clip((path - path[first]) @ chord / (chord @ chord), 0, 1)
    along[at < off], along[at > on] = 0, 1
    along = smooth(np.maximum.accumulate(along), 3)
    along[at <= off], along[at >= on] = 0, 1
    t = np.clip((at - off) / (on - off), 0, 1)
    return along + (t * t * (3 - 2 * t) - along) * evened


def rise_of(at, lead, trail):
    """How much of the climb is done, moment by moment: the legs drive as the leading hand goes up."""
    moments = [0, max(.02, lead[0] - .07), lead[1], trail[1], 1]
    done = smooth(np.interp(at, moments, [0, *RISE_AT, 1]), 7)
    return (done - done[0]) / (done[-1] - done[0])


def bump(at, start, end, ease):
    """1 between `start` and `end`, easing from and to 0 over `ease` outside them."""
    t = np.clip(np.minimum(at - start + ease, end + ease - at) / ease, 0, 1)
    return t * t * (3 - 2 * t)


def arc(u):
    return np.sin(np.pi * u)[:, None]


def wrist_path(side, u, rise):
    """The wrist in the clip: off the edge, out past the next one and onto it, while the root climbs under it."""
    # The second hand passes wide of the head on its way up.
    out = np.array([(.06 if side == LEAD else .17) * SIDES[side], 0, -.11])
    return WRIST[side] + UP * (STEP_UP * (u - rise))[:, None] + out * arc(u)


def ball_path(side, steps, rise):
    """The ball of the foot: up the wall in two steps, the knee drawing it off the stone on the way."""
    share = FIRST_STEP[side]
    climbed = STEP_UP * (share * steps[0] + (1 - share) * steps[1] - rise)
    lift = arc(steps[0]) * min(1, 1.5 * share) + arc(steps[1]) * min(1, 1.5 * (1 - share))
    # Up past its hold and down onto it, the knee leading.
    return FEET[side] + UP * climbed[:, None] + np.array([.05 * SIDES[side], .11, -.09]) * lift


def holding(u):
    """1 on a hold, 0 while well on the way to the next."""
    t = np.clip(np.minimum(u, 1 - u) / .25, 0, 1)
    return 1 - t * t * (3 - 2 * t)


def gaze(body, targets, weight):
    """Turns neck and head toward `targets` as far as `weight`, no further than a neck goes."""
    head = body.place('Head')
    faces = qmul(body.turn('Head'), qinv(body.hero.rest_turns['Head']))
    now = qrot(faces, Z)
    turn = np.stack([between(a, b) for a, b in zip(now, unit(targets - head))])
    angle = 2 * np.arccos(np.clip(turn[:, 3], -1, 1))
    most = np.minimum(1, np.radians(50) / np.maximum(angle, 1e-6))
    for bone, share in (('neck_01', .35), ('Head', .4)):
        part = qmix(np.broadcast_to([0, 0, 0, 1.], turn.shape), turn, (weight * most * share)[:, None])
        body.rotate(bone, part)


def clear_head(body, rise):
    """Draws the hips back while the head passes a ledge's edge."""
    head = body.place('Head')
    height = head[:, 1] + STEP_UP * rise
    ledges = (WRIST['_l'][1] + .065, WRIST['_l'][1] + .065 + STEP_UP)
    near = sum(bump(height, ledge - .3, ledge, .12) for ledge in ledges)
    over = np.maximum(0, head[:, 2] - HEAD_LIMIT) * np.minimum(1, near)
    # Widened before smoothing, so that the smoothed pull is nowhere short.
    widest = np.max([np.roll(over, k) for k in range(-3, 4)], axis=0)
    body.set_hips(body.place('pelvis') - Z * smooth(widest, 9)[:, None])


def trunk_changes(span, rise, lead, trail, drive):
    """
    The captured trunk's own movement; over it the trunk coming upright as the legs drive, and the side that reaches
    opening: shoulder up, chest toward the wall.
    """
    changes = {}
    for bone in TRUNK:
        turns = span.turns[bone]
        usual = qmix(np.broadcast_to(turns[0], turns.shape), np.broadcast_to(turns[-1], turns.shape), rise[:, None])
        changes[bone] = qmul(turns, qinv(usual))
    upright = qaxis(X, np.radians(-8) * drive)
    changes = {bone: turn if bone.startswith('clavicle') else qmul(upright, turn) for bone, turn in changes.items()}
    sign = SIDES[LEAD]
    side = lead - .7 * trail
    changes['spine_02'] = qnorm(qmul(qaxis(UP, np.radians(-9) * sign * side), changes['spine_02']))
    changes['spine_03'] = qnorm(qmul(qaxis(Z, np.radians(7) * sign * side), changes['spine_03']))
    for limb, weight in ((LEAD, lead), (TRAIL, trail)):
        bone = 'clavicle' + limb
        changes[bone] = qnorm(qmul(qaxis(Z, np.radians(17) * SIDES[limb] * weight), changes[bone]))
    return changes


def join_ends(body, hung, frames=5):
    """The first and last pose are `hung`'s; what differs is taken up over `frames`."""
    t = np.linspace(0, 1, frames, endpoint=False)
    w = (t * t * (3 - 2 * t))[:, None, None]
    for ends in (slice(0, frames), slice(len(body) - 1, len(body) - 1 - frames, -1)):
        body.R[ends] = qmix(np.broadcast_to(hung.R[0], body.R[ends].shape), body.R[ends], w)
        body.T[ends] = hung.T[0] + (body.T[ends] - hung.T[0]) * w


def reach_up(hero, take, stance, hung, start, end, seconds):
    """Reach_Up_R as a Body, and its timing. `hung` is Hang_Loop."""
    count = round(seconds * FPS)
    at = np.linspace(0, 1, count + 1)
    span = take.span(start, end, count + 1)
    joints = list(span.places)
    moves = {bone: travels(take, joints.index(bone), start, end, least)
             for bone, least in (('hand' + LEAD, .4), ('hand' + TRAIL, .4), ('ball_l', .2), ('ball_r', .2))}
    lead, trail = moves['hand' + LEAD][0], moves['hand' + TRAIL][0]
    steps = {side: moves['ball' + side][:2] for side in SIDES}
    hips = span.places['pelvis'] * hero.leg_ratio
    rise = rise_of(at, lead, trail)
    u = {side: progress(span.places['hand' + side], at, *move, .2) for side, move in ((LEAD, lead), (TRAIL, trail))}
    stepping = {side: [progress(span.places['ball' + side], at, *move, .9) for move in steps[side]] for side in SIDES}

    reaching = bump(at, lead[0], lead[1], .14)
    pulling = bump(at, trail[0], trail[1], .14)
    drive = bump(at, lead[0] + .05, trail[1] - .15, .2)
    body = posed(hero, stance.turns, count + 1, trunk_changes(span, rise, reaching, pulling, drive))
    wander = hips - hips[0] - rise[:, None] * (hips[-1] - hips[0])
    wander[:, 1] = -.07 * bump(at, lead[0] - .02, lead[0], .12) - .045 * bump(at, trail[1] + .06, trail[1] + .08, .1)
    # Over the leg that pushes, and in toward the wall as he straightens up.
    wander[:, 0] += SIDES[LEAD] * (.1 * reaching - .06 * pulling)
    wander[:, 2] += .12 * drive
    body.set_hips(stance.hips + wander)

    wrists = {side: wrist_path(side, u[side], rise) for side in SIDES}
    balls = {side: ball_path(side, stepping[side], rise) for side in SIDES}
    held = {side: holding(u[side]) for side in SIDES}
    # The sole leaves the stone and takes it again over a few frames, however quick the foot.
    planted = {side: smooth(holding(stepping[side][0]) * holding(stepping[side][1]), 5)
               for side in SIDES}
    keep_in_reach(body, [(ARM, side, wrists[side], held[side]) for side in SIDES]
                  + [(LEG, side, foot_placing(body, side, balls[side], planted[side])[0], planted[side])
                     for side in SIDES])

    ledge = np.array([0, WRIST['_l'][1] + STEP_UP, EDGE])
    watched = {side: ledge + WRIST[side] * [1, 0, 0] - UP * (STEP_UP * rise)[:, None] for side in SIDES}
    gaze(body, watched[LEAD], bump(at, lead[0] - .05, lead[1], .14))
    gaze(body, watched[TRAIL], bump(at, trail[0] + .05, trail[1] - .1, .12) * .6)
    clear_head(body, rise)

    for side, sign in SIDES.items():
        below = np.clip((body.place('upperarm' + side)[:, 1] - wrists[side][:, 1] - .05) / .3, 0, 1)
        press = smooth(below, 5)
        pushing = unit(np.array([.3 * sign, .35, -.9]))
        fit_arm(body, side, wrists[side], ELBOWS[side] + (pushing - ELBOWS[side]) * press[:, None], held[side], press)
        fit_leg(body, side, balls[side], KNEES[side], planted[side])
    join_ends(body, hung)
    return body, Timing(count / FPS, rounded(lead), rounded(trail),
                        {side: [rounded(move) for move in steps[side]] for side in SIDES},
                        rounded(np.interp(np.linspace(0, 1, 17), at, rise)))
