# Handoff — Khanjar (browser stealth-action game)

Repo `/Users/shreyanshpandey/assassins-creed-india` (GitHub `shreyansh232/khanjar`), branch **`v1-browser`**
(pushed to origin, not merged; `main` holds the old Godot prototype). `attempt/other-ai` = a rejected attempt, reference only.
Read `README.md` (controls), `DESIGN.md`, `AGENTS.md`. Original IP only — genre mechanics, no Assassin's Creed names/look.

## START HERE — the whole first mission is built (2026-12-27, evening)
The mission "Forty-one carts" (`docs/FIRST_MISSION.md`) can be played from the first roof to its last page. Branch `agent/fixes` (tree `khanjar-worktrees/climb-wall`) is
the joined version, pushed to `v1-browser` on 2026-12-27 at 18:00.
- **How the user wants it**: one task at a time; parts built and code-reviewed, everything tested once at the end by a separate subagent; at most four builders; stronger
  dialogue (`docs/DIALOGUE.md`). They play in Brave at 60 fps; nothing runs while they play.
- **Tested**: all browser suites, `e2e/whole.e2e.mjs` (the mission in one go) among them, all unit tests, and two Haiku games of the last third, the second to the last page.
  Known and left: wading into the river (`fort`), trunks between lens and man in two places (`camera`), some shots of the last words (`cameras`), the marble yard's
  first gathering, whose ring of 2.7 m is wider than `blendRadius` and hides nobody (`map`). 60 fps in Brave at 27 places, the chase and the fort fights among them.
- **Not known yet, ask them**: is following Kesho tense or boring; is the chase too easy or too hard; do the guards feel fair; what annoyed them most.
- **Next**: what they say after playing it. Then what was put off for the mission: killing blows (branch `agent/fights`), longer and more readable fights, four small
  wall moves, lighter fights in the fort.
- **Learnt**: the suites put him where a scene begins and passed, while on foot he was refused at the inner gate, seen by a man who never looked away, and led by the mark into
  an alley without holds. Whatever a player must walk is to be walked once by keys, with the guards seeing him, and by the mark alone.
- `sources-backup/browser-turn.sh`: suites take two places, films and play sessions a third; `--alone` takes all three. Never run a browser beside it.
  Timed suites fail when the Mac's load is above about 40: run those again alone.

## Earlier — round 5: natural movement, then a real first mission (written 2026-12-24, 19:30)
The user played the merged version (531547d) and said: "there are still so many bugs, how the protagonist moves, fights, climbs, not natural at all.
the first mission and story is terrible as well. the mission should at least last 10-15 minutes and should be a bit complicated". They were offered the plan
below, answered "okay", and asked for this handoff. **Built so far: step 1 of slice 1, hanging and reaching up** (below). They asked to see it filmed
beside the old version before the rest is done.

How to work with them: one playable piece at a time, pushed to `v1-browser`, with a word on what to try. Not eight hours of agents at once. They judge by
playing, so watch films of every move yourself; green suites said nothing about any of this. Never run browsers while they may be playing.

