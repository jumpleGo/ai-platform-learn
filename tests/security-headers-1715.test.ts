import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

describe('security headers', () => {
  it('adds HSTS and nosniff to every route', async () => {
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((rule) => rule.source === '/:path*');

    expect(globalRule).toBeDefined();
    const headers = Object.fromEntries(
      globalRule!.headers.map(({ key, value }) => [key.toLowerCase(), value]),
    );
    expect(headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(headers['x-content-type-options']).toBe('nosniff');
  });
});
