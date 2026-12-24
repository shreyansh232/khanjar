# Bug list — consolidated from playtests of build acea522 (2026-11-30)

Sources: Sonnet climbing playtest, Haiku combat playtest, Opus code/runtime bug hunt.
Evidence: session scratchpad `reports/{climb,combat,opus}/` (ephemeral). Status: [ ] open · [x] fixed.

## A. Climbing (owner: climbing fixer) — the user's top priority
- [x] A1 **Some facades can't reach the roof.** Rows are fixed (3.3 / 4.0 / 5.4 / h−0.12); faces ≥ 7.07 m have a
  lintel→cornice gap > maxReach 1.55 (b02 lane face: 1.98 m) — climb silently stops. Generate rows from facade height
  (extra string courses ≤ 1.4 m apart) and draw them; unit test: every LEDGE_FACE reachable to the top.
- [x] A2 (auto-shimmy round the balcony, not holds on it) **Dead end under balconies** (~¼ of each street facade): up is ignored, no feedback; jharokha has no holds.
  Add holds on the balcony (base ≈3.99, rail ≈4.61, roof edge ≈5.37) or auto-shimmy to a reachable spot.
- [x] A3 **Stalls against facades block climbing** (2.3 m, can't vault, wall probe can't see past). Stall scramble:
  mount stall top (or climb its frame) then catch the chhajja.
- [x] A4 (parapet: mantle arcs over it, no collider) **Body passes through the chhajja and the parapet.** Body out = current row out + 0.3 only; on the sill the
  slab cuts the waist; 0→1 move lerps through it; mantle drags legs through parapet. Keep clear of deeper ledges below
  (arc out) or perch feet on the chhajja; mantle as a vault arc; thin parapet collider.
- [x] A5 **Hands never reach the ledge** (wrists 17–20 cm short; IK clamps). Derive hang/bodyOut from the rig
  (≈1.72 / 0.22); aim wrist at grip − 0.06·up − 0.04·normal, palm down, fingers curled over the edge.
- [x] A6 **Up/down can put a hand in a balcony gap** (only body centre checked). Clamp into [span+half, span−half].
- [x] A7 **Ground catch levitates** (walk/run clip, no jump arc, 5–13 m/s spikes, no jump event). Jump arc, then ramp
  hand IK in over the last 40 %, small impact dip, smooth turn to the wall.
- [x] A8 **Mantle too fast/abrupt** (≈0.4 s, head-down dive clip, pops into stride). Pull-up + settle ≈0.8 s.
- [x] A9 **Climb cadence slow and stop-start** (0.75 s/row, dead stop each row). Chain reaches continuously while up
  is held (start next reach before the last settles); alternate feet on lower ledges.
- [x] A10 **Holding the grab key blocks shimmy** (heldFromGrab boolean). Latch the world direction held at grab; new
  sideways input shimmies.
- [x] A11 **Feet IK pops** between deep/shallow rows (reads start row). Blend foot targets between rows; feet touch the
  wall on row 0 too.
- [x] A12 **Shimmy stops up to 0.45 m short of span ends** (fixed step). Take the remaining distance.
- [x] A13 **Camera forced behind climber every frame** (fights mouse look). Auto-swing only after ~1 s without look input;
  frame the next hold, not just brick.
- [x] A14 **In a fight, a dodge toward a facade grabs the wall** (escape exploit). Skip tryGrab while fighting unless
  free-run is held.
- [x] A15 **Drop attack pressed mid-action**: phantom swing + yaw snap. performLeapStrike returns success.
- [x] A16 Visible ledge ends run 0.25–0.4 m past grabbable spans near corners/balconies — align drawn bands with spans.
- [x] A17 (hang-drop, small push; no lowering anim) Climb down from row 0 is a plain 1.35 m drop — hang-drop with a small landing.
- [x] A18 (feature) drop-to-hang from roof edges (Shift + C); corner wrap; climb-leap (side, back). A leap straight up is not
  there: Shift + Space climbs hand over hand without a stop.

