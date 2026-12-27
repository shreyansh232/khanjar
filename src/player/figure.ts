// Arman as he is seen and heard: which animation shows what the body is doing, where he looks, his footfalls.
import { Vector3 } from 'three';
import type { CollisionWorld } from '../core/collision';
import { events } from '../core/events';
import type { ActionStep, AnimName, Character, Gait, GameContext, Stance } from '../core/types';
import type { PlayerBody } from './body';
import { CAMERA } from './cameraTuning';
import { gaitOfSpeed, locomotionAnim } from './locomotion';
import { WallHand } from './wallHand';

/** He looks this far along the camera's view when nobody threatens him, m, and at this height on an enemy. */
const GAZE_DISTANCE = 12;
const ENEMY_FACE = 1.5;
/** Seconds each change of motion blends over; anything not named takes its time. */
const FADES: Partial<Record<AnimName, number>> = { jump: 0.13, run: 0.16, vaultR: 0.1, vaultL: 0.1, vaultHandR: 0.1, vaultHandL: 0.1, sneak: 0.22 };

const GAZE = new Vector3();

export class PlayerFigure {
  readonly character: Character;
  /** Last animation started; null forces the next one to play from the start. */
  private anim: AnimName | null = 'idle';
  private readonly wallHand: WallHand;
  /** Where this frame of a blow is turned. */
  private cut: ActionStep['cut'];
  /** Hands and feet this frame's move holds to the world. */
  private held: ActionStep['limbs'];
  /** A move of his has a hand on stone. */
  gripping = false;
  /** What holds his eyes, whatever the camera does. */
  eyes: Vector3 | null = null;

  constructor(private readonly ctx: GameContext, private readonly body: PlayerBody) {
    this.character = ctx.characters.create('player', 0);
    ctx.scene.add(this.character.root);
    this.wallHand = new WallHand(ctx.collision);
    this.stand(ctx.collision);
    this.follow();
  }

  /** Feet on the world's ground, and heard on it. */
  private stand(collision: CollisionWorld): void {
    this.character.standOn((x, z, y) => collision.groundAt(x, z, y), (x, y, z) => collision.solidAt(x, y, z));
    this.character.onFootfall((_, speed) => {
      if (this.body.mode !== 'ground') return;
      const { x, y, z } = this.body.position;
      events.emit('footstep', { at: { x, y, z }, surface: this.body.surface, speed, by: 'player' });
    });
  }

  /** The animation he was last given. */
  get showing(): AnimName | null {
    return this.anim;
  }

  /** Shows one frame of a scripted move. */
  act({ anim, clipTime, cut, limbs, lunge, face = this.body.yaw }: ActionStep): void {
    if (clipTime === undefined) this.play(anim, { once: true, fade: 0.08 });
    else this.show(anim, clipTime, FADES[anim] ?? 0.2);
    this.cut = cut;
    this.held = limbs;
    if (lunge) this.character.lunge({ x: Math.sin(face) * lunge.metres, z: Math.cos(face) * lunge.metres, left: lunge.left, into: lunge.into });
  }

  /** An animation running by itself, or with `clipTime` the moment of it that goes with where he is. */
  show(name: AnimName, clipTime: number | undefined, fade: number): void {
    if (clipTime === undefined) {
      this.play(name, { fade });
      return;
    }
    this.play(name, { once: true, fade });
    this.character.play(name, { at: clipTime });
  }

  play(name: AnimName, opts?: { once?: boolean; fade?: number }): void {
    if (name === this.anim) return;
    this.anim = name;
    this.character.play(name, { once: name === 'jump', fade: FADES[name], ...opts });
  }

  /** The next animation starts from its beginning, even if it is the one already playing. */
  restart(): void {
    this.anim = null;
  }

  /** Standing, stepping, jumping or falling, as the body is. */
  move(gait: Gait, fighting: boolean): void {
    const { mode, velocity, airTime } = this.body;
    if (mode !== 'ground' && mode !== 'air') return;
    const anim = locomotionAnim(mode, gait, velocity.y, airTime);
    this.play(fighting && (anim === 'idle' || anim === 'walk') ? 'guard' : anim);
  }

  /** Puts the character where the body is and moves it on by `dt`. */
  update(dt: number, stance: Stance | null): void {
    this.follow();
    this.look(stance, gaitOfSpeed(this.body.groundSpeed) === 'run');
    // On a climb his hands belong to the ledges.
    if (this.body.mode !== 'climb') {
      const hand = this.wallHand.update(dt, this.body, stance === null);
      this.character.setLimbTargets(this.held ?? (this.cut ? { ...hand, cut: this.cut } : hand));
    }
    this.gripping = (this.held?.share?.handL ?? 0) > 0 || (this.held?.share?.handR ?? 0) > 0;
    this.cut = undefined;
    this.held = undefined;
    this.character.update(dt);
  }

  follow(): void {
    const { root } = this.character;
    root.position.copy(this.body.position);
    root.rotation.set(0, this.body.yaw, 0);
  }

  /** Eyes on what holds them, else on the enemy he fights, else on what the player is looking at; running, on where he runs. */
  private look(stance: Stance | null, running: boolean): void {
    const { position } = this.body;
    if (this.eyes) {
      this.character.lookAt(this.eyes);
      return;
    }
    if (stance?.face) {
      this.character.lookAt(GAZE.set(stance.face.x, position.y + ENEMY_FACE, stance.face.z));
      return;
    }
    if (running) {
      this.character.lookAt(null);
      return;
    }
    // The camera at rest looks down on him from behind: that is him looking level.
    this.ctx.camera.getWorldDirection(GAZE);
    GAZE.y += Math.sin(CAMERA.defaultPitch);
    GAZE.multiplyScalar(GAZE_DISTANCE);
    this.character.lookAt(GAZE.add(position).setY(GAZE.y + ENEMY_FACE));
  }
}