**They play in Brave** on a MacBook Air (M4, no fan), full window, and want at least 60 fps. It holds 60 at five places with high quality, but the fort fight
keeps the graphics chip 88 % busy at 1400 of 1470 MHz: nothing heavier fits there. Safari was dropped by the user ("i don't care about safari if it works on
brave"). **The Safari claims in 198df00 and 4fa5314 are wrong**: 60 fps was Playwright's WebKit; the installed Safari does 8 to 44.

### What is wrong, as found
- 40 clips for everybody, listed in `src/characters/variants.ts`; `ClimbUp_1m_RM` and the four of step 1 are the climbing ones. Every other move on a wall
  (shimmy, down, mount, mantle, lower, leap, wrap, catch) is still posed by `player/climbPose.ts`, `ledgePose.ts` and IK.
- No clip for: shimmy, corner, drop to hang, vault, leap and catch, start, stop, turn on the spot, a kill of two bodies.
- Fights: both stand in one frozen crouch through a wind-up of 0.7 s. Films: `sources-backup/films-2026-12-24/`.
- The mission is 313 m of running (65 s), one climb and one strike. `game/objectives.ts` moves on by where he stands; key, cells, leads, ledger are optional.
- Planned, never built (`docs/INSPIRATION.md` P1, P4, P10): guards hear nothing; no whistle or lure; no hiding in hay; bodies cannot be moved; no walking along
  with a group, sitting or disguise. Built: found bodies, overheard leads, pigeon, last-seen marks, checkpoints.

### Slice 1: he moves and climbs like a man
Captured motion, not more tuning of poses. `tools/clips` already puts captures on our skeleton: eight walks and jogs come from 100STYLE that way.
- Source: the CMU library as BVH, `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/<001>/<01_03>.bvh`. "Free for use in research and
  commercial" projects, with an acknowledgement (text in its READMEFIRST.txt, line 177 on): add it to `public/assets/characters/ATTRIBUTION.md`.
- Candidates by name in the index, **none looked at yet**: climb, hang, swing, let down 01_02 to 01_14; off a ledge backwards 81_14, 81_15; run, quick stop, turn
  127_16 to 127_20, 128_06; jump over 127_26 to 127_28; dive and roll 127_24, 128_10; start and stop 104_53 to 104_57, 16_08; sneak: subject 139; get up:
  subject 140; swords 02_07 to 02_09, the only three, so fights need hand work. The library says its low numbers may be of poorer quality.
- The tool reads CMU takes now (`tools/clips/cmu.py`, `climb.py`, `hang.py`, `reach.py`, `push.py`). Spans looked at in subject 1: hang 01_06 7.3 to 10.5 s,
  free hang 01_12 22.3 to 24.8 s, reach 01_12 29 to 31.3 s, captured side swing and regrips 01_12 6.4 to 10.6 s. **No take in the library moves sideways along a ledge** (looked through 01, 39, 43, 49_21). `sources-backup/looks/bvh_sheet.py` draws a take.
- **Step 1 as built**: `Hang_Loop`, `Hang_Free_Loop`, `Reach_Up_R`, `Reach_Up_L`. The hang is captured. In the reach only the turns of trunk and head and part of
  the hips' sway are; rise, timing and the paths of hands and feet are planned by the tool, because the capture did not fit courses 1.3 to 1.4 m apart.
  In the game: `player/reachUp.ts`, `foothold.ts`, `characters/planted.ts`, `release.ts`, `limbBend.ts`. 0.85 s a course, 0.6 s with Shift (0.3 before).
- **Sideways as built** (`player/shimmy.ts`, `tools/clips/shimmy.py`): captured body sway, everything else planned; 1.04 m/s, 0.45 m a step (`LEDGE.shimmySpeed`).
  Weak: modest from behind; corner wraps and going round a balcony not filmed. Films: `sources-backup/films-2026-12-25/side/compare/`.
- **His arms on the ground** (the user: "he would never move his hands"): built 2026-12-26. `restride` had lengthened the strides and left the arms; now walk,
  jog, run and sprint carry captured arms, shoulders and trunk (`tools/clips/swing.py`): walking, the hands travel 57 cm, from 23 behind the hips to 35 in front.
- **Starts, stops and turning back as built** (`player/groundMoves.ts`, `motion/groundClips.ts`, `tools/clips/ground.py`): one captured start, three stops, shown by
  the ground covered. Doubling back is a captured stop, a turn by code and a captured start. Stops are longer by 0.4 m (run) and 0.65 m (sprint), not at drops or
  in fights. No clip for turning on the spot (captured ones take 0.8 s, the game 0.14 to 0.29) or for standing to walking. Weak: the sprint stop sits far back.
  Films: `sources-backup/films-2026-12-25/ground/`.
- **Over things as built** (2026-12-26): one captured leap (127_28), 0.5 to 0.7 s, a planned hand on top from 0.8 m up. He puts his blade away to climb and stands on
  awnings. Weak: from a standstill 0.9 m beside a high thing a leg goes into it; one held pose over deep things. Films: `films-2026-12-25/over/`.
- **Rolling and creeping as built**: off a height a captured roll over the shoulder (127_24) that comes up running; the dodge keeps the old clip, it looked better. C on the
  ground (B on a pad) creeps at 1.3 m/s (139_33, 139_34): guards' meters fill at 0.4 (a walk 0.7), eyes aim at 0.9 m, steps are hushed, no crowd hides him.
  Weak: from behind the coat hides the legs; one pace; no sideways creep.
- **Climbing down as built** (2026-12-26): both hands and feet take turns down the courses. Films: `films-2026-12-26/wall/`.
- **Over the top, letting himself down, up onto a stall as built** (2026-12-26, `player/mantle.ts`, `tools/clips/top.py`; no slower than before). Weak: climbing down, the reaching
  hand snatches (a course in 3 frames); the stall is a modest gain. No take gives a whole move: trunk, head and arms are captured,
  hands, feet and hips planned. After that still posed by code: mounting the chhajja, the leap along a ledge, the catch, the corner wrap.
- Order: (1) hang and reach up, filmed beside today's; if that does not look clearly better, stop and tell the user: paid packs exist, but the repo is public
  and most may not be passed on (Mixamo neither). (2) shimmy, pull-up, let down. (3) vault, leap and catch. (4) start, stop, turn.
- Films: `sources-backup/films-2026-12-24/` (`today/` is the version before step 1, `new2/` step 1, `new2/today-vs-new.mp4` both). Known to look stiff still:
  the pause before the first reach after mounting the chhajja (0.35 s), the scabbard, and all moves of step 2.
- Done when: films from side and back read as a man, the user has played it, parkour and play suites pass, Brave holds 60.

### Slice 2: fights
**Written out in [FIGHTS.md](FIGHTS.md)** (2026-12-26). **Step A, the living stance, is built** (2026-12-26): nobody stands still, feet
step one at a time, a guard gathers himself before a blow; hit times as they were. Weak: blades and hands go through bodies a little more often (for step C), and the
wind-up is slight from behind. **Step B, hits that show where they land, is built** (2026-12-26): four reactions (head,
body, leg, blade) with a step to catch himself, laid over whatever he does; cuts turned onto the spot, blades meet within 3 cm on a block or a parry. Planned by hand, none captured.
Weak: Arman's own arm hardly gives on a block; from behind his back hides where the blades meet. Films: `films-2026-12-26/fights-hits/`. A man seized for a kill that never lands is let go.
Step C, killing blows for two bodies, is begun and paused on `agent/fights` (8d440cb, its FIGHTS.md says how far): on 2026-12-27 the user asked for one task at a time, and the
mission comes first. The library's three sword takes are too slow to use.
Weight shifts and steps during wind-ups, guards who circle, killing blows staged for two bodies (both placed, then one timeline), hits that show where they land.
Lengths wanted: a duel 3.5 to 6 s (2.6 now), three guards 9 to 14 s (6.8 now).

### Slice 3: the mission, 10 to 15 minutes, each step required
**Written out in full in [FIRST_MISSION.md](FIRST_MISSION.md)** (2026-12-25): steps, places, lines, systems, five slices A to E.
**Slice A is built** (2026-12-26): the porters' talk, following Kesho the clerk, lifting the pass in the merchant's yard. `ai/quarry.ts`, `game/clerkTrail.ts`, `clerkRoad.ts`,
`kesho.ts`, `courtRunner.ts`, `story/scripts/seal.ts`; `e2e/clerk.e2e.mjs street|roofs|badly`. Played by the test: 292 s by the street, 291 s over the roofs. Weak: 3.5 minutes
of following with little pressure; he is small at 25 m. Slice B, the runner's chase, is built too (2026-12-27,
"Built: slice B" in FIRST_MISSION.md; suite `e2e/chase.e2e.mjs`, frame rate `speed/braveChase.mjs`): a clean free-run catches him after about 27 s. Slice C, the load and the gate, is next.
**The street watch** (`STREET` in `ai/detection.ts`): the four street guards take a walking man for a passer-by, and nobody by two who talk for a suspect; on the plain ways to
the porters he was caught in 44 of 45 tries before, in 3 of 45 now. The fort, roofs and climbing are as strict as they were. The outline it all grew from:
Outline as the user saw it; names, places and lines are still to be written (`DESIGN.md` for the story, `docs/FORT_MISSION.md` for the fort):
1. Bazaar: find Mukund's clerk, follow him, steal his gate pass. Losing him never fails the mission: he can be found again.
2. Roofs: his runner has seen Arman. Catch him before he warns the fort; too late means a wary garrison, not a restart.
3. Way in: the pass opens the outer yard only. The havildar's key or a porter's load is needed to go on.
4. Inside: proof of what he did (saltpetre under the marble), and the man at the desk is a double.
5. The real Mukund, by one of three ways, each with its own scene.
6. Escape: the captain at the gate, then losing the hunt across the city, home to the loft.
Built along with it: hearing with a whistle (P1), hiding in hay, moving bodies (P4), walking in with porters (P10). Checkpoint at every step. Time a first
play-through: under 10 minutes is not done. Whether the prologue stays as long as it is (two minutes) is worth asking.

