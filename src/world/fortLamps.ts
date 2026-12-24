// Brass oil lamps inside the fort. The small glowing wick of each is what fortLights.ts looks for to place its light.
import { LatheGeometry, Vector2 } from 'three';
import { cs, type Kit } from './fortKit';

/** A turned shape one metre high and one across, standing on y = 0. `profile`: radius and height, foot to top, metres. */
function turned(profile: ReadonlyArray<readonly [radius: number, height: number]>, segments: number): LatheGeometry {
  const widest = Math.max(...profile.map(([r]) => r)) * 2;
  const highest = Math.max(...profile.map(([, h]) => h));
  return new LatheGeometry(profile.map(([r, h]) => new Vector2(r / widest, h / highest)), segments);
}

/** Polished every day: deeper and warmer than the fort's other metal. */
const BRASS = '#b07c34';
const STAND_HEIGHT = 1.56;
const STAND_WIDTH = 0.32;
/** A round foot, a stem with knops, and the open bowl that holds the oil. */
const STAND = turned([
  [0.16, 0], [0.16, 0.02], [0.13, 0.035], [0.12, 0.06], [0.05, 0.09], [0.022, 0.14], [0.016, 0.3],
  [0.017, 0.55], [0.036, 0.58], [0.036, 0.6], [0.017, 0.63], [0.015, 1.02], [0.032, 1.05], [0.032, 1.07], [0.015, 1.1],
  [0.02, 1.42], [0.05, 1.45], [0.11, 1.5], [0.13, 1.555], [0.122, STAND_HEIGHT], [0.1, 1.52], [0, 1.5],
], 16);

const BOWL_HEIGHT = 0.12;
const BOWL_WIDTH = 0.34;
const HUNG_BOWL = turned([
  [0, 0], [0.02, 0.005], [0.03, 0.02], [0.09, 0.03], [0.15, 0.07], [0.17, 0.115], [0.162, BOWL_HEIGHT], [0.13, 0.08], [0, 0.06],
], 16);
const HOOD = turned([[0.1, 0], [0.085, 0.03], [0.04, 0.07], [0.015, 0.085], [0.02, 0.1], [0, 0.12]], 12);

/** The burning wick over the oil at height `y`. */
function wick(kit: Kit, x: number, y: number, z: number, tint: string): void {
  kit.skin(cs(x, y, z, 0.014, 0.03, 0.014), 'glow', tint);
  kit.flame(x, y + 0.015, z, 0.11);
}

/** A floor lamp: a turned brass stand with an open bowl of burning oil. */
export function lampStand(kit: Kit, x: number, z: number, y = 0, tint = '#ffffff'): void {
  kit.collide(cs(x, y, z, 0.14, 1.5, 0.14), 'fort-lamp');
  kit.skin(cs(x, y, z, STAND_WIDTH, STAND_HEIGHT, STAND_WIDTH), 'brass', BRASS, { shape: STAND });
  wick(kit, x, y + 1.53, z, tint);
}

/** A bowl of burning oil on three chains under a small hood that keeps the soot off the ceiling. */
export function hangingLamp(kit: Kit, x: number, z: number, ceiling: number, drop = 1.2, tint = '#ffffff'): void {
  const y = ceiling - drop - 0.36;
  kit.skin(cs(x, ceiling - drop, z, 0.012, drop, 0.012), 'brass', BRASS);
  kit.skin(cs(x, ceiling - drop - 0.06, z, 0.2, 0.12, 0.2), 'brass', BRASS, { shape: HOOD });
  kit.skin(cs(x, y, z, BOWL_WIDTH, BOWL_HEIGHT, BOWL_WIDTH), 'brass', BRASS, { shape: HUNG_BOWL });
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2;
    kit.skin(cs(x + Math.sin(turn) * 0.13, y + 0.09, z + Math.cos(turn) * 0.13, 0.008, 0.23, 0.008), 'brass', BRASS);
  }
  wick(kit, x, y + 0.08, z, tint);
}
