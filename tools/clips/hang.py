"""
The two hangs. Each is a hang built to the game's holds, carried by the weight and head movement of a capture of a
man hanging by both hands: braced with his soles on the wall, and with his legs free below him.
"""
from dataclasses import dataclass

import numpy as np

from body import Body
from holds import SIDES, UP, WRIST, fit_arm, fit_leg, foot_placing, keep_in_reach, on_wall, unit
from limbs import ARM, LEG, length
from skeleton import between, qaxis, qinv, qmix, qmul, qnorm

FPS = 30
TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r']
LEGS = [bone + side for side in SIDES for bone in ('thigh', 'calf', 'foot', 'ball')]
X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])
# The elbow and the knee go out to the side as a climber's do; straight ahead they would be in the stone.
ELBOWS = {side: unit(np.array([sign, -.55, -.1])) for side, sign in SIDES.items()}
KNEES = {side: unit(np.array([.8 * sign, .25, .6])) for side, sign in SIDES.items()}
# Where the balls of his feet stand while braced, above his root.
FEET = {side: on_wall(.17 * sign, .28) for side, sign in SIDES.items()}


@dataclass
class Hang:
    """The pose every climbing clip leaves from and comes back to."""
    turns: dict
    hips: np.ndarray


def looped(track, count, fade):
    """`count`+1 frames of `track` (which has `count`+`fade` or more) that end as they begin."""
    out = track[:count + 1].copy()
    w = np.linspace(0, 1, fade, endpoint=False).reshape((-1,) + (1,) * (track.ndim - 1))
    w = w * w * (3 - 2 * w)
    tail = track[count:count + fade]
    if track.shape[-1] == 4:
        out[:fade] = qmix(tail, out[:fade], w)
    else:
        out[:fade] = tail + (out[:fade] - tail) * w
    return out


def captured(take, start, end, seconds, fade):
    """A loop of `seconds` cut from the take: turns of the trunk and legs, and where the hips are under the hands."""
    count, blend = round(seconds * FPS), round(fade * FPS)
    span = take.span(start, end, count + blend)
    under = span.places['pelvis'] - (span.places['hand_l'] + span.places['hand_r']) / 2
    return {bone: looped(span.turns[bone], count, blend) for bone in TRUNK + LEGS}, looped(under, count, blend)


def evened(hero, turns, bones):
    """One captured moment on the hero, made the same left and right."""
    body = Body(hero, 1)
    for bone in bones:
        body.set_turn(bone, qmul(turns[bone], hero.rest_turns[bone])[None])
    other = body.mirrored()
    return {bone: qmix(body.turn(bone), other.turn(bone), .5)[0] for bone in bones}


def leaned(hero, turns, lean):
    """The trunk tipped as a whole until the line from hips to neck leans `lean` radians into the wall."""
    body = posed(hero, turns, 1)
    spine = body.place('neck_01')[0] - body.place('pelvis')[0]
    tip = qaxis(X, lean - np.arctan2(spine[2], spine[1]))
    return {bone: qmul(tip, turn) if bone in TRUNK else turn for bone, turn in turns.items()}


def posed(hero, turns, frames, moved=None):
    """A body of `frames` frames in the pose `turns`, each bone turned further by `moved[bone]` where given."""
    body = Body(hero, frames)
    for bone, turn in turns.items():
        turn = np.broadcast_to(turn, (frames, 4))
        body.set_turn(bone, qmul(moved[bone], turn) if moved and bone in moved else turn)
    return body


def hung_from_hands(hero, turns, out, stretch):
    """Where the hips are when the shoulders are an arm below the holds, the arms `out` radians from upright."""
    body = posed(hero, turns, 1)
    shoulders = (body.place('upperarm_l') + body.place('upperarm_r'))[0] / 2
    reach = length(body, ARM, '_l') * stretch
    wanted = WRIST['_l'] * [0, 1, 1] - reach * np.array([0, np.cos(out), np.sin(out)])
    return body.place('pelvis')[0] + wanted - shoulders


def braced_stance(hero, take, moment):
    span = take.span(moment - .05, moment + .05, 3)
    turns = evened(hero, {bone: span.turns[bone][1] for bone in TRUNK}, TRUNK)
    turns = leaned(hero, turns, np.radians(17))
    turns['Head'] = qmul(qaxis(X, np.radians(-6)), turns['Head'])
    return Hang(turns, hung_from_hands(hero, turns, np.radians(33), .965))


