// Maps a standard-layout gamepad (Xbox, PlayStation, …) onto the game's keyboard codes,
// so the rest of the game reads one set of controls.

/** Standard Gamepad API button indices (https://w3c.github.io/gamepad/#remapping). */
const BUTTON_CODES: ReadonlyArray<readonly [button: number, code: string]> = [
  [0, 'Space'], // A — jump / climb
  [1, 'KeyC'], // B — drop from a wall
  [2, 'KeyE'], // X — strike
  [5, 'ShiftLeft'], // RB — run
  [7, 'ShiftLeft'], // RT — run
  [8, 'KeyR'], // View — restart
  [9, 'Enter'], // Menu — begin / restart from a screen
];

/** Sticks inside this radius read as centred (worn sticks drift). */
export const DEADZONE = 0.2;
/** Triggers count as held past this travel. */
const TRIGGER_THRESHOLD = 0.3;

export interface PadButton {
  readonly pressed: boolean;
  readonly value: number;
}

export interface PadState {
  /** Keyboard codes the pad is holding this frame. */
  held: Set<string>;
  /** Left stick: +forward is up, +strafe is right; length ≤ 1. */
  move: { forward: number; strafe: number };
  /** Right stick, deadzoned, in [-1, 1]. */
  look: { x: number; y: number };
}

export function readPad(buttons: readonly PadButton[], axes: readonly number[]): PadState {
  const held = new Set<string>();
  for (const [index, code] of BUTTON_CODES) {
    const button = buttons[index];
    if (button && (button.pressed || button.value > TRIGGER_THRESHOLD)) held.add(code);
  }
  const [lx, ly] = deadzone(axes[0] ?? 0, axes[1] ?? 0);
  const [rx, ry] = deadzone(axes[2] ?? 0, axes[3] ?? 0);
  return { held, move: { forward: -ly, strafe: lx }, look: { x: rx, y: ry } };
}

/** Radial deadzone, rescaled so motion starts smoothly at the edge of the dead zone. */
export function deadzone(x: number, y: number): [number, number] {
  const length = Math.hypot(x, y);
  if (length < DEADZONE) return [0, 0];
  const scaled = Math.min(1, (length - DEADZONE) / (1 - DEADZONE));
  return [(x / length) * scaled, (y / length) * scaled];
}
