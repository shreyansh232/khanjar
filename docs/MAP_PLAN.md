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
- Trees stand in yards, courts and lane corners (`greenery.ts`), because from a height the city was "a royal park rather than a city" (Pelsaert). They are placed by rule: free ground, shelter near, no lane or
  gathering in the way. Every trunk is solid.
- Long lanes are broken by covered ways (`coveredWays.ts`: a room across the lane, walked under and run over), houses set forward, and sheds against the foot of the walls (`sheds.ts`: a step up to the first handhold).
- Buildings use the existing makers (facade, jharokha, chhatri, props), so better materials and parts from the visual work arrive here by themselves.
- Budget: static pieces are cut into 40 m plots and drawn in two layers. Small pieces (under about a metre) vanish beyond 88 m, masses stay. People of the new quarters are a company of 30 who take
  places near the camera, only where nobody sees them arrive, so a larger city costs no more people. Nine watchmen walk fixed beats. Target 60 fps at every spot in `e2e/tools/perf.mjs`, load under 10 s.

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

## Order of work

1. Structure: data, registry, tests, this plan. 2. River, far bank, tomb, edges, the old gate. 3. Districts, one commit each: mohalla, northside, mosque and square, ghat and mansion, Nakhas and marble yard, sarai,
katra, garden and fields; then people and guards. 4. Old bazaar and road: only after the other branches are merged, and proposed first.

## What other work needs to know

- **Story**: names and places you can use are in `districts.ts`; the marble yard is Rai Mukund's, the mansion the prince's, the sarai is where strangers sleep.
- **Bugs**: the world is 4.4 times larger; the mini-map and path grid must not assume the old bounds. `WORLD_BOUNDS` stays and now names the new limits.
- **Mechanics**: colliders grow by a few thousand; the grid index on your branch is needed before this ships.
- **Visuals**: new parts live in `src/world/agra/`; anything you change in `facade.ts`, `props.ts` or the materials shows up there too. The far bank fades less than your haze on purpose.
