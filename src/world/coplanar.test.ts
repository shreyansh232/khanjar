import { Mesh, Scene, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../core/collision';
import { agraKit } from './agra/registry';
import { terrainMesh } from './agra/terrain';
import { addBuildings } from './buildings';
import { addLayoutColliders } from './colliders';
import { clashes, Faces, places, type Clash } from './coplanar';
import { addFort } from './fort';
import { addCellBars } from './fortCellBars';
import { addGround } from './ground';
import { drawn, NAMED, Noted, type Square } from './noted';
import { addRoofs } from './roofs';
import { addSafehouse } from './safehouse';
import { Solids } from './solids';
import { addStalls } from './stalls';
import { addStreetLife } from './streetlife';

/** Overlap smaller than this is a sliver at a joint, not a patch anyone sees, m². */
const SEEN = 0.05;

/** Every piece of the world as buildWorld draws it, without plants. */
function pieces(): Noted {
  const collision = new CollisionWorld();
  addLayoutColliders(collision);
  const town = new Noted();
  addGround(town);
  addBuildings(town);
  addRoofs(town, collision);
  addSafehouse(town);
  addStalls(town, collision);
  addStreetLife(town, collision);
  addFort(town);
  agraKit().draw(town);
  return town;
}

/** What is drawn without a batch, where it stands. */
function others(): Mesh[] {
  const scene = new Scene();
  addCellBars(scene, NAMED);
  scene.add(terrainMesh(NAMED.dirt));
  scene.updateMatrixWorld();
  const meshes: Mesh[] = [];
  scene.traverse((object) => {
    if (object instanceof Mesh) meshes.push(new Mesh(object.geometry.clone().applyMatrix4(object.matrixWorld), object.material));
  });
  return meshes;
}

const isOn = ({ x, z, side }: Square, { at }: Clash): boolean => at.x >= x && at.x < x + side && at.z >= z && at.z < z + side;

describe('the drawn world', () => {
  it('has no two differently painted faces fighting over one plane', () => {
    const fixed = others();
    const faces = new Faces();
    const found: Clash[] = [];
    let looked = 0;
    for (const { square, notes } of pieces().squares()) {
      faces.start(square);
      for (const { geometry, material } of [...drawn(notes), ...fixed]) {
        // The dust is a see-through film over a surface, blended with it and never fighting it.
        if ((material as Material).name !== 'dust') faces.add(geometry, (material as Material).name);
      }
      const solids = new Solids(notes);
      found.push(...clashes(faces, (point) => solids.has(point)).filter((clash) => isOn(square, clash)));
      looked += faces.count;
    }
    expect(looked).toBeGreaterThan(100_000); // the search would pass on an empty world
    const seen = places(found).filter((place) => place.area > SEEN);
    const lines = seen.map((p) => `${p.area.toFixed(2)} m2 at ${p.at.toArray().map((n) => n.toFixed(2)).join(', ')} facing ${p.normal.toArray().map(Math.round).join(',')}: ${p.paints.join(' / ')}`);
    expect(lines).toEqual([]);
  }, 120_000);
});
