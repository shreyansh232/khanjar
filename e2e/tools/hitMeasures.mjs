// The arithmetic of fightHits.mjs on the pictures hitSample.js took.

/** How thick a body is round the lines between its joints, m. */
const FLESH = [
  ['trunk', 'pelvis', 'neck_01', 0.13], ['head', 'Head', 'Head', 0.1],
  ['left thigh', 'thigh_l', 'calf_l', 0.075], ['right thigh', 'thigh_r', 'calf_r', 0.075],
  ['left shin', 'calf_l', 'foot_l', 0.05], ['right shin', 'calf_r', 'foot_r', 0.05],
  ['left arm', 'upperarm_l', 'lowerarm_l', 0.05], ['right arm', 'upperarm_r', 'lowerarm_r', 0.05],
  ['left forearm', 'lowerarm_l', 'hand_l', 0.04], ['right forearm', 'lowerarm_r', 'hand_r', 0.04],
];
/** Points looked at along a blade, from its grip to its tip. */
const ALONG = 20;

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const length = (a) => Math.sqrt(dot(a, a));
const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const points = ([grip, tip]) => Array.from({ length: ALONG + 1 }, (_, k) => between(grip, tip, k / ALONG));

/** The nearest the blade comes to his flesh, m (0: it is in him), and the part of him that is. */
function nearest(blade, joints) {
  let best = { gap: Infinity };
  for (const point of points(blade)) {
    for (const [part, a, b, radius] of FLESH) {
      const along = sub(joints[b], joints[a]);
      const t = Math.min(1, Math.max(0, dot(sub(point, joints[a]), along) / (dot(along, along) || 1)));
      const gap = Math.max(0, length(sub(point, between(joints[a], joints[b], t))) - radius);
      if (gap < best.gap) best = { gap, part };
    }
  }
  return best;
}

/** The nearest two blades come to each other, m. */
const apart = (one, other) => Math.min(...points(one).flatMap((a) => points(other).map((b) => length(sub(a, b)))));

/** Who struck whom: a parry is heard of the guard whose blade was turned, everything else of the man it met. */
function strikerAndStruck(men, heard) {
  const him = men.find((man) => man.id === 'him');
  const [guard] = men.filter((man) => man !== him).sort((a, b) => length(sub(a.at, him.at)) - length(sub(b.at, him.at)));
  return heard.name === 'parry' || heard.victim === 'player' ? [guard, him] : [him, guard];
}

const cm = (metres) => (metres * 100).toFixed(0);

/** A line for every blow: from the striker's blade to the man, and between the blades where one met the other. */
export function judgeHits(pictures) {
  return pictures.flatMap(({ men, heard }, picture) => heard.map((blow) => {
    const [striker, struck] = strikerAndStruck(men, blow);
    if (!striker.blade) return `${picture} ${blow.name}: no blade out`;
    const { gap, part } = nearest(striker.blade, struck.joints);
    const met = blow.name !== 'hit' && struck.blade ? `, blade to blade ${cm(apart(striker.blade, struck.blade))} cm` : '';
    return `${String(picture).padStart(3)} ${blow.name.padEnd(10)} ${striker.id} -> ${struck.id}: blade to body ${cm(gap)} cm (${part})${met}`;
  }));
}
