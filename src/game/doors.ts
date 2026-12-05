// The fort's openable doors (postern, the daftar's back door): drawn here as their own meshes (the fort batch
// leaves them out, see OPENABLE_DOORS), swung open when the mission unlocks them and shut again on restart.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Scene } from 'three';
import { CELL_BARS } from '../world/fortCellBars';
import { FITTINGS_SUFFIX, OPENABLE_DOORS } from '../world/fortKit';
import { fortKit } from '../world/fortModel';

const SWING_SECONDS = 0.55;
const WOOD = new MeshStandardMaterial({ color: 0x9a7448, roughness: 0.85 });

interface Door {
  readonly pivot: Group;
  /** Radians the leaf swings when open. */
  readonly swing: number;
  openness: number;
  opening: boolean;
}

export class Doors {
  private readonly doors = new Map<string, Door>();

  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    for (const piece of fortKit().pieces) {
      if (!OPENABLE_DOORS.has(piece.tag) || this.doors.has(piece.tag)) continue;
      const [x0, y0, z0, x1, y1, z1] = piece.box;
      const alongX = x1 - x0 > z1 - z0;
      const mesh = new Mesh(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), WOOD);
      mesh.castShadow = true;
      // Hinged at the low end of its long side; the pivot sits on the hinge and the leaf hangs off it.
      const pivot = new Group();
      pivot.position.set(alongX ? x0 : (x0 + x1) / 2, y0, alongX ? (z0 + z1) / 2 : z0);
      mesh.position.set(alongX ? (x1 - x0) / 2 : 0, (y1 - y0) / 2, alongX ? 0 : (z1 - z0) / 2);
      pivot.add(mesh);
      scene.add(pivot);
      // The door's studs and straps are baked in world coordinates: hang them on the pivot so they swing with the leaf.
      const fittings = scene.getObjectByName(`${piece.tag}${FITTINGS_SUFFIX}`);
      if (fittings) {
        pivot.add(fittings);
        fittings.position.set(-pivot.position.x, -pivot.position.y, -pivot.position.z);
      }
      this.doors.set(piece.tag, { pivot, swing: alongX ? -Math.PI / 2 : Math.PI / 2, openness: 0, opening: false });
    }
  }

  isOpen(tag: string): boolean {
    return (this.doors.get(tag)?.openness ?? 0) > 0 || (this.doors.get(tag)?.opening ?? false);
  }

  open(tag: string): void {
    const door = this.doors.get(tag);
    if (door) door.opening = true;
  }

  /** Takes the cell door's bars out of sight (unlocked: the prisoners walk out). */
  openCells(): void {
    const bars = this.scene.getObjectByName(CELL_BARS);
    if (bars) bars.visible = false;
  }

  update(dt: number): void {
    for (const door of this.doors.values()) {
      if (!door.opening || door.openness >= 1) continue;
      door.openness = Math.min(1, door.openness + dt / SWING_SECONDS);
      door.pivot.rotation.y = door.swing * door.openness;
    }
  }

  reset(): void {
    const bars = this.scene.getObjectByName(CELL_BARS);
    if (bars) bars.visible = true;
    for (const door of this.doors.values()) {
      door.openness = 0;
      door.opening = false;
      door.pivot.rotation.y = 0;
    }
  }
}
