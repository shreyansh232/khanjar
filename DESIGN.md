# Khanjar — Design Doc

Status: V1 (smallest playable) in progress — browser, Three.js
Setting: Agra, 1656

## 1. Premise

**Logline:** Agra, 1656. Shah Jahan is old and the court whispers that he is dying; his four sons are
already counting horsemen. Arman, son of the city's murdered subahdar, hunts the men who killed his
father — a cabal that means to profit from the coming war of succession — and finds his father's seal
in their books.

**History it stands on.** The Taj Mahal is finished and Makrana marble still rolls into Agra by the
cartload. Dara Shikoh, the favourite, keeps Agra at his father's side; Shuja governs Bengal, Murad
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

**The murder.** Three months ago, walking home from durbar by the Kinari gate, Jafar Beg was cut down
by two hired blades. They did not take his purse. The naib-kotwal (deputy chief of the city watch)
found "a Rajput katar" by the body and wrote it up as an old Deccan blood feud; the court was glad to
believe it.

**The Qasid (allies)** — an old circle of royal couriers who carry what nobody else can, run from a
pigeon loft above the Kinari Bazaar.
- **Dayaram** — the elder, forty years on the imperial post roads. Gives Arman his first name, and
  knows more about Jafar Beg than he says.
- A Sufi archivist (later) — keeps the circle's records.

**The Iron Hand (Dast-e-Ahan)** — nobles, officials and merchants of every faith who will not gamble
on one prince. Their plan is concrete: hoard grain and saltpetre now, sell to every army when the
Emperor dies, let the elder princes bleed each other, and crown the weakest — Murad, who already owes
them eleven lakh rupees. Members shown so far:
1. **Rai Mukund** — marble contractor to the Taj works; the Hand's purse. His carts go out to Makrana
   with stone and come back with saltpetre. *Motive:* when Shah Jahan took the throne, Mukund's father
   had lent to the wrong brother and the family begged for a year. Never the losing side again. Voice:
   dry, practical, a merchant's contempt for princes.
2. **Ghazanfar, the naib-kotwal** — the next name; wrote the Rajput story and controls the watch.
3. Mir Munshi (later) — controls paperwork and audience at court.

**The twist (seeded, paid off later).** Jafar Beg's seal is on every page of Mukund's ledger until the
month he died: he was one of the Iron Hand. Dayaram reveals he came to the Qasid that month wanting
out — that is why he was killed. Arman's want (clear the name) now runs straight into the truth.

### V1 scenes (in-engine, skippable — `src/story/`)
- **Prologue** (~54 s, after Begin): Agra at golden hour; the four princes; the murder after durbar
  (flashback, sepia); the naib-kotwal's Rajput story; Dayaram on the roof gives the first name; the
  camera finds Rai Mukund in the crowd and settles behind Arman.
- **Meeting the mark** (~8 s, first time he is near or in view): Mukund talks saltpetre and kotwal's men.
- **Last words** (~13 s, after the kill, in the street, slow motion): his reason, Ghazanfar's name,
  and the barb about Arman's father.
- **The ledger** (~16 s, on the safehouse roof, before the complete screen): the Iron Hand's plan,
  the father's seal, the war coming.

Hold Enter / Space (A or Menu on a pad) to skip a scene, or press Esc; `?nocutscenes` turns them off.

## 3. Versions

**V1 — smallest playable (this build).** One bazaar block. Kill Rai Mukund and escape.
- Title → prologue → stalk the target through the crowd → strike (E) → last words → escape over the
  rooftops to the safehouse → the ledger → complete; cut down in a fight → fail → restart.
- Blend into crowds, guard view cones with a detection meter, climbable buildings,
  jumpable alleys and planks over the streets.

**Later (only once V1 is fun):** investigation (eavesdropping, tailing, ledger), Agra Fort durbar,
Taj construction site scaffolds, Yamuna ghats, tools (smoke, coin lure, forged farman),
hiding spots, more of the Iron Hand.

## 4. Look

Grounded historical realism within browser limits: photo-scanned PBR materials (red sandstone,
lime plaster, brick, packed earth), golden-hour sun, haze, dense market life, rigged and animated
people. Mughal architecture: jharokha balconies, chhajja eaves, jali screens, chhatris.

## 5. Tech

TypeScript + Vite + Three.js. AABB collision (the city is boxes), DOM HUD, Playwright e2e with
headless WebGL. See `src/core/types.ts` for module contracts and `src/world/layout.ts` for the map.
