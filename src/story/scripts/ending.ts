// The report, on the safehouse roof, told by what was done on the way. Dayaram has the pigeon back, and heard one thing
// about the evening, whichever way it went. He asks after one thing more, the man at the desk, the gate or the runner’s
// letter, and after anyone else who died unless he has already had to speak of Nathu’s death. If Arman opened the cells, one of those he let out has walked here to say
// what was under the marble; if he has seen it himself, he knows. Then the book (endingBook.ts): Jafar Beg's seal was
// not stolen to be put on those pages, because it is on them while he lived and stops when he died.
import { makePigeon } from '../../game/pigeon';
import type { WayIn } from '../../game/places';
import { SIZE } from '../operator';
import type { Scene, Shot, ShotSource, Vec2 } from '../types';
import { rumour, type Deeds, type Rumour } from './deeds';
import { theBook } from './endingBook';
import { alone, arman, ARMAN, armanToMason, elder, ELDER, LEAD, mason, MASON, onTheRoof, ROOF_Y, TAIL, together, unanswered } from './roof';
import { facingToward, SEED, SPEAKER } from './shared';
import type { StoryRefs } from './refs';
import { spoken } from './spoken';

/** Toward the qila, over the parapet. */
const QILA: Vec2 = [-110, 0];

/** The bird went over what he had to go through. */
const SHE_DID_NOT: Record<WayIn, string> = {
  gate: 'She did not have to look a sentry in the eye.', drain: 'She did not have to crawl through a drain.',
  wall: 'She did not have to climb a fort.', postern: 'She did not have to steal a key.', skylight: 'She did not have to fall through a roof.',
};
const RUMOURS: Record<Rumour, readonly [elder: string, arman: string]> = {
  sky: ['The whole bazaar says the sky fell on Rai Mukund.', 'The sky had help.'],
  key: ['The havildar swears a ghost took his keys.', 'Let him swear. I still have them.'],
  backDoor: ['They swear nobody went in by the front.', 'I did not use the front.'],
  silence: ['They beat that drum for an hour, and never learned for whom.', 'Good. Let them wonder.'],
  drum: ['The whole city heard that drum. It was beating for you.', 'They saw my face. Let them remember it.'],
};

/** What the bazaar already says; after a word about the bird, if she was sent and there is time for her. */
function meet({ pigeon, wayIn, freed, sacks, ...how }: Deeds): Shot[] {
  const [said, answered] = RUMOURS[rumour(how)];
  // With the mason or the sacks still to come the report is long enough without her.
  if (!pigeon || freed || sacks) return [{ ...together(0.8, [['elder', said], ['arman', answered]]), ...onTheRoof }];
  return [
    { ...together(0.8, [['elder', 'The bird was home before you. I was beginning to worry.'], ['arman', SHE_DID_NOT[wayIn ?? 'gate']]]), ...onTheRoof },
    elder(said),
    arman(answered),
  ];
}

const nathuDied = (): Shot[] => [
  elder('The man at the desk was called Nathu. He sold sherbet. He had four daughters.'),
  arman('He was wearing Mukund’s coat.'),
  elder('And that was enough for you?'),
  unanswered(),
];

const nathuLived = (): Shot[] => [
  elder('There is a man downstairs with four daughters and a jar of sherbet. He says you told him to go home.'),
  arman('I did.'),
  elder('He says this is safer.'),
];

const byTheGate = (): Shot[] => [
  elder('They let you in by the front gate?'),
  arman('On his seal. The sentry saw his face in mine.'),
  elder('Then one honest man in Agra still remembers him.'),
];

const theLetter = (): Shot[] => [
  arman('Mukund was warned. His runner carried this.'),
  elder('I know this hand. Ghazanfar. He wrote your father’s murder, and called it a report.'),
];

/** One thing only of the man at the desk, the gate and the letter: the first of them there is, in that order. */
function news({ nathuMet, nathuDead, pass, letter }: Deeds): Shot[] {
  if (nathuMet) return nathuDead ? nathuDied() : nathuLived();
  if (pass) return byTheGate();
  return letter ? theLetter() : [];
}

/** Anyone else who only stood in the way. Not on top of Nathu: two reproaches in one talk weaken each other. */
function others({ bystanders, nathuDead }: Deeds): Shot[] {
  if (nathuDead || bystanders <= 0) return [];
  return [elder('There were others tonight. Men who only stood in your way. Did you learn their names?'), unanswered()];
}