## B. Combat / AI / audio (owner: combat fixer)
- [x] B1 **Late dodge (last ~0.1 s) ignored or doesn't avoid the blow** (playerControl.ts:176 mode/striking gate; i-frame
  flag set before input is read). Read input first; allow dodge to cancel strike recovery; i-frames from the press frame.
- [x] B2 **Khanjar too slow in open fights** (16 presses / 11 s for a regular; blocked ~50 %). Faster chain, lower block
  chance vs khanjar, khanjar finishers/quick kills on staggered or low-health enemies.
- [x] B3 **Restart mid-fight leaves combat drums on** (director.reset never emits combatEnd).
- [x] B4 **Every lone stealth kill triggers slow-mo** (empty fighter list ⇒ "last one standing"). Require victim in fight.
- [x] B5 **Kill streak armed by civilian/target kills.** Only combatant kills.
- [x] B6 **Target flees once then stands at the flee point forever** (ai/target.ts fleeGoal never cleared).
- [x] B7 **Collision push-out throws overlapping bodies through** (core/collision.ts resolves by move direction). Push
  out along least-overlap axis.
- [x] B8 **No dodge sound; no wind-up sound cue.** Add roll/whoosh on `dodge`, a short tell on `windup`.
- [x] B9 **"Fallen" end card low contrast** over a busy scene.
- [x] B10 Perf (camera/LedgeClimb allocations live in src/player: left to the climbing owner): ~4 MB/s garbage (lineOfSight allocs Ray/Vector3 per call; strike-ready checks every victim every frame;
  camera/collision/LedgeClimb allocations); HUD rewrites innerHTML every frame; 750 draw calls (48 chars × skinned
  parts × shadow pass) — limit shadow casting to nearby characters.
- [ ] B11 Guards can't follow onto roofs (known gap; design later).
- [x] B12 **"Game starts lagging after a while"** (user report). `node e2e/tools/soak.mjs` (4 min: street, fights, restarts,
  climb) shows retained heap, scene objects, event listeners, GPU resources, DOM and audio voices flat: no retained
  leak found. The cause is garbage churn (≈42 MB/s) causing GC hitches, plus draw-call load; both addressed under B10.

## C. Found in lead review (open)
- [x] C1 Mantle: for ~0.3 s after topping out the body stands leaning back before walking. Foot then hand IK is released
  mid-mantle (ledgeClimb mantleLimbs) so the stance settles upright; a held key rolls into a walk on topping out.
- [x] C2 Camera can enter a balcony panel at the end of a catch from a goods pile. While on the wall the camera is kept
  1.3 m off the facade plane (camera.keepInFront; relief is not in the collision boxes).
- [x] C3 Rai Mukund's grand turban was a flat ring (a halo when he lies down). It is now a tall crown under four
  fat, slightly tilted wraps with a gold band, jewel and plume (props.ts grandTurban).
- [x] C4 Character cost. Skinned parts merge into one SkinnedMesh per texture+tint on one shared skeleton
  (mergeSkinned.ts), props fuse to one mesh per material, distant/off-screen NPCs update their mixer every 2nd/4th/8th
  frame (animationLod.ts, plugged into ai/body.ts) and characters beyond 20 m cast no shadow. Street 276 -> 159 draw
  calls, fight 530 -> 281, main-thread 6.4 -> 3.5 ms/frame, garbage 38 -> 18 MB/s. Left: ~15k triangles per character
  (boots are 9k of them); a decimated far mesh would be the next step.
- [ ] C5 **Camera loses the player in the daftar** (fort records office), nearly fixed. The cause was the trees in the court:
  the camera did not know them. Trunk and main boughs now stop the lens, leaves and twigs thin out before it. No browser, 40
  scripted fights: 2 with more than 0.2 s without a view of him, 0.8 % bad samples; standing by each of 26 trees: 20 spots
  hidden for good before, none now. `e2e/camera.e2e.mjs` stands him at four of them. Left: the 0.6 m gap between the west
  wall (x -154.3) and the gallery floor (`fp-daftar.deck`, y 3.35-3.9, x from -154.0): climbing past it, slab or stone
  screen is in the way. Closing the gap, or no handholds there, would settle it.
