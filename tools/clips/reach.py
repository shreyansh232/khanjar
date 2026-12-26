"""
Reach_Up: from the braced hang, one hand and then the other goes up to the next ledge while the root climbs under them.
The climb, the holds and the steps are planned (push.py); the movement of the trunk and the head, and the sway of the
hips, are a captured climber's, his time stretched so that his hands move when ours do. Both clips begin and end in the
first pose of Hang_Loop.
"""
from dataclasses import dataclass

import numpy as np

from body import Body
from cmu import FPS as CAPTURE_FPS
from hang import ELBOWS, FPS, KNEES, TRUNK, posed
from holds import EDGE, SIDES, UP, WALL, WRIST, fit_arm, fit_leg, unit
from push import HANDS, LEAD, STEP_UP, STEPS, TRAIL, ball_path, bump, ease, rise_of, standing, wrist_path
from reshape import smooth
from skeleton import between, qaxis, qinv, qmix, qmul, qnorm, qrot

# No nearer to the wall (m) than this may the head's joint be while it passes a ledge: the face is in front of it.
HEAD_LIMIT = EDGE - .15
# The trailing elbow as its hand comes up past the chest: below the hand, little further out than the shoulder.
TUCKED = unit(np.array([.8 * SIDES[TRAIL], -1, -.2]))
# A knee drawn up for a step comes up in front of him, only about 30 degrees out; in the hang it rests further out.
KNEES_UP = {side: unit(np.array([.36 * sign, -.2, .91])) for side, sign in SIDES.items()}
X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])


@dataclass
class Timing:
    """Seconds the clip lasts, when each limb leaves its hold and lands (0..1), and the rise at even moments."""
    duration: float
    lead: tuple
    trail: tuple
    feet: dict
    rise: np.ndarray
# The share of the reach after which only a foot is brought to rest.
SETTLING = .8



def rounded(shares):
    return tuple(round(float(x), 3) for x in shares)


def travels(take, joint, start, end):
    """[(off, on)] as shares of the span: the times the captured hand goes to another hold."""
    first = int(start * CAPTURE_FPS)
    places = take.places[first - 8:int(end * CAPTURE_FPS) + 9, joint]
    speed = smooth(np.linalg.norm(np.gradient(places, 1 / CAPTURE_FPS, axis=0), axis=1), 9)[8:-8]
    moving = np.concatenate([[False], speed > .3, [False]])
    edges = np.flatnonzero(moving[1:] != moving[:-1]).reshape(-1, 2)
    span = (end - start) * CAPTURE_FPS
    return [(a / span, min(1, b / span)) for a, b in edges
            if np.linalg.norm(places[min(b, len(speed) - 1) + 8] - places[a + 8]) >= .4]


def captured_clock(take, start, end):
    """Share of the clip -> share of the captured span, so that his hands leave and land when the planned ones do."""
    joints = list(take.offsets)
    lead, trail = (travels(take, joints.index('hand' + side), start, end)[0] for side in (LEAD, TRAIL))
    planned = [0, HANDS[LEAD][0], (HANDS[LEAD][1] + HANDS[TRAIL][0]) / 2, HANDS[TRAIL][1], 1]
    captured = [0, lead[0], (lead[1] + trail[0]) / 2, trail[1], 1]
    return lambda share: np.interp(share, planned, captured)


def holding(u):
    """1 on a hold, 0 while well on the way to the next."""
    return 1 - ease(np.minimum(u, 1 - u), 0, .25)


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


def trunk_changes(at, span, rise):
    """
    The captured trunk's own movement; over it the side that reaches opening (shoulder up, chest toward the wall), the
    other shoulder pressed down as that arm bears on the ledge, and the chest drawn in at the top of the push.
    """
    changes = {}
    for bone in TRUNK:
        turns = span.turns[bone]
        usual = qmix(np.broadcast_to(turns[0], turns.shape), np.broadcast_to(turns[-1], turns.shape), rise[:, None])
        changes[bone] = qmul(turns, qinv(usual))
    drawn_in = qaxis(X, np.radians(7) * bump(at, .52, .66, .16))
    changes = {bone: turn if bone.startswith('clavicle') else qmul(drawn_in, turn) for bone, turn in changes.items()}
    reaching, pulling = bump(at, *HANDS[LEAD], .14), bump(at, *HANDS[TRAIL], .14)
    sign = SIDES[LEAD]
    side = reaching - .7 * pulling
    changes['spine_02'] = qnorm(qmul(qaxis(UP, np.radians(-9) * sign * side), changes['spine_02']))
    changes['spine_03'] = qnorm(qmul(qaxis(Z, np.radians(7) * sign * side), changes['spine_03']))
    bearing = bump(at, .45, HANDS[TRAIL][0], .12)
    # Hanging loose for a moment before the push, his shoulders come up by his ears.
    loose = 9 * bump(at, .09, .13, .1)
    for limb, lift in ((LEAD, loose + 17 * reaching), (TRAIL, loose + 17 * pulling - 8 * bearing)):
        bone = 'clavicle' + limb
        changes[bone] = qnorm(qmul(qaxis(Z, np.radians(lift) * SIDES[limb]), changes[bone]))
    return changes


