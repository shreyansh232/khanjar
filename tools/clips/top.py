"""
Mantle: from the braced hang, up over a parapet and onto the roof, walking; and the same backwards, to let himself down
again. Where his hips, hands and feet go is planned on the game's parapet; how his trunk lies as he presses up on straight
arms is a captured man's (on a bar in a playground). Places are from the hang's root: +X his left, +Y up, +Z into the
wall. The game moves his root; the clip has the rest.
"""
from dataclasses import dataclass

import numpy as np

from body import HEIGHT, MOVED, RAISE, Body
from cmu import Take
from curves import through
from hang import ELBOWS, KNEES, TRUNK, posed
from holds import SIDES, WALL, unit
from limbs import ARM, LEG, bend, curl, hand_turn, lay, loose_turn, stand
from push import bump
from reach import gaze, join_ends
from skeleton import qaxis, qmix, qmul

FPS = 30
# The take the press is from, and its SHA-256.
TAKES = {'01_02.bvh': '0086a96afe641d30af6c285e93ccf3bb9bb95630b31f91ee6a761b293219545f'}
PRESS = ('01_02', 5.9, 7.5)
# The roof and the top of the parapet's band, and where he stands in the end (src/player/ledgePath.ts).
ROOF, PARAPET, STANDS = 1.84, 2.04, WALL + .7
SECONDS = 1.2
LEAD, TRAIL = '_r', '_l'
X = np.array([1., 0, 0])
# A wrist with the palm flat on the parapet.
ON_TOP = {side: np.array([.21 * sign, PARAPET + .045, WALL + .05]) for side, sign in SIDES.items()}
# The ankle of the leading foot where it stands on the parapet, between the hands.
PERCH = np.array([.12 * SIDES[LEAD], PARAPET + .09, WALL + .1])
# Each hand leaves the ledge, lands on the parapet and pushes off it, as shares of the clip.
HANDS = {LEAD: (.18, .32, .68), TRAIL: (.33, .44, .68)}
# His feet step up the wall as he pulls: when each one is off it, and on again higher up.
STEPS = {LEAD: ((.02, .12), (.16, .26), (.34, .42)), TRAIL: ((.1, .2), (.26, .34), (.42, .48))}
# Then one knee comes up between the hands and that foot stands on the parapet (and is there to the end, a stride behind);
# the other pushes off the wall and goes straight through onto the roof.
OFF_WALL = {LEAD: .5, TRAIL: .6}
LANDS = {LEAD: .66, TRAIL: .9}
# The moment of Walk_Loop he ends in: the left foot forward, the right one behind. He is still on his way then, at
# the game's walking speed (src/player/locomotion.ts), so that there is no stop between this and the walk.
STRIDE = 0
ONWARD = 1.5


@dataclass
class Timing:
    """What the game has to know: the moments of hands and feet, where they hold, and the root's way at even moments."""
    holds: dict
    rise: np.ndarray
    travel: np.ndarray

    def entry(self):
        """MANTLE in src/characters/motion/climbClips.ts."""
        row = lambda values: '[' + ', '.join(f'{round(float(x), 3):g}' for x in values) + ']'
        sides = lambda one: f'{{ L: {one("_l")}, R: {one("_r")} }}'
        steps = lambda side: '[' + ', '.join(row(step) for step in STEPS[side]) + ']'
        lines = [
            f'  duration: {SECONDS},',
            f'  hands: {sides(lambda side: row(HANDS[side]))},',
            f'  steps: {sides(steps)},',
            f'  offWall: {sides(OFF_WALL.get)},',
            f'  lands: {sides(LANDS.get)},',
            '  holds: {',
            *(f'    {name}: {row(place)},' for name, place in self.holds.items()),
            '  },',
            f'  rise: {row(self.rise)},',
            f'  travel: {row(self.travel)},',
        ]
        return '\n'.join(lines)


