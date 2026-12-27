// How long spoken lines stay up, by the lead's rule for all of them. Pure.

/** A line stays up long enough to be read, s. */
export const onScreen = (text: string): number => Math.max(1.6, 0.8 + 0.055 * text.length);

/** Between two speakers, s. */
export const BETWEEN = 0.3;
