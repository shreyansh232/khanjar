// Runs in the page before the game: makes every shader one this machine has never compiled. Systems keep compiled
// shaders for years, so on a developer's machine a "first" visit is some 20 s shorter than a player's really is. Pages that
// share a `__shaderSalt` share their shaders.
(() => {
  const never = window.__shaderSalt ?? 1e6 + Math.floor(Math.random() * 1e8);
  const gl = WebGL2RenderingContext.prototype;
  const { shaderSource } = gl;
  gl.shaderSource = function cold(shader, source) {
    const test = source.includes('gl_Position') ? `gl_VertexID < -${never}` : `gl_FragCoord.x < -${never}.0`;
    const own = source.includes('#version 300 es') ? source.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, (main) => `${main} if (${test}) return;`) : source;
    return shaderSource.call(this, shader, own);
  };
})();