def pose_of(hero, clip_rig, clip, frame):
    """A frame of one of the game's clips on the hero, over the spot his root ends on."""
    R, T = clip_rig.bake(clip, FPS)
    body = Body(hero, 1)
    for name in MOVED:
        body.R[:, hero.rig.idx[name]] = R[frame, clip_rig.idx[name]]
    body.T[:, hero.rig.idx['pelvis']] = (T[frame, clip_rig.idx['pelvis']] * hero.leg_ratio + RAISE) * HEIGHT
    body.set_hips(body.place('pelvis') + [0, ROOF, STANDS])
    return body


def walking_pose(hero, clip_rig):
    """He walks out of the move: a stride of Walk_Loop, the left foot forward, the right still on the parapet behind."""
    body = pose_of(hero, clip_rig, 'Walk_Loop', STRIDE)
    bend(body, LEG, LEAD, PERCH[None], unit(np.array([[.15 * SIDES[LEAD], 0, 1.]])))
    flat = unit(hero.rest_places['ball' + LEAD] - hero.rest_places['foot' + LEAD])
    stand(body, LEAD, flat[None], np.array([[0, -1., 0]]), np.array([[0, 0, 1.]]))
    return body


def pitch_of(body):
    spine = body.place('neck_01') - body.place('pelvis')
    return np.arctan2(spine[:, 2], spine[:, 1])


def trunk(hero, take, hung, walk, at):
    """The trunk: the hang's, then the captured press, then a man walking; leaning as much as the move asks."""
    name, start, end = PRESS
    seen = through([(0, start), (.3, start), (.54, 6.5), (.66, 7.1), (1, end)], at)
    span = take.span(start, end, len(at), lambda share: (seen - start) / (end - start))
    pressing = through([(0, 0), (.26, 0), (.5, 1), (.66, 1), (.86, .2), (1, 0)], at)[:, None]
    rising = through([(0, 0), (.68, 0), (1, 1)], at)[:, None]
    turns = {}
    for bone in TRUNK:
        turn = qmix(np.broadcast_to(hung.turn(bone)[0], (len(at), 4)), qmul(span.turns[bone], hero.rest_turns[bone]), pressing)
        turns[bone] = qmix(turn, np.broadcast_to(walk.turn(bone)[0], turn.shape), rising)
    body = posed(hero, turns, len(at))
    lean = through([(0, pitch_of(hung)[0]), (.14, np.radians(10)), (.3, np.radians(16)), (.42, np.radians(38)),
                    (.54, np.radians(55)), (.64, np.radians(42)), (.74, np.radians(40)), (.86, np.radians(20)),
                    (1, pitch_of(walk)[0])], at)
    body.rotate('pelvis', qaxis(X, lean - pitch_of(body)))
    return body


def hips_path(at, hung, walk):
    start, end = hung.place('pelvis')[0], walk.place('pelvis')[0]
    return through([
        (0, start), (.14, start + [0, .3, -.12]), (.3, (0, 1.55, -.14)), (.42, (0, 1.92, -.08)), (.54, (0, 2.18, -.08)),
        (.64, (-.03, 2.32, 0)), (.74, (-.04, 2.52, .36)), (.86, (0, 2.7, .74)), (1, end),
        # A key past the end: the path goes through the last one and does not come to rest on it.
        (1.15, end + [0, 0, ONWARD * .15 * SECONDS]),
    ], at)


def arm_keys(side, hung, walk):
    """Where the wrist goes and which way the elbow is out, at moments of the move."""
    sign, (off, on, gone) = SIDES[side], HANDS[side]
    hang, rest = hung.place('hand' + side)[0], walk.place('hand' + side)[0]
    over = (.27 * sign, PARAPET + .1, WALL - .12)
    wrist = [(0, hang), (off, hang), ((off + on) / 2, over), (on, ON_TOP[side]), (gone, ON_TOP[side]),
             (gone + .1, (.28 * sign, PARAPET + .38, WALL + .2)), (1, rest)]
    elbow = [(0, ELBOWS[side]), (.14, (sign, -.5, -.4)), (.32, (.9 * sign, -.3, -.5)), (.42, (.7 * sign, .2, -.7)),
             (.62, (.5 * sign, .1, -.85)), (.8, (.5 * sign, 0, -.85)), (1, (.4 * sign, -.6, -.6))]
    return wrist, elbow