def free_stance(hero, take, moment):
    span = take.span(moment - .05, moment + .05, 3)
    turns = evened(hero, {bone: span.turns[bone][1] for bone in TRUNK}, TRUNK)
    legs = Body(hero, 1)
    # The capture's legs rest apart, ours straight down: line ours up with its before turning them as it did.
    for bone, child in (('thigh', 'calf'), ('calf', 'foot'), ('foot', None), ('ball', None)):
        for side in SIDES:
            line = np.array([0, 0, 0, 1.])
            if child:
                ours = hero.rest_places[child + side] - hero.rest_places[bone + side]
                line = between(ours, take.offsets[child + side])
            legs.set_turn(bone + side, qmul(span.turns[bone + side][1], qmul(line, hero.rest_turns[bone + side]))[None])
    other = legs.mirrored()
    turns.update({bone: qmix(legs.turn(bone), other.turn(bone), .35)[0] for bone in LEGS})
    turns = leaned(hero, turns, np.radians(4))
    return Hang(turns, hung_from_hands(hero, turns, np.radians(7), .992))


def change_from(track, rest):
    """How each frame is turned from `rest`, in the world."""
    return qmul(track, qinv(rest))


def scaled(turns, gain):
    """A change of turn made `gain` times as large."""
    return qmix(np.broadcast_to([0, 0, 0, 1.], turns.shape), turns, gain)


def from_usual(track, gain):
    """How each frame is turned from the mean of `track`, `gain` times as large."""
    usual = qnorm((track * np.sign((track * track[0]).sum(-1, keepdims=True))).sum(0))
    return scaled(change_from(track, usual), gain)


def breathing(phase):
    """Weight going over to one side and back, and a breath, as changes of the trunk a frame."""
    sway, breath = np.sin(2 * np.pi * phase), (1 - np.cos(4 * np.pi * phase)) / 2
    moved = {
        'spine_01': qaxis(Z, np.radians(2.2) * sway),
        'spine_02': qaxis(X, np.radians(-1.4) * breath),
        'Head': qmul(qaxis(UP, np.radians(9) * sway), qaxis(X, np.radians(-4) * sway * sway)),
    }
    hips = np.stack([.028 * sway, -.012 * sway * sway - .004 * breath, .008 * sway * sway], 1)
    return moved, hips


def braced(hero, take, stance, start, end, seconds):
    """Hang_Loop: soles on the wall, shifting his weight and looking about."""
    turns, under = captured(take, start, end, seconds, .45)
    moved, shift = breathing(np.linspace(0, 1, len(under)))
    changes = {bone: scaled(change_from(turns[bone], turns[bone][0]), .8) for bone in TRUNK}
    for bone, more in moved.items():
        changes[bone] = qnorm(qmul(more, changes[bone]))
    body = posed(hero, stance.turns, len(under), changes)
    body.set_hips(stance.hips + .6 * (under - under[0]) + shift)
    held = np.ones(len(under))
    wrists = {side: np.broadcast_to(WRIST[side], under.shape) for side in SIDES}
    balls = {side: np.broadcast_to(FEET[side], under.shape) for side in SIDES}
    keep_in_reach(body, [(ARM, side, wrists[side], held) for side in SIDES]
                  + [(LEG, side, foot_placing(body, side, balls[side], held)[0], held) for side in SIDES])
    for side in SIDES:
        fit_arm(body, side, wrists[side], ELBOWS[side], held)
        fit_leg(body, side, balls[side], KNEES[side], held)
    return body


def free(hero, take, stance, start, end, seconds):
    """Hang_Free_Loop: nothing under his feet, his body swinging a little below his hands."""
    turns, under = captured(take, start, end, seconds, .5)
    changes = {bone: from_usual(turns[bone], .4) for bone in TRUNK + LEGS}
    body = posed(hero, stance.turns, len(under), changes)
    body.set_hips(stance.hips + .35 * (under - under.mean(0)))
    held = np.ones(len(under))
    wrists = {side: np.broadcast_to(WRIST[side], under.shape) for side in SIDES}
    keep_in_reach(body, [(ARM, side, wrists[side], held) for side in SIDES])
    for side in SIDES:
        fit_arm(body, side, wrists[side], ELBOWS[side], held)
    # The hips' smoothing knows nothing of loops: the last frame is the first again.
    body.R[-1], body.T[-1] = body.R[0], body.T[0]
    return body
