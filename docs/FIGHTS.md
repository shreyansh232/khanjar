# Fights that read as two men fighting

Slice 2. What the user said: "how the protagonist moves, fights, climbs, not natural at all." This is what is wrong, what is built, in which order, and
when it is done. Numbers live in `src/combat/tuning.ts`; clips and their timing in `src/characters/motion/clipTable.ts`.

## What is wrong (films of 2026-12-24)

1. **He freezes.** While a guard winds up (0.55 to 1.05 s), Arman stands in one deep crouch, the same in eight frames running. So does the guard until his
   swing clip starts: `EnemyControl.windup` shows `guard`, one held pose.
2. **The crouch is too deep** to have come from standing or to go anywhere from: thighs near level, back heel off the ground.
3. **Kills are two separate animations.** `finisher`, `counter` and the quick stab play on him while the guard plays his own hit or fall. Nobody holds
   anybody, and the blade often passes beside the body.
4. **Hits look alike**: chest or head, whichever side the blade came from.
5. **It is over too soon**: a duel 2.6 s, three guards 6.8 s.

## What the captures can give

The library has three takes of swordplay (02_07, 02_08, 02_09). Looked through on 2026-12-26: the hands never move faster than about 3 m/s against the hips,
he hardly leaves his spot (0.14 to 0.33 m), and in 02_07 both hands are on one grip. **They are not used for cuts.** The cuts stay the library clips we have.

**Boxing, for the body and not for the blade.** Measured and looked at as stick figures on 2026-12-26 (13_17, 13_18, 14_01 to 14_03, 15_13, 17_10): the trunk is
upright, the knees bent 40 to 55 degrees, the feet never rest (hips 0.3 to 0.6 m/s, up to 1.2), the hands reach 6 to 10 m/s. Spans to begin with, in seconds:

| For | Span |
|---|---|
| Waiting, light on his feet, left foot forward / right foot forward | 14_01 26.3 to 27.1 / 28.1 to 29.0 |
| Waiting, feet planted, weight moving: heavy men | 15_13 13.7 to 14.5 |
| Shoulder and weight back, then through: gathering for a blow | 15_13 12.8 to 13.7 and 14.5 to 15.3 |
| Ducking under a blow | 14_02 3.8 to 4.9, 17_10 17.5 to 18.0 |
| Leaning back out of reach | 13_17 35.1 to 35.6 |

Hips, legs and trunk come from these; the arms carry a blade and a shield, so they stay ours. 02_05 (punch and strike) is slow and no use.

## Build, in this order

**A. Nobody stands still.** A living stance for both: weight from foot to foot, small steps that keep the distance, the blade moving a little, the chest
turning with the man he faces. Higher than now: trunk upright, knees 40 to 50 degrees, as the boxers have them. In a wind-up the guard gathers: weight on the back foot, shoulder turned away,
then through it. Two men must not be in step with each other. The moment of contact, the glint and the parry window stay where they are.

**B. Hits show where they land.** Four reactions by the side and height of the blow (left, right, high, low), each with a step that carries the push. The
blade meets the body: contact measured as the distance from blade to body at the hit frame, at most 5 cm.

**C. Kills made for two.** Both are placed first (at most 0.15 s, along the ground, never through a wall), then one timeline drives both bodies, with his free
hand on the man by IK. Four to begin with: counter with the talwar, counter with the khanjar, finisher from the front, from behind. When there is no room,
the present kill is played. Another guard can still attack; the kill protects him as it does now.

**D. Lengths.** A duel 3.5 to 6 s, three guards 9 to 14 s, by more defending and moving, not by more health. Mashing must still lose against three.

## Done when

- Films from the side and from behind, in an open place (the old ones are half hidden by a stall), today against new, looked at by the lead and shown to the user.
- No fighter holds one pose for more than 0.25 s, unless he is dead or the game holds its breath on a hit.
- Answering time is unchanged: a press acts on the same frame as before; block, parry and dodge windows are the same numbers.
- Unit tests, combat, weapons and play suites pass; a fight against three in Brave runs no slower than before, measured one after the other.
- Haiku has played it, then the user.
