// The captured vaults in animations.glb: their moments, and where the man in them is at the two the game has to know,
// so that it can stand his take-off foot, clear the top of what he goes over and put his hand on it. Printed by
// tools/clips/build.py from the capture. Places are from his root: to his left, up, ahead, m.

export interface VaultClip {
  /** Seconds the clip lasts, the moment his take-off foot leaves the ground, and the moment he is over the top. */
  readonly duration: number;
  readonly lift: number;
  readonly peak: number;
  /** His take-off ankle as the clip begins. */
  readonly plant: readonly [left: number, up: number, ahead: number];
  /** At the peak: how high his lowest foot or knee is, and where the shoulder of the hand he leans on is. */
  readonly clear: number;
  readonly shoulder: readonly [left: number, up: number];
}

/** Named by the leg that leads; the `Hand` ones are laid over onto the other side, for a hand on a high top. */
export const VAULT_CLIPS = {
  Vault_R: { duration: 0.667, lift: 0.15, peak: 0.4, plant: [0.042, 0.069, 0.133], clear: 0.189, shoulder: [0.248, 1.351] },
  Vault_L: { duration: 0.667, lift: 0.15, peak: 0.4, plant: [-0.042, 0.069, 0.133], clear: 0.189, shoulder: [-0.248, 1.351] },
  Vault_Hand_R: { duration: 0.667, lift: 0.15, peak: 0.4, plant: [0.042, 0.069, 0.133], clear: 0.613, shoulder: [0.461, 0.982] },
  Vault_Hand_L: { duration: 0.667, lift: 0.15, peak: 0.4, plant: [-0.042, 0.069, 0.133], clear: 0.613, shoulder: [-0.461, 0.982] },
} as const satisfies Record<string, VaultClip>;
