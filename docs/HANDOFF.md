# Handoff — Khanjar (browser stealth-action game)

Repo `/Users/shreyanshpandey/assassins-creed-india` (GitHub `shreyansh232/khanjar`), branch **`v1-browser`**
(not pushed, not merged; `main` holds the old Godot prototype). `attempt/other-ai` = a rejected attempt, reference only.
Read `README.md` (controls), `DESIGN.md`, `AGENTS.md`. Original IP only — genre mechanics, no Assassin's Creed names/look.

## Run / verify
```sh
npm install && npm run dev
npm run typecheck && npm test          # 159 unit tests
npm run test:e2e                       # play 23 · parkour 12 · combat 17 · audio 21 checks (headless Chrome on the Mac GPU)
node e2e/tools/filmstrip.mjs <scenario> # side-camera slow-mo contact sheet → e2e/shots/film-<scenario>.png
```
The user expects every change verified in the browser and the motion actually looked at (filmstrips/screenshots).

## What exists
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

## In flight (2026-11-30) — uncommitted work in the tree; check `git status` first
- **Bug list:** `docs/BUGS.md` (A = climbing, B = combat/AI/audio/perf), consolidated from three playtests.
- **Story + cutscenes** (Opus agent): `src/story/*`, hooks in `game/mission.ts`, `main.ts`, `ui/screens.ts`, `DESIGN.md`,
  `e2e/story.e2e.mjs`. Prologue, target intro, kill scene, ending; `?nocutscenes` flag.
- **Climbing fixer** (Sonnet): section A — `src/player/*`, `src/world/*`, `characters/{ik,character}.ts`, parkour e2e.
- **Combat fixer** (Sonnet): section B — `src/combat/*`, `src/ai/*`, `src/audio/*`, `core/collision.ts`, `ui/hud.ts`.
If the session ended mid-way: run all checks, review each area's diff, finish the open boxes in `docs/BUGS.md`, commit.

## Known gaps / next
- No strafe, sidestep or kick clips (dodge = roll, guard break uses a punch); player hit flinch is subtle.
- Guards can't follow onto roofs; no NPC footsteps; footsteps are distance-based, not foot-contact.
- Climbing: no corner wrap, no climb-leap; mantle uses the climb-up clip without IK.
- Story cutscenes not built (the other AI's attempt is on `attempt/other-ai`, `src/story`).
- Push / merge / deploy and renaming the local folder need the user's go-ahead.
