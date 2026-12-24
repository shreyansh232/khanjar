/**
 * When the frame being worked on is meant for, ms. It moves on by whole beats of the screen. The clock would say when
 * this script got its turn: that swings by several ms although every picture is on time, so whatever is moved by it
 * stutters, and whoever counts late frames by it finds some that nobody could see.
 */
export function frameTime(): number {
  return Number(document.timeline.currentTime);
}
