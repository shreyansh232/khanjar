# Khanjar

A third-person stealth game that runs in the browser, set in a bazaar in Agra in 1656.
Blend into the crowd, stalk the marble contractor Rai Mukund, strike, and escape across the
rooftops to the safehouse.

West of the bazaar, the cross lane runs on as a paved road past more houses and an open maidan to a red
sandstone **fort**: climb its curtain walls (or take the stairs inside), walk the rampart all the way round over
the bastions and the gatehouse, and slip past the garrison at the gate, on the walls and in the courtyard.

## Play locally

```sh
npm install
npm run dev        # open the printed URL
```

**Controls:** WASD move · Mouse look · Shift run · Space jump / climb · E or left mouse strike (from above: drop
attack) · C creep / let go · X whistle · R restart. Xbox / standard gamepads work too (A jump, B let go, RT run, X strike).

**Parkour** (modelled on the genre's free-run split, mechanics only; see `docs/PARKOUR_RESEARCH.md`):
- **Shift alone** is enough for what his hands can reach at a run: a cart, a stall by the lip of its awning, a roof up to
  1.9 m higher. He takes the edge, pulls, plants a foot on top and runs on.
- **Free-run up — Shift + Space** (gamepad RT + A): run at anything and flow over it. Vaults carts and stalls,
  scrambles up facades hand over hand without stopping (the next reach starts before the last one settles),
  mantles the parapet and walks on across the roof, leaps roof gaps, catches ledges in mid-air.
- **Free-run down — Shift + C** (gamepad RT + B): walk to a roof edge and lower over the parapet into a hang,
  then keep Shift + C held to climb down fast and drop clear at the bottom. At an edge with no ledges it steps off
  and rolls out of the drop. Drops over ~4 m end in a landing roll (smaller ones too while free-running down).
- **Creep — C** on the ground (gamepad B), and C again to rise: slow and low, the watch aims at your crouched chest
  and is slower to know you, and your feet are quieter. No crowd hides a man who creeps.
- **Noise, straw — X, E** in the fort: running, a hard landing or a knife on stone turns the nearest guards who hear
  it, and they go to look; a soft whistle (X, D-pad left) draws them on purpose. E gets down into a heap of straw,
  where nobody sees him who did not see him go in, and takes a man from inside it.
- **Goods in front of a wall** are no obstacle: Space takes him up onto them and, still held, on up the wall.
- **On a wall:** W (into the wall) or Space climbs, A / D shimmy along the ledge and round building corners,
  S (away from the wall) climbs down. **Space while holding A / D leaps** across a gap (past a balcony) to the next
  hold, or throws you off sideways when there is none; **S + Space** kicks off backwards; **C** lets go.

**Fighting:** Arman carries a **khanjar** (dagger: kills an unaware guard in one strike, from behind, from a
crowd or from above; quick but light in an open fight) and a **talwar** (sword: the open-combat blade). Q / Y /
D-pad up switches blades — a fight draws the talwar on its own.

| Action | Keyboard / mouse | Gamepad |
| --- | --- | --- |
| Strike (3-hit chain; press again during a cut for the next) | E / left mouse | X |
| Block (hold) | F / right mouse | LB |
| Counter: strike while blocking as a blow lands | F + E | LB + X |
| Break a guard (shove) — opens blockers and the brute | G | B |
| Dodge roll (in a fight) | Space (+ direction) | A |
| Switch khanjar ↔ talwar | Q | Y / D-pad up |
| Throw a knife (soft-locks the victim nearest the camera line; E picks knives back up) | T | RB |
| Roll away from arrows (while an archer draws or an arrow flies; Space rolls then too) | V | D-pad down |

**The first contract, "Forty-one carts"** (10 to 15 minutes): send the pigeon up from the high roof, find Mukund's clerk in
the bazaar and follow him unseen, lift the gate pass, run down the man who saw it over the roofs, and walk into the qila
among the porters with a load on your shoulder. Inside, see what came in under the marble, get the word for the second wall,
and find out which of two men is Rai Mukund. Then out past the captain of the gate, lose the hunt, and home. Only dying
stops it; being seen, losing the clerk or the runner makes what follows harder. Other ways in: the curtain wall, the postern
(the havildar's key), the culvert under the south wall. Optional: the cells, the daftar's back door, Mukund's book.
Its steps: `docs/FIRST_MISSION.md`; every line spoken: `docs/DIALOGUE.md`.

**Archers** (the fort's ramparts and gate towers) stand off once they hunt you: they draw for about a second (the bow
comes up, a glint on the arrow, a creak) and loose a real arrow with gravity and lead — sprint sideways, roll (V),
or break line of sight and it misses; arrows stick in walls and fade. Closer than 6 m they back off, then fight
weakly. **Throwing knives**: you carry 3 (max 5, shown under the vigour bar); an unaware guard or archer dies to
one throw, an alerted one is badly hurt; knives lie where they land, so walk over them (or press E) to take them
back, and knife caches in the fort's outer ward refill the kit. The round **mini-map** (top right) turns with the
camera: guards are blue (calm), amber (suspicious) or red (hunting), archers are diamonds, the star is your mark.

**Fighting:** Arman faces the man he has locked and steps round him; push toward another man to lock him instead. Guards
circle, feint and attack one at a time, turn and turn about, with a readable wind-up (a glint on the blade, the lock
ring under him turns red). While you cut at one, the blow comes from another. In the last fifth of a second he is
committed: step aside and he misses. A block raised early turns a blow away; one raised just before it lands (0.2 s) is
a **perfect parry**: it flashes and rings, leaves him reeling, and a counter out of it kills. A counter out of an early
block wounds him badly and leaves him open for one more cut. You can dodge out of a swing at any time and block once
your blade has landed. Guards who keep their blade up are battered down by blow after blow, or opened at once with a
shove. Weakened guards die to a finisher. They also learn: cut after cut without a pause and, when others stand beside
him, a man soon blocks nearly all of them and answers each block with a quick cut of his own. Strike in short strings,
then wait for his blow. Your own guard is not endless either: the third blow in a row you merely hold off, without a
parry, breaks it.

**Kill streaks are earned:** a counter-kill or a kill nobody saw coming opens one, and then your next strike on a man
close by and in front kills outright. It ends after 3 s, when you are hit, or when another guard starts his attack. The
heavy guard in the maroon coat can't be countered — dodge him or break his guard; when he falls, the others hang back
for a moment. **Falls** beyond about 4 m hurt and buckle your knees, and one from the fort's top kills; land running to
roll out of it, come down with Shift + C, or land on hay. Run (guards are slower), break their line of sight for ~5 s or
blend into a crowd to escape a chase.

Walls can only be climbed where there are handholds: the stone sunshade and string courses on street and lane
facades, and the drip course and string courses on the fort's outer walls. Alley walls, outer walls and the
bastions are bare.

## Develop

```sh
npm run typecheck  # TypeScript
npm test           # unit tests (Vitest)
npm run test:e2e   # full game loop in headless Chromium (Playwright), screenshots in e2e/shots/
node e2e/arrival.e2e.mjs               # a first visit to a production build over a slow line, and one whose line breaks
node e2e/combat.e2e.mjs                # melee checks
node e2e/fort.e2e.mjs                  # the fort road, walls, rampart, stairs and garrison
node e2e/tools/tour.mjs [outDir]       # fixed-camera screenshots of the world for visual review
node e2e/tools/filmstrip.mjs wallreach             # films a move (scenarios.mjs): contact sheet and mp4s, real and quarter speed
                                       # the tool holds the game's clock, hides HUD, town and crowd (--world keeps them)
node e2e/tools/compare.mjs wallreach <todayDir> <newDir>  # two such films of one move side by side, today's beside the new
node e2e/tools/wallMotion.mjs wallreach 4 1.4       # millimetres: hands and soles sliding or out of reach, jumps, knees
node e2e/tools/coldstart.mjs dist      # what a first visit over 20 Mbit/s fetches, how long it waits, and what the graphics card holds
                                       # its shaders are new to the machine, as a player's are; --warm keeps those the system knows
npm run build      # static build in dist/ — deploy anywhere (Vercel, Netlify, itch.io)
```

Installing a browser for the tests: always set `PLAYWRIGHT_SKIP_BROWSER_GC=1`, or Playwright's installer also deletes every browser in the shared cache that no registered Playwright copy asks for.

Code map: `src/open.ts` (the way in: title page first, then the game) · `src/core` (contracts, collision, input) · `src/world` (map layout + visuals) ·
`src/render` · `src/characters` · `src/player` · `src/ai` · `src/game` · `src/ui`.
Design: [DESIGN.md](DESIGN.md). Asset licenses: `public/assets/*/ATTRIBUTION.md`, `src/ui/fonts/ATTRIBUTION.md`.
