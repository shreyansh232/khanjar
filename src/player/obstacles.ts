// What stands in a runner's way, and the move that deals with it: over it, up onto it, or down off a roof.
import type { Collider, CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { PlayerAction } from '../core/types';
import { vault } from './actions';
import { type PlayerBody, RADIUS } from './body';
import type { Vec2 } from './locomotion';
import { edgeAhead, PARKOUR, vaultLanding } from './parkour';
import { scramble } from './scramble';
import { edgeToTake } from './topEdge';
import type { WallClimbing } from './wallClimbing';

export class Obstacles {
  constructor(private readonly collision: CollisionWorld, private readonly body: PlayerBody, private readonly climbing: WallClimbing) {}

  /** The move over what is low ahead of him; null when there is nothing to go over. */
  over(dir: Vec2): PlayerAction | null {
    const p = this.body.position;
    const landing = vaultLanding(this.reachable(), p, dir, RADIUS);
    if (!landing) return null;
    const rise = this.collision.groundAt(p.x + dir.x * 0.9, p.z + dir.z * 0.9, p.y + 2) - p.y;
    events.emit('vault', { at: p.clone() });
    return vault(p.clone(), landing, Math.max(0, rise));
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
