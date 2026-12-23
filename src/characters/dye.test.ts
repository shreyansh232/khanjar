import { BufferAttribute, BufferGeometry, Color } from 'three';
import { describe, expect, it } from 'vitest';
import { dyed, SLOTS } from './dye';

function cloth(slots: readonly (typeof SLOTS)[number][]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(slots.length * 3), 3));
  g.setAttribute('_look', new BufferAttribute(Uint8Array.from(slots.flatMap((s) => [SLOTS.indexOf(s), 255, 200, 128])), 4, true));
  return g;
}

describe('dyed', () => {
  it('colours each vertex by its piece of the outfit and shares the other buffers', () => {
    const source = cloth(['main', 'sash']);
    const out = dyed(source, { main: 0x232d52, sash: 0x8f2a1e });
    const colour = out.getAttribute('color');
    const main = new Color(0x232d52);
    expect(colour.getX(0)).toBeCloseTo(main.r, 3);
    expect(colour.getZ(0)).toBeCloseTo(main.b, 3);
    expect(colour.getX(1)).toBeCloseTo(new Color(0x8f2a1e).r, 3);
    expect(out.getAttribute('position')).toBe(source.getAttribute('position'));
    expect(source.getAttribute('color')).toBeUndefined();
  });

  it('gives pieces nobody chose a colour for their natural one', () => {
    const colour = dyed(cloth(['steel']), {}).getAttribute('color');
    expect(colour.getX(0)).toBeGreaterThan(0.3);
  });
});
