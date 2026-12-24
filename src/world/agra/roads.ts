// Cart roads out of the city: the suburbs and the fields both leave them clear.
import type { Vec2 } from '../layout';

/** Each a bent line with its width. */
export const TRACKS: readonly { readonly points: readonly Vec2[]; readonly width: number }[] = [
  { points: [[98, -41.5], [126, -44], [162, -34], [205, -40], [250, -28]], width: 6 },
  { points: [[-58, 136], [-59, 170], [-48, 214], [-54, 262], [-40, 330]], width: 6 },
  { points: [[70, -126], [76, -158], [62, -196], [80, -248], [70, -330]], width: 4 },
  { points: [[162, -34], [158, 20], [176, 84], [150, 150], [96, 196], [-48, 214]], width: 3.4 },
  { points: [[76, -158], [128, -132], [168, -90], [162, -34]], width: 3.4 },
];
