# Handoff — Khanjar (browser stealth-action game)

Repo `/Users/shreyanshpandey/assassins-creed-india` (GitHub `shreyansh232/khanjar`), branch **`v1-browser`**
(pushed to origin, not merged; `main` holds the old Godot prototype). `attempt/other-ai` = a rejected attempt, reference only.
Read `README.md` (controls), `DESIGN.md`, `AGENTS.md`. Original IP only — genre mechanics, no Assassin's Creed names/look.

## Run / verify
```sh
npm install && npm run dev
npm run typecheck && npm test          # 664 unit tests
npm run test:e2e                       # play 23 · parkour 20 · combat 21 · audio 24 · story 21 · fort 12 (headless Chrome, Mac GPU)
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

## Round 4 (2026-12-23 and 24): updates one and two are in, the new look and the city follow
**In `v1-browser` since 05:41, Dec 24 (cf1f772)**: update one (camera, movement and combat, story, first level and sound, a pause that stops the world,
bugs D16 to D27 and E1) and update two (title page at once and Begin remembered, the hint for skipping scenes, turbans off the eyes, Mukund's
refuges, the freed prisoners' way out, E2 to E4 and E8 to E11). Old bodies, old map. 664 unit tests and 13 of 14 browser suites pass; `cameras` was
22 of 25 before and has not run since: a face is partly hidden in three shots of Mukund's scenes, cured in the new look. Nothing of this round is
pushed; push, merge to `main` and deploy need the user's word.

Agents work in worktrees under `/Users/shreyanshpandey/khanjar-worktrees/<name>`; `integration` (new look, branch `agent/look`) is the lead's.
Shared tools and briefs: `/private/tmp/claude-501/s/328198929104/scratchpad` (`bin/slot`, `bin/quiet`, `bin/suites`, `bin/whoalone`, `briefs/`).

| Branch | State at 06:40, Dec 24 |
|---|---|
| `agent/look` 18cf915 | The next update: new bodies, clothes and light; short taps (E14, E15); lens read in a worker; lowering with weight on something; no freeze after Begin. 829 unit tests; parkour 31, mission 26, camera 11 pass |
| `agent/visuals` ccad855 | Whole skirts, lying cloth, brass lamps, falling water: seen in pictures, approved. Still to do: the fort fight's speed, then its tip is merged |
| `agent/story-checks` 8d04d71 | cda907f: scene cameras for the new heads, people cast by description. Merge after visuals, once `cameras` and `story` pass. b994d8c (sacks, the clerk's page) and the pigeon come a round later |
| `agent/browser` 932b984 | Merged. Open: 1.2 s at the first look into the ward (graphics card), first visit 32 s until play (goal 15), a change of quality builds everything anew, Safari and Firefox |
| `agent/map` 2444d39 | Agra 1656. Merge last, after visuals and story: keep its `watch` line in `mission.ts` with story's `CLERK`; `lean.test.ts` needs a new import. Open: city cut in workers (6 s otherwise), fuller open grounds |
| `agent/bugs`, `agent/bugs-map` | Surfaces lying in one plane (they flicker in squares), townspeople stranded on the new map |
| `agent/mechanics-daftar` 4c454b5 | Merged. Ten fights on film, then the user's oldest complaint: combat feels "off" (dropped early presses are one cause) |

The new look goes to `v1-browser` when every suite passes on one tip and the fort fight has at most 5 % late frames at 80 % of the pixels or more.
Goals for a first visit (shaders new to the machine, 20 Mbit/s): title in 2 s, play in 15 s; 5 s on the second; 30 MB in all; 400 MB of graphics
memory. The user, Dec 24: "use clever tricks to keep the game a browser game, so that it works perfectly on the browser".
After the city the old bazaar is rebuilt with crooked lanes and courtyards (`docs/MAP_PLAN.md` on `agent/map`, decided by the user).
Waiting for the user: the three bigger ideas from `docs/INSPIRATION.md`; the fort's ditch, low outer wall and river gate; whether Chrome test build
1234 is put back (an install removed it; tests run on 1228).

Testing: a load above about 20 makes checks fail falsely; two browsers at a time. Time every check on the game's clock and press keys in the page, to the
frame (`e2e/onTheFrame.mjs`). Measure speed with the screen's rhythm on, games in turn, and loading with shaders new to the machine
(`e2e/tools/coldShaders.js`). Mashing beats three guards in 2 to 4 fights of 100. `git stash` is shared by all worktrees: avoid it.
`lineOfSight` ignores boxes the eye is inside: never stage a guard inside a house.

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
