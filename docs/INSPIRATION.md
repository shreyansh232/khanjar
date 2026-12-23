# Inspiration: what the genre's best-known series teaches us

Research for Khanjar, 2026-12-23. We borrow mechanics, structure and craft only. No names, lore, symbols,
UI look, music or assets from the series. Companion to `PARKOUR_RESEARCH.md` (not repeated here).

How to read sources: a plain link means the page was opened and read. **(snippet)** means only a search
summary of that page was seen, so treat the claim as unconfirmed. "Fact" is what a source says; anything
under "for us" is opinion. GDC Vault recordings were not watched.

## 1. Ten lessons that matter most

1. **Stealth needs hearing, not only sight.** Shadows ties noise to stance and sprinting, and lets the player
   lure with a whistle that also raises suspicion. Our guards cannot hear at all.
   [Ubisoft](https://www.ubisoft.com/en-us/game/assassins-creed/news/1lmnk4XTnnqRh1foViGYPR/assassins-creed-shadows-stealth-gameplay-overview)
2. **The player must know why a guard changed.** Mark of the Ninja's rule: if behaviour changes, the player
   understands at once what set it off.
   [Game Developer](https://www.gamedeveloper.com/design/-i-mark-of-the-ninja-i-s-five-stealth-design-rules)
3. **A search state makes enemies readable.** Mirage brought back "searching", which its predecessor lacked.
   [Ubisoft](https://news.ubisoft.com/en-us/article/7eOzoQpAyuvsN3U0kqJiyR/how-assassins-creed-mirage-grew-from-dlc-to-full-game)
4. **Alertness should leave a mark.** In Shadows, after you escape, guards search in pairs (watcher and
   seeker) and stay more suspicious.
   [Ubisoft](https://www.ubisoft.com/en-us/game/assassins-creed/news/1lmnk4XTnnqRh1foViGYPR/assassins-creed-shadows-stealth-gameplay-overview)
5. **Draw routes on purpose.** Mirage planned rooftop "highways" early and gave a dedicated team to polishing
   them after beta.
   [Ubisoft](https://news.ubisoft.com/en-us/article/7eOzoQpAyuvsN3U0kqJiyR/how-assassins-creed-mirage-grew-from-dlc-to-full-game)
6. **Selective climbing makes better levels.** Shadows only climbs surfaces with physical handholds, and the
   team says this shapes routes. We already do this: keep it.
   [Ubisoft Quebec](https://quebec.ubisoft.com/en/?p=16039)
7. **Sound sells scale.** Mirage thins the crowd and adds birds as you climb, uses little music, and drives
   detection with one dissonant drone whose pitch and volume follow the threat.
   [A Sound Effect](https://www.asoundeffect.com/assassins-creed-mirage-game-audio/)
8. **Crowds are tiers, not people.** Unity ran only about 40 fully autonomous NPCs (within 12 m), with two
   cheaper tiers beyond.
   [Game Watch, Japanese](https://game.watch.impress.co.jp/docs/news/20150307_691715.html)
9. **The high point works because reward follows effort at once and unlocks several things together**
   (a designer who worked on it). [Mandryka](https://www.gamedeveloper.com/design/assassin-s-creed-flow)
10. **Short and focused beats big.** Critics called Valhalla bloated, and Mirage's director tied its smaller
    scale to that criticism **(snippet)**.
    [PC Gamer](https://www.pcgamer.com/uk/assassins-creed-is-bloated-unfocused-and-needs-to-shed-some-systems),
    [GamingBolt](https://gamingbolt.com/assassins-creed-mirage-has-more-intimate-and-focused-scale-due-to-fans-criticism-of-bloated-rpg-entries)

## 2. Findings by topic

### How they were built
- **Engine.** Anvil (AnvilNext). Shadows adds ray-traced global illumination that reacts to lights being put
  out, a weather simulation (wind drives rain off eaves, puddles dry), seasons, and automatic geometry
  detail. [Inside Anvil](https://news.ubisoft.com/en-us/article/6u0kflsdY20YlnZks7rUeG/inside-anvil-the-technology-powering-assassins-creed-shadows)
- **Crowds (Unity).** Within 12 m: full AI, at most 40. 12-40 m: simpler "puppets". Beyond 40 m: about
  2,000 polygons and 11 bones, basic reactions. Designers set density, spawn points and "shepherd" NPCs that
  lead groups. [Game Watch](https://game.watch.impress.co.jp/docs/news/20150307_691715.html)
- **Parkour.** Shadows: hold "up" for the highest or farthest point, but it is loud; "down" goes to the
  lowest safe point and lands quietly; a roll on landing cuts damage and noise.
  [Ubisoft Quebec](https://quebec.ubisoft.com/en/?p=16039)
- **Animation.** Motion matching (presented by Ubisoft at GDC 2016) needs a lot of capture data
  [La Forge](https://www.ubisoft.com/en-us/studio/laforge/news/6xXL85Q3bF2vEj76xmnmIu/introducing-learned-motion-matching)
  **(snippet)**. The third main game added predictive foot placement and pelvis adjustment
  [GDC Vault](https://gdcvault.com/play/1023009/Fitting-the-World-A-Biomechanical) **(snippet)**.
  For us: foot IK and clean blends are worth it; motion matching is not.
- **History to playable place.** Unity kept Notre Dame near 1:1 while compressing elsewhere, and changed
  details to play better **(snippet)**
  [Gameranx](https://gameranx.com/updates/id/25096/article/assassins-creed-unity-why-the-game-s-notre-dame-is-historically-inaccurate/).
- **Making a city feel large** (a critic's analysis): layered district audio including things not modelled,
  and slow climbs that make buildings read taller.
  [Costiuc](https://www.gamedeveloper.com/design/assassin-s-creed-the-illusion-of-scale)
- **Missions use of space** (a critic's heatmaps of the second game): districts open one at a time and
  missions avoid the map edge, which makes the city feel bigger.
  [Game Developer](https://www.gamedeveloper.com/design/how-well-missions-use-open-world-space-in-assassin-s-creed-ii)
- **Team practice.** Mirage used data from developers' own play to improve routes and kept polishing hubs.
  [Ubisoft](https://news.ubisoft.com/en-us/article/7eOzoQpAyuvsN3U0kqJiyR/how-assassins-creed-mirage-grew-from-dlc-to-full-game)

### How they play
- **Detection.** A sister Ubisoft stealth series (Splinter Cell: Blacklist) used several view volumes, a "coffin" rather than a cone, several body points checked,
  build-up over time, sounds with priority, and tiered barks that name the cause.
  [Game Developer](https://www.gamedeveloper.com/design/bringing-balance-to-stealth-ai-in-splinter-cell-blacklist)
- **Social stealth.** The series' creator says it was dropped because it is hard to make believable
  **(snippet)**
  [PC Gamer](https://www.pcgamer.com/au/assassins-creeds-creator-explains-why-big-budget-studios-have-turned-their-back-on-social-stealth-its-money-man).
  Shadows cut it so the stealth team could focus **(snippet)**
  [GamesRadar](https://www.gamesradar.com/games/assassin-s-creed/ubisoft-explains-why-assassins-creed-shadows-ditched-social-stealth-but-says-its-likely-not-gone-for-good-our-stealth-team-chose-to-put-100-percent-of-their-energy-on-the-moment-to-moment-tactical-shinobi-experience).
  Mirage made it a headline return **(snippet)**
  [GameSpot](https://www.gamespot.com/articles/assassins-creed-mirage-puts-the-best-of-unity-and-odyssey-into-old-school-ac/1100-6517590/).
- **Notoriety.** Witnessed violence raises a city-wide level; posters and criers carry it; the player buys
  or tears it down **(snippet)**
  [PC Invasion](https://www.pcinvasion.com/the-notoriety-system-in-assassins-creed-mirage-explained/).
- **Combat eras.** Counter-kill (early), paired animation, then hitboxes from Origins (a swing that meets
  nothing misses) [GamingBolt](https://gamingbolt.com/assassins-creed-origins-game-director-explains-revamped-combat-system),
  then timed parry (2026 remake, **snippet**
  [VGC](https://www.videogameschronicle.com/review/assassins-creed-black-flag-resynced-review/)). One critic
  defends the old easy combat as expression: the fun is choreographing with a wide toolkit.
  [Kazemi](https://gamedeveloper.com/design/combat-is-choreography-in-assassin-s-creed-2)
- **Missions.** Unity's "black box": one compound, many ways in, optional sub-goals that change how the kill
  goes **(snippet)**
  [PC Gamer](https://www.pcgamer.com/au/assassins-creed-unity-dev-talks-player-freedom-and-open-ended-assassinations).
  Mirage added an investigation board that reviewers mostly liked, but some found its many routes all end
  the same way **(snippet)**
  [GamesRadar](https://www.gamesradar.com/assassins-creed-mirage-review),
  [ClutchPoints](https://clutchpoints.com/gaming/assassins-creed-mirage-review).
- **Finding things.** Odyssey's optional marker-free mode gave clues (region, direction, landmark) instead of
  a pin **(snippet)**
  [PC Gamer](https://www.pcgamer.com/uk/assassins-creed-odysseys-exploration-mode-culls-the-map-markers/).
- **Tools** (Shadows): smoke, lure bells, throwing blades, breakable lanterns; heavy enemies resist smoke and
  lures. [Ubisoft](https://www.ubisoft.com/en-us/game/assassins-creed/news/1lmnk4XTnnqRh1foViGYPR/assassins-creed-shadows-stealth-gameplay-overview)

### How they feel
- Mirage sound: recorded multilingual crowd voices, real impulse responses, five outfit foley materials,
  seven surfaces, street musicians by place, music muted during the slow-time kill planning.
  [A Sound Effect](https://www.asoundeffect.com/assassins-creed-mirage-game-audio/)
- The lead designer of the second game rebuilt mission structure around three pillars to answer the first
  game's repetition **(snippet)** [Prima](https://primagames.com/news/designing-assassins-creed-ii-1051741).

### Small teams
- Klei: light is binary, sound radius is drawn, checkpoints sit between every encounter, spaces stay compact.
  [Game Developer](https://www.gamedeveloper.com/design/-i-mark-of-the-ninja-i-s-five-stealth-design-rules).
  The sound rings were added because testers could not tell what was happening **(snippet)**
  [PC Gamer](https://www.pcgamer.com/uk/stealth-game-design-mark-of-the-ninja/).
- Mimimi (Shadow Tactics) shows one view cone at a time and polishes the moment of being spotted
  **(snippet)** [postmortem](https://gamedeveloper.com/business/postmortem-mimimi-s-i-shadow-tactics-blades-of-the-shogun-i-).
- Browser rendering: octahedral impostors can stand in for distant trees or people
  **(snippet, forum)** [three.js forum](https://discourse.threejs.org/t/octahedral-impostors-for-three-js/80318);
  `BatchedMesh` cuts draw calls but is not automatically faster
  **(snippet)** [docs](https://threejs.org/docs/pages/BatchedMesh.html),
  [forum report](https://discourse.threejs.org/t/significant-performance-drop-and-high-cpu-usage-with-batchedmesh/67324).
  I found no solid write-up of a browser stealth game.

## 3. What to avoid
- **Tailing and eavesdropping with instant failure.** Long disliked; the 2026 remake of the pirate entry
  reportedly reworked them **(snippet)**
  [Insider Gaming](https://insider-gaming.com/tailing-missions-have-been-revamped-in-assassins-creed-black-flag-resynced/).
  Ours: overheard talk loops and can be re-heard; losing the speaker never fails the mission.
- **Kill chains that make crowds trivial.** Critics targeted counter chaining **(snippet)**
  [Kotaku](https://kotaku.com/assassins-creed-needs-to-be-more-difficult-5847009). We have the same
  thing: `combat/streak.ts` turns the next strike into a certain kill (see P2).
- **Shipping density the frame rate cannot hold.** Unity launched with poor frame rates and pop-in
  **(snippet)** [Kotaku](https://kotaku.com/assassins-creed-unity-just-doesnt-run-very-well-on-ps-1657617530).
- **Icon bloat and padding** (lesson 10).
- **Many routes, one ending.** Make each route change something at the kill or the escape (see P6).
- **Failure that replays long stretches** (Klei rule 4).

## 4. Improvements, ranked by impact against effort

Size: S up to a day of focused work, M a few days, L a week or more (rough judgement, not measured).

### P1. Guards hear you (M) - next round; `bugs` if it has room
- **Player feels:** running across a roof turns heads below; walking is safe; a landing or a thrown knife
  pulls a guard to look. A faint ring at Arman's feet shows how far the noise went.
- **Today:** `ai/detection.ts` and `guards.ts` use sight only. Events `footstep`, `land`, `roll`, `knifeHit`
  already exist in `core/events.ts` (mechanics is now emitting real footsteps).
- **Change:** pure `ai/hearing.ts`: event to radius (walk 2 m, run 7, hard landing 10, knife on wall 6;
  starting values to tune), halved without line of sight. `GuardBrain.hear(at)` enters `suspicious`, walks to
  the spot, looks, returns. It never alerts by itself. Draw the ring in a new `ui/` file.
- **Ours:** wooden roof planks creak; the bazaar's noise masks steps near the coppersmiths (radius x0.5),
  and the gatehouse drum hides everything for a few seconds each watch (timing is our invention).
- **Works if:** unit tests for radius and masking; a playtester can lure the gate sentry without being told.

### P2. Make the streak earned (S) - `mechanics`, now
- **Player feels:** a good counter still buys a chain, but three guards stay dangerous.
- **Today:** `combat/streak.ts`, `playerControl.ts` (`canChainKill`): after any combatant kill, the next
  strike in range is certain (an unbroken brute excepted), and each kill restarts the window.
- **Change:** arm the streak only from a counter or an unseen kill; cap at 2; a different enemy in wind-up
  interrupts it. When the captain (havildar) dies, ordinary guards back off 2-3 s: morale, not free kills.
- **Ours:** talwar footwork and the dhal; the havildar as the men's nerve.
- **Works if:** `combat.e2e` shows mashing strike cannot clear three guards; one clean counter still can
  open a two-kill run.

### P3. Show why, and where they think you are (S) - `bugs`, now (ui + ai)
- **Player feels:** no unfair spots. A brief line names the cause; a dim figure marks your last seen place;
  guards search that, not you.
- **Today:** `ui/markers.ts` rings and watcher arrow; `GuardBrain.lastSeen` is private and never shown.
- **Change:** expose `lastSeen`; while a guard is in `search` or unseen-alert, draw our own marker there
  (an inked footprint). Add `cause` to alert events (seen running, on the roof, body, shout). Story agent
  picks the matching call.
- **Ours:** the calls are city-watch speech; the marker is in our parchment style.
- **Works if:** a playtester can say why they were spotted in each of five staged cases.

### P4. Bodies are found, and the fort remembers (M) - next round (`ai/`)
- **Player feels:** where you leave a body matters; after a scare, patrols double up.
- **Today:** `Alarms.killed` checks witnesses only at the moment of death; `stepSearch` returns to full calm
  after 5 s with meter 0.
- **Change:** living guards test sight to corpses on a slow tick; finding one starts a search. After any
  alert keep `wary` for the rest of the attempt: faster meter, pairs where two patrols are near. Later:
  drag a body into hay or a doorway.
- **Ours:** the finder runs to the havildar; a naqqara drum beats the alarm, so killing or distracting the
  drummer is an opportunity. (The drum's use here is game fiction.)
- **Works if:** e2e: kill out of sight, move the patrol, it raises a search; reset clears it.

### P5. Overheard leads instead of a pin (M) - `story`, now (keep it small)
- **Player feels:** learns the fort from people: the porters mention the drain, the munshi complains that
  the havildar never lets go of the postern key, a prisoner knows the skylight.
- **Today:** `game/opportunities.ts` shows markers on proximity; story brief asks for eavesdropping.
- **Change:** `game/leads.ts`, data only: `{id, speakers, lines, reveals: opportunityId}`. Stand within a few
  metres, unnoticed, and the lines play; only then does the marker appear and the objective card list it.
  Lines loop. Never a fail state. Three leads cover key, cells, skylight.
- **Ours:** the Qasid learn by listening; the lead list is a folded courier's letter.
- **Works if:** mission e2e hears a lead and sees its marker; with all leads ignored, the mission still
  completes.

### P6. Each opportunity changes the ending (S) - `story`, now
- **Player feels:** the barred door, the cells and the ledger are not just ticks: different last words,
  different escape, different debrief from Dayaram.
- **Today:** the ledger alters the ending; the others only add end-screen lines (`fortRules.optionalLines`).
- **Change:** cells freed: a freed man is on the road and blocks pursuers for a few seconds. Unbarred door:
  Mukund's bodyguard is late to the kill. Skylight drop: Mukund never sees the face, which Arman's pride
  regrets aloud. One variant line each.
- **Ours:** ties to Arman's stated flaw in `DESIGN.md`.
- **Works if:** three routes give three visibly different last minutes.

### P7. The loft and the lookout (S) - `story` now, `visuals` for dressing
- **Player feels:** climbs the tallest roof near the loft, releases a courier pigeon; the camera follows it
  over the qila and picks out the gate, the drain, the north wall and the daftar skylight together.
- **Today:** story brief has a viewpoint over the qila; no payoff mechanic exists.
- **Change:** one interaction, one spline camera shot (`story/` timeline), then four mini-map marks.
- **Ours:** a Qasid bird, not a lookout perch or a dive. Keep pigeons as our circle's fiction: I found no
  source for Mughal pigeon intelligence.
- **Works if:** first-time players name two ways in after the shot.

### P8. Courier's marks: drawn roof routes (S) - `visuals`, now
- **Player feels:** at a run, the next roof is obvious without a HUD arrow.
- **Today:** routes exist (`world/layout.ts`, ledge system) but nothing signals them.
- **Change:** pick two lines (loft to qila; qila back to safehouse) and dress only their take-off edges and
  holds: a saffron cloth on a rail, pale wear on stone, a resting flock that bursts ahead of you. No new
  colliders.
- **Ours:** the Qasid have marked these roofs for forty years.
- **Works if:** a playtester runs loft to qila without opening the map; a screenshot shows the next mark.

### P9. A city that sounds tall and tense (S) - `story`, now
- **Player feels:** the street is packed and close; the roof is wind, pigeons and distant murmur; suspicion
  is something you hear.
- **Today:** `audio/ambience.ts` (bazaar to rooftop wind), drums in combat only.
- **Change:** beds per district (cloth lane, metalworkers, stables, palace water) with sources beyond what is
  modelled; crowd gain falls with height; one low tanpura-like drone whose level follows the highest guard
  meter; silence in the daftar before the strike.
- **Ours:** hawkers, a street player, fort drum, ghat water from the Yamuna side.
- **Works if:** measured loudness differs street to roof; a tester notices suspicion with eyes closed.

### P10. Join the city (M) - next round (`player/`, `ai/crowd*`)
- **Player feels:** fall in with a group and match its pace; sit on a takht by the water-seller; shoulder a
  porter's load to pass the gate. A visible sign that the disguise holds.
- **Today:** `isBlended`: not running and 2 civilians within 2.5 m; a text badge in `ui/hud.ts`.
- **Change:** `groups` expose a free slot; E attaches Arman (speed follows the leader); sit points;
  carrying blocks running and climbing until dropped. Crowd near Arman shares some of his dye palette
  (`visuals` to note now).
- **Ours:** porters, pilgrims, a wedding party, the munshi's petitioners.
- **Works if:** e2e walks in at the gate by joining, and fails if he runs out of the line.

### Later (only after the above)
- **P11. Crowd tiers** (M-L, `visuals` next): full skinned near, shared cheaper animation mid, impostors far.
  Today `animationLod.ts` throttles updates. Measure with `e2e/tools/perf.mjs` before and after.
- **P12. Heat in the bazaar** (M): after a loud kill the kotwal's criers post a description; change turban at
  the dyer's to shed it. Fits Ghazanfar, who writes the city's stories.
- **P13. One city, two hours** (M): the next mission reuses the bazaar at night, lamps that can be doused,
  chowkidars with lanterns. Cheaper than new geometry. Darkness must be binary and readable (Klei).

## 5. Proposed roadmap

### Next mission: "The Kotwal's Story" (target Ghazanfar)
Night in the known bazaar. Ghazanfar holds court at the kotwali, writing the version of Mukund's death that
suits him (the kotwal-as-city-authority is from `DESIGN.md`; details of his office are our invention).
- **Three leads** (overhear the watch, read the crier's notice, follow a harkara with no fail state). Mughal
  runners also gathered intelligence
  ([Rana Safvi](https://ranasafvi.com/harkara-messengers-and-dak-runners/); the piece is general).
- **Three ways in:** over the sarai roofs, with the night petitioners, up from a stepwell drain.
- **Two opportunities with consequences:** douse the lamps (dark court, but the guards light torches and
  cluster); swap the written report (no heat on the escape, and the Rajput lie is exposed).
- **Escape** that depends on how loud you were, not a fixed alarm. Target 10-15 minutes, checkpoint before
  entry.

### The three systems that would lift the game most
1. **Awareness** (P1, P3, P4): hearing, shown cause, memory. Without it stealth is staring at cones.
2. **Leads and opportunities as data** (P5, P6): makes mission two cheap and replayable.
3. **Social verbs** (P10, then P11): our most distinctive pillar in `DESIGN.md` and the thinnest today.

Order: ship round 4, then P1 + P4 together, then the leads data, then mission two on top of them.

## 6. Notes against the current briefs
- **Markers:** the bugs brief (D6) hides world markers beyond ~35 m; the story brief wants a clear current
  objective. Keep one current-objective marker at any range and apply D6 to opportunity markers only.
- **Combat balance:** mechanics wants three guards to be dangerous; the kill streak (P2) defeats that and is
  not in the brief.
- **Arman's look:** visuals wants him instantly readable; social stealth wants him to melt into a crowd.
  Keep a readable silhouette and sash, and dress part of the crowd in indigo and off-white.
- **File size:** `game/mission.ts` is 334 lines. New checkpoint, lead and hearing wiring belongs in new files.
- Footstep events (mechanics) are the input for P1: keep `speed`, `surface` and `by` accurate.
