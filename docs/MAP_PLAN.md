# Map plan: from a grid of houses to Agra

What the city is and why: [AGRA_1656.md](AGRA_1656.md). This file is what we build from it, in what order, and what it costs. The image is drawn from the game's own layout data by
`node e2e/tools/mapPlan.mjs`, so it cannot drift from the map; run it again after changing a position.

![Top-down plan, north up](map-plan.svg)

Brown: the bazaar and road houses that exist today and do not move. Orange: new houses, their roofs yours to run. Red-brown: great works and the merchants' houses on the edge. Pale houses, green river
fronts, fields and roads outside: scenery. Dashed line: roughly how far the player can go.

## Which way is north

The sun, the story's facings and the camera all treat **+Z as north and +X as west**. By that compass today's layout is right about the most important thing: the fort's main gate faces **west to the
city**, and the far side of the fort faces **east, where the river was**. Only the words are wrong: comments and names in `layout.ts`, `fortLayout.ts`, `fortPlan.ts`, the README and one end-to-end test call
the fort "west" of the bazaar. The new code (`src/world/agra/`) uses the true compass throughout and says so at the top of each file.

## What the real city asks for, and what each part gives the player

| Quarter | From the sources | Silhouette | Ground route | Roof route | Reason to go | Landmark seen from it |
|---|---|---|---|---|---|---|
| The strand | Yamuna below the fort's east wall; elephant fights on the strand | Fort wall over water, boats | Between wash lines, nets and huts, from the mansion to the marble yard | Fort's outer wall | Way round the fort out of its gate's sight | The tomb over the bend |
| Bathing steps | Ghats between the mansions | Row of kiosks on a stone terrace | Ghat street and the steps | Kiosk roofs from the last house | Crowd to vanish in; boats | Fort, far-bank tombs |
| Prince's Mansion | Dara Shikoh's palace, beside the fort | Octagonal domed towers on a red embankment | Gatehouse, walled garden, river steps | Garden wall, arcade roof, towers | A guarded noble house to enter | River and tomb |
| Tripolia Square | Square between fort gate and mosque, evening market | Three-arched gate | Open square with stalls and performers | Shop arcades round it | Densest crowd in the city | Mosque and fort at once |
| Congregational Mosque | Finished 1648 for Jahanara, faces the fort | Three ribbed red-and-white domes | Steps and street round it | None: it is a place of prayer | Orientation; beggars and crowd on the steps | - |
| Mohalla | Courtyard houses, crooked lanes, few windows | Uneven terraces, wind-catching rooms | Jogging lanes, blind alleys, courts | Continuous, with planks | Shortest unseen way south; hiding courts | Domes to the north |
| Sarai | Walled inn, a cupola over each cell | Long wall of small domes, tall gate | Gate, court, well, stables | All four ranges | Travellers, rumours, horses | Old gate, mosque |
| Cloth market | Katra: gated court named for its trade | Two gates, awnings across | Straight through, gate to gate | Shop ranges, awnings to drop on | Goods, crowd, roofs to run | Mosque domes |
| Nakhas | "Horses, camels, oxen, tents, cotton goods and many other things" below the fort each morning | Sheds, a camp of tents, tethered elephants and camels | Between the pens, along the camp | Shed roofs up to the mohalla | Loud cover close to the fort's south wall | Fort from the south |
| Marble yard | Makrana stone landed for the works | Crane, white blocks | Between stacked blocks | Blocks and sheds | Rai Mukund's own yard | The tomb it was cut for |
| Walled garden | Charbagh of a noble | Pavilion among trees | Water channels, pavilion | Wall walk, corner towers | Quiet; fruit thieves; a way round | Sarai domes |
| Fields | City with no wall: gardens and fields between | Thorn fences, bullock well | Field paths | Hut roofs, trees | Open ground without guards | The whole skyline |

## Where the world ends

