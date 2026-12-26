"""
The fighting stance and the gathering for a blow, from captures of boxers (CMU subject 15): hips, legs, trunk and head.
The arms carry a blade, so the game keeps its own and lays these under them; only the off arm, which holds nothing, is
posed here, by hand, for the upright trunk.

The stance is the boxer's own motion, its end faded into its start, with the swing of his chest damped. The gathering
is ours in part: how far his weight goes back, his hips drop and his shoulders turn and lean, moment by moment, are
his; they are laid on the stance, whose feet stay where they are.
"""
import numpy as np

from body import Body, Hero
from cmu import FPS as CAPTURE_FPS, JOINTS, METRES, Take
from footwork import SIDES, lowering, plant, solve, spans
from ground import whole
from limbs import LEG, length
from reshape import smooth
from skeleton import Rig, between, qaxis, qmix, qnorm, qrot

FPS = 30
# The take used, and its SHA-256.
TAKES = {'15_13.bvh': '580f9f3b0ac0f373ef6553b281b2eb51d6ab0af92f0a9b5bae47445d0c0e06a3'}
TRUNK = ('spine_01', 'spine_02', 'spine_03')
# The off hand on guard, elbow by the ribs: the way each part lies (toward his left, up, ahead).
OFF_ARM = {'upperarm_l': ('lowerarm_l', (.22, -.95, .05)), 'lowerarm_l': ('hand_l', (-.3, -.05, .95))}
# The bones these clips move.
BONES = (
    'pelvis', *TRUNK, 'neck_01', 'Head', *(bone + side for side in SIDES for bone in (*LEG, 'ball')), 'clavicle_l', *OFF_ARM,
)
# Waiting: take, from, to (s), and how long the end takes to fade into the start.
STANCES = {'Fight_Stance': ('15_13', 61.0, 63.6, .5)}
# Where his front foot is from his back one, round from straight ahead toward his left, rad.
BLADED = np.radians(20)
# A boxer's chest swings with every feint; a man with a blade up keeps this share of it, and of his head's turns.
TWIST_KEPT, HEAD_KEPT = .55, .4
# A blow: take, and its moments (s): at rest, all gathered, the front of it, followed through.
BLOW = ('15_13', (12.55, 13.05, 13.4, 13.7))
# The same moments in the clip: the game shows them by the time left until the blow lands.
MOMENTS = (0, .6, .82, 1.1)
# He stands this much taller than the boxer did, m: the game's planted feet bring his hips down by as much again, and his
# knees are to show 40 to 50 degrees.
RISE = .02
# A foot this near the floor and this slow stands on it (m, m/s); one on the move is carried this high, m.
NEAR, STILL, CARRIED = .035, .3, .05
# How much of his shift of weight and of his turns is shown: the weight more than he did, the drive through less.
WEIGHT, GATHER_TURN, DRIVE_TURN = 1.6, 1., .65
# The clips of a blow and which way the shoulder turns: a cut from the right, and one back-handed from the left.
GATHERS = {'Fight_Gather': 1, 'Fight_Gather_Back': -1}
UP, LEFT = np.array([0, 1., 0]), np.array([1., 0, 0])


def column(bone):
    """Where a bone is in a take's `places`."""
    return list(JOINTS).index(bone)


def heading(take, start, end):
    """The way he faces his man: a little round from the line of his feet, back one to front one (the left)."""
    span = slice(int(start * CAPTURE_FPS), int(end * CAPTURE_FPS))
    way = (take.places[span, column('foot_l')] - take.places[span, column('foot_r')]).mean(0)
    return float(np.arctan2(way[0], way[2])) - BLADED


def faded(body, frames):
    """The loop without its first `frames`, which the last ones fade into: it ends on the pose that led up to its start."""
    share = np.linspace(0, 1, frames + 1)[1:]
    share = (share * share * (3 - 2 * share))[:, None]
    loop = Body(body.hero, len(body) - frames)
    loop.R, loop.T = body.R[frames:].copy(), body.T[frames:].copy()
    loop.R[-frames:] = qmix(loop.R[-frames:], body.R[:frames], share[:, None])
    loop.T[-frames:] += (body.T[:frames] - loop.T[-frames:]) * share[:, None]
    return loop


