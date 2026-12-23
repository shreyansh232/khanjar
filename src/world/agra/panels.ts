// The face of a great gate's pier: raised mouldings divide it into panels, each inlaid with an eight-pointed star, over
// a tall niche at street level (as on the gates of Akbar's fort and tomb). The mouldings across are the handholds, so
// what looks like ornament is what a climber's fingers find.
import { CylinderGeometry, Matrix4, Vector3, type BufferGeometry } from 'three';
import { colour } from '../fortKit';
import type { FacePainter } from '../faces';
import type { LedgeFace } from '../ledgeFace';
import { againstWall, UNIT_BOX, archHeight, archPanel, pishtaq } from '../shapes';
import { STONE } from './cityKit';

const PLINTH = 0.55;
/** Clear width a panel should have; piers are cut into as many as fit. */
const PANEL = 1.5;
const STILE = 0.2;
const DISC: BufferGeometry = new CylinderGeometry(0.5, 0.5, 1, 16).rotateX(Math.PI / 2);

/** Panels from the plinth to the parapet between the rows of `face`. */
export function starPanels(p: FacePainter, face: LedgeFace, trim: string): void {
  const count = Math.max(1, Math.round(face.width / (PANEL + STILE)));
  const pitch = (face.width - STILE) / count;
  const buff = colour(trim);
  for (let i = 0; i <= count; i++) p.box('sandstone', -face.width / 2 + STILE / 2 + i * pitch, PLINTH, 0, [STILE, face.top - 0.6 - PLINTH, 0.07], buff);
  const [shelf, ...courses] = face.rows.map((r) => r.y);
  for (let i = 0; i < count; i++) {
    const u = -face.width / 2 + STILE / 2 + (i + 0.5) * pitch;
    streetNiche(p, u, pitch - STILE - 0.3, shelf - 0.35, trim);
    let floor = shelf + 0.05;
    for (const y of courses) {
      if (y - 0.1 - floor > 0.7) star(p, u, (floor + y - 0.1) / 2, pitch - STILE, y - 0.1 - floor);
      floor = y;
    }
  }
}

function streetNiche(p: FacePainter, u: number, w: number, top: number, trim: string): void {
  const spring = top - PLINTH - 0.15 - archHeight(w, 0);
  if (spring < 0.4) return;
  p.add('sandstone', againstWall(pishtaq(w, spring, 0.15, 0.1)), { u, y: PLINTH, out: 0 }, colour(trim), true);
  p.add('interior', archPanel(w, spring), { u, y: PLINTH, out: 0.012 }, colour('#ffffff'));
}

/** Two crossed squares and a disc, white and slate on red, inside a thin white line. */
function star(p: FacePainter, u: number, y: number, w: number, h: number): void {
  const white = colour(STONE.white);
  const [halfW, halfH] = [w / 2 - 0.12, h / 2 - 0.12];
  for (const s of [-1, 1]) {
    p.box('marble', u + s * halfW, y - halfH, 0, [0.05, halfH * 2, 0.02], white);
    p.box('marble', u, y + s * halfH - 0.025, 0, [halfW * 2, 0.05, 0.02], white);
  }
  const size = Math.min(halfW, halfH) * 1.15;
  for (const [turn, out] of [[0, 0.012], [Math.PI / 4, 0.02]] as const) {
    const at = p.matrix({ u, y, out }).multiply(new Matrix4().makeRotationZ(turn)).multiply(new Matrix4().makeTranslation(0, -size / 2, 0));
    p.place('marble', UNIT_BOX, at.scale(new Vector3(size, size, 0.02)), white);
  }
  p.place('plain', DISC, p.matrix({ u, y, out: 0.032, scale: [size * 0.78, size * 0.78, 0.012] }), colour('#4d5a5e'));
  p.place('marble', DISC, p.matrix({ u, y, out: 0.04, scale: [size * 0.3, size * 0.3, 0.012] }), white);
}