### Tools that outlast a restart: `/Users/shreyanshpandey/khanjar-worktrees/sources-backup/`
- `browser-turn.sh <command>`: **every command that opens a browser goes through it.** Two at a time (the user asked for several; three overloaded
  the Mac and timed checks failed for no other reason), one browser a call, full unit runs and GLB builds too; `--alone`
  for measuring fps. It waits while the lid is shut on battery (the Mac sleeps, timings are worthless) or a game server is on port 5173 (the user may be playing). `may-test.sh` is the waiting alone, for unit tests and builds.
- `speed/brave.mjs`: `node brave.mjs <worktree> nocutscenes probe2.js` plays by itself for a minute in the installed Brave (own window, empty profile) and
  prints fps and the chip's real clock. The only speed check that counts. Leave the user's own Brave windows and processes alone.
- `clip-sources/` (the eight files `tools/clips/build.py` wants), `cmu/` (index, terms, four sample takes), `films-2026-12-24/`.

## Run / verify
```sh
npm install && npm run dev
npm run typecheck && npm test          # 1999 unit tests
npm run test:e2e                       # 15 suites in headless Chrome on the Mac's graphics card, about 25 minutes one after the other
node e2e/tools/filmstrip.mjs <scenario> [--out=<dir>]     # film-<scenario>.png, .mp4, -slow.mp4 (e2e/shots); --world keeps the town
node e2e/tools/compare.mjs <scenario> <todayDir> <newDir> # the same move from two such folders, side by side
node e2e/tools/wallMotion.mjs <scenario> [s] [spacing]    # limbs on holds: slide, miss, jumps, knees; spacing moves the courses
```
The user expects every change verified in the browser and the motion actually looked at (filmstrips/screenshots).

