# Khanjar — Design Doc

Status: V1 (smallest playable) in progress — browser, Three.js
Setting: Agra, 1656

## 1. Premise

**Logline:** 1656 Agra. The son of a murdered Mughal governor hunts his father's killers through
bazaar, fort and construction site — and uncovers a secret cabal steering the coming war of
succession between Dara Shikoh and Aurangzeb.

**Pillars**
1. Social stealth over brute combat — blend into crowds, read patrols, strike once.
2. Investigation → assassination loop.
3. Order vs freedom, never Hindu vs Muslim — every faith on every side.

Everything here is original. No names, factions, lore, UI or iconography borrowed from other games.

## 2. Cast

**Arman** — early 20s, son of Agra's subahdar. Persian/Hindavi, court manners, shamsher training,
not yet a killer. His rank opens doors (durbar, overseer's tent, merchant haveli).

**The Qasid circle (allies)** — an old network of royal messengers who carry secrets nobody else
can. They run a safehouse haveli above the bazaar.
- An aging qasid (runner-spy) — teaches rooftops and tailing.
- A Sufi archivist — keeps the circle's records.

**The Iron Hand (antagonists)** — eight nobles, officials and merchants of different faiths who
exploit the succession crisis to crown a ruler they can steer. MVP shows three:
1. Mir Munshi — controls paperwork and audience.
2. The Kotwal's deputy — controls the city watch.
3. Rai Mukund, marble contractor — money and access to the Taj works; funds both princes.

Arman's father found the contractor's ledger and was murdered, staged as Rajput revenge.

## 3. Versions

**V1 — smallest playable (this build).** One bazaar block. Kill Rai Mukund and escape.
- Title → stalk the target through the crowd → strike (E) → escape over the rooftops to the
  safehouse → complete; caught by a guard → fail → restart.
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
