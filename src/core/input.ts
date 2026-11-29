// Keyboard + pointer-lock mouse state, sampled once per frame.

export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;

  constructor(private readonly target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.target) return;
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    });
  }

  /** Held this frame. Codes are `KeyboardEvent.code` values such as 'KeyW', 'ShiftLeft', 'Space'. */
  isDown(code: string): boolean {
    return this.down.has(code);
  }

  /** Went down since the previous frame. */
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  /** Mouse movement since the previous frame, in pixels. */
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
