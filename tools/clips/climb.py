"""The climbing clips, cut from captures of the CMU library and fitted to the hero and the game's holds."""
import hang
import reach
import shimmy
import top
from body import Hero
from cmu import Take
from skeleton import Rig

# The takes used (subject 1, "playground"), and their SHA-256.
TAKES = {
    '01_06.bvh': '8882922f6d51ab25cf7c44ac31e23ad21b5deaebc3332c74b01e2a61cb751b1a',
    '01_12.bvh': '90f247374acd8f39b2fd41fa6da689f1180600825347e5e7c3e133434c6c07e5',
    '01_14.bvh': '2cc06d975654001fd63aa8f0e17d41c3171dcbd653bde8b61dc45ea0ea3b5553',
    **top.TAKES,
}
# What each clip is made of: take, from, to (s), and how long the clip lasts (s).
BRACED = ('01_06', 7.3, 10.5, 3.2)
FREE = ('01_12', 22.25, 24.75, 2.8)
REACH = ('01_12', 28.95, 31.3, 1.67)
# One swing as he hangs, with the fade that closes it into a loop.
SHIMMY = ('01_12', 7.95, 10.45, 2.1, .4)
# The moments the two hangs' trunks are taken from.
BRACED_POSE = ('01_06', 8.1)
FREE_POSE = ('01_14', 3.1)


def climb_clips(sources, hero_path, clip_rig):
    """Every climbing clip as (R, T, seconds per frame), on `clip_rig`, and the timings the game needs."""
    hero = Hero(Rig(hero_path), clip_rig)
    takes = {name[:-4]: Take(sources / name) for name in TAKES}
    name, moment = BRACED_POSE
    braced = hang.braced_stance(hero, takes[name], moment)
    name, moment = FREE_POSE
    loose = hang.free_stance(hero, takes[name], moment)
    name, *cut = BRACED
    bodies = {'Hang_Loop': hang.braced(hero, takes[name], braced, *cut)}
    name, *cut = FREE
    bodies['Hang_Free_Loop'] = hang.free(hero, takes[name], loose, *cut)
    name, *cut = REACH
    right, timing = reach.reach_up(hero, takes[name], braced, *cut)
    # Mirrored before either is joined to the hang: a pose blended twice is no longer the other's image.
    for clip, body in (('Reach_Up_R', right), ('Reach_Up_L', right.mirrored())):
        reach.join_ends(body, bodies['Hang_Loop'])
        bodies[clip] = body
    # Climbing down is the reach backwards; named by the hand that goes first, which going up went last.
    down = reach.going_down(right, bodies['Hang_Loop'])
    for clip, body in (('Reach_Down_L', down), ('Reach_Down_R', down.mirrored())):
        reach.join_ends(body, bodies['Hang_Loop'], 3)
        bodies[clip] = body
    name, *cut = SHIMMY
    steps, pace = shimmy.shimmy_clips(hero, takes[name], braced, loose, *cut)
    bodies.update(steps)
    # The reaches down have every other frame of the reaches up.
    clips = {clip: (*body.on(clip_rig), (2 if clip.startswith('Reach_Down') else 1) / hang.FPS) for clip, body in bodies.items()}
    over, mantle = top.top_clips(sources, hero, clip_rig, bodies['Hang_Loop'])
    return {**clips, **over}, {'REACH_UP.R': timing, 'SHIMMY.L': pace, 'MANTLE': mantle.entry()}
