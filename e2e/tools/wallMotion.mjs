// Measures what a film cannot show, frame by frame on the fort's curtain wall: how far a hand or sole on its hold slides,
// how far a hand on its hold is from it (out of reach), how far any joint jumps between two frames, and how near the
// stone his knees come.
// A limb is "on its hold" while it has its whole share of one that stays where it is.
// Usage: node e2e/tools/wallMotion.mjs [wallreach|wallhang|wallrun|wallup|wallaside|walldown|shimmy…] [seconds] [courseSpacing]
// `courseSpacing` (m) moves the wall's courses apart or together, to try reaches the fort does not have (it has 1.26).
import { bootGame } from '../harness.mjs';
import { SCENARIOS } from './scenarios.mjs';

const [name = 'wallreach', seconds = '4', spacing] = process.argv.slice(2);
const scenario = SCENARIOS[name];
const LIMBS = { handL: 'hand_l', handR: 'hand_r', footL: 'foot_l', footR: 'foot_r' };
const JOINTS = [...Object.values(LIMBS), 'calf_l', 'calf_r', 'lowerarm_l', 'lowerarm_r', 'pelvis', 'Head'];
/** A foot steps across to the climbing clip's place for this many frames after it takes over (planted.ts). */
const SETTLING = 16;

const game = await bootGame();
await game.begin();
await game.setInvulnerable(true);
await game.run(async () => {
  window.__film = await import('/e2e/tools/filmStage.js');
  await window.__film.holdClock();
});
await scenario.setup(game);
if (spacing) {
  await game.run(async (spacing) => {
    const { LEDGE_FACES } = await import('/src/world/ledges.ts');
    const [, lintel, ...courses] = LEDGE_FACES.find((f) => f.buildingId === 'fw-s1').rows;
    courses.forEach((row, i) => Object.assign(row, { y: lintel.y + spacing * (i + 1), feet: lintel.feet + spacing * (i + 1) }));
  }, Number(spacing));
}
for (const key of scenario.keys) await game.page.keyboard.down(key);
if (scenario.from) await game.run((from) => window.__film.advanceUntil(from), String(scenario.from));
else await game.run((seconds) => window.__film.advance(seconds), scenario.lead ?? 0.6);

await game.run(({ joints, release, keys }) => {
  const { player } = window.__khanjar;
  const { character } = player;
  let targets = null;
  const set = character.setLimbTargets.bind(character);
  character.setLimbTargets = (t) => { targets = t; set(t); };
  const at = new character.root.position.constructor();
  const where = (bone) => character.root.getObjectByName(bone).getWorldPosition(at).toArray();
  const letGo = release && new Function('player', `return (${release})(player)`);
  let held = true;
  window.__record = (count) => Array.from({ length: count }, () => {
    if (held && letGo?.(player)) {
      held = false;
      for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    }
    window.__film.advance(1 / 60);
    const wall = targets?.wall;
    const knees = wall && ['calf_l', 'calf_r'].map((bone) => (where(bone), at.sub(wall.face).dot(wall.normal)));
    return {
      anim: character.animator.name,
      root: player.position.toArray(),
      // What the pins gave each limb of its hold: the move's share, less for a hold out of reach.
      share: wall ? { ...wall.on } : null,
      holds: wall ? Object.fromEntries(['handL', 'handR', 'footL', 'footR'].map((k) => [k, targets[k]?.toArray()])) : null,
      knee: knees ? Math.min(...knees) : null,
      at: Object.fromEntries(joints.map((bone) => [bone, where(bone)])),
    };
  });
}, { joints: JOINTS, release: scenario.release && String(scenario.release), keys: scenario.keys });

// A scenario changes its keys between pictures of its sheet, so the recording goes picture by picture.
const every = Math.round((scenario.step ?? 0.08) * 60);
const total = Math.round(Number(seconds) * 60);
const frames = [];
for (let picture = 0; frames.length < total; picture++) {
  await scenario.during?.(game, picture);
  frames.push(...await game.run((count) => window.__record(count), Math.min(every, total - frames.length)));
}

const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const worst = () => ({ value: 0, frame: 0, anim: '' });
const note = (record, value, frame) => {
  if (value > record.value) Object.assign(record, { value, frame, anim: frames[frame].anim });
};
const slide = Object.fromEntries(Object.keys(LIMBS).map((key) => [key, worst()]));
const jump = Object.fromEntries(JOINTS.map((bone) => [bone, worst()]));
const miss = { handL: worst(), handR: worst() };
let settled = 0;
let knee = Infinity;
for (let i = 1; i < frames.length; i++) {
  const [before, now] = [frames[i - 1], frames[i]];
  settled = now.share ? settled + 1 : 0;
  if (now.knee !== null) knee = Math.min(knee, now.knee);
  // A hold the move itself carries along (a step sideways) is not one he is on.
  const stays = (key) => !now.holds?.[key] || !before.holds?.[key] || between(now.holds[key], before.holds[key]) < 1e-6;
  for (const [key, bone] of Object.entries(LIMBS)) {
    if (settled > SETTLING && before.share?.[key] === 1 && now.share[key] === 1 && stays(key)) note(slide[key], between(now.at[bone], before.at[bone]), i);
  }
  for (const key of ['handL', 'handR']) {
    if (now.share?.[key] === 1 && stays(key)) note(miss[key], between(now.at[LIMBS[key]], now.holds[key]), i);
  }
  for (const bone of JOINTS) {
    // Beyond what the whole body moved.
    const moved = now.at[bone].map((v, k) => v - (now.root[k] - before.root[k]));
    note(jump[bone], between(moved, before.at[bone]), i);
  }
}
const line = ([key, { value, frame, anim }], unit, scale) => `  ${key.padEnd(11)} ${(value * scale).toFixed(1)} ${unit} (frame ${frame}, ${anim})`;
// Both hands off the wall: the longest such moment.
let off = 0;
let longestOff = 0;
for (const { share } of frames) {
  off = share && share.handL < 0.5 && share.handR < 0.5 ? off + 1 : 0;
  longestOff = Math.max(longestOff, off);
}
console.log(`${name}${spacing ? ` (courses ${spacing} m apart)` : ''}: ${frames.length} frames, anims ${[...new Set(frames.map((f) => f.anim))].join(' ')}`);
console.log(`worst slide of a limb on its hold, one frame:\n${Object.entries(slide).map((e) => line(e, 'mm', 1000)).join('\n')}`);
console.log(`furthest a hand on its hold is from it:\n${Object.entries(miss).map((e) => line(e, 'mm', 1000)).join('\n')}`);
console.log(`worst one-frame jump of a joint, past the body's own move:\n${Object.entries(jump).map((e) => line(e, 'cm', 100)).join('\n')}`);
console.log(`longest moment with neither hand on the wall: ${Math.round((longestOff / 60) * 1000)} ms`);
console.log(`nearest a knee came to the stone: ${(knee * 100).toFixed(1)} cm`);
if (game.errors.length) console.log(`errors in the page:\n${game.errors.join('\n')}`);
await game.finish();
