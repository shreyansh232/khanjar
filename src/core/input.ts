// Keyboard, pointer-lock mouse and gamepad state, sampled once per frame.
// Gamepad buttons arrive as the same codes as their keyboard equivalents (see gamepad.ts).
import { readPad, type PadState } from './gamepad';

/** Right-stick look speed, in mouse-pixel equivalents per second at full tilt. */
const STICK_LOOK_SPEED = 900;

const NO_PAD: PadState = { held: new Set(), move: { forward: 0, strafe: 0 }, look: { x: 0, y: 0 } };

export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private pad: PadState = NO_PAD;
  /** Whether the controller was touched more recently than the keyboard or mouse: prompts show its buttons. */
  usingPad = false;

  constructor(private readonly target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      this.usingPad = false;
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      // A Mac tells nothing of the keys let go while Command was held: they would stay down for ever.
      if (e.key === 'Meta') this.down.clear();
    });
    window.addEventListener('blur', () => this.down.clear());
    // Mouse buttons arrive as codes 'Mouse0' (left) / 'Mouse2' (right), only while the pointer is captured,
    // so the click that captures it doesn't also count.
    window.addEventListener('mousedown', (e) => {
      this.usingPad = false;
      if (document.pointerLockElement !== this.target) return;
      const code = `Mouse${e.button}`;
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
    });
    window.addEventListener('mouseup', (e) => this.down.delete(`Mouse${e.button}`));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.target) return;
      this.usingPad = false;
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    });
  }

  /**
   * Call at the start of every frame: samples the first connected gamepad. One whose layout the browser does not know
   * is left alone: its triggers may rest where a stick is expected, and he would walk in circles by himself.
   */
  poll(dt: number): void {
    const gamepad = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard') ?? null;
    const previous = this.pad.held;
    this.pad = gamepad ? readPad(gamepad.buttons, gamepad.axes) : NO_PAD;
    for (const code of this.pad.held) if (!previous.has(code)) this.pressed.add(code);
    const { held, move, look } = this.pad;
    if (held.size || move.forward || move.strafe || look.x || look.y) this.usingPad = true;
    this.mouseX += this.pad.look.x * STICK_LOOK_SPEED * dt;
    this.mouseY += this.pad.look.y * STICK_LOOK_SPEED * dt;
  }

  /** Held this frame. Codes are `KeyboardEvent.code` values such as 'KeyW', 'ShiftLeft', 'Space', or 'Mouse0'. */
  isDown(code: string): boolean {
    return this.down.has(code) || this.pad.held.has(code);
  }

  /** Went down since the previous frame. */
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  /** Marks a press as handled so later readers this frame (the strike) do not see it. */
  consume(code: string): void {
    this.pressed.delete(code);
  }

  /** Movement intent from WASD and the left stick: +forward is ahead, +strafe is right; length ≤ 1. */
  moveAxes(): { forward: number; strafe: number } {
    const forward = Number(this.isDown('KeyW')) - Number(this.isDown('KeyS')) + this.pad.move.forward;
    const strafe = Number(this.isDown('KeyD')) - Number(this.isDown('KeyA')) + this.pad.move.strafe;
    const length = Math.hypot(forward, strafe);
    return length > 1 ? { forward: forward / length, strafe: strafe / length } : { forward, strafe };
  }

  /** Mouse movement (plus right-stick look) since the previous frame, in pixels. */
  mouseDelta(): { x: number; y: number } {
    return { x: this.mouseX, y: this.mouseY };
  }

  lockPointer(): void {
    // Rejects when the user has just pressed Esc; the next click retries.
    this.target.requestPointerLock()?.catch?.(() => undefined);
  }

  /** Call at the end of every frame. */
  endFrame(): void {
    this.pressed.clear();
    this.mouseX = 0;
    this.mouseY = 0;
  }
}
