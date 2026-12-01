// The logged-in customer's account: profile, address book, and My Orders (only their own orders).
import { describe, expect, it } from 'vitest';
import { bearer, customer, useTestApi } from './helpers.js';

const api = useTestApi();
const home = { name:'Asha Rao', phone:'9876543210', address:'12 MG Road, Indiranagar', landmark:'Near the metro', city:'Bengaluru', state:'Karnataka', pincode:'560038', label:'home' };
const work = { ...home, address:'4th floor, 80 Feet Road, Koramangala', pincode:'560034', label:'work' };
const me = async cookie => (await (await api.get('/api/me', cookie)).json()).user;

describe('profile', () => {
  it('needs a login, then saves name, email and gender', async () => {
    expect((await api.post('/api/me', { name:'Asha Rao' })).status).toBe(401);
    const cookie = await api.login();
    const res = await api.post('/api/me', { name:'  Asha   Rao ', email:'ASHA@example.com', gender:'female' }, cookie);
    expect((await res.json()).user).toMatchObject({ name:'Asha Rao', email:'asha@example.com', gender:'female', phone:'9876543210' });
  });

  it('says which field is wrong', async () => {
    const cookie = await api.login();
    expect(await api.json(await api.post('/api/me', { name:'A' }, cookie))).toMatchObject({ status:400, field:'name' });
    expect(await api.json(await api.post('/api/me', { name:'Asha', email:'nope' }, cookie))).toMatchObject({ status:400, field:'email' });
  });
});

describe('address book', () => {
  it('adds addresses (the first is the default), edits, changes the default and deletes', async () => {
    const cookie = await api.login();
    let user = (await (await api.post('/api/me/addresses', home, cookie)).json()).user;
    expect(user.addresses).toMatchObject([{ ...home, isDefault:true }]);
    user = (await (await api.post('/api/me/addresses', work, cookie)).json()).user;
    const [h, w] = user.addresses;
    expect([h.isDefault, w.isDefault]).toEqual([true, false]);

    await api.post(`/api/me/addresses/${w.id}`, { ...work, landmark:'Opposite the park' }, cookie);
    await api.post(`/api/me/addresses/${w.id}/default`, {}, cookie);
    user = await me(cookie);
    expect(user.addresses[0]).toMatchObject({ id:w.id, isDefault:true, landmark:'Opposite the park' });

    // deleting the default makes the next one the default
    user = (await (await api.post(`/api/me/addresses/${w.id}/delete`, {}, cookie)).json()).user;
    expect(user.addresses).toMatchObject([{ id:h.id, isDefault:true }]);
  });

  it("refuses bad addresses and other customers' addresses", async () => {
    const asha = await api.login(), ravi = await api.login('9123456780');
    expect(await api.json(await api.post('/api/me/addresses', { ...home, pincode:'12' }, asha))).toMatchObject({ status:400, field:'pincode' });
    const [a] = (await (await api.post('/api/me/addresses', home, asha)).json()).user.addresses;
    expect((await api.post(`/api/me/addresses/${a.id}/delete`, {}, ravi)).status).toBe(404);
    expect((await api.post(`/api/me/addresses/${a.id}`, work, ravi)).status).toBe(404);
    expect((await api.post('/api/me/addresses/not-a-uuid/default', {}, ravi)).status).toBe(404);
    expect((await me(asha)).addresses).toHaveLength(1);
  });

  it('keeps at most 10 addresses', async () => {
    const cookie = await api.login();
    for (let i = 0; i < 10; i++) await api.post('/api/me/addresses', { ...home, address:`${i + 1} MG Road, Indiranagar` }, cookie);
    expect(await api.json(await api.post('/api/me/addresses', work, cookie))).toMatchObject({ status:409, code:'too_many' });
  });
});

