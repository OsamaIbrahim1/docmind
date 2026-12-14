import { l2Normalize, toVectorLiteral } from './vector';

describe('l2Normalize', () => {
  it('returns a unit vector', () => {
    const out = l2Normalize([3, 4]);
    expect(out[0]).toBeCloseTo(0.6);
    expect(out[1]).toBeCloseTo(0.8);
  });
  it('keeps a zero vector unchanged', () => {
    expect(l2Normalize([0, 0])).toEqual([0, 0]);
  });
});

describe('toVectorLiteral', () => {
  it('formats for pgvector', () => {
    expect(toVectorLiteral([0.5, -1, 2])).toBe('[0.5,-1,2]');
  });
  it('rejects NaN and Infinity', () => {
    expect(() => toVectorLiteral([1, NaN])).toThrow();
    expect(() => toVectorLiteral([Infinity])).toThrow();
  });
});
