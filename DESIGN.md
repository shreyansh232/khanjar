# Khanjar — Design Doc

Status: V1 (smallest playable) in progress — browser, Three.js
Setting: Agra, 1656

## 1. Premise

**Logline:** Agra, 1656. Shah Jahan is old and the court whispers that he is dying; his four sons are
already counting horsemen. Arman, son of the city's murdered subahdar, hunts the men who killed his
father — a cabal that means to profit from the coming war of succession — and finds his father's seal
in their books.

**History it stands on.** The Taj Mahal is finished and Makrana marble still rolls into Agra by the
cartload. The court has sat in Delhi since 1648, with Dara Shikoh, the favourite, at his father's side; Shuja governs Bengal, Murad
Bakhsh Gujarat, and Aurangzeb campaigns in the Deccan, recalled from Golconda's walls at Dara's urging.
Everyone with money is choosing a prince. (Shah Jahan falls ill in 1657; the war follows.)

**Pillars**
1. Social stealth over brute combat — blend into crowds, read patrols, strike once.
2. Investigation → assassination loop.
3. Order vs freedom, never Hindu vs Muslim — every faith on every side, allies and enemies alike.

Everything here is original. No names, factions, lore, UI or iconography borrowed from other games.

## 2. Story

**Arman Beg** — early 20s, son of Mirza Jafar Beg, subahdar of Agra. Court manners, shamsher
training, not yet a killer.
- *Want:* to stand in the durbar, name his father's killers and clear the family name.
- *Flaw:* pride. He wants his victims to know whose son he is — dangerous for a man who must stay
  unseen, and it blinds him to what his father really was.