- [ ] C6 **The cameras of scenes do not see trees** (`story/space.ts`): trees are drawn in one batch (`treeStand.ts`), which the
  scene's reader leaves out, so a scene played under a tree could get a bough in the picture. No scene of today stands under
  one. It would have to read each tree at its place, as `player/` knows trunks and main boughs.

## D. Lead's playtest of build d08ebf8 (owner: bug fixer)
- [x] D1 **Guards cannot find their way inside the fort.** Only the bazaar's cross of streets is routed; elsewhere they
  head straight for the goal and press against walls (roused garrison: most moved under 7 m in 15 s).
  Fixed: A* over 0.5 m cells (`ai/navGrid.ts`, `pathSearch.ts`, `pathfinder.ts`), sliding along ledges, wall archers
  keep to their walls. Left: the south-wall lookout's only way down is the long way round (> 40 s).
- [x] D2 **Hunting guards stack inside each other** (three at exactly the same spot below a roof).
  Living guards keep a body's width apart and each hunter makes for his own spot (`ai/separation.ts`).
- [x] D3 **A player on a roof is unbeatable:** guards press the wall under the eaves and give up after 5 s.
  Hunters who cannot walk to him stand off where they can see him and call; archers take firing spots.
- [x] D4 **No pause:** Esc / lost focus frees the pointer but the world keeps running.
  Pause menu (`ui/pause.ts`) on Esc, P, pad Menu, lost focus or hidden tab; the world stops.
- [x] D5 **One press of R restarts the whole mission**, next to the combat keys. R is held for 0.8 s in play.
- [x] D6 **Opportunity markers never go away** (seen once, floats over the bazaar from 168 m through every wall);
  the current objective's marker stays at any range. Opportunities show within 35 m, on your level, unstacked.
- [x] D7 **Strike prompt shows both E and X**, and appears over civilians Arman merely jumps past.
  One glyph for the device last used; a drop on a civilian needs a perch above them.
- [ ] D8 Hunt for more across every system.
- [x] D9 **Guards ignore corpses** (a patrol walked 0.03 m from a dead guard and stayed calm).
  Calm guards find bodies, raise the alarm and search; a witness who lives to tell it brings others (`ai/corpses.ts`).
- [x] D10 **Porters walk through the player** and everything else (closest distance 0 m).
- [x] D11 **Porters ignore violence** beside them; munshi and cell prisoners likewise.
- [x] D12 **One stuck prisoner freezes the whole breakout** (legs advance only when all arrive).
- [x] D13 **Mukund walks through the player** (closest 0.35 m, inside both bodies): `stepAlongRoute` has no collision.
- [x] D14 **Narrow window (700x1000):** the contract panel runs under the gaze meter and badges; mini-map crowds them.
- [x] D14b An alerted archer's height dropped 6.8 m: posts are meant to hold their wall. Not reproduced since the
  firing-spot fix: hunted from 20 places round the fort, no archer went more than 0.4 m below his post.
- [x] D15 **The player cannot tell why he was spotted or where the guards think he is** (INSPIRATION.md P3): one
  last-seen marker while they hunt blind or search, and the reason on the HUD.
- [x] D16 `NavGrid.refresh` compared the collider count, so one door opening as another shut went unseen.
  `CollisionWorld.revision` counts every change.
- [x] D17 The play check "X strikes" sampled the pad strike once and missed it under long frames; it now watches
  every frame.
- [x] D18 A roused lookout stood for good beside a gate tower: two of the fort's boxes leave a 7 cm crack, the
  planner stepped over it and the body saw a 14 m drop. Both now ask `NavGrid.footing`; a body that still refuses
  a clear way for 2 s is set back on the grid and counted (`Pathfinder.balks`, asserted to stay 0).
