// How a film or a measure of a fight is set up.

/**
 * A fight on the open street south of the bazaar: the player at (0, -32) facing north, guard `index` `gap` m ahead
 * facing him and provoked. `passive` stops him attacking; `defend` forces his block/dodge roll.
 */
export async function faceOff(g, index, { gap = 2.2, passive = false, defend = 0.999, x = 0 } = {}) {
  await g.teleport(0, 0, -32);
  await g.run(({ index, gap, passive, defend, x }) => {
    const { mission } = window.__khanjar;
    const guard = mission.guards[index];
    guard.position.set(x, 0, -32 + gap);
    guard.faceToward({ x: 0, z: -40 }, 100);
    guard.fighter.rand = () => defend;
    if (passive) guard.fighter.beginAttack = () => false;
    else delete guard.fighter.beginAttack; // back to the class method after an earlier passive scene
    guard.provoke({ x: 0, z: -32 });
  }, { index, gap, passive, defend, x });
}
