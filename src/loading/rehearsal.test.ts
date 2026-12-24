import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BackSide, BoxGeometry, Group, LOD, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight, RGBADepthPacking, Scene, type Material, type MeshDepthMaterial,
  type Object3D, type WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { Compiling, drawAll } from './rehearsal';

const box = new BoxGeometry();
const [stone, leaf] = [new MeshBasicMaterial({ name: 'stone' }), new MeshBasicMaterial({ name: 'leaf' })];
const mesh = (name: string, material: Material = stone): Mesh => Object.assign(new Mesh(box, material), { name });
const nowhere = {} as WebGLRenderTarget;

/** Whatever a real renderer would come upon: it skips hidden branches and shapes on other layers, and lets an LOD choose. */
function seen(root: Object3D, camera: PerspectiveCamera): Object3D[] {
  if (!root.visible) return [];
  if ((root as LOD).isLOD && (root as LOD).autoUpdate) (root as LOD).update(camera);
  const own = root.layers.test(camera.layers) && ((root as Mesh).isMesh || (root as PointLight).isLight) ? [root] : [];
  return [...own, ...root.children.flatMap((child) => seen(child, camera))];
}

/** A renderer that only writes down what it was asked to do. */
function pretend(scene: Scene, camera: PerspectiveCamera): { renderer: WebGLRenderer; compiled: string[]; drawn: string[][]; lights: number[] } {
  const [compiled, drawn, lights]: [string[], string[][], number[]] = [[], [], []];
  const renderer = {
    setRenderTarget: () => undefined,
    getContext: () => ({ fenceSync: () => null }),
    properties: { get: ({ name }: Material) => ({ currentProgram: name }) },
    compileAsync: (o: Object3D) => { compiled.push(o.name); return Promise.resolve(o); },
    render: () => {
      const all = seen(scene, camera);
      drawn.push(all.filter((o) => (o as Mesh).isMesh).map((o) => o.name));
      lights.push(all.filter((o) => (o as PointLight).isLight).length);
    },
  };
  return { renderer: renderer as unknown as WebGLRenderer, compiled, drawn, lights };
}

beforeEach(() => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('requestAnimationFrame', (next: () => void) => setTimeout(next, 0));
});

describe('the rehearsal', () => {
  const camera = new PerspectiveCamera();
  let scene: Scene;
  let all: Object3D[];
  const rehearse = async (renderer: WebGLRenderer, progress: (share: number) => void = () => undefined): Promise<void> =>
    drawAll(renderer, scene, camera, nowhere, await compileAll(renderer), progress);
  const compileAll = async (renderer: WebGLRenderer, progress?: (share: number) => void): Promise<Compiling> => {
    const compiling = new Compiling(renderer, scene, camera, nowhere, progress);
    await compiling.addAll();
    return compiling;
  };

  beforeEach(() => {
    scene = new Scene();
    const closed = new Group();
    closed.name = 'closed';
    closed.visible = false;
    closed.add(mesh('behind a door'));
    const blade = mesh('sheathed');
    blade.visible = false;
    const tree = new LOD();
    tree.name = 'tree';
    tree.addLevel(mesh('tree near', leaf), 0);
    tree.addLevel(mesh('tree far'), 50);
    const lamp = new Group();
    lamp.name = 'unlit lamp';
    lamp.visible = false;
    lamp.add(new PointLight(), mesh('lamp'));
    scene.add(...Array.from({ length: 6 }, (_, i) => mesh(`wall ${i}`)), closed, blade, tree, lamp, new PointLight());
    all = [];
    scene.traverse((o) => all.push(o));
  });

  it('takes in every shape once, hidden ones and all distances too', async () => {
    const { renderer, compiled, drawn } = pretend(scene, camera);
    await rehearse(renderer);
    const once = [...Array.from({ length: 6 }, (_, i) => `wall ${i}`), 'behind a door', 'sheathed', 'tree near', 'tree far'].sort();
    expect(drawn.flat().sort()).toEqual(once);
    expect([...compiled].sort()).toEqual([...once, 'lamp'].sort());
  });

  it('draws what brings a new shader by itself', async () => {
    const { renderer, drawn } = pretend(scene, camera);
    await rehearse(renderer);
    expect(drawn.slice(0, 2)).toEqual([['wall 0'], ['tree near']]);
  });

  it('never changes how many lights shine', async () => {
    const { renderer, lights } = pretend(scene, camera);
    await rehearse(renderer);
    expect(new Set(lights)).toEqual(new Set([1]));
  });

  it('leaves the scene as it was, even if drawing fails', async () => {
    camera.updateMatrixWorld();
    scene.traverse((o) => { if ((o as LOD).isLOD) (o as LOD).update(camera); });
    const state = (): unknown[] => all.map((o) => [o.name, o.visible, o.layers.mask, o.frustumCulled, (o as LOD).autoUpdate]);
    const before = state();
    const { renderer } = pretend(scene, camera);
    await rehearse(renderer);
    expect(state()).toEqual(before);
    renderer.render = () => { throw new Error('lost'); };
    await expect(rehearse(renderer)).rejects.toThrow('lost');
    expect(state()).toEqual(before);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
  });

  it('has shadows compiled with the materials three will draw them with', async () => {
    const { renderer } = pretend(scene, camera);
    const used: Material[] = [];
    renderer.compileAsync = (o) => { used.push((o as Mesh).material as Material); return Promise.resolve(o); };
    const wall = scene.getObjectByName('wall 0') as Mesh;
    wall.castShadow = true;
    await compileAll(renderer);
    const shadows = used.filter((m): m is MeshDepthMaterial => (m as MeshDepthMaterial).isMeshDepthMaterial);
    expect(shadows.map(({ side, depthPacking }) => [side, depthPacking])).toEqual([[BackSide, RGBADepthPacking]]);
    expect(wall.material).toBe(stone);
  });

  it('draws a shape as soon as its own shaders are there, whatever the others wait for', async () => {
    const { renderer, drawn } = pretend(scene, camera);
    const late: (() => void)[] = [];
    renderer.compileAsync = (o) => ((o as Mesh).material === leaf ? Promise.resolve(o) : new Promise((resolve) => { late.push(() => resolve(o)); }));
    const done = rehearse(renderer);
    await vi.waitFor(() => expect(drawn).toEqual([['tree near']]));
    for (const there of late) there();
    await done;
    expect(drawn[1]).toEqual(['wall 0']);
  });

  it('begins with what is there, and later adds only what has come since', async () => {
    const { renderer, compiled } = pretend(scene, camera);
    const compiling = await compileAll(renderer);
    const first = compiled.length;
    scene.add(mesh('guard'));
    await compiling.addAll();
    expect(compiled.slice(first)).toEqual(['guard']);
  });

  it('counts the shaders that are there', async () => {
    const shares: number[] = [];
    await compileAll(pretend(scene, camera).renderer, (share) => shares.push(share));
    await vi.waitFor(() => expect(shares.at(-1)).toBe(1));
  });

  it('says how far it is, up to the end', async () => {
    const shares: number[] = [];
    await rehearse(pretend(scene, camera).renderer, (share) => shares.push(share));
    expect(shares.at(-1)).toBe(1);
    expect(shares.every((share, i) => i === 0 || share > shares[i - 1])).toBe(true);
  });
});