## What exists
- **Open world** (`src/world/layout.ts`, `fortLayout.ts`): the bazaar block, the fort road west of it (8 climbable
  houses, open maidan) and a red sandstone fort (x -128..-74): climbable outer curtain walls, a rampart walk
  unbroken over bastions and gatehouse, inner stairs, charbagh garden, arcaded hall; 5-guard garrison (gate pair,
  two rampart walks at y 14, courtyard). NPCs never walk off drops (`ai/body.ts`). Visual review:
  `node e2e/tools/tour.mjs <dir>`.
- **Movement** (`src/player`): body physics (`body.ts`), momentum arcs + lean (`motion.ts`), jog-cycle run 4.8 m/s,
  free-run 5.6 (Shift+Space), vaults/mounts, roof-edge leaps, landing roll, stride-matched animation speed.
- **Climbing**: ledges come from the architecture (`world/ledges.ts`: chhajja 3.3 m, sill 4.0, lintel 5.4, cornice;
  gaps at balconies; alley/outer walls unclimbable). `ledgeClimb.ts` = hand-over-hand with two-bone IK
  (`characters/ik.ts`), shimmy, climb down, mantle; `wallClimbing.ts` = catching ledges.
- **Combat** (`src/combat`, `player/combatMoves.ts`, `game/alarms.ts`): khanjar + talwar (Q), 3-hit chains, block,
  counter-kills, guard break, dodge, kill streaks, finishers; regular / agile / brute guards attacking one at a time with
  wind-ups; health; hit-stop, slow-mo, blood; shouts, civilians flee; chases can be escaped. Tuning in `combat/tuning.ts`.
