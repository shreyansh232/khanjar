import { describe, expect, it } from 'vitest';
import { BoxGeometry, Frustum, Group, Matrix4, Mesh, PerspectiveCamera, Scene, Sphere, Vector3, type Camera, type Object3D, type WebGLRenderer } from 'three';
import { sharedUniforms } from './shaderGlobals';
import { SunRig } from './sunRig';

describe('drawing the shadows of the still world', () => {
  it('draws no picture of the world he stands in, but looks from where he does', () => {
    const scene = new Scene();
    const world = new Group();
    world.add(Object.assign(new Mesh(new BoxGeometry(200, 20, 200)), { castShadow: true }));
    scene.add(world);
    const player = new PerspectiveCamera(60, 1, 0.1, 1500);
    player.position.set(-98, 2, -3);
    const drawn: { from: Vector3; seen: boolean }[] = [];
    const renderer = {
      setRenderTarget: () => undefined,
      render: (_: Object3D, camera: Camera) => {
        camera.updateMatrixWorld();
        const view = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        drawn.push({ from: camera.position.clone(), seen: view.intersectsSphere(new Sphere(new Vector3(), 2000)) });
      },
    };
    const sun = new SunRig(scene);
    for (let frame = 0; frame < 2; frame++) sun.follow(renderer as unknown as WebGLRenderer, scene, player, world);
    expect(drawn).toEqual([{ from: player.position, seen: false }, { from: player.position, seen: false }]);
  });
});

describe('the maps the shaders read', () => {
  it('are always the ones drawn last, whatever the quality', () => {
    const sun = new SunRig(new Scene());
    const sizes = (): (number | undefined)[] => sharedUniforms.uSunMaps.value.map((map) => map?.image.width);
    expect(sizes()).toEqual([4096, 2048, 2048]);
    sun.setQuality(1024);
    expect(sizes()).toEqual([1024, 2048, 512]);
    expect(sharedUniforms.uSunMaps.value[0]).toBe(sun.near.shadow.map?.depthTexture);
  });
});
