# The Fort — mission 1 design and build plan

Owner of this doc: the lead (orchestrator). Implementers read it; they change it only to record what they built.
Original IP only (see DESIGN.md): the *mechanics* follow big-fortress infiltration missions from the genre —
a sealed, heavily guarded compound with many ways in, optional opportunities that open better kills, a target in
an interior room, then an escape — but every name, place, look and UI element is our own.

## Story fit — "The Saltpetre Ledger"

Rai Mukund (the Iron Hand's purse) has come to the fort's **daftar** (record office) to settle the saltpetre
accounts with the qiladar's munshi. His ledger — with Arman's father's seal on every page — is in the daftar's
chest. Dayaram (prologue) tells Arman: *Mukund is inside the qila today; the gates are shut to anyone without a
pass.* So mission 1 now plays in the fort; the bazaar is the hub you start in and flee back to.

Flow: title → prologue (ends on the bazaar roof, the fort on the western skyline) → reach the fort → get in →
find Mukund → strike → *last words* → (optional) take the ledger → get out of the fort → safehouse roof →
*the ledger* scene → complete. Death is the only fail state.

## Mission mechanics

- **Restricted area.** Inside the fort walls (and on them) the player is trespassing: guards who see him there
  become suspicious much faster (tunable multiplier, e.g. ×2) and blending only works in the outer ward near
  the gate crowd. HUD shows a "Restricted" tag while inside (our own styling).
- **Ways in** (all must work): (1) the main gate, past the sentries, ideally blended in with a group of
  porters/servants walking in and out; (2) climbing the outer curtain walls under the archers' eyes;
  (3) the **postern** — a small locked door in the north-west wall (needs the key, opportunity O1);
  (4) a **drain culvert** under the south wall (crouch-height tunnel into the stable yard).
- **Opportunities** (optional, shown as markers once discovered nearby):
  - **O1 The havildar's key.** The havildar walking the north rampart carries the postern key. Take it (kill
    him, or walk up behind him unseen and press E to lift it). Opens the postern — a quiet way in *and out*.
  - **O2 The cells.** Prisoners in the guardroom cells by the gate. Unlock the cell door (E) and they break
    out, drawing the outer-ward guards to the gate for ~40 s.
  - **O3 The daftar's back door.** The munshi's side door is barred from inside; reach it over the palace
    roof and through the jali skylight to drop into the record room behind Mukund.
- **Target.** Mukund paces between the daftar's desk, the palace courtyard fountain and the arcade, with the
  munshi and two bodyguards (one brute). He flees toward the inner gate if he sees a fight.
- **Ledger (optional).** The chest in the daftar: E to take it. Taking it changes the ending scene slightly
  (Arman reads it himself) and is tracked on the complete screen.
- **Escape.** After the kill the fort goes on alert (all guards hunt, archers fire). Get out of the fort by any
  way (gate, wall, postern, culvert), break line of sight, reach the safehouse roof.
- **Garrison** (~14–18): gate sentries, rampart archers on towers/gatehouse/palace roof, wall-walk patrols,
  outer-ward patrols, inner-gate guards, the palace bodyguards, the havildar.

## Fort plan (implementer: fort architect)

Extend the fort west as needed (world bounds may move to x ≈ -170); keep the east gate, road and maidan.
Every building is climbable to its roof using real architectural holds (ledge system), roofs link into a
rooftop route, and everything has AABB colliders that match the visuals.

- **Outer ward** (gate side): gatehouse with a guardroom and **cells** (O2) against the inner face; **barracks**
  (two storeys, rooms with charpais, weapon racks, a roof walk joining the rampart) along the south wall;
  **stable yard** with stalls, hay, carts, a well, troughs — and the **culvert** exit; **magazine/armoury**
  (barud-khana) with powder kegs and a **throwing-knife cache**; the existing hall + charbagh reworked to sit in
  the outer ward; tents and cook-fires; crates/carts as cover; porters walking in and out of the gate.
- **Inner palace** (west): its own wall and guarded inner gate; the **qiladar's palace** around a courtyard
  with a fountain, arcaded galleries, jharokha balconies, a two-storey wing with the **daftar** (record room:
  desk, bolsters, carpets, scroll shelves, the ledger chest), corridors and side rooms, a roof with chhatris
  and a **jali skylight** over the daftar (O3).
- **Details everywhere**: torches/oil lamps (glow), flags and banners, cannon on bastions, braziers,
  drain spouts, loopholes, doors and shutters, wooden balconies and awnings, ladders, stairs, varied stone
  (red sandstone, buff, white marble inlay), wear and grime, ground variation (paving, earth, gravel).
