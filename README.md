# Khanjar

A third-person stealth game that runs in the browser, set in a bazaar in Agra in 1656.
Blend into the crowd, stalk the marble contractor Rai Mukund, strike, and escape across the
rooftops to the safehouse.

## Play locally

```sh
npm install
npm run dev        # open the printed URL
```

**Controls:** WASD move · Mouse look · Shift run · Shift + Space free-run · Space jump / climb ·
E or left mouse strike (from above: drop attack) · C let go · R restart. Xbox / standard gamepads work too.

**Fighting:** Arman carries a **khanjar** (dagger: kills an unaware guard in one strike, from behind, from a
crowd or from above; quick but light in an open fight) and a **talwar** (sword: the open-combat blade). Q / Y /
D-pad up switches blades — a fight draws the talwar on its own.

| Action | Keyboard / mouse | Gamepad |
| --- | --- | --- |
| Strike (3-hit chain; mash to buffer) | E / left mouse | X |
| Block (hold) | F / right mouse | LB |
| Counter-kill: strike while blocking as a blow lands | F + E | LB + X |
| Break a guard (shove) — opens blockers and the brute | G | B |
| Dodge roll (in a fight) | Space (+ direction) | A |
| Switch khanjar ↔ talwar | Q | Y / D-pad up |

Guards attack one at a time with a readable wind-up (a glint on the blade, the lock ring under him turns red).
Weakened guards die to a finisher; right after a kill, striking the next guard nearby kills him outright (a kill
streak, broken if you're hit). The heavy guard in the maroon coat can't be countered — dodge him or break his
guard. Run (guards are slower), break their line of sight for ~5 s or blend into a crowd to escape a chase.

Walls can only be climbed where there are handholds (timber posts with stone corbels).

## Develop

```sh
npm run typecheck  # TypeScript
npm test           # unit tests (Vitest)
npm run test:e2e   # full game loop in headless Chromium (Playwright), screenshots in e2e/shots/
node e2e/combat.e2e.mjs                # melee checks
node e2e/tools/filmstrip.mjs fight-counter 24 0.08   # slow-motion contact sheet of a move (see scenarios.mjs)
npm run build      # static build in dist/ — deploy anywhere (Vercel, Netlify, itch.io)
```

Code map: `src/core` (contracts, collision, input) · `src/world` (map layout + visuals) ·
`src/render` · `src/characters` · `src/player` · `src/ai` · `src/game` · `src/ui`.
Design: [DESIGN.md](DESIGN.md). Asset licenses: `public/assets/*/ATTRIBUTION.md`.
