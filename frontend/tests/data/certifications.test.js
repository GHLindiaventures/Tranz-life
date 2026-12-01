import { describe, expect, it } from 'vitest';
import { CERTIFICATIONS } from '../../src/data/certifications.js';

describe('CERTIFICATIONS', () => {
  it('defines complete entries for fssai, dpiit, and msme', () => {
    for (const key of ['fssai', 'dpiit', 'msme']) {
      const cert = CERTIFICATIONS[key];
      expect(cert, `missing ${key}`).toBeDefined();
      expect(cert.code).toBeTruthy();
      expect(cert.headline).toBeTruthy();
      expect(cert.img).toMatch(/\.webp/);
      expect(cert.facts.length).toBeGreaterThanOrEqual(4);
    }
  });
});