/** The mason from the cells. What he has to tell, Arman may have seen. */
function visitor(sacks: boolean): Shot[] {
  const found = spoken(LEAD, [[SPEAKER.elder, 'Someone came to find you. He says you opened a door.']]);
  const seconds = found.end + TAIL;
  return [
    {
      duration: seconds, lines: found.lines,
      cast: [
        { id: 'mason', role: 'civilian', seed: SEED.mason, at: MASON, y: ROOF_Y, facing: facingToward(MASON, ARMAN), look: 'arman', anims: [{ t: 0, anim: 'idle' }] },
        { id: 'elder', facing: facingToward(ELDER, MASON), look: 'mason' },
        { id: 'arman', facing: facingToward(ARMAN, MASON), look: 'mason' },
      ],
      camera: (op) => op.single('elder', { size: SIZE.medium, seconds, with: 'mason' }),
    },
    { ...mason('I asked what was under the marble. They locked me up for eleven days, so that I would forget.'), cast: [{ id: 'mason', anims: [{ t: 0.2, anim: 'talk' }] }] },
    { ...armanToMason(sacks ? 'Saltpetre. I saw it.' : 'And what was it?'), cast: [{ id: 'mason', anims: [{ t: 0, anim: 'idle' }] }] },
    mason(sacks ? 'Then you know, huzoor. Gunpowder for a war.' : 'Saltpetre, huzoor. Gunpowder for a war.'),
    armanToMason('Whose war?'),
    mason('Everyone’s. They are selling to all four princes.'),
    // At the cut he is past the lens and on his way: the two of them are as alone as Dayaram says.
    {
      ...together(1.2, [['elder', 'Nobody was here tonight but you and I. Remember that.']]),
      cast: [{ id: 'mason', at: [23.4, 32.9], y: ROOF_Y, walkTo: [26.4, 30.6], walkTime: 2.6, look: null, anims: [{ t: 0, anim: 'walk' }] }, ...alone!],
    },
  ];
}

/** He has seen the sacks, and nobody is there to explain them. */
const underTheMarble = (): Shot[] => [
  arman('There was saltpetre under the marble. Sacks of it, to the roof.'),
  elder('Gunpowder. How much?'),
  arman('Enough for a war.'),
  elder('The Emperor still breathes, and they are already selling his funeral.'),
];

function onTheMarble({ freed, sacks }: Deeds): Shot[] {
  if (freed) return visitor(sacks);
  return sacks ? underTheMarble() : [];
}

function lastWord(book: boolean, page: boolean): string {
  if (!book) return 'Take that book from Ghazanfar. And then his name.';
  return `What he died trying to do. ${page ? 'And this time there is a witness.' : 'Ghazanfar is next.'}`;
}

/** From behind them, over the roofs to the qila. The bird goes up from Dayaram's hands and back the way she came. */
function last({ book, page, pigeon }: Deeds, fly: ((t: number) => void) | null): Shot {
  const turned = { y: ROOF_Y, look: [QILA[0], 10, QILA[1]] as const, anims: [{ t: 0, anim: 'idle' as const }] };
  const { lines, end } = spoken(LEAD, [[SPEAKER.elder, 'What will you do now?'], [SPEAKER.arman, lastWord(book, page)]]);
  const seconds = end + 1.4;
  return {
    duration: seconds,
    lines,
    fadeOut: 1.2,
    cast: [{ id: 'arman', at: ARMAN, facing: facingToward(ARMAN, QILA), ...turned }, { id: 'elder', at: ELDER, facing: facingToward(ELDER, QILA), ...turned }],
    camera: [
      { t: 0, pos: [22.35, 8.55, 34.95], look: [-40, 9, 18.5], fov: 42 },
      { t: seconds, pos: [22.75, 8.75, 34.55], look: [-40, 9.6, 18.5], fov: 42 },
    ],
    each: fly ?? undefined,
    sounds: pigeon ? [{ t: 0.9, sound: 'wings' }] : [],
  };
}

/** Second at which she goes up, and how fast she climbs and draws away, m/s. */
const UP_AT = 0.9;
const AWAY: readonly [x: number, y: number, z: number] = [-7.4, 1.15, -1.7];
const FROM: readonly [x: number, y: number, z: number] = [19.1, 8.3, 35];

export function ending(refs: StoryRefs): Scene {
  const { deeds } = refs;
  const bird = deeds.pigeon ? makePigeon() : null;
  if (bird) {
    bird.root.visible = false;
    refs.scene.add(bird.root);
  }
  const fly = bird && ((t: number): void => {
    const s = t - UP_AT;
    bird.root.visible = s > 0;
    // She drops a little off the hand before the wings take her.
    bird.root.position.set(FROM[0] + AWAY[0] * s, FROM[1] + AWAY[1] * s - 0.5 * Math.exp(-3 * s) * Math.sin(s * 4), FROM[2] + AWAY[2] * s);
    bird.root.lookAt(bird.root.position.x + AWAY[0], bird.root.position.y + AWAY[1], bird.root.position.z + AWAY[2]);
    bird.pose(t, true);
  });
  const shots: ShotSource[] = [...meet(deeds), ...news(deeds), ...others(deeds), ...onTheMarble(deeds), ...theBook(deeds), last(deeds, fly)];
  return {
    id: 'ending',
    shots,
    finish: () => {
      if (bird) refs.scene.remove(bird.root);
      refs.restorePlayer();
    },
  };
}
