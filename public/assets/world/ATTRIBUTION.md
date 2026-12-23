# World asset attribution

All textures below are from [Poly Haven](https://polyhaven.com), released under
**CC0 1.0** (public domain, no attribution required; credited here anyway).
Downloaded as the 1k JPG set (`diff` albedo, `nor_gl` OpenGL normal, `arm` AO/roughness/metal).
Files are unmodified.

| Files (`<id>_{diff,nor_gl,arm}_1k.jpg`) | Used for | Source | Author(s) |
|---|---|---|---|
| `red_sandstone_wall` | sandstone walls, trims, fort, gate | https://polyhaven.com/a/red_sandstone_wall | Amal Kumar |
| `white_plaster_rough_02` | limewashed plaster walls, roof terraces | https://polyhaven.com/a/white_plaster_rough_02 | Rob Tuytel |
| `red_brick_plaster_patch_02` | lakhori-brick walls | https://polyhaven.com/a/red_brick_plaster_patch_02 | Rob Tuytel |
| `red_sandstone_pavement` | main street paving | https://polyhaven.com/a/red_sandstone_pavement | Amal Kumar |
| `dry_ground_01` | packed earth lanes, alleys, outskirts | https://polyhaven.com/a/dry_ground_01 | Rob Tuytel |
| `weathered_brown_planks` | timber: stalls, shutters, planks, carts | https://polyhaven.com/a/weathered_brown_planks | Dimitrios Savva, Rico Cilliers |

License: https://creativecommons.org/publicdomain/zero/1.0/

Procedural textures (jali lattice, carpet weave, dust) are drawn at runtime in
`src/world/canvasTextures.ts`.

## Sky

`sky_4k.webp` is [Kloppenheim 06 (Pure Sky)](https://polyhaven.com/a/kloppenheim_06_puresky) by Greg Zaal and
Jarod Guest, Poly Haven, CC0 1.0. Changes: turned so its sun is in the middle, cut a little below the horizon, and
stored log-encoded (`log2(1 + 8x) / 7`) in eight bits.
