// What the player is taught, and when: one short prompt at the moment it is useful, gone as soon as he has done it, and
// never again once learned (kept between visits). Pure apart from the store it is given.

export type LessonId = 'walk' | 'blend' | 'climb' | 'freerun' | 'strike' | 'flee' | 'block' | 'hide' | 'shadow' | 'sneak' | 'listen' | 'whistle';

/** What the lessons need to know about this moment. */
export interface Moment {
  /** Metres walked, and free-run over the roofs, so far. */
  readonly walked: number;
  readonly roofRun: number;
  /** Seconds spent unnoticed among people. */
  readonly blendedFor: number;
  readonly climbing: boolean;
  readonly creeping: boolean;
  readonly onRoof: boolean;
  readonly inFight: boolean;
  readonly blocked: boolean;
  /** Rai Mukund is dead, and Arman is not home yet. */
  readonly fleeing: boolean;
  /** A guard is making up his mind; hunters have lost the trail. */
  readonly watched: boolean;
  readonly hunted: boolean;
  /** The man he is following is making up his mind about him. */
  readonly doubted: boolean;
  /** People near him are talking, and what is worth hearing is still to come. */
  readonly overhearing: boolean;
  /** Men are in his way whom a whistle would draw off; and he has whistled. */
  readonly whistleHelps: boolean;
  readonly whistled: boolean;
  /** A man worth striking is at arm's length: never a passer-by. */
  readonly strikeReady: boolean;
  readonly struck: boolean;
  /** Still in the bazaar, before the overlook. */
  readonly opening: boolean;
}

export interface Lesson {
  readonly id: LessonId;
  /** Keys shown as caps, then what they do. */
  readonly keys: readonly string[];
  readonly text: string;
  readonly when: (m: Moment) => boolean;
  readonly learned: (m: Moment) => boolean;
  /** Nothing to unlearn until it has been said: its trouble merely being over teaches nothing. */
  readonly onlyOnceShown?: true;
}

/** So far over the roofs with the keys held, and he has the way of it, m. */
const FREE_RUN = 9;

/** In order of teaching: the first one that applies is the one shown. */
export const LESSONS: readonly Lesson[] = [
  {
    id: 'block', keys: ['F'], text: 'Raise your blade as he swings. Then strike.',
    when: (m) => m.inFight && !m.fleeing, learned: (m) => m.blocked,
  },
  {
    id: 'flee', keys: ['Shift'], text: 'Run. Nobody can stand and fight them all.',
    when: (m) => m.fleeing && m.inFight, learned: (m) => m.fleeing && !m.hunted && !m.inFight, onlyOnceShown: true,
  },
  {
    id: 'hide', keys: [], text: 'Break his line of sight and keep walking. He goes to where he last saw you.',
    when: (m) => m.hunted && !m.inFight, learned: (m) => !m.hunted && !m.inFight, onlyOnceShown: true,
  },
  {
    id: 'shadow', keys: [], text: 'He is looking. Get among people, behind a wall or up on a roof.',
    when: (m) => m.doubted, learned: (m) => !m.doubted, onlyOnceShown: true,
  },
  {
    id: 'listen', keys: [], text: 'Stay near them and listen to the end. Walk away, and you hear no more.',
    when: (m) => m.overhearing, learned: () => false, // flow.ts, once a talk has been heard out
  },
  {
    id: 'strike', keys: ['E'], text: 'Behind him, unseen: one strike is enough.',
    when: (m) => m.strikeReady && !m.inFight, learned: (m) => m.struck,
  },
  {
    id: 'sneak', keys: ['C'], text: 'Creep behind low things: the watch is slow to see a crouched man.',
    when: (m) => m.watched && !m.onRoof && !m.climbing && !m.inFight, learned: (m) => m.creeping,
  },
  {
    id: 'whistle', keys: ['X'], text: 'Whistle: the nearest man comes to look. Hide in the hay, or be gone.',
    when: (m) => m.whistleHelps && !m.inFight && !m.hunted, learned: (m) => m.whistled,
  },
  { id: 'walk', keys: ['W', 'A', 'S', 'D'], text: 'Walk. The mouse looks.', when: (m) => m.opening, learned: (m) => m.walked > 5 },
  {
    id: 'blend', keys: [], text: 'Walk with people. The watch looks at a man who runs, or stands alone.',
    when: (m) => m.opening && !m.onRoof && !m.climbing, learned: (m) => m.blendedFor > 1.5 || m.onRoof,
  },
  {
    id: 'climb', keys: ['Shift', 'Space'], text: 'Hold both and run at a wall to climb it.',
    // Said again to a man who has fallen off before he could free-run.
    when: (m) => m.opening && !m.onRoof, learned: (m) => m.roofRun > FREE_RUN,
  },
  {
    id: 'freerun', keys: ['Shift', 'Space'], text: 'Keep holding them: he takes the gaps himself.',
    when: (m) => m.opening && m.onRoof, learned: (m) => m.roofRun > FREE_RUN,
  },
];

export interface LessonStore { load(): readonly string[]; save(ids: readonly string[]): void }

export class Lessons {
  private readonly known: Set<string>;
  private showing: Lesson | null = null;

  constructor(private readonly store: LessonStore) {
    this.known = new Set(store.load());
  }

  /** The prompt for this moment, or null. */
  update(moment: Moment): Lesson | null {
    for (const lesson of LESSONS) {
      if (this.known.has(lesson.id) || !lesson.learned(moment)) continue;
      // Being taught it, or plainly able to do it already.
      if (lesson !== this.showing && !lesson.when(moment) && !moment.opening) continue;
      if (lesson.onlyOnceShown && lesson !== this.showing) continue;
      this.learn(lesson.id);
    }
    this.showing = LESSONS.find((l) => !this.known.has(l.id) && l.when(moment)) ?? null;
    return this.showing;
  }

  /** Something that is learned by doing it once, without a prompt of its own. */
  learn(id: LessonId | 'overlook'): void {
    if (this.known.has(id)) return;
    this.known.add(id);
    this.store.save([...this.known]);
  }

  knows(id: LessonId | 'overlook'): boolean {
    return this.known.has(id);
  }
}

const KEY = 'khanjar.lessons';

/** The browser's own store; a private window that has none just teaches again. */
export const browserStore: LessonStore = {
  load() {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  },
  save(ids) {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
      // No storage: nothing is remembered, nothing else changes.
    }
  },
};
