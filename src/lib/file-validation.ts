const PDF_MAGIC = Buffer.from('%PDF-', 'latin1');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const RIFF_MAGIC = Buffer.from('RIFF', 'latin1');
const WEBP_MAGIC = Buffer.from('WEBP', 'latin1');

/**
 * Verifies that uploaded file bytes start with the expected signature for the
 * declared MIME type, rather than trusting the client Content-Type header alone.
 */
export function hasMatchingMagicBytes(buffer: Buffer, mimeType: string): boolean {
  switch (mimeType) {
    case 'application/pdf':
      return buffer.length >= PDF_MAGIC.length && buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
    case 'image/png':
      return buffer.length >= PNG_MAGIC.length && buffer.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC);
    case 'image/jpeg':
      return buffer.length >= JPEG_MAGIC.length && buffer.subarray(0, JPEG_MAGIC.length).equals(JPEG_MAGIC);
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).equals(RIFF_MAGIC) &&
        buffer.subarray(8, 12).equals(WEBP_MAGIC)
      );
    default:
      return false;
  }
}
