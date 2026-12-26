// What stands in a runner's way, and the move that deals with it: over it, up onto it, or down off a roof.
import { type Object3D, Vector3 } from 'three';
import type { Collider, CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { Character, PlayerAction } from '../core/types';
import { type PlayerBody, RADIUS } from './body';
import { jumpOver } from './jumpOver';
import type { Vec2 } from './locomotion';
import { edgeAhead, PARKOUR, vaultLanding } from './parkour';
import { scramble } from './scramble';
import { edgeToTake } from './topEdge';
import type { WallClimbing } from './wallClimbing';

/** A ball of the foot no higher over the ground than this stands on it, m. */
const STANDING = 0.06;

/** Where the ankle of his foot on `side` stands; null while that foot is off the ground at height `ground`. */
function stance(root: Object3D, side: 'l' | 'r', ground: number): Vector3 | null {
  const ankle = root.getObjectByName(`foot_${side}`);
  const ball = root.getObjectByName(`ball_${side}`);
  if (!ankle || !ball || ball.getWorldPosition(new Vector3()).y - ground > STANDING) return null;
  return ankle.getWorldPosition(new Vector3());
}

export class Obstacles {
  constructor(private readonly collision: CollisionWorld, private readonly body: PlayerBody, private readonly climbing: WallClimbing) {}

  /**
   * The move over what is low ahead of him; null when there is nothing to go over. He leads with the leg that is not
   * the one he stands on in `legs`' stride, and his stride goes on from the one he comes down on.
   */
  over(dir: Vec2, legs: Pick<Character, 'root' | 'stridePhase' | 'stepFrom'>): PlayerAction | null {
    const p = this.body.position;
    const landing = vaultLanding(this.reachable(), p, dir, RADIUS);
    if (!landing) return null;
    events.emit('vault', { at: p.clone() });
    // The first half of the stride follows the left foot's landing.
    const lead = legs.stridePhase < 0.5 ? 'r' : 'l';
    const takeOff = { lead, stance: stance(legs.root, lead === 'r' ? 'l' : 'r', p.y) } as const;
    return jumpOver(p.clone(), landing, this.body.groundSpeed, takeOff, () => legs.stepFrom(lead === 'r' ? 0.5 : 0));
  }

  /**
   * The move onto what he runs or jumps at with his hands: goods, a stall, the next roof up. Standing (no `way`), onto
   * what he faces. `jumping`: the jump key asks for it.
   */
  onto(way: Vec2 | null, running: boolean, jumping: boolean): PlayerAction | null {
    const { body } = this;
    const asked = body.mode === 'air' ? way && this.climbing.handsFree : running || jumping;
    const dir = way ?? { x: Math.sin(body.yaw), z: Math.cos(body.yaw) };
    const edge = asked ? edgeToTake(this.reachable(), body, dir, jumping) : null;
    if (!edge) return null;
    events.emit('mantle', { at: body.position.clone() });
    return scramble(body, edge, dir);
  }

  /** Free-run down at a roof edge: lowers him into a hang on its wall, or steps him off to roll out of the drop. */
  down(dir: Vec2): boolean {
    if (!this.body.onRoof) return false;
    if (this.climbing.tryLower(this.body, dir)) return true;
    if (!this.atEdge(dir)) return false;
    this.body.launch({ x: dir.x * PARKOUR.hopSpeed, z: dir.z * PARKOUR.hopSpeed }, PARKOUR.hopLift);
    events.emit('jump', { at: this.body.position.clone() });
    return true;
  }

  atEdge(dir: Vec2): boolean {
    const ground = (x: number, z: number, y: number): number => this.collision.groundAt(x, z, y, RADIUS * 0.5);
    return edgeAhead(ground, this.body.position, dir, RADIUS);
  }

  /** Colliders near enough to vault, mount or land beyond. */
  private reachable(): readonly Collider[] {
    const { x, z } = this.body.position;
    return this.collision.near(x, z, PARKOUR.senseRadius);
  }
}
