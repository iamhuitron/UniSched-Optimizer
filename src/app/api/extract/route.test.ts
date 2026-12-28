import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockExtractScheduleLocally = vi.fn();

vi.mock('@/lib/local-parse', () => ({
  extractScheduleLocally: (...args: unknown[]) => mockExtractScheduleLocally(...args),
}));

import { POST } from './route';

function makeFormRequest(fields: Record<string, string | File>): Request {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }
  return new Request('http://localhost/api/extract', { method: 'POST', body: form });
}

describe('POST /api/extract', () => {
  beforeEach(() => {
    mockExtractScheduleLocally.mockReset();
  });

  it('returns 400 when request body is not valid FormData', async () => {
    const req = new Request('http://localhost/api/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{invalid',
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/No se pudo leer/);
  });

  it('returns 400 when file field is missing', async () => {
    const res = await POST(makeFormRequest({ hint: 'UNAM' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Falta el archivo/);
  });

  it('returns 400 for unsupported MIME type', async () => {
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    const res = await POST(makeFormRequest({ file }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Tipo de archivo no soportado/);
  });

  it('returns 400 when file is empty', async () => {
    const file = new File([], 'empty.pdf', { type: 'application/pdf' });
    const res = await POST(makeFormRequest({ file }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/vacío/);
  });

  it('returns 400 when file exceeds 15MB', async () => {
    const big = new Uint8Array(15 * 1024 * 1024 + 1);
    const file = new File([big], 'huge.pdf', { type: 'application/pdf' });
    const res = await POST(makeFormRequest({ file }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/15MB/);
  });

  it('returns 400 when file bytes do not match declared MIME type', async () => {
    const spoofed = new File(['<html>not a pdf</html>'], 'fake.pdf', { type: 'application/pdf' });
    const res = await POST(makeFormRequest({ file: spoofed }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/no coincide con el formato/i);
    expect(mockExtractScheduleLocally).not.toHaveBeenCalled();
  });

  it('returns 422 when parser finds no subjects', async () => {
    mockExtractScheduleLocally.mockResolvedValue({
      dataset: { subjects: [] },
      warnings: ['tabla vacia'],
    });
    const file = new File(['%PDF-1.4'], 'empty.pdf', { type: 'application/pdf' });
    const res = await POST(makeFormRequest({ file }));
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.warnings).toEqual(['tabla vacia']);
  });

  it('returns 200 with sourceFile and trimmed institution hint on success', async () => {
    mockExtractScheduleLocally.mockResolvedValue({
      dataset: { subjects: [{ code: '101', name: 'Calculo', groups: [] }] },
      warnings: [],
    });
    const file = new File(['%PDF-1.4'], 'horario.pdf', { type: 'application/pdf' });
    const res = await POST(makeFormRequest({ file, hint: '  UNAM  ' }));
    expect(res.status).toBe(200);
    expect(mockExtractScheduleLocally).toHaveBeenCalledWith(
      expect.any(Buffer),
      'application/pdf',
      { institution: 'UNAM' }
    );
    const body = await res.json();
    expect(body.dataset.sourceFile).toBe('horario.pdf');
    expect(body.dataset.subjects).toHaveLength(1);
  });

  it('returns a generic 500 error without leaking internal exception messages', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockExtractScheduleLocally.mockRejectedValue(new Error('corrupt stream /secret/path'));
    const file = new File(['%PDF-1.4'], 'bad.pdf', { type: 'application/pdf' });
    const res = await POST(makeFormRequest({ file }));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).not.toContain('corrupt stream');
    expect(body.error).not.toContain('/secret/path');
  });
});