- [x] D19 A guard 14 m off with his back turned knew of a killing at once: witnesses needed only a clear line. They now
  need it in their view cone, or to be within 2.5 m.
- [x] D20 Guards stood off staring at a man who had climbed down, until he walked 3 m from where he had stood on the
  roof. Coming down now ends the standoff.
- [x] D21 "Restart contract" from the pause menu reopened the menu (5 of 10 tries): Chrome reports a free pointer
  twice, and the second report read as a new loss. Only the loss of a held lock pauses now.
- [x] D22 A roll took its direction from the drawn lens, walking from the mouse's yaw: with the lens swung round to see
  past scenery, a roll pressed sideways went forward or back, into the arrow. Both now read `Player.controlYaw`.
- [x] D23 The lock, the strike and the thrown knife also read the drawn lens: swung aside, they chose whoever it
  happened to face. All read `Player.controlYaw`. The minimap and markers stay with the lens, being about the screen.
- [x] D24 In a fight, a guard within 3.4 m took every strike from the mark at arm's length: the prompt was lost and E
  hit the guard. The mark is now chosen like one more man (`meansMark`); ring, prompt and blade name the same one.
  Known consequence: during a streak, a nearer mark is chosen before a guard a chain kill would have felled.

- [x] D25 E beside the clerk killed him and not Rai Mukund: outside a fight the strike took whoever was nearest, and
  the prompt used a different rule (so E could also kill a man it had not named, behind or beside). One choice now
  (`victimAtHand`) drives strike, ring and prompt; a passer-by is struck only when faced, within 1.3 m.
- [x] D26 A guard who left a fight kept his half-swung blow, which landed with little or no warning when he returned
  (after the last words, say). He drops it (`EnemyFighter.standDown`).
- [x] D27 After the last words a guard a step away had forgotten him: the scene's time ran out the clock of his chase.
  A scene now takes no time from a hunt: hunting guards stand through it (`PlayerSighting.scene`), and arrows in the
  air are taken away as it starts. The 1.5 s grace after it stays.

## E. Play-through of the combined build (owner: bug fixer)

- [x] E1 In the first street, a passer-by at arm's length set off the lesson "Behind him, unseen: one strike is
  enough." The lesson now needs a foe at hand (`Combat.foeAtHand`); the prompt still names him.

- [x] E2 A guard coming down the ward's north stair after a man below could walk on the spot against its side for
  good: following the path loosely, the edge of his feet carried him up the flight, where he could neither go on nor
  step down. A walker now refuses what the planner refuses (`NavGrid.creeps`).

- [x] E3 The last page of a man killed in the bazaar or on the maidan said he lay "in the dust of the fort". It now
  says only that he lies in the dust.

- [x] E4 (visuals) Fixed for the old heads: headwear sits higher and tips back; the new people have their own. Was: turbans and helmets sit down over the eyes in every close-up: the prologue, Mukund's own scene,
  the last words. The rebuilt people were not yet in the build played; not checked against them.
- [x] E5 (story, visuals) Fixed for the new people: both men are in the first and last of the talk, and each close-up
  shows a face. The cameras suite fails for a man without a head and for a face behind cloth. Was: the shot answering
  Mukund showed the top of Arman's turban and no face. With the old people Mukund's own turban hid his mouth when he lay
  the other way round (safehouse, culvert); with the new ones it does not in the rehearsal without a browser.
- [x] E6 (render) A scene cutting to a view not yet drawn stalled for up to 2 s, and the kill scene once for 5.9 s.
  Closed on 826632d, with no other browser job running: in the first 10 s of the kill scene, at a first kill and at
  one after a restart, no frame over 100 ms and no step of the graphics process over 150 ms.
- [ ] E7 (design) The gate stands open with its two guards well to the sides: a man alone walks through unchallenged,
  so falling in with the porters buys little.
