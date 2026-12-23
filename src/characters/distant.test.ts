import { CylinderGeometry, Float32BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { thinned } from './distant';

/** About as tall and wide as a person, and far more finely cut. */
const figure = new CylinderGeometry(0.25, 0.35, 1.7, 48, 60);
figure.setAttribute('skinWeight', new Float32BufferAttribute(new Float32Array(figure.getAttribute('position').count * 4), 4));

describe('a person far off', () => {
  const thin = thinned(figure);

  it('is drawn with a fraction of the triangles', () => {
    expect(thin.index!.count).toBeLessThan(figure.index!.count * 0.5);
    expect(thin.index!.count).toBeGreaterThan(300);
  });

  it('shares its corners with the stand-in, so nothing is loaded twice', () => {
    for (const [name, attribute] of Object.entries(figure.attributes)) expect(thin.getAttribute(name)).toBe(attribute);
  });

  it('has no triangle without an area and is made only once', () => {
    const index = thin.index!;
    for (let i = 0; i < index.count; i += 3) expect(new Set([index.getX(i), index.getX(i + 1), index.getX(i + 2)]).size).toBe(3);
    expect(thinned(figure)).toBe(thin);
  });
});
