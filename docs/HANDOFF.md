# Handoff — Khanjar (browser stealth-action game)

Repo `/Users/shreyanshpandey/assassins-creed-india` (GitHub `shreyansh232/khanjar`), branch **`v1-browser`**
(pushed to origin, not merged; `main` holds the old Godot prototype). `attempt/other-ai` = a rejected attempt, reference only.
Read `README.md` (controls), `DESIGN.md`, `AGENTS.md`. Original IP only — genre mechanics, no Assassin's Creed names/look.

## Run / verify
```sh
npm install && npm run dev
npm run typecheck && npm test          # 1794 unit tests
npm run test:e2e                       # 15 suites in headless Chrome on the Mac's graphics card, about 25 minutes one after the other
node e2e/tools/filmstrip.mjs <scenario> # side-camera slow-mo contact sheet → e2e/shots/film-<scenario>.png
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
The user plays in **Safari** on a MacBook Air, full window (2205x1260 at 1.5 pixels a point), and wants 60 fps. Their first try was "not playable".
- **Speed, 198df00 and 4fa5314**: Safari starts no frame before the graphics card is done with the last, so the card stood idle during the game's own work,
  lowered its clock and fell to 338 MHz: 45 fps, then 19. `core/frameLoop.ts` now draws ahead there; high quality draws 1.25 pixels a point. In Playwright's
  WebKit: 60 fps at seven places and for two minutes on end, a build included. Not yet confirmed in the real Safari.
- Judge drawing by chip time x clock / 1470 MHz, not by fps: about 8 ms a frame at the start, 11 in the heaviest places. `BROWSER_ENGINE=webkit node e2e/play.e2e.mjs`.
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
1. The kill of Mukund fails now and then: no prompt at his back, or E does nothing (7 of 43 play logs, Chrome and Firefox). Cause unknown; perhaps a guard
   sees Arman. `probe/kill.mjs` logged distance, angle and prompt for each frame; the guards round him are missing in it.
2. Nobody has tried how the drawing ahead feels in Safari: it puts one more frame between key and picture.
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

Next the old bazaar is rebuilt with crooked lanes and courtyards (`docs/MAP_PLAN.md`, decided by the user).
Goals for a first visit: title in 2 s, play in 15 s; 5 s on the second; 30 MB in all; 400 MB of graphics memory. A fight: at most 5 % late frames at 80 %
of the size or more. The user, Dec 24: "use clever tricks to keep the game a browser game, so that it works perfectly on the browser".
Waiting for the user: how it plays; the three bigger ideas from `docs/INSPIRATION.md`; the fort's ditch, low outer wall and river gate; whether
Chrome test build 1234 is put back (an install removed it; tests run on 1228); a look at the game in the real Safari.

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