- [x] E8 (story) Fixed: the hint is up for 5 s as a scene opens, and a click brings it back. Was: the hint for skipping a scene appears only after Enter, Space or A; a mouse click shows nothing, and
  the prologue runs two minutes.

- [x] E9 (found by mechanics) One of Mukund's two refuges was inside the inner wall's stone. With no height asked
  for, the path finder found a floor there: the top of the wall. Seeing a fight he ran out of the palace, up the north
  stair and along the ramparts. His refuges are now the inner gate and his desk, he stays on the ground, and a man
  waiting on the spot no longer leaves him running against him.

- [x] E10 (asked after E9) A goal inside stone with no height asked for was still found a place on top of the stone:
  a man circling the player in a fight, or anyone sent to such a spot, could set off for the wall walk. It now means
  the floor beside it, at the walker's own height.
- [x] E11 (found by the check of every fixed destination) Two of the three freed prisoners were sent into houses
  beside the road. They never got there, and ran on the spot outside the gate for the rest of the mission.

- [x] E12 (found by sending the garrison all over the fort) A guard sent after a man could be left walking to and fro
  for the rest of the mission: at the slot between two roofs of the east range, and at the head of the north stair. A
  crack is now strode over or not at all, and a corner of his path is not given up until the next leg is clear.

- [x] E13 A townsman running from trouble into a wall ran there on the spot until he calmed down (about one in
  seven of those scared in the streets). He now turns along it.

- [x] E14 (found by mechanics) A tap on F or the right button that was over before the next frame raised no block.
  A tap now holds the guard up for the parry window. Taps mashed faster than the guard can rest for that long raise
  it only while the key is seen down, as before.

- [x] E15 (found by mechanics) A quick tap was also lost on a wall (Space to climb on, S + Space to jump off) and at a
  roof's edge (Shift + Space gave a plain jump instead of the long leap; Shift + C did not lower him).

- [x] E16 The last-seen footprints lay over his back while he still stood on the spot (seen as two black ovals after
  a kill). The mark now stays off within 3 m of the place and fades in as he leaves.

- [x] E17 (Node soak) The porters walked on the spot against the cart in the outer ward and the crate at the magazine
  door: their road ran through both. It goes round the cart now and ends in front of the magazine.

- [x] E18 (Node soak) Townsfolk who ran off a step or ledge in a fright hung in the air and walked there: only guards
  were ever brought down. Every body now falls when nothing holds it.

- [ ] E19 (small, with the city) Strollers coming back after a fright step straight to their place with no collision
  and clip up to a metre into building corners for a moment. The city has far more corners than the bazaar.

- [x] E20 "Go on from the maidan" opened with a gatehouse pier over the view. It resumes at the maidan, facing the gate.

- [x] E21 (walking the city) Fixed on agent/bugs-map, not yet in the map: one could walk out of the town's south
  side, pass over the roofs by the north gate, and be caught for good in a slot behind the river tower by the ghat.

- [x] E22 (Node soak) Fixed on agent/bugs-map, not yet in the map: a ring of townsfolk on a terrace never climbed
  back after a fright, and goods kept by a wall left a passage too narrow to get through.

- [x] E23 (reported from a kill scene) The painted bands of a room hung as brown and red panels across its doorways,
  where a door upstairs or a band lower than the door was involved. In the daftar one hid Rai Mukund's face.

- [x] E24 (found by searching the drawn fort) Two doorways were painted over by the next building's lining, walls one
  could walk through; a hanging covered half of one; and a red stripe crossed every palace doorway at 1 m.

- [x] E25 Faces laid in one plane in different paint flickered in blocks. None are left in the fort and bazaar
  (coplanar.test.ts holds that). The new city's are with the map's owner.

Left open in D: the lock-on marker is the mechanics owner's (`combat/targeting.ts`). Mouse sensitivity and volume
apply; the pause menu's quality setting takes effect only once the visuals branch's renderer is merged.
