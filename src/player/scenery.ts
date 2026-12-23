// The drawn scenery as the lens cares about it: one piece for each mesh, or each copy of an instanced one, with the
// place it takes up. Listing them is quick; their triangles are read later, a few at a time (lensGrid.ts).
import { type BatchedMesh, Box3, type BufferGeometry, type InstancedMesh, type LOD, Matrix4, type Mesh, type Object3D } from 'three';

export interface Piece {
  readonly geometry: BufferGeometry;
  readonly matrix: Matrix4;
  readonly box: Box3;
  readonly triangles: number;
  /** Number of its first triangle, counted through all the pieces. */
  readonly first: number;
  /** How many of its triangles have been read. */
  read: number;
}

/** Every piece drawn under `world` that reaches into the heights from `low` to `high`. */
export function piecesOf(world: Object3D, low: number, high: number): Piece[] {
  const pieces: Piece[] = [];
  let first = 0;
  const add = (geometry: BufferGeometry, matrix: Matrix4): void => {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!.clone().applyMatrix4(matrix);
    if (box.max.y < low || box.min.y > high) return; // lawns and flower beds: thousands of copies
    const triangles = Math.floor((geometry.getIndex() ?? geometry.getAttribute('position')).count / 3);
    pieces.push({ geometry, matrix, box, triangles, first, read: 0 });
    first += triangles;
  };
  const visit = (o: Object3D): void => {
    // Distant scenery is drawn without shadows, or many shapes in one batch (the far town); the player never gets near it.
    // Tree crowns make way for the lens by themselves.
    if ((o as Mesh).isMesh && !(o as BatchedMesh).isBatchedMesh && o.receiveShadow && !thinsOut(o as Mesh)) {
      const { geometry } = o as Mesh;
      if (!(o as InstancedMesh).isInstancedMesh) add(geometry, o.matrixWorld);
      else for (let i = 0; i < (o as InstancedMesh).count; i++) add(geometry, placeOf(o as InstancedMesh, i));
    }
    // Of something drawn in several degrees of detail, the one seen from close by.
    const parts = (o as LOD).isLOD ? [(o as LOD).levels[0].object] : o.children;
    for (const part of parts) visit(part);
  };
  world.updateMatrixWorld(true);
  visit(world);
  return pieces;
}

function placeOf(mesh: InstancedMesh, copy: number): Matrix4 {
  const place = new Matrix4();
  mesh.getMatrixAt(copy, place);
  return place.premultiply(mesh.matrixWorld);
}

/** Drawn so that it thins out between the lens and the player (tree crowns). */
function thinsOut({ material }: Mesh): boolean {
  return [material].flat().some((m) => m.userData.thinsOut === true);
}

/** Writes the corners of the piece's `triangle` into `out`, nine numbers, world space. */
export function readCorners({ geometry, matrix }: Piece, triangle: number, out: Float64Array): void {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const m = matrix.elements;
  for (let v = 0; v < 3; v++) {
    const at = index ? index.getX(triangle * 3 + v) : triangle * 3 + v;
    const x = position.getX(at);
    const y = position.getY(at);
    const z = position.getZ(at);
    out[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
}
