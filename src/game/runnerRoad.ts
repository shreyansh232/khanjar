// The runner's road from the roof over the courtyard to the qila's gate: over the mohalla roofs and its planks, the
// bazaar roofs, the road houses and the maidan. Every leap on it is one Arman's own free-run makes.
import type { Leg } from '../ai/runner';
import { COURT } from './clerkRoad';

/** Where he stands as the chase begins: at the edge of the south wing, over the wall he went up. */
export const RUNNER_FROM = [COURT.wallFoot[0], COURT.roof.y, COURT.roof.z] as const;

export const RUNNER_ROAD: readonly Leg[] = [
  // Along the south wing, down on to the west one, up again and over the plank to the west house.
  { to: [-17, 7.8, -96.6] }, { to: [-16.35, 7.8, -95.2] }, { to: [-16.35, 7, -93.6], by: 'leap' }, { to: [-16.35, 7, -86.7] },
  { to: [-16.35, 7.4, -86.2] }, { to: [-14.4, 7.4, -82] }, { to: [-13, 7.2, -82] }, { to: [-7.5, 7.2, -82] },
  // Up the west house, over the low wall at its far corner and across the plank to the dyer's roof.
  { to: [-6.6, 6.9, -81] }, { to: [-5.4, 6.9, -79.2] }, { to: [-4.6, 7.6, -77.6], by: 'leap' }, { to: [-4.5, 7.6, -71] },
  { to: [-4.3, 6.8, -69.4], by: 'leap' }, { to: [-3.4, 6.8, -67.3] }, { to: [2.2, 6.8, -67.4] },
  { to: [4.2, 6.8, -66.4], by: 'vault', over: { near: 0.97, far: 1.24, top: 0.95 } }, { to: [6, 6.8, -65.6] },
  { to: [6, 6.75, -65] }, { to: [6, 6.75, -58] }, { to: [6, 6.6, -57.2] }, { to: [6.05, 7, -56.8] }, { to: [6.15, 7, -54.4] },
  { to: [6.3, 6.6, -52.2], by: 'vault', over: { near: 0.88, far: 1.12, top: 0.55 } },
  { to: [8, 6.6, -46.4] }, { to: [8, 6.6, -40] },
  // The bazaar: over the alley, the plank across the street, and up the step to the far houses.
  { to: [8, 6.5, -28.4] }, { to: [8, 7, -25.4], by: 'leap' }, { to: [4.4, 7, -20] }, { to: [-4.4, 7, -20] },
  { to: [-13.5, 7, -20] }, { to: [-16.8, 8, -20], by: 'leap' }, { to: [-27.6, 8, -20] }, { to: [-30.8, 7.5, -20], by: 'leap' },
  // The road houses, and down to the maidan.
  { to: [-41.6, 7.5, -21] }, { to: [-44.6, 7, -21], by: 'leap' }, { to: [-49, 7, -17.4] }, { to: [-50, 6.5, -14.4], by: 'leap' },
  { to: [-55.6, 6.5, -9.5] }, { to: [-58.4, 0, -8.4], by: 'leap' }, { to: [-66, 0, -2] }, { to: [-76, 0, 0] },
];
