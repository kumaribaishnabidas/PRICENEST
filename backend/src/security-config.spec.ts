import {
  getSecurityHeaders,
  isCorsOriginAllowed,
  parseAllowedOrigins,
} from './security-config';

describe('security configuration', () => {
  describe('parseAllowedOrigins', () => {
    it('splits, trims, and removes empty entries', () => {
      expect(parseAllowedOrigins(' https://app.example, ,http://localhost:3000 '))
        .toEqual(['https://app.example', 'http://localhost:3000']);
    });

    it('defaults to an empty allowlist', () => {
      expect(parseAllowedOrigins(undefined)).toEqual([]);
    });
  });

  describe('isCorsOriginAllowed', () => {
    const allowed = ['https://app.example'];

    it('allows an exact configured origin', () => {
      expect(isCorsOriginAllowed('https://app.example', allowed)).toBe(true);
    });

    it('rejects an unconfigured origin and does not use substring matching', () => {
      expect(isCorsOriginAllowed('https://app.example.attacker.test', allowed)).toBe(false);
      expect(isCorsOriginAllowed('https://attacker.test', allowed)).toBe(false);
    });

    it('allows requests without an Origin header', () => {
      expect(isCorsOriginAllowed(undefined, [])).toBe(true);
    });
  });

  describe('getSecurityHeaders', () => {
    it('returns baseline headers outside production without HSTS', () => {
      const headers = getSecurityHeaders(false);
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['Strict-Transport-Security']).toBeUndefined();
    });

    it('adds HSTS in production', () => {
      expect(getSecurityHeaders(true)['Strict-Transport-Security'])
        .toBe('max-age=31536000; includeSubDomains');
    });
  });
});
