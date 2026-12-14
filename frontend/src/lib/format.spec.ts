import { formatBytes, validateFile } from './format';

describe('formatBytes', () => {
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('validateFile', () => {
  it('accepts supported files', () => {
    expect(validateFile({ name: 'Report.PDF', size: 1000 })).toBe(null);
    expect(validateFile({ name: 'notes.md', size: 1 })).toBe(null);
  });
  it('rejects wrong type, empty and huge files', () => {
    expect(validateFile({ name: 'a.docx', size: 1000 })).toMatch(/Only PDF/);
    expect(validateFile({ name: 'a.txt', size: 0 })).toMatch(/empty/);
    expect(validateFile({ name: 'a.pdf', size: 11 * 1024 * 1024 })).toMatch(/larger than 10 MB/);
  });
});
