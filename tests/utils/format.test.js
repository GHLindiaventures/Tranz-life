import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '../../src/data/products.js';
import { inr, productTitle } from '../../src/utils/format.js';

describe('inr', () => {
  it('formats rupees with Indian digit grouping', () => {
    expect(inr(549)).toBe('₹549');
    expect(inr(125000)).toBe('₹1,25,000');
  });
});

describe('productTitle', () => {
  it('removes leading TranzLife brand prefix for all catalog products', () => {
    for (const p of PRODUCTS) {
      expect(productTitle(p.name)).not.toMatch(/^TranzLife\b/i);
    }
    expect(productTitle('TranzLife Energy Booster')).toBe('Energy Booster');
    expect(productTitle('tranzlife   Lung Booster Gummies')).toBe('Lung Booster Gummies');
    expect(productTitle('Reviva Roll-On')).toBe('Reviva Roll-On');
    expect(productTitle(null)).toBe('');
  });
});
