# Parkour research (mechanics only)

Reference: the 2014 Paris entry of a well-known stealth-action series. We copy *mechanics and feel* only;
all art, names and animation in Khanjar are original. Sources: publisher/press hands-ons (GameSpot, PC Gamer,
Gamingbolt), the Prima official guide ("Navigation" / "Moves overview"), GamePressure's movement page, and
community play breakdowns. Developers never published a full technical talk on it (only an unrelated GDC
foot-IK talk from the same studio), so the animation-technique notes below are marked *inferred*.

## How the original works

1. **One run button, two modifiers.** Predecessors had a single free-run button and the game guessed whether
   you wanted up or down. The remake split it: **free-run up** (run + "up" modifier) leaps over longer
   distances and climbs walls and steep slopes; **free-run down** (run + "down" modifier) drops safely, slides
   down slopes and descends rooftop-to-street. Holding the modifier longer takes you further down.
2. **Contextual, geometry-driven moves.** The move is picked from what lies ahead of the runner: a hold within
   reach -> climb it, low obstacle -> vault, window -> dive through, roof gap with a target -> leap, nothing
   below -> drop to a hang / onto crates or hay. The player supplies direction and intent (up/down), never a
   per-hold button press.
3. **Fast climbing without a button per hold.** While climbing, the left stick alone sets direction; holding
   free-run up chains hand-holds at speed (the climb never stops between holds; the next reach starts before
   the last one settles). Facades carry dense, regular hold sets so a chain always exists.
4. **Momentum preserved.** Running into a wall flows into a climb without stopping; jumps off a climb keep
   the run's speed; vaults and leaps carry the forward speed through.
5. **Free-run down = controlled descent.** Hop down ledges, drop-to-hang from roof edges and climb down
   quickly, drop-and-catch (let go, then catch a lower hold), slide down slopes, swing down from beams and
   poles. Hold run + down at an edge to hang from it and start climbing down; known bug in the original:
   the down modifier near an object can leap to it instead.
6. **Leaps.** Free-run up at a roof edge jumps to the nearest rooftop or rope; leaps to holds are caught
   with arms stretching out and the legs swinging in to plant on the wall.
7. **Ejects.** From a wall hang, a jump away (back eject) or sideways with a direction (side eject) leaves the
   wall with momentum; the player can re-catch another face.
8. **Corners.** Climbing around the corner of a building is a continuous wrap, not a stop (shimmy round it).
9. **Landing.** Big drops end in a roll (momentum kept) instead of damage; small ones just a soft land.
10. **Camera and steering.** The camera trails behind and slightly above, aimed at the next hold; stick direction
    is camera-relative on the ground and wall-relative on a face.
11. *Inferred* animation: hand-authored contextual clips blended on top of IK that places hands on the real hold
    and feet on the wall (foot IK onto the geometry); transitions are chained so arms pull while legs push.

## What that means for Khanjar

| Original idea | Khanjar |
|---|---|
| Run + up | Shift+Space (existing): sprint, vault, mount, leap off roof edges, catch a ledge and climb at speed |
| Run + down | **Shift+C** (gamepad: LB held + B): drop-to-hang off roof edges, climb down fast, hop down ledges; on a wall climbs down fast |
| Contextual moves | `src/player/freeRun.ts`: edge ahead + intent decides leap vs drop-to-hang |
| Climb leap | Jump while hanging toward a ledge beyond reach in the held direction |
| Eject | away+Space (back), sideways + Space (side), keeps momentum |
| Landing roll | falls above ROLL_IMPACT with momentum roll (existing) |

## CC0 animation sources

Quaternius Universal Animation Library 1 and 2 (Standard, CC0) were downloaded and every clip listed:
there is **no** hang, shimmy, braced-climb, drop-to-hang or ledge-leap clip (only `ClimbUp_1m_RM`, `Roll`,
`Roll_RM`, `Slide_*`, `NinjaJump_*`, `Jump_*`, `Idle_Rail_*`). The Pro packs are paid and not CC0, and other
ledge packs (Unreal Marketplace, Unity Asset Store) are commercial. Mixamo is not CC0-licensed. So climbing
uses a **procedural pose layer** on the existing skeleton: the pelvis and chest are driven toward the wall,
all four limbs are IK'd onto holds (arms pull, legs plant), with per-move timing curves.

## What was built (src/player, src/characters)

- **Procedural climber pose** (`characters/bodyPose.ts`, `player/climbPose.ts`): the pelvis is moved to a point
  sat back from the wall and the spine leans toward it (blended in/out at 9/s); both hands are IK'd to the hold;
  both soles are planted on the stone (`FootPlant`), one higher than the other, and re-step alternately toward
  where the body is heading, so arms pull while legs push. Swung out off the deep chhajja the legs hang and the
  torso stretches long; standing on the slab the soles lie flat and the knees bend.
- **Moves** (`player/ledgeMoves.ts`, `ledgeClimb.ts`, `ledgeWrap.ts`, `wallClimbing.ts`, `player.ts`): reach /
  catch (arms thrown up during the jump, absorb on grab), shimmy, mantle, **lower** (free-run down: the mantle
  played backwards from the roof edge), **leap** along a course across a balcony gap, **wrap** round a building
  corner, **side eject** and back eject, free-run-down hop with a landing roll.
- Not done: swing poles/beams (the world has none), window dives, slides, wall-runs, drop-and-catch to a lower
  ledge in mid-air, hand-authored hang/shimmy clips (no CC0 source exists).
