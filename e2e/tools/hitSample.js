// The page's side of fightHits.mjs: moves the game on picture by picture and notes, with every picture, where the
// fighters are (fightSample.js), their arms, and what was heard of a blow.
import { Vector3 } from 'three';
import { events } from '/src/core/events.ts';
import { sample } from './fightSample.js';

/** What is heard of a blow that lands or is turned aside. */
const HEARD = ['hit', 'block', 'parry', 'guardBreak'];
const ARMS = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'];
let due = [];
let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  for (const name of HEARD) events.on(name, (event) => due.push({ name, victim: event.victim }));
}

const characterOf = (id) => {
  const { player, mission } = window.__khanjar;
  return id === 'him' ? player.character : mission.guards[Number(id.split(' ')[1])].body.character;
};

/** `count` pictures of the game: the men in each, and the blows heard during it. */
export function hitSample(count) {
  listen();
  const pictures = [];
  for (let i = 0; i < count; i++) {
    const [men] = sample(1);
    for (const man of men) {
      const { root } = characterOf(man.id);
      man.at = root.getWorldPosition(new Vector3()).toArray();
      for (const bone of ARMS) man.joints[bone] = root.getObjectByName(bone).getWorldPosition(new Vector3()).toArray();
    }
    pictures.push({ men, heard: due });
    due = [];
  }
  return pictures;
}
