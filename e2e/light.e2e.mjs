// End-to-end light: the sky volume baked at load says how much of the sky each spot sees. Nothing fails loudly when it
// is wrong (the world is only darker), so this reads cells back from the graphics card and compares places.
import { bootGame } from './harness.mjs';

const game = await bootGame();
const { check, run } = game;
let failed = 1;

/** Mean share of sky (0..1) at each world point, read from the texture the materials light themselves by. */
const skyAt = (points) => run(async (points) => {
  const { sharedUniforms: u } = await import('/src/render/shaderGlobals.ts');
  const { renderer } = window.__khanjar;
  const gl = renderer.getContext();
  const texture = u.uSkyVolume.value;
  const { width, height, depth } = texture.image;
  const [min, size] = [u.uVolumeMin.value, u.uVolumeSize.value];
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame);
  const cell = new Float32Array(4);
  const seen = points.map(([x, y, z]) => {
    const at = [[x - min.x, size.x, width], [z - min.z, size.z, height], [y - min.y, size.y, depth]].map(([d, s, n]) => Math.floor((d / s) * n));
    gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, renderer.properties.get(texture).__webglTexture, 0, at[2]);
    gl.readPixels(at[0], at[1], 1, 1, gl.RGBA, gl.FLOAT, cell);
    return +cell[3].toFixed(3);
  });
  gl.deleteFramebuffer(frame);
  renderer.resetState();
  return { seen, error: gl.getError() };
}, points);

/** The bake waits for a worker, so on a quick machine the game can be under way before it is there. */
const baked = () => run(async () => {
  const { sharedUniforms: u } = await import('/src/render/shaderGlobals.ts');
  const giveUp = performance.now() + 60_000;
  while (u.uVolumeSize.value.x <= 1 && performance.now() < giveUp) await new Promise((next) => setTimeout(next, 100));
});

try {
  await game.begin();
  await baked();
  // The square's own sample would stand 4 m from a house, so open sky is measured above the roofs instead.
  const places = { open: [-60, 14, 10], street: [0, 1.5, -20], guardroom: [-82, 1.5, 15] };
  const { seen, error } = await skyAt(Object.values(places));
  const [open, street, guardroom] = seen;
  check('sky volume can be read back', error === 0 && seen.every(Number.isFinite), { error, ...seen });
  check('the air above the roofs sees nearly all of the sky', open > 0.9 && open <= 1.05, `${open}`);
  check('a street between houses sees about half of it', street > 0.2 && street < 0.7, `street ${street}, open ${open}`);
  check('a room sees almost none', guardroom < 0.2 && guardroom < street, `room ${guardroom}`);
  check('no page errors', game.errors.length === 0, game.errors);
  failed = 0;
} finally {
  failed = (await game.finish()) || failed;
}
process.exit(failed ? 1 : 0);