**The murder.** Three months ago (Zu'l-Hijja 1066, the autumn of 1656) Jafar Beg sent his palki home and walked from
his durbar with his son, which a man of his rank does not do: a palki has eight bearers, "sixteen ears". He asked Arman
what a man should do who has put his seal to a thing and wishes it back. Arman said he should not have sealed it. Sent
on ahead to have the food kept warm, he heard it happen behind him. His father's purse was left and his seal was taken.
The naib-kotwal had "one katar, Rajput work" written down beside the body, and it was not there.

**The Qasid (allies)** — an old circle of royal couriers who carry what nobody else can, run from a
pigeon loft above the Kinari Bazaar.
- **Dayaram** — the elder, forty years on the imperial post roads. Has kept the name from Arman for three months,
  because "a name is a letter: once it leaves my hand I cannot call it back". Jafar Beg came to him that last week, and
  he told him to wait. He says so only at the end.
- A Sufi archivist (later) — keeps the circle's records.

**The Iron Hand (Dast-e-Ahan)** — nobles, officials and merchants of every faith who will not gamble
on one prince. Their plan is concrete: hoard grain and saltpetre now, sell to every army when the
Emperor dies, let the elder princes bleed each other, and crown the weakest — Murad, who already owes
them eleven lakh rupees. Members shown so far:
1. **Rai Mukund** — marble contractor to the Emperor's works; the Hand's purse. Forty carts leave Makrana
   with marble and forty-one come into Agra: the last is saltpetre. He writes everything down, at its price: two men,
   fifty rupees each; Ghazanfar, for the katar, two hundred. *Motive:* when Shah Jahan took the throne, Mukund's father
   had lent to the wrong brother and the family begged for a year. Never the losing side again. Voice:
   dry, practical, a merchant's contempt for princes.
2. **Ghazanfar, the naib-kotwal** — the next name; wrote the Rajput story and controls the watch.
3. Mir Munshi (later) — controls paperwork and audience at court.

**The turn.** Everyone knows the killers took Jafar Beg's seal, so Arman expects to find it on the Hand's papers after
the murder. In Mukund's book it is on every page *before* it, and stops there: he sealed them himself, alive. He was one
of the Iron Hand, he asked to close his account, and it was closed. Nobody says so aloud; the pages do, and then Arman
remembers what he answered. What he wanted (to clear the name) now runs straight into the truth.

**How it is written.** Everyone in a talk wants something from the other: a threat, a plea, a lie, a choice. Whoever meets
the game for the first time understands from the words alone who did what and what it costs; at most one riddle to a scene.
The men Arman kills argue back, and are right about something. What is said early returns later and hurts: "I am right
behind you." All lines, and how long one stays up: `docs/DIALOGUE.md`.

### V1 scenes (in-engine, skippable — `src/story/`)
- **Prologue** (~105 s, after Begin): the seal comes down on a road pass; the city it governed; the night walk, the
  question and what the watch wrote (`nightWalk.ts`; `night.ts` puts the sun out and lights fire baskets at the gate and in the street behind it); the loft, where Dayaram gives up the name; the
  qila; down behind Arman.
- **The pigeon** (21 s, once): from the high roof the camera flies with the bird past the gate, the drain, the skylight
  and the north wall. Each is named in the picture and then stands on the map. Reading a fort from a pigeon's flight is
  our invention, not history.
- **Meeting the mark** (~20 s, once): forty carts, forty-one; "Jafar Beg's account is still open." "Rule it off."
- **Last words** (~27 s, wherever he falls): he takes Arman for a thief, then knows his hands. Struck from above he never
  sees him: he takes him for the munshi and dictates one last entry, and Arman's "Look at me" goes unanswered. Whoever
  speaks has the picture; both men are in the first and last of the talk.
- **The report** (45 to 85 s, safehouse roof), which turns on what was done (`scripts/deeds.ts`):
  - *how he did it*: one exchange, the most telling of: the sky fell on him; the qila has lost a key; the counting-room
    has a back; nobody saw him; they saw his face;
  - *the pigeon sent*: she was home before him, and did not have to walk, crawl or climb; she goes up again in the last shot;
  - *the cells opened*: the mason who asked what was under the marble has walked here to say. "Saltpetre. Enough for a
    war." "Whose?" "That is what I asked them.";
  - *the sacks in the magazine looked into* (`game/evidence.ts`): he need not ask, he has seen it. If nobody was freed to
    explain it, Dayaram does the sum: "Then somebody has already chosen a son." These two are the only places the
    forty-first cart is explained;
  - *the clerk made to write* (once his master is dead, while the drum is already beating): without the book he brings one
    page. It says what they did; "only the book says what your father did". With the book, there is a man who will swear to it;
  - *others killed*: "Who sent you their names?" Arman has no answer;
  - *the book taken*: he reads the seal off two months and finds it gone from the third. Left behind: Dayaram has to tell
    him, and Ghazanfar is reading it tonight. The last page says the same.

### The first contract as a level (`src/game/flow.ts`)
1. **The high roof** at the west end of the bazaar: walking, crowds, climbing and free-running are taught on the way, one
   short prompt at a time, each gone once done and never shown again. The pigeon goes up; four ways in are on the map.
2. **The west road and the maidan**: people talk. Stand near them unhurried and unnoticed and they give something away
   (the havildar's key, the drain without its grating, the skylight that was taken out; in the cells, what a loose bar
   would do). What is overheard tells more than the bird could see, and says so on the map. Nothing is lost by walking past.
3. **In** by gate, wall, drain, postern or roof. What is done inside (key, cells, sacks, back door, book, the clerk's page) stays done.
4. **The palace**, quiet: the world is hushed in the counting-room.
5. **Out** (`escape.ts`). The qila does not know at once. If nobody saw it, word starts when somebody comes on the body, or
   after 18 s; then it goes outward from him at a running man's pace. The palace runs to the body, everyone else shuts his
   own part of the fort, and the men who ran after the prisoners hear last. The kettledrum over the gate keeps on, and at
   every third call the net draws in: men near him are told where he was seen, or, while nobody has seen him, only which
   part of the fort to turn over. A pigeon sent up earlier turns over the door with the fewest men round it.
6. **Home**, and a last page: seen, killed, in by, out by, overheard, time.

A fallen man goes on from the last quiet moment (high roof, maidan, inside the walls, the palace, the way out).

Hold Enter / Space (A or Menu on a pad) to skip a scene, or press Esc; `?nocutscenes` turns them off.

## 3. Versions

**V1 — smallest playable (this build).** The Kinari Bazaar, the west road and the qila. Kill Rai Mukund and escape.
- Title → prologue → high roof and pigeon → the road, listening → into the qila → strike (E) → last words → out as
  it wakes → safehouse roof → the report → complete; cut down in a fight → go on from the last quiet moment.
- Blend into crowds, guard view cones with a detection meter, climbable buildings,
  jumpable alleys and planks over the streets.

**Later (only once V1 is fun):** more investigation (tailing, forged papers), Agra Fort durbar,
Taj construction site scaffolds, Yamuna ghats, tools (smoke, coin lure, forged farman),
hiding spots, more of the Iron Hand.

## 4. Look

Grounded historical realism within browser limits: photo-scanned PBR materials (red sandstone,
lime plaster, brick, packed earth), golden-hour sun, haze, dense market life, rigged and animated
people. Mughal architecture: jharokha balconies, chhajja eaves, jali screens, chhatris.

## 5. Tech

TypeScript + Vite + Three.js. AABB collision (the city is boxes), DOM HUD, Playwright e2e with
headless WebGL. See `src/core/types.ts` for module contracts and `src/world/layout.ts` for the map.
