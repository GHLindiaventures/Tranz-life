// Account checks shared by the website and the backend: profile and saved addresses.
import { describe, expect, it } from 'vitest';
import { calcReturnRefund, checkAddress, checkProfile, computeReturnSummary, DELIVERY_STEPS } from '../../src/utils/account.js';

const home = { name:'Asha Rao', phone:'+91 98765 43210', address:'12 MG Road, Indiranagar', city:'Bengaluru', state:'Karnataka', pincode:'560038' };

describe('checkProfile', () => {
  it('tidies the name and email, and keeps only known genders', () => {
    expect(checkProfile({ name:'  Asha   Rao ', email:'ASHA@Example.com', gender:'robot' }))
      .toEqual({ profile:{ name:'Asha Rao', email:'asha@example.com', gender:'' }, errors:null });
  });

  it('needs a name; the email is optional but must be real when given', () => {
    expect(checkProfile({ name:'A' }).errors).toEqual({ name:'Please add your name.' });
    expect(checkProfile({ name:'Asha', email:'' }).errors).toBeNull();
    expect(checkProfile({ name:'Asha', email:'asha@' }).errors).toHaveProperty('email');
  });
});

describe('checkAddress', () => {
  it('normalises the phone number and defaults the label to home', () => {
    const { address, errors } = checkAddress(home);
    expect(errors).toBeNull();
    expect(address).toMatchObject({ phone:'9876543210', label:'home', landmark:'' });
  });

  it('names every field that is wrong', () => {
    const { errors } = checkAddress({ ...home, phone:'123', state:'Atlantis', pincode:'01234', city:'' });
    expect(Object.keys(errors).sort()).toEqual(['city', 'phone', 'pincode', 'state']);
  });

  it('knows the delivery steps in order', () => {
    expect(DELIVERY_STEPS).toEqual(['packed', 'shipped', 'out_for_delivery', 'delivered']);
  });
});

describe('return and replacement helpers', () => {
  const order = {
    total:1496,
    items:[
      { id:'gummies', name:'PulmoClear Gummies', price:499, qty:2 },
      { id:'reviva', name:'Reviva Roll-On', price:399, qty:1 }
    ]
  };
  const deliveredAt = '2026-12-01T10:00:00.000Z';

  it('tracks remaining item quantities and rejects requests after 7 days', () => {
    const day3 = new Date('2026-12-04T10:00:00.000Z');
    const summary = computeReturnSummary({
      status:'paid',
      deliveryStep:'delivered',
      deliveredAt,
      items:order.items,
      returns:[
        { status:'requested', items:[{ productId:'gummies', qty:1 }] },
        { status:'rejected', items:[{ productId:'reviva', qty:1 }] }
      ],
      now:day3
    });
    expect(summary.canReturn).toBe(true);
    expect(summary.returnWindowExpired).toBe(false);
    expect(summary.returnableItems.map(i => [i.id, i.remainingQty])).toEqual([['gummies', 1], ['reviva', 1]]);

    const day8 = new Date('2026-12-09T10:00:00.000Z');
    const expired = computeReturnSummary({
      status:'paid', deliveryStep:'delivered', deliveredAt, items:order.items, returns:[], now:day8
    });
    expect(expired.canReturn).toBe(false);
    expect(expired.returnWindowExpired).toBe(true);
  });

  it('computes full-order refund (with shipping) and caps partial refunds at order total', () => {
    expect(calcReturnRefund({
      order,
      requestedItems:[{ productId:'gummies', price:499, qty:2 }, { productId:'reviva', price:399, qty:1 }]
    })).toBe(1496);

    expect(calcReturnRefund({
      order,
      requestedItems:[{ productId:'gummies', price:499, qty:1 }]
    })).toBe(499);

    expect(calcReturnRefund({
      order,
      requestedItems:[{ productId:'gummies', price:499, qty:1 }, { productId:'reviva', price:399, qty:1 }],
      existingReturns:[{ status:'completed', type:'return', refundAmount:499 }]
    })).toBe(898);
  });
});
