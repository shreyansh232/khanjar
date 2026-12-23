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

The weekly usage limit stopped all five at 22:32 (it said: resets Dec 25, 00:30). Their unfinished work is saved as `wip: snapshot` commits on each
branch, and they were resumed at 22:36. If they stop again, look for newer uncommitted work in each worktree first.

| Branch | Owns | State at 22:36 |
|---|---|---|
| `agent/story` | sound, story, first level | Sound merged (no more crowd screams, layered blows). Scene cameras, score, drone: wip 021e6f1, 4 type errors |
| `agent/mechanics` | movement, combat, falls, camera | Collision index merged. Camera 8b03acc **held back**: Arman hidden for 10 frames in the fight at the hall plinth (camera suite 6/7). wip 0c53be1 has 9 type errors. Then movement, combat, earned kill streak, corner-wrap drop |
| `agent/bugs` | guards, HUD, pause, markers | Pathfinding (b25fb3d, 92182cd, b74361c) **held back**: wall archers stopped shooting (weapons suite). Fix in wip bf4ef1d with corpses, porters, prisoners |
| `agent/visuals` | rendering, materials, people, weapons | Renderer 7549c50, materials wip 04f96bf. New Arman, cloth, brighter street: wip f6b7325 |
| `agent/map` | Agra 1656 (`docs/AGRA_1656.md`, `docs/MAP_PLAN.md`) | River, far bank, edges, mohalla done; mosque, square, mansion, ghat wip 5fd470d; Nakhas, marble yard wip 015e77a. Merges last; contains visuals' commits |

Merge order: camera, pathfinding once weapons and fort pass, story, visuals, map; then all suites and a play-through.
Waiting for the user: the three "bigger ideas" from `docs/INSPIRATION.md` (guard hearing, joining the crowd, the Ghazanfar mission) and the map's
slice 4 choices (ditch and river gate for the fort, breaking up the bazaar grid).
Known test races on a busy machine, not game bugs: fort "outer curtain wall climbs" (he stands on top for 1.2 s and the poll misses it), play
"X strikes" (one sample; not proven). A real one: parkour "corner wraps round" fails about half the time because he leaves the wall afterwards.
Run browser jobs three at a time and unit tests with `--maxWorkers=3`. `git stash` is shared by all worktrees: avoid it.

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