def calmed(body):
    """His hips and chest swing less about where they are on the whole, and his head stays nearer to his man."""
    for bone in ('pelvis', *TRUNK):
        i = body.rig.idx[bone]
        turns = body.R[:, i] * np.sign((body.R[:, i] * body.R[0, i]).sum(-1, keepdims=True))
        body.R[:, i] = qmix(qnorm(turns.mean(0)), turns, TWIST_KEPT)
    for bone in ('neck_01', 'Head'):
        body.set_turn(bone, qmix(body.hero.rest_turns[bone], body.turn(bone), HEAD_KEPT))


def tucked(body):
    """His off arm as OFF_ARM has it against his chest at the start, riding his chest from then on."""
    clavicle = body.rig.idx['clavicle_l']
    body.R[:, clavicle] = body.hero.rig.R[clavicle]
    for bone, (end, way) in OFF_ARM.items():
        body.rotate(bone, between(body.place(end)[0] - body.place(bone)[0], np.array(way)))
        i = body.rig.idx[bone]
        body.R[:, i] = body.R[0, i]


def standing(ball, floor):
    """A bool a frame: this ball of a foot (frames, 3) is on the floor, not moving over it."""
    speed = np.linalg.norm(np.gradient(ball, 1 / FPS, axis=0), axis=1)
    return (ball[:, 1] - floor < NEAR) & (speed < STILL)


def carried(body, side, down, floor):
    """A boxer slides a foot to its new place; over a street it is picked up, clear of the floor all the way."""
    lift = np.zeros(len(body))
    for first, after in spans(~down):
        arc = np.sin(np.linspace(0, np.pi, after - first + 2)[1:-1])
        had = body.place('ball' + side)[first:after, 1] - floor
        lift[first:after] = np.maximum(0, arc * CARRIED - had)
    solve(body, side, body.place('foot' + side) + lift[:, None] * UP)


def stood(body):
    """His feet about the root, standing ones on the floor and staying there."""
    ground = body.hero.rest_places['ball_l'][1]
    balls = {side: body.place('ball' + side) for side in SIDES}
    floor = np.percentile(np.concatenate([ball[:, 1] for ball in balls.values()]), 2)
    down = {side: standing(ball, floor) for side, ball in balls.items()}
    middle = sum(ball.mean(0) for ball in balls.values()) / 2
    low = np.median(np.concatenate([balls[side][down[side], 1] for side in SIDES]))
    body.set_hips(body.place('pelvis') - np.array([middle[0], low - ground - RISE, middle[2]]))
    plant(body, down, np.zeros((len(body), 3)), ground)
    for side in SIDES:
        carried(body, side, down[side], ground)


def stance(hero, take, start, end, fade):
    lead = round(fade * FPS)
    count = round((end - start) * FPS) + lead + 1
    begin = start - lead / FPS
    span = take.span(begin, end, count, heading=heading(take, start, end))
    theirs = sum(np.linalg.norm(take.offsets[bone + '_l']) for bone in ('calf', 'foot')) * METRES
    body = whole(hero, take, span, count)
    body.set_hips(span.places['pelvis'] * (length(Body(hero, 1), LEG, '_l') / theirs))
    body = faded(body, lead)
    calmed(body)
    stood(body)
    tucked(body)
    return body


def flat_yaw(line):
    """Which way a man faces whose `line` of hips or shoulders points to his left, rad about +Y from +Z."""
    ahead = np.cross(line, UP)
    return np.unwrap(np.arctan2(ahead[:, 0], ahead[:, 2]))


