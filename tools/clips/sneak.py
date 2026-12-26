"""
Creeping, cut from takes of the CMU library's sneaking man and fitted to the hero: one stride of him going forward and
a moment of him holding still. His arms and trunk are his; he is sunk lower than he held himself, the legs bent to it,
and the stride is lengthened to the game's creeping pace.
"""
import numpy as np

from body import MOVED, Body, Hero
from cmu import FPS as CAPTURE_FPS, METRES, Take
from footwork import SIDES, contacts, plant, solve, spans
from ground import whole
from limbs import LEG, length
from reshape import raise_hips, restride
from skeleton import Rig
from swing import closed

FPS = 30
# The takes used, and their SHA-256.
TAKES = {
    '139_33.bvh': 'c33e4cc8c56c2a887a05a662a68875808efce7019c5aa11827b71fe4591d2cc5',
    '139_34.bvh': '300f0d4da1349220634d77f490b58a65c845e103796b79b79261eff09c23aa17',
}
# A stride from a left landing to the next, and a stand in the same crouch: take, from, to (s).
STRIDE_CUT, STILL_CUT = ('139_33', 5.62, 6.44), ('139_34', 4.2, 5.4)
# Lower than the captured man by this, m, and striding this much further.
SINK, LONGER = .14, 1.45
# The ball of the foot stands this high over the ground, m.
BALL = .015


def posed(hero, take, start, end):
    """
    The span on the hero, ending as it began, its travel taken out: his Body, how far his root has gone at each frame,
    the frames each foot is down on, and the ground the balls of his feet stand on.
    """
    count = round((end - start) * FPS) + 1
    chord = take.places[int(end * CAPTURE_FPS), 0] - take.places[int(start * CAPTURE_FPS), 0]
    heading = np.arctan2(chord[0], chord[2]) if np.hypot(chord[0], chord[2]) > .2 else None
    span = take.span(start, end, count, heading=heading)
    theirs = sum(np.linalg.norm(take.offsets[bone + '_l']) for bone in ('calf', 'foot')) * METRES
    scale = length(Body(hero, 1), LEG, '_l') / theirs
    hips = span.places['pelvis'] * scale
    share = np.linspace(0, 1, count)[:, None]
    root = (hips[0] + (hips[-1] - hips[0]) * share) * np.array([1., 0, 1])
    body = whole(hero, take, span, count)
    body.set_hips(hips - root)
    # The last frame is made the first again, what they differ by spread over the whole span.
    turns = {bone: closed(body.turn(bone)) for bone in MOVED}
    places = body.place('pelvis')
    for bone in MOVED:
        body.set_turn(bone, turns[bone])
    body.set_hips(places - (places[-1] - places[0]) * share)
    balls = {side: span.places['ball' + side] * scale for side in SIDES}
    floor = np.percentile(np.concatenate([ball[:, 1] for ball in balls.values()]), 2)
    down = contacts(balls, floor, (count - 1) / (end - start))
    ground = hero.rest_places['ball_l'][1]
    stood = np.concatenate([body.place('ball' + side)[down[side], 1] for side in SIDES])
    body.set_hips(body.place('pelvis') + np.array([0, ground - np.median(stood), 0]))
    return body, root - root[0], down, ground


def thrice(body, root, down):
    """Three of the stride on end, so that a foot down across the seam stands on one spot."""
    many = Body(body.hero, 3 * len(body) - 2)
    many.R, many.T = (np.concatenate([part[:-1], part[:-1], part]) for part in (body.R, body.T))
    far = np.concatenate([root[:-1], root[-1] + root[:-1], 2 * root[-1] + root])
    return many, far, {side: np.concatenate([on[:-1], on[:-1], on]) for side, on in down.items()}


def sink(body):
    """Down by SINK with his feet where they are."""
    goals = {side: body.place('foot' + side) for side in SIDES}
    body.set_hips(body.place('pelvis') - np.array([0, SINK, 0]))
    for side in SIDES:
        solve(body, side, goals[side])


def grounded(rig, R, T):
    """The clip moved up or down until the lower ball of a foot is on the ground."""
    low = rig.world(R, T)[0][:, [rig.idx['ball_l'], rig.idx['ball_r']], 1].min()
    raise_hips(rig, R, T, np.tile([0, BALL - low, 0], (len(R), 1)))
    return R, T


def sneak_clips(sources, hero_path, clip_rig):
    """
    The creep and the crouched stand as (R, T, seconds per frame), on `clip_rig`, and the creep's line of the game's gait
    table: the speed it is made for (for the clip rig's legs) and where in it the right foot lands.
    """
    hero = Hero(Rig(hero_path), clip_rig)
    takes = {name[:-4]: Take(sources / name) for name in TAKES}
    still, _, down, ground = posed(hero, takes[STILL_CUT[0]], *STILL_CUT[1:])
    plant(still, down, np.zeros((len(still), 3)), ground)
    sink(still)

    stride, root, down, ground = posed(hero, takes[STRIDE_CUT[0]], *STRIDE_CUT[1:])
    many, far, stood = thrice(stride, root, down)
    plant(many, stood, far, ground)
    count = len(stride)
    stride.R, stride.T = (part[count - 1:2 * count - 1].copy() for part in (many.R, many.T))
    sink(stride)
    # The longer stride moves what stands, so he is put back on the ground after it.
    R, T = grounded(clip_rig, *restride(clip_rig, *stride.on(clip_rig), LONGER, 1, loop=True))

    seconds = (count - 1) / FPS
    speed = np.linalg.norm(root[-1]) * LONGER / hero.leg_ratio / seconds
    lands = next(first for first, _ in spans(down['_r']) if first > 0)
    gait = f"const CREEP: GaitClip = {{ clip: 'Sneak_Fwd', speed: {speed:.2f}, left: 0, right: {lands / (count - 1):.2f} }};"
    return {'Sneak_Idle': (*grounded(clip_rig, *still.on(clip_rig)), 1 / FPS), 'Sneak_Fwd': (R, T, 1 / FPS)}, gait