- **Audio** (`src/audio`): footsteps by surface, climbing grips/effort, movement and combat sounds from the event bus
  (`core/events.ts`), bazaar → rooftop wind ambience, drums only in combat. CC0 credits in `public/assets/*/ATTRIBUTION.md`.

## Round 4 (2026-12-23 and 24): everything is in `v1-browser`
- **Speed**: high quality draws 1.25 pixels a point (4fa5314). `core/frameLoop.ts` draws ahead in Safari only (198df00); the installed Safari stayed slow
  with it, so it may go. If Safari ever matters again: its engine puts a `volatile bool` into every GLSL loop; with constant loops written out a fort frame took 20 ms
  instead of 139 in a trial.
- **Suites on 4fa5314**, three at a time, load near 20: play, story, parkour, audio, light, pause, hud, mission, flow whole, combat in WebKit; five with failures:
  - `camera` 9/11, real: a tree trunk (-130, -41) and a bough (-153, 11) hide him, since the city's trees stand elsewhere. Only crowns thin out.
  - `fort` 24/25, the check: at 1.5 m/s nine seconds do not reach the deep water, 19.5 m off. Give it 15.
  - `weapons` 31/33, the check: archers killed him before the map was looked at. Heal him first.
  - `arrival` ran past its 170 s, everything before that passed; `cameras` 28/30, last words at the desk and in the passage. Run both alone.

The user, Dec 24: "commit everything at the our v1 branch as well, it's fine, we can find bugs later". `main` is untouched.
- **ce4e619**, the new look alone, is the last version on which all 15 browser suites ran: 13 passed whole, parkour 30 of 31, cameras 24 of 25 (both below).
- **After it, merged in one go**: Agra of 1656 built in workers, faster loading, the combat rework, round towers and stair rails in the fort, the pigeon, sacks
  and the clerk's page as evidence, three new faces for the men of the crowd. On the merge: 1791 unit tests, build, play 25, story 29, mission 28 pass.

**Look at these first**
1. The kill of Mukund fails now and then: no prompt at his back, or E does nothing (7 of 43 play logs, Chrome and Firefox). **One cause found and fixed
   2026-12-26**: a guard beside who began his swing took the ring, and the blow, from Mukund (`meansMark`). Whether there is another is not known; perhaps a guard
   sees Arman. `probe/kill.mjs` logged distance, angle and prompt for each frame; the guards round him are missing in it.
2. A man can walk through the open gate alone and unchallenged (E7 in `docs/BUGS.md`): the new way in depends on this being closed.
3. Combat was only measured in a lab: hits, lunge, turns, bent knees and the perfect parry have not been seen in the game. A duel with good blocking lasts
   2.6 s (wanted: 3.5 to 6), three guards with perfect parries 6.8 s (wanted: 9 to 14). Guards have 130 health, a counter out of an early block wounds.
4. Not seen in the game: the new faces, townsfolk who crouch, the pigeon close up, tower feet, stair rails (a run vaults them and he drops), the last shots
   of the ending. Firefox has not run this version.
5. `cameras`: shot 1 of Mukund's last words at the outer gate and the cells failed by the picker's rough estimate alone; the check now measures exactly.
   `parkour`: "free-run down off a blank wall hops down" fails at a load of 50 and passes otherwise.
6. Looks: large bright leaves, bare terraces, a level bazaar, turban tails like horns, blood hardly seen, skin red in the sun, a white blot in the marble yard.

First visit until the prologue, before the city came in: 12 s at 20 Mbit/s and 33 s at 5 (23 and more than 47 before), second visit 4.9 s. This holds for a build
(`npm run build`), not for `npm run dev`. Graphics memory 497 MB, goal 400.

