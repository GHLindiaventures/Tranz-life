// The admin panel's orders, customers and dashboard: finding orders, shipping, cancelling and refunding them, notes,
// exports, new-order alerts, and the dashboard's numbers. Plus the dashboard's time ranges on Indian clocks.
import { describe, expect, it } from 'vitest';
import { period, today } from '../src/modules/reports/periods.js';
import { bearer, customer, useTestApi } from './helpers.js';

const api = useTestApi();

describe('finding orders', () => {
  it('lists orders newest first, with a count for every tab', async () => {
    const owner = await api.adminToken();
    const a = await api.newOrder(), b = await api.paidOrder(undefined, owner);
    await api.post(`/api/admin/orders/${b.ref}/delivery`, { step:'packed' }, bearer(owner));
    const c = await api.paidOrder(undefined, owner);
    const all = await api.adminGet('/orders', owner);
    expect(all.orders.map(o => o.ref)).toEqual([c.ref, b.ref, a.ref]);
    expect(all.counts).toMatchObject({ all:3, awaiting_payment:1, paid:2, to_pack:1, to_ship:1, shipped:0, cancelled:0 });
    expect(all).toMatchObject({ page:1, pages:1, total:3 });
    expect((await api.adminGet('/orders?status=to_ship', owner)).orders.map(o => o.ref)).toEqual([b.ref]);
    expect((await api.adminGet('/orders?status=nonsense', owner)).status).toBe(400);
  });

  it('searches by order number, name, phone and email, and by days in India', async () => {
    const owner = await api.adminToken();
    const asha = await api.newOrder();
    const other = await api.json(await api.placeOrder({ items:[{ id:'inhaler', qty:1 }], customer:{ ...customer, name:'Vikram Shah', phone:'9123456780', email:'vik@example.com' } }));
    const find = async q => (await api.adminGet(`/orders?q=${encodeURIComponent(q)}`, owner)).orders.map(o => o.ref);
    expect(await find('vikram')).toEqual([other.ref]);
    expect(await find('91234')).toEqual([other.ref]);
    expect(await find('ASHA@EXAMPLE')).toEqual([asha.ref]);
    expect(await find(asha.ref.slice(-6))).toEqual([asha.ref]);
    expect(await find('100%')).toEqual([]); // % is plain text, not "anything"
    const day = new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10); // today in India
    expect((await api.adminGet(`/orders?from=${day}&to=${day}`, owner)).total).toBe(2);
    expect((await api.adminGet('/orders?from=2020-01-01&to=2020-01-31', owner)).total).toBe(0);
    expect((await api.adminGet('/orders?from=yesterday', owner)).status).toBe(400);
  });

  it('shows one order with its full history, who did what, and its customer’s account', async () => {
    const staff = await api.staffToken();
    const o = await api.paidOrder(undefined, staff);
    const detail = await api.adminGet(`/orders/${o.ref}`, staff);
    expect(detail.history.map(e => [e.type, e.by])).toEqual([['placed', null], ['utr_confirmed', 'Ravi Kumar']]);
    expect(detail.account).toEqual({ orders:1, spent:547 });
    expect(detail.customerId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('tells the panel about orders placed since it last asked', async () => {
    const owner = await api.adminToken();
    const first = await api.adminGet('/orders/pulse', owner);
    expect(first.orders).toEqual([]);
    const o = await api.newOrder();
    const next = await api.adminGet(`/orders/pulse?since=${encodeURIComponent(first.now)}`, owner);
    expect(next.orders).toEqual([expect.objectContaining({ ref:o.ref, name:'Asha Rao', total:547, status:'awaiting_payment' })]);
    expect(next.counts.awaiting_payment).toBe(1);
    expect((await api.adminGet(`/orders/pulse?since=${encodeURIComponent(next.now)}`, owner)).orders).toEqual([]);
  });

  it('exports the orders as a CSV that spreadsheets cannot run as formulas', async () => {
    const owner = await api.adminToken();
    await api.placeOrder({ items:[{ id:'inhaler', qty:1 }], customer:{ ...customer, name:'=HYPERLINK("x") Rao' } });
    const res = await api.get('/api/admin/orders/export', bearer(owner));
    expect(res.headers.get('content-type')).toMatch(/text\/csv/);
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="tranzlife-orders-\d{4}-\d{2}-\d{2}\.csv"/);
    const [header, row] = (await res.text()).replace(/^﻿/, '').trim().split('\r\n');
    expect(header).toMatch(/^Order number,Placed \(India time\),Customer,Phone/);
    expect(row).toContain(`"'=HYPERLINK(""x"") Rao"`);
  });
});

describe('shipping, cancelling and refunds', () => {
  it('ships a paid order with the courier and tracking number, which the customer sees', async () => {
    const owner = await api.adminToken();
    const unpaid = await api.newOrder();
    expect((await api.adminPost(`/orders/${unpaid.ref}/ship`, { courier:'Delhivery', trackingNo:'1234567890' }, owner)).status).toBe(409);
    const o = await api.paidOrder(undefined, owner);
    expect((await api.adminPost(`/orders/${o.ref}/ship`, { courier:'Delhivery', trackingNo:'no' }, owner)).status).toBe(400);
    const shipped = await api.adminPost(`/orders/${o.ref}/ship`, { courier:'Delhivery', trackingNo:'dl 1234 5678 90' }, owner);
    expect(shipped).toMatchObject({ deliveryStep:'shipped', courier:'Delhivery', trackingNo:'DL1234567890' });
    const mine = (await (await api.get(`/api/me/orders/${o.ref}`, await api.shopper())).json()).order;
    expect(mine.shipment).toEqual({ courier:'Delhivery', trackingNo:'DL1234567890' });
    expect(mine.timeline.map(t => t.step)).toEqual(['placed', 'paid', 'shipped']);
    // a typing mistake can be corrected while it is "shipped"
    expect((await api.adminPost(`/orders/${o.ref}/ship`, { courier:'Delhivery', trackingNo:'DL1234567891' }, owner)).trackingNo).toBe('DL1234567891');
  });

  it('cancels an unpaid order with a reason the customer sees, and then takes no UTR for it', async () => {
    const owner = await api.adminToken();
    const o = await api.newOrder();
    const cancelled = await api.adminPost(`/orders/${o.ref}/cancel`, { reason:'Out of delivery area.' }, owner);
    expect(cancelled).toMatchObject({ status:'cancelled', cancelReason:'Out of delivery area.', refundDue:false });
    const mine = (await (await api.get(`/api/me/orders/${o.ref}`, await api.shopper())).json()).order;
    expect(mine).toMatchObject({ status:'cancelled', cancelReason:'Out of delivery area.' });
    expect((await api.json(await api.post(`/api/orders/${o.ref}/utr`, { utr:'402312345678' }))).code).toBe('cancelled');
  });

  it('cancels a paid order before it ships: its units go back and a refund is due, which an owner records', async () => {
    const owner = await api.adminToken(), staff = await api.staffToken();
    await api.adminPost('/products/inhaler/stock', { mode:'count', qty:10 }, owner);
    const o = await api.paidOrder([{ id:'inhaler', qty:3 }], owner);
    expect((await api.adminGet('/products/inhaler', owner)).stock).toBe(7);
    const cancelled = await api.adminPost(`/orders/${o.ref}/cancel`, { reason:'Customer asked' }, staff);
    expect(cancelled).toMatchObject({ status:'cancelled', refundDue:true });
    expect((await api.adminGet('/products/inhaler', owner)).stock).toBe(10);
    expect((await api.adminGet('/orders?status=refund_due', owner)).orders.map(x => x.ref)).toEqual([o.ref]);
    expect((await api.adminPost(`/orders/${o.ref}/refund`, { note:'rfnd_123' }, staff)).status).toBe(403);
    const refunded = await api.adminPost(`/orders/${o.ref}/refund`, { note:'rfnd_123' }, owner);
    expect(refunded).toMatchObject({ refundDue:false, refund:{ note:'rfnd_123' } });
    expect(refunded.history.slice(-2).map(e => [e.type, e.by])).toEqual([['cancelled', 'Ravi Kumar'], ['refunded', 'Owner']]);
    // cancelling twice gives nothing back twice
    await api.adminPost(`/orders/${o.ref}/cancel`, {}, owner);
    expect((await api.adminGet('/products/inhaler', owner)).stock).toBe(10);
  });

  it('will not cancel an order that has shipped, or refund one that was never paid', async () => {
    const owner = await api.adminToken();
    const o = await api.paidOrder(undefined, owner);
    await api.adminPost(`/orders/${o.ref}/ship`, { courier:'India Post', trackingNo:'EE123456789IN' }, owner);
    expect((await api.adminPost(`/orders/${o.ref}/cancel`, {}, owner)).status).toBe(409);
    const unpaid = await api.newOrder();
    await api.adminPost(`/orders/${unpaid.ref}/cancel`, {}, owner);
    expect((await api.adminPost(`/orders/${unpaid.ref}/refund`, {}, owner)).status).toBe(409);
  });

  it('keeps notes for the team that customers never see', async () => {
    const staff = await api.staffToken();
    const o = await api.newOrder();
    expect((await api.adminPost(`/orders/${o.ref}/notes`, { text:'  ' }, staff)).status).toBe(400);
    const noted = await api.adminPost(`/orders/${o.ref}/notes`, { text:'Customer called: deliver after 6 pm' }, staff);
    expect(noted.history.at(-1)).toMatchObject({ type:'note', by:'Ravi Kumar', detail:{ text:'Customer called: deliver after 6 pm' } });
    const mine = await (await api.get(`/api/me/orders/${o.ref}`, await api.shopper())).json();
    expect(JSON.stringify(mine)).not.toContain('deliver after 6 pm');
  });
});

describe('customers', () => {
  it('lists customers with their orders and what they have paid, and finds them by name, phone or email', async () => {
    const owner = await api.adminToken();
    await api.paidOrder(undefined, owner);
    await api.newOrder();
    await api.login('9811111111');
    const list = await api.adminGet('/customers', owner);
    expect(list.total).toBe(2);
    const asha = list.customers.find(c => c.phone === '9000000001');
    expect(asha).toMatchObject({ orders:2, spent:547 });
    expect((await api.adminGet('/customers?q=98111', owner)).customers.map(c => c.phone)).toEqual(['9811111111']);

    const detail = await api.adminGet(`/customers/${asha.id}`, owner);
    expect(detail.orders).toHaveLength(2);
    expect(detail.addresses[0]).toMatchObject({ city:'Bengaluru', isDefault:true }); // saved at checkout
    expect((await api.adminGet('/customers/not-an-id', owner)).status).toBe(404);
  });
});

describe('the dashboard', () => {
  it("adds up today's orders, the work waiting and the chart", async () => {
    const owner = await api.adminToken();
    await api.paidOrder(undefined, owner);                       // 547, paid, to pack
    const o = await api.newOrder([{ id:'liver', qty:2 }]);       // 1298, not paid
    await api.post(`/api/orders/${o.ref}/utr`, { utr:'402312345678' });
    await api.adminPost('/products/energy/stock', { mode:'count', qty:3 }, owner);

    const d = await api.adminGet('/dashboard?range=hour', owner);
    expect(d.today).toEqual({ orders:2, paid:1, revenue:547 });
    expect(d.queue).toMatchObject({ toVerify:1, toPack:1, toShip:0, refundDue:0 });
    expect(d.customers).toEqual({ total:1, new:1 });
    expect(d.chart.bars).toHaveLength(24);
    expect(d.chart.total).toEqual({ orders:2, paid:1, revenue:547 });
    expect(d.chart.bars.reduce((n, b) => n + b.orders, 0)).toBe(2);
    expect(d.topProducts).toEqual([{ id:'inhaler', name:'TranzLife BreatheFree Aromatherapy Inhaler', units:2, revenue:498 }]);
    expect(d.latestOrders[0]).toMatchObject({ ref:o.ref, units:2 });
    expect(d.lowStock).toEqual([expect.objectContaining({ id:'energy', available:3, stockStatus:'low' })]);

    expect((await api.adminGet('/dashboard?range=month', owner)).chart.bars).toHaveLength(12);
    expect((await api.adminGet('/dashboard?range=year', owner)).chart.bars).toHaveLength(5);
    expect((await api.adminGet('/dashboard?range=day', owner)).chart.total.orders).toBe(2);
  });
});

describe('time ranges on Indian clocks', () => {
  // 30 Nov 2026, 20:00 UTC = 1 Dec 2026, 01:30 in India
  const now = new Date('2026-11-30T20:00:00Z');

  it('starts "today" at midnight in India', () => {
    expect(today(now)).toEqual({ from:new Date('2026-11-30T18:30:00Z'), to:new Date('2026-12-01T18:30:00Z') });
  });

  it('has a bar for every hour, day, month or year, keyed as the database writes them', () => {
    const hour = period('hour', now);
    expect(hour.bars[0]).toEqual({ key:'2026-12-01T00', label:'12 am' });
    expect(hour.bars[13]).toEqual({ key:'2026-12-01T13', label:'1 pm' });
    const day = period('day', now);
    expect(day.bars).toHaveLength(31);
    expect(day.bars[0]).toEqual({ key:'2026-12-01', label:'1 Dec' });
    expect(period('month', now).bars.map(b => b.key)).toEqual(Array.from({ length:12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`));
    expect(period('year', now).bars.map(b => b.key)).toEqual(['2022', '2023', '2024', '2025', '2026']);
    expect(period('week', now)).toBeNull();
  });

  it('compares with the same stretch of time before, never overlapping', () => {
    // 31 March, noon in India: compared with all of February (1 Feb 00:00 to 1 Mar 00:00 in India), not into March
    const day = period('day', new Date('2026-03-31T06:30:00Z'));
    expect(day.compare.current.from).toEqual(new Date('2026-02-28T18:30:00Z'));
    expect(day.compare.previous.from).toEqual(new Date('2026-01-31T18:30:00Z'));
    expect(day.compare.previous.to).toEqual(day.compare.current.from);
    const hour = period('hour', now);
    expect(hour.compare.previous.to.getTime() - hour.compare.previous.from.getTime()).toBe(now - hour.compare.current.from);
  });
});
