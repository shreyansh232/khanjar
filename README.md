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
E strike (from above: drop attack) · C let go · R restart. Xbox / standard gamepads work too.

Walls can only be climbed where there are handholds (timber posts with stone corbels).

## Develop

```sh
npm run typecheck  # TypeScript
npm test           # unit tests (Vitest)
npm run test:e2e   # full game loop in headless Chromium (Playwright), screenshots in e2e/shots/
npm run build      # static build in dist/ — deploy anywhere (Vercel, Netlify, itch.io)
```

Code map: `src/core` (contracts, collision, input) · `src/world` (map layout + visuals) ·
`src/render` · `src/characters` · `src/player` · `src/ai` · `src/game` · `src/ui`.
Design: [DESIGN.md](DESIGN.md). Asset licenses: `public/assets/*/ATTRIBUTION.md`.