def hips_path(at, span, hero):
    """Small dips and sway only, from where the hips hang: the climb itself is the root's."""
    hips = span.places['pelvis'] * hero.leg_ratio
    wander = (hips - hips[0] - at[:, None] * (hips[-1] - hips[0])) * [.3, 0, .3]
    # Over whichever leg he stands on: the leading side's is -x when that is the right.
    over = np.interp(at, [0, .16, .3, .45, .62, .8, 1], [0, .5, 1, -1, .9, .3, 0])
    wander[:, 0] += .055 * SIDES[LEAD] * smooth(over, 7)
    # A sink before the push, and a small one as the weight comes to rest.
    wander[:, 1] = -.045 * bump(at, .09, .13, .1) - .02 * bump(at, .8, .85, .1)
    # Back while the knees come up, which need the room; in under the new ledge as he straightens.
    wander[:, 2] += -.045 * bump(at, .26, .52, .12) + .05 * bump(at, .6, .73, .14)
    return wander


def join_ends(body, hung, frames=5, last=None):
    """The first pose is `hung`'s and the last `last`'s, or `hung`'s again; what differs is taken up over `frames`."""
    t = np.linspace(0, 1, frames, endpoint=False)
    w = (t * t * (3 - 2 * t))[:, None, None]
    ends_in = hung if last is None else last
    for pose, ends in ((hung, slice(0, frames)), (ends_in, slice(len(body) - 1, len(body) - 1 - frames, -1))):
        body.R[ends] = qmix(np.broadcast_to(pose.R[0], body.R[ends].shape), body.R[ends], w)
        body.T[ends] = pose.T[0] + (body.T[ends] - pose.T[0]) * w


def going_down(body, hung):
    """
    A reach taken backwards, every other frame, for climbing down a hold: one hand goes down, a foot finds its place
    lower, then the other hand. It starts where the reach has only a foot left to bring to rest (SETTLING in
    src/player/reachUp.ts). His head is `hung`'s, turned to look down past his side for the next hold.
    """
    top = round(SETTLING * (len(body) - 1))
    down = Body(body.hero, top // 2 + 1)
    down.R, down.T = body.R[top::-2].copy(), body.T[top::-2].copy()
    for bone in ('neck_01', 'Head'):
        down.R[:, body.rig.idx[bone]] = hung.R[0, body.rig.idx[bone]]
    at = np.linspace(0, 1, len(down))
    below = np.broadcast_to([.45 * SIDES['_l'], .4, WALL], (len(down), 3))
    gaze(down, below, bump(at, .2, .75, .2))
    return down


def reach_up(hero, take, stance, start, end, seconds):
    """Reach_Up_R as a Body, its ends not yet joined to the hang, and its timing."""
    count = round(seconds * FPS)
    at = np.linspace(0, 1, count + 1)
    span = take.span(start, end, count + 1, captured_clock(take, start, end))
    rise = rise_of(at)
    body = posed(hero, stance.turns, count + 1, trunk_changes(at, span, rise))
    body.set_hips(stance.hips + hips_path(at, span, hero))

    wrists = {side: wrist_path(side, at) for side in SIDES}
    ledge = np.array([0, WRIST['_l'][1] + STEP_UP, EDGE])
    watched = {side: ledge + WRIST[side] * [1, 0, 0] - UP * (STEP_UP * rise)[:, None] for side in SIDES}
    (off, on), (next_off, next_on) = HANDS[LEAD], HANDS[TRAIL]
    gaze(body, watched[LEAD], bump(at, off - .05, on, .14))
    gaze(body, watched[TRAIL], bump(at, next_off + .05, next_on - .1, .12) * .6)
    clear_head(body, rise)

    drawn_up = bump(at, .1, .76, .1)[:, None]
    for side, sign in SIDES.items():
        # With the shoulder above the hand the arm bears down on the ledge, its elbow back.
        press = smooth(np.clip((body.place('upperarm' + side)[:, 1] - wrists[side][:, 1] - .05) / .3, 0, 1), 5)
        pushing = unit(np.array([.55 * sign, .25, -.8]))
        elbow = ELBOWS[side] + (pushing - ELBOWS[side]) * press[:, None]
        if side == TRAIL:
            elbow = elbow + (TUCKED - elbow) * bump(at, next_off - .02, next_on - .01, .09)[:, None]
        fit_arm(body, side, wrists[side], elbow, holding(ease(at, *HANDS[side])), press)
        knee = KNEES[side] + (KNEES_UP[side] - KNEES[side]) * drawn_up
        fit_leg(body, side, ball_path(side, at), knee, smooth(standing(side, at), 5))
    steps = {side: [rounded(step[:2]) for step in STEPS[side]] for side in SIDES}
    return body, Timing(count / FPS, rounded(HANDS[LEAD]), rounded(HANDS[TRAIL]), steps,
                        rounded(rise_of(np.linspace(0, 1, 41))))