def arm(body, side, hung, walk, at):
    sign, (off, on, gone) = SIDES[side], HANDS[side]
    frames = len(at)
    wrist_keys, elbow_keys = arm_keys(side, hung, walk)
    bend(body, ARM, side, through(wrist_keys, at), unit(through(elbow_keys, at)))

    def every(direction):
        return np.broadcast_to(unit(np.array(direction, float)), (frames, 3))

    # On the ledge the palm lies up its face; on top the heel is on the edge and the fingers point ahead.
    up = hand_turn(body, side, every([-.12 * sign, 1, .03]), every([0, -.03, 1]))
    flat = hand_turn(body, side, every([-.25 * sign, 0, 1]), every([0, -1, 0]))
    on_top = through([(0, 0), (off, 0), (on, 1), (1, 1)], at)
    holding = through([(0, 1), (off, 1), ((off + on) / 2, 0), (on, 1), (gone, 1), (gone + .08, 0), (1, 0)], at)
    turn = qmix(loose_turn(body, side), qmix(up, flat, on_top[:, None]), holding[:, None])
    lay(body, side, turn)
    relaxed, hooked = np.radians([14, 22, 14]), np.radians([74, 40, 28])
    closed = (holding * (1 - .8 * on_top))[:, None]
    curl(body, side, relaxed + (hooked - relaxed) * closed, np.broadcast_to(np.radians([8, 16, 16]), (frames, 3)))


def stepped(side, wall, heights):
    """The ankle's keys on the wall: it stands, steps up to each of `heights` and stands again until it leaves."""
    keys, stood = [(0, wall)], wall
    for (off, on), height in zip(STEPS[side], heights):
        keys += [(off, stood)]
        stood = np.array([wall[0], height, wall[2]])
        keys += [(on, stood)]
    return keys + [(OFF_WALL[side], stood)]


def foot_keys(side, hung, walk):
    """Where the ankle goes and which way the knee is out."""
    sign = SIDES[side]
    wall, last = hung.place('foot' + side)[0], walk.place('foot' + side)[0]
    # The knees come in as soon as he pulls, to no wider than his shoulders.
    knee = [(0, KNEES[side]), (.02, KNEES[side]), (.16, (.3 * sign, .25, .85))]
    if side == LEAD:
        ankle = [*stepped(side, wall, (.64, 1.08, 1.42)), (.56, (.13 * sign, 1.8, -.08)),
                 (.61, (.12 * sign, 2.08, .14)), (LANDS[side], PERCH), (1, PERCH)]
        # The knee turns upward before the foot comes forward under him: pointed along the leg it would flip over.
        knee += [(.42, (.24 * sign, .2, .9)), (.5, (.15 * sign, .3, .95)), (.56, (.05 * sign, .8, .6)),
                 (.62, (0, 1, .35)), (LANDS[side], (.1 * sign, .9, .45)), (.86, (.1 * sign, .2, 1)), (1, (.1 * sign, 0, 1))]
    else:
        ankle = [*stepped(side, wall, (.6, .95, 1.34)), (.68, (.13 * sign, 1.82, -.12)), (.74, (.12 * sign, 2.25, .2)),
                 (.8, (.12 * sign, 2.22, .66)), (LANDS[side], last), (1, last)]
        knee += [(.42, (.3 * sign, .15, .9)), (.68, (.15 * sign, -.2, .95)), (.75, (.15 * sign, .1, .98)),
                 (LANDS[side], (.12 * sign, 0, 1)), (1, (.1 * sign, 0, 1))]
    return ankle, knee


