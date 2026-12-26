// A landing: what it costs him, by how hard he comes down and whether he rolls out of it.
import { events } from '../core/events';
import type { Character, PlayerAction } from '../core/types';
import { buckle, ROLL_IMPACT, ROLL_IMPACT_CONTROLLED, roll } from './actions';
import type { PlayerBody } from './body';
import { type Cushion, landingStagger, MOVE } from './locomotion';

/** Slowest ground speed (m/s) a hard landing still rolls out of. */
const ROLL_MIN_SPEED = 2.5;

/**
 * Takes a landing at `impact` m/s, `planned` if he dropped on purpose: rolls out of a hard one on the move, buckles
 * under one standing. `start` begins the move that does it. The event carries the hurt.
 */
export function takeLanding(
  body: PlayerBody, character: Character, impact: number, planned: boolean,
  start: (action: PlayerAction, keepMomentum?: boolean) => void,
): void {
  // Dropping nearly straight down (through a skylight) lands in a crouch: a somersault needs forward momentum.
  const rolls = body.groundSpeed >= ROLL_MIN_SPEED && impact > (planned ? ROLL_IMPACT_CONTROLLED : ROLL_IMPACT);
  const cushion: Cushion = body.onSoftGround ? 'soft' : !rolls ? 'none' : planned ? 'controlled' : 'roll';
  if (cushion === 'none' || cushion === 'soft') character.absorb(impact);
  if (cushion === 'none') {
    const lost = Math.min(MOVE.landMost, Math.max(0, (impact - MOVE.landEasy) * MOVE.landLoss));
    body.velocity.multiplyScalar(1 - lost);
    const seconds = landingStagger(impact);
    if (seconds > 0) start(buckle(seconds));
  } else if (cushion !== 'soft') {
    rollOut(body, start);
  }
  events.emit('land', { at: body.position.clone(), speed: impact, surface: body.surface, cushion });
}

function rollOut(body: PlayerBody, start: (action: PlayerAction, keepMomentum?: boolean) => void): void {
  const speed = body.groundSpeed;
  const v = body.velocity;
  start(roll({ x: v.x / speed, z: v.z / speed }, Math.min(speed, MOVE.runSpeed * 0.8)), true);
  events.emit('roll', { at: body.position.clone() });
}
