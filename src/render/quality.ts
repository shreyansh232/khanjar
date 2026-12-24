// What each picture quality costs.
import type { Quality } from '../core/settings';

export interface QualityLevel {
  /** Pixels drawn for each point of the screen, at most. Above 1.25 a Retina screen shows hardly more, for a third more work. */
  readonly maxPixelRatio: number;
  readonly samples: number;
  readonly shadowMap: number;
  /** Contact shading in corners and creases. */
  readonly occlusion: boolean;
  /** Visible shafts of light through dusty air. */
  readonly shafts: boolean;
}

export const QUALITY: Record<Quality, QualityLevel> = {
  high: { maxPixelRatio: 1.25, samples: 4, shadowMap: 4096, occlusion: true, shafts: true },
  medium: { maxPixelRatio: 1.25, samples: 2, shadowMap: 2048, occlusion: true, shafts: false },
  low: { maxPixelRatio: 1, samples: 0, shadowMap: 1024, occlusion: false, shafts: false },
};
