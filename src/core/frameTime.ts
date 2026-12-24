/**
 * When the frame being worked on is meant for, ms. It moves on by whole beats of the screen. The clock would say when
 * this script got its turn: that swings by several ms although every picture is on time, so whatever is moved by it
 * stutters, and whoever counts late frames by it finds some that nobody could see.
 */
export function frameTime(): number {
  return beat ?? clock();
}

/** The screen's beat that everything goes by until the next one, also what is worked out after the frame has been shown. */
let beat: number | null = null;

/** Call first thing in every frame. */
export function frameBegins(): void {
  beat = clock();
}

function clock(): number {
  return Number(document.timeline.currentTime);
}
