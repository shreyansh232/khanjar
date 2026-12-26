// The arithmetic of fightMotion.mjs on the pictures fightSample.js took.
const RATE = 60;
/** A pose is held while no joint has moved this far from where it was, m. */
const MOVED = 0.01;
/** A foot is on the ground within this of its lowest, rising or falling no faster than this (m, m/s). */
const DOWN = 0.012;
const SETTLED = 0.12;
/** How thick a body is round the lines between its joints, m. */
const FLESH = [['pelvis', 'neck_01', 0.13], ['Head', 'Head', 0.1], ['thigh_l', 'calf_l', 0.075], ['thigh_r', 'calf_r', 0.075]];
const HAND = 0.02;

const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const length = (a) => Math.sqrt(dot(a, a));
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0;

function held(pictures) {
  let longest = 0;
  for (let from = 0; from < pictures.length; from++) {
    let to = from + 1;
    const still = (now) => Object.keys(now.own).every((joint) => length(sub(now.own[joint], pictures[from].own[joint])) < MOVED);
    while (to < pictures.length && still(pictures[to])) to++;
    longest = Math.max(longest, to - 1 - from);
  }
  return longest / RATE;
}

/** How far each stay of a foot on the ground drifts from where it began, m. */
function slides(pictures) {
  const drifts = [];
  for (const ball of ['ball_l', 'ball_r']) {
    const lowest = percentile(pictures.map((p) => p.joints[ball][1]), 0.02);
    let from = null;
    let drift = 0;
    pictures.forEach((p, i) => {
      const at = p.joints[ball];
      const rise = i ? Math.abs(at[1] - pictures[i - 1].joints[ball][1]) * RATE : 0;
      if (at[1] < lowest + DOWN && rise < SETTLED) {
        from ??= at;
        drift = Math.max(drift, Math.hypot(at[0] - from[0], at[2] - from[2]));
      } else if (from) {
        drifts.push(drift);
        from = null;
        drift = 0;
      }
    });
    if (from) drifts.push(drift);
  }
  return drifts;
}

function knees({ joints }) {
  return ['l', 'r'].map((side) => {
    const thigh = sub(joints[`calf_${side}`], joints[`thigh_${side}`]);
    const shin = sub(joints[`foot_${side}`], joints[`calf_${side}`]);
    return (Math.acos(Math.min(1, dot(thigh, shin) / length(thigh) / length(shin))) * 180) / Math.PI;
  });
}

/** How deep `point` is in any of `bodies`, m (0: in none). */
function depth(point, bodies) {
  let deepest = 0;
  for (const { joints } of bodies) {
    for (const [a, b, radius] of FLESH) {
      const along = sub(joints[b], joints[a]);
      const t = Math.min(1, Math.max(0, dot(sub(point, joints[a]), along) / (dot(along, along) || 1)));
      deepest = Math.max(deepest, radius - length(sub(point, joints[a].map((v, i) => v + along[i] * t))));
    }
  }
  return deepest;
}

function through(pictures, id) {
  let blade = 0;
  let hands = 0;
  let deepest = 0;
  for (const picture of pictures) {
    const own = picture.find((m) => m.id === id);
    if (own.blade) {
      const [grip, tip] = own.blade;
      // From a hand's breadth up the blade, clear of the fist that holds it.
      const points = Array.from({ length: 9 }, (_, i) => grip.map((v, k) => v + (tip[k] - v) * (0.2 + i * 0.1)));
      const inside = Math.max(...points.map((point) => depth(point, picture)));
      if (inside > 0) blade++;
      deepest = Math.max(deepest, inside);
    }
    if (['hand_l', 'hand_r'].some((hand) => depth(own.joints[hand], picture) > HAND)) hands++;
  }
  return { blade, hands, deepest };
}

/** One line for each man in the scene. */
export function judge(pictures) {
  return pictures[0].map(({ id }) => {
    const own = pictures.map((p) => p.find((m) => m.id === id)).filter((m) => m?.alive);
    const drifts = slides(own);
    const bends = own.flatMap(knees);
    const { blade, hands, deepest } = through(pictures.filter((p) => p.some((m) => m.id === id)), id);
    const mean = bends.reduce((a, b) => a + b, 0) / bends.length;
    return `${id.padEnd(8)} held ${held(own).toFixed(2)} s | slide worst ${(Math.max(0, ...drifts) * 100).toFixed(1)}`
      + ` p95 ${(percentile(drifts, 0.95) * 100).toFixed(1)} cm (${drifts.length} stays) | knee ${mean.toFixed(0)}`
      + ` (${percentile(bends, 0.05).toFixed(0)}..${percentile(bends, 0.95).toFixed(0)}) | blade ${blade} (${(deepest * 100).toFixed(0)} cm)`
      + ` hands ${hands} of ${pictures.length}`;
  });
}
