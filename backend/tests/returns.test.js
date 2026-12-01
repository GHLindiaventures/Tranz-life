// Post-delivery return & replacement workflows: customer eligibility (7-day window, item-level qty),
// admin approval/rejection, replacement shipment tracking, stock adjustments, refunds, notifications, and activity log.
import { describe, expect, it } from 'vitest';
import { bearer, useTestApi } from './helpers.js';

const api = useTestApi();

async function placeAndDeliver(items = [{ id:'gummies', qty:2 }, { id:'reviva', qty:1 }]){
  const ownerToken = await api.adminToken();
  const asha = await api.login('9876543210');
  const order = await api.newOrder(items, asha);
  await api.adminPost(`/orders/${order.ref}/confirm`, { utr:'402312345690' }, ownerToken);
  await api.adminPost(`/orders/${order.ref}/delivery`, { step:'delivered' }, ownerToken);
  return { ownerToken, asha, order };
}

describe('returns and replacements', () => {
  it('enforces delivery eligibility, customer ownership, item quantities, and the 7-day window', async () => {
    const ownerToken = await api.adminToken();
    const asha = await api.login('9876543210');
    const ravi = await api.login('9123456780');
    const order = await api.newOrder([{ id:'gummies', qty:2 }], asha);

    // before payment / delivery
    expect(await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'return', reason:'damaged', items:[{ productId:'gummies', qty:1 }]
    }, asha))).toMatchObject({ status:409, code:'not_delivered' });

    await api.adminPost(`/orders/${order.ref}/confirm`, { utr:'402312345691' }, ownerToken);
    await api.adminPost(`/orders/${order.ref}/delivery`, { step:'delivered' }, ownerToken);

    // wrong customer
    expect((await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'return', reason:'damaged', items:[{ productId:'gummies', qty:1 }]
    }, ravi)).status).toBe(404);

    // qty above ordered qty
    expect(await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'return', reason:'damaged', items:[{ productId:'gummies', qty:3 }]
    }, asha))).toMatchObject({ status:400, field:'items' });

    // move delivered_at 8 days into the past -> expired 7-day window
    await api.db.query("UPDATE orders SET delivered_at = now() - interval '8 days' WHERE ref = $1", [order.ref]);
    const detail = await (await api.get(`/api/me/orders/${order.ref}`, asha)).json();
    expect(detail.order.canReturn).toBe(false);
    expect(detail.order.returnWindowExpired).toBe(true);
    expect(await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'return', reason:'damaged', items:[{ productId:'gummies', qty:1 }]
    }, asha))).toMatchObject({ status:409, code:'window_expired' });
  });

  it('supports partial return with stock restore & owner refund, plus damaged return keeping stock off sellable shelf', async () => {
    const { ownerToken, asha, order } = await placeAndDeliver([{ id:'gummies', qty:2 }, { id:'reviva', qty:1 }]);

    // count stock on gummies (starts untracked: let's set stock to 10 first -> after return of 1 wrong_item, stock = 11)
    await api.adminPost('/products/gummies/stock', { mode:'count', qty:10 }, ownerToken);

    // create staff account (non-owner) to check refund permission
    const staffToken = await api.staffToken('ravi@tranzlife.example');

    // customer requests return of 1 x gummies (wrong_item -> restoreStock defaults true)
    const r1 = await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'return', reason:'wrong_item', note:'Received roll-on instead', items:[{ productId:'gummies', qty:1 }]
    }, asha));
    expect(r1.status).toBe(201);
    expect(r1.request.type).toBe('return');
    expect(r1.request.status).toBe('requested');
    expect(r1.request.refundAmount).toBe(549);
    expect(r1.request.restoreStock).toBe(true);
    expect(r1.order.returnableItems.find(i => i.id === 'gummies').remainingQty).toBe(1);

    // alerts include pending returns
    const alerts1 = await api.adminGet('/alerts', ownerToken);
    expect(alerts1.items.find(a => a.key === 'returns')?.count).toBe(1);

    // staff approves & completes return (restoring stock to 11 once)
    const app = await api.adminPost(`/returns/${r1.request.reqRef}/approve`, { adminNote:'Pickup booked' }, staffToken);
    expect(app.request.status).toBe('approved');
    const comp = await api.adminPost(`/returns/${r1.request.reqRef}/complete`, { adminNote:'Good box received' }, staffToken);
    expect(comp.request.status).toBe('completed');
    expect(comp.request.stockUpdated).toBe(true);
    expect(comp.request.refundDue).toBe(true);
    expect((await api.adminGet('/products/gummies', ownerToken)).stock).toBe(11);

    // staff cannot record refund; owner records it
    expect((await api.post(`/api/admin/returns/${r1.request.reqRef}/refund`, { note:'rfnd_123' }, bearer(staffToken))).status).toBe(403);
    const refRes = await api.adminPost(`/returns/${r1.request.reqRef}/refund`, { note:'rfnd_123' }, ownerToken);
    expect(refRes.request.refundDue).toBe(false);
    expect(refRes.request.refundRef).toBe('rfnd_123');

    // damaged return of reviva: restoreStock defaults to false
    await api.adminPost('/products/reviva/stock', { mode:'count', qty:5 }, ownerToken);
    const r2 = await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'return', reason:'damaged', note:'Bottle leaked', items:[{ productId:'reviva', qty:1 }]
    }, asha));
    expect(r2.request.restoreStock).toBe(false);
    await api.adminPost(`/returns/${r2.request.reqRef}/approve`, {}, ownerToken);
    await api.adminPost(`/returns/${r2.request.reqRef}/complete`, {}, ownerToken);
    expect((await api.adminGet('/products/reviva', ownerToken)).stock).toBe(5);
  });

  it('handles replacement approval, shipment tracking with single stock deduction, rejection release, and customer notifications', async () => {
    const { ownerToken, asha, order } = await placeAndDeliver([{ id:'gummies', qty:1 }]);
    await api.adminPost('/products/gummies/stock', { mode:'count', qty:8 }, ownerToken);

    // first request rejected -> releases item qty back to customer
    const first = await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'replacement', reason:'damaged', items:[{ productId:'gummies', qty:1 }]
    }, asha));
    await api.adminPost(`/returns/${first.request.reqRef}/reject`, { reason:'Need clearer issue note' }, ownerToken);
    const afterReject = await (await api.get(`/api/me/orders/${order.ref}`, asha)).json();
    expect(afterReject.order.canReturn).toBe(true);
    expect(afterReject.order.returnableItems[0].remainingQty).toBe(1);

    // second replacement request approved, shipped (stock 8 -> 7), tracking edited (still 7), completed
    const second = await api.json(await api.post(`/api/me/orders/${order.ref}/returns`, {
      type:'replacement', reason:'damaged', note:'Cap cracked on arrival', items:[{ productId:'gummies', qty:1 }]
    }, asha));
    expect(second.request.reqRef.startsWith('REP-')).toBe(true);
    await api.adminPost(`/returns/${second.request.reqRef}/approve`, { adminNote:'Sending new bottle' }, ownerToken);
    const shipped = await api.adminPost(`/returns/${second.request.reqRef}/ship`, { courier:'Delhivery', trackingNo:'dlv 998877' }, ownerToken);
    expect(shipped.request.status).toBe('shipped');
    expect(shipped.request.trackingNo).toBe('DLV998877');
    expect(shipped.request.stockUpdated).toBe(true);
    expect((await api.adminGet('/products/gummies', ownerToken)).stock).toBe(7);

    // editing tracking while shipped must not deduct stock a second time
    await api.adminPost(`/returns/${second.request.reqRef}/ship`, { courier:'Blue Dart', trackingNo:'BD112233' }, ownerToken);
    expect((await api.adminGet('/products/gummies', ownerToken)).stock).toBe(7);
    await api.adminPost(`/returns/${second.request.reqRef}/complete`, {}, ownerToken);

    // customer notifications and activity log reflect return/replacement steps
    const notifs = await (await api.get('/api/me/notifications', asha)).json();
    expect(notifs.notifications.map(n => n.type)).toEqual(expect.arrayContaining([
      'return_requested', 'return_rejected', 'return_approved', 'replacement_shipped', 'return_completed'
    ]));
    const act = await api.adminGet('/activity?entity=return', ownerToken);
    expect(act.rows.map(e => e.action)).toEqual(expect.arrayContaining([
      'return.reject', 'return.approve', 'return.ship', 'return.complete'
    ]));
  });
});
