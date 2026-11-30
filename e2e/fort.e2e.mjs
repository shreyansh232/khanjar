// The fort road and the fort: walk through the gate, climb the curtain wall, walk the rampart round over
// the gatehouse, take the stairs, step onto the hall, and watch the garrison patrol and keep to its walks.
import { bootGame } from './harness.mjs';

const WEST = -Math.PI / 2;
const NORTH = 0;
const RAMPART = 14;
/** Guard indices: four in the bazaar, then the fort garrison in FORT_PATROLS order. */
const FORT = { gateSouth: 4, gateNorth: 5, rampartEast: 6, rampartNorth: 7, courtyard: 8 };

const game = await bootGame();
const { check, run, page } = game;
await game.begin();
await game.setInvulnerable(true);
const at = (x, y, z, yaw) => run(([x, y, z, yaw]) => window.__khanjar.player.teleport(x, y, z, yaw), [x, y, z, yaw]);
const guard = (i) => run((i) => {
  const g = window.__khanjar.mission.guards[i];
  return { x: g.position.x, y: g.position.y, z: g.position.z, state: g.state };
}, i);

// The road: from the bazaar's cross lane west to the gate, and through the passage into the courtyard.
await at(-26, 0, 0, WEST);
await game.waitGame(0.3);
const road = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.x < -70, 14);
check('the cross lane runs on west to the fort gate', road.x < -70 && road.y < 0.05, road);
const inside = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.x < -84, 8);
check('the gate passage leads into the courtyard', inside.x < -84 && inside.y < 0.05, inside);

// Climb the east curtain wall from the maidan.
await at(-72.8, 0, 16, WEST);
await game.waitGame(0.3);
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('Space');
await page.keyboard.down('KeyW');
await game.until((s) => s.mode === 'climb' && s.y > 4, 6);
await game.shot('fort-climb.png');
const topped = await game.until((s) => s.onRoof, 14);
for (const k of ['KeyW', 'Space', 'ShiftLeft']) await page.keyboard.up(k);
check('the outer curtain wall climbs to the wall walk', topped.onRoof && Math.abs(topped.y - RAMPART) < 0.05, topped);

// Walk the east rampart from south to north, over the gate towers and the gatehouse.
await at(-76, RAMPART, -20, NORTH);
await game.waitGame(0.3);
await run(() => {
  window.__lowest = Infinity;
  const p = window.__khanjar.player;
  const update = p.update.bind(p);
  p.update = (dt) => { update(dt); window.__lowest = Math.min(window.__lowest, p.position.y); };
});
const walked = await game.holdUntil(['ShiftLeft', 'KeyW'], (s) => s.z > 20, 14);
const lowest = await run(() => window.__lowest);
check('the wall walk runs unbroken over the gate', walked.z > 20 && lowest > RAMPART - 0.05, { walked, lowest });
await game.shot('fort-rampart.png');

// The stairs inside the north wall.
await at(-87, 0, 24.75, WEST);
await game.waitGame(0.3);
const climbedStairs = await game.holdUntil(['KeyW'], (s) => s.y > RAMPART - 0.05, 18);
check('the stairs climb to the wall walk', climbedStairs.y > RAMPART - 0.05 && climbedStairs.mode === 'ground', climbedStairs);

// The hall's plinth is two steps up.
await at(-106, 0, -9.5, NORTH);
await game.waitGame(0.3);
const plinth = await game.holdUntil(['KeyW'], (s) => s.y > 0.85, 3);
check('the hall plinth steps up', Math.abs(plinth.y - 0.88) < 0.05, plinth);

// The open world is still walled in, beyond the fort.
await at(-133, 0, 36, WEST);
await game.waitGame(0.3);
const edge = await game.holdUntil(['KeyW'], () => false, 1.5);
check('invisible walls hold the west edge of the world', edge.x >= -136, edge);

// The garrison: rampart guards patrol at height and never step off; the courtyard guard walks his round.
await at(-20, 0, 38, NORTH);
// Distance walked (sampled), not displacement: the gate sentries pace a short beat.
let last = await Promise.all(Object.values(FORT).map(guard));
const moved = last.map(() => 0);
for (let t = 0; t < 10; t++) {
  await game.waitGame(0.5);
  const now = await Promise.all(Object.values(FORT).map(guard));
  now.forEach((g, i) => { moved[i] += Math.hypot(g.x - last[i].x, g.z - last[i].z); });
  last = now;
}
const after = last;
check('fort guards patrol', moved.every((m) => m > 3), moved.map((m) => m.toFixed(1)));
check('rampart guards walk the wall walk', [FORT.rampartEast, FORT.rampartNorth].every((i) => Math.abs(after[i - 4].y - RAMPART) < 0.05),
  after.map((g) => g.y.toFixed(2)));
// Sent after a point out on the maidan, he goes as far as the wall walk (bastions jut out past the wall face) and no further.
await run((i) => window.__khanjar.mission.guards[i].alert({ x: -60, z: 2 }), FORT.rampartEast);
await game.waitGame(5);
const alerted = await guard(FORT.rampartEast);
check('an alerted rampart guard stops at the edge instead of walking off', Math.abs(alerted.y - RAMPART) < 0.05 && alerted.x > -78 && alerted.x < -71.5, alerted);

// A gate guard sees a player standing in the road before him.
await game.setInvulnerable(false);
await game.restart();
await at(-70.5, 0, -16, NORTH);
const spotted = await game.until(() => false, 4).then(() => run(() => window.__khanjar.mission.guards[4].detection));
check('gate guards notice a player in front of them', spotted > 0, spotted.toFixed(2));

check('no page errors', game.errors.length === 0, game.errors.join('\n'));
process.exit((await game.finish()) ? 1 : 0);
