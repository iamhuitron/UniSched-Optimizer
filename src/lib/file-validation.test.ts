import { describe, expect, it } from 'vitest';
import { hasMatchingMagicBytes } from './file-validation';

describe('hasMatchingMagicBytes', () => {
  it('accepts valid PDF header', () => {
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj', 'latin1');
    expect(hasMatchingMagicBytes(pdf, 'application/pdf')).toBe(true);
  });

  it('accepts valid PNG, JPEG, and WEBP signatures', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'latin1');

    expect(hasMatchingMagicBytes(png, 'image/png')).toBe(true);
    expect(hasMatchingMagicBytes(jpg, 'image/jpeg')).toBe(true);
    expect(hasMatchingMagicBytes(webp, 'image/webp')).toBe(true);
  });

  it('rejects spoofed MIME headers and truncated buffers', () => {
    const text = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const shortWebp = Buffer.from('RIFF1234', 'latin1');

    expect(hasMatchingMagicBytes(text, 'application/pdf')).toBe(false);
    expect(hasMatchingMagicBytes(text, 'image/png')).toBe(false);
    expect(hasMatchingMagicBytes(text, 'image/jpeg')).toBe(false);
    expect(hasMatchingMagicBytes(shortWebp, 'image/webp')).toBe(false);
    expect(hasMatchingMagicBytes(Buffer.from('%PDF'), 'application/pdf')).toBe(false);
    expect(hasMatchingMagicBytes(Buffer.from('%PDF-1.4'), 'image/png')).toBe(false);
  });
});
