// Smooth repeatable noise for ground colour and rough edges: 0..1, about one hill per `scale` metres.
function lattice(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function noise(x: number, z: number, scale: number): number {
  const [u, v] = [x / scale, z / scale];
  const [ix, iz] = [Math.floor(u), Math.floor(v)];
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const [fx, fz] = [ease(u - ix), ease(v - iz)];
  const near = lattice(ix, iz) * (1 - fx) + lattice(ix + 1, iz) * fx;
  const far = lattice(ix, iz + 1) * (1 - fx) + lattice(ix + 1, iz + 1) * fx;
  return near * (1 - fz) + far * fz;
}
