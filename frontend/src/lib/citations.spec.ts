import { splitCitations } from './citations';

describe('splitCitations', () => {
  it('returns plain text unchanged', () => {
    expect(splitCitations('no citations here')).toEqual([{ type: 'text', value: 'no citations here' }]);
  });

  it('finds single and adjacent citations', () => {
    expect(splitCitations('A [1] and B [2][3].')).toEqual([
      { type: 'text', value: 'A ' },
      { type: 'cite', numbers: [1], raw: '[1]' },
      { type: 'text', value: ' and B ' },
      { type: 'cite', numbers: [2], raw: '[2]' },
      { type: 'cite', numbers: [3], raw: '[3]' },
      { type: 'text', value: '.' },
    ]);
  });

  it('understands [1, 2]', () => {
    const segs = splitCitations('Fact [1, 2].');
    expect(segs[1]).toEqual({ type: 'cite', numbers: [1, 2], raw: '[1, 2]' });
  });

  it('expands ranges like [2-6]', () => {
    const segs = splitCitations('Listed in the contents [2-6] and [1, 3-4].');
    expect(segs[1]).toEqual({ type: 'cite', numbers: [2, 3, 4, 5, 6], raw: '[2-6]' });
    expect(segs[3]).toEqual({ type: 'cite', numbers: [1, 3, 4], raw: '[1, 3-4]' });
  });

  it('keeps absurd or backwards ranges as endpoints', () => {
    expect((splitCitations('[6-2]')[0] as any).numbers).toEqual([6, 2]);
    expect((splitCitations('[1-99]')[0] as any).numbers).toEqual([1, 99]);
  });

  it('ignores brackets that are not citations', () => {
    expect(splitCitations('array[i] and [abc] and [1234]')).toEqual([{ type: 'text', value: 'array[i] and [abc] and [1234]' }]);
  });

  it('keeps HTML as text so React escapes it', () => {
    const segs = splitCitations('<img src=x onerror=alert(1)> [1]');
    expect(segs[0]).toEqual({ type: 'text', value: '<img src=x onerror=alert(1)> ' });
  });
});