def boxing(take, at):
    """
    The captured blow at the moments `at` (s): how far back his weight is (0 over the front foot, 1 over the back),
    how high his hips are (m), how far hips and shoulders are turned and his trunk leans (rad), all but the first two
    from how they were at the start.
    """
    fine = np.arange(int(at[0] * CAPTURE_FPS), int(at[-1] * CAPTURE_FPS) + 1)

    def track(bone):
        places = take.places[fine[0] - 6:fine[-1] + 7, column(bone)]
        smoothed = np.stack([smooth(places[:, axis], 13)[6:-6] for axis in range(3)], 1)
        return np.stack([np.interp(at * CAPTURE_FPS, fine, smoothed[:, axis]) for axis in range(3)], 1)

    hips, neck = track('pelvis'), track('neck_01')
    feet = track('foot_l'), track('foot_r')
    # He leads with whichever foot is further along the way his hips go as he drives.
    drive = hips[-1] - hips[len(hips) // 3]
    front, back = feet if (feet[0] - feet[1])[0] @ drive > 0 else feet[::-1]
    line = (back - front) * np.array([1, 0, 1])
    weight = ((hips - front) * line).sum(1) / (line * line).sum(1)
    hipline = flat_yaw(track('thigh_l') - track('thigh_r'))
    shoulders = flat_yaw(track('upperarm_l') - track('upperarm_r'))
    up = neck - hips
    lean = np.arccos(up[:, 1] / np.linalg.norm(up, axis=1))
    return weight, hips[:, 1], hipline - hipline[0], shoulders - shoulders[0], lean - lean[0]


def gather(hero, take, base, moments, way):
    """The stance `base` (one frame of it) through a blow; `way` 1 turns the right shoulder back, -1 the left."""
    count = round(MOMENTS[-1] * FPS) + 1
    at = np.interp(np.linspace(0, MOMENTS[-1], count), MOMENTS, moments)
    weight, height, hipline, shoulders, lean = boxing(take, at)
    turned = lambda angle: way * np.where(angle < 0, angle * GATHER_TURN, angle * DRIVE_TURN)
    hipline, shoulders = turned(hipline), turned(shoulders)
    theirs = sum(np.linalg.norm(take.offsets[bone + '_l']) for bone in ('calf', 'foot')) * METRES
    scale = length(Body(hero, 1), LEG, '_l') / theirs

    body = Body(hero, count)
    body.R[:], body.T[:] = base.R[0], base.T[0]
    ankles = {side: body.place('foot' + side) for side in SIDES}
    feet = {side: body.turn('foot' + side) for side in SIDES}
    head = {bone: body.turn(bone) for bone in ('neck_01', 'Head')}
    hips = body.place('pelvis')
    # The left foot is the front one.
    front, back = ankles['_l'][0], ankles['_r'][0]
    line = (back - front) * np.array([1, 0, 1])
    rests = float((hips[0] - front) @ line / (line @ line))
    share = np.clip(rests + (weight - weight[0]) * WEIGHT, .1, .85)
    place = hips + (share - rests)[:, None] * line
    place[:, 1] += (height - height[0]) * scale
    body.set_hips(place)
    body.rotate('pelvis', qaxis(UP, hipline))
    for bone in TRUNK:
        body.rotate(bone, qaxis(UP, (shoulders - hipline) / len(TRUNK)))
        body.rotate(bone, qaxis(qrot(qaxis(UP, shoulders), LEFT), lean / len(TRUNK)))
    for bone, turn in head.items():
        body.set_turn(bone, turn)
    # Down where a leg would not reach back to its foot.
    drop = np.maximum(*(lowering(body, side, ankles[side], 1) for side in SIDES))
    body.set_hips(body.place('pelvis') - smooth(drop, 5)[:, None] * UP)
    for side in SIDES:
        body.set_turn('foot' + side, feet[side])
        solve(body, side, ankles[side])
    return body


def fight_clips(sources, hero_path, clip_rig):
    """Every fight clip as (R, T, seconds per frame), on `clip_rig`."""
    hero = Hero(Rig(hero_path), clip_rig)
    takes = {name[:-4]: Take(sources / name) for name in TAKES}
    bodies = {name: stance(hero, takes[take], *span) for name, (take, *span) in STANCES.items()}
    take, moments = BLOW
    for name, way in GATHERS.items():
        bodies[name] = gather(hero, takes[take], bodies['Fight_Stance'], moments, way)
    return {name: (*body.on(clip_rig), 1 / FPS) for name, body in bodies.items()}
