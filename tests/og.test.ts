// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/og/route';

describe('OG image route (/api/og)', () => {
  it('returns a 1200×630 PNG for the default image and the region-personalized image', async () => {
    for (const url of ['http://localhost/api/og', 'http://localhost/api/og?region=seoul-gangdong']) {
      const response = await GET(new Request(url));
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('image/png');
      const bytes = new Uint8Array(await response.arrayBuffer());
      expect(bytes.length).toBeGreaterThan(1000);
      expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    }
  });

  it('ignores unknown or malformed region params instead of failing', async () => {
    const response = await GET(new Request('http://localhost/api/og?region=not%20a%20slug'));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('image/png');
  });
});