Nothing on open ground stops you without showing why. East: water, too deep to stand seven paces out. North: garden walls between tall merchants' houses, and a barred street gate. West: the same, then a
toll post with carts waiting at its bar, and a bent thorn fence on a mud bank. South: garden walls and houses, and ravines cut by the rains near the river. There is no city wall because four eyewitnesses say
there was none.

The line itself is data in `edgeLine.ts`: 38 short runs that step in and out as plots do, so the city has no straight side. The merchants' houses on it are 9 to 12 m tall and have no handholds (Bernier: "lofty",
Banyan houses "like old castles"); an unseen guard behind each run stops whoever leaps from a nearer roof.

Beyond the line the town goes on as scenery (`suburbs.ts`): about 120 houses that thin out with distance, six lords' river fronts upstream with their gardens, then roads, fields, tanks, groves and hamlets to
the haze.

## Distances

The real city is compressed about 8 to 1, unevenly: near things keep their size, the gaps between them shrink.

| | Real | Ours |
|---|---|---|
| Fort gate to mosque gate | about 300 m | 90 m |
| Fort to the tomb | about 2,000 m | 230 m, tomb at 0.42 scale so it still looks far |
| River width | 200-400 m | 75 m |
| Mosque front | about 100 m wide | 56 m |
| Walkable city | - | 296 x 262 m (was 208 x 84): 4.4 times today |

## How it is built

- `src/world/agra/sites.ts` positions of the great works; `districts.ts` houses, paths, gatherings, rounds; `registry.ts` gathers them once. Visuals, collision, handholds, crowd, guards and mini-map all read that list.
- Each district is tested on its own (`routes.test.ts`, `folkPlan.test.ts`): no overlaps, no yard without a way out, lanes clear at shoulder width, three quarters of its houses joined by jumps and planks, every roof with a way up.
  `holds.test.ts` tries every handhold: each climbable face must lead to its roof over a fair part of its width, with no row nobody can hang from. `e2e/map.e2e.mjs` plays the same routes.
- Trees stand in yards, courts and lane corners (`greenery.ts`), because from a height the city was "a royal park rather than a city" (Pelsaert). They are placed by rule: free ground, shelter near, 13 m apart, crowns clear of
  every way people walk (or the lane goes dark) and nothing within 15 m of a great gate. Every trunk is solid. All trees that share a material are one draw (`treeStand.ts`); each picks its own shape by its distance.
- Long lanes are broken by covered ways (`coveredWays.ts`: a room across the lane, walked under and run over), houses set forward, and sheds against the foot of the walls (`sheds.ts`: a step up to the first handhold).
- Open grounds (Nakhas, marble yard, sarai court) are filled by marks and heaps, not by more people: paths, ruts, damp, straw and dung are soft patches of the bazaar's dust in other colours (`wear.ts`; a trough, a shed or an animal
  marks its own ground), and goods lie in heaps with the people in knots round them (`heaps.ts`). Every heap can be walked over or clearly climbed (`openGrounds.test.ts`); the lanes and the middle stay open.
- Buildings use the existing makers (facade, jharokha, chhatri, props), so better materials and parts from the visual work arrive here by themselves.
- Budget: static pieces are cut into 20 m plots that are drawn more simply with distance (`fading.ts`, `weld.ts`, `farPlot.ts`): the full shape, the same with its fine edges joined from about 25 m, and from 56 m (32 m for small pieces) one
  painted shape a plot, all of them in a single draw (`farTown.ts`). Small pieces are not drawn beyond 56 m. The scene holds
  no object for a plot, bed or herd that shows nothing of its own (`inSteps.ts`): in the street the script once spent more time visiting such objects than drawing. A frame holds 0.6 to 1.0 million triangles, shadows and people included.
- Loading: putting the pieces together takes several seconds of work, so three workers do it while the pictures are still on their way (`cutTown.ts`, `town.worker.ts`): the bazaar and fort, the city, the land beyond. The shapes change hands
  without being copied (`parcel.ts`), and the page only puts them up (`town.ts`), with pauses. So nothing that draws pieces may need the page or a picture; what is solid is added on the page by the same makers (`build.ts`).
