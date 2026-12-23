# Handoff — Khanjar (browser stealth-action game)

Repo `/Users/shreyanshpandey/assassins-creed-india` (GitHub `shreyansh232/khanjar`), branch **`v1-browser`**
(pushed to origin, not merged; `main` holds the old Godot prototype). `attempt/other-ai` = a rejected attempt, reference only.
Read `README.md` (controls), `DESIGN.md`, `AGENTS.md`. Original IP only — genre mechanics, no Assassin's Creed names/look.

## Run / verify
```sh
npm install && npm run dev
npm run typecheck && npm test          # 265 unit tests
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

## In flight (2026-12-23) — round 4: realism, mechanics, story and sound, bugs, map
Five agents work in git worktrees under `/Users/shreyanshpandey/khanjar-worktrees/<name>` on `agent/<name>`; the lead reviews and merges into
`v1-browser`. Nothing from this round is pushed. `integration` and `integration-index` there are the lead's own test copies.

The login expired at 23:47 and stopped all five; unfinished work was saved as `wip: snapshot` commits (bugs dae8b0f, mechanics daae2a4, story 1522403,
map 1e9aed3). Mechanics and bugs were resumed; visuals, story and map were replaced by new agents, each given its predecessor's own summary.
Shared tools, briefs and those summaries: `/private/tmp/claude-501/s/328198929104/scratchpad` (`bin/slot`, `bin/quiet`, `briefs/`, `handover/`).

| Branch | Owns | State at 01:45, Dec 24 |
|---|---|---|
| `agent/story` | sound, story, first level | Round one done at 9ad8296, in the combined build |
| `agent/mechanics` | movement, combat, falls, camera | Round one done at 4ba79b8, in the combined build. Now joining its motion with visuals' new bodies on `agent/joined` (from caeab8e + 9e2457a; seven files conflict) |
| `agent/bugs` | guards, HUD, pause, markers | D18 (guard frozen at a crack by the gate tower) fixed, in the combined build. Next: D8, D14, then a hunt through the merged game |
| `agent/visuals` | rendering, materials, people, weapons | Looks approved for round one (9e2457a). Frame cost being cut: near people and the render passes |
| `agent/map` | Agra 1656 (`docs/AGRA_1656.md`, `docs/MAP_PLAN.md`) | All districts built. Frame cost being cut: houses, land, trees, number of people (7ea64d2, not measured). Merges last |

**Combined build**: the `integration` worktree, detached, on top of v1-browser 3df05c9: camera, D18, movement and combat, first level. 616 unit
tests pass. All 13 browser suites are the condition for moving `v1-browser` to it (a fast-forward); their logs go to `merge15/` in the scratchpad.
The camera and D18 alone (ae72d03) passed nine of twelve suites; climb time, late dodge and running footsteps failed one check each under load. Those
three were timed across round trips to the browser; they are now timed in the page or against the game time that passed, which the combined run has yet to prove.

Merge order: combined build, `agent/joined` with visuals, map, then the bazaar; then all suites and a play-through.
Frame time is the open risk: target p95 under 16.7 ms on high. Measured beside other jobs, visuals had 48 ms p95 in the street and the map 20 to 48 ms.
Waiting for the user: the three "bigger ideas" from `docs/INSPIRATION.md` (guard hearing, joining the crowd, the Ghazanfar mission) and the map's
ditch and river gate for the fort. Decided on Dec 24: the old bazaar is rebuilt with crooked lanes and courtyards, after the current
branches are merged; the map agent writes the plan first (`docs/MAP_PLAN.md`), because missions, patrols and tests use today's streets.
Test runs beside other browsers fail falsely (load above about 20). The lead's `quiet` helper reserves all browser slots for merge checks.
`lineOfSight` ignores boxes the eye is inside: never stage a guard inside a house. Run browser jobs three at a time and unit tests with `--maxWorkers=3`. `git stash` is shared by all worktrees: avoid it.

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
