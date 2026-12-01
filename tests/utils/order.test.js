import { describe, expect, it } from 'vitest';
import { SHIPPING } from '../../src/data/shipping.js';
import { filterOrders, orderStatusBucket, periodOptions } from '../../src/features/account/order-filters.js';
import { dayDateTime, orderStage } from '../../src/features/account/order-status.js';
import { planReorder } from '../../src/features/cart/reorder-plan.js';
import { orderRef, priceOrder, REF_PATTERN, toPaise } from '../../src/utils/order.js';

describe('priceOrder', () => {
  it('prices from the catalogue and charges delivery below the free threshold', () => {
    const o = priceOrder([{ id:'inhaler', qty:2, price:1 }]);
    expect(o.items).toEqual([{ id:'inhaler', name:'TranzLife BreatheFree Aromatherapy Inhaler', price:249, qty:2, total:498 }]);
    expect(o.subtotal).toBe(498);
    expect(o.shipping).toBe(SHIPPING.fee);
    expect(o.total).toBe(498 + SHIPPING.fee);
  });
  it('sells the Energy Booster at its catalogue price', () => {
    const o = priceOrder([{ id:'energy', qty:1, price:1 }]);
    expect(o.items).toEqual([{ id:'energy', name:'TranzLife Energy Booster', price:649, qty:1, total:649 }]);
  });
  it('delivers free from the threshold up', () => {
    const o = priceOrder([{ id:'gummies', qty:1 }, { id:'reviva', qty:1 }, { id:'inhaler', qty:1 }]);
    expect(o.subtotal).toBeGreaterThanOrEqual(SHIPPING.freeFrom);
    expect(o.shipping).toBe(0);
  });
  it('refuses empty bags, unknown products, bad quantities and repeats', () => {
    expect(() => priceOrder([])).toThrow(/empty/);
    expect(() => priceOrder([{ id:'nope', qty:1 }])).toThrow(/no longer available/);
    expect(() => priceOrder([{ id:'liver', qty:0 }])).toThrow(/1 to/);
    expect(() => priceOrder([{ id:'liver', qty:1.5 }])).toThrow(/1 to/);
    expect(() => priceOrder([{ id:'liver', qty:SHIPPING.maxQty + 1 }])).toThrow(/1 to/);
    expect(() => priceOrder([{ id:'liver', qty:1 }, { id:'liver', qty:1 }])).toThrow(/twice/);
  });
  it('prices from the catalogue it is given (the backend’s products table, or the live catalogue)', () => {
    const catalogue = [{ id:'inhaler', name:'Inhaler', price:299 }, { id:'sleep-gummies', name:'Sleep Gummies', price:499 }];
    const priced = priceOrder([{ id:'sleep-gummies', qty:2 }, { id:'inhaler', qty:1 }], catalogue);
    expect(priced.subtotal).toBe(499 * 2 + 299);
    expect(priced.items[0]).toEqual({ id:'sleep-gummies', name:'Sleep Gummies', price:499, qty:2, total:998 });
    // a product the catalogue does not have (hidden on the admin panel) cannot be bought
    expect(() => priceOrder([{ id:'gummies', qty:1 }], catalogue)).toThrow(/no longer available/);
  });

  it('converts rupees to paise', () => {
    expect(toPaise(598)).toBe(59800);
  });
});

describe('orderRef', () => {
  it('makes order numbers with the date and 8 unambiguous characters', () => {
    const ref = orderRef(new Date('2026-11-23T10:00:00Z'), new Uint8Array([0, 1, 2, 3, 30, 31, 32, 255]));
    expect(ref).toBe('TL-261123-2345YZ2Z');
    expect(REF_PATTERN.test(ref)).toBe(true);
    expect(ref.length).toBeLessThanOrEqual(35); // short enough for a UPI payment note
  });
});

describe('orderStage and placed timing', () => {
  it('formats order placed date with time in Indian locale', () => {
    const out = dayDateTime('2026-12-01T05:33:00.000Z');
    expect(out).toMatch(/2026/);
    expect(out).toMatch(/:/);
  });

  it('describes cancelled orders accurately for unpaid, paid refund-pending and refunded states', () => {
    expect(orderStage({ status:'cancelled', cancelledAt:'2026-12-01T05:33:00.000Z', cancelReason:'Ordered by mistake.' }).note)
      .toMatch(/Cancelled on .*Ordered by mistake\. This order was cancelled before payment\./);
    expect(orderStage({ status:'cancelled', cancelReason:'Changed mind.', payment:{ paidAt:'2026-12-01T05:30:00.000Z' } }).note)
      .toMatch(/Your refund is being processed/);
    expect(orderStage({ status:'cancelled', refund:{ at:'2026-12-01T06:00:00.000Z', note:'UTR 123' }, payment:{ paidAt:'2026-12-01T05:30:00.000Z' } }).note)
      .toMatch(/Refund completed on .*UTR 123/);
  });
});

