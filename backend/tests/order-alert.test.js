import { describe, expect, it } from 'vitest';
import { orderAdminAlertEmail } from '../src/lib/email-templates.js';

describe('orderAdminAlertEmail', () => {
  const order = { ref:'TL-1001', subtotal:549, shipping:0, total:549,
    customer:{ name:'Asha <b>', email:'asha@example.com', phone:'9000000000', line1:'1 Main Rd', city:'Chennai', state:'TN', pincode:'600001' },
    items:[{ name:'PulmoClear Gummies', qty:1, price:549 }] };
  it('goes to the team with the order details and the customer as reply-to', () => {
    const m = orderAdminAlertEmail({ order, to:'team@example.com' });
    expect(m.to).toBe('team@example.com');
    expect(m.subject).toContain('TL-1001');
    expect(m.subject).toContain('549');
    expect(m.replyTo).toBe('asha@example.com');
    expect(m.html).toContain('Asha &lt;b&gt;');
    expect(m.text).toContain('PulmoClear');
  });
});

import { orderConfirmedEmail } from '../src/lib/email-templates.js';

describe('orderConfirmedEmail track link', () => {
  const order = { ref:'TL-1001', subtotal:549, shipping:0, total:549, customer:{ name:'Asha', email:'asha@example.com' }, items:[{ name:'PulmoClear', qty:1, price:549 }] };
  it('has a Track your order button to this order in My Orders', () => {
    const m = orderConfirmedEmail({ order, siteUrl:'https://tranzlife.in/' });
    expect(m.html).toContain('Track your order');
    expect(m.html).toContain('href="https://tranzlife.in/account.html#orders/TL-1001"');
    expect(m.text).toContain('https://tranzlife.in/account.html#orders/TL-1001');
  });
  it('still works without a site address (no button)', () => {
    expect(orderConfirmedEmail({ order }).html).not.toContain('Track your order');
  });
});