**Left out, on branches**: `agent/bugs-faces` d5682b8 (kerbs that stop his feet; a run along the palace channel gets stuck), `agent/browser` 94fd1c8 and 2bc84ac
(a lost picture comes back, sound and keys in Safari, the sun's shadow kept once: 64 MB less), and in the history of `agent/map` bc25216 (depth in dark
openings, smaller leaves, birds; undone by ece211b).

Later the old bazaar is rebuilt with crooked lanes and courtyards (`docs/MAP_PLAN.md`, decided by the user).
Goals for a first visit: title in 2 s, play in 15 s; 5 s on the second; 30 MB in all; 400 MB of graphics memory. A fight: at most 5 % late frames at 80 %
of the size or more. The user, Dec 24: "use clever tricks to keep the game a browser game, so that it works perfectly on the browser".
Waiting for the user: the fort's ditch, low outer wall and river gate; whether Chrome test build 1234 is put back (an install removed it; tests run on 1228).

Worktrees: `/Users/shreyanshpandey/khanjar-worktrees/<name>`, one per branch (`integration` is `agent/look`). Shared tools:
`/private/tmp/claude-501/s/328198929104/scratchpad/bin` (`slot`, `quiet`, `suites`, `whoalone`); that folder does not outlive a restart.

Testing: a load above about 20 makes checks fail falsely; two browsers at a time; no test may hold more than about 500 MB (one with 4.6 GB made the
machine swap). Time every check on the game's clock and press keys in the page, to the frame (`e2e/onTheFrame.mjs`). A green suite is not enough for a
scene: look at every shot (an invisible clerk passed them all). Searching the built world in Node finds what play does not: faces in one plane
(`coplanar.test.ts`), things across doorways, floors with nothing under them, posts whose guards cannot get away. Measure speed with the screen's rhythm
on, games in turn, and loading with shaders new to the machine (`e2e/tools/coldShaders.js`). Mashing beats three guards in 2 to 4 fights of 100.
`git stash` is shared by all worktrees: avoid it. `lineOfSight` ignores boxes the eye is inside: never stage a guard inside a house.

## Done (2026-12-06) — mission 1 in the fort
Plan: `docs/FORT_MISSION.md`. Committed: 6869360 (fort rebuild, archers, knives, mini-map, climbing pose + free-run
down), 29db4b8 (fort polish), e84299e (fort mission), 13de2e4 (playtest round 1 fixes), 85d36b6 (playtest round 2
fixes: camera re-seat/doorways, archer telegraph, opportunity toasts, reframed scenes, dressed interiors).
All green: unit 422; e2e play 23, parkour 28, combat 21, audio 24, story 22, fort 21, weapons 33, mission 26.
Running: Sonnet playtest round 3 (verification of round-2 items + full play-through) → scratchpad/playtest3/REPORT.md.
Known polish: one-frame door-leaf occlusion at doorways (leaf has no collider); awnings are camera occluders but not
faded; wall-climb silhouette small/dark against brick; window light is a glow panel; no arrowhead glint.
If cut off: `git status`, run every suite separately on a quiet machine, review per owner, commit.

## Status (2026-11-30)
Fort + open-world expansion committed and pushed; no agents running. Open items live in `docs/BUGS.md` (A18 drop-to-hang, B11 guards on roofs).
Perf tools: `node e2e/tools/perf.mjs street|fight|roof`, `node e2e/tools/soak.mjs`.

## Known gaps / next
- No strafe, sidestep or kick clips (dodge = roll, guard break uses a punch); player hit flinch is subtle.
- Guards can't follow onto roofs; no NPC footsteps; footsteps are distance-based, not foot-contact.
- Climbing: no corner wrap, no climb-leap, no drop-to-hang from roof edges (BUGS A18).
- Story: scenes in `src/story/scripts/*`; next mission (Ghazanfar) not built.
- Fort: hall roof and bastion tops are set dressing (not reachable by climbing); the garrison only guards — no
  fort mission yet (Ghazanfar's mission could be set there).
- Merge / deploy and renaming the local folder need the user's go-ahead.
