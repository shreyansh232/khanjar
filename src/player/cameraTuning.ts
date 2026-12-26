// Every number of the third-person camera: distances in metres, angles in radians, rates in 1/s.
export const CAMERA = {
  sensitivity: 0.0025,
  /** Pitch limits; positive looks down on the player. */
  minPitch: -0.45,
  maxPitch: 1.1,
  defaultPitch: 0.25,
  /** The pivot this far from the player (a cutscene or teleport moved him) snaps instead of gliding through walls. */
  snapDistance: 2.5,
  distance: 4.2,
  runDistance: 4.8,
  /** A fight is seen from a little farther back, more so when the threats stand wide apart. */
  fightDistance: 4.9,
  fightSpread: 0.35,
  maxFightDistance: 6.2,
  pivotHeight: 1.55,
  /** Height of what the view keeps in frame. */
  chest: 1.25,
  shoulder: 0.55,
  /** The lens is a ball this big: nothing solid comes nearer than this to it. */
  lensRadius: 0.24,
  /** The pivot stays this far under a ceiling, so a level arm slides along it. */
  ceilingRoom: 0.3,
  /** Under a low ceiling the lens may drop below where the mouse pitched it, down to this. */
  minArmPitch: -0.2,
  /** The arm never shortens below this; under `hideBelow` the lens is so close the model is hidden. */
  minDistance: 0.4,
  hideBelow: 0.5,
  /** A best arm shorter than this is no view of him at all. */
  hemmedIn: 0.9,
  /** Seconds he may be out of sight (he runs past a pier) before the lens goes to any lengths to find him. */
  patience: 0.12,
  /** Drawn scenery without a collider may shorten the arm to this, no further. */
  sceneryYields: 1.6,
  /** With less than this share of the arm free on the way to a better side, the lens cuts there instead of easing. */
  cutBelow: 0.45,
  /** The arm may be pitched down no further than this beyond what the mouse asked for, however tight the room. */
  maxArmPitch: 0.55,
  /** The view never points further down than this, however close the lens. */
  maxViewPitch: 0.6,
  /** The player's chest is kept within this share of its distance from the middle of the view. */
  framing: 0.3,
  /** Share of the way the pivot leans from the player toward the enemies' midpoint, and its cap. */
  fightLean: 0.22,
  maxFightLean: 0.9,
  /** With the mouse idle this long, a locked enemy beyond `fightView` of the view's middle turns it toward him. */
  fightLookIdle: 0.7,
  fightView: 0.6,
  fightTurn: 1.5,
  swingRate: 5,
  /** How far round the view comes to see a moment from his side, rad; how quickly a glance turns, and how quickly it
   * gives way when the mouse moves, 1/s. */
  aside: 1,
  asideRate: 5,
  takeBackRate: 16,
  /** A glance at a thing high up lifts the eyes this share of the way from him to it. */
  glanceUp: 0.8,
  /** Changing shoulders: quickly past a wall, slowly when nothing forces it. */
  shoulderRate: 8,
  shoulderDrift: 2,
  followRate: 12,
  leanRate: 3,
  armOutRate: 3,
  distanceRate: 2.5,
} as const;

/** How arm options are judged: each starts at the share of its reach that is free, then loses these. */
export const ARM_COST = {
  /** Per radian of swinging round the player and of extra pitch (the view should stay where the mouse put it). */
  swing: 0.2,
  lift: 0.35,
  /** Looking over the other shoulder than the usual one, or from straight behind. */
  otherShoulder: 0.05,
  noShoulder: 0.08,
  /** Something in the middle of the view in front of the player (a pillar, a wall face): all of this when it touches the lens. */
  blockedView: 0.9,
  /** Cloth, an arch or a wall between the lens and his head or chest. */
  veiled: 0.7,
  /** The same once he has been out of sight longer than `CAMERA.patience`. */
  lost: 2.2,
  lostBlockedView: 0.3,
  /** A lens nearer the player than this shows a close-up. */
  closeUp: 0.35,
  closeUpBelow: 1.3,
  /** Another option must beat the one in use by this much (no flicker). */
  hysteresis: 0.12,
} as const;

/** Arm directions tried when the usual one is poor: [swing round the player, extra pitch (+ looks further down)]. */
export const ARM_OPTIONS: ReadonlyArray<readonly [swing: number, lift: number]> = [
  [0, 0], [0, 0.12], [0.4, 0], [-0.4, 0], [0, -0.25], [0, -0.5], [0.4, 0.12], [-0.4, 0.12], [0.8, 0], [-0.8, 0], [0.8, 0.12], [-0.8, 0.12],
  [1.2, 0], [-1.2, 0], [1.45, 0.12], [-1.45, 0.12],
];

/**
 * Tried only when nothing above shows him or leaves the arm `CAMERA.hemmedIn`: he stands in a slot between walls, or
 * right behind the foot of an arch. All the way round him, from low (in under the arch) and from high.
 */
export const LAST_RESORTS: typeof ARM_OPTIONS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, 2.8, -2.8]
  .flatMap((swing) => [[swing, -0.5], [swing, 0.2]] as const);
