import { describe, expect, it } from 'vitest';
import { detourWaypoint, streetOf } from './navigation';

describe('streetOf', () => {
  it('classifies the cross', () => {
    expect(streetOf({ x: 1, z: 20 })).toBe('main');
    expect(streetOf({ x: -20, z: 1 })).toBe('lane');
    expect(streetOf({ x: 0, z: 0 })).toBe('junction');
    expect(streetOf({ x: 10, z: 10 })).toBe('off');
  });
});

describe('detourWaypoint', () => {
  it('goes straight along one street', () => {
    expect(detourWaypoint({ x: 1, z: 20 }, { x: -1, z: -20 })).toEqual({ x: -1, z: -20 });
  });
  it('routes via the junction between street arms', () => {
    expect(detourWaypoint({ x: 1, z: 20 }, { x: -20, z: 1 })).toEqual({ x: 0, z: 0 });
  });
});