- **Rooms**: real interiors — walls with door openings (≥ 1.4 m wide, ≥ 2.4 m high), ceilings/roofs, furniture,
  light. The camera must work inside (no clipping into walls, readable framing).
- **Budget**: stay at 60 fps on this Mac (`node e2e/tools/perf.mjs 6 street|roof` plus a fort view you add);
  everything batched (draw calls roughly flat); triangles within ~+50% of today.

### Built (fort architect notes)

Layout: outer ward x -78..-124 (gate, guardroom + cells, magazine, barracks, stable yard, tents, well, hall + charbagh),
palace x -128..-164 behind its own wall and guarded inner gate (x -126). World bounds now reach x -178.
Everything is one list of box pieces (`src/world/fortKit.ts`, assembled in `fortModel.ts`): the same list draws the
meshes and becomes the colliders. Buildings are data (`fortBlocks.ts`) turned into walls with real door openings,
partitions, floors and roofs (`fortBuild.ts`), dressed (`fortDress.ts`) and furnished (`fortWardRooms.ts`,
`fortPalaceRooms.ts`, `fortFurnish.ts`). Climbable faces: `fortClimbs.ts` -> `ledges.ts` (tag `<blockId>.<side>`).
Mission-controlled blockers (remove the collider with that tag to open): `fort-cell-door` (cells), `fort-postern`
(north wall), `fort-daftar-back` (the munshi's barred door). The daftar's skylight is an open hole in its roof
(kerb + jali screens, one open side). The culvert is 1.9 m high (player body is 1.75 m: a sluice tunnel, no crouch).
`FORT_PLAN` lives in `src/world/fortPlan.ts`; `FORT_PATROLS` (fortLayout.ts) still has its 5 entries for mission.ts.
Four warm point lights follow the nearest fort lamps to the camera (`fortLights.ts`).

### Contract the mission reads (export from `src/world/fortPlan.ts`)

```ts
export const FORT_PLAN: {
  restricted: BoxSpec[];                 // XZ areas (and their heights) that count as inside the fort
  gate: { x: number; z: number };        // main gate passage centre
  postern: { x: number; z: number; normal: Vec2 };       // locked door (O1)
  culvert: { from: Vec2; to: Vec2 };     // crawl tunnel ends
  cells: { door: Vec2; inside: Vec2[] }; // O2: door to unlock, prisoner spots
  daftar: { room: BoxSpec; desk: Vec2; chest: Vec3; backDoor: Vec2; skylight: Vec3 };
  targetRoute: Vec2[];                   // Mukund's loop (ground level, inside the palace)
  patrols: { points: Vec2[]; level: number; role: 'guard' | 'archer' | 'brute' | 'agile' | 'havildar' }[];
  archerPosts: { x: number; z: number; level: number; facing: number }[];
  knifeCaches: Vec3[];                   // throwing-knife pickups
  porterRoute: Vec2[];                   // gate crowd in/out of the outer ward
  safeExits: Vec2[];                     // points just outside the walls, for escape checks
};
```

## Systems (implementer: systems)

- **Archers** — guard archetype `archer` with a procedural bow and quiver. When hunting and the player is
  visible 6–40 m away: stop, face, draw (≈1 s telegraph: draw pose, glint, sound), loose an arrow — a real
  projectile (≈35 m/s, gravity) aimed with lead; it hits the player for damage, sticks in walls/ground and
  fades. Rolling/sprinting sideways or breaking line of sight dodges. Up close they fight weakly. They stay on
  their posts (walls, towers, roofs).
- **Throwing knives** — the player carries a few (start 3, max 5; HUD count). Throw key (T; gamepad RB).
  Soft-lock: nearest victim within ~25° of the camera and ~25 m with line of sight, else straight ahead. An
  unaware guard or archer dies in one throw; an alerted one is badly hurt/staggered. Knives fly (visible),
  stick, and can be picked back up from bodies; caches refill. Events on the bus for audio.
- **Mini-map** — top-right, round, our own parchment/ink look matching the HUD. Top-down footprints of
  buildings/walls from the layout (bazaar, road, fort, rooms), player arrow, guards as dots (calm / suspicious
  / hunting colours; archers marked differently), target and objective markers (API for the mission to set
  markers), rotates with the camera. Readable at a glance; does not hurt the frame rate.

### Systems — built (by the systems implementer)

- **Archers**: `archer` archetype (`combat/tuning.ts` ARCHETYPES + RANGED; look in `characters/variants.ts`). Cycle in
  `ai/bowman.ts` (pure; `Volley` caps simultaneous drawers at 2), aim + back-off in `ai/archery.ts`, bow / quiver / draw
  pose (limb IK) in `ai/archerGear.ts`, props in `characters/rangedProps.ts`. Arrows are real projectiles
  (`combat/projectiles.ts`, ballistics in `combat/ballistics.ts`: 35 m/s, g 9.8, 70 % lead, 0.012 rad scatter, 16 dmg).
  Posts and caches are mission-side data in `game/outposts.ts` (gate towers + gatehouse roof, two caches in the outer
  ward); the two rampart patrols are archers (`game/mission.ts` FORT_ROSTER). Re-check `game/outposts.test.ts` after the
  fort is rebuilt: it asserts posts stand on solid ground at their level and caches are clear of walls.
- **Knives**: `combat/ranged.ts` (soft-lock via `combat/throwing.ts`, flight, kills, pickups in `combat/pickups.ts`).
  T / RB, 3 start, 5 max, HUD pips; caches restock after 60 s. Roll away from arrows is V (D-pad down): Space is the
  player's jump outside a fight.
- **Mini-map**: `ui/minimap.ts` (+ `minimapBase.ts`, `minimapMath.ts`); `mission.minimap.setMarkers([{x, z, kind}])`
  with kinds `target | safehouse | objective | cache`. Footprints come from every collider at least 1.8 m tall.
- Events: `arrowDraw`, `arrowLoose`, `arrowHit`, `throw`, `knifeHit`, `knifePickup`. Sounds are synthesised
  (`audio/synth.ts`). Tests: `e2e/weapons.e2e.mjs`.

### Mission — built (by the systems implementer)

- Garrison: `game/garrison.ts` (4 street guards + `FORT_PLAN.patrols` by role + 3 archer posts, 19 in all); the havildar
  holds the key. Target: `ai/target.ts` takes `FORT_PLAN.targetRoute`, flees to the inner gate; the munshi stands at
  the desk (civilian). Porters on `porterRoute`: `ai/porters.ts`.
- Restricted ground (`game/fortRules.ts`): detection x2 (`RESTRICTED_RATE`), HUD tag, blending only among porters.
- E-interactions (`game/interactions.ts`, `game/opportunities.ts`): O1 key (alive: from behind and unnoticed; dead:
  from the body) then the postern; O2 cells -> prisoners run for the gate (`game/prisoners.ts`), outer-ward guards
  drawn to it 40 s (`Guard.lure`); O3 daftar back door from inside; the ledger. Doors swing (`game/doors.ts`; the
  fort kit leaves `OPENABLE_DOORS` out of its batch). `CollisionWorld.remove(tag)` / `restore`.
- Kill rouses everyone (`rouseFort`); the complete screen lists optional objectives; the ending varies with the ledger.
- Story: the prologue ends on the qila from a bazaar roof; Space rolls under archer fire (`Player.reserveSpace`).
- Tests: `e2e/mission.e2e.mjs`; units in `game/*.test.ts`, `ai/porters.test.ts`, `core/collision.test.ts`.

## Climbing (implementer: climbing)

The climber looks like a stiff standing man sliding up the wall: `hang` plays `Idle_Loop`, only one arm is
IK'd to the ledge, legs dangle straight, feet never touch the wall. Target feel: both hands on the hold, body
close to and leaning into the wall, knees bent with feet planted on the stones, reaches that pull with the arms
and push with the legs, alternate hand-over-hand shimmy with side-stepping feet, a weighty mantle. Get proper
clips if a CC0 source has them (Quaternius UAL packs — check), otherwise a procedural pose layer (spine,
hips, knees, ankles) plus four-limb IK. Film every move (`e2e/tools/filmstrip.mjs` chain, catch, hang,
sunshade, balcony, mantle, shimmy — side *and* back views) and look at the frames until it reads right.

## Parkour (same implementer as climbing) — the user's bar: feel like the genre's best (its 2014 Paris entry)

Research how that game's free-run works *mechanically* (talks, interviews, wikis, gameplay breakdowns) and
write the findings to `docs/PARKOUR_RESEARCH.md` first: the split into **free-run up** and **free-run down**
(hold run + jump to flow upward over anything — fast climbing, vaults, wall-runs up; hold run + a down key to
flow downward — controlled descent, hop down ledges, drop-and-catch, swing down from beams), contextual
moves picked from the geometry ahead, momentum preservation, how it climbs fast without "button per hold",
corner wraps, side/back ejects, leaps between roofs and to hanging holds, window/obstacle dives, landing
rolls, and how input direction and camera steer it. Then implement the core of it on our geometry, with our
own animation/IK, and film every move until it reads right. Keep the existing controls working and
document the new ones in README.
