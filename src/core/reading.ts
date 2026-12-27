// How long a spoken line needs on screen, so that nobody has to hurry over it.

const LEAST = 1.6;
const SETTLE = 0.8;
const PER_CHARACTER = 0.055;
/** Left between one speaker and the next, s. */
export const BETWEEN_SPEAKERS = 0.3;

export const readingSeconds = (text: string): number => Math.max(LEAST, SETTLE + PER_CHARACTER * text.length);