describe('order search and filters', () => {
  const sample = [
    { ref:'TL-261201-AAAA1111', status:'verifying', deliveryStep:null, createdAt:'2026-12-01T06:00:00.000Z',
      items:[{ name:'TranzLife Liver Booster' }], deliverTo:{ name:'Mani', city:'Khanapur', state:'Telangana', pincode:'504203', phone:'6305057191' }, payment:{ utr:'123456789012' } },
    { ref:'TL-261115-BBBB2222', status:'paid', deliveryStep:'packed', createdAt:'2026-11-15T06:00:00.000Z',
      items:[{ name:'TranzLife Reviva Roll-On' }], deliverTo:{ name:'Mani', city:'Hyderabad', state:'Telangana', pincode:'500001', phone:'6305057191' }, payment:{ utr:'999988887777' } },
    { ref:'TL-260110-CCCC3333', status:'paid', deliveryStep:'delivered', createdAt:'2026-01-10T06:00:00.000Z',
      items:[{ name:'TranzLife CycleRelief Roll-On' }], deliverTo:{ name:'Asha', city:'Bengaluru', state:'Karnataka', pincode:'560038', phone:'9876543210' }, payment:{} },
    { ref:'TL-251205-DDDD4444', status:'cancelled', deliveryStep:null, createdAt:'2025-12-05T06:00:00.000Z',
      items:[{ name:'TranzLife Liver Booster' }], deliverTo:{ name:'Mani', city:'Nirmal', state:'Telangana', pincode:'504106', phone:'6305057191' }, payment:{} }
  ];
  const now = new Date('2026-12-01T12:00:00.000Z').getTime();

  it('buckets every order into one status filter and computes period options', () => {
    expect(sample.map(orderStatusBucket)).toEqual(['pending', 'on_the_way', 'delivered', 'cancelled']);
    expect(periodOptions(sample).map(p => p.key)).toEqual(['all', '30d', '6m', '2026', '2025']);
    expect(periodOptions(sample)[0].label).toBe('All orders');
  });

  it('filters by status, search terms and time period together with dynamic tab counts', () => {
    const byQuery = filterOrders(sample, { q:'liver', status:'all', period:'all', now });
    expect(byQuery.filtered.map(o => o.ref)).toEqual(['TL-261201-AAAA1111', 'TL-251205-DDDD4444']);
    expect(byQuery.counts).toEqual({ all:2, pending:1, on_the_way:0, delivered:0, cancelled:1 });

    const byTime = filterOrders(sample, { q:'', status:'all', period:'30d', now });
    expect(byTime.filtered.map(o => o.ref)).toEqual(['TL-261201-AAAA1111', 'TL-261115-BBBB2222']);

    const byYearAndStatus = filterOrders(sample, { q:'cyclerelief', status:'delivered', period:'2026', now });
    expect(byYearAndStatus.filtered.map(o => o.ref)).toEqual(['TL-260110-CCCC3333']);
  });
});

describe('Buy Again reorder planner', () => {
  const products = new Map([['gummies', { id:'gummies', name:'PulmoClear Gummies' }], ['liver', { id:'liver', name:'Liver Booster' }]]);
  const soldOut = new Set(['liver']);
  const opts = {
    findProduct: id => products.get(id) || null,
    isSoldOut: id => soldOut.has(id),
    canBuy: () => 5
  };

  it('adds active in-stock items and skips sold-out or hidden items', () => {
    const out = planReorder([
      { id:'gummies', name:'PulmoClear Gummies', qty:2 },
      { id:'liver', name:'Liver Booster', qty:1 },
      { id:'deleted-item', name:'Old Tonic', qty:1 }
    ], { ...opts, existingQty: id => (id === 'gummies' ? 1 : 0) });
    expect(out.adds).toEqual([{ id:'gummies', name:'PulmoClear Gummies', qty:3 }]);
    expect(out.skipped).toEqual(['Liver Booster', 'Old Tonic']);
    expect(out.capped).toBe(false);
  });

  it('clamps to max limit and flags alreadyMaxed when bag is full', () => {
    const capped = planReorder([{ id:'gummies', qty:4 }], { ...opts, existingQty: () => 3 });
    expect(capped.adds).toEqual([{ id:'gummies', name:'PulmoClear Gummies', qty:5 }]);
    expect(capped.capped).toBe(true);

    const maxed = planReorder([{ id:'gummies', qty:2 }], { ...opts, existingQty: () => 5 });
    expect(maxed.adds).toEqual([]);
    expect(maxed.alreadyMaxed).toBe(true);
  });

  it('builds a clean temporary checkout list when existingQty is omitted', () => {
    const out = planReorder([
      { id:'gummies', name:'PulmoClear Gummies', qty:3 },
      { id:'liver', name:'Liver Booster', qty:2 }
    ], opts);
    expect(out.adds).toEqual([{ id:'gummies', name:'PulmoClear Gummies', qty:3 }]);
    expect(out.skipped).toEqual(['Liver Booster']);
    expect(out.capped).toBe(false);
    expect(out.alreadyMaxed).toBe(false);
  });
});
