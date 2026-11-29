# Session handoff — Khanjar (browser stealth game)

Date: 2026-11-29. Repo: `/Users/shreyanshpandey/assassins-creed-india` (GitHub: `shreyansh232/khanjar`).
Branch: **`v1-browser`** (not pushed, not merged to `main`; `main` still holds the old Godot prototype).
Last commit: `885f7b3`. Read `README.md`, `DESIGN.md`, `AGENTS.md` first.

## What the game is
Original third-person stealth game in the browser (TypeScript + Vite + Three.js 0.170). Agra, 1656: Arman stalks
the marble contractor Rai Mukund through a bazaar block, strikes, escapes over rooftops to the safehouse.
**No Assassin's Creed IP** (names, lore, HUD, look) — the user wanted "like AC"; we copy genre *mechanics* only.

## Run / verify
```sh
npm install
npm run dev          # http://localhost:5173
npm run typecheck && npm test        # 108 unit tests (Vitest)
npm run test:e2e     # e2e/play.e2e.mjs (23 checks) + e2e/parkour.e2e.mjs (12 checks), screenshots → e2e/shots/
```
e2e runs headless Chrome-for-Testing from the Playwright cache on the Mac GPU (Metal, ~57 fps); `SOFTWARE_GL=1`
forces SwiftShader. Helpers: `e2e/browser.mjs` (server + browser), `e2e/harness.mjs` (game driving: `begin`,
`teleport` (always faces north: W=+Z, D=−X), `waitGame`, `until`, `holdUntil`, `freshStalk`, `setInvulnerable`).
Debug handles: `window.__khanjar = { player, mission, collision }`.
The user requires: **verify everything with Playwright + look at screenshots before saying "done"**.

## Code map
`src/core` contracts (`types.ts`), AABB collision, input (keyboard + mouse + gamepad via `gamepad.ts`) ·
`src/world` layout (`layout.ts` = single source of truth), visuals, **climb routes** (`climbRoutes.ts` +
`climbRouteMeshes.ts`) · `src/render` renderer/atmosphere · `src/characters` Quaternius CC0 humans, clip mapping
(`variants.ts`), stride measurement (`stride.ts`, `matchSpeed`) · `src/player` controller (`player.ts` — 305 lines,
needs a split), `climbState.ts` (hold-to-hold hops), `parkour.ts` (sensing), `actions.ts` (stab/vault/roll/leap
strike), `camera.ts` · `src/ai` crowd, guards, target · `src/game` mission, rules, `victims.ts` · `src/ui` HUD.
Rules from AGENTS.md: files < 300 lines (hard 400), small verified slices, clear names, no dead code.
(AGENTS.md mentions `ponytail` / `poteto-mode` / `push-ready` skills — not installed in this environment.)

## Done (committed)
- V1 loop: title → stalk → strike → escape → complete / caught → restart. Manuscript-style UI.
- Strike anyone (E / gamepad X); witnesses alert guards. Xbox/standard gamepad support.
- Parkour: climbing only on visible handhold routes (hand-over-hand hops, hang, mantle), free-run
  (Shift+Space: scramble up, auto-leap roof edges, vault/mount low props), ledge grab, jump-off, landing roll,
  drop attack (E above someone). Camera swings behind climbers.
- Animation speed matched to ground speed (foot sliding fix); gait from actual velocity.
- Animations repacked (`public/assets/characters/animations.glb`, 34 clips incl. hit/block/sword/roll/leap).

## IN FLIGHT when this session ended (check state before continuing)
Background agents belong to the old session and stop with it — their work may be partial.
1. **Combat system** (Opus agent, working directly in this tree, uncommitted). Brief: guards fight back
   (health, telegraphed attacks, max 2 attackers), player health/death → failed, combo attack, block + parry →
   counter-kill, dodge, soft lock-on, hit reactions, hit-stop/shake/sparks, civilians flee, alarm as a meter,
   chases can be escaped, event bus `src/core/events.ts` for audio. Plus bugs: guard 1 pins on a prop near
   (2.65, 0, 3.05); HUD shows Hunted + Blended together; civilians don't react. Should add `e2e/combat.e2e.mjs`.
   → Run `git status` / `git diff`; review, finish, test, commit.
2. **Story cutscenes** (Sonnet agent, git worktree `.claude/worktrees/agent-ad11cc2b450d99aab`, branch
   `worktree-agent-ad11cc2b450d99aab`, **based on old commit 25a201f**). Building `src/story/*`: skippable prologue
   (Agra 1656, father's murder after durbar staged as Rajput revenge, the Qasid circle, the name Rai Mukund),
   kill scene (dying words "Eight of us… the war will crown our order."), ending; `?nocutscenes` flag; e2e updates.
   → Inspect/commit there, then merge or cherry-pick onto `v1-browser` — expect conflicts in `src/game/mission.ts`,
   `src/main.ts`, `e2e/play.e2e.mjs`, `src/ui/hud.ts`. Remove the worktree afterwards (`git worktree remove`).
3. **Audio** (not started in code). Assets so far (all CC0): `public/assets/audio/bazaar.mp3` (Freesound 244107
   "Fez bazaar" by susipekka), `tanpura.mp3` (153262 "Tanpura 10" by sankalp), `dhol.mp3` (172446 "Dhol outside"
   by makbulchowdhury), credits in `public/assets/audio/ATTRIBUTION.md`. Kenney CC0 packs (RPG Audio, Impact Sounds, Interface Sounds) were
   downloaded to the old session scratchpad — re-download from kenney.nl (the page JS calls
   `https://kenney.nl/download-link/<hex of "assets/<slug>">` for a signed zip URL; needs a browser User-Agent).
   Plan: `src/audio/*` with Web Audio, unlocked on Begin: bazaar ambience loop, tanpura bed while stalking, dhol
   when hunted, footsteps (concrete / wood on planks) from player gait, cloth on climb hops, knife swing/slice,
   body fall, alert bell (impactBell_heavy), UI clicks; subscribe to the combat event bus. Add
   `public/assets/audio/ATTRIBUTION.md`. Write e2e checks (AudioContext running after Begin, no errors).

## Open issues (from Haiku + Sonnet playtests; not yet fixed unless combat covers them)
- Guards: detection at ~13 m feels generous; suspicious guards freeze in place; chases can't be escaped (combat).
- Roof parapets, chhatris, charpais, balconies have no colliders (walk-through); player clips stall counters.
- No landing animation for standing drops (roll only when moving fast); first 0.25 s of a fall plays walk.
- Climbing: no sideways shimmy between routes; hang pose head can hide against the wall.
- Running animation still reported as "funny" by the user — Sprint_Loop at ~1.5× scale; consider Jog for run
  and Sprint for free-run, and lean into turns.
- `npm install` reports 6 vulnerabilities (vite 6.0.7 dev server) — bump vite/vitest.

## Not done / needs the user
- Push `v1-browser`, open PR / merge into `main`, deploy (Vercel/itch) for a shareable link — ask first.
- Local folder is still `assassins-creed-india`; rename with `mv ~/assassins-creed-india ~/khanjar` when no session
  is running in it.
