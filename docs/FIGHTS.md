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
Worth trying, for the body and not for the blade: boxing (13_17, 13_18, 14_01 to 14_03, 15_13, 17_10) for shifting weight, small steps, slipping and
covering up; 02_05 (punch and strike). None of these boxing takes has been looked at yet.

## Build, in this order

**A. Nobody stands still.** A living stance for both: weight from foot to foot, small steps that keep the distance, the blade moving a little, the chest
turning with the man he faces. Higher than now (knees about 25 to 35 degrees). In a wind-up the guard gathers: weight on the back foot, shoulder turned away,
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
