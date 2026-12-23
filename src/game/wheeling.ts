// The pigeon's second use. Sent up before the contract, she is over the qila when the drum starts, and turns above
// whichever way out has the fewest men round it: a bird keeps clear of a crowd, and Arman has learned to read her.
import type { Scene } from 'three';
import { makePigeon } from './pigeon';
import type { Place, WayIn } from './places';

/** Men this near a way out count against it, m; one who is hunting counts double. */
const CROWDED = 18;
/** She looks again this often, s, and moves only for a place that is clearly quieter. */
const LOOK_EVERY = 2;
const CLEARLY = 0.8;
/** Her circle: how wide, how high over the ground (clear of the walls), and how long a turn takes, s. */
const CIRCLE = { radius: 5.5, height: 21, seconds: 7 };
/** How fast she moves from one place to the next, 1/s; and how large she is drawn, to be read from across the ward. */
const DRIFT = 0.5;
const SIZE = 2.4;

export interface WayOut { readonly id: WayIn; readonly at: Place }
export interface Man { readonly alive: boolean; readonly aware: boolean; readonly position: { readonly x: number; readonly z: number } }

/** How many men there are to pass at a way out, nearer ones counting for more. */
export function crowding({ at }: WayOut, men: readonly Man[]): number {
  return men.reduce((sum, { alive, aware, position }) => {
    const near = 1 - Math.hypot(position.x - at.x, position.z - at.z) / CROWDED;
    return alive && near > 0 ? sum + near * (aware ? 2 : 1) : sum;
  }, 0);
}

/** The quietest of `ways`, or still `now` when nothing is clearly quieter. */
export function quietest(ways: readonly WayOut[], men: readonly Man[], now: WayIn | null): WayIn | null {
  const counted = ways.map((way) => ({ id: way.id, men: crowding(way, men) })).sort((a, b) => a.men - b.men);
  const here = counted.find((way) => way.id === now);
  return here && counted[0].men > here.men - CLEARLY ? here.id : counted[0]?.id ?? null;
}

export class Wheeling {
  private readonly bird = makePigeon();
  private readonly middle = { x: 0, z: 0 };
  private clock = 0;
  private lookIn = 0;
  private above: WayIn | null = null;

  constructor(scene: Scene) {
    this.bird.root.scale.setScalar(SIZE);
    this.bird.root.visible = false;
    scene.add(this.bird.root);
  }

  /** The way out she is over; null while she is not up. */
  get over(): WayIn | null { return this.above; }

  start(from: Place): void {
    Object.assign(this.middle, { x: from.x, z: from.z });
    this.lookIn = 0;
    this.bird.root.visible = true;
  }

  stop(): void {
    this.above = null;
    this.bird.root.visible = false;
  }

  update(dt: number, ways: readonly WayOut[], men: readonly Man[]): void {
    const { root } = this.bird;
    if (!root.visible) return;
    this.clock += dt;
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = LOOK_EVERY;
      this.above = quietest(ways, men, this.above);
    }
    const to = ways.find((way) => way.id === this.above)?.at ?? { ...this.middle };
    const drift = 1 - Math.exp(-DRIFT * dt);
    this.middle.x += (to.x - this.middle.x) * drift;
    this.middle.z += (to.z - this.middle.z) * drift;
    const angle = (this.clock / CIRCLE.seconds) * Math.PI * 2;
    root.position.set(this.middle.x + Math.sin(angle) * CIRCLE.radius, CIRCLE.height + Math.sin(angle * 0.7) * 0.8, this.middle.z + Math.cos(angle) * CIRCLE.radius);
    root.rotation.set(0, angle + Math.PI / 2, -0.35); // leaning into the turn
    this.bird.pose(this.clock, true);
  }
}
