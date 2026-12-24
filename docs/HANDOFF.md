# Handoff — Khanjar (browser stealth-action game)

Repo `/Users/shreyanshpandey/assassins-creed-india` (GitHub `shreyansh232/khanjar`), branch **`v1-browser`**
(pushed to origin, not merged; `main` holds the old Godot prototype). `attempt/other-ai` = a rejected attempt, reference only.
Read `README.md` (controls), `DESIGN.md`, `AGENTS.md`. Original IP only — genre mechanics, no Assassin's Creed names/look.

## Run / verify
```sh
npm install && npm run dev
npm run typecheck && npm test          # 655 unit tests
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

## Round 4 (2026-12-23 and 24): update one is in, the new look and the city follow
**In `v1-browser` since 04:00, Dec 24**: camera, movement and combat, story, first level and sound, a pause that stops the world, and the bugs D16 to
D27 and E1 (`docs/BUGS.md`). It has the old bodies and the old map. 655 unit tests pass, and 12 of 13 browser suites on the same game code. `cameras`
passes 22 of 25: in the last words Rai Mukund's turban hides his mouth when he is struck from above at the desk, and Arman's face is partly
hidden by the chest and the fountain. The story agent is on it. Nothing of this round is pushed; push, merge to `main` and deploy need the user's word.

Agents work in worktrees under `/Users/shreyanshpandey/khanjar-worktrees/<name>`; `integration` (new look) and `integration-index` (update) are the lead's.
Shared tools and briefs: `/private/tmp/claude-501/s/328198929104/scratchpad` (`bin/slot`, `bin/quiet`, `bin/suites`, `bin/whoalone`, `briefs/`).

| Branch | State at 04:00, Dec 24 |
|---|---|
| `agent/joined` 3072082 | New people with the new movement, the camera that knows trees, heads held level. Round one done |
| `agent/visuals` b40432d | New look. Street holds 60 frames at 88 % of the pixels, fights only at 65 to 76 %. Script per frame being cut |
| `agent/map` 29f1b64 | Agra 1656, 64 people. The bazaar street was slow from script: 2,811 objects visited each frame, now 398; not measured yet |
| `agent/browser` | Loading, size, cache, Safari and Firefox. Cold start of the new look: title after 16 s, prologue after 22 s, 37 MB, about 770 MB of graphics memory |
| `agent/story-desk` | The three shots above, then every scene with the new faces |
| `agent/bugs` | Playing the update from start to end (D8) |

Goals: at most 5 % late frames with the screen's rhythm on, at 80 % of the pixels or more; title in 2 s, play in 8 s on 20 Mbit/s; 30 MB in all; 400 MB
of graphics memory. The user, Dec 24: "use clever tricks to keep the game a browser game, so that it works perfectly on the browser".
Next: visuals and map into the new look, all suites, then `v1-browser`. When agent/joined meets this branch, keep its line in `characters/character.ts`
and the map's `world/plants.ts`. Then the old bazaar is rebuilt with crooked lanes and courtyards (`docs/MAP_PLAN.md` on `agent/map`, decided by the user).
Waiting for the user: the three bigger ideas from `docs/INSPIRATION.md`, and the fort's ditch, low outer wall and river gate.

Testing: a load above about 20 makes checks fail falsely. Two suites at a time (`JOBS=2 bin/quiet bin/suites <worktree> <out> <suites>`). Time every check on the
game's clock and press keys in the page (`e2e/onTheFrame.mjs`). Measure speed with the screen's rhythm on, games in turn. `git stash` is shared by
all worktrees: avoid it. `lineOfSight` ignores boxes the eye is inside: never stage a guard inside a house.
Vite 8.4 and Vitest 5.1 are installed and tested; `package.json` still says 6 and 2 until `agent/browser` is merged.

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