- Memory: the shapes are half of what the game keeps, so they are packed, and the script lets go of them once the graphics card has them (`lean.ts`); of the full shapes it keeps where the triangles are, because cameras go by them. What nobody
  has seen yet is sent ahead a little each frame, nearest first (`inSteps.ts`). So nothing can be sent a second time: after a lost graphics context the page has to load again. Anything new that reads shapes while he plays must read full ones.
- People: 64 bodies are lent to the places near the camera, only where nobody sees them arrive (`districtFolk.ts`), so a larger city costs no more people. 30 are there from the start and the rest join one by one; when fewer pixels do
  not help a slow machine, the number goes back to 30. Nine watchmen walk fixed beats. Target: 60 frames a second with the picture at 80 % or more, load under 10 s.

## Where today's layout contradicts the real city

Nothing below is changed yet: other work depends on these positions. Costs assume the other branches are merged first.

| Contradiction | Option A | Option B | Recommendation |
|---|---|---|---|
| Words say the fort is west of the bazaar; the sun says east | Correct names, comments, README and any spoken "west": about 10 files, no geometry, low risk | Mirror the world: every position, mission step, camera shot and test | **A** |
| The bazaar is a 4 x 6 grid; real lanes were crooked, courts hidden inside blocks | Keep the grid as the straight bazaar street (that part is true) and break its back rows: shift 8 houses by 1-2 m, open two courts, vary heights. Touches parkour and mission routes: 1-2 days with re-tested suites | Lay the bazaar out again: every mission position and most tests | **A**, as slice 4 |
| The fort is a rectangle of one wall; the real one is a half-moon with double walls, a ditch and drawbridge | Add a dry ditch and low outer wall on the maidan side beyond the gate towers: scenery and colliders, about a day, but the climb up the west curtain starts across the ditch, so the mission's way in must be re-proved | Rebuild as a half-moon: the fort's rooms, patrols and climbs all move | **A**, after the merge |
| No river gate or marble pavilions over the river wall | Put a marble kiosk row and a closed river gate on the east curtain, outside only: half a day, in `fort*.ts` (visual lead's files) | - | A, with the visual lead |
| The city gate at (0, 54) stood alone in the haze | Keep it: Finch says Akbar's old gates "now stand in the middle of the city". It becomes real: you walk through it to the mosque | - | Done in slice 2 |
| The hazy mosque had two tall minarets | The real one has none; replaced by the real form in its real place, facing the fort | - | Done in slice 3 |
| Ground cannot go below 0, so the river lies level with the streets behind a low bank | Accept: a 0.6 m bank and 0.3 m of water to wade in | Let the collision world take a ground height below 0 (`groundAt` and the path grid): small change, two owners; would allow a real 5 m river cliff and swimming | A now, B worth doing |

## Bazaar: the old quarter laid out again

Decided by the user and agreed in principle by the lead; no code exists, and none is written before the new quarters are merged. Drawing, to scale: [bazaar-plan.svg](bazaar-plan.svg). Every gap and rise on it was checked by
script: no two houses overlap or stand closer than 1.45 m, and all roofs but the tower house A2 are joined to `b11` by easy jumps and planks (A2 is climbed).

**What it is.** The street leaves the start northward, swings past `b11`, opens on a small square (a well, a pipal, 12 by 12 m), turns east, bends round a three-storey house and passes under a covered stretch. The fort gate
comes into view 38 m off; today it is seen from the crossing, 74 m off. Side lanes are 1.5 to 3.6 m wide, the street 5 to 8. Three courts can be cut through: the grain merchant's, the dyers' and the poet's. No two neighbours share
a height or a front line; each house has shops below, rooms above, and a notched corner, a jutting upper storey or a yard wall. The drawing shows plots, not yet those outlines.

**Slanted fronts.** Nine houses turn their street side 6 to 15 degrees to follow the bend (B8n, B9, B10, B11, B12) or the square (A2, A4, A6, B6), and B8n has its corner cut off. Side walls stay square, as party walls do. The wall
that is seen slants; behind it the collision boxes step back in pieces about 2.5 m long, so none stands more than about 0.7 m off the wall at 15 degrees. Handholds need a straight upright face, so slanted fronts carry shops and awnings and are climbed
from their lanes, not from the street.

**Ways from the start to the gate**

| Way | Route | What it asks of the player |
|---|---|---|
| The street | square, covered stretch, road | Crowd to hide in at the stalls, the well and under the cover; two guards walk it |
| Back lanes | behind `b11`, dyers' court, along B14 to the maidan | Quiet, two blind corners; the second guard's beat comes down the lane beside B13 and crosses it, so it must be timed |
| Roofs, easy | `b11`, B6, B8, B9, B13, `w11` | Jumps of 1.5, 2.2, 1.8 and 1.6 m; rises of at most 1.4 m; one drop of 1.1 m |
| Roofs, fast | `b10`, `b11`, `b01`, B14, `w10` | Jumps of 2.0, 2.0, 3.4 and 3.6 m, the long ones level or down; shorter, passes story's overlook on `b01` |
| Back again, fast | `w13`, B15, HV2, B3, B2, plank, A8, `b25`, loft | 2.0, 3.6 and 2.4 m, then the plank: the way home after the kill |

His reach, from mechanics: 1.12 m from a walk, 3.79 from a jog, 4.65 from a sprint, 4.44 free-running, all to the same height. So the easy line needs a jog, not a walk, and the long jumps leave 0.2 m at a jog and 0.8 when free-running.
**Still open**: the highest rise he catches. The plan needs 1.4 m (B8 to B9).

**What depends on today's streets.** Story's files are read on `agent/story` 9ad8296.

| Thing | File | Stays, moves or redone |
|---|---|---|
| Start (0, -38), safehouse and its loft (22, 34) | `world/layout.ts`, `safehouse.ts`, `audio/places.ts` | Stay |
| Houses `b01`, `b10`, `b11`, `b13`, `b15`, `b25`, `b35`, `w10` to `w13` | `world/layout.ts` | Stay to the centimetre: 9 test files and the climbing suite are written against `b11` and `b13`; story needs `b01`, `b10` and `b15` |
| Planks at (0, -20), (0, 20), (22, 0) and the six into other quarters | `layout.ts`, `agra/planks.ts` | Stay: edge houses keep their heights |
| The other houses | `layout.ts` (`ROW_Z`, `COLUMNS`, `HEIGHTS`) | Redone as a list, like the new quarters |
| Street guards' beats | `GUARD_ROUTES`; `game/garrison.ts` | Redone: three beats, same three guards, one of them across the back lane |
| Crowd paths and talking groups | `CROWD_PATHS`; `CHAT_SPOTS` in `ai/crowdPlan.ts` | Redone; the count stays |
| Stalls and their awnings | `STALLS`; `world/stalls.ts`, `player/awnings.ts` | Redone: both assume stalls at x = +-3.2 facing a straight street; each stall gets a facing |
| Carts, clutter, washing lines | `world/streetlife.ts` | Carts and clutter move; lines assume 2 m alleys, redone |
| Coppersmith's sound (-12, 16) | `audio/places.ts` | Stays: B2's workshop |
| Bazaar noise by distance | `audio/places.ts` `nearBazaar` | Stays, same area |
| Prologue on `v1-browser`: the shot down the street from (6, 19, -52) | `story/scripts/prologue.ts` | Gone on `agent/story`; to be redone only if that branch does not merge first |
| Prologue: city from (42, 26, -14), fort from (6, 17, -3) | the same | Stay; look again, new roofs may stand in them |
| Ending: loft to the street, (19.1, 8.3, 35) to (-7.4, 1.15, -1.7); loft toward the qila | `story/scripts/ending.ts` | Look again: the first line passes near A8, B2 and `b13` |
| Prologue and ending on the safehouse roof | `prologue.ts`, `ending.ts` | Stay |
| Mukund's loop, refuge, prisoners' run, porters | `fortPlan.ts`, `game/mission.ts` | Not touched: all east of x = -56. `TARGET_ROUTE` in `layout.ts` is used by nothing and goes |
| Hiding places | none in the bazaar today | New: hay in the dyers' lane, the covered stretch, the poet's court |
| Overheard leads: key (-60.6, 13.4), drain (-60.4, -14.2), skylight (-63.2, -6.2), cells (-82.6, -16.3) | `game/leads.ts`, `game/talkers.ts` | Stay: on the maidan and in the fort. The back lanes come out near (-57, -16) and (-57, 16), 4 m from two of them: good for listening, to be checked for crowding |
| The overlook (-26.4, 8, -20), its way up (-4.2, 1.4, -32) and the pigeon's basket | `game/places.ts`, `game/pigeon.ts` | Stay: on `b01` and `b10`, which stay. From there the view to the fort passes over B14 (7.2 m) and `w10` |
| The pigeon's flight | `story/scripts/pigeonFlight.ts` and its test | Stays: over the bazaar she is 13 m up, the highest roof is 9.4 m. Its test reads the real colliders |
| "On the road" (x < -30), "on the maidan" (x < -53) | `game/places.ts` | Stay true |
| The night walk, z 32 to 51 | `story/scripts/nightWalk.ts` | Stays: the street north of z = 28 keeps both its fronts, `b15` and `b25` |
| `play`, `audio`, `combat`, `weapons`, `pause` suites | street points at x = 0, z -40 to -8 | Stay: x = 0 stays open from -40 to -8, as `weapons` needs to shoot along it. The street narrows to 1.6 m west of that line beside A2 (4 m today), so side positions there need a look |
| `audio` (-50, -40); `weapons` maidan points | `e2e/` | Stay |
| `weapons` side step (-4, -4), and guards at (6, -2), (-8, 0) | `e2e/weapons.e2e.mjs` | Stay: inside the square and the street |
| `play` (-3.5, 13), `parkour` alley (-15, -20) and rows of alleys | `e2e/play`, `e2e/parkour` | Move: 1 and 6 lanes |
| Unit tests: crowd plan, porters, flee, fort rooms' plank heights | `ai/*.test.ts`, `world/fortRooms.test.ts` | Pass unchanged or read the data; `crowdPlan.test.ts` to check |

**Steps**, each leaving the game playable, tested and committed. The times are mine, with browsers free; most of each is suites.

| Step | What | Time |
|---|---|---|
| 1 | Houses as a list, same positions as today; stalls and awnings with a facing. Nothing looks different; all suites must pass unchanged | 25 min |
| 2 | Eastern half: B2 to B15 with their slanted fronts, courts HV2 and HV3, the bend, the covered stretch, back lanes; guards and crowd on them | 45 min |
| 3 | Western half: the square, the well, A1 to A10, court HV1 | 45 min |
| 4 | Outlines and life: notches, upper storeys, shops, hiding places, washing, people at the well | 40 min |
| 5 | The prologue shot with story, moved test points, pictures from street, roof and air, frame time | 30 min |

The fort's ditch and river gate stay out of this until the user decides.

## Order of work

1. Structure: data, registry, tests, this plan. 2. River, far bank, tomb, edges, the old gate. 3. Districts, one commit each: mohalla, northside, mosque and square, ghat and mansion, Nakhas and marble yard, sarai,
katra, garden and fields; then people and guards. 4. Old bazaar and road: only after the other branches are merged, and proposed first.

## What other work needs to know

- **Story**: names and places you can use are in `districts.ts`; the marble yard is Rai Mukund's, the mansion the prince's, the sarai is where strangers sleep.
- **Bugs**: the world is 4.4 times larger; the mini-map and path grid must not assume the old bounds. `WORLD_BOUNDS` stays and now names the new limits.
- **Mechanics**: colliders grow by a few thousand; the grid index on your branch is needed before this ships.
- **Visuals**: new parts live in `src/world/agra/`; anything you change in `facade.ts`, `props.ts` or the materials shows up there too. The far bank fades less than your haze on purpose.
