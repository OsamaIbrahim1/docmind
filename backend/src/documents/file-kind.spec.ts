import { detectFileKind, fixMultipartFilename, safeFilename } from './file-kind';

describe('detectFileKind', () => {
  it('detects PDFs by magic bytes even with a wrong extension', () => {
    expect(detectFileKind(Buffer.from('%PDF-1.7 ...'), 'notes.txt')).toBe('pdf');
  });
  it('accepts .txt and .md text files', () => {
    expect(detectFileKind(Buffer.from('hello'), 'a.txt')).toBe('text');
    expect(detectFileKind(Buffer.from('# hi'), 'A.MD')).toBe('text');
  });
  it('rejects binary content named .txt', () => {
    expect(detectFileKind(Buffer.from([0x4d, 0x5a, 0x00, 0x01]), 'virus.txt')).toBe(null);
  });
  it('rejects a fake PDF that is really an exe', () => {
    expect(detectFileKind(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), 'report.pdf')).toBe(null);
  });
  it('rejects empty files and unknown types', () => {
    expect(detectFileKind(Buffer.alloc(0), 'a.txt')).toBe(null);
    expect(detectFileKind(Buffer.from('hello'), 'a.docx')).toBe(null);
  });
});

describe('safeFilename', () => {
  it('strips directories and control characters', () => {
    expect(safeFilename('../../etc/passwd')).toBe('passwd');
    expect(safeFilename('C:\\x\\report\u0000.pdf')).toBe('report.pdf');
  });
  it('falls back for empty names and caps the length', () => {
    expect(safeFilename('')).toBe('document');
    expect(safeFilename('a'.repeat(500))).toHaveLength(150);
  });
});

describe('fixMultipartFilename', () => {
  it('repairs UTF-8 names that were read as latin1', () => {
    const arabic = 'سيرة ذاتية.pdf';
    const garbled = Buffer.from(arabic, 'utf8').toString('latin1');
    expect(fixMultipartFilename(garbled)).toBe(arabic);
  });
  it('leaves ASCII and already-correct Unicode names alone', () => {
    expect(fixMultipartFilename('Osama Ibrahim.pdf')).toBe('Osama Ibrahim.pdf');
    expect(fixMultipartFilename('سيرة.pdf')).toBe('سيرة.pdf');
  });
  it('leaves names that are not valid UTF-8 when re-decoded', () => {
    expect(fixMultipartFilename('caf\u00e9.pdf')).toBe('caf\u00e9.pdf');
  });
});