def leg(body, side, hung, walk, at):
    sign, hero = SIDES[side], body.hero
    ankle_keys, knee_keys = foot_keys(side, hung, walk)
    bend(body, LEG, side, through(ankle_keys, at), unit(through(knee_keys, at)))
    rest = hero.rest_places['ball' + side] - hero.rest_places['foot' + side]
    # On the wall the toes are up it and the sole against it; off it they hang; on top the foot is flat.
    up_wall = unit(np.array([.22 * sign, .66, .72]))
    against = unit(np.array([0, 0, 1.]) - up_wall * up_wall[2])
    hanging, down = unit(np.array([.15 * sign, -.6, .8])), np.array([0, -1., 0])
    flat = unit(rest + [.03 * sign, 0, 0])
    off, top = OFF_WALL[side], LANDS[side] - (.04 if side == LEAD else .06)
    toes = unit(through([(0, up_wall), (off, up_wall), (off + .14, hanging), (top - .08, hanging), (top, flat), (1, flat)], at))
    sole = unit(through([(0, against), (off, against), (off + .14, down), (1, down)], at))
    spread = unit(through([(0, (.22 * sign, 1, .1)), (off, (.22 * sign, 1, .1)), (off + .14, hanging), (top, (.2 * sign, 0, 1)),
                           (1, (.2 * sign, 0, 1))], at))
    stand(body, side, toes, sole, spread)


def mantle(hero, clip_rig, take, hung):
    """The clip as a Body whose hips are told from his root, and its Timing. `hung` is Hang_Loop."""
    count = round(SECONDS * FPS)
    at = np.linspace(0, 1, count + 1)
    walk = walking_pose(hero, clip_rig)
    body = trunk(hero, take, hung, walk, at)
    hips = hips_path(at, hung, walk)
    body.set_hips(hips)
    ledge = np.broadcast_to([0, PARAPET, WALL + .1], (count + 1, 3))
    gaze(body, ledge, through([(0, 0), (.12, .8), (.45, .8), (.6, 0), (1, 0)], at))
    for side in SIDES:
        arm(body, side, hung, walk, at)
        leg(body, side, hung, walk, at)
    # His hips keep their way at the end (the path is on the walking man's by then), or he would come to rest there.
    moved = body.T[-5:].copy()
    join_ends(body, hung, last=walk)
    body.T[-5:] = moved

    # The root goes from the hang's to the place on the roof with the hips, so the clip holds only how he carries them.
    share = (at * at * (3 - 2 * at))[:, None]
    carried = hung.place('pelvis')[0] * (1 - share) + (walk.place('pelvis')[0] - [0, ROOF, STANDS]) * share
    root = (body.place('pelvis') - carried) * [0, 1, 1]
    root[0], root[-1] = 0, (0, ROOF, STANDS)
    over_roof = np.array([0, ROOF, 0])
    holds = {
        'handL': ON_TOP['_l'] - over_roof, 'handR': ON_TOP['_r'] - over_roof,
        'footL': walk.place('foot_l')[0] - over_roof, 'footR': PERCH - over_roof,
    }
    samples = np.linspace(0, 1, 31)
    timing = Timing(holds, np.interp(samples, at, root[:, 1]) / ROOF, np.interp(samples, at, root[:, 2]) / STANDS)
    body.set_hips(body.place('pelvis') - root)
    return body, timing


def lowering(body, stood, hung):
    """
    The mantle backwards, over the edge again, with his head turned down over his left shoulder for the way. It begins
    with him upright (`stood`), for he turns on his feet before he steps back, and ends in the hang (`hung`).
    """
    down = Body(body.hero, len(body))
    down.R, down.T = body.R[::-1].copy(), body.T[::-1].copy()
    stood.set_hips(stood.place('pelvis') - [0, ROOF, STANDS])
    join_ends(down, stood, 7, last=hung)
    over_shoulder = down.place('Head') + unit(np.array([.6 * SIDES['_l'], -.7, -.4]))
    gaze(down, over_shoulder, bump(np.linspace(0, 1, len(down)), .15, .75, .2))
    return down


def top_clips(sources, hero, clip_rig, hung):
    body, timing = mantle(hero, clip_rig, Take(sources / next(iter(TAKES))), hung)
    clips = {'Mantle': body, 'Lower_Over': lowering(body, pose_of(hero, clip_rig, 'Idle_Loop', 0), hung)}
    return {name: (*clip.on(clip_rig), 1 / FPS) for name, clip in clips.items()}, timing
