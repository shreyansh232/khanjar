import { describe, expect, it } from 'vitest';
import type { Post } from '../ai/errand';
import type { Guard } from '../ai/guards';
import { WellTalk } from './wellTalk';

const STEP = 0.05;
const near = { x: -88, y: 0, z: 1.4 };
const far = { x: -70, y: 0, z: 1.4 };

function setup() {
  /** A man who is at his post the moment he is given it. */
  const man = () => ({
    idle: true, position: { x: 0, z: 0 } as { x: number; z: number }, posts: [] as (Post | null)[],
    stand(post: Post | null) {
      this.posts.push(post);
      if (post) this.position = post.at;
    },
  });
  const [watch, relief] = [man(), man()];
  const talk = new WellTalk(watch as unknown as Guard, relief as unknown as Guard);
  talk.reset();
  const said: string[] = [];
  let knows = false;
  let last: string | null = null;
  /** `where` he is as a function of the line on screen. */
  const run = (seconds: number, where: (line: string | null) => typeof near = () => near): void => {
    for (let t = 0; t < seconds; t += STEP) {
      if (talk.update(STEP, where(talk.saying?.text ?? null), knows)) knows = true;
      const line = talk.saying?.text ?? null;
      if (line && line !== last) said.push(line);
      last = line;
    }
  };
  return { talk, watch, relief, said, run, knows: () => knows };
}

describe('the talk at the well', () => {
  it('waits for him to come near', () => {
    const { said, run } = setup();
    run(20, () => far);
    expect(said).toEqual([]);
  });

  it('gives him the word as he goes by, and is said once', () => {
    const { said, run, knows, watch } = setup();
    run(60);
    expect(knows()).toBe(true);
    expect(said).toEqual(['Halt. The word?', 'Marble.', 'Marble again? A child could guess it.', 'Then pray no child wants to kill Rai Mukund.']);
    // The man who had the watch walks off on his round.
    expect(watch.posts.at(-1)).toBeNull();
  });

  it('is said once more for a man who had gone by the time the word was spoken, and then no more', () => {
    const { said, run, knows } = setup();
    let gone = false;
    run(30, (line) => {
      gone ||= line === 'Halt. The word?';
      return gone ? far : near;
    });
    expect(knows()).toBe(false);
    expect(said).toHaveLength(4);
    run(60);
    expect(knows()).toBe(true);
    expect(said).toHaveLength(8);
    run(60);
    expect(said).toHaveLength(8);
  });

  it('is never said a third time', () => {
    const { said, run, knows } = setup();
    let gone = false;
    run(120, (line) => {
      if (line === 'Halt. The word?') gone = true;
      if (line?.startsWith('Then pray')) gone = false;
      return gone ? far : near;
    });
    expect(knows()).toBe(false);
    expect(said).toHaveLength(8);
  });

  it('breaks off when the men have something else to see to, and starts again when they are calm', () => {
    const { said, run, relief, knows } = setup();
    run(1.5);
    relief.idle = false;
    run(10);
    expect(knows()).toBe(false);
    relief.idle = true;
    run(30);
    expect(said.filter((line) => line === 'Halt. The word?')).toHaveLength(2);
    expect(knows()).toBe(true);
  });

  it('breaks up for good once Rai Mukund is dead, and leaves two men who hear an alarm', () => {
    const { talk, said, run, knows, watch, relief } = setup();
    run(1.5);
    expect(talk.saying).not.toBeNull();
    talk.breakUp();
    expect(talk.saying).toBeNull();
    run(60);
    expect(said).toEqual(['Halt. The word?']);
    expect(knows()).toBe(false);
    expect(watch.posts.at(-1)).toBeNull();
    expect(relief.posts.at(-1)?.deaf).toBeFalsy();
  });
});