describe('My Orders', () => {
  it("lists a customer's own orders, saves the delivery address once, and leaves other customers' orders out", async () => {
    const cookie = await api.login();
    await api.newOrder();                                        // another customer's order: not in this account
    const a = await api.newOrder([{ id:'gummies', qty:1 }], cookie);
    const b = await api.newOrder([{ id:'inhaler', qty:3 }], cookie);
    const { orders } = await (await api.get('/api/me/orders', cookie)).json();
    expect(orders.map(o => o.ref)).toEqual([b.ref, a.ref]);     // newest first
    expect(orders[1]).toMatchObject({ status:'awaiting_payment', total:549 + 49, items:[{ id:'gummies', qty:1 }], deliverTo:{ city:'Bengaluru' } });
    expect((await me(cookie)).addresses).toMatchObject([{ address:customer.address, pincode:customer.pincode, isDefault:true }]);
  });

  it("shows one order with its tracking timeline, and never another customer's order", async () => {
    const asha = await api.login(), ravi = await api.login('9123456780');
    const o = await api.newOrder([{ id:'inhaler', qty:1 }], asha);
    const token = await api.adminToken();
    await api.post(`/api/admin/orders/${o.ref}/confirm`, { utr:'402312345678' }, bearer(token));
    await api.post(`/api/admin/orders/${o.ref}/delivery`, { step:'shipped' }, bearer(token));

    const { order } = await (await api.get(`/api/me/orders/${o.ref}`, asha)).json();
    expect(order).toMatchObject({ ref:o.ref, status:'paid', deliveryStep:'shipped', payment:{ utr:'402312345678' }, deliverTo:{ name:'Asha Rao' } });
    expect(order.timeline.map(t => t.step)).toEqual(['placed', 'paid', 'shipped']);

    expect((await api.get(`/api/me/orders/${o.ref}`, ravi)).status).toBe(404);
    expect((await (await api.get('/api/me/orders', ravi)).json()).orders).toEqual([]);
    expect((await api.get('/api/me/orders')).status).toBe(401);
  });

  it('lets a customer cancel their own order before it ships, and blocks shipped or other-customer cancels', async () => {
    const asha = await api.login(), ravi = await api.login('9123456780');
    const token = await api.adminToken();
    const unpaid = await api.newOrder([{ id:'gummies', qty:1 }], asha);
    const packed = await api.newOrder([{ id:'inhaler', qty:2 }], asha);
    const shipped = await api.newOrder([{ id:'inhaler', qty:1 }], asha);

    expect((await api.post(`/api/me/orders/${unpaid.ref}/cancel`, { reason:'Ordered by mistake' })).status).toBe(401);
    expect((await api.post(`/api/me/orders/${unpaid.ref}/cancel`, { reason:'Nope' }, ravi)).status).toBe(404);

    const cancelledUnpaid = await api.json(await api.post(`/api/me/orders/${unpaid.ref}/cancel`, { reason:'Ordered by mistake' }, asha));
    expect(cancelledUnpaid.order).toMatchObject({ ref:unpaid.ref, status:'cancelled', cancelReason:'Ordered by mistake', canCancel:false });
    expect(cancelledUnpaid.order.cancelledAt).toBeTruthy();

    await api.adminPost('/products/inhaler/stock', { mode:'count', qty:10 }, token);
    await api.adminPost(`/orders/${packed.ref}/confirm`, { utr:'402312345678' }, token);
    await api.adminPost(`/orders/${packed.ref}/delivery`, { step:'packed' }, token);
    const cancelledPacked = await api.json(await api.post(`/api/me/orders/${packed.ref}/cancel`, {}, asha));
    expect(cancelledPacked.order).toMatchObject({ status:'cancelled', cancelReason:'Cancelled by customer.', canCancel:false });
    expect((await api.adminGet(`/orders/${packed.ref}`, token)).refundDue).toBe(true);
    expect((await api.adminGet('/products', token)).products.find(p => p.id === 'inhaler').stock).toBe(10);

    await api.adminPost(`/orders/${shipped.ref}/confirm`, { utr:'402312345679' }, token);
    await api.adminPost(`/orders/${shipped.ref}/delivery`, { step:'shipped' }, token);
    expect((await (await api.get(`/api/me/orders/${shipped.ref}`, asha)).json()).order.canCancel).toBe(false);
    expect(await api.json(await api.post(`/api/me/orders/${shipped.ref}/cancel`, {}, asha))).toMatchObject({ status:409, code:'state' });
  });

  it('lists customer order notifications, excludes private team notes and other customers, and tracks read state', async () => {
    const asha = await api.login(), ravi = await api.login('9123456780');
    const token = await api.adminToken();
    const o = await api.newOrder([{ id:'gummies', qty:1 }], asha);
    await api.newOrder([{ id:'inhaler', qty:1 }], ravi);
    await api.adminPost(`/orders/${o.ref}/confirm`, { utr:'402312345678' }, token);
    await api.adminPost(`/orders/${o.ref}/notes`, { text:'Internal packing note' }, token);

    expect((await api.get('/api/me/notifications')).status).toBe(401);
    const first = await (await api.get('/api/me/notifications', asha)).json();
    expect(first.unreadCount).toBe(2);
    expect(first.notifications.map(n => n.type)).toEqual(['utr_confirmed', 'placed']);
    expect(first.notifications.every(n => n.orderRef === o.ref && n.unread)).toBe(true);

    const marked = await (await api.post('/api/me/notifications/read', {}, asha)).json();
    expect(marked.unreadCount).toBe(0);
    expect(marked.notifications.every(n => !n.unread)).toBe(true);

    await api.adminPost(`/orders/${o.ref}/ship`, { courier:'Delhivery', trackingNo:'DLV123456' }, token);
    const afterShip = await (await api.get('/api/me/notifications', asha)).json();
    expect(afterShip.unreadCount).toBe(1);
    expect(afterShip.notifications[0]).toMatchObject({ type:'shipped', title:'Order shipped', unread:true });
    expect(afterShip.notifications[0].message).toMatch(/Delhivery.*DLV123456/);
  });

  it('allows verified customer reviews only after delivery and exposes public product summaries', async () => {
    const asha = await api.login(), ravi = await api.login('9123456780');
    const token = await api.adminToken();
    const o = await api.newOrder([{ id:'gummies', qty:1 }], asha);

    expect(await api.json(await api.post(`/api/me/orders/${o.ref}/reviews`, { productId:'gummies', rating:5 }, asha)))
      .toMatchObject({ status:409, code:'not_delivered' });

    await api.adminPost(`/orders/${o.ref}/confirm`, { utr:'402312345678' }, token);
    await api.adminPost(`/orders/${o.ref}/delivery`, { step:'delivered' }, token);

    expect((await api.post(`/api/me/orders/${o.ref}/reviews`, { productId:'gummies', rating:5 }, ravi)).status).toBe(404);
    expect(await api.json(await api.post(`/api/me/orders/${o.ref}/reviews`, { productId:'gummies', rating:6 }, asha)))
      .toMatchObject({ status:400, field:'rating' });
    expect((await api.post(`/api/me/orders/${o.ref}/reviews`, { productId:'liver', rating:5 }, asha)).status).toBe(404);

    const saved = await api.json(await api.post(`/api/me/orders/${o.ref}/reviews`, {
      productId:'gummies', rating:5, title:'Great gummies', comment:'Helped me feel much fresher.'
    }, asha));
    expect(saved.review).toMatchObject({ productId:'gummies', rating:5, title:'Great gummies' });
    expect(saved.order.canReview).toBe(true);
    expect(saved.order.reviews).toHaveLength(1);

    const edited = await api.json(await api.post(`/api/me/orders/${o.ref}/reviews`, {
      productId:'gummies', rating:4, title:'Updated review', comment:'Very smooth taste.'
    }, asha));
    expect(edited.order.reviews).toMatchObject([{ productId:'gummies', rating:4, title:'Updated review' }]);

    const pub = await (await api.get('/api/products/gummies/reviews')).json();
    expect(pub.summary).toEqual({ count:1, average:4 });
    expect(pub.reviews[0]).toMatchObject({ rating:4, title:'Updated review', verifiedPurchase:true, authorName:'Asha R.' });
    expect(pub.reviews[0]).not.toHaveProperty('customerId');

    // repeat delivered order for the same product shows the customer's existing review and updates cleanly without duplicates
    const second = await api.newOrder([{ id:'gummies', qty:1 }], asha);
    await api.adminPost(`/orders/${second.ref}/confirm`, { utr:'402312345680' }, token);
    await api.adminPost(`/orders/${second.ref}/delivery`, { step:'delivered' }, token);
    const secondDetail = await (await api.get(`/api/me/orders/${second.ref}`, asha)).json();
    expect(secondDetail.order.reviews).toMatchObject([{ productId:'gummies', rating:4, title:'Updated review' }]);
    await api.post(`/api/me/orders/${second.ref}/reviews`, { productId:'gummies', rating:5, title:'Still great' }, asha);
    expect((await (await api.get('/api/products/gummies/reviews')).json()).summary).toEqual({ count:1, average:5 });

    // combined order review is stored on the order for customer and admin without altering any product's reviews
    const revivaBefore = await (await api.get('/api/products/reviva/reviews')).json();
    expect(revivaBefore.summary).toEqual({ count:0, average:0 });
    expect(await api.json(await api.post(`/api/me/orders/${o.ref}/feedback`, { rating:0 }, asha))).toMatchObject({ status:400, field:'rating' });
    expect((await api.post(`/api/me/orders/${o.ref}/feedback`, { rating:5 }, ravi)).status).toBe(404);
    const fb = await api.json(await api.post(`/api/me/orders/${o.ref}/feedback`, { rating:5, comment:'Quick delivery and neat box.' }, asha));
    expect(fb.order.orderReview).toMatchObject({ rating:5, comment:'Quick delivery and neat box.' });
    expect((await api.adminGet(`/orders/${o.ref}`, token)).orderReview).toMatchObject({ rating:5, comment:'Quick delivery and neat box.' });
    expect((await (await api.get('/api/products/reviva/reviews')).json()).summary).toEqual({ count:0, average:0 });
  });
});
