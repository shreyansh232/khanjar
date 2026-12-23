# World asset attribution

Surfaces are from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (no attribution required; credited here anyway).

Changes to all of them: resized to 512-2048 px, ambient occlusion multiplied into the colour, brightness raised so
eight bits hold it well (contrast raised for `ashlar` and `limewash`, lowered for `marble`), and packed as WebP:
`<name>_c` is colour, `<name>_n` holds the OpenGL normal's x and y in red and green and roughness in blue.

| Files (`<name>_{c,n}.webp`) | Used for | Source | Author(s) |
|---|---|---|---|
| `ashlar` | dressed stone: fort, trims, houses | https://polyhaven.com/a/sandstone_blocks_08 | Rob Tuytel |
| `rubble` | weathered courses in dressed stone | https://polyhaven.com/a/medieval_blocks_03 | Rob Tuytel |
| `slabs` | street and guardroom paving | https://polyhaven.com/a/stone_pavers | Amal Kumar |
| `limewash` | plaster, small painted things | https://polyhaven.com/a/white_plaster_02 | Rob Tuytel |
| `brick` | brick walls, brick under plaster | https://polyhaven.com/a/medieval_red_brick | Rob Tuytel |
| `earth` | packed earth | https://polyhaven.com/a/dirt_floor | eye-candy.xyz |
| `gravel` | stony patches in earth | https://polyhaven.com/a/brown_mud_dry | Rob Tuytel |
| `planks` | boards: stalls, shutters, carts | https://polyhaven.com/a/dark_wooden_planks | Amal Kumar |
| `timber` | posts and furniture | https://polyhaven.com/a/wood_table_worn | Dimitrios Savva, Rico Cilliers |
| `weave` | cloth | https://polyhaven.com/a/rough_linen | colormass, Rico Cilliers |
| `sacking` | sacks, awning canvas | https://polyhaven.com/a/hessian_230 | colormass, Rico Cilliers |
| `iron` | iron and brass | https://polyhaven.com/a/rusty_metal_02 | Rob Tuytel |
| `thatch` | thatch and straw | https://polyhaven.com/a/thatch_roof_angled | Rob Tuytel, Dimitrios Savva |
| `turf` | lawns, hedges | https://polyhaven.com/a/leafy_grass | Charlotte Baglioni |
| `bark` | tree trunks | https://polyhaven.com/a/bark_brown_02 | Rob Tuytel |
| `tiles` | terracotta floors | https://polyhaven.com/a/patio_tiles | Dario Barresi |
| `leather` | leather | https://polyhaven.com/a/brown_leather | Rob Tuytel |
| `marble` | marble | https://ambientcg.com/a/Marble012 | Lennart Demes |

`plants.glb` (trees, palms, shrubs, flowers, grass), `leaves.webp` (sprigs, fronds and flowers) and `ripples.webp` (water)
are original, grown and drawn by scripts written for this game.
Jali lattice, carpets, dust and noise are drawn at runtime (`src/world/canvasTextures.ts`, `src/world/surfaces.ts`).

## Sky

`sky_4k.webp` is [Kloppenheim 06 (Pure Sky)](https://polyhaven.com/a/kloppenheim_06_puresky) by Greg Zaal and
Jarod Guest, Poly Haven, CC0 1.0. Changes: turned so its sun is in the middle, cut a little below the horizon, and
stored log-encoded (`log2(1 + 8x) / 7`) in eight bits.

## Animals

`beasts.glb` holds four models, each licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) by its author on
Sketchfab. Changes to all: other parts and extra maps removed, simplified, turned, scaled to life and re-packed.

| In the file | From | Author | Further changes |
|---|---|---|---|
| `camel` | [camel](https://sketchfab.com/3d-models/camel-44ef2ea4b50a49e395e5e3ebbdc99f98) | omarme37 | - |
| `elephant` | [Asian Elephant](https://sketchfab.com/3d-models/asian-elephant-005e3725b8d9484e94a71aeb9495aea6) | Dhruvin743 | skin brightened; saddle cloth cut from its own back |
| `zebu` | [Cow](https://sketchfab.com/3d-models/cow-99d333e3b4e4470a8d7d38436489c001) | Josué Boisvert | made a humped bullock: patches bleached, hump, dewlap and horns added |
| `horse` | [Animated Rigged Horse With Saddle](https://sketchfab.com/3d-models/animated-rigged-horse-with-saddle-b08743c2c4734fb98a4e0a2f5767c318) | Ayan | body only, standing pose, recoloured; saddle cloth cut from its own back |
